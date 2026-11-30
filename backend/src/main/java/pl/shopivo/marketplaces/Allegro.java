package pl.shopivo.marketplaces;

import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Base64;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;
import pl.shopivo.audit.AuditEntry;
import pl.shopivo.audit.AuditLog;
import pl.shopivo.catalog.Inventory;
import pl.shopivo.catalog.MovementReason;
import pl.shopivo.marketplaces.internal.AllegroClient;
import pl.shopivo.marketplaces.internal.AllegroClient.AllegroException;
import pl.shopivo.marketplaces.internal.AllegroClient.Tokens;
import pl.shopivo.shared.config.ShopivoProperties;
import pl.shopivo.shared.crypto.SecretEncryptor;
import pl.shopivo.shared.error.BusinessRuleException;
import pl.shopivo.shared.error.ConflictException;
import pl.shopivo.shared.error.NotFoundException;
import pl.shopivo.shared.tenancy.TenantContext;
import pl.shopivo.stores.Stores;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;

/**
 * Allegro on the merchant's own account. The merchant signs in at Allegro (Shopivo's one registered application) and
 * then lists store products there: each variant with an EAN becomes an offer tied to Allegro's product catalogue by
 * that GTIN, at the price customers pay in the store (gross) and with the free stock. Delivery price lists, returns and
 * complaints are the seller's defaults on Allegro. A synchronisation (every 15 min, or on demand) takes paid Allegro
 * orders ({@code READY_FOR_PROCESSING} events) off the store's stock, once each, and sends changed prices and stock.
 */
@Service
public class Allegro {

    private final JdbcTemplate jdbc;
    private final TransactionTemplate tx;
    private final AllegroClient api;
    private final SecretEncryptor encryptor;
    private final Inventory inventory;
    private final Stores stores;
    private final AuditLog auditLog;
    private final JsonMapper json;
    private final StringRedisTemplate redis;
    private final ShopivoProperties properties;

    Allegro(JdbcTemplate jdbc, TransactionTemplate tx, AllegroClient api, SecretEncryptor encryptor, Inventory inventory, Stores stores,
            AuditLog auditLog, JsonMapper json, StringRedisTemplate redis, ShopivoProperties properties) {
        this.jdbc = jdbc;
        this.tx = tx;
        this.api = api;
        this.encryptor = encryptor;
        this.inventory = inventory;
        this.stores = stores;
        this.auditLog = auditLog;
        this.json = json;
        this.redis = redis;
        this.properties = properties;
    }

    public record Settings(boolean available, boolean connected, boolean sandbox, String login, boolean enabled, int offers, int sales,
            Instant lastSyncAt, String lastSyncStatus, String lastSyncMessage, long version) {
    }

    public record OfferView(UUID variantId, String variantTitle, String ean, String status, String offerId, String url, String error) {
    }

    public record SyncResult(String status, String message, int offersUpdated, int salesApplied) {
    }

    private static String aad(UUID tenant) {
        return "allegro:" + tenant;
    }

    private String redirectUri() {
        return properties.publicApiUrl() + "/api/v1/oauth/allegro/callback";
    }

    private void requireAvailable() {
        if (!api.configured()) {
            throw new BusinessRuleException("ALLEGRO_NOT_AVAILABLE", "Integracja z Allegro nie jest jeszcze włączona na platformie (brak klucza aplikacji Shopivo w Allegro).");
        }
    }

    public Settings settings() {
        UUID tenant = TenantContext.requireTenantId();
        var rows = jdbc.queryForList("select * from allegro_accounts where tenant_id = ?", tenant);
        if (rows.isEmpty()) return new Settings(api.configured(), false, api.sandbox(), null, false, 0, 0, null, null, null, -1);
        var r = rows.getFirst();
        Integer offers = jdbc.queryForObject("select count(*) from allegro_offers where tenant_id = ? and status = 'LISTED'", Integer.class, tenant);
        Integer sales = jdbc.queryForObject("select count(*) from allegro_order_lines where tenant_id = ? and applied", Integer.class, tenant);
        java.sql.Timestamp at = (java.sql.Timestamp) r.get("last_sync_at");
        return new Settings(api.configured(), true, (Boolean) r.get("sandbox"), (String) r.get("seller_login"), (Boolean) r.get("enabled"),
                offers == null ? 0 : offers, sales == null ? 0 : sales, at == null ? null : at.toInstant(), (String) r.get("last_sync_status"),
                (String) r.get("last_sync_message"), ((Number) r.get("version")).longValue());
    }

