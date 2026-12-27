package pl.shopivo.content;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletResponse;
import pl.shopivo.support.ApiClient;
import pl.shopivo.support.IntegrationTest;
import tools.jackson.databind.JsonNode;

/** The store's FAQ (switch, questions, ready questions, order) and the search engine verification (Search Console, Bing). */
class FaqIT extends IntegrationTest {

    private static String base(String t) {
        return "/api/v1/tenants/" + t;
    }

    private MockHttpServletResponse sf(String host, String path) throws Exception {
        return mvc.perform(get("/api/v1/storefront" + path).header("Host", host)).andReturn().getResponse();
    }

    private JsonNode json(MockHttpServletResponse r) throws Exception {
        return jsonMapper.readTree(r.getContentAsString(StandardCharsets.UTF_8));
    }

    private static Map<String, Object> item(String topic, String question, String answer, Boolean visible) {
        Map<String, Object> m = new HashMap<>(Map.of("topic", topic, "question", question, "answer", answer));
        if (visible != null) m.put("visible", visible);
        return m;
    }

    /** What publishing needs: an active product, a shipping method and a payment method. */
    private void readyToPublish(ApiClient owner, String t) {
        Map<String, Object> v = new HashMap<>(Map.of("optionValues", Map.of(), "sku", "F-1", "priceMinor", 4900, "trackInventory", false,
                "allowBackorder", false, "initialStock", 0));
        owner.post(base(t) + "/products", Map.of("name", "Produkt", "status", "ACTIVE", "variants", List.of(v), "version", 0));
        owner.post(base(t) + "/shipping-methods", Map.of("name", "Kurier", "type", "COURIER", "priceMinor", 1500, "active", true, "version", 0));
        owner.put(base(t) + "/payment-settings", Map.of("bankTransferEnabled", false, "codEnabled", true, "codFeeMinor", 0,
                "unpaidCancelDays", 7, "version", -1));
    }

    @Test
    void faqIsShownWhenOnAndFilledListedInTheSitemapAndManagedOnlyByTheStore() throws Exception {
        ApiClient owner = registeredUser(uniqueEmail("faq"));
        String slug = uniqueSlug("faq");
        String host = slug + ".shopivo.test";
        String t = createStore(owner, "Sklep z pytaniami", slug);
        readyToPublish(owner, t);
        publishStore(owner, t);

        // On by default, but without questions there is no FAQ page
        assertThat(owner.get(base(t) + "/faq-settings").json().get("enabled").asBoolean()).isTrue();
        assertThat(sf(host, "/faq").getStatus()).isEqualTo(404);
        assertThat(json(sf(host, "/store")).get("faq").asBoolean()).isFalse();
        assertThat(owner.put(base(t) + "/faq-settings", Map.of("enabled", true)).code()).isEqualTo("FAQ_EMPTY");

        // Ready questions: grouped by topic, added in one go, never twice
        JsonNode ready = owner.get(base(t) + "/faq/suggestions").json();
        assertThat(ready.size()).isGreaterThanOrEqualTo(10);
        assertThat(ready.get(0).get("topic").asString()).isEqualTo("Zamówienia");
        var added = owner.post(base(t) + "/faq/suggestions", Map.of("indexes", List.of(0, 1, 1)));
        assertThat(added.status()).as(added.body()).isEqualTo(200);
        assertThat(added.json().size()).isEqualTo(2);
        assertThat(owner.post(base(t) + "/faq/suggestions", Map.of("indexes", List.of(0))).json().size()).isEqualTo(2);
        assertThat(owner.post(base(t) + "/faq/suggestions", Map.of("indexes", List.of(999))).code()).isEqualTo("UNKNOWN_SUGGESTION");

        // Own questions, validated
        var own = owner.post(base(t) + "/faq", item("Dostawa", "Czy wysyłacie za granicę?", "Tak, do krajów **UE**.", null));
        assertThat(own.status()).as(own.body()).isEqualTo(201);
        assertThat(owner.post(base(t) + "/faq", item("", "Pytanie?", "Odp.", null)).code()).isEqualTo("TOPIC_REQUIRED");
        assertThat(owner.post(base(t) + "/faq", item("Dostawa", "Pytanie?", " ", null)).code()).isEqualTo("ANSWER_REQUIRED");
        String hiddenId = owner.post(base(t) + "/faq", item("Dostawa", "Szkic pytania?", "Jeszcze nie.", false)).json().get("id").asString();

        JsonNode store = json(sf(host, "/store"));
        assertThat(store.get("faq").asBoolean()).isTrue();
        JsonNode faq = json(sf(host, "/faq"));
        assertThat(faq.get("title").asString()).isEqualTo("Najczęstsze pytania");
        assertThat(faq.get("items").size()).isEqualTo(3);
        assertThat(faq.toString()).doesNotContain("Szkic pytania");
        assertThat(sf(host, "/sitemap.xml").getContentAsString(StandardCharsets.UTF_8)).contains(".test/faq</loc>");

        // Order and edits
        List<String> ids = new ArrayList<>();
        owner.get(base(t) + "/faq").json().forEach(i -> ids.add(i.get("id").asString()));
        java.util.Collections.reverse(ids);
        assertThat(owner.put(base(t) + "/faq/order", Map.of("order", ids)).json().get(0).get("id").asString()).isEqualTo(hiddenId);
        assertThat(owner.put(base(t) + "/faq/order", Map.of("order", ids.subList(0, 1))).code()).isEqualTo("INVALID_ORDER");
        var edited = owner.put(base(t) + "/faq/" + hiddenId, item("Dostawa", "Czy mogę odebrać osobiście?", "Tak.", true));
        assertThat(edited.json().get("visible").asBoolean()).isTrue();
        assertThat(json(sf(host, "/faq")).get("items").get(0).get("question").asString()).isEqualTo("Czy mogę odebrać osobiście?");
        assertThat(owner.delete(base(t) + "/faq/" + hiddenId).status()).isEqualTo(204);

        // Title and intro; switched off: the questions stay in the panel, the store has no FAQ
        owner.put(base(t) + "/faq-settings", Map.of("enabled", true, "title", "Centrum pomocy", "intro", "Krótko i na temat."));
        assertThat(json(sf(host, "/faq")).get("title").asString()).isEqualTo("Centrum pomocy");
        assertThat(owner.put(base(t) + "/faq-settings", Map.of("enabled", false)).json().get("enabled").asBoolean()).isFalse();
        assertThat(sf(host, "/faq").getStatus()).isEqualTo(404);
        assertThat(json(sf(host, "/store")).get("faq").asBoolean()).isFalse();
        assertThat(sf(host, "/sitemap.xml").getContentAsString(StandardCharsets.UTF_8)).doesNotContain("/faq<");
        assertThat(owner.get(base(t) + "/faq").json().size()).isEqualTo(3);

        // Another store can't read or change this store's FAQ
        ApiClient other = registeredUser(uniqueEmail("faq-other"));
        assertThat(other.get(base(t) + "/faq").status()).isIn(403, 404);
        assertThat(other.put(base(t) + "/faq-settings", Map.of("enabled", true)).status()).isIn(403, 404);
        assertThat(other.delete(base(t) + "/faq/" + ids.get(1)).status()).isIn(403, 404);
    }

