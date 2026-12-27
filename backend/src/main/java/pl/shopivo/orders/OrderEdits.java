package pl.shopivo.orders;

import java.time.Instant;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pl.shopivo.audit.AuditEntry;
import pl.shopivo.audit.AuditLog;
import pl.shopivo.catalog.CatalogLookup;
import pl.shopivo.catalog.CatalogLookup.VariantSnapshot;
import pl.shopivo.catalog.Inventory;
import pl.shopivo.catalog.ProductStatus;
import pl.shopivo.catalog.ProductType;
import pl.shopivo.customers.Customers;
import pl.shopivo.orders.OrderModel.Address;
import pl.shopivo.orders.OrderModel.OrderView;
import pl.shopivo.shared.error.BusinessRuleException;
import pl.shopivo.shared.error.ConflictException;
import pl.shopivo.shared.error.NotFoundException;
import pl.shopivo.shared.persistence.UuidV7;
import pl.shopivo.shared.tenancy.TenantContext;
import pl.shopivo.stores.Stores;
import tools.jackson.databind.json.JsonMapper;

/**
 * Changing an order after it was placed (panel): its products and quantities, and the delivery address. Only before it
 * ships and before a label or an invoice exists, so what the courier and the invoice carry never disagrees with the order.
 *
 * <p>Lines already in the order keep the price they were sold at (and their share of the discount); added products are
 * priced from the catalog now, without a discount. Delivery and other fees stay as they were. Stock reservations follow
 * the new quantities. When the order was already paid, the difference between the new total and what the customer paid
 * stays visible until the merchant settles it.
 */
@Service
public class OrderEdits {

    private final JdbcTemplate jdbc;
    private final CatalogLookup catalog;
    private final Inventory inventory;
    private final Customers customers;
    private final Stores stores;
    private final Orders orders;
    private final AuditLog auditLog;
    private final ApplicationEventPublisher events;
    private final JsonMapper json;
    private final pl.shopivo.stores.OssVat oss;

    OrderEdits(JdbcTemplate jdbc, CatalogLookup catalog, Inventory inventory, Customers customers, Stores stores, Orders orders,
            AuditLog auditLog, ApplicationEventPublisher events, JsonMapper json, pl.shopivo.stores.OssVat oss) {
        this.oss = oss;
        this.jdbc = jdbc;
        this.catalog = catalog;
        this.inventory = inventory;
        this.customers = customers;
        this.stores = stores;
        this.orders = orders;
        this.auditLog = auditLog;
        this.events = events;
        this.json = json;
    }

    /** An order line after the edit: {@code itemId} for a line already in the order, {@code variantId} for a new one. */
    public record EditLine(UUID itemId, UUID variantId, int quantity) {
    }

    /** What can be changed now, and the payment difference (null when the order is not paid). */
    public record EditState(boolean itemsEditable, String itemsReason, boolean addressEditable, String addressReason,
            Long paidMinor, Long balanceMinor) {
    }

    public record PreviewLine(UUID itemId, UUID variantId, String name, String variantTitle, String sku, int quantity,
            int previousQuantity, long unitPriceMinor, long lineTotalMinor, long discountMinor, String problem) {
    }

    /** {@code balanceMinor}: positive — the customer pays more; negative — the store returns; null — not paid yet. */
    public record Preview(List<PreviewLine> lines, long subtotalMinor, long discountMinor, long feesMinor, long totalMinor,
            long taxMinor, long previousTotalMinor, Long balanceMinor, boolean changed, boolean valid) {
    }

    private record Head(UUID id, long number, String status, String paymentStatus, UUID customerId, long shipping, long fee,
            long gift, long wrap, long total, Long paid, boolean hasShipping, long version, long giftCard, String vatCountry) {

        long fees() {
            return shipping + fee + gift + wrap;
        }
    }

    private record Item(UUID id, UUID variantId, UUID productId, String name, String variantTitle, String sku, int quantity,
            long unit, int vat, long discount, int reserved, int position) {
    }

