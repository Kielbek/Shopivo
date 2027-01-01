package pl.shopivo.orders;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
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
import pl.shopivo.orders.OrderModel.OrderStatus;
import pl.shopivo.orders.OrderModel.OrderView;
import pl.shopivo.shared.error.BusinessRuleException;
import pl.shopivo.shared.error.ConflictException;
import pl.shopivo.shared.error.NotFoundException;
import pl.shopivo.shared.persistence.UuidV7;
import pl.shopivo.shared.tenancy.TenantContext;

/**
 * Returns and complaints. A customer submits a request from their account for items of a shipped order: a statutory
 * withdrawal (within {@link #WITHDRAWAL_PERIOD} of delivery) or a complaint (within {@link #COMPLAINT_PERIOD} of
 * shipping). The merchant accepts or rejects it and marks it completed once the goods are back and the money is
 * refunded (refunds themselves happen outside this module).
 */
@Service
public class Returns {

    public static final Duration WITHDRAWAL_PERIOD = Duration.ofDays(14);
    public static final Duration COMPLAINT_PERIOD = Duration.ofDays(730);
    static final int MAX_PER_ORDER = 5;

    public enum Resolution { OPERATOR, EXTERNAL, EXCHANGE, REPAIR }
    public enum Disposition { RESTOCK, HOLD, NO_PARCEL }
    public enum Kind { WITHDRAWAL, COMPLAINT }

    public enum Status { REQUESTED, ACCEPTED, REJECTED, COMPLETED }

    public record ItemInput(UUID orderItemId, int quantity) {
    }

    public record ReturnInput(Kind kind, List<ItemInput> items, String reason, String refundAccount, List<String> photos) {
        public ReturnInput(Kind kind, List<ItemInput> items, String reason, String refundAccount) {
            this(kind, items, reason, refundAccount, List.of());
        }
    }

    public record Item(UUID orderItemId, String name, String variantTitle, int quantity, long unitPriceMinor, long lineValueMinor, String imageUrl) {
    }

    public record ReturnView(UUID id, long number, UUID orderId, long orderNumber, Kind kind, Status status, String reason,
            String refundAccount, String merchantNote, String customerEmail, String customerName, long valueMinor, String currency,
            List<Item> items, Instant createdAt, Instant decidedAt, Instant completedAt, long version,
            String closingNote, String resolution, String disposition, String settlementReference, List<String> photos) {
    }

    /** Published after commit: the mailer tells the customer (and, for a new request, the store). */
    public record ReturnChanged(UUID tenantId, UUID returnId, Status status) {
    }

    private final JdbcTemplate jdbc;
    private final Orders orders;
    private final pl.shopivo.catalog.Inventory inventory;
    private final AuditLog auditLog;
    private final ApplicationEventPublisher events;

    private final pl.shopivo.stores.StorePreferences preferences;

    Returns(JdbcTemplate jdbc, Orders orders, AuditLog auditLog, ApplicationEventPublisher events, pl.shopivo.catalog.Inventory inventory,
            pl.shopivo.stores.StorePreferences preferences) {
        this.preferences = preferences;
        this.inventory = inventory;
        this.jdbc = jdbc;
        this.orders = orders;
        this.auditLog = auditLog;
        this.events = events;
    }

    // ------------------------------------------------------------------------------------------------ customer

    public record CaseSummary(long number, Kind kind, Status status, boolean hasReply) {
    }

    /** Fetch each case once for the verified customer's order list, without loading lines or messages. */
    @Transactional(readOnly = true)
    public Map<UUID, List<CaseSummary>> caseSummaries(List<OrderView> orders) {
        if (orders.isEmpty()) return Map.of();
        Map<UUID, List<CaseSummary>> summaries = new HashMap<>();
        String in = String.join(",", orders.stream().map(o -> "?").toList());
        List<UUID> args = new ArrayList<>();
        args.add(TenantContext.requireTenantId());
        orders.forEach(o -> args.add(o.id()));
        jdbc.query("""
                select order_id, number, kind, status, nullif(trim(coalesce(closing_note, merchant_note)), '') is not null
                from return_requests where tenant_id = ? and order_id in (""" + in + ") order by created_at desc, number desc", rs -> {
            summaries.computeIfAbsent(rs.getObject(1, UUID.class), ignored -> new ArrayList<>())
                    .add(new CaseSummary(rs.getLong(2), Kind.valueOf(rs.getString(3)), Status.valueOf(rs.getString(4)), rs.getBoolean(5)));
        }, args.toArray());
        return summaries;
    }

