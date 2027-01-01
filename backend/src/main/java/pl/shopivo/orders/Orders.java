package pl.shopivo.orders;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pl.shopivo.audit.AuditEntry;
import pl.shopivo.audit.AuditLog;
import pl.shopivo.catalog.Inventory;
import pl.shopivo.customers.Customers;
import pl.shopivo.orders.OrderModel.Address;
import pl.shopivo.orders.OrderModel.Billing;
import pl.shopivo.orders.OrderModel.OrderConfirmation;
import pl.shopivo.orders.OrderModel.OrderEventView;
import pl.shopivo.orders.OrderModel.OrderItemView;
import pl.shopivo.orders.OrderModel.OrderRow;
import pl.shopivo.orders.OrderModel.OrderStats;
import pl.shopivo.orders.OrderModel.OrderStatus;
import pl.shopivo.orders.OrderModel.OrderView;
import pl.shopivo.orders.OrderModel.PaymentMethod;
import pl.shopivo.orders.OrderModel.PaymentStatus;
import pl.shopivo.orders.OrderModel.Source;
import pl.shopivo.shared.crypto.Tokens;
import pl.shopivo.shared.error.BusinessRuleException;
import pl.shopivo.shared.error.ConflictException;
import pl.shopivo.shared.error.NotFoundException;
import pl.shopivo.shared.persistence.UuidV7;
import pl.shopivo.shared.tenancy.TenantContext;
import tools.jackson.databind.json.JsonMapper;

/** Orders of the current store: listing, details and the fulfilment workflow. */
@Service
public class Orders {

    static final ZoneId ZONE = ZoneId.of("Europe/Warsaw");

    /** Up to this many search matches are read by id through the trigram indexes; more fall back to a scan. */
    private static final int SEARCH_BY_ID_LIMIT = 2000;
    private static final String AWAITING_PAYMENT = "o.payment_status = 'UNPAID' and o.status <> 'CANCELED' and o.payment_method <> 'COD'";
    private static final String REFUND_DUE = """
            o.status = 'CANCELED' and o.payment_status <> 'REFUNDED' and
            (o.payment_status = 'PAID' or exists (select 1 from order_payments op
             where op.tenant_id = o.tenant_id and op.order_id = o.id and op.status = 'PAID'))
            """;
    private final pl.shopivo.stores.Stores stores;
    private final JdbcTemplate jdbc;
    private final Inventory inventory;
    private final Customers customers;
    private final PaymentSettings paymentSettings;
    private final ApplicationEventPublisher events;
    private final AuditLog auditLog;
    private final JsonMapper json;
    private final pl.shopivo.media.Media media;
    private final pl.shopivo.catalog.Bundles bundles;
    private final GiftCards giftCards;

    Orders(JdbcTemplate jdbc, Inventory inventory, Customers customers, PaymentSettings paymentSettings,
            ApplicationEventPublisher events, AuditLog auditLog, JsonMapper json, pl.shopivo.media.Media media, pl.shopivo.stores.Stores stores,
            pl.shopivo.catalog.Bundles bundles, GiftCards giftCards) {
        this.giftCards = giftCards;
        this.bundles = bundles;
        this.stores = stores;
        this.media = media;
        this.jdbc = jdbc;
        this.inventory = inventory;
        this.customers = customers;
        this.paymentSettings = paymentSettings;
        this.events = events;
        this.auditLog = auditLog;
        this.json = json;
    }

    record Head(UUID id, long number, OrderStatus status, PaymentStatus paymentStatus, PaymentMethod paymentMethod,
            UUID customerId, long total, long version) {
    }

    // ------------------------------------------------------------------------------------------------ queries

    @Transactional(readOnly = true)
    public Page<OrderRow> search(String query, OrderStatus status, PaymentStatus paymentStatus, UUID customerId, Pageable pageable) {
        return search(query, status, paymentStatus, customerId, pageable, null);
    }

    @Transactional(readOnly = true)
    public Page<OrderRow> search(String query, OrderStatus status, PaymentStatus paymentStatus, UUID customerId, Pageable pageable, String queue) {
        return search(query, status, paymentStatus, null, customerId, pageable, queue);
    }

