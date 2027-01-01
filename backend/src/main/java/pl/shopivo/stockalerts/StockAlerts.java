package pl.shopivo.stockalerts;

import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Pattern;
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
import pl.shopivo.shared.mail.MailText;
import pl.shopivo.shared.error.BusinessRuleException;
import pl.shopivo.shared.error.NotFoundException;
import pl.shopivo.shared.persistence.UuidV7;
import pl.shopivo.shared.tenancy.TenantContext;
import pl.shopivo.stores.StorePreferences;
import pl.shopivo.stores.StoreView;
import pl.shopivo.stores.Stores;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

/**
 * Back-in-stock requests. A request is one address for one variant; at most one open request per pair. The e-mail goes
 * out once, when the variant is on sale again (product active and released, stock above the reservations, or not
 * tracked / sold on backorder), and the request is closed. Nothing else is ever sent from it.
 */
@Service
public class StockAlerts {

    private static final Logger log = LoggerFactory.getLogger(StockAlerts.class);
    private static final Pattern EMAIL = Pattern.compile("^[^\\s@]+@[^\\s@]+\\.[^\\s@]{2,}$");
    /** How long after the e-mail an order of the same variant from the same address counts as following it. */
    static final Duration ORDER_WINDOW = Duration.ofDays(14);
    /** Open requests one address may have in a store (protects against filling the list). */
    static final int OPEN_PER_EMAIL = 20;

    /** A variant can be bought: the same rule as the storefront's „available”. */
    static final String ON_SALE = """
            p.status = 'ACTIVE' and (p.release_at is null or p.release_at <= now())
            and (not v.track_inventory or v.allow_backorder or coalesce(i.on_hand - i.reserved, 0) > 0)""";

    private final JdbcTemplate jdbc;
    private final JsonMapper json;
    private final Stores stores;
    private final StorePreferences preferences;
    private final EmailTemplates templates;
    private final EmailSender sender;
    private final AuditLog auditLog;
    private final String urlTemplate;

    private final pl.shopivo.stores.StoreEmailBranding branding;
    private final pl.shopivo.media.Media media;

    StockAlerts(JdbcTemplate jdbc, JsonMapper json, Stores stores, StorePreferences preferences, EmailTemplates templates, EmailSender sender,
            AuditLog auditLog, @Value("${shopivo.storefront-url-template:https://{host}}") String urlTemplate, pl.shopivo.stores.StoreEmailBranding branding, pl.shopivo.media.Media media) {
        this.branding = branding;
        this.media = media;
        this.jdbc = jdbc;
        this.json = json;
        this.stores = stores;
        this.preferences = preferences;
        this.templates = templates;
        this.sender = sender;
        this.auditLog = auditLog;
        this.urlTemplate = urlTemplate;
    }

    // ------------------------------------------------------------------------------------------------ storefront

    /**
     * Saves the request of the current store. Idempotent for the same address and variant. Fails when the store has the
     * form switched off, the variant is not sold in the store, or it can be bought right now.
     */
    @Transactional
    public void subscribe(UUID variantId, String rawEmail) {
        UUID tenant = TenantContext.requireTenantId();
        if (!preferences.current().catalog().notifyWhenBack()) {
            throw new BusinessRuleException("BACK_IN_STOCK_OFF", "Ten sklep nie wysyła powiadomień o dostępności.");
        }
        String email = rawEmail == null ? "" : rawEmail.strip().toLowerCase(Locale.ROOT);
        if (email.length() > 254 || !EMAIL.matcher(email).matches()) {
            throw new BusinessRuleException("INVALID_EMAIL", "Podaj prawidłowy adres e-mail.");
        }
        if (variantId == null) throw new NotFoundException("Nie znaleziono produktu.");
        List<Boolean> state = jdbc.query("""
                select (%s) from product_variants v join products p on p.id = v.product_id and p.tenant_id = v.tenant_id
                left join inventory_items i on i.variant_id = v.id
                where v.id = ? and v.tenant_id = ? and p.status = 'ACTIVE'
                """.formatted(ON_SALE), (rs, i) -> rs.getBoolean(1), variantId, tenant);
        if (state.isEmpty()) throw new NotFoundException("Nie znaleziono produktu.");
        if (Boolean.TRUE.equals(state.getFirst())) {
            throw new BusinessRuleException("AVAILABLE", "Ten wariant jest dostępny. Możesz go zamówić od razu.");
        }
        Integer open = jdbc.queryForObject("select count(*) from stock_alerts where tenant_id = ? and email = ? and notified_at is null",
                Integer.class, tenant, email);
        if (open != null && open >= OPEN_PER_EMAIL) {
            throw new BusinessRuleException("TOO_MANY_ALERTS", "Czekasz już na " + OPEN_PER_EMAIL + " produktów z tego sklepu.");
        }
        jdbc.update("""
                insert into stock_alerts (id, tenant_id, variant_id, email, language) values (?, ?, ?, ?, ?)
                on conflict (tenant_id, variant_id, email) where notified_at is null do nothing
                """, UuidV7.generate(), tenant, variantId, email, pl.shopivo.shared.tenancy.LanguageContext.current().orElse(null));
    }