    /** Public status and reply for each line of a single verified customer order. */
    public record LineCase(UUID orderItemId, long number, Kind kind, Status status, int quantity, String reply) {
    }

    @Transactional(readOnly = true)
    public List<LineCase> lineCases(OrderView order) {
        return jdbc.query("""
                select i.order_item_id, r.number, r.kind, r.status, i.quantity, coalesce(r.closing_note, r.merchant_note)
                from return_requests r join return_request_items i on i.return_id = r.id and i.tenant_id = r.tenant_id
                where r.tenant_id = ? and r.order_id = ?
                order by r.created_at desc, r.number desc
                """, (rs, row) -> new LineCase(rs.getObject(1, UUID.class), rs.getLong(2), Kind.valueOf(rs.getString(3)),
                        Status.valueOf(rs.getString(4)), rs.getInt(5), rs.getString(6)), TenantContext.requireTenantId(), order.id());
    }

    /** What can still be returned from an order (ordered minus requested in requests that were not rejected). */
    @Transactional(readOnly = true)
    public Map<UUID, Integer> returnable(OrderView order) {
        Map<UUID, Integer> left = new HashMap<>();
        order.items().forEach(i -> left.put(i.id(), i.quantity()));
        jdbc.query("""
                select i.order_item_id, sum(i.quantity) from return_request_items i join return_requests r on r.id = i.return_id
                where r.tenant_id = ? and r.order_id = ? and r.status <> 'REJECTED' group by i.order_item_id
                """, rs -> {
            UUID item = rs.getObject(1, UUID.class);
            int used = rs.getInt(2);
            left.computeIfPresent(item, (k, v) -> Math.max(0, v - used));
        }, TenantContext.requireTenantId(), order.id());
        return left;
    }

    /** The statutory 14 days, or longer when the store gives its customers more time (Ustawienia → Sklep i zakupy). */
    public Duration withdrawalPeriod() {
        return Duration.ofDays(Math.max(WITHDRAWAL_PERIOD.toDays(), preferences.current().aftersale().returnDays()));
    }

    public Instant withdrawalDeadline(OrderView order) {
        return order.completedAt() == null ? null : order.completedAt().plus(withdrawalPeriod());
    }

    public Map<UUID, Long> netAmounts(OrderView order) {
        Map<UUID, Long> amounts = new HashMap<>();
        jdbc.query("select id, line_total_minor - discount_minor from order_items where tenant_id = ? and order_id = ?",
                rs -> { amounts.put(rs.getObject(1, UUID.class), rs.getLong(2)); }, TenantContext.requireTenantId(), order.id());
        return amounts;
    }

    /** Which kinds of request the order allows now (empty = none). */
    public List<Kind> allowedKinds(OrderView order) {
        List<Kind> kinds = new ArrayList<>();
        if (order.status() != OrderStatus.SHIPPED && order.status() != OrderStatus.COMPLETED) return kinds;
        Instant now = Instant.now();
        if (order.completedAt() == null || order.completedAt().plus(withdrawalPeriod()).isAfter(now)) kinds.add(Kind.WITHDRAWAL);
        Instant shipped = order.shippedAt() != null ? order.shippedAt() : order.completedAt();
        if (shipped == null || shipped.plus(COMPLAINT_PERIOD).isAfter(now)) kinds.add(Kind.COMPLAINT);
        return kinds;
    }