    /** A line of the planned order; {@code item} is null for an added product. */
    private record Planned(Item item, VariantSnapshot variant, int quantity, long unit, int vat, long discount, String problem) {

        long total() {
            return unit * quantity;
        }

        int previous() {
            return item == null ? 0 : item.quantity();
        }
    }

    // ------------------------------------------------------------------------------------------------ state

    @Transactional(readOnly = true)
    public EditState state(UUID orderId) {
        UUID tenant = TenantContext.requireTenantId();
        Head o = head(tenant, orderId, false);
        String blocked = blocked(tenant, o);
        String items = blocked != null ? blocked : o.giftCard() > 0 ? GIFT_CARD_PAID : invoiced(tenant, orderId)
                ? "Do zamówienia wystawiono fakturę. Zmiana produktów rozjechałaby się z fakturą — wystaw korektę w programie do faktur." : null;
        String address = blocked != null ? blocked : o.hasShipping() ? null : "Zamówienie nie ma dostawy.";
        Long balance = o.paid() == null || !"PAID".equals(o.paymentStatus()) ? null : o.total() - o.paid();
        return new EditState(items == null, items, address == null, address, "PAID".equals(o.paymentStatus()) ? o.paid() : null, balance);
    }

    // ------------------------------------------------------------------------------------------------ items

    @Transactional(readOnly = true)
    public Preview preview(UUID orderId, List<EditLine> lines) {
        UUID tenant = TenantContext.requireTenantId();
        Head o = head(tenant, orderId, false);
        requireItemsEditable(tenant, o);
        return summary(o, plan(tenant, o, lines));
    }

    @Transactional
    public OrderView apply(UUID orderId, List<EditLine> lines, long version, boolean notifyCustomer, UUID actor) {
        UUID tenant = TenantContext.requireTenantId();
        Head o = head(tenant, orderId, true);
        if (o.version() != version) {
            throw new ConflictException("VERSION_CONFLICT", "Zamówienie zostało w międzyczasie zmienione. Odśwież stronę.");
        }
        requireItemsEditable(tenant, o);
        List<Planned> plan = plan(tenant, o, lines);
        Preview summary = summary(o, plan);
        if (!summary.changed()) throw new BusinessRuleException("NO_CHANGES", "Nic nie zmieniono.");
        for (Planned p : plan) {
            if (p.problem() != null) throw new BusinessRuleException("INSUFFICIENT_STOCK", p.problem());
        }

        List<String> changes = new ArrayList<>();
        List<Item> before = items(tenant, orderId);
        Set<UUID> kept = new HashSet<>();
        int position = plan.stream().filter(p -> p.item() != null).mapToInt(p -> p.item().position()).max().orElse(-1) + 1;
        for (Planned p : plan) {
            Item it = p.item();
            String label = label(it == null ? p.variant().productName() : it.name(), it == null ? p.variant().variantTitle() : it.variantTitle());
            if (it == null) {
                boolean reserved = reserve(p.variant(), p.quantity());
                UUID id = UuidV7.generate();
                jdbc.update("""
                        insert into order_items (id, tenant_id, order_id, product_id, variant_id, name, variant_title, sku, quantity,
                            unit_price_minor, vat_rate_bps, line_total_minor, reserved_qty, position, discount_minor, unit_cost_minor)
                        values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, (select cost_minor from product_variants where id = ? and tenant_id = ?))
                        """, id, tenant, orderId, p.variant().productId(), p.variant().variantId(), p.variant().productName(),
                        p.variant().variantTitle().isEmpty() ? null : p.variant().variantTitle(), p.variant().sku(), p.quantity(), p.unit(),
                        p.vat(), p.total(), reserved ? p.quantity() : 0, position++, p.variant().variantId(), tenant);
                changes.add("dodano " + p.quantity() + " × " + label);
                continue;
            }
            kept.add(it.id());
            int delta = p.quantity() - it.quantity();
            if (delta == 0) continue;
            int reservedQty = it.reserved();
            if (delta > 0 && p.variant() != null && reserve(p.variant(), delta)) reservedQty += delta;
            if (delta < 0 && reservedQty > p.quantity()) {
                inventory.release(it.variantId(), reservedQty - p.quantity());
                reservedQty = p.quantity();
            }
            jdbc.update("""
                    update order_items set quantity = ?, line_total_minor = ?, discount_minor = ?, reserved_qty = ?
                    where id = ? and tenant_id = ?""", p.quantity(), p.total(), p.discount(), reservedQty, it.id(), tenant);
            changes.add(label + ": " + it.quantity() + " → " + p.quantity() + " szt.");
        }
        for (Item it : before) {
            if (kept.contains(it.id())) continue;
            if (it.reserved() > 0 && it.variantId() != null) inventory.release(it.variantId(), it.reserved());
            jdbc.update("delete from order_items where id = ? and tenant_id = ?", it.id(), tenant);
            changes.add("usunięto " + label(it.name(), it.variantTitle()));
        }
        jdbc.update("""
                update orders set subtotal_minor = ?, discount_minor = ?, total_minor = ?, tax_minor = ?, updated_at = now(), version = version + 1
                where id = ? and tenant_id = ?""", summary.subtotalMinor(), summary.discountMinor(), summary.totalMinor(), summary.taxMinor(),
                orderId, tenant);
        String currency = stores.current().defaultCurrency();
        String message = "Zmieniono produkty: " + String.join(", ", changes) + ". Razem: " + OrderPlacement.money(o.total(), currency)
                + " → " + OrderPlacement.money(summary.totalMinor(), currency) + ".";
        Orders.event(jdbc, tenant, orderId, "EDITED", message.length() > 1000 ? message.substring(0, 997) + "…" : message, false, actor);
        if (o.customerId() != null && summary.totalMinor() != o.total()) {
            customers.recordOrder(o.customerId(), 0, summary.totalMinor() - o.total(), Instant.now());
        }
        auditLog.record(AuditEntry.tenant("order.edited", tenant, "order", orderId)
                .with(Map.of("previousTotalMinor", o.total(), "totalMinor", summary.totalMinor())));
        events.publishEvent(new OrderEvents.OrderEdited(tenant, orderId, o.total(), notifyCustomer));
        return orders.get(orderId);
    }