    @Transactional(readOnly = true)
    public Page<OrderRow> search(String query, OrderStatus status, PaymentStatus paymentStatus, PaymentMethod paymentMethod, UUID customerId,
            Pageable pageable, String queue) {
        StringBuilder where = new StringBuilder(" where o.tenant_id = ?");
        if ("PREPAYMENT".equals(queue)) where.append(" and (").append(AWAITING_PAYMENT).append(")");
        if ("REFUND_DUE".equals(queue)) where.append(" and (").append(REFUND_DUE).append(")");
        List<Object> args = new ArrayList<>(List.of(TenantContext.requireTenantId()));
        if ("ATTENTION".equals(queue)) where.append("""
                 and o.status<>'CANCELED' and (
                   (o.reminder_state='FAILED' and o.payment_status='UNPAID')
                   or exists (select 1 from order_items di where di.tenant_id=o.tenant_id
                     and di.order_id=o.id and di.delivery_status='FAILED')
                   or exists (select 1 from shipments x where x.tenant_id=o.tenant_id and x.order_id=o.id
                     and x.status in ('FAILED','RETURNED') and not exists (select 1 from shipments y
                       where y.tenant_id=o.tenant_id and y.order_id=o.id and y.parcel_no=x.parcel_no and y.created_at>x.created_at))
                   or
                """).append(Fulfilment.DELAYED).append(")");
        if ("VIP".equals(queue)) where.append(" and o.fulfilment_tag='VIP'");
        if ("PACK".equals(queue)) where.append("""
                 and o.status='PROCESSING' and o.packed_at is null
                 and exists(select 1 from order_items pi left join products p on p.tenant_id=pi.tenant_id and p.id=pi.product_id
                    where pi.tenant_id=o.tenant_id and pi.order_id=o.id and not coalesce(pi.is_digital,p.type='DIGITAL',false))
                 and (o.payment_status='PAID' or (o.payment_status='UNPAID' and o.payment_method='COD'))
                """);
        if (queue!=null && queue.startsWith("CARRIER:")) {
            where.append(" and split_part(o.shipping_carrier,':',1)=?");
            args.add(queue.substring(8));
        }
        if (status != null) {
            where.append(" and o.status = ?");
            args.add(status.name());
        }
        if (paymentStatus != null) {
            where.append(" and o.payment_status = ?");
            args.add(paymentStatus.name());
        }
        if (paymentMethod != null) {
            where.append(" and o.payment_method = ?");
            args.add(paymentMethod.name());
        }
        if (customerId != null) {
            where.append(" and o.customer_id = ?");
            args.add(customerId);
        }
        if (query != null && !query.isBlank()) {
            String q = query.trim().replaceFirst("^#", "");
            String like = "%" + q.toLowerCase().replace("%", "\\%").replace("_", "\\_") + "%";
            // A rare fragment is matched through the trigram indexes (order_search_ids, V92; row-level security
            // keeps LIKE off indexes in a plain query). A common one matches most orders, where reading them is faster.
            Long number = q.matches("\\d{1,18}") ? Long.valueOf(q) : null;
            List<UUID> ids = jdbc.queryForList("select order_search_ids(?, ?, ?)", UUID.class, like, number, SEARCH_BY_ID_LIMIT + 1);
            if (ids.size() <= SEARCH_BY_ID_LIMIT) {
                where.append(" and o.id = any(?)");
                args.add(ids.toArray(UUID[]::new));
            } else {
                where.append(" and (o.number = ? or lower(o.email) like ? or lower(o.first_name || ' ' || o.last_name) like ?)");
                args.add(number);
                args.add(like);
                args.add(like);
            }
        }
        Long total = jdbc.queryForObject("select count(*) from orders o" + where, Long.class, args.toArray());
        List<Object> pageArgs = new ArrayList<>(args);
        pageArgs.add(pageable.getPageSize());
        pageArgs.add(pageable.getOffset());
        List<OrderRow> rows = jdbc.query("""
                select o.*, (select coalesce(sum(quantity), 0) from order_items i where i.tenant_id = o.tenant_id and i.order_id = o.id) as item_count
                from orders o""" + where + " order by o.created_at desc, o.number desc limit ? offset ?", (rs, i) -> new OrderRow(
                rs.getObject("id", UUID.class), rs.getLong("number"), OrderStatus.valueOf(rs.getString("status")),
                PaymentStatus.valueOf(rs.getString("payment_status")), PaymentMethod.valueOf(rs.getString("payment_method")),
                rs.getString("first_name") + " " + rs.getString("last_name"), rs.getString("email"), rs.getInt("item_count"),
                rs.getLong("total_minor"), rs.getString("currency"), rs.getTimestamp("created_at").toInstant()), pageArgs.toArray());
        return new PageImpl<>(rows, pageable, total == null ? 0 : total);
    }

    /** Order number and product names of the given orders (for modules showing what an order contained). */
    public record OrderLabel(long number, Map<UUID, String> productNames) {
    }

    @Transactional(readOnly = true)
    public Map<UUID, OrderLabel> labels(java.util.Collection<UUID> orderIds) {
        Map<UUID, OrderLabel> result = new java.util.HashMap<>();
        if (orderIds.isEmpty()) return result;
        UUID tenant = TenantContext.requireTenantId();
        UUID[] ids = orderIds.toArray(UUID[]::new);
        jdbc.query("select id, number from orders where tenant_id = ? and id = any(?)", rs -> {
            result.put(rs.getObject(1, UUID.class), new OrderLabel(rs.getLong(2), new java.util.HashMap<>()));
        }, tenant, ids);
        jdbc.query("select order_id, product_id, name from order_items where tenant_id = ? and order_id = any(?) and product_id is not null", rs -> {
            OrderLabel l = result.get(rs.getObject(1, UUID.class));
            if (l != null) l.productNames().putIfAbsent(rs.getObject(2, UUID.class), rs.getString(3));
        }, tenant, ids);
        return result;
    }

    /** Orders placed with this e-mail (case-insensitive) — for a customer account whose e-mail is verified. */
    @Transactional(readOnly = true)
    public List<OrderView> forEmail(String email, int limit) {
        return forEmail(email, limit, 0, "", null);
    }

    @Transactional(readOnly = true)
    public List<String> statusesForEmail(String email) {
        return jdbc.queryForList("select distinct status from orders where tenant_id = ? and lower(email) = lower(?)",
                String.class, TenantContext.requireTenantId(), email);
    }