    @Transactional
    public ReturnView request(OrderView order, ReturnInput in) {
        UUID tenant = TenantContext.requireTenantId();
        jdbc.queryForList("select pg_advisory_xact_lock(hashtext(?))", "returns:" + tenant);
        if (in == null || in.kind() == null) throw new BusinessRuleException("INVALID_KIND", "Wybierz: zwrot czy reklamacja.");
        if (order.status() != OrderStatus.SHIPPED && order.status() != OrderStatus.COMPLETED) {
            throw new BusinessRuleException("ORDER_NOT_SHIPPED", "Zwrot lub reklamację można zgłosić po wysłaniu zamówienia.");
        }
        if (!allowedKinds(order).contains(in.kind())) {
            throw new BusinessRuleException("PERIOD_OVER", in.kind() == Kind.WITHDRAWAL
                    ? "Minął " + withdrawalPeriod().toDays() + "-dniowy termin na zwrot. Możesz zgłosić reklamację, jeśli produkt jest wadliwy."
                    : "Minął termin na zgłoszenie reklamacji.");
        }
        Integer open = jdbc.queryForObject("select count(*) from return_requests where tenant_id = ? and order_id = ?", Integer.class, tenant, order.id());
        if (open != null && open >= MAX_PER_ORDER) {
            throw new BusinessRuleException("TOO_MANY_RETURNS", "Do tego zamówienia zgłoszono już maksymalną liczbę zwrotów. Skontaktuj się ze sklepem.");
        }
        String reason = trim(in.reason(), 2000);
        if (in.kind() == Kind.COMPLAINT && (reason == null || reason.length() < 10)) {
            throw new BusinessRuleException("REASON_REQUIRED", "Opisz wadę produktu (co najmniej 10 znaków).");
        }
        String account = in.refundAccount() == null ? null : in.refundAccount().replaceAll("[\\s-]", "").toUpperCase();
        if (account != null && account.isEmpty()) account = null;
        if (account != null && !account.matches("^(PL)?\\d{26}$")) {
            throw new BusinessRuleException("INVALID_ACCOUNT", "Numer rachunku powinien mieć 26 cyfr.");
        }
        if (in.items() == null || in.items().isEmpty()) throw new BusinessRuleException("NO_ITEMS", "Wybierz co najmniej jeden produkt.");
        Map<UUID, Integer> left = returnable(order);
        Map<UUID, Integer> chosen = new HashMap<>();
        for (ItemInput i : in.items()) {
            if (i == null || i.orderItemId() == null || !left.containsKey(i.orderItemId())) {
                throw new BusinessRuleException("INVALID_ITEM", "Produkt nie należy do tego zamówienia.");
            }
            int q = chosen.merge(i.orderItemId(), i.quantity(), Integer::sum);
            if (i.quantity() < 1 || q > left.get(i.orderItemId())) {
                throw new BusinessRuleException("INVALID_QUANTITY", "Nie można zgłosić więcej sztuk, niż zostało do zwrotu.");
            }
        }
        UUID id = UuidV7.generate();
        Long number = jdbc.queryForObject("select coalesce(max(number), 0) + 1 from return_requests where tenant_id = ?", Long.class, tenant);
        jdbc.update("""
                insert into return_requests (id, tenant_id, number, order_id, kind, status, reason, refund_account, photos)
                values (?, ?, ?, ?, ?, 'REQUESTED', ?, ?, ?)
                """, id, tenant, number, order.id(), in.kind().name(), reason, account, pl.shopivo.shared.CustomerPhotos.encode(in.photos()));
        chosen.forEach((itemId, q) -> jdbc.update("insert into return_request_items (return_id, tenant_id, order_item_id, quantity) values (?, ?, ?, ?)",
                id, tenant, itemId, q));
        auditLog.record(AuditEntry.tenant("orders.return.requested", tenant, "return", id));
        events.publishEvent(new ReturnChanged(tenant, id, Status.REQUESTED));
        return get(id);
    }

    /** Load only the customer's actual claims, irrespective of how many purchases followed. */
    @Transactional(readOnly = true)
    public List<ReturnView> forCustomerEmail(String email) {
        return customerPage(email, 0, Integer.MAX_VALUE, "", null);
    }

    private static final String CUSTOMER_CASES = """
            from return_requests r join orders o on o.id = r.order_id and o.tenant_id = r.tenant_id
            where r.tenant_id = ? and lower(o.email) = lower(?)
            """;

    @Transactional(readOnly = true)
    public List<String> customerStatuses(String email) {
        return jdbc.queryForList("select distinct r.status " + CUSTOMER_CASES, String.class, TenantContext.requireTenantId(), email);
    }

