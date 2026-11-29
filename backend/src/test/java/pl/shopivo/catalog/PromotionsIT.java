package pl.shopivo.catalog;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletResponse;
import pl.shopivo.shared.tenancy.TenantContext;
import pl.shopivo.support.ApiClient;
import pl.shopivo.support.IntegrationTest;
import tools.jackson.databind.JsonNode;

/**
 * Timed promotions: the discounted price applies only inside the promotion window, in the catalogue, the cart and the
 * order alike; the best promotion wins; the Omnibus price counts earlier promotions; a running promotion cannot be
 * rewritten; an order is refused when prices changed since the customer saw them.
 */
class PromotionsIT extends IntegrationTest {

    @org.springframework.beans.factory.annotation.Autowired
    private org.springframework.jdbc.core.JdbcTemplate jdbc;

    private static final DateTimeFormatter LOCAL = DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm");
    private static final ZoneId WARSAW = ZoneId.of("Europe/Warsaw");

    private static String base(String t) {
        return "/api/v1/tenants/" + t;
    }

    private static String inHours(long hours) {
        return LocalDateTime.now(WARSAW).plusHours(hours).format(LOCAL);
    }

    private record Res(int status, JsonNode json) {
        String code() {
            return json == null || json.get("code") == null ? null : json.get("code").asString();
        }
    }

    private Res sf(String method, String host, String path, Map<String, String> headers, Object body) throws Exception {
        var b = (method.equals("GET") ? get("/api/v1/storefront" + path) : post("/api/v1/storefront" + path)).header("Host", host);
        headers.forEach(b::header);
        if (body != null) b.contentType(MediaType.APPLICATION_JSON).content(jsonMapper.writeValueAsString(body));
        MockHttpServletResponse r = mvc.perform(b.with(req -> {
            req.setRemoteAddr("198.23.0." + (int) (Math.random() * 250 + 1));
            return req;
        })).andReturn().getResponse();
        String c = r.getContentAsString(java.nio.charset.StandardCharsets.UTF_8);
        return new Res(r.getStatus(), c.isBlank() ? null : jsonMapper.readTree(c));
    }

    private static Map<String, Object> product(String name, String sku, long price, List<String> categories) {
        Map<String, Object> v = new HashMap<>(Map.of("optionValues", Map.of(), "sku", sku, "priceMinor", price, "trackInventory", false,
                "allowBackorder", false, "initialStock", 0));
        Map<String, Object> p = new HashMap<>(Map.of("name", name, "status", "ACTIVE", "variants", List.of(v), "version", 0));
        p.put("categoryIds", categories);
        return p;
    }

    private static Map<String, Object> promo(String name, String type, long value, String scope, List<String> products, List<String> categories,
            String start, String end) {
        Map<String, Object> m = new HashMap<>(Map.of("name", name, "type", type, "value", value, "scope", scope, "productIds", products,
                "categoryIds", categories, "endsAt", end));
        if (start != null) m.put("startsAt", start);
        return m;
    }

    private JsonNode variant(String host, String slug) throws Exception {
        return sf("GET", host, "/products/" + slug, Map.of(), null).json();
    }

    private void sql(String t, String statement, Object... args) {
        TenantContext.runInTenant(UUID.fromString(t), () -> jdbc.update(statement, args));
    }

