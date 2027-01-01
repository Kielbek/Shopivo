package pl.shopivo.storefront;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.context.TestPropertySource;
import pl.shopivo.support.ApiClient;
import pl.shopivo.support.IntegrationTest;

/**
 * Storefront responses and panel reports kept in Redis under the store's version and sales version, moved on by
 * database triggers (V90, V91).
 */
@TestPropertySource(properties = "shopivo.storefront-cache.enabled=true")
class StorefrontResponseCacheIT extends IntegrationTest {

    /** Tenant tables left without the triggers on purpose (same list as V90): never part of the public store data. */
    private static final Set<String> NOT_WATCHED = Set.of(
            "allegro_order_lines", "audit_logs", "baselinker_order_lines", "cart_items", "carts", "content_revisions",
            "coupon_redemptions", "customer_account_tokens", "customer_accounts", "customer_addresses", "customer_oauth_states",
            "customer_sessions", "customer_wishlist", "customers", "furgonetka_order_feeds", "inventory_movements",
            "marketing_opt_outs", "newsletter_campaigns", "newsletter_clicks", "newsletter_deliveries", "newsletter_subscribers",
            "order_events", "order_invoices", "order_items", "order_payments", "order_refunds", "orders", "return_request_items",
            "retention_emails", "retention_settings", "gift_cards", "gift_card_transactions", "loyalty_settings", "loyalty_transactions", "tenant_api_keys", "webhook_endpoints", "webhook_deliveries", "return_requests", "review_invitations", "shipments", "shipping_defaults", "stock_alerts", "product_files", "order_downloads", "order_download_counts", "saved_views", "store_digests", "automation_rules", "automation_runs", "store_oss_rates", "store_message_replies", "store_messages",
            "store_payment_events", "store_product_views", "store_rec_stats", "store_searches", "store_tax_checks",
            "store_template_versions", "store_visit_orders", "store_visitors", "subscription_charges", "subscription_events",
            "subscription_invoices", "tenant_counters", "tenant_invitations", "tenant_usage",
            // single-use codes (checked in the cart, never cached), staff-only moderation, merchant support, and markdown
            // bookkeeping (the price itself changes in product_variants, which is watched)
            "discount_unique_codes", "store_moderation_events", "support_tickets", "support_ticket_messages", "variant_markdowns",
            "ai_usage");

    @Autowired
    private JdbcTemplate jdbc;

    private MockHttpServletResponse sf(String host, String path) throws Exception {
        return mvc.perform(get("/api/v1/storefront" + path).header("Host", host)).andReturn().getResponse();
    }

    private static Map<String, Object> product(String name, String sku) {
        Map<String, Object> v = new HashMap<>(Map.of("optionValues", Map.of(), "sku", sku, "priceMinor", 4900L, "trackInventory", true,
                "allowBackorder", false, "initialStock", 3));
        return new HashMap<>(Map.of("name", name, "status", "ACTIVE", "description", "Opis", "categoryIds", List.of(),
                "variants", List.of(v), "version", 0));
    }

    @Test
    void everyTenantTableAnnouncesItsChangesOrIsListedAsNotPublic() {
        Set<String> tenantTables = new TreeSet<>(jdbc.queryForList("""
                select c.table_name from information_schema.columns c
                join information_schema.tables t on t.table_schema = c.table_schema and t.table_name = c.table_name
                where c.table_schema = 'public' and c.column_name = 'tenant_id' and t.table_type = 'BASE TABLE'""", String.class));
        Set<String> watched = new TreeSet<>(jdbc.queryForList("""
                select distinct c.relname from pg_trigger g join pg_class c on c.oid = g.tgrelid
                where g.tgname in ('store_change_ins', 'store_change_upd', 'store_change_del')""", String.class));
        Set<String> missing = new TreeSet<>(tenantTables);
        missing.removeAll(watched);
        missing.removeAll(NOT_WATCHED);
        assertThat(missing).as("a new table with tenant_id needs the store_change_* triggers (see V90) or a place in NOT_WATCHED").isEmpty();
        assertThat(watched).contains("products", "product_variants", "inventory_items", "stores", "store_settings", "store_preferences",
                "categories", "promotions", "content_entries", "store_templates").doesNotContainAnyElementsOf(NOT_WATCHED);
    }