    // ------------------------------------------------------------------------------------------------ address

    @Transactional
    public OrderView changeAddress(UUID orderId, Address address, long version, UUID actor) {
        UUID tenant = TenantContext.requireTenantId();
        Head o = head(tenant, orderId, true);
        if (o.version() != version) {
            throw new ConflictException("VERSION_CONFLICT", "Zamówienie zostało w międzyczasie zmienione. Odśwież stronę.");
        }
        String blocked = blocked(tenant, o);
        if (blocked != null) throw new BusinessRuleException("ORDER_NOT_EDITABLE", blocked);
        if (!o.hasShipping()) throw new BusinessRuleException("ORDER_NOT_EDITABLE", "Zamówienie nie ma dostawy.");
        Address valid = OrderPlacement.validateAddress(address, "dostawy");
        // the country set the order's VAT (OSS) and its shipping method: it stays as ordered
        String ordered = jdbc.queryForObject("select coalesce(shipping_address_json::jsonb ->> 'countryCode', 'PL') from orders where id = ? and tenant_id = ?",
                String.class, orderId, tenant);
        if (!valid.countryCode().equals(ordered)) {
            throw new BusinessRuleException("COUNTRY_NOT_EDITABLE", "Kraju dostawy nie można zmienić: od niego zależą VAT i sposób dostawy. "
                    + "Kraj w zamówieniu: " + ShippingCountries.name(ordered) + ".");
        }
        jdbc.update("update orders set shipping_address_json = ?, updated_at = now(), version = version + 1 where id = ? and tenant_id = ?",
                json.writeValueAsString(valid), orderId, tenant);
        Orders.event(jdbc, tenant, orderId, "EDITED", "Zmieniono adres dostawy: " + valid.name() + ", " + valid.line1()
                + (valid.line2() == null ? "" : " " + valid.line2()) + ", " + valid.postalCode() + " " + valid.city(), false, actor);
        auditLog.record(AuditEntry.tenant("order.address.changed", tenant, "order", orderId));
        return orders.get(orderId);
    }