    @Test
    void chosenProductsCanHaveTheirOwnDiscount() throws Exception {
        ApiClient owner = registeredUser(uniqueEmail("promo-own"));
        String slug = uniqueSlug("promo-own");
        String t = createStore(owner, "Sklep z rabatami", slug);
        String host = slug + ".shopivo.test";
        var a = owner.post(base(t) + "/products", product("Kubek", "A-1", 10_000, List.of())).json();
        var b = owner.post(base(t) + "/products", product("Talerz", "B-1", 10_000, List.of())).json();
        var c = owner.post(base(t) + "/products", product("Miska", "C-1", 10_000, List.of())).json();
        var d = owner.post(base(t) + "/products", product("Dzbanek", "D-1", 10_000, List.of())).json();
        String aId = a.get("id").asString(), bId = b.get("id").asString(), cId = c.get("id").asString();
        owner.post(base(t) + "/shipping-methods", Map.of("name", "Kurier", "type", "COURIER", "priceMinor", 1000, "active", true, "version", 0));
        owner.put(base(t) + "/payment-settings", Map.of("bankTransferEnabled", false, "codEnabled", true, "codFeeMinor", 0, "unpaidCancelDays", 7, "version", -1));
        publishStore(owner, t);

        Map<String, Object> in = promo("Black Week", "PERCENT", 15, "PRODUCTS", List.of(aId, bId, cId), List.of(), null, inHours(30));
        // Validation: values for products outside the promotion, out of range, unknown occasion
        in.put("productValues", Map.of(d.get("id").asString(), 10));
        assertThat(owner.post(base(t) + "/promotions", in).code()).isEqualTo("PRODUCT_NOT_IN_PROMOTION");
        in.put("productValues", Map.of(aId, 95));
        assertThat(owner.post(base(t) + "/promotions", in).code()).isEqualTo("INVALID_DISCOUNT");
        in.put("productValues", Map.of(aId, 5));
        in.put("occasion", "nie-ma-takiej");
        assertThat(owner.post(base(t) + "/promotions", in).code()).isEqualTo("INVALID_OCCASION");

        // −5% on the mug, −30% on the plate, the default −15% on the bowl (a value equal to the default is not stored)
        in.put("occasion", "black_week");
        in.put("productValues", Map.of(aId, 5, bId, 30, cId, 15));
        var created = owner.post(base(t) + "/promotions", in);
        assertThat(created.status()).isEqualTo(201);
        JsonNode p = created.json();
        assertThat(p.get("occasion").asString()).isEqualTo("black_week");
        assertThat(p.get("valueMin").asLong()).isEqualTo(5);
        assertThat(p.get("valueMax").asLong()).isEqualTo(30);
        Map<String, JsonNode> refs = new HashMap<>();
        p.get("products").forEach(r -> refs.put(r.get("id").asString(), r));
        assertThat(refs.get(aId).get("value").asLong()).isEqualTo(5);
        assertThat(refs.get(bId).get("value").asLong()).isEqualTo(30);
        assertThat(refs.get(cId).get("value").isNull()).isTrue();
        assertThat(refs.get(aId).get("priceMinor").asLong()).isEqualTo(10_000);

        assertThat(variant(host, a.get("slug").asString()).get("variants").get(0).get("priceMinor").asLong()).isEqualTo(9_500);
        assertThat(variant(host, b.get("slug").asString()).get("variants").get(0).get("priceMinor").asLong()).isEqualTo(7_000);
        assertThat(variant(host, c.get("slug").asString()).get("variants").get(0).get("priceMinor").asLong()).isEqualTo(8_500);
        assertThat(variant(host, d.get("slug").asString()).get("variants").get(0).get("priceMinor").asLong()).isEqualTo(10_000);
        // The store's banner gets the largest discount ("do −30%")
        JsonNode info = sf("GET", host, "/promotions/" + p.get("id").asString(), Map.of(), null).json();
        assertThat(info.get("valueMax").asLong()).isEqualTo(30);
        assertThat(info.get("occasion").asString()).isEqualTo("black_week");

        // Running: the per-product discounts are fixed as well; the occasion (a label) may change
        String id = p.get("id").asString();
        Map<String, Object> changed = new HashMap<>(in);
        changed.put("productValues", Map.of(aId, 6, bId, 30));
        assertThat(owner.put(base(t) + "/promotions/" + id, changed).code()).isEqualTo("PROMOTION_RUNNING");
        Map<String, Object> relabeled = new HashMap<>(in);
        relabeled.put("occasion", "cyber_monday");
        var ok = owner.put(base(t) + "/promotions/" + id, relabeled);
        assertThat(ok.status()).isEqualTo(200);
        assertThat(ok.json().get("occasion").asString()).isEqualTo("cyber_monday");
    }

