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
 * Drops: a product on sale only from its release time. Before it the server refuses the cart and the order (whatever the
 * browser shows); the store shows it as an announcement or hides it completely.
 */
class ProductReleaseIT extends IntegrationTest {

    @org.springframework.beans.factory.annotation.Autowired
    private org.springframework.jdbc.core.JdbcTemplate jdbc;

    private static final DateTimeFormatter LOCAL = DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm");

    private static String base(String t) {
        return "/api/v1/tenants/" + t;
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
            req.setRemoteAddr("198.22.0." + (int) (Math.random() * 250 + 1));
            return req;
        })).andReturn().getResponse();
        String c = r.getContentAsString(java.nio.charset.StandardCharsets.UTF_8);
        return new Res(r.getStatus(), c.isBlank() ? null : jsonMapper.readTree(c));
    }

    private static Map<String, Object> product(String name, String sku, Object release) {
        Map<String, Object> v = new HashMap<>(Map.of("optionValues", Map.of(), "sku", sku, "priceMinor", 9900, "trackInventory", false,
                "allowBackorder", false, "initialStock", 0));
        Map<String, Object> p = new HashMap<>(Map.of("name", name, "status", "ACTIVE", "variants", List.of(v), "version", 0));
        if (release != null) p.put("release", release);
        return p;
    }

    @Test
    void dropsAreSoldOnlyFromTheirReleaseTime() throws Exception {
        ApiClient owner = registeredUser(uniqueEmail("drop"));
        String slug = uniqueSlug("drop");
        String t = createStore(owner, "Sklep z dropem", slug);
        String host = slug + ".shopivo.test";
        owner.post(base(t) + "/products", product("Zwykły kubek", "K-1", null));
        owner.post(base(t) + "/shipping-methods", Map.of("name", "Kurier", "type", "COURIER", "priceMinor", 1000, "active", true, "version", 0));
        owner.put(base(t) + "/payment-settings", Map.of("bankTransferEnabled", false, "codEnabled", true, "codFeeMinor", 0, "unpaidCancelDays", 7, "version", -1));
        publishStore(owner, t);

        String later = LocalDateTime.now(ZoneId.of("Europe/Warsaw")).plusHours(2).format(LOCAL);
        // A release already over cannot be set
        assertThat(owner.post(base(t) + "/products", product("Spóźniony", "S-1",
                Map.of("at", LocalDateTime.now(ZoneId.of("Europe/Warsaw")).minusHours(1).format(LOCAL), "preview", true))).code())
                .isEqualTo("RELEASE_IN_PAST");

        // Announced drop: visible with its release time, nobody can buy it yet
        var announced = owner.post(base(t) + "/products", product("Bluza Drop", "D-1", Map.of("at", later, "preview", true))).json();
        assertThat(announced.get("release").get("preview").asBoolean()).isTrue();
        String announcedSlug = announced.get("slug").asString();
        String variant = announced.get("variants").get(0).get("id").asString();
        Res page = sf("GET", host, "/products/" + announcedSlug, Map.of(), null);
        assertThat(page.status()).isEqualTo(200);
        assertThat(page.json().get("releaseAt").isNull()).isFalse();
        assertThat(sf("GET", host, "/products?size=50", Map.of(), null).json().toString()).contains("Bluza Drop");

        String cart = sf("POST", host, "/cart", Map.of(), null).json().get("token").asString();
        Res early = sf("POST", host, "/cart/items", Map.of("X-Cart-Token", cart), Map.of("variantId", variant, "quantity", 1));
        assertThat(early.status()).isEqualTo(422);
        assertThat(early.code()).isEqualTo("PRODUCT_NOT_RELEASED");
        assertThat(early.json().get("detail").asString()).contains("będzie dostępny od");

        // Hidden drop: not listed, no product page until the release
        var hidden = owner.post(base(t) + "/products", product("Sekretna czapka", "D-2", Map.of("at", later, "preview", false))).json();
        assertThat(sf("GET", host, "/products/" + hidden.get("slug").asString(), Map.of(), null).status()).isEqualTo(404);
        assertThat(sf("GET", host, "/products?size=50", Map.of(), null).json().toString()).doesNotContain("Sekretna czapka");
        // "Premiery" (?premiery=true): only announced drops, not products on sale already, not hidden ones
        var drops = sf("GET", host, "/products?premiery=true", Map.of(), null).json();
        assertThat(drops.get("totalItems").asInt()).isEqualTo(1);
        assertThat(drops.get("items").get(0).get("name").asString()).isEqualTo("Bluza Drop");

        // The panel's product list knows the upcoming drops (the template editor offers them for a countdown)
        var rows = owner.get(base(t) + "/products?size=50").json().get("items");
        java.util.Map<String, String> release = new java.util.HashMap<>();
        rows.forEach(r -> release.put(r.get("name").asString(), r.path("releaseAt").isNull() ? null : r.get("releaseAt").asString()));
        assertThat(release.get("Bluza Drop")).isNotNull();
        assertThat(release.get("Zwykły kubek")).isNull();

        // "Darmowa dostawa od …": the lowest threshold of the active methods, none = null
        assertThat(sf("GET", host, "/store", Map.of(), null).json().path("freeShippingFromMinor").isNumber()).isFalse();
        owner.post(base(t) + "/shipping-methods", Map.of("name", "Paczkomat", "type", "COURIER", "priceMinor", 1200, "freeFromMinor", 19900, "active", true, "version", 0));
        owner.post(base(t) + "/shipping-methods", Map.of("name", "Stary", "type", "COURIER", "priceMinor", 900, "freeFromMinor", 5000, "active", false, "version", 0));
        assertThat(sf("GET", host, "/store", Map.of(), null).json().get("freeShippingFromMinor").asLong()).isEqualTo(19900);

        // The release time comes (moved to the past here): on sale, also the hidden one
        TenantContext.runInTenant(UUID.fromString(t), () -> jdbc.update(
                "update products set release_at = now() - interval '1 minute' where tenant_id = ?", UUID.fromString(t)));
        assertThat(sf("GET", host, "/products/" + hidden.get("slug").asString(), Map.of(), null).status()).isEqualTo(200);
        assertThat(sf("GET", host, "/products/" + announcedSlug, Map.of(), null).json().get("releaseAt").isNull()).isTrue();
        assertThat(sf("POST", host, "/cart/items", Map.of("X-Cart-Token", cart), Map.of("variantId", variant, "quantity", 1)).status()).isEqualTo(200);

        // If the drop is moved later while it sits in a cart, the server refuses the order
        String announcedId = announced.get("id").asString();
        TenantContext.runInTenant(UUID.fromString(t), () -> jdbc.update(
                "update products set release_at = now() + interval '1 hour' where tenant_id = ? and id = ?", UUID.fromString(t), UUID.fromString(announcedId)));
        String shipping = sf("GET", host, "/checkout/options", Map.of(), null).json().get("shippingMethods").get(0).get("id").asString();
        Map<String, Object> order = Map.of("email", uniqueEmail("klient"), "phone", "600100200", "firstName", "Jan", "lastName", "Drop",
                "paymentMethod", "COD", "shippingMethodId", shipping, "termsAccepted", true, "marketingConsent", false,
                "shippingAddress", Map.of("name", "Jan Drop", "line1", "ul. Długa 3", "postalCode", "31-001", "city", "Kraków", "countryCode", "PL"));
        Res refused = sf("POST", host, "/checkout", Map.of("X-Cart-Token", cart), order);
        assertThat(refused.code()).isEqualTo("PRODUCT_NOT_RELEASED");
        // The cart shows the line as unavailable
        assertThat(sf("GET", host, "/cart", Map.of("X-Cart-Token", cart), null).json().toString()).contains("\"available\":false");
        // Released again: the order goes through
        TenantContext.runInTenant(UUID.fromString(t), () -> jdbc.update(
                "update products set release_at = now() - interval '1 minute' where tenant_id = ? and id = ?", UUID.fromString(t), UUID.fromString(announcedId)));
        assertThat(sf("POST", host, "/checkout", Map.of("X-Cart-Token", cart), order).status()).isEqualTo(201);
    }
}