    // ------------------------------------------------------------------------------------------------ payment difference

    /** The merchant collected the extra payment or returned the difference (outside the store): the order is settled. */
    @Transactional
    public OrderView settle(UUID orderId, long version, UUID actor) {
        UUID tenant = TenantContext.requireTenantId();
        Head o = head(tenant, orderId, true);
        if (o.version() != version) {
            throw new ConflictException("VERSION_CONFLICT", "Zamówienie zostało w międzyczasie zmienione. Odśwież stronę.");
        }
        if (!"PAID".equals(o.paymentStatus()) || o.paid() == null || o.paid() == o.total()) {
            throw new BusinessRuleException("NOTHING_TO_SETTLE", "Zamówienie nie ma różnicy do rozliczenia.");
        }
        long diff = o.total() - o.paid();
        String currency = stores.current().defaultCurrency();
        jdbc.update("update orders set paid_minor = total_minor, updated_at = now(), version = version + 1 where id = ? and tenant_id = ?",
                orderId, tenant);
        Orders.event(jdbc, tenant, orderId, "PAYMENT", diff > 0
                ? "Otrzymano dopłatę " + OrderPlacement.money(diff, currency)
                : "Zwrócono klientowi różnicę " + OrderPlacement.money(-diff, currency), false, actor);
        auditLog.record(AuditEntry.tenant("order.balance.settled", tenant, "order", orderId).with(Map.of("amountMinor", diff)));
        return orders.get(orderId);
    }

    // ------------------------------------------------------------------------------------------------ calculation

    private List<Planned> plan(UUID tenant, Head o, List<EditLine> raw) {
        if (raw == null || raw.isEmpty()) {
            throw new BusinessRuleException("EMPTY_ORDER", "Zamówienie musi mieć co najmniej jeden produkt. Aby z niego zrezygnować, anuluj je.");
        }
        Map<UUID, Item> current = new LinkedHashMap<>();
        for (Item it : items(tenant, o.id())) current.put(it.id(), it);
        Map<UUID, Integer> existing = new LinkedHashMap<>();
        Map<UUID, Integer> added = new LinkedHashMap<>();
        for (EditLine l : raw) {
            if (l == null || l.quantity() < 0 || l.quantity() > Carts.MAX_QUANTITY || (l.itemId() == null) == (l.variantId() == null)) {
                throw new BusinessRuleException("INVALID_QUANTITY", "Nieprawidłowa ilość.");
            }
            if (l.itemId() != null) {
                if (!current.containsKey(l.itemId())) throw new BusinessRuleException("INVALID_LINE", "Tej pozycji nie ma już w zamówieniu. Odśwież stronę.");
                existing.merge(l.itemId(), l.quantity(), Integer::sum);
            } else if (l.quantity() > 0) {
                added.merge(l.variantId(), l.quantity(), Integer::sum);
            }
        }
        // A product added again goes onto its existing line (at the price it was sold at)
        for (var it : current.values()) {
            Integer more = it.variantId() == null ? null : added.remove(it.variantId());
            if (more != null) existing.merge(it.id(), more, Integer::sum);
        }
        Set<UUID> variantIds = new HashSet<>(added.keySet());
        current.values().forEach(it -> { if (it.variantId() != null) variantIds.add(it.variantId()); });
        Map<UUID, VariantSnapshot> variants = catalog.variants(variantIds);
        boolean grossPrices = stores.currentSettings().pricesIncludeTax();

        List<Planned> plan = new ArrayList<>();
        for (Item it : current.values()) {
            Integer q = existing.get(it.id());
            if (q == null || q == 0) continue;
            VariantSnapshot v = it.variantId() == null ? null : variants.get(it.variantId());
            int delta = q - it.quantity();
            String problem = null;
            if (delta > 0 && v == null) problem = "Produktu „" + it.name() + "” nie ma już w katalogu — nie można zwiększyć jego ilości.";
            else if (delta > 0 && !v.canSell(delta)) problem = shortage(v);
            long discount = q == it.quantity() ? it.discount() : Math.min(it.unit() * q, Math.round(it.discount() * (double) q / it.quantity()));
            plan.add(new Planned(it, v, q, it.unit(), it.vat(), discount, problem));
        }
        for (var e : added.entrySet()) {
            VariantSnapshot v = variants.get(e.getKey());
            if (v == null || v.status() == ProductStatus.ARCHIVED) {
                throw new BusinessRuleException("PRODUCT_UNAVAILABLE", "Jeden z dodanych produktów nie jest już dostępny.");
            }
            if (v.type() == ProductType.PHYSICAL && !o.hasShipping()) {
                throw new BusinessRuleException("SHIPPING_REQUIRED", "Zamówienie nie ma dostawy, więc nie można dodać do niego produktu do wysłania.");
            }
            plan.add(new Planned(null, v, e.getValue(), OrderPlacement.grossUnitPrice(v, grossPrices), oss.forOrder(o.vatCountry()).rate(v.vatRateBps()), 0,
                    v.canSell(e.getValue()) ? null : shortage(v)));
        }
        if (plan.isEmpty()) {
            throw new BusinessRuleException("EMPTY_ORDER", "Zamówienie musi mieć co najmniej jeden produkt. Aby z niego zrezygnować, anuluj je.");
        }
        if (plan.size() > Carts.MAX_LINES) throw new BusinessRuleException("TOO_MANY_LINES", "Za dużo pozycji w zamówieniu.");
        return plan;
    }