    // ------------------------------------------------------------------------------------------------ panel

    /** What customers wait for, one row per variant (most requests first). */
    public record Waiting(UUID productId, String productName, UUID variantId, String variantTitle, String sku, int waiting,
            Instant since, boolean onSale) {
    }

    public record Overview(int open, int variants, int sent30d, int orders30d, List<Waiting> items) {
    }

    @Transactional(readOnly = true)
    public Overview overview(UUID productId, int limit) {
        UUID tenant = TenantContext.requireTenantId();
        List<Object> args = new ArrayList<>(List.of(tenant));
        String byProduct = "";
        if (productId != null) {
            byProduct = " and v.product_id = ?";
            args.add(productId);
        }
        args.add(Math.clamp(limit, 1, 200));
        List<Waiting> items = jdbc.query("""
                select p.id, p.name, v.id, v.option_values_json, v.sku, count(*) as waiting, min(a.created_at) as since, bool_or(%s) as on_sale
                from stock_alerts a
                join product_variants v on v.id = a.variant_id
                join products p on p.id = v.product_id
                left join inventory_items i on i.variant_id = v.id
                where a.tenant_id = ? and a.notified_at is null%s
                group by p.id, p.name, v.id, v.option_values_json, v.sku
                order by waiting desc, since
                limit ?
                """.formatted(ON_SALE, byProduct), (rs, i) -> new Waiting(rs.getObject(1, UUID.class), rs.getString(2),
                rs.getObject(3, UUID.class), title(rs.getString(4)), rs.getString(5), rs.getInt(6), rs.getTimestamp(7).toInstant(),
                rs.getBoolean(8)), args.toArray());
        Timestamp since = Timestamp.from(Instant.now().minus(Duration.ofDays(30)));
        List<Object> scope = new ArrayList<>(List.of(tenant));
        String productFilter = "";
        if (productId != null) {
            productFilter = " and a.variant_id in (select id from product_variants where product_id = ? and tenant_id = a.tenant_id)";
            scope.add(productId);
        }
        Map<String, Object> open = jdbc.queryForMap("""
                select count(*) as open, count(distinct a.variant_id) as variants from stock_alerts a
                where a.tenant_id = ? and a.notified_at is null%s
                """.formatted(productFilter), scope.toArray());
        List<Object> sentArgs = new ArrayList<>(scope);
        sentArgs.add(since);
        Map<String, Object> sent = jdbc.queryForMap("""
                select count(*) as sent,
                       count(distinct o.id) as orders
                from stock_alerts a
                left join orders o on o.tenant_id = a.tenant_id and lower(o.email) = a.email and o.status <> 'CANCELED'
                    and o.created_at >= a.notified_at and o.created_at < a.notified_at + interval '14 days'
                    and exists (select 1 from order_items oi where oi.order_id = o.id and oi.variant_id = a.variant_id)
                where a.tenant_id = ?%s and a.notified_at >= ?
                """.formatted(productFilter), sentArgs.toArray());
        return new Overview(((Number) open.get("open")).intValue(), ((Number) open.get("variants")).intValue(),
                ((Number) sent.get("sent")).intValue(), ((Number) sent.get("orders")).intValue(), items);
    }

    // ------------------------------------------------------------------------------------------------ sending

    private record Due(UUID id, UUID tenantId, String email, String productName, String slug, UUID variantId, String options, UUID productId,
            String language) {
    }