    @Transactional(readOnly = true)
    public List<OrderView> forEmail(String email, int limit, int offset, String query, OrderStatus status) {
        var sql = new StringBuilder("select o.id from orders o where o.tenant_id = ? and lower(o.email) = lower(?)");
        var args = new ArrayList<Object>(List.of(TenantContext.requireTenantId(), email));
        if (status != null) {
            sql.append(" and o.status = ?");
            args.add(status.name());
        }
        if (!query.isBlank()) {
            // Search the purchased items, even if the shop later renames or deletes the product.
            // strpos treats percent signs and underscores literally.
            sql.append("""
                     and not exists (
                       select 1 from regexp_split_to_table(lower(?), '[[:space:]]+') as terms(term)
                       where strpos(
                         translate(lower(concat_ws(' ', o.number,
                           (select string_agg(concat_ws(' ', i.name, i.variant_title, i.sku), ' ')
                              from order_items i where i.tenant_id = o.tenant_id and i.order_id = o.id),
                           (select string_agg(r.number::text, ' ') from return_requests r
                              where r.tenant_id = o.tenant_id and r.order_id = o.id))),
                           'ąćęłńóśźż', 'acelnoszz'),
                         translate(term, 'ąćęłńóśźż', 'acelnoszz')
                       ) = 0)
                    """);
            args.add(query);
        }
        sql.append(" order by o.created_at desc, o.number desc limit ? offset ?");
        args.add(Math.clamp(limit, 1, 200));
        args.add(Math.max(0, offset));
        List<UUID> ids = jdbc.query(sql.toString(), (rs, i) -> rs.getObject(1, UUID.class), args.toArray());
        return ids.stream().map(this::get).toList();
    }

    /** One order by its number, only if it was placed with this e-mail (otherwise 404). */
    @Transactional(readOnly = true)
    public OrderView byNumberForEmail(long number, String email) {
        UUID id = jdbc.query("select id from orders where tenant_id = ? and number = ? and lower(email) = lower(?)",
                (rs, i) -> rs.getObject(1, UUID.class), TenantContext.requireTenantId(), number, email).stream().findFirst()
                .orElseThrow(() -> new NotFoundException("Nie znaleziono zamówienia."));
        return get(id);
    }

    @Transactional(readOnly = true)
    /** The language the customer placed the order in (null = the store's main language), for e-mails about it. */
    public String language(UUID id) {
        return jdbc.query("select language from orders where id = ? and tenant_id = ?", (rs, i) -> rs.getString(1), id,
                TenantContext.requireTenantId()).stream().filter(java.util.Objects::nonNull).findFirst().orElse(null);
    }

    public OrderView get(UUID id) {
        UUID tenant = TenantContext.requireTenantId();
        List<OrderView> found = jdbc.query("select * from orders where id = ? and tenant_id = ?", (rs, i) -> map(rs, items(id), events(id)), id, tenant);
        if (found.isEmpty()) throw new NotFoundException("Nie znaleziono zamówienia.");
        return found.getFirst();
    }

    /** An order to ship and when it last changed (for shipping tools that pull orders). */
    public record ShippableChange(UUID id, long number, Instant changedAt) {
    }

    /**
     * Orders to be shipped (paid or cash on delivery, delivered by a carrier — not pickup or digital), changed at or after
     * {@code from} and before {@code to}, oldest change first.
     */
    @Transactional(readOnly = true)
    public List<ShippableChange> shippableChangedSince(Instant from, Instant to, int limit) {
        return jdbc.query("""
                select o.id, o.number, o.updated_at from orders o left join shipping_methods m on m.id = o.shipping_method_id
                where o.tenant_id = ? and o.updated_at >= ? and o.updated_at < ? and o.shipping_method_name is not null
                  and coalesce(m.type, 'COURIER') not in ('PICKUP', 'DIGITAL')
                  and (o.payment_status in ('PAID', 'REFUNDED') or o.payment_method = 'COD')
                order by o.updated_at, o.number limit ?
                """, (rs, i) -> new ShippableChange(rs.getObject(1, UUID.class), rs.getLong(2), rs.getTimestamp(3).toInstant()),
                TenantContext.requireTenantId(), java.sql.Timestamp.from(from), java.sql.Timestamp.from(to), limit);
    }

    @Transactional(readOnly = true)
    public java.util.Optional<UUID> idByNumber(long number) {
        return jdbc.query("select id from orders where tenant_id = ? and number = ?", (rs, i) -> rs.getObject(1, UUID.class),
                TenantContext.requireTenantId(), number).stream().findFirst();
    }

    @Transactional(readOnly = true)
    public OrderStats stats() {
        UUID tenant = TenantContext.requireTenantId();
        var store = stores.current();
        String currency = store.defaultCurrency();
        ZoneId zone = ZoneId.of(store.timezone());
        Timestamp today = Timestamp.from(LocalDate.now(zone).atStartOfDay(zone).toInstant());
        Timestamp month = Timestamp.from(LocalDate.now(zone).minusDays(29).atStartOfDay(zone).toInstant());
        return jdbc.queryForObject("""
                select count(*) filter (where status = 'NEW'), count(*) filter (where status = 'PROCESSING'),
                       count(*) filter (where %s),
                       count(*) filter (where created_at >= ? and status <> 'CANCELED'),
                       coalesce(sum(round((total_minor) * coalesce(main_rate, 0))) filter (where created_at >= ? and status <> 'CANCELED'), 0),
                       coalesce(sum(round((total_minor) * coalesce(main_rate, 0))) filter (where created_at >= ? and status <> 'CANCELED'), 0),
                       count(*) filter (where created_at >= ? and status <> 'CANCELED'), count(*) filter (where %s)
                from orders o where o.tenant_id = ?
                """.formatted(AWAITING_PAYMENT, REFUND_DUE), (rs, i) -> new OrderStats(rs.getLong(1), rs.getLong(2), rs.getLong(3), rs.getLong(4), rs.getLong(5), rs.getLong(6),
                rs.getLong(7), currency, rs.getLong(8)), today, today, month, month, tenant);
    }