    @Test
    void searchEngineVerificationAcceptsTheWholeTagAndServesGooglesFileOnTheLiveStoreOnly() throws Exception {
        ApiClient owner = registeredUser(uniqueEmail("gsc"));
        String slug = uniqueSlug("gsc");
        String host = slug + ".shopivo.test";
        String t = createStore(owner, "Sklep w Google", slug);

        // The whole tag from Search Console or just its value; Google's file by name or by its content
        var saved = owner.put(base(t) + "/seo-settings", Map.of(
                "googleVerification", "<meta name=\"google-site-verification\" content=\"AbCdEf_123-xyzXYZ0987\" />",
                "googleHtmlFile", "google-site-verification: google1a2b3c4d5e6f7a8b.html",
                "bingVerification", "1234567890ABCDEF1234567890ABCDEF"));
        assertThat(saved.status()).as(saved.body()).isEqualTo(200);
        assertThat(saved.json().get("googleVerification").asString()).isEqualTo("AbCdEf_123-xyzXYZ0987");
        assertThat(saved.json().get("googleHtmlFile").asString()).isEqualTo("google1a2b3c4d5e6f7a8b.html");
        assertThat(owner.put(base(t) + "/seo-settings", Map.of("googleVerification", "<script>alert(1)</script>")).code())
                .isEqualTo("GOOGLE_TOKEN_INVALID");
        assertThat(owner.put(base(t) + "/seo-settings", Map.of("googleHtmlFile", "plik.html")).code()).isEqualTo("GOOGLE_FILE_INVALID");
        assertThat(owner.get(base(t) + "/seo-settings").json().get("bingVerification").asString()).isEqualTo("1234567890ABCDEF1234567890ABCDEF");

        // Not published yet: nothing is public
        assertThat(sf(host, "/verification/google1a2b3c4d5e6f7a8b.html").getStatus()).isEqualTo(404);

        readyToPublish(owner, t);
        publishStore(owner, t);
        JsonNode store = json(sf(host, "/store"));
        assertThat(store.get("verification").get("google").asString()).isEqualTo("AbCdEf_123-xyzXYZ0987");
        assertThat(store.get("verification").get("bing").asString()).isEqualTo("1234567890ABCDEF1234567890ABCDEF");
        var file = sf(host, "/verification/google1a2b3c4d5e6f7a8b.html");
        assertThat(file.getStatus()).isEqualTo(200);
        assertThat(file.getContentAsString()).isEqualTo("google-site-verification: google1a2b3c4d5e6f7a8b.html");
        assertThat(sf(host, "/verification/google0000000000000000.html").getStatus()).isEqualTo(404);
        assertThat(sf(host, "/robots.txt").getContentAsString()).contains("Sitemap: ").contains("Disallow: /konto");

        // Cleared: no tags
        owner.put(base(t) + "/seo-settings", Map.of());
        assertThat(json(sf(host, "/store")).get("verification").isNull()).isTrue();

        ApiClient other = registeredUser(uniqueEmail("gsc-other"));
        assertThat(other.put(base(t) + "/seo-settings", Map.of("googleVerification", "ZZZZZZZZZZZZ")).status()).isIn(403, 404);
    }
}
