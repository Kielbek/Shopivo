package pl.shopivo.privacy;

import java.sql.Array;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pl.shopivo.audit.AuditEntry;
import pl.shopivo.audit.AuditLog;
import pl.shopivo.shared.error.BusinessRuleException;
import pl.shopivo.shared.error.NotFoundException;
import pl.shopivo.shared.tenancy.TenantContext;
import tools.jackson.databind.json.JsonMapper;

/**
 * GDPR requests of a store's customer, handled by the merchant (the store is the controller of its customers' data):
 * a copy of everything the store keeps about the person (art. 15/20) and erasure (art. 17).
 * <p>
 * The person is identified by the e-mail address of the customer record, matched without regard to letter case — the
 * same address links the store account, orders, newsletter, contact messages and cart reminders.
 * <p>
 * Erasure removes the customer record, the store account (with its addresses, sessions and wish list), the newsletter
 * subscription with its deliveries and clicks, contact-form messages and the e-mail saved on carts for reminders; the
 * author of the person's reviews becomes anonymous. Orders, invoices and returns stay unchanged: they are sales
 * records the store may be required to keep. An existing marketing opt-out also stays, so the address is not
 * contacted again.
 */
@Service
public class CustomerDataRequests {

    /** Shown as the author of an erased customer's reviews. */
    static final String ANONYMOUS_AUTHOR = "Klient sklepu";
    /** Columns read as JSON text and written into the copy as JSON. */
    private static final Set<String> JSON_COLUMNS = Set.of("shippingAddress", "billing", "pickupPoint");

    private final JdbcTemplate jdbc;
    private final AuditLog auditLog;
    private final JsonMapper json;

    CustomerDataRequests(JdbcTemplate jdbc, AuditLog auditLog, JsonMapper json) {
        this.jdbc = jdbc;
        this.auditLog = auditLog;
        this.json = json;
    }

    /** What erasure removed, so the panel can tell the merchant. */
    public record Erasure(int accounts, int newsletter, int messages, int carts, int reviews, int orders) {
    }