    /** Daily revenue (non-canceled orders, gross) for the last {@code days} days — overview chart. */
    @Transactional(readOnly = true)
    public Map<LocalDate, long[]> daily(int days) {
        ZoneId zone = ZoneId.of(stores.current().timezone());
        LocalDate first = LocalDate.now(zone).minusDays(days - 1L);
        Map<LocalDate, long[]> result = new java.util.TreeMap<>();
        for (int i = 0; i < days; i++) result.put(first.plusDays(i), new long[] {0, 0});
        jdbc.query("""
                select (created_at at time zone cast(? as text))::date as d, count(*), sum(round((total_minor) * coalesce(main_rate, 0)))
                from orders where tenant_id = ? and status <> 'CANCELED' and created_at >= ? group by 1
                """, rs -> {
                    long[] v = result.get(rs.getDate(1).toLocalDate());
                    if (v != null) {
                        v[0] = rs.getLong(2);
                        v[1] = rs.getLong(3);
                    }
                }, zone.getId(), TenantContext.requireTenantId(), Timestamp.from(first.atStartOfDay(zone).toInstant()));
        return result;
    }

    /** Customer-facing confirmation by the secret token from checkout. */
    @Transactional(readOnly = true)
    public OrderConfirmation confirmation(String token) {
        UUID tenant = TenantContext.requireTenantId();
        List<UUID> ids = jdbc.query("select id from orders where public_token_hash = ? and tenant_id = ?", (rs, i) -> rs.getObject(1, UUID.class),
                Tokens.sha256(token == null ? "" : token), tenant);
        if (ids.isEmpty()) throw new NotFoundException("Nie znaleziono zamówienia.");
        OrderView o = get(ids.getFirst());
        var bank = o.paymentMethod() == PaymentMethod.BANK_TRANSFER && o.paymentStatus() == PaymentStatus.UNPAID
                ? paymentSettings.current() : null;
        return new OrderConfirmation(o.number(), o.status(), o.paymentStatus(), o.paymentMethod(), o.items(), o.subtotalMinor(),
                o.shippingMinor(), o.paymentFeeMinor(), o.totalMinor(), o.currency(), o.shippingMethodName(), bank, o.createdAt(), o.pickupPoint(),
                o.discountMinor(), o.discountCode(), o.giftFeeMinor(), o.giftWrap(), o.giftWrapFeeMinor(), o.giftCardMinor());
    }

    /** The order behind a customer's order token (confirmation page), or 404. */
    @Transactional(readOnly = true)
    public OrderView byToken(String token) {
        List<UUID> ids = jdbc.query("select id from orders where public_token_hash = ? and tenant_id = ?", (rs, i) -> rs.getObject(1, UUID.class),
                Tokens.sha256(token == null ? "" : token), TenantContext.requireTenantId());
        if (ids.isEmpty()) throw new NotFoundException("Nie znaleziono zamówienia.");
        return get(ids.getFirst());
    }

    /** A carrier shipment was created: stores the tracking number (the merchant still marks the order as shipped). */
    @Transactional
    public void recordShipment(UUID id, String carrierName, String trackingNumber) {
        UUID tenant = TenantContext.requireTenantId();
        jdbc.update("update orders set tracking_number = coalesce(?, tracking_number), updated_at = now(), version = version + 1 where id = ? and tenant_id = ?",
                trackingNumber, id, tenant);
        event(jdbc, tenant, id, "SHIPMENT", "Przesyłka " + carrierName + (trackingNumber == null ? " utworzona" : " nr " + trackingNumber), false, null);
    }

    /** Serialise parcel transitions with staff operations on the same order. */
    @Transactional
    public void carrierProgress(UUID id, String carrierName) {
        UUID tenant = TenantContext.requireTenantId();
        var rows = jdbc.query("""
            select o.version from orders o join store_settings f on f.tenant_id=o.tenant_id
            where o.id=? and o.tenant_id=? and o.status='PROCESSING' and f.ship_on_scan
              and (o.payment_status='PAID' or (o.payment_method='COD' and o.payment_status='UNPAID'))
              and o.parcel_count=(select count(distinct parcel_no) from shipments where tenant_id=o.tenant_id
                and order_id=o.id and not sandbox and status in ('IN_TRANSIT','READY_FOR_PICKUP','DELIVERED'))
            for update of o
            """, (rs,i)->rs.getLong(1), id, tenant);
        if (!rows.isEmpty()) changeStatus(id, OrderStatus.SHIPPED, null, null, rows.getFirst(), null);
        markDelivered(id, carrierName);
    }