    /** The address of Allegro's sign-in page; the state (one use, 15 min) remembers the store. */
    public String connectUrl() {
        requireAvailable();
        byte[] bytes = new byte[32];
        new SecureRandom().nextBytes(bytes);
        String state = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        redis.opsForValue().set("allegro-oauth:" + state, TenantContext.requireTenantId().toString(), Duration.ofMinutes(15));
        return api.authorizeUrl(redirectUri(), state);
    }

    /**
     * Allegro's redirect after the seller signs in. Only a state we issued is accepted; the code is exchanged for tokens
     * (stored encrypted), the seller's login is read, and the order event log starts from now. Returns the panel URL.
     */
    public String callback(String state, String code, String error) {
        String tenantText = state == null || state.length() > 100 ? null : redis.opsForValue().getAndDelete("allegro-oauth:" + state);
        if (tenantText == null) return properties.appUrl() + "/sklepy?blad=polaczenie-wygaslo";
        UUID tenant = UUID.fromString(tenantText);
        String back = properties.appUrl() + "/sklep/" + tenant + "/integracje/allegro";
        if (error != null || code == null || code.isBlank()) return back + "?allegro=anulowano";
        Tokens tokens;
        String login;
        String latestEvent;
        try {
            tokens = api.exchange(code, redirectUri());
            login = api.get(tokens.accessToken(), "/me").path("login").asString(null);
            latestEvent = api.get(tokens.accessToken(), "/order/event-stats").path("latestEvent").path("id").asString(null);
        } catch (AllegroException e) {
            return back + "?allegro=blad";
        }
        TenantContext.runInTenant(tenant, () -> tx.executeWithoutResult(s -> {
            jdbc.update("""
                    insert into allegro_accounts (tenant_id, tokens_encrypted, sandbox, seller_login, events_from) values (?, ?, ?, ?, ?)
                    on conflict (tenant_id) do update set tokens_encrypted = excluded.tokens_encrypted, sandbox = excluded.sandbox,
                        seller_login = excluded.seller_login, events_from = coalesce(allegro_accounts.events_from, excluded.events_from),
                        updated_at = now(), version = allegro_accounts.version + 1
                    """, tenant, encryptor.encrypt(write(tokens), aad(tenant)), api.sandbox(), login, latestEvent);
            auditLog.record(AuditEntry.tenant("allegro.connected", tenant, "integration", "allegro"));
        }));
        return back + "?allegro=polaczono";
    }

    public Settings setEnabled(boolean enabled, long version) {
        UUID tenant = TenantContext.requireTenantId();
        if (jdbc.update("update allegro_accounts set enabled = ?, updated_at = now(), version = version + 1 where tenant_id = ? and version = ?",
                enabled, tenant, version) == 0) {
            throw new ConflictException("VERSION_CONFLICT", "Ustawienia Allegro zmieniono w innym oknie. Odśwież stronę.");
        }
        return settings();
    }

    public void disconnect() {
        UUID tenant = TenantContext.requireTenantId();
        tx.executeWithoutResult(s -> {
            if (jdbc.update("delete from allegro_accounts where tenant_id = ?", tenant) == 0) throw new NotFoundException("Allegro nie jest połączone.");
            jdbc.update("delete from allegro_offers where tenant_id = ?", tenant);
            auditLog.record(AuditEntry.tenant("allegro.disconnected", tenant, "integration", "allegro"));
        });
    }

    // ---- tokens ------------------------------------------------------------------------------------------------------

    private String write(Tokens t) {
        Map<String, String> m = new HashMap<>();
        m.put("accessToken", t.accessToken());
        if (t.refreshToken() != null) m.put("refreshToken", t.refreshToken());
        m.put("expiresAt", t.expiresAt().toString());
        return json.writeValueAsString(m);
    }

    private Tokens read(String encrypted, UUID tenant) {
        JsonNode n = json.readTree(encryptor.decrypt(encrypted, aad(tenant)));
        return new Tokens(n.path("accessToken").asString(), n.path("refreshToken").asString(null), Instant.parse(n.path("expiresAt").asString()));
    }