    private Preview summary(Head o, List<Planned> plan) {
        long subtotal = 0;
        long discount = 0;
        long tax = 0;
        boolean changed = false;
        Set<UUID> keptItems = new HashSet<>();
        List<PreviewLine> lines = new ArrayList<>();
        for (Planned p : plan) {
            subtotal += p.total();
            discount += p.discount();
            tax += OrderPlacement.includedVat(p.total() - p.discount(), p.vat());
            changed |= p.item() == null || p.quantity() != p.item().quantity();
            if (p.item() != null) keptItems.add(p.item().id());
            Item it = p.item();
            lines.add(new PreviewLine(it == null ? null : it.id(), it == null ? p.variant().variantId() : it.variantId(),
                    it == null ? p.variant().productName() : it.name(),
                    it == null ? (p.variant().variantTitle().isEmpty() ? null : p.variant().variantTitle()) : it.variantTitle(),
                    it == null ? p.variant().sku() : it.sku(), p.quantity(), p.previous(), p.unit(), p.total(), p.discount(), p.problem()));
        }
        int currentCount = jdbc.queryForObject("select count(*) from order_items where order_id = ? and tenant_id = ?", Integer.class,
                o.id(), TenantContext.requireTenantId());
        changed |= keptItems.size() != currentCount;
        int vat = oss.forOrder(o.vatCountry()).rate(OrderPlacement.SERVICE_VAT_BPS);
        tax += OrderPlacement.includedVat(o.shipping(), vat) + OrderPlacement.includedVat(o.fee(), vat)
                + OrderPlacement.includedVat(o.gift(), vat) + OrderPlacement.includedVat(o.wrap(), vat);
        long total = subtotal - discount + o.fees();
        Long balance = "PAID".equals(o.paymentStatus()) && o.paid() != null ? total - o.paid() : null;
        boolean valid = plan.stream().allMatch(p -> p.problem() == null);
        return new Preview(lines, subtotal, discount, o.fees(), total, tax, o.total(), balance, changed, valid);
    }

    private boolean reserve(VariantSnapshot v, int quantity) {
        try {
            return v.trackInventory() && inventory.reserve(v.variantId(), quantity, v.allowBackorder());
        } catch (BusinessRuleException ex) {
            throw new BusinessRuleException("INSUFFICIENT_STOCK", shortage(v));
        }
    }

