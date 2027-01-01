package pl.shopivo.orders;

import java.text.NumberFormat;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pl.shopivo.audit.AuditEntry;
import pl.shopivo.audit.AuditLog;
import pl.shopivo.email.EmailMessage;
import pl.shopivo.email.EmailSender;
import pl.shopivo.email.EmailTemplates;
import pl.shopivo.newsletter.MarketingConsents;
import pl.shopivo.orders.OrderModel.CartView;
import pl.shopivo.shared.mail.MailText;
import pl.shopivo.shared.crypto.Tokens;
import pl.shopivo.shared.error.BusinessRuleException;
import pl.shopivo.shared.error.NotFoundException;
import pl.shopivo.shared.plan.PlanFeature;
import pl.shopivo.shared.plan.PlanFeatures;
import pl.shopivo.shared.tenancy.TenantContext;
import pl.shopivo.stores.StoreView;
import pl.shopivo.stores.Stores;

/**
 * Abandoned cart reminders. The checkout page records the e-mail typed in (and whether the marketing consent box is
 * ticked) on the cart; when the store has reminders switched on, one e-mail goes out after the chosen delay to carts
 * that were not ordered — only to addresses that may receive marketing (a confirmed newsletter subscription, or the
 * consent ticked at checkout and not withdrawn since). The e-mail lists the products and carries a link that restores
 * the cart in any browser, plus an unsubscribe link. Requires the marketing tools plan feature.
 */
@Service
public class CartRecovery {

    private static final Logger log = LoggerFactory.getLogger(CartRecovery.class);
    /** Carts older than this are not reminded about (and their links stop restoring them). */
    static final Duration MAX_AGE = Duration.ofDays(7);
    static final Duration LINK_TTL = Duration.ofDays(14);

    public record Settings(boolean enabled, int delayHours, long sent30d, long recovered30d) {
    }

    private final JdbcTemplate jdbc;
    private final Carts carts;
    private final Stores stores;
    private final MarketingConsents consents;
    private final PlanFeatures plan;
    private final EmailTemplates templates;
    private final EmailSender sender;
    private final AuditLog auditLog;
    private final String urlTemplate;

    private final pl.shopivo.stores.StoreEmailBranding branding;

    CartRecovery(JdbcTemplate jdbc, Carts carts, Stores stores, MarketingConsents consents, PlanFeatures plan, EmailTemplates templates,
            EmailSender sender, AuditLog auditLog, @Value("${shopivo.storefront-url-template:https://{host}}") String urlTemplate, pl.shopivo.stores.StoreEmailBranding branding) {
        this.branding = branding;
        this.jdbc = jdbc;
        this.carts = carts;
        this.stores = stores;
        this.consents = consents;
        this.plan = plan;
        this.templates = templates;
        this.sender = sender;
        this.auditLog = auditLog;
        this.urlTemplate = urlTemplate;
    }

    // ------------------------------------------------------------------------------------------------ storefront

    /** The contact typed at checkout (sent when the e-mail field is left or the consent box changes). */
    @Transactional
    public void contact(String cartToken, String rawEmail, boolean consent) {
        UUID tenant = TenantContext.requireTenantId();
        String email = rawEmail == null ? "" : rawEmail.strip().toLowerCase(Locale.ROOT);
        if (email.length() > 320 || !email.matches("^[^\\s@]+@[^\\s@]+\\.[^\\s@]{2,}$")) {
            throw new BusinessRuleException("INVALID_EMAIL", "Podaj prawidłowy adres e-mail.");
        }
        int updated = jdbc.update("""
                update carts set contact_email = ?, contact_consent = ?, contact_at = now(), language = ?
                where token_hash = ? and tenant_id = ? and status = 'OPEN'
                """, email, consent, pl.shopivo.shared.tenancy.LanguageContext.current().orElse(null),
                Tokens.sha256(cartToken == null ? "" : cartToken), tenant);
        if (updated == 0) throw new NotFoundException("Nie znaleziono koszyka.");
    }