    @Test
    void servesTheSameResponseFromRedisUntilTheStoreChanges() throws Exception {
        ApiClient owner = registeredUser(uniqueEmail("cache"));
        String slug = uniqueSlug("cache");
        String host = slug + ".shopivo.test";
        String t = createStore(owner, "Sklep Cache", slug);
        String base = "/api/v1/tenants/" + t;
        owner.post(base + "/products", product("Kubek Glina", "KUB-1"));
        owner.post(base + "/shipping-methods", Map.of("name", "Kurier", "type", "COURIER", "priceMinor", 1500, "active", true, "version", 0));
        owner.put(base + "/payment-settings", Map.of("bankTransferEnabled", false, "codEnabled", true, "codFeeMinor", 0,
                "unpaidCancelDays", 7, "version", -1));
        publishStore(owner, t);

        // published: the first answer after the change comes from the database, the next one from Redis, byte for byte
        await().atMost(Duration.ofSeconds(5)).until(() -> "MISS".equals(sf(host, "/products").getHeader("X-Cache")));
        var first = sf(host, "/products");
        var second = sf(host, "/products");
        assertThat(second.getHeader("X-Cache")).isEqualTo("HIT");
        assertThat(second.getContentAsString(StandardCharsets.UTF_8)).isEqualTo(first.getContentAsString(StandardCharsets.UTF_8))
                .contains("Kubek Glina");
        assertThat(second.getContentType()).startsWith("application/json");
        assertThat(second.getHeader("Cache-Control")).isEqualTo(first.getHeader("Cache-Control")).contains("public");

        // a cart is not public data: it does not throw the store's entries away
        mvc.perform(post("/api/v1/storefront/cart").header("Host", host)).andReturn();
        assertThat(sf(host, "/products").getHeader("X-Cache")).isEqualTo("HIT");

        // a new product is on the list as soon as the change is announced (no waiting for the 30 s expiry)
        owner.post(base + "/products", product("Talerz Biały", "TAL-1"));
        await().atMost(Duration.ofSeconds(5)).until(() -> sf(host, "/products").getContentAsString(StandardCharsets.UTF_8).contains("Talerz Biały"));

        // store settings changed in the panel: /store follows
        sf(host, "/store");
        assertThat(sf(host, "/store").getHeader("X-Cache")).isEqualTo("HIT");
        var settings = owner.get(base + "/store/settings").json();
        var saved = owner.put(base + "/store/settings", Map.of("legalCompanyName", "Nowa Nazwa Sp. z o.o.", "taxId", "5260001246",
                "addressLine1", "ul. Testowa 1", "postalCode", "00-001", "city", "Warszawa", "countryCode", "PL",
                "orderEmail", "zamowienia@example.com", "pricesIncludeTax", true, "version", settings.get("version").asLong()));
        assertThat(saved.status()).as(saved.body()).isEqualTo(200);
        await().atMost(Duration.ofSeconds(5)).until(() -> sf(host, "/store").getContentAsString(StandardCharsets.UTF_8).contains("Nowa Nazwa"));

        // never kept: previews, errors, searches
        var preview = mvc.perform(get("/api/v1/storefront/products").header("Host", host).header("X-Store-Preview", "x")).andReturn().getResponse();
        assertThat(preview.getHeader("X-Cache")).isNull();
        sf(host, "/products/nie-ma-takiego");
        assertThat(sf(host, "/products/nie-ma-takiego").getHeader("X-Cache")).isEqualTo("MISS");
        assertThat(sf(host, "/products?q=kubek").getHeader("X-Cache")).isNull();
    }