    @Transactional(readOnly = true)
    public List<ReturnView> customerPage(String email, int offset, int limit, String query, Status status) {
        UUID tenant = TenantContext.requireTenantId();
        var sql = new StringBuilder("select r.id " + CUSTOMER_CASES);
        var args = new ArrayList<Object>(List.of(tenant, email));
        if (status != null) {
            sql.append(" and r.status = ?");
            args.add(status.name());
        }
        if (!query.isBlank()) {
            sql.append("""
                     and not exists (
                       select 1 from regexp_split_to_table(lower(?), '[[:space:]]+') as terms(term)
                       where strpos(translate(lower(concat_ws(' ', r.number, o.number,
                            case when r.kind = 'WITHDRAWAL' then 'zwrot' else 'reklamacja' end,
                            (select string_agg(concat_ws(' ', i.name, i.variant_title, i.sku), ' ')
                             from return_request_items ri join order_items i on i.id = ri.order_item_id
                             where ri.return_id = r.id and ri.tenant_id = r.tenant_id
                               and i.tenant_id = r.tenant_id and i.order_id = r.order_id))),
                            'ąćęłńóśźż', 'acelnoszz'), translate(term, 'ąćęłńóśźż', 'acelnoszz')) = 0)
                    """);
            args.add(query);
        }
        sql.append(" order by r.created_at desc, r.number desc limit ? offset ?");
        args.add(limit);
        args.add(offset);
        List<UUID> ids = jdbc.queryForList(sql.toString(), UUID.class, args.toArray());
        if (ids.isEmpty()) return List.of();
        var lines = itemsForReturns(ids, true);
        return jdbc.query(SELECT + """
                 where r.tenant_id = ? and r.id = any(?) and lower(o.email) = lower(?)
                 order by r.created_at desc, r.number desc
                """, (rs, row) -> mapWithItems(rs, lines), tenant, ids.toArray(UUID[]::new), email);
    }

    // ------------------------------------------------------------------------------------------------ merchant

    @Transactional(readOnly = true)
    public Page<ReturnView> list(Status status, Pageable pageable, boolean openOnly) {
        UUID tenant = TenantContext.requireTenantId();
        String where = " where r.tenant_id = ?" + (openOnly ? " and r.status in ('REQUESTED', 'ACCEPTED')" : status == null ? "" : " and r.status = '" + status.name() + "'");
        Long total = jdbc.queryForObject("select count(*) from return_requests r" + where, Long.class, tenant);
        List<ReturnView> rows = jdbc.query(SELECT + where + " order by r.created_at desc limit ? offset ?", this::map, tenant,
                pageable.getPageSize(), pageable.getOffset());
        return new PageImpl<>(rows, pageable, total == null ? 0 : total);
    }

    @Transactional(readOnly = true)
    public long openCount() {
        Long n = jdbc.queryForObject("select count(*) from return_requests where tenant_id = ? and status in ('REQUESTED', 'ACCEPTED')",
                Long.class, TenantContext.requireTenantId());
        return n == null ? 0 : n;
    }

    @Transactional(readOnly = true)
    public ReturnView get(UUID id) {
        return jdbc.query(SELECT + " where r.tenant_id = ? and r.id = ?", this::map, TenantContext.requireTenantId(), id).stream().findFirst()
                .orElseThrow(() -> new NotFoundException("Nie znaleziono zgłoszenia."));
    }

    /** Accept or reject a new request; the note is shown to the customer (required when rejecting). */
    @Transactional
    public ReturnView decide(UUID id, boolean accept, String note, long version, UUID actor) {
        ReturnView r = get(id);
        if (r.status() != Status.REQUESTED) throw new BusinessRuleException("ALREADY_DECIDED", "To zgłoszenie zostało już rozpatrzone.");
        String n = trim(note, 2000);
        if (!accept && n == null) throw new BusinessRuleException("NOTE_REQUIRED", "Napisz klientowi, dlaczego zgłoszenie jest odrzucone.");
        Status target = accept ? Status.ACCEPTED : Status.REJECTED;
        update(id, version, "status = ?, merchant_note = ?, decided_at = now()", target.name(), n);
        auditLog.record(AuditEntry.tenant("orders.return." + target.name().toLowerCase(), TenantContext.requireTenantId(), "return", id).with(Map.of("actor", String.valueOf(actor))));
        events.publishEvent(new ReturnChanged(TenantContext.requireTenantId(), id, target));
        return get(id);
    }