    private static String shortage(VariantSnapshot v) {
        int available = v.available() == null ? 0 : Math.max(v.available(), 0);
        return available == 0 ? "Produktu „" + label(v.productName(), v.variantTitle()) + "” nie ma na stanie."
                : "Na stanie jest tylko " + available + " szt. produktu „" + label(v.productName(), v.variantTitle()) + "”.";
    }

    private static final String GIFT_CARD_PAID = "Zamówienie opłacono kartą podarunkową. Zmiana produktów wymagałaby przeliczenia salda karty — anuluj zamówienie (saldo wróci na kartę) i złóż nowe.";

    private static String label(String name, String variantTitle) {
        return variantTitle == null || variantTitle.isBlank() ? name : name + " — " + variantTitle;
    }

    private void requireItemsEditable(UUID tenant, Head o) {
        String blocked = blocked(tenant, o);
        if (blocked != null) throw new BusinessRuleException("ORDER_NOT_EDITABLE", blocked);
        if (o.giftCard() > 0) throw new BusinessRuleException("ORDER_GIFT_CARD", GIFT_CARD_PAID);
        if (invoiced(tenant, o.id())) {
            throw new BusinessRuleException("ORDER_INVOICED", "Do zamówienia wystawiono fakturę. Zmiana produktów rozjechałaby się z fakturą — wystaw korektę w programie do faktur.");
        }
    }

    /** Why the order cannot be changed at all now, or null. */
    private String blocked(UUID tenant, Head o) {
        switch (o.status()) {
            case "SHIPPED", "COMPLETED" -> {
                return "Zamówienie zostało już wysłane.";
            }
            case "CANCELED" -> {
                return "Zamówienie jest anulowane.";
            }
            default -> {
            }
        }
        if ("REFUNDED".equals(o.paymentStatus())) return "Płatność za zamówienie została zwrócona.";
        boolean label = Boolean.TRUE.equals(jdbc.queryForObject("""
                select exists(select 1 from shipments where tenant_id = ? and order_id = ? and status not in ('CANCELED', 'FAILED'))
                """, Boolean.class, tenant, o.id()));
        return label ? "Do zamówienia utworzono przesyłkę. Anuluj ją, aby zmienić zamówienie." : null;
    }

    private boolean invoiced(UUID tenant, UUID orderId) {
        return Boolean.TRUE.equals(jdbc.queryForObject("""
                select exists(select 1 from order_invoices where tenant_id = ? and order_id = ? and status = 'ISSUED')
                """, Boolean.class, tenant, orderId));
    }

    private Head head(UUID tenant, UUID orderId, boolean lock) {
        List<Head> found = jdbc.query("select * from orders where id = ? and tenant_id = ?" + (lock ? " for update" : ""), (rs, i) -> new Head(
                rs.getObject("id", UUID.class), rs.getLong("number"), rs.getString("status"), rs.getString("payment_status"),
                rs.getObject("customer_id", UUID.class), rs.getLong("shipping_minor"), rs.getLong("payment_fee_minor"),
                rs.getLong("gift_fee_minor"), rs.getLong("gift_wrap_fee_minor"), rs.getLong("total_minor"),
                rs.getObject("paid_minor") == null ? null : rs.getLong("paid_minor"),
                rs.getString("shipping_address_json") != null || rs.getString("shipping_method_name") != null, rs.getLong("version"),
                rs.getLong("gift_card_minor"), rs.getString("vat_country")),
                orderId, tenant);
        if (found.isEmpty()) throw new NotFoundException("Nie znaleziono zamówienia.");
        return found.getFirst();
    }

    private List<Item> items(UUID tenant, UUID orderId) {
        return jdbc.query("select * from order_items where order_id = ? and tenant_id = ? order by position", (rs, i) -> new Item(
                rs.getObject("id", UUID.class), rs.getObject("variant_id", UUID.class), rs.getObject("product_id", UUID.class),
                rs.getString("name"), rs.getString("variant_title"), rs.getString("sku"), rs.getInt("quantity"),
                rs.getLong("unit_price_minor"), rs.getInt("vat_rate_bps"), rs.getLong("discount_minor"), rs.getInt("reserved_qty"),
                rs.getInt("position")), orderId, tenant);
    }
}