    /** The carrier reports the parcel delivered: a shipped order is completed (which also invites the customer to review). */
    @Transactional
    public void markDelivered(UUID id, String carrierName) {
        UUID tenant = TenantContext.requireTenantId();
        int changed = jdbc.update("""
                update orders set status = 'COMPLETED', completed_at = now(), updated_at = now(), version = version + 1
                where id = ? and tenant_id = ? and status = 'SHIPPED'
                  and parcel_count=(select count(distinct parcel_no) from shipments where order_id=orders.id
                    and tenant_id=orders.tenant_id and status='DELIVERED')
                """, id, tenant);
        if (changed == 1) {
            event(jdbc, tenant, id, "STATUS", "Status: zrealizowane (doręczono — " + carrierName + ")", false, null);
            events.publishEvent(new OrderEvents.OrderCompleted(tenant, id));
        }
    }

    /**
     * Sklep i zakupy → automatyczna realizacja: a shipped order nobody completed is completed {@code days} after shipping
     * (which also starts the return window and invites the customer to review).
     */
    @Transactional
    public void autoComplete(UUID id, int days) {
        UUID tenant = TenantContext.requireTenantId();
        int changed = jdbc.update("update orders set status = 'COMPLETED', completed_at = now(), updated_at = now(), version = version + 1 "
                + "where id = ? and tenant_id = ? and status = 'SHIPPED'", id, tenant);
        if (changed == 1) {
            event(jdbc, tenant, id, "STATUS", "Status: zrealizowane (automatycznie, " + days + " dni po wysyłce)", false, null);
            events.publishEvent(new OrderEvents.OrderCompleted(tenant, id));
        }
    }

    public enum OnlinePaymentOutcome { PAID, ALREADY_PAID, ORDER_CANCELED }

    /**
     * A verified operator notification: marks the order paid. A payment arriving for a canceled order does not revive it;
     * it is recorded so the merchant refunds it.
     */
    @Transactional
    public OnlinePaymentOutcome markPaidOnline(UUID id, String operator, String reference) {
        UUID tenant = TenantContext.requireTenantId();
        Head o = heads("select * from orders where id = ? and tenant_id = ? for update", id, tenant).stream()
                .findFirst().orElseThrow(() -> new NotFoundException("Nie znaleziono zamówienia."));
        if (o.paymentStatus() != PaymentStatus.UNPAID) return OnlinePaymentOutcome.ALREADY_PAID;
        if (o.status() == OrderStatus.CANCELED) {
            event(jdbc, tenant, id, "PAYMENT", "Wpłata online po anulowaniu zamówienia (" + operator + ", " + reference
                    + ") — zwróć środki klientowi w panelu operatora", true, null);
            return OnlinePaymentOutcome.ORDER_CANCELED;
        }
        // What the operator took (a payment started before the order was edited carries the old amount)
        jdbc.update("""
                update orders set payment_status = 'PAID', paid_at = now(), updated_at = now(), version = version + 1,
                    paid_minor = coalesce((select p.amount_minor from order_payments p where p.tenant_id = orders.tenant_id
                        and p.order_id = orders.id and p.status = 'PAID' order by p.paid_at desc nulls last limit 1) + gift_card_minor, total_minor)
                where id = ?""", id);
        event(jdbc, tenant, id, "PAYMENT", "Opłacono online (" + operator + ", " + reference + ")", false, null);
        auditLog.record(AuditEntry.tenant("order.paid.online", tenant, "order", id));
        events.publishEvent(new OrderEvents.OrderPaid(tenant, id));
        return OnlinePaymentOutcome.PAID;
    }

    // ------------------------------------------------------------------------------------------------ workflow

    @Transactional
    public OrderView changeStatus(UUID id, OrderStatus target, String trackingNumber, String reason, long version, UUID actor) {
        Head o = lock(id, version);
        UUID tenant = TenantContext.requireTenantId();
        String ref = "Zamówienie #" + o.number();
        switch (target) {
            case PROCESSING -> {
                requireFrom(o, target, OrderStatus.NEW);
                jdbc.update("update orders set status = 'PROCESSING', updated_at = now(), version = version + 1 where id = ?", id);
                event(jdbc, tenant, id, "STATUS", "Status: w realizacji", false, actor);
            }
            case SHIPPED -> {
                if (Boolean.TRUE.equals(jdbc.queryForObject("""
                        select parcel_count>1 and parcel_count>(select count(distinct parcel_no) from shipments
                          where tenant_id=orders.tenant_id and order_id=orders.id and status not in ('FAILED','CANCELED'))
                        from orders where tenant_id=? and id=?
                        """,Boolean.class,tenant,id))) throw new BusinessRuleException("MISSING_PARCEL","Utwórz wszystkie paczki przed wysyłką.");
                requireFrom(o, target, OrderStatus.NEW, OrderStatus.PROCESSING);
                for (var item : reservedItems(id)) {
                    inventory.fulfil(item.variantId(), item.quantity(), ref, actor);
                }
                jdbc.update("update order_items set reserved_qty = 0 where order_id = ? and tenant_id = ?", id, tenant);
                String tracking = trackingNumber == null || trackingNumber.isBlank() ? null : trackingNumber.trim();
                if (tracking != null && tracking.length() > 80) throw new BusinessRuleException("TOO_LONG", "Numer przesyłki jest za długi.");
                jdbc.update("update orders set status = 'SHIPPED', tracking_number = coalesce(?, tracking_number), shipped_at = now(), updated_at = now(), version = version + 1 where id = ?",
                        tracking, id);
                event(jdbc, tenant, id, "STATUS", "Status: wysłane" + (tracking == null ? "" : " (przesyłka " + tracking + ")"), false, actor);
                boolean delivered = Boolean.TRUE.equals(jdbc.queryForObject("""
                        select parcel_count=(select count(distinct parcel_no) from shipments where order_id=orders.id
                          and tenant_id=orders.tenant_id and status='DELIVERED') from orders where tenant_id=? and id=?
                        """, Boolean.class, tenant, id));
                if (delivered) markDelivered(id, "potwierdzenie przewoźnika");
                else events.publishEvent(new OrderEvents.OrderShipped(tenant, id));
            }
            case COMPLETED -> {
                requireFrom(o, target, OrderStatus.SHIPPED);
                jdbc.update("update orders set status = 'COMPLETED', completed_at = now(), updated_at = now(), version = version + 1 where id = ?", id);
                event(jdbc, tenant, id, "STATUS", "Status: zrealizowane", false, actor);
                events.publishEvent(new OrderEvents.OrderCompleted(tenant, id));
            }
            case CANCELED -> cancel(o, reason, actor, true);
            case NEW -> throw new BusinessRuleException("INVALID_TRANSITION", "Nie można przywrócić statusu „Nowe”.");
        }
        auditLog.record(AuditEntry.tenant("order.status.changed", tenant, "order", id).with(Map.of("status", target.name())));
        return get(id);
    }