    /** The goods are back and the money refunded. */
    @Transactional
    public ReturnView complete(UUID id, String note, long version, UUID actor, Resolution resolution,
            Disposition disposition, String reference) {
        UUID tenant = TenantContext.requireTenantId();
        jdbc.queryForList("select pg_advisory_xact_lock(hashtext(?))", "returns:" + tenant);
        ReturnView r = get(id);
        if (r.status() != Status.ACCEPTED) throw new BusinessRuleException("NOT_ACCEPTED", "Zakończyć można tylko przyjęte zgłoszenie.");
        String n = trim(note, 2000);
        if (resolution == null || disposition == null) {
            throw new BusinessRuleException("RESOLUTION_REQUIRED", "Wybierz sposób rozliczenia i decyzję o towarze.");
        }
        if (r.kind() != Kind.COMPLAINT && (resolution == Resolution.REPAIR || resolution == Resolution.EXCHANGE)) {
            throw new BusinessRuleException("INVALID_RESOLUTION", "Naprawa i wymiana dotyczą reklamacji.");
        }
        String ref = trim(reference, 140);
        if (resolution == Resolution.EXTERNAL && ref == null) {
            throw new BusinessRuleException("REFERENCE_REQUIRED", "Wpisz numer potwierdzenia rozliczenia.");
        }
        if (resolution == Resolution.OPERATOR || resolution == Resolution.EXTERNAL) {
            Boolean pending = jdbc.queryForObject("""
                    select exists(select 1 from order_refunds where tenant_id = ? and order_id = ? and status in ('PENDING','PROCESSING'))
                    """, Boolean.class, tenant, r.orderId());
            if (Boolean.TRUE.equals(pending)) throw new BusinessRuleException("REFUND_PENDING", "Poczekaj na potwierdzenie zwrotu u operatora.");
        }
        if (resolution == Resolution.OPERATOR) {
            Long available = jdbc.queryForObject("""
                    select (select coalesce(sum(amount_minor), 0) from order_refunds
                            where tenant_id = ? and order_id = ? and status = 'SUCCEEDED')
                         - (select coalesce(sum(settled_value_minor), 0) from return_requests
                            where tenant_id = ? and order_id = ? and resolution = 'OPERATOR')
                    """, Long.class, tenant, r.orderId(), tenant, r.orderId());
            if (available == null || available < r.valueMinor()) {
                throw new BusinessRuleException("REFUND_NOT_CONFIRMED", "Brakuje potwierdzonej kwoty. Sprawdź zwroty w zamówieniu.");
            }
        }
        update(id, version, """
                status = 'COMPLETED', completed_at = now(), closing_note = ?, resolution = ?, disposition = ?,
                settlement_reference = ?, settled_value_minor = ?
                """, n, resolution.name(), disposition.name(), resolution == Resolution.EXTERNAL ? ref : null, r.valueMinor());
        if (disposition == Disposition.RESTOCK) {
            OrderView order = orders.get(r.orderId());
            for (Item item : r.items()) {
                UUID variant = order.items().stream().filter(i -> i.id().equals(item.orderItemId()))
                        .map(OrderModel.OrderItemView::variantId).filter(java.util.Objects::nonNull).findFirst()
                        .orElseThrow(() -> new BusinessRuleException("NO_VARIANT", "Brak wariantu. Wybierz przyjęcie bez zmiany zapasu."));
                inventory.change(variant, item.quantity(), pl.shopivo.catalog.MovementReason.RETURN,
                        "Zwrot nr " + r.number(), "Zamówienie #" + r.orderNumber(), actor);
            }
        }
        auditLog.record(AuditEntry.tenant("orders.return.completed", TenantContext.requireTenantId(), "return", id)
                .with(Map.of("actor", String.valueOf(actor))));
        events.publishEvent(new ReturnChanged(TenantContext.requireTenantId(), id, Status.COMPLETED));
        return get(id);
    }

    // ------------------------------------------------------------------------------------------------ internals

    private void update(UUID id, long version, String set, Object... args) {
        List<Object> all = new ArrayList<>(java.util.Arrays.asList(args));
        all.addAll(List.of(TenantContext.requireTenantId(), id, version));
        int n = jdbc.update("update return_requests set " + set + ", version = version + 1 where tenant_id = ? and id = ? and version = ?", all.toArray());
        if (n == 0) throw new ConflictException("VERSION_CONFLICT", "Zgłoszenie zostało w międzyczasie zmienione. Odśwież stronę.");
    }

    private static final String SELECT = """
            select r.*, o.number as order_number, o.email, o.first_name, o.last_name, o.currency
            from return_requests r join orders o on o.id = r.order_id and o.tenant_id = r.tenant_id
            """;