    /** A valid access token; one expiring within the hour is refreshed first, under a row lock (refresh tokens are single-use). */
    private String token() {
        UUID tenant = TenantContext.requireTenantId();
        String enc = jdbc.query("select tokens_encrypted from allegro_accounts where tenant_id = ?", (rs, i) -> rs.getString(1), tenant)
                .stream().findFirst().orElseThrow(() -> new NotFoundException("Allegro nie jest połączone."));
        Tokens t = read(enc, tenant);
        if (t.expiresAt().isAfter(Instant.now().plus(Duration.ofHours(1))) || t.refreshToken() == null) return t.accessToken();
        return tx.execute(s -> {
            Tokens current = read(jdbc.queryForObject("select tokens_encrypted from allegro_accounts where tenant_id = ? for update", String.class, tenant), tenant);
            if (current.expiresAt().isAfter(Instant.now().plus(Duration.ofHours(1)))) return current.accessToken();
            Tokens fresh = api.refresh(current.refreshToken(), redirectUri());
            jdbc.update("update allegro_accounts set tokens_encrypted = ?, updated_at = now() where tenant_id = ?", encryptor.encrypt(write(fresh), aad(tenant)), tenant);
            return fresh.accessToken();
        });
    }

    // ---- offers ------------------------------------------------------------------------------------------------------

    private record Variant(UUID id, UUID productId, String title, String ean, long price, String currency, boolean track, Integer stock) {
    }

    /** Active variants of a product (or of every product when null), with the price customers pay now and free stock. */
    private List<Variant> variants(UUID productId) {
        boolean gross = stores.currentSettings().pricesIncludeTax();
        List<Object> args = new ArrayList<>(List.of(TenantContext.requireTenantId()));
        if (productId != null) args.add(productId);
        return jdbc.query("""
                select v.id, p.id as product_id, p.name, v.option_values_json, v.ean, vp.price_minor as sell_price, v.currency, p.vat_rate_bps,
                       v.track_inventory, i.on_hand - i.reserved as avail
                from products p join product_variants v on v.product_id = p.id join variant_prices vp on vp.variant_id = v.id
                left join inventory_items i on i.variant_id = v.id
                where p.tenant_id = ? and p.status = 'ACTIVE' and (p.release_at is null or p.release_at <= now())
                """ + (productId != null ? " and p.id = ?" : "") + " order by p.id, v.position", (rs, i) -> {
            long price = rs.getLong("sell_price");
            int vat = rs.getInt("vat_rate_bps");
            String values = String.join(" / ", json.readTree(rs.getString("option_values_json")).valueStream().map(JsonNode::asString).toList());
            return new Variant(rs.getObject("id", UUID.class), rs.getObject("product_id", UUID.class),
                    values.isBlank() ? rs.getString("name") : rs.getString("name") + " - " + values, rs.getString("ean"),
                    gross ? price : Math.round(price * (10_000 + vat) / 10_000.0), rs.getString("currency"), rs.getBoolean("track_inventory"),
                    rs.getObject("avail") == null ? null : rs.getInt("avail"));
        }, args.toArray());
    }

    /** What Allegro knows about a product's variants (for the product page). */
    public List<OfferView> offers(UUID productId) {
        UUID tenant = TenantContext.requireTenantId();
        Map<UUID, Map<String, Object>> rows = new HashMap<>();
        jdbc.queryForList("select * from allegro_offers where tenant_id = ? and product_id = ?", tenant, productId)
                .forEach(r -> rows.put((UUID) r.get("variant_id"), r));
        List<OfferView> out = new ArrayList<>();
        for (Variant v : variants(productId)) {
            var r = rows.get(v.id());
            String offerId = r == null ? null : (String) r.get("offer_id");
            out.add(new OfferView(v.id(), v.title(), v.ean(), r == null ? null : (String) r.get("status"), offerId,
                    offerId == null ? null : api.offerUrl(offerId), r == null ? null : (String) r.get("error")));
        }
        return out;
    }