    @Transactional
    public OrderView markPaid(UUID id, long version, UUID actor) {
        Head o = lock(id, version);
        if (o.paymentStatus() != PaymentStatus.UNPAID) throw new BusinessRuleException("ALREADY_PAID", "Zamówienie jest już opłacone.");
        if (o.status() == OrderStatus.CANCELED) throw new BusinessRuleException("ORDER_CANCELED", "Zamówienie jest anulowane.");
        jdbc.update("update orders set payment_status = 'PAID', paid_at = now(), paid_minor = total_minor, updated_at = now(), version = version + 1 where id = ?", id);
        event(jdbc, TenantContext.requireTenantId(), id, "PAYMENT", "Oznaczono jako opłacone", false, actor);
        auditLog.record(AuditEntry.tenant("order.paid", TenantContext.requireTenantId(), "order", id));
        events.publishEvent(new OrderEvents.OrderPaid(TenantContext.requireTenantId(), id));
        return get(id);
    }

    /**
     * A refund sent to the payment operator (storepayments): noted in the order's history; when everything paid has
     * been refunded the order's payment status becomes REFUNDED.
     */
    @Transactional
    public void recordOperatorRefund(UUID id, String amountLabel, boolean full, UUID actor) {
        UUID tenant = TenantContext.requireTenantId();
        if (full) jdbc.update("update orders set payment_status = 'REFUNDED', updated_at = now(), version = version + 1 where id = ? and tenant_id = ? and (payment_status = 'PAID' or status = 'CANCELED')", id, tenant);
        else jdbc.update("update orders set updated_at = now(), version = version + 1 where id = ?", id);
        event(jdbc, tenant, id, "PAYMENT", (full ? "Zwrócono całą płatność przez operatora: " : "Zwrócono część płatności przez operatora: ") + amountLabel, false, actor);
        auditLog.record(AuditEntry.tenant("order.refund.sent", tenant, "order", id));
    }

    @Transactional
    public OrderView markRefunded(UUID id, long version, UUID actor) {
        UUID tenant = TenantContext.requireTenantId();
        Head o = lock(id, version);
        if (o.status() != OrderStatus.CANCELED || !Boolean.TRUE.equals(jdbc.queryForObject(
                "select exists(select 1 from orders o where o.id = ? and o.tenant_id = ? and " + REFUND_DUE + ")",
                Boolean.class, id, tenant))) {
            throw new BusinessRuleException("INVALID_TRANSITION", "Zwrot pieniędzy można oznaczyć dla opłaconego, anulowanego zamówienia.");
        }
        if (Boolean.TRUE.equals(jdbc.queryForObject("""
                select exists(select 1 from order_refunds where tenant_id = ? and order_id = ? and status in ('PENDING','PROCESSING'))
                """, Boolean.class, tenant, id))) {
            throw new BusinessRuleException("REFUND_PENDING", "Najpierw sprawdź wynik zwrotu u operatora.");
        }
        jdbc.update("update orders set payment_status = 'REFUNDED', updated_at = now(), version = version + 1 where id = ?", id);
        event(jdbc, TenantContext.requireTenantId(), id, "PAYMENT", "Oznaczono zwrot pieniędzy", false, actor);
        auditLog.record(AuditEntry.tenant("order.refunded", TenantContext.requireTenantId(), "order", id));
        return get(id);
    }

    @Transactional
    public OrderView addNote(UUID id, String message, UUID actor) {
        get(id);
        if (message == null || message.isBlank()) throw new BusinessRuleException("NOTE_REQUIRED", "Wpisz treść notatki.");
        if (message.length() > 1000) throw new BusinessRuleException("NOTE_TOO_LONG", "Notatka może mieć najwyżej 1000 znaków.");
        event(jdbc, TenantContext.requireTenantId(), id, "NOTE", message.strip(), true, actor);
        return get(id);
    }