    private ReturnView map(ResultSet rs, int row) throws SQLException {
        return mapWithItems(rs, itemsForReturns(List.of(rs.getObject("id", UUID.class)), false));
    }

    private Map<UUID, List<Item>> itemsForReturns(List<UUID> ids, boolean includePhotos) {
        record Line(UUID claim, UUID product, Item item) {}
        var rows = jdbc.query("""
                select i.order_item_id, oi.name, oi.variant_title, i.quantity,
                       round(p.net / oi.quantity)::bigint,
                       (round(p.net * (p.prior + i.quantity) / oi.quantity)
                         - round(p.net * p.prior / oi.quantity))::bigint, i.return_id, oi.product_id
                from return_request_items i join order_items oi on oi.id = i.order_item_id
                join return_requests rr on rr.id = i.return_id
                cross join lateral (
                    select (oi.line_total_minor - oi.discount_minor)::numeric as net, coalesce(sum(prev.quantity), 0) as prior
                    from return_request_items prev join return_requests earlier on earlier.id = prev.return_id
                    where prev.order_item_id = i.order_item_id and earlier.tenant_id = rr.tenant_id
                      and earlier.status = 'COMPLETED' and earlier.id <> rr.id
                      and (rr.completed_at is null or (earlier.completed_at, earlier.number) < (rr.completed_at, rr.number))
                ) p
                where i.tenant_id = ? and rr.tenant_id = i.tenant_id and oi.tenant_id = i.tenant_id
                  and oi.order_id = rr.order_id and i.return_id = any(?) order by oi.name, oi.position
                """, (r, index) -> new Line(r.getObject(7, UUID.class), r.getObject(8, UUID.class),
                new Item(r.getObject(1, UUID.class), r.getString(2), r.getString(3), r.getInt(4), r.getLong(5), r.getLong(6), null)),
                TenantContext.requireTenantId(), ids.toArray(UUID[]::new));
        Map<UUID, String> photos = includePhotos ? orders.productPhotos(rows.stream().map(Line::product)
                .filter(java.util.Objects::nonNull).distinct().toList()) : Map.of();
        Map<UUID, List<Item>> result = new HashMap<>();
        for (Line row : rows) {
            Item item = row.item();
            String photo = row.product() == null ? null : photos.get(row.product());
            result.computeIfAbsent(row.claim(), ignored -> new ArrayList<>()).add(photo == null ? item :
                    new Item(item.orderItemId(), item.name(), item.variantTitle(), item.quantity(), item.unitPriceMinor(),
                            item.lineValueMinor(), photo));
        }
        return result;
    }

    private ReturnView mapWithItems(ResultSet rs, Map<UUID, List<Item>> lines) throws SQLException {
        UUID id = rs.getObject("id", UUID.class);
        List<Item> items = lines.getOrDefault(id, List.of());
        long value = items.stream().mapToLong(Item::lineValueMinor).sum();
        String name = ((rs.getString("first_name") == null ? "" : rs.getString("first_name")) + " "
                + (rs.getString("last_name") == null ? "" : rs.getString("last_name"))).strip();
        return new ReturnView(id, rs.getLong("number"), rs.getObject("order_id", UUID.class), rs.getLong("order_number"),
                Kind.valueOf(rs.getString("kind")), Status.valueOf(rs.getString("status")), rs.getString("reason"), rs.getString("refund_account"),
                rs.getString("merchant_note"), rs.getString("email"), name, value, rs.getString("currency"), items, ts(rs, "created_at"),
                ts(rs, "decided_at"), ts(rs, "completed_at"), rs.getLong("version"), rs.getString("closing_note"), rs.getString("resolution"),
                rs.getString("disposition"), rs.getString("settlement_reference"), pl.shopivo.shared.CustomerPhotos.read(rs.getString("photos")));
    }

    private static Instant ts(ResultSet rs, String col) throws SQLException {
        Timestamp t = rs.getTimestamp(col);
        return t == null ? null : t.toInstant();
    }

    private static String trim(String s, int max) {
        if (s == null || s.isBlank()) return null;
        String t = s.strip();
        if (t.length() > max) throw new BusinessRuleException("TOO_LONG", "Tekst jest za długi (maks. " + max + " znaków).");
        return t;
    }
}