    /**
     * Lists the product's variants that have an EAN and no offer yet. Each offer: the Allegro product with that GTIN, the
     * store price, the free stock, published at once; the variant id goes as the offer's external id.
     */
    public List<OfferView> list(UUID productId) {
        requireAvailable();
        String token = token();
        UUID tenant = TenantContext.requireTenantId();
        List<Variant> all = variants(productId);
        if (all.isEmpty()) throw new BusinessRuleException("PRODUCT_NOT_SELLABLE", "Na Allegro wystawisz tylko aktywny produkt po premierze.");
        if (all.stream().allMatch(v -> v.ean() == null)) {
            throw new BusinessRuleException("EAN_REQUIRED", "Allegro łączy ofertę z produktem po kodzie EAN — uzupełnij EAN w wariantach.");
        }
        for (Variant v : all) {
            if (v.ean() == null) continue;
            boolean listed = Boolean.TRUE.equals(jdbc.queryForObject(
                    "select exists(select 1 from allegro_offers where tenant_id = ? and variant_id = ? and status = 'LISTED')", Boolean.class, tenant, v.id()));
            if (listed) continue;
            int stock = stockOf(v);
            if (stock <= 0) {
                record(tenant, v, null, "FAILED", "Brak wolnych sztuk — Allegro aktywuje ofertę tylko ze stanem większym od zera.", null, null);
                continue;
            }
            ObjectNode body = json.createObjectNode();
            body.putArray("productSet").addObject().putObject("product").put("id", v.ean()).put("idType", "GTIN");
            body.putObject("sellingMode").putObject("price").put("amount", amount(v.price())).put("currency", v.currency());
            body.putObject("stock").put("available", stock);
            body.putObject("publication").put("status", "ACTIVE");
            body.putObject("external").put("id", v.id().toString());
            try {
                JsonNode offer = api.post(token, "/sale/product-offers", body);
                record(tenant, v, offer.path("id").asString(null), "LISTED", null, v.price(), stock);
            } catch (AllegroException e) {
                record(tenant, v, null, "FAILED", e.getMessage(), null, null);
            }
        }
        auditLog.record(AuditEntry.tenant("allegro.offers.listed", tenant, "product", productId));
        return offers(productId);
    }

    private static int stockOf(Variant v) {
        // untracked stock: Allegro needs a number; offer a sensible quantity the merchant can change on Allegro
        if (!v.track()) return 10;
        return Math.max(0, v.stock() == null ? 0 : v.stock());
    }

    private void record(UUID tenant, Variant v, String offerId, String status, String error, Long price, Integer stock) {
        jdbc.update("""
                insert into allegro_offers (tenant_id, variant_id, product_id, offer_id, status, error, synced_price, synced_stock) values (?, ?, ?, ?, ?, ?, ?, ?)
                on conflict (tenant_id, variant_id) do update set offer_id = coalesce(excluded.offer_id, allegro_offers.offer_id), status = excluded.status,
                    error = excluded.error, synced_price = excluded.synced_price, synced_stock = excluded.synced_stock, updated_at = now()
                """, tenant, v.id(), v.productId(), offerId, status, error == null ? null : error.length() > 500 ? error.substring(0, 500) : error, price, stock);
    }

    // ---- synchronisation ----------------------------------------------------------------------------------------------

    public List<UUID> enabledStores() {
        return TenantContext.callAsSystem(() -> tx.execute(s -> jdbc.query(
                "select tenant_id from allegro_accounts where enabled order by last_sync_at nulls first limit 500", (rs, i) -> rs.getObject(1, UUID.class))));
    }

    public SyncResult sync() {
        requireAvailable();
        UUID tenant = TenantContext.requireTenantId();
        SyncResult r;
        try {
            String token = token();
            int sales = applySales(token);
            int offers = pushPricesAndStock(token);
            r = new SyncResult("OK", "Oferty i stany są aktualne.", offers, sales);
        } catch (AllegroException e) {
            r = new SyncResult("ERROR", e.getMessage(), 0, 0);
        }
        jdbc.update("update allegro_accounts set last_sync_at = now(), last_sync_status = ?, last_sync_message = ? where tenant_id = ?",
                r.status(), r.message(), tenant);
        return r;
    }