    /** The link from a reminder: a new cart (for this browser) with the products of the reminded one. */
    @Transactional
    public Carts.NewCart recover(String token) {
        UUID tenant = TenantContext.requireTenantId();
        record Row(UUID id, String status, UUID code, UUID unique) {
        }
        Row row = jdbc.query("""
                select id, status, discount_code_id, discount_unique_code_id from carts where recovery_token_hash = ? and tenant_id = ? and reminder_sent_at > ?
                """, (rs, i) -> new Row(rs.getObject(1, UUID.class), rs.getString(2), rs.getObject(3, UUID.class), rs.getObject(4, UUID.class)),
                Tokens.sha256(token == null ? "" : token), tenant, java.sql.Timestamp.from(Instant.now().minus(LINK_TTL)))
                .stream().findFirst().orElseThrow(() -> new NotFoundException("Ten link do koszyka wygasł."));
        if (!"OPEN".equals(row.status())) {
            throw new BusinessRuleException("CART_ALREADY_ORDERED", "Ten koszyk został już zamówiony.");
        }
        Carts.NewCart fresh = carts.create();
        UUID newId = jdbc.queryForObject("select id from carts where token_hash = ? and tenant_id = ?", UUID.class,
                Tokens.sha256(fresh.token()), tenant);
        jdbc.update("""
                insert into cart_items (cart_id, tenant_id, variant_id, quantity, added_at, source, selected)
                select ?, tenant_id, variant_id, quantity, added_at, source, selected from cart_items where cart_id = ? and tenant_id = ?
                """, newId, row.id(), tenant);
        jdbc.update("update carts set discount_code_id = ?, discount_unique_code_id = ?, recovered_from = ? where id = ? and tenant_id = ?", row.code(),
                row.unique(), row.id(), newId, tenant);
        return new Carts.NewCart(fresh.token(), carts.view(fresh.token()));
    }

    // ------------------------------------------------------------------------------------------------ panel

    @Transactional(readOnly = true)
    public Settings settings() {
        UUID tenant = TenantContext.requireTenantId();
        record Row(boolean enabled, int delay) {
        }
        Row row = jdbc.query("select enabled, delay_hours from cart_recovery_settings where tenant_id = ?",
                (rs, i) -> new Row(rs.getBoolean(1), rs.getInt(2)), tenant).stream().findFirst().orElse(new Row(false, 3));
        java.sql.Timestamp since = java.sql.Timestamp.from(Instant.now().minus(Duration.ofDays(30)));
        Long sent = jdbc.queryForObject("select count(*) from carts where tenant_id = ? and reminder_sent_at > ? and recovery_token_hash is not null",
                Long.class, tenant, since);
        Long recovered = jdbc.queryForObject("""
                select count(distinct c.recovered_from) from carts c where c.tenant_id = ? and c.recovered_from is not null and c.status = 'CONVERTED'
                  and c.updated_at > ?
                """, Long.class, tenant, since);
        return new Settings(row.enabled(), row.delay(), sent == null ? 0 : sent, recovered == null ? 0 : recovered);
    }

    @Transactional
    public Settings configure(boolean enabled, int delayHours) {
        UUID tenant = TenantContext.requireTenantId();
        if (enabled) plan.require(tenant, PlanFeature.MARKETING_TOOLS);
        if (delayHours < 1 || delayHours > 72) throw new BusinessRuleException("INVALID_DELAY", "Opóźnienie: od 1 do 72 godzin.");
        jdbc.update("""
                insert into cart_recovery_settings (tenant_id, enabled, delay_hours) values (?, ?, ?)
                on conflict (tenant_id) do update set enabled = excluded.enabled, delay_hours = excluded.delay_hours, updated_at = now()
                """, tenant, enabled, delayHours);
        auditLog.record(AuditEntry.tenant("marketing.cart_recovery.configured", tenant, "cart_recovery", null)
                .with(Map.of("enabled", enabled, "delayHours", delayHours)));
        return settings();
    }

    // ------------------------------------------------------------------------------------------------ reminders

    private record Due(UUID cartId, UUID tenantId, String email, boolean consent, Instant contactAt, String language) {
    }