    /** An internal timeline entry written by a store automation rule (no user behind it). */
    @Transactional
    public void recordAutomation(UUID id, String message) {
        event(jdbc, TenantContext.requireTenantId(), id, "AUTOMATION", message.length() > 1000 ? message.substring(0, 1000) : message, true, null);
    }

    /** Automatic cancellation of an unpaid bank-transfer order (job, tenant context bound). */
    @Transactional
    public void cancelUnpaid(UUID id, String reason) {
        List<Head> rows = heads("select * from orders where id = ? and tenant_id = ? for update", id, TenantContext.requireTenantId());
        if (rows.isEmpty()) return;
        Head o = rows.getFirst();
        if (o.status() != OrderStatus.NEW || o.paymentStatus() != PaymentStatus.UNPAID) return;
        cancel(o, reason, null, true);
    }

    private void cancel(Head o, String reason, UUID actor, boolean notify) {
        requireFrom(o, OrderStatus.CANCELED, OrderStatus.NEW, OrderStatus.PROCESSING);
        UUID tenant = TenantContext.requireTenantId();
        for (var item : reservedItems(o.id())) {
            inventory.release(item.variantId(), item.quantity());
        }
        jdbc.update("update order_items set reserved_qty = 0 where order_id = ? and tenant_id = ?", o.id(), tenant);
        // The discount code's use comes back (a usage limit counts orders that were not canceled)
        jdbc.update("update discount_codes set used_count = greatest(used_count - 1, 0) where tenant_id = ? and id = "
                + "(select discount_code_id from orders where id = ? and tenant_id = ?)", tenant, o.id(), tenant);
        jdbc.update("update discount_unique_codes set used_at = null, order_id = null where tenant_id = ? and order_id = ?", tenant, o.id());
        String r = reason == null || reason.isBlank() ? null : reason.strip();
        if (r != null && r.length() > 300) r = r.substring(0, 300);
        jdbc.update("update orders set status = 'CANCELED', canceled_at = now(), cancel_reason = ?, updated_at = now(), version = version + 1 where id = ?",
                r, o.id());
        if (o.customerId() != null) customers.recordOrder(o.customerId(), -1, -o.total(), Instant.now());
        event(jdbc, tenant, o.id(), "STATUS", "Zamówienie anulowane" + (r == null ? "" : ": " + r), false, actor);
        // What a gift card paid goes back onto it; an order paid only with the card has nothing left to refund
        giftCards.refund(o.id(), actor);
        if (o.paymentMethod() == PaymentMethod.GIFT_CARD && o.paymentStatus() == PaymentStatus.PAID) {
            jdbc.update("update orders set payment_status = 'REFUNDED' where id = ? and tenant_id = ?", o.id(), tenant);
        }
        // Gift cards bought with this order stop working
        giftCards.disableBoughtWith(o.id(), actor);
        events.publishEvent(new OrderEvents.OrderCanceled(tenant, o.id(), notify));
    }

    // ------------------------------------------------------------------------------------------------ helpers

    record Reserved(UUID variantId, int quantity) {
    }

    private List<Reserved> reservedItems(UUID orderId) {
        return jdbc.query("select variant_id, reserved_qty from order_items where order_id = ? and tenant_id = ? and reserved_qty > 0 and variant_id is not null",
                (rs, i) -> new Reserved(rs.getObject(1, UUID.class), rs.getInt(2)), orderId, TenantContext.requireTenantId());
    }

    private Head lock(UUID id, long version) {
        List<Head> rows = heads("select * from orders where id = ? and tenant_id = ? for update", id, TenantContext.requireTenantId());
        if (rows.isEmpty()) throw new NotFoundException("Nie znaleziono zamówienia.");
        Head o = rows.getFirst();
        if (o.version() != version) {
            throw new ConflictException("VERSION_CONFLICT", "Zamówienie zostało w międzyczasie zmienione. Odśwież stronę.");
        }
        return o;
    }

    private List<Head> heads(String sql, Object... args) {
        return jdbc.query(sql, (rs, i) -> new Head(rs.getObject("id", UUID.class), rs.getLong("number"),
                OrderStatus.valueOf(rs.getString("status")), PaymentStatus.valueOf(rs.getString("payment_status")),
                PaymentMethod.valueOf(rs.getString("payment_method")), rs.getObject("customer_id", UUID.class),
                rs.getLong("total_minor"), rs.getLong("version")), args);
    }

    private static void requireFrom(Head o, OrderStatus target, OrderStatus... allowed) {
        for (OrderStatus s : allowed) if (o.status() == s) return;
        throw new BusinessRuleException("INVALID_TRANSITION", switch (target) {
            case SHIPPED -> "Wysłać można tylko nowe lub realizowane zamówienie.";
            case COMPLETED -> "Zrealizować można tylko wysłane zamówienie.";
            case CANCELED -> o.status() == OrderStatus.SHIPPED || o.status() == OrderStatus.COMPLETED
                    ? "Wysłanego zamówienia nie można anulować — obsłuż je jako zwrot."
                    : "Zamówienie jest już anulowane.";
            default -> "Niedozwolona zmiana statusu.";
        });
    }