    @Test
    void promotionsChangePricesOnlyInsideTheirWindow() throws Exception {
        ApiClient owner = registeredUser(uniqueEmail("promo"));
        String slug = uniqueSlug("promo");
        String t = createStore(owner, "Sklep z promocją", slug);
        String host = slug + ".shopivo.test";
        String cat = owner.post(base(t) + "/categories", Map.of("name", "Kubki", "visible", true, "version", 0)).json().get("id").asString();
        String sub = owner.post(base(t) + "/categories", Map.of("name", "Kubki termiczne", "parentId", cat, "visible", true, "version", 0))
                .json().get("id").asString();
        var mug = owner.post(base(t) + "/products", product("Kubek termiczny", "K-1", 10_000, List.of(sub))).json();
        var plate = owner.post(base(t) + "/products", product("Talerz", "T-1", 4_000, List.of())).json();
        String mugId = mug.get("id").asString();
        String mugSlug = mug.get("slug").asString();
        String mugVariant = mug.get("variants").get(0).get("id").asString();
        owner.post(base(t) + "/shipping-methods", Map.of("name", "Kurier", "type", "COURIER", "priceMinor", 1000, "active", true, "version", 0));
        owner.put(base(t) + "/payment-settings", Map.of("bankTransferEnabled", false, "codEnabled", true, "codFeeMinor", 0, "unpaidCancelDays", 7, "version", -1));
        publishStore(owner, t);
        // The prices existed for a while before any promotion (Omnibus looks 30 days back)
        sql(t, "update variant_price_history set valid_from = now() - interval '20 days' where tenant_id = ?", UUID.fromString(t));

        // Validation
        assertThat(owner.post(base(t) + "/promotions", promo("Za dużo", "PERCENT", 95, "ALL", List.of(), List.of(), null, inHours(5))).code())
                .isEqualTo("INVALID_DISCOUNT");
        assertThat(owner.post(base(t) + "/promotions", promo("Wczoraj", "PERCENT", 10, "ALL", List.of(), List.of(), inHours(-30), inHours(5))).code())
                .isEqualTo("PROMOTION_START_IN_PAST");
        assertThat(owner.post(base(t) + "/promotions", promo("Pusta", "PERCENT", 10, "PRODUCTS", List.of(), List.of(), null, inHours(5))).code())
                .isEqualTo("PROMOTION_PRODUCTS_REQUIRED");
        assertThat(owner.post(base(t) + "/promotions", promo("Odwrócona", "PERCENT", 10, "ALL", List.of(), List.of(), inHours(5), inHours(2))).code())
                .isEqualTo("PROMOTION_END_BEFORE_START");

        // Scheduled: -20% on the category "Kubki" (covers its subcategory) from in 2 hours. Prices do not change yet.
        var scheduled = owner.post(base(t) + "/promotions", promo("Black Week", "PERCENT", 20, "CATEGORIES", List.of(), List.of(cat),
                inHours(2), inHours(30)));
        assertThat(scheduled.status()).isEqualTo(201);
        assertThat(scheduled.json().get("status").asString()).isEqualTo("SCHEDULED");
        assertThat(scheduled.json().get("productCount").asLong()).isEqualTo(1);
        assertThat(scheduled.json().get("deletable").asBoolean()).isTrue();
        String promoId = scheduled.json().get("id").asString();
        assertThat(variant(host, mugSlug).get("variants").get(0).get("priceMinor").asLong()).isEqualTo(10_000);
        assertThat(variant(host, mugSlug).get("promotion").isNull()).isTrue();
        // A scheduled promotion can still be changed
        var edited = owner.put(base(t) + "/promotions/" + promoId, promo("Black Week", "PERCENT", 25, "CATEGORIES", List.of(), List.of(cat),
                inHours(2), inHours(30)));
        assertThat(edited.json().get("value").asLong()).isEqualTo(25);

        // The start comes (moved to the past here): price -25% in the product page, cards and the "on sale" list
        sql(t, "update promotions set starts_at = now() - interval '1 day' where tenant_id = ? and id = ?", UUID.fromString(t), UUID.fromString(promoId));
        JsonNode page = variant(host, mugSlug);
        assertThat(page.get("variants").get(0).get("priceMinor").asLong()).isEqualTo(7_500);
        assertThat(page.get("variants").get(0).get("compareAtMinor").asLong()).isEqualTo(10_000);
        assertThat(page.get("variants").get(0).get("lowestPrice30dMinor").asLong()).isEqualTo(10_000);
        assertThat(page.get("promotion").get("name").asString()).isEqualTo("Black Week");
        JsonNode sale = sf("GET", host, "/products?promocje=true", Map.of(), null).json();
        assertThat(sale.toString()).contains("Kubek termiczny").doesNotContain("Talerz");
        assertThat(sale.get("items").get(0).get("priceMinor").asLong()).isEqualTo(7_500);
        assertThat(variant(host, plate.get("slug").asString()).get("variants").get(0).get("priceMinor").asLong()).isEqualTo(4_000);
        // A campaign banner linked to the promotion: its data and only its products
        JsonNode info = sf("GET", host, "/promotions/" + promoId, Map.of(), null).json();
        assertThat(info.get("status").asString()).isEqualTo("ACTIVE");
        assertThat(info.get("value").asLong()).isEqualTo(25);
        JsonNode covered = sf("GET", host, "/products?promocja=" + promoId, Map.of(), null).json();
        assertThat(covered.get("totalItems").asLong()).isEqualTo(1);
        assertThat(covered.toString()).contains("Kubek termiczny");
        assertThat(sf("GET", host, "/promotions/" + UUID.randomUUID(), Map.of(), null).status()).isEqualTo(404);

        // Running: the discount and the products are fixed (prices already shown); name and end can change
        assertThat(owner.put(base(t) + "/promotions/" + promoId, promo("Black Week", "PERCENT", 50, "CATEGORIES", List.of(), List.of(cat),
                null, inHours(30))).code()).isEqualTo("PROMOTION_RUNNING");
        var renamed = owner.put(base(t) + "/promotions/" + promoId, promo("Black Week 2026", "PERCENT", 25, "CATEGORIES", List.of(), List.of(cat),
                null, inHours(48)));
        assertThat(renamed.status()).isEqualTo(200);
        assertThat(renamed.json().get("status").asString()).isEqualTo("ACTIVE");
        assertThat(owner.delete(base(t) + "/promotions/" + promoId).code()).isEqualTo("PROMOTION_IN_PRICE_HISTORY");

        // Cart and order use the promotional price
        String cart = sf("POST", host, "/cart", Map.of(), null).json().get("token").asString();
        var line = sf("POST", host, "/cart/items", Map.of("X-Cart-Token", cart), Map.of("variantId", mugVariant, "quantity", 2)).json();
        assertThat(line.get("subtotalMinor").asLong()).isEqualTo(15_000);

        // A better promotion on the same product wins; promotions do not stack (-30 zł: 70,00 < 75,00)
        var amount = owner.post(base(t) + "/promotions", promo("Kubek dnia", "AMOUNT", 3_000, "PRODUCTS", List.of(mugId), List.of(), null, inHours(3)));
        assertThat(amount.json().get("status").asString()).isEqualTo("ACTIVE");
        assertThat(variant(host, mugSlug).get("variants").get(0).get("priceMinor").asLong()).isEqualTo(7_000);
        assertThat(variant(host, mugSlug).get("promotion").get("name").asString()).isEqualTo("Kubek dnia");
        // An amount at or above the price never makes a product free
        owner.post(base(t) + "/promotions", promo("Za duża kwota", "AMOUNT", 4_000, "PRODUCTS",
                List.of(plate.get("id").asString()), List.of(), null, inHours(3)));
        assertThat(variant(host, plate.get("slug").asString()).get("variants").get(0).get("priceMinor").asLong()).isEqualTo(4_000);

        // The customer saw 2 × 75,00 at checkout; the price changed meanwhile → refused, nothing ordered
        String shipping = sf("GET", host, "/checkout/options", Map.of(), null).json().get("shippingMethods").get(0).get("id").asString();
        Map<String, Object> order = new HashMap<>(Map.of("email", uniqueEmail("klient"), "phone", "600100200", "firstName", "Jan", "lastName",
                "Promo", "paymentMethod", "COD", "shippingMethodId", shipping, "termsAccepted", true, "marketingConsent", false,
                "shippingAddress", Map.of("name", "Jan Promo", "line1", "ul. Długa 3", "postalCode", "31-001", "city", "Kraków", "countryCode", "PL")));
        order.put("expectedSubtotalMinor", 15_000);
        Res changed = sf("POST", host, "/checkout", Map.of("X-Cart-Token", cart), order);
        assertThat(changed.status()).isEqualTo(409);
        assertThat(changed.code()).isEqualTo("PRICES_CHANGED");
        assertThat(sf("GET", host, "/cart", Map.of("X-Cart-Token", cart), null).json().get("subtotalMinor").asLong()).isEqualTo(14_000);

        // Ending the promotions brings the regular price back at once
        assertThat(owner.post(base(t) + "/promotions/" + amount.json().get("id").asString() + "/end", null).json().get("status").asString())
                .isEqualTo("ENDED");
        for (JsonNode p : owner.get(base(t) + "/promotions").json()) {
            if (p.get("status").asString().equals("ACTIVE")) owner.post(base(t) + "/promotions/" + p.get("id").asString() + "/end", null);
        }
        assertThat(variant(host, mugSlug).get("variants").get(0).get("priceMinor").asLong()).isEqualTo(10_000);
        assertThat(variant(host, mugSlug).get("variants").get(0).get("compareAtMinor").isNull()).isTrue();
        order.put("expectedSubtotalMinor", 20_000);
        Res placed = sf("POST", host, "/checkout", Map.of("X-Cart-Token", cart), order);
        assertThat(placed.status()).isEqualTo(201);
        assertThat(placed.json().get("totalMinor").asLong()).isEqualTo(21_000);
        // An ended promotion is kept 30 days (Omnibus), then it can be deleted
        assertThat(owner.delete(base(t) + "/promotions/" + promoId).code()).isEqualTo("PROMOTION_IN_PRICE_HISTORY");

        // Omnibus: a later manual price cut shows the lowest price of the last 30 days, including the promotion (70,00)
        var full = owner.get(base(t) + "/products/" + mugId).json();
        Map<String, Object> cut = product("Kubek termiczny", "K-1", 9_000, List.of(sub));
        Map<String, Object> v = new HashMap<>(Map.of("id", mugVariant, "optionValues", Map.of(), "sku", "K-1", "priceMinor", 9_000,
                "compareAtMinor", 10_000, "trackInventory", false, "allowBackorder", false));
        cut.put("variants", List.of(v));
        cut.put("version", full.get("version").asLong());
        assertThat(owner.put(base(t) + "/products/" + mugId, cut).status()).isEqualTo(200);
        assertThat(variant(host, mugSlug).get("variants").get(0).get("lowestPrice30dMinor").asLong()).isEqualTo(7_000);

        sql(t, "update promotions set ends_at = now() - interval '31 days', starts_at = now() - interval '40 days' where tenant_id = ? and id = ?",
                UUID.fromString(t), UUID.fromString(promoId));
        assertThat(owner.delete(base(t) + "/promotions/" + promoId).status()).isEqualTo(204);

        // Another store's member cannot see or change these promotions
        ApiClient stranger = registeredUser(uniqueEmail("obcy"));
        assertThat(stranger.get(base(t) + "/promotions").status()).isIn(403, 404);
    }
}