    /** The customer's personal data as one JSON document (sections in a fixed order). */
    @Transactional
    public Map<String, Object> export(UUID customerId) {
        UUID tenant = TenantContext.requireTenantId();
        String email = email(customerId, tenant);
        String prefix = jdbc.query("select order_prefix from store_preferences where tenant_id = ?",
                rs -> rs.next() ? rs.getString(1) : null, tenant);

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("generatedAt", Instant.now().toString());
        out.put("store", jdbc.queryForObject("select name from tenants where id = ?", String.class, tenant));
        out.put("customer", one("""
                select email, first_name, last_name, phone, company, address_line1, address_line2, postal_code, city, country_code,
                    accepts_marketing, marketing_consent_at, marketing_consent_source, tags, note, orders_count, total_spent_minor,
                    last_order_at, created_at, updated_at
                from customers where id = ? and tenant_id = ?
                """, customerId, tenant));

        Map<String, Object> account = one("""
                select id, email, first_name, last_name, phone, email_verified_at, google_sub is not null as signs_in_with_google,
                    created_at, updated_at
                from customer_accounts where tenant_id = ? and lower(email) = ?
                """, tenant, email);
        if (account != null) {
            UUID accountId = (UUID) account.remove("id");
            account.put("addresses", rows("""
                    select name, company, line1, line2, postal_code, city, country_code, phone, is_default
                    from customer_addresses where tenant_id = ? and account_id = ? order by created_at
                    """, tenant, accountId));
            account.put("wishList", rows("""
                    select p.name as product, w.created_at from customer_wishlist w join products p on p.id = w.product_id
                    where w.tenant_id = ? and w.account_id = ? order by w.created_at
                    """, tenant, accountId));
        }
        out.put("storeAccount", account);

        List<Map<String, Object>> orders = rows("""
                select id, number, created_at, status, payment_status, payment_method, email, phone, first_name, last_name,
                    shipping_address_json::text as shipping_address, billing_json::text as billing, pickup_point_json::text as pickup_point,
                    shipping_method_name, shipping_carrier, tracking_number, customer_note, gift_message, discount_code,
                    subtotal_minor, discount_minor, shipping_minor, total_minor, currency, terms_accepted_at, paid_at, shipped_at,
                    completed_at, canceled_at
                from orders where tenant_id = ? and lower(email) = ? order by created_at
                """, tenant, email);
        for (Map<String, Object> o : orders) {
            UUID orderId = (UUID) o.remove("id");
            o.put("number", (prefix == null ? "" : prefix) + o.get("number"));
            o.put("items", rows("""
                    select name, variant_title, sku, quantity, unit_price_minor, line_total_minor
                    from order_items where tenant_id = ? and order_id = ? order by position
                    """, tenant, orderId));
        }
        out.put("orders", orders);
        out.put("returns", rows("""
                select r.number, (coalesce(?, '') || o.number) as order_number, r.kind, r.status, r.reason, r.refund_account,
                    r.created_at, r.decided_at, r.completed_at
                from return_requests r join orders o on o.id = r.order_id
                where r.tenant_id = ? and lower(o.email) = ? order by r.created_at
                """, prefix, tenant, email));
        out.put("reviews", rows("""
                select p.name as product, r.author_name, r.rating, r.body, r.status, r.reply, r.created_at
                from product_reviews r join orders o on o.id = r.order_id left join products p on p.id = r.product_id
                where r.tenant_id = ? and lower(o.email) = ? order by r.created_at
                """, tenant, email));
        out.put("newsletter", rows("""
                select email, status, source, consent_text, created_at, confirmed_at, unsubscribed_at
                from newsletter_subscribers where tenant_id = ? and lower(email) = ? order by created_at
                """, tenant, email));
        out.put("newsletterEmails", rows("""
                select c.subject, d.status, d.sent_at from newsletter_deliveries d left join newsletter_campaigns c on c.id = d.campaign_id
                where d.tenant_id = ? and lower(d.email) = ? order by d.sent_at
                """, tenant, email));
        out.put("marketingOptOut", one("select created_at from marketing_opt_outs where tenant_id = ? and lower(email) = ?", tenant, email));
        out.put("contactMessages", rows("""
                select name, email, phone, order_number, subject, message, created_at, replied_at
                from store_messages where tenant_id = ? and lower(email) = ? order by created_at
                """, tenant, email));
        out.put("backInStock", rows("""
                select p.name as product, a.email, a.created_at, a.notified_at
                from stock_alerts a left join product_variants v on v.id = a.variant_id left join products p on p.id = v.product_id
                where a.tenant_id = ? and a.email = ? order by a.created_at
                """, tenant, email));
        out.put("cartReminders", rows("""
                select contact_email, contact_consent, contact_at, reminder_sent_at, status
                from carts where tenant_id = ? and lower(contact_email) = ? order by created_at
                """, tenant, email));

        auditLog.record(AuditEntry.tenant("customer.data_exported", tenant, "customer", customerId));
        return out;
    }