    /** Sends the e-mails of variants that are on sale again, across stores (system context). Oldest requests first. */
    public int notifyDue(int batch) {
        List<Due> due = TenantContext.callAsSystem(() -> jdbc.query("""
                select a.id, a.tenant_id, a.email, p.name, p.slug, v.id, v.option_values_json, p.id, a.language
                from stock_alerts a
                join product_variants v on v.id = a.variant_id
                join products p on p.id = v.product_id
                join stores s on s.tenant_id = a.tenant_id and s.status = 'PUBLISHED'
                left join store_preferences sp on sp.tenant_id = a.tenant_id
                left join inventory_items i on i.variant_id = v.id
                where a.notified_at is null and coalesce(sp.back_in_stock, true) and %s
                  -- not while the store takes no orders (subscription ended): kept for when it is back
                  and not exists (select 1 from subscriptions sub where sub.tenant_id = a.tenant_id and sub.access_ended_at is not null)
                order by a.created_at limit ?
                """.formatted(ON_SALE), (rs, i) -> new Due(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class), rs.getString(3),
                rs.getString(4), rs.getString(5), rs.getObject(6, UUID.class), rs.getString(7), rs.getObject(8, UUID.class), rs.getString(9)), batch));
        int sent = 0;
        for (Due d : due) {
            // Closed first: a request is never e-mailed twice, even if sending fails half-way
            int claimed = TenantContext.callInTenant(d.tenantId(), () -> jdbc.update(
                    "update stock_alerts set notified_at = now() where id = ? and tenant_id = ? and notified_at is null", d.id(), d.tenantId()));
            if (claimed == 0) continue;
            try {
                TenantContext.runInTenant(d.tenantId(), () -> sender.send(email(stores.current(), d)));
                sent++;
            } catch (RuntimeException e) {
                log.warn("Back-in-stock e-mail {} failed: {}", d.id(), e.getClass().getSimpleName());
            }
        }
        Map<UUID, Integer> perStore = new LinkedHashMap<>();
        for (Due d : due) perStore.merge(d.tenantId(), 1, Integer::sum);
        perStore.forEach((tenant, n) -> TenantContext.runInTenant(tenant, () -> auditLog.record(
                AuditEntry.tenant("marketing.back_in_stock.sent", tenant, "stock_alert", null).with(Map.<String, Object>of("count", n)))));
        return sent;
    }

    /** Sent requests after 30 days, unsent after 180 (the shopper has most likely moved on). */
    public int purge() {
        return TenantContext.callAsSystem(() -> jdbc.update("""
                delete from stock_alerts where (notified_at is not null and notified_at < now() - interval '30 days')
                   or (notified_at is null and created_at < now() - interval '180 days')
                """));
    }

    EmailMessage email(StoreView store, Due d) {
        String base = urlTemplate.replace("{host}", store.primaryHostname());
        String variant = title(d.options());
        String name = variant.isBlank() ? d.productName() : d.productName() + " (" + variant + ")";
        MailText t = MailText.of(d.language());
        Map<String, Object> vars = t.into(new HashMap<>());
        vars.put("subject", t.t("stock.subject", "product", d.productName()));
        vars.putAll(branding.of(store));
        // The product itself, with its main photo, above the button
        var photos = d.productId() == null ? null : media.list(pl.shopivo.catalog.Products.IMAGE_OWNER, List.of(d.productId())).get(d.productId());
        Map<String, Object> item = new java.util.HashMap<>();
        item.put("name", d.productName());
        if (!variant.isBlank()) item.put("variant", variant);
        String photo = photos == null || photos.isEmpty() ? null : branding.absolute(store, photos.getFirst().urls().get("w400"));
        if (photo != null) item.put("image", photo);
        vars.put("items", List.of(item));
        vars.put("preheader", t.t("stock.preheader", "store", store.name()));
        vars.put("heading", t.t("stock.heading"));
        vars.put("lines", List.of(t.t("stock.line1", "product", name, "store", store.name()), t.t("stock.line2")));
        vars.put("actionUrl", base + t.path("/produkt/") + java.net.URLEncoder.encode(d.slug(), java.nio.charset.StandardCharsets.UTF_8)
                + "?wariant=" + d.variantId());
        vars.put("actionLabel", t.t("stock.action"));
        vars.put("footnote", t.t("stock.note"));
        EmailMessage message = templates.render("order-notice", d.email(), vars);
        return store.contactEmail() != null ? message.withReplyTo(store.contactEmail()) : message;
    }

    /** "M · Czerwony"; empty for the single variant of a product without options. */
    String title(String optionValuesJson) {
        if (optionValuesJson == null || optionValuesJson.isBlank()) return "";
        Map<String, String> values = json.readValue(optionValuesJson, new TypeReference<LinkedHashMap<String, String>>() { });
        return String.join(" · ", values.values());
    }
}