    /** Paid Allegro orders since the last event handled: their lines lower the stock of the variants behind our offers. */
    private int applySales(String token) {
        UUID tenant = TenantContext.requireTenantId();
        Map<String, UUID> byOffer = new HashMap<>();
        jdbc.query("select offer_id, variant_id from allegro_offers where tenant_id = ? and offer_id is not null",
                rs -> {
                    byOffer.put(rs.getString(1), rs.getObject(2, UUID.class));
                }, tenant);
        String from = jdbc.queryForObject("select events_from from allegro_accounts where tenant_id = ?", String.class, tenant);
        int applied = 0;
        for (int page = 0; page < 10; page++) {
            String q = "/order/events?type=READY_FOR_PROCESSING&limit=1000" + (from == null ? "" : "&from=" + java.net.URLEncoder.encode(from, java.nio.charset.StandardCharsets.UTF_8));
            JsonNode events = api.get(token, q).path("events");
            for (JsonNode e : events) {
                String form = e.path("order").path("checkoutForm").path("id").asString(null);
                for (JsonNode line : e.path("order").path("lineItems")) {
                    UUID variant = byOffer.get(line.path("offer").path("id").asString(""));
                    int qty = line.path("quantity").asInt(0);
                    if (variant != null && qty > 0 && applySale(tenant, line.path("id").asString(), form, variant, qty)) applied++;
                }
                from = e.path("id").asString(from);
            }
            jdbc.update("update allegro_accounts set events_from = ? where tenant_id = ?", from, tenant);
            if (events.size() < 1000) break;
        }
        return applied;
    }

    private boolean applySale(UUID tenant, String lineId, String form, UUID variant, int qty) {
        return Boolean.TRUE.equals(tx.execute(s -> {
            if (jdbc.update("""
                    insert into allegro_order_lines (tenant_id, line_item_id, checkout_form_id, variant_id, quantity, applied) values (?, ?, ?, ?, ?, false)
                    on conflict do nothing
                    """, tenant, lineId, form, variant, qty) == 0) return false;
            if (inventory.level(variant).isEmpty()) return false;
            try {
                inventory.change(variant, -qty, MovementReason.SALE, "Sprzedaż na Allegro", "ALLEGRO-" + (form == null ? lineId : form), null);
            } catch (BusinessRuleException e) {
                return false;
            }
            jdbc.update("update allegro_order_lines set applied = true where tenant_id = ? and line_item_id = ?", tenant, lineId);
            return true;
        }));
    }

    /** Offers whose store price or free stock changed since the last run (one PATCH each). */
    private int pushPricesAndStock(String token) {
        UUID tenant = TenantContext.requireTenantId();
        Map<UUID, Variant> current = new HashMap<>();
        variants(null).forEach(v -> current.put(v.id(), v));
        int updated = 0;
        for (var r : jdbc.queryForList("select * from allegro_offers where tenant_id = ? and status = 'LISTED' and offer_id is not null", tenant)) {
            Variant v = current.get((UUID) r.get("variant_id"));
            if (v == null) continue;
            int stock = stockOf(v);
            Long syncedPrice = (Long) r.get("synced_price");
            Integer syncedStock = (Integer) r.get("synced_stock");
            if (syncedPrice != null && syncedPrice == v.price() && syncedStock != null && syncedStock == stock) continue;
            ObjectNode body = json.createObjectNode();
            body.putObject("sellingMode").putObject("price").put("amount", amount(v.price())).put("currency", v.currency());
            body.putObject("stock").put("available", stock);
            try {
                api.patch(token, "/sale/product-offers/" + r.get("offer_id"), body);
                jdbc.update("update allegro_offers set synced_price = ?, synced_stock = ?, error = null, updated_at = now() where tenant_id = ? and variant_id = ?",
                        v.price(), stock, tenant, v.id());
                updated++;
            } catch (AllegroException e) {
                if (e.status() == 401 || e.status() == 0) throw e;
                jdbc.update("update allegro_offers set error = ?, updated_at = now() where tenant_id = ? and variant_id = ?",
                        e.getMessage().length() > 500 ? e.getMessage().substring(0, 500) : e.getMessage(), tenant, v.id());
            }
        }
        return updated;
    }

    private static String amount(long minor) {
        return String.format(java.util.Locale.ROOT, "%d.%02d", minor / 100, Math.abs(minor % 100));
    }
}
