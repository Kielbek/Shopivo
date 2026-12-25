package pl.shopivo.stores;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletResponse;
import pl.shopivo.support.ApiClient;
import pl.shopivo.support.IntegrationTest;
import tools.jackson.databind.JsonNode;

/**
 * Selling in English: the merchant turns English on and translates a product, a category and a phrase; a customer
 * asking for English (X-Shop-Language) gets the translated texts, Polish where nothing is translated, and the
 * order keeps the Polish names for the merchant.
 */
class LanguagesIT extends IntegrationTest {

    private String host;

    private static String base(String t) {
        return "/api/v1/tenants/" + t;
    }

    private JsonNode sf(String method, String path, String language, Map<String, String> headers, Object body) throws Exception {
        var b = ("GET".equals(method) ? get("/api/v1/storefront" + path) : post("/api/v1/storefront" + path)).header("Host", host);
        if (language != null) b.header("X-Shop-Language", language);
        headers.forEach(b::header);
        if (body != null) b.contentType(MediaType.APPLICATION_JSON).content(jsonMapper.writeValueAsString(body));
        MockHttpServletResponse r = mvc.perform(b.with(req -> {
            req.setRemoteAddr("198.27.0." + (int) (Math.random() * 250 + 1));
            return req;
        })).andReturn().getResponse();
        assertThat(r.getStatus()).as(path).isLessThan(300);
        String c = r.getContentAsString(java.nio.charset.StandardCharsets.UTF_8);
        return c.isBlank() ? null : jsonMapper.readTree(c);
    }

    @Test
    void englishCustomerSeesTranslatedCatalogueAndPolishFallback() throws Exception {
        ApiClient owner = registeredUser(uniqueEmail("jezyki"));
        String slug = uniqueSlug("jezyki");
        String t = createStore(owner, "Sklep po angielsku", slug);
        host = slug + ".shopivo.test";
        String cat = owner.post(base(t) + "/categories", Map.of("name", "Lampy", "visible", true, "version", 0)).json().get("id").asString();
        Map<String, Object> v = new HashMap<>(Map.of("optionValues", Map.of(), "sku", "L-1", "priceMinor", 10_000, "trackInventory", false,
                "allowBackorder", false, "initialStock", 0));
        var product = owner.post(base(t) + "/products", Map.of("name", "Lampa stojąca", "description", "<p>Ciepłe światło</p>", "status", "ACTIVE",
                "categoryIds", List.of(cat), "variants", List.of(v), "version", 0)).json();
        String productId = product.get("id").asString();
        String productSlug = product.get("slug").asString();
        owner.post(base(t) + "/products", Map.of("name", "Kubek", "status", "ACTIVE", "variants",
                List.of(new HashMap<>(Map.of("optionValues", Map.of(), "sku", "K-1", "priceMinor", 3_000, "trackInventory", false,
                        "allowBackorder", false, "initialStock", 0))), "version", 0));
        owner.post(base(t) + "/shipping-methods", Map.of("name", "Kurier", "type", "COURIER", "priceMinor", 1_500, "active", true, "version", 0));
        owner.put(base(t) + "/payment-settings", Map.of("bankTransferEnabled", true, "bankAccountHolder", "Sklep", "bankAccountNumber",
                "PL61109010140000071219812874", "codEnabled", false, "codFeeMinor", 0, "unpaidCancelDays", 7, "version", -1));
        publishStore(owner, t);

        // Settings: only supported languages; Polish is the store's own
        assertThat(owner.put(base(t) + "/languages", Map.of("languages", List.of("xx"))).code()).isEqualTo("LANGUAGE_NOT_SUPPORTED");
        var settings = owner.put(base(t) + "/languages", Map.of("languages", List.of("EN")));
        assertThat(settings.status()).isEqualTo(200);
        assertThat(settings.json().get("extra").toString()).isEqualTo("[\"en\"]");

        // Translations
        var saved = owner.put(base(t) + "/products/" + productId + "/translations",
                Map.of("en", Map.of("name", "Floor lamp", "description", "<p>Warm light</p>")));
        assertThat(saved.status()).isEqualTo(200);
        assertThat(saved.json().get("en").get("name").asString()).isEqualTo("Floor lamp");
        assertThat(owner.put(base(t) + "/languages/en/categories", Map.of("categories", List.of(Map.of("id", cat, "name", "Lamps")))).status()).isEqualTo(200);
        assertThat(owner.put(base(t) + "/languages/en/phrases", Map.of("phrases", List.of(Map.of("source", "Nowości", "target", "New in")))).status())
                .isEqualTo(200);
        assertThat(owner.put(base(t) + "/languages/en/phrases", Map.of("phrases", List.of(Map.of("source", "Bez tłumaczenia", "target", "")))).code())
                .isEqualTo("PHRASE_INCOMPLETE");

        // Store info: languages offered, the language of the request and the merchant's phrases
        var store = sf("GET", "/store", "en", Map.of(), null);
        assertThat(store.get("language").asString()).isEqualTo("en");
        assertThat(store.get("languages").toString()).isEqualTo("[\"pl\",\"en\"]");
        assertThat(store.get("phrases").get("Nowości").asString()).isEqualTo("New in");
        assertThat(sf("GET", "/store", "de", Map.of(), null).get("language").asString()).isEqualTo("pl");
        assertThat(sf("GET", "/store", null, Map.of(), null).get("phrases").size()).isZero();

        // Catalogue: translated where translated, Polish otherwise; search finds the English name
        var page = sf("GET", "/products/" + productSlug, "en", Map.of(), null);
        assertThat(page.get("name").asString()).isEqualTo("Floor lamp");
        assertThat(page.get("description").asString()).contains("Warm light");
        assertThat(sf("GET", "/products/" + productSlug, null, Map.of(), null).get("name").asString()).isEqualTo("Lampa stojąca");
        String list = sf("GET", "/products", "en", Map.of(), null).toString();
        assertThat(list).contains("Floor lamp").contains("Kubek").doesNotContain("Lampa stojąca");
        assertThat(sf("GET", "/products?q=floor", "en", Map.of(), null).toString()).contains("Floor lamp");
        assertThat(sf("GET", "/categories", "en", Map.of(), null).toString()).contains("Lamps").doesNotContain("Lampy");
        assertThat(sf("GET", "/categories", null, Map.of(), null).toString()).contains("Lampy");

        // Cart in English
        String variant = product.get("variants").get(0).get("id").asString();
        String token = sf("POST", "/cart", "en", Map.of(), null).get("token").asString();
        var cart = sf("POST", "/cart/items", "en", Map.of("X-Cart-Token", token), Map.of("variantId", variant, "quantity", 1));
        assertThat(cart.get("lines").get(0).get("name").asString()).isEqualTo("Floor lamp");
        assertThat(sf("GET", "/cart", null, Map.of("X-Cart-Token", token), null).get("lines").get(0).get("name").asString())
                .isEqualTo("Lampa stojąca");

        // Turning English off: the header is ignored
        owner.put(base(t) + "/languages", Map.of("languages", List.of()));
        assertThat(sf("GET", "/store", "en", Map.of(), null).get("language").asString()).isEqualTo("pl");
    }
}