    /** Adds an entry to the order's history (e.g. download links sent by another module); visible to the customer when not internal. */
    @Transactional
    public void recordEvent(UUID orderId, String type, String message, boolean internal, UUID actor) {
        event(jdbc, TenantContext.requireTenantId(), orderId, type, message, internal, actor);
    }

    static void event(JdbcTemplate jdbc, UUID tenant, UUID orderId, String type, String message, boolean internal, UUID actor) {
        jdbc.update("insert into order_events (id, tenant_id, order_id, type, message, internal, actor_user_id) values (?, ?, ?, ?, ?, ?, ?)",
                UuidV7.generate(), tenant, orderId, type, message, internal, actor);
    }

    /** Current main photos for products in order history, including reviews and returns. */
    @Transactional(readOnly = true)
    public Map<UUID, String> productPhotos(List<UUID> productIds) {
        Map<UUID, String> result = new java.util.HashMap<>();
        media.list(pl.shopivo.catalog.Products.IMAGE_OWNER, productIds).forEach((id, images) -> {
            if (!images.isEmpty()) result.put(id, images.getFirst().urls().get("w400"));
        });
        return result;
    }

    private List<OrderItemView> items(UUID orderId) {
        List<OrderItemView> items = jdbc.query("select * from order_items where order_id = ? and tenant_id = ? order by position", (rs, i) -> new OrderItemView(
                rs.getObject("id", UUID.class), rs.getObject("product_id", UUID.class), rs.getObject("variant_id", UUID.class),
                rs.getString("name"), rs.getString("variant_title"), rs.getString("sku"), rs.getInt("quantity"),
                rs.getLong("unit_price_minor"), rs.getInt("vat_rate_bps"), rs.getLong("line_total_minor"), null),
                orderId, TenantContext.requireTenantId());
        // The product's main photo, like in the product list (packing is faster when you see the product),
        // and what goes into each set of a bundle
        var ids = items.stream().map(OrderItemView::productId).filter(java.util.Objects::nonNull).distinct().toList();
        if (ids.isEmpty()) return items;
        var images = productPhotos(ids);
        var parts = bundles.packParts(items.stream().map(OrderItemView::variantId).filter(java.util.Objects::nonNull).distinct().toList());
        return items.stream().map(it -> {
            String image = images.get(it.productId());
            return new OrderItemView(it.id(), it.productId(), it.variantId(), it.name(), it.variantTitle(), it.sku(), it.quantity(),
                    it.unitPriceMinor(), it.vatRateBps(), it.lineTotalMinor(), image, parts.getOrDefault(it.variantId(), List.of()));
        }).toList();
    }

    private List<OrderEventView> events(UUID orderId) {
        return jdbc.query("""
                select e.type, e.message, e.internal, e.created_at,
                       nullif(trim(coalesce(u.first_name, '') || ' ' || coalesce(u.last_name, '')), '') as actor
                from order_events e left join users u on u.id = e.actor_user_id
                where e.order_id = ? and e.tenant_id = ? order by e.created_at, e.id
                """, (rs, i) -> new OrderEventView(rs.getString("type"), rs.getString("message"), rs.getBoolean("internal"),
                rs.getString("actor"), rs.getTimestamp("created_at").toInstant()), orderId, TenantContext.requireTenantId());
    }

    private OrderView map(ResultSet rs, List<OrderItemView> items, List<OrderEventView> events) throws SQLException {
        String addr = rs.getString("shipping_address_json");
        String bill = rs.getString("billing_json");
        return new OrderView(rs.getObject("id", UUID.class), rs.getLong("number"), Source.valueOf(rs.getString("source")),
                OrderStatus.valueOf(rs.getString("status")), PaymentStatus.valueOf(rs.getString("payment_status")),
                PaymentMethod.valueOf(rs.getString("payment_method")), rs.getObject("customer_id", UUID.class), rs.getString("email"),
                rs.getString("phone"), rs.getString("first_name"), rs.getString("last_name"),
                addr == null ? null : json.readValue(addr, Address.class), bill == null ? null : json.readValue(bill, Billing.class),
                rs.getString("shipping_method_name"), rs.getLong("shipping_minor"), rs.getLong("payment_fee_minor"),
                rs.getLong("subtotal_minor"), rs.getLong("discount_minor"), rs.getLong("total_minor"), rs.getLong("tax_minor"),
                rs.getString("currency"), rs.getString("customer_note"), rs.getString("tracking_number"), items, events,
                ts(rs, "paid_at"), ts(rs, "shipped_at"), ts(rs, "completed_at"), ts(rs, "canceled_at"), rs.getString("cancel_reason"),
                ts(rs, "terms_accepted_at"), rs.getObject("terms_revision_id", UUID.class), ts(rs, "created_at"), rs.getLong("version"),
                rs.getString("pickup_point_json") == null ? null : json.readValue(rs.getString("pickup_point_json"), OrderModel.PickupPoint.class),
                rs.getString("shipping_carrier"), rs.getString("discount_code"), rs.getString("gift_message"),
                rs.getLong("gift_fee_minor"), rs.getBoolean("gift_wrap"), rs.getLong("gift_wrap_fee_minor"),
                rs.getObject("gift_card_id", UUID.class), rs.getLong("gift_card_minor"));
    }

    private static Instant ts(ResultSet rs, String col) throws SQLException {
        Timestamp t = rs.getTimestamp(col);
        return t == null ? null : t.toInstant();
    }
}
