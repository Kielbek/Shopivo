package pl.shopivo.activity;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.UUID;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import pl.shopivo.shared.tenancy.TenantContext;

/**
 * What happened in the current store lately and still needs a look. Each kind is included only when the caller may
 * see it (the controller passes what the member's role allows). Items carry no more personal data than the panel's
 * own lists show: a customer's name, never an address or a message body beyond a short preview.
 */
@Service
public class StoreActivity {

    /** How far back the feed looks. */
    static final int DAYS = 14;
    static final int LIMIT = 30;

    public enum Kind { ORDER, MESSAGE, RETURN, PAYMENT_FAILED, LOW_STOCK }

    /**
     * {@code ref}: what the panel opens (order id, message id, return id, product id); {@code number}: an order or
     * return number when there is one; {@code amountMinor}/{@code currency}: an order's total.
     */
    public record Item(String id, Kind kind, Instant at, String ref, Long number, String title, String detail,
            Long amountMinor, String currency) {
    }

    public record Access(boolean orders, boolean customers, boolean products) {
    }

    private final JdbcTemplate jdbc;

    StoreActivity(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Transactional(readOnly = true)
    public List<Item> recent(Access access) {
        UUID tenant = TenantContext.requireTenantId();
        List<Item> items = new ArrayList<>();
        if (access.orders()) {
            // New orders not yet taken care of
            items.addAll(jdbc.query("""
                    select id, number, first_name, last_name, total_minor, currency, created_at, item_count from (
                      select o.id, o.number, o.first_name, o.last_name, o.total_minor, o.currency, o.created_at,
                             (select coalesce(sum(quantity), 0) from order_items i where i.tenant_id = o.tenant_id and i.order_id = o.id) as item_count
                      from orders o where o.tenant_id = ? and o.status = 'NEW' and o.created_at > now() - make_interval(days => ?)
                      order by o.created_at desc limit ?) x
                    """, (rs, i) -> new Item("order:" + rs.getString("id"), Kind.ORDER, rs.getTimestamp("created_at").toInstant(),
                    rs.getString("id"), rs.getLong("number"), "Nowe zamówienie #" + rs.getLong("number"),
                    name(rs.getString("first_name"), rs.getString("last_name")) + " · " + pieces(rs.getLong("item_count")),
                    rs.getLong("total_minor"), rs.getString("currency")), tenant, DAYS, LIMIT));
            // Return and complaint requests waiting for a decision
            items.addAll(jdbc.query("""
                    select r.id, r.number, r.kind, r.created_at, o.number as order_number
                    from return_requests r join orders o on o.id = r.order_id
                    where r.tenant_id = ? and r.status = 'REQUESTED' order by r.created_at desc limit ?
                    """, (rs, i) -> new Item("return:" + rs.getString("id"), Kind.RETURN, rs.getTimestamp("created_at").toInstant(),
                    rs.getString("id"), rs.getLong("number"),
                    ("COMPLAINT".equals(rs.getString("kind")) ? "Nowa reklamacja #" : "Nowy zwrot #") + rs.getLong("number"),
                    "Do zamówienia #" + rs.getLong("order_number"), null, null), tenant, LIMIT));
            // Online payments that failed on orders still waiting for payment
            items.addAll(jdbc.query("""
                    select p.id, p.created_at, p.amount_minor, p.currency, o.id as order_id, o.number
                    from order_payments p join orders o on o.id = p.order_id
                    where p.tenant_id = ? and p.status = 'FAILED' and o.payment_status = 'UNPAID' and o.status <> 'CANCELED'
                      and p.created_at > now() - make_interval(days => ?)
                    order by p.created_at desc limit ?
                    """, (rs, i) -> new Item("payment:" + rs.getString("id"), Kind.PAYMENT_FAILED, rs.getTimestamp("created_at").toInstant(),
                    rs.getString("order_id"), rs.getLong("number"), "Nieudana płatność — zamówienie #" + rs.getLong("number"),
                    "Klient może spróbować zapłacić ponownie z linku w e-mailu.", rs.getLong("amount_minor"), rs.getString("currency")),
                    tenant, DAYS, LIMIT));
        }
        if (access.customers()) {
            items.addAll(jdbc.query("""
                    select id, name, subject, message, created_at from store_messages
                    where tenant_id = ? and read_at is null and archived_at is null order by created_at desc limit ?
                    """, (rs, i) -> new Item("message:" + rs.getString("id"), Kind.MESSAGE, rs.getTimestamp("created_at").toInstant(),
                    rs.getString("id"), null, "Wiadomość od " + rs.getString("name"),
                    preview(rs.getString("subject") != null ? rs.getString("subject") : rs.getString("message")), null, null),
                    tenant, LIMIT));
        }
        if (access.products()) {
            // Variants on sale whose available stock fell to the alert threshold (same rule as "Do uzupełnienia")
            items.addAll(jdbc.query("""
                    select i.variant_id, p.id as product_id, p.name, v.option_values_json, i.on_hand - i.reserved as available, i.updated_at
                    from inventory_items i join product_variants v on v.id = i.variant_id join products p on p.id = v.product_id
                    where i.tenant_id = ? and not i.derived and i.on_hand - i.reserved <= i.low_stock_threshold and p.status = 'ACTIVE'
                      and v.track_inventory and not v.allow_backorder
                    order by i.updated_at desc limit ?
                    """, (rs, i) -> {
                int available = Math.max(0, rs.getInt("available"));
                return new Item("stock:" + rs.getString("variant_id"), Kind.LOW_STOCK, rs.getTimestamp("updated_at").toInstant(),
                        rs.getString("product_id"), null, available == 0 ? "Wyprzedane: " + rs.getString("name") : "Kończy się: " + rs.getString("name"),
                        available == 0 ? "Brak w magazynie — klienci nie mogą kupić." : "Zostało " + available + " szt. w magazynie", null, null);
            }, tenant, LIMIT));
        }
        items.sort(Comparator.comparing(Item::at).reversed());
        return items.size() > LIMIT ? items.subList(0, LIMIT) : items;
    }

    private static String name(String first, String last) {
        String n = ((first == null ? "" : first) + " " + (last == null ? "" : last)).trim();
        return n.isEmpty() ? "Klient" : n;
    }

    private static String pieces(long n) {
        return n + " szt.";
    }

    private static String preview(String text) {
        if (text == null) return "";
        String t = text.replaceAll("\\s+", " ").trim();
        return t.length() > 90 ? t.substring(0, 89) + "…" : t;
    }
}