    private String firstBestseller(String host, String marker) throws Exception {
        return jsonMapper.readTree(sf(host, "/products?sort=BESTSELLERS&test=" + marker).getContentAsString(StandardCharsets.UTF_8))
                .get("items").get(0).get("name").asString();
    }

    @Test
    void panelReportsFollowNewOrdersAtOnce() throws Exception {
        ApiClient owner = registeredUser(uniqueEmail("raport"));
        String slug = uniqueSlug("raport");
        String host = slug + ".shopivo.test";
        String t = createStore(owner, "Sklep Raport", slug);
        String base = "/api/v1/tenants/" + t;
        var created = owner.post(base + "/products", product("Wazon", "WAZ-1")).json();
        String variant = created.get("variants").get(0).get("id").asString();
        owner.post(base + "/products", product("Misa", "MIS-1")); // newer, nothing sold
        owner.post(base + "/shipping-methods", Map.of("name", "Kurier", "type", "COURIER", "priceMinor", 1500, "active", true, "version", 0));
        owner.put(base + "/payment-settings", Map.of("bankTransferEnabled", false, "codEnabled", true, "codFeeMinor", 0,
                "unpaidCancelDays", 7, "version", -1));
        publishStore(owner, t);
        assertThat(firstBestseller(host, "przed")).isEqualTo("Misa");

        String today = java.time.LocalDate.now(java.time.ZoneId.of("Europe/Warsaw")).toString();
        String summary = base + "/reports/summary?from=" + today + "&to=" + today;
        assertThat(owner.get(base + "/orders/stats").json().get("newOrders").asLong()).isZero();
        assertThat(owner.get(summary).json().get("orders").asLong()).isZero();
        assertThat(owner.get(summary).json().get("orders").asLong()).isZero(); // now from Redis

        String cart = jsonMapper.readTree(mvc.perform(post("/api/v1/storefront/cart").header("Host", host)).andReturn().getResponse()
                .getContentAsString(StandardCharsets.UTF_8)).get("token").asString();
        mvc.perform(post("/api/v1/storefront/cart/items").header("Host", host).header("X-Cart-Token", cart)
                .contentType(MediaType.APPLICATION_JSON).content(jsonMapper.writeValueAsString(Map.of("variantId", variant, "quantity", 1))));
        String shipping = jsonMapper.readTree(sf(host, "/checkout/options").getContentAsString(StandardCharsets.UTF_8))
                .get("shippingMethods").get(0).get("id").asString();
        Map<String, Object> order = Map.of("email", uniqueEmail("klient"), "phone", "600100200", "firstName", "Jan", "lastName", "Raport",
                "paymentMethod", "COD", "shippingMethodId", shipping, "termsAccepted", true, "marketingConsent", false,
                "shippingAddress", Map.of("name", "Jan Raport", "line1", "ul. Długa 3", "postalCode", "31-001", "city", "Kraków", "countryCode", "PL"));
        var placed = mvc.perform(post("/api/v1/storefront/checkout").header("Host", host).header("X-Cart-Token", cart)
                .contentType(MediaType.APPLICATION_JSON).content(jsonMapper.writeValueAsString(order))).andReturn().getResponse();
        assertThat(placed.getStatus()).as(placed.getContentAsString(StandardCharsets.UTF_8)).isEqualTo(201);

        // the new order moves the sales version on: no waiting for the entries to expire
        await().atMost(Duration.ofSeconds(5)).until(() -> owner.get(summary).json().get("orders").asLong() == 1);
        await().atMost(Duration.ofSeconds(5)).until(() -> owner.get(base + "/orders/stats").json().get("newOrders").asLong() == 1);

        // "Bestsellery": units sold in the last 90 days first (a new query string, so not an entry kept from before)
        assertThat(firstBestseller(host, "po")).isEqualTo("Wazon");

        // cached figures are shared within the store only after the permission check
        ApiClient stranger = registeredUser(uniqueEmail("obcy"));
        assertThat(stranger.get(summary).status()).isEqualTo(404); // not a member: the store is not even shown to exist
    }
}