    /** Sends the reminders that are due, across stores (system context). */
    public int remindDue(int batch) {
        List<Due> due = TenantContext.callAsSystem(() -> jdbc.query("""
                select c.id, c.tenant_id, c.contact_email, c.contact_consent, c.contact_at, c.language from carts c
                join cart_recovery_settings s on s.tenant_id = c.tenant_id and s.enabled
                where c.status = 'OPEN' and c.contact_email is not null and c.reminder_sent_at is null
                  and c.updated_at < now() - make_interval(hours => s.delay_hours) and c.updated_at > ?
                  and exists (select 1 from cart_items i where i.cart_id = c.id)
                order by c.updated_at limit ?
                """, (rs, i) -> new Due(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class), rs.getString(3), rs.getBoolean(4),
                rs.getTimestamp(5) == null ? null : rs.getTimestamp(5).toInstant(), rs.getString(6)),
                java.sql.Timestamp.from(Instant.now().minus(MAX_AGE)), batch));
        int sent = 0;
        for (Due d : due) {
            try {
                if (TenantContext.callInTenant(d.tenantId(), () -> remind(d))) sent++;
            } catch (RuntimeException e) {
                log.warn("Cart reminder for cart {} failed: {}", d.cartId(), e.getClass().getSimpleName());
                TenantContext.runInTenant(d.tenantId(), () -> mark(d.cartId(), null));
            }
        }
        return sent;
    }

    private boolean remind(Due d) {
        // Each cart is looked at once: whether it is sent or not, it is not considered again
        boolean allowed = plan.enabled(d.tenantId(), PlanFeature.MARKETING_TOOLS) && consents.mayEmail(d.email(), d.consent(), d.contactAt());
        Boolean orderedSince = jdbc.queryForObject("""
                select exists (select 1 from orders o where o.tenant_id = ? and lower(o.email) = ? and o.created_at >
                  (select updated_at from carts where id = ?) - interval '1 day')
                """, Boolean.class, d.tenantId(), d.email(), d.cartId());
        if (!allowed || Boolean.TRUE.equals(orderedSince)) {
            mark(d.cartId(), null);
            return false;
        }
        String token = Tokens.newToken();
        // product names in the language the customer shopped in
        CartView cart = pl.shopivo.shared.tenancy.LanguageContext.call(d.language(), () -> carts.viewById(d.cartId()));
        if (cart.lines().stream().noneMatch(OrderModel.CartLine::available)) {
            mark(d.cartId(), null);
            return false;
        }
        StoreView store = stores.current();
        sender.send(email(store, d.email(), cart, token, MailText.of(d.language())));
        mark(d.cartId(), Tokens.sha256(token));
        auditLog.record(AuditEntry.tenant("marketing.cart_reminder.sent", d.tenantId(), "cart", d.cartId()));
        return true;
    }

    private void mark(UUID cartId, String tokenHash) {
        jdbc.update("update carts set reminder_sent_at = now(), recovery_token_hash = ? where id = ?", tokenHash, cartId);
    }

    EmailMessage email(StoreView store, String to, CartView cart, String token, MailText t) {
        String base = urlTemplate.replace("{host}", store.primaryHostname());
        String unsubscribeToken = consents.unsubscribeToken(to);
        Map<String, Object> vars = t.into(new HashMap<>());
        vars.put("subject", t.t("cart.subject", "store", store.name()));
        vars.putAll(branding.of(store));
        vars.put("preheader", t.t("cart.preheader"));
        vars.put("heading", t.t("cart.heading"));
        vars.put("lines", List.of(t.t("cart.line1", "store", store.name()), t.t("cart.line2")));
        List<Map<String, Object>> items = new ArrayList<>();
        for (OrderModel.CartLine l : cart.lines()) {
            if (!l.available()) continue;
            Map<String, Object> item = new HashMap<>();
            item.put("name", l.name());
            if (l.variantTitle() != null && !l.variantTitle().isBlank()) item.put("variant", l.variantTitle());
            item.put("quantity", t.t("cart.quantity", "n", l.quantity()));
            item.put("total", t.money(l.lineTotalMinor(), cart.currency()));
            String image = branding.absolute(store, l.imageUrl());
            if (image != null) item.put("image", image);
            items.add(item);
        }
        vars.put("items", items);
        vars.put("totals", List.of(Map.of("label", t.t("cart.total"), "value", t.money(cart.subtotalMinor(), cart.currency()))));
        vars.put("actionUrl", base + t.path("/koszyk") + "?przywroc=" + token);
        vars.put("actionLabel", t.t("cart.action"));
        String unsubscribe = base + t.path("/newsletter") + "?wypisz=1#t=" + unsubscribeToken;
        vars.put("unsubscribeUrl", unsubscribe);
        EmailMessage message = templates.render("order-notice", to, vars);
        if (store.contactEmail() != null) message = message.withReplyTo(store.contactEmail());
        String oneClick = base + "/api/v1/storefront/newsletter/unsubscribe-one-click?t="
                + java.net.URLEncoder.encode(unsubscribeToken, java.nio.charset.StandardCharsets.UTF_8);
        return message.withHeaders(Map.of("List-Unsubscribe", "<" + oneClick + ">", "List-Unsubscribe-Post", "List-Unsubscribe=One-Click"));
    }
}
