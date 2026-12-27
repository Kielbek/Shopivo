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
    void phraseValidationAndStaleWritesPreserveTheCurrentDictionary() throws Exception {
        ApiClient owner = registeredUser(uniqueEmail("phrases"));
        String t = createStore(owner, "Teksty", uniqueSlug("phrases"));
        String path = base(t) + "/languages/en/phrases";
        assertThat(owner.post(base(t) + "/languages", Map.of("language", "en")).status()).isEqualTo(200);
        var original = List.of(Map.of("source", "Twój koszyk", "target", "Your basket"));
        assertThat(owner.put(path, Map.of("phrases", original, "original", List.of())).status()).isEqualTo(200);
        assertThat(owner.put(path, Map.of("phrases", List.of(original.getFirst(),
                Map.of("source", "Twój  koszyk", "target", "Cart")))).code()).isEqualTo("PHRASE_DUPLICATE");
        assertThat(owner.put(path, Map.of()).code()).isEqualTo("PHRASES_REQUIRED");
        assertThat(owner.put(path, Map.of("phrases", List.of(), "original", List.of())).code()).isEqualTo("PHRASES_CHANGED");
        assertThat(owner.get(path).json().get("phrases").get(0).get("target").asString()).isEqualTo("Your basket");
        assertThat(owner.put(path, Map.of("phrases", List.of(), "original", original)).status()).isEqualTo(200);
        assertThat(owner.get(path).json().get("phrases").size()).isZero();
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
        assertThat(owner.post(base(t) + "/languages", Map.of("language", "xx")).code()).isEqualTo("LANGUAGE_NOT_SUPPORTED");
        var settings = owner.post(base(t) + "/languages", Map.of("language", "EN"));
        assertThat(settings.status()).isEqualTo(200);
        assertThat(settings.json().get("extra").toString()).isEqualTo("[\"en\"]");
        assertThat(settings.json().get("languages").get(0).get("published").asBoolean()).isFalse();
        assertThat(owner.post(base(t) + "/languages", Map.of("language", "en")).code()).isEqualTo("LANGUAGE_EXISTS");
        assertThat(owner.post(base(t) + "/languages", Map.of("language", "de")).status()).isEqualTo(200);

        // A hidden language: customers do not get it, the merchant's preview does
        assertThat(sf("GET", "/store", "en", Map.of(), null).get("language").asString()).isEqualTo("pl");
        String preview = owner.post(base(t) + "/store/preview-token", Map.of()).json().get("token").asString();
        var previewed = sf("GET", "/store", "en", Map.of("X-Store-Preview", preview), null);
        assertThat(previewed.get("language").asString()).isEqualTo("en");
        assertThat(previewed.get("languages").toString()).isEqualTo("[\"pl\",\"en\",\"de\"]");
        assertThat(owner.put(base(t) + "/languages/en/published", Map.of("published", true)).status()).isEqualTo(200);
        assertThat(owner.put(base(t) + "/languages/fr/published", Map.of("published", true)).status()).isEqualTo(404);

        // Translations (with the progress: nothing translated yet)
        var progress = owner.get(base(t) + "/languages/en/progress").json();
        assertThat(progress.get("products").asInt()).isEqualTo(2);
        assertThat(progress.get("productsTranslated").asInt()).isZero();
        var saved = owner.put(base(t) + "/products/" + productId + "/translations",
                Map.of("en", Map.of("name", "Floor lamp", "description", "<p>Warm light</p>")));
        assertThat(saved.status()).isEqualTo(200);
        assertThat(saved.json().get("en").get("name").asString()).isEqualTo("Floor lamp");
        assertThat(owner.put(base(t) + "/languages/en/categories", Map.of("categories", List.of(Map.of("id", cat, "name", "Lamps")))).status()).isEqualTo(200);
        assertThat(owner.put(base(t) + "/languages/en/phrases", Map.of("phrases", List.of(Map.of("source", "Nowości", "target", "New in")))).status())
                .isEqualTo(200);
        assertThat(owner.put(base(t) + "/languages/en/phrases", Map.of("phrases", List.of(Map.of("source", "Bez tłumaczenia", "target", "")))).code())
                .isEqualTo("PHRASE_INCOMPLETE");

        progress = owner.get(base(t) + "/languages/en/progress").json();
        assertThat(progress.get("productsTranslated").asInt()).isEqualTo(1);
        assertThat(progress.get("categoriesTranslated").asInt()).isEqualTo(1);
        assertThat(progress.get("phrases").asInt()).isEqualTo(1);
        var missing = owner.get(base(t) + "/languages/en/products?missing=true").json();
        assertThat(missing.get("total").asInt()).isEqualTo(1);
        assertThat(missing.get("items").get(0).get("name").asString()).isEqualTo("Kubek");
        var all = owner.get(base(t) + "/languages/en/products?q=floor").json();
        assertThat(all.get("items").get(0).get("translatedName").asString()).isEqualTo("Floor lamp");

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

        // Hiding English again, then removing it: the header is ignored; translations stay for when it comes back
        owner.put(base(t) + "/languages/en/published", Map.of("published", false));
        assertThat(sf("GET", "/store", "en", Map.of(), null).get("language").asString()).isEqualTo("pl");
        assertThat(owner.delete(base(t) + "/languages/en").json().get("extra").toString()).isEqualTo("[\"de\"]");
        owner.post(base(t) + "/languages", Map.of("language", "en"));
        assertThat(owner.get(base(t) + "/products/" + productId + "/translations").json().get("en").get("name").asString()).isEqualTo("Floor lamp");
    }
}