    /**
     * Erases the person's data (see the class description). {@code confirmEmail} must repeat the customer's address —
     * the panel asks for it, so a misclick cannot erase anyone.
     */
    @Transactional
    public Erasure erase(UUID customerId, String confirmEmail) {
        UUID tenant = TenantContext.requireTenantId();
        String email = email(customerId, tenant);
        if (confirmEmail == null || !confirmEmail.strip().equalsIgnoreCase(email)) {
            throw new BusinessRuleException("CONFIRMATION_MISMATCH", "Wpisz adres e-mail klienta, aby potwierdzić usunięcie danych.");
        }

        // Store account: addresses, sessions, sign-in links and the wish list go with it (ON DELETE CASCADE)
        int accounts = jdbc.update("delete from customer_accounts where tenant_id = ? and lower(email) = ?", tenant, email);

        // Newsletter: deliveries and clicks point at the subscriber without a foreign key, so they go first
        List<UUID> subscribers = jdbc.queryForList("select id from newsletter_subscribers where tenant_id = ? and lower(email) = ?",
                UUID.class, tenant, email);
        if (!subscribers.isEmpty()) {
            UUID[] ids = subscribers.toArray(UUID[]::new);
            jdbc.update("delete from newsletter_clicks where tenant_id = ? and subscriber_id = any(?)", tenant, ids);
            jdbc.update("delete from newsletter_deliveries where tenant_id = ? and subscriber_id = any(?)", tenant, ids);
        }
        jdbc.update("delete from newsletter_deliveries where tenant_id = ? and lower(email) = ?", tenant, email);
        int newsletter = jdbc.update("delete from newsletter_subscribers where tenant_id = ? and lower(email) = ?", tenant, email);

        int messages = jdbc.update("delete from store_messages where tenant_id = ? and lower(email) = ?", tenant, email);
        jdbc.update("delete from stock_alerts where tenant_id = ? and email = ?", tenant, email);
        int carts = jdbc.update("""
                update carts set contact_email = null, contact_consent = false, contact_at = null
                where tenant_id = ? and lower(contact_email) = ?
                """, tenant, email);
        int reviews = jdbc.update("""
                update product_reviews r set author_name = ? from orders o
                where r.tenant_id = ? and o.id = r.order_id and lower(o.email) = ? and r.author_name <> ?
                """, ANONYMOUS_AUTHOR, tenant, email, ANONYMOUS_AUTHOR);
        // Unused review invitations carry a link token for this person's orders
        jdbc.update("""
                delete from review_invitations i using orders o
                where i.tenant_id = ? and o.id = i.order_id and lower(o.email) = ?
                """, tenant, email);
        Integer orders = jdbc.queryForObject("select count(*) from orders where tenant_id = ? and lower(email) = ?", Integer.class, tenant, email);

        jdbc.update("delete from customers where id = ? and tenant_id = ?", customerId, tenant);
        // No e-mail in the audit metadata: the entry must not keep what was just erased
        auditLog.record(new AuditEntry("customer.erased", tenant, "customer", customerId.toString(),
                Map.of("accounts", accounts, "newsletter", newsletter, "messages", messages, "carts", carts, "reviews", reviews)));
        return new Erasure(accounts, newsletter, messages, carts, reviews, orders == null ? 0 : orders);
    }

    // ------------------------------------------------------------------------------------------------ helpers

    private String email(UUID customerId, UUID tenant) {
        String email = jdbc.query("select lower(email) from customers where id = ? and tenant_id = ?",
                rs -> rs.next() ? rs.getString(1) : null, customerId, tenant);
        if (email == null) throw new NotFoundException("Nie znaleziono klienta.");
        return email;
    }

    private Map<String, Object> one(String sql, Object... args) {
        List<Map<String, Object>> list = rows(sql, args);
        return list.isEmpty() ? null : list.getFirst();
    }

    /** Rows with camelCase keys and JSON-friendly values (ISO timestamps, parsed JSON columns, lists for arrays). */
    private List<Map<String, Object>> rows(String sql, Object... args) {
        List<Map<String, Object>> out = new ArrayList<>();
        for (Map<String, Object> row : jdbc.queryForList(sql, args)) {
            Map<String, Object> clean = new LinkedHashMap<>();
            row.forEach((k, v) -> {
                String key = camel(k);
                clean.put(key, v instanceof String text && JSON_COLUMNS.contains(key) ? json.readTree(text) : value(v));
            });
            out.add(clean);
        }
        return out;
    }

    private Object value(Object v) {
        try {
            return switch (v) {
                case null -> null;
                case Timestamp t -> t.toInstant().toString();
                case Array a -> Arrays.asList((Object[]) a.getArray());
                default -> v;
            };
        } catch (SQLException e) {
            throw new IllegalStateException("Could not read an array column", e);
        }
    }

    private static String camel(String column) {
        StringBuilder b = new StringBuilder();
        boolean up = false;
        for (char c : column.toCharArray()) {
            if (c == '_') {
                up = true;
            } else {
                b.append(up ? Character.toUpperCase(c) : c);
                up = false;
            }
        }
        return b.toString();
    }
}
