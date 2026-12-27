package pl.shopivo.content;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletResponse;
import pl.shopivo.email.EmailMessage;
import pl.shopivo.support.ApiClient;
import pl.shopivo.support.IntegrationTest;
import tools.jackson.databind.JsonNode;

/**
 * A store selling in German: pages (the terms included), posts, FAQ questions and blog categories have German texts
 * under the same addresses, Polish where nothing is translated; the merchant sees what is missing; an order placed in
 * German gets its e-mail in German, the merchant's copy stays Polish.
 */
class ContentTranslationsIT extends IntegrationTest {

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
            req.setRemoteAddr("198.28.0." + (int) (Math.random() * 250 + 1));
            return req;
        })).andReturn().getResponse();
        String c = r.getContentAsString(StandardCharsets.UTF_8);
        assertThat(r.getStatus()).as(path + " " + c).isLessThan(300);
        return c.isBlank() ? null : jsonMapper.readTree(c);
    }

    private static Map<String, Object> entry(String kind, String title, String body, long version) {
        Map<String, Object> m = new HashMap<>();
        m.put("kind", kind);
        m.put("title", title);
        m.put("body", body);
        m.put("status", "PUBLISHED");
        m.put("version", version);
        return m;
    }

    @Test
    void germanContentUnderTheSameAddressesAndOrderMailInTheCustomersLanguage() throws Exception {
        ApiClient owner = registeredUser(uniqueEmail("tresci"));
        String slug = uniqueSlug("tresci");
        String t = createStore(owner, "Sklep z treściami", slug);
        host = slug + ".shopivo.test";
        Map<String, Object> v = new HashMap<>(Map.of("optionValues", Map.of(), "sku", "T-1", "priceMinor", 10_000, "trackInventory", false,
                "allowBackorder", false, "initialStock", 0));
        var product = owner.post(base(t) + "/products", Map.of("name", "Lampa", "status", "ACTIVE", "variants", List.of(v), "version", 0)).json();
        owner.post(base(t) + "/shipping-methods", Map.of("name", "Kurier", "type", "COURIER", "priceMinor", 1_500, "active", true, "version", 0));
        owner.put(base(t) + "/payment-settings", Map.of("bankTransferEnabled", true, "bankAccountHolder", "Sklep", "bankAccountNumber",
                "PL61109010140000071219812874", "codEnabled", false, "codFeeMinor", 0, "unpaidCancelDays", 7, "version", -1));

        // Content: the terms, an own page, a post in a category, a question
        var terms = owner.post(base(t) + "/content/legal/TERMS", Map.of()).json();
        String termsId = terms.get("id").asString();
        String termsBody = "## Postanowienia ogólne\n\nSklep prowadzi Jan Kowalski.";
        assertThat(owner.put(base(t) + "/content/" + termsId, entry("PAGE", "Regulamin sklepu", termsBody, terms.get("version").asLong())).status())
                .isEqualTo(200);
        var about = owner.post(base(t) + "/content", entry("PAGE", "O nas", "Rodzinna pracownia.", 0)).json();
        String category = owner.post(base(t) + "/blog-categories", Map.of("name", "Porady")).json().get("id").asString();
        Map<String, Object> post = entry("POST", "Jak dbać o lampę", "Wstęp o lampach.", 0);
        post.put("categoryId", category);
        var article = owner.post(base(t) + "/content", post).json();
        String question = owner.post(base(t) + "/faq", Map.of("topic", "Dostawa", "question", "Ile trwa dostawa?", "answer", "Dwa dni."))
                .json().get("id").asString();
        owner.post(base(t) + "/faq", Map.of("topic", "Dostawa", "question", "Czy wysyłacie za granicę?", "answer", "Tak."));
        owner.put(base(t) + "/navigation", Map.of("items", List.of(Map.of("label", "Nowości", "path", "/produkty")), "version", -1));
        publishStore(owner, t);
        owner.post(base(t) + "/languages", Map.of("language", "de"));
        owner.put(base(t) + "/languages/de/published", Map.of("published", true));

        // Nothing translated yet: everything is listed as missing
        var progress = owner.get(base(t) + "/languages/de/content-progress").json();
        assertThat(progress.get("pages").asInt()).isGreaterThanOrEqualTo(2);
        assertThat(progress.get("pagesTranslated").asInt()).isZero();
        assertThat(progress.get("posts").asInt()).isEqualTo(1);
        assertThat(progress.get("faq").asInt()).isEqualTo(2);
        JsonNode rows = owner.get(base(t) + "/languages/de/content").json();
        assertThat(rows.get(0).get("systemKey").isNull()).isFalse();
        assertThat(rows.get(rows.size() - 1).get("kind").asString()).isEqualTo("POST");
        assertThat(owner.get(base(t) + "/languages/de/phrase-suggestions").json().get("texts").toString()).contains("Nowości");

        // Translations: a title is what switches the page over
        assertThat(owner.put(base(t) + "/content/" + termsId + "/translations", Map.of("de", Map.of("body", "Nur Text"))).code())
                .isEqualTo("TRANSLATION_TITLE_REQUIRED");
        var saved = owner.put(base(t) + "/content/" + termsId + "/translations",
                Map.of("de", Map.of("title", "AGB", "body", "## Allgemeines\n\nDen Shop betreibt Jan Kowalski.", "seoDescription", "Unsere AGB")));
        assertThat(saved.status()).as(saved.body()).isEqualTo(200);
        assertThat(saved.json().get("de").get("title").asString()).isEqualTo("AGB");
        assertThat(saved.json().get("en").get("title").isNull()).isTrue();
        owner.put(base(t) + "/content/" + article.get("id").asString() + "/translations",
                Map.of("de", Map.of("title", "Lampenpflege", "body", "Einleitung über Lampen.")));
        owner.put(base(t) + "/languages/de/faq", Map.of("items", List.of(Map.of("id", question, "topic", "Versand",
                "question", "Wie lange dauert der Versand?", "answer", "Zwei Tage."))));
        owner.put(base(t) + "/languages/de/blog-categories", Map.of("categories", List.of(Map.of("id", category, "name", "Ratgeber"))));
        owner.put(base(t) + "/languages/de/phrases", Map.of("phrases", List.of(Map.of("source", "Nowości", "target", "Neuheiten"))));
        assertThat(owner.put(base(t) + "/content/" + termsId + "/translations", Map.of("fr", Map.of("title", "CGV"))).code())
                .isEqualTo("LANGUAGE_NOT_SUPPORTED");

        progress = owner.get(base(t) + "/languages/de/content-progress").json();
        assertThat(progress.get("pagesTranslated").asInt()).isEqualTo(1);
        assertThat(progress.get("postsTranslated").asInt()).isEqualTo(1);
        assertThat(progress.get("faqTranslated").asInt()).isEqualTo(1);
        assertThat(owner.get(base(t) + "/languages/de/phrase-suggestions").json().get("texts").toString()).doesNotContain("Nowości");

        // The store in German: same addresses, German texts where translated, Polish elsewhere
        JsonNode page = sf("GET", "/pages/regulamin", "de", Map.of(), null);
        assertThat(page.get("title").asString()).isEqualTo("AGB");
        assertThat(page.get("body").asString()).contains("Den Shop betreibt");
        assertThat(page.get("seoDescription").asString()).isEqualTo("Unsere AGB");
        assertThat(sf("GET", "/pages/regulamin", null, Map.of(), null).get("title").asString()).isEqualTo("Regulamin sklepu");
        assertThat(sf("GET", "/pages/" + about.get("slug").asString(), "de", Map.of(), null).get("title").asString()).isEqualTo("O nas");
        JsonNode card = sf("GET", "/posts", "de", Map.of(), null).get("items").get(0);
        assertThat(card.get("title").asString()).isEqualTo("Lampenpflege");
        assertThat(card.get("excerpt").asString()).isEqualTo("Einleitung über Lampen.");
        assertThat(card.get("category").get("name").asString()).isEqualTo("Ratgeber");
        assertThat(sf("GET", "/blog-categories", "de", Map.of(), null).toString()).contains("Ratgeber").doesNotContain("Porady");
        String faq = sf("GET", "/faq", "de", Map.of(), null).toString();
        assertThat(faq).contains("Wie lange dauert der Versand?").contains("Versand").contains("Czy wysyłacie za granicę?");
        assertThat(sf("GET", "/faq", null, Map.of(), null).toString()).contains("Ile trwa dostawa?");
        assertThat(sf("GET", "/store", "de", Map.of(), null).get("footerLinks").toString()).contains("AGB");

        // An order placed in German: the customer's e-mail in German, the merchant's in Polish
        String token = sf("POST", "/cart", "de", Map.of(), null).get("token").asString();
        sf("POST", "/cart/items", "de", Map.of("X-Cart-Token", token), Map.of("variantId", product.get("variants").get(0).get("id").asString(), "quantity", 1));
        String shipping = sf("GET", "/checkout/options", "de", Map.of(), null).get("shippingMethods").get(0).get("id").asString();
        String customer = uniqueEmail("kunde");
        sf("POST", "/checkout", "de", Map.of("X-Cart-Token", token), Map.of("email", customer, "phone", "600100200", "firstName", "Anna",
                "lastName", "Schmidt", "paymentMethod", "BANK_TRANSFER", "shippingMethodId", shipping, "termsAccepted", true, "marketingConsent", false,
                "shippingAddress", Map.of("name", "Anna Schmidt", "line1", "Hauptstraße 1", "postalCode", "31-001", "city", "Kraków", "countryCode", "PL")));
        EmailMessage mail = emails.awaitEmail(customer, "Bestellbestätigung");
        assertThat(mail.htmlBody()).contains("lang=\"de\"").contains("Vielen Dank für Ihre Bestellung bei Sklep z treściami")
                .contains("Bitte überweisen Sie 115,00 zł").contains("Verwendungszweck").contains("Produkte").contains("Gesamt (inkl. MwSt.")
                .contains("1 Stk.").contains("Nachricht von").doesNotContain("Dziękujemy");
        EmailMessage merchant = org.awaitility.Awaitility.await().atMost(java.time.Duration.ofSeconds(10)).until(() -> emails.sent().stream()
                .filter(m -> "zamowienia@example.com".equals(m.to()) && m.htmlBody().contains(customer)).findFirst().orElse(null), java.util.Objects::nonNull);
        assertThat(merchant.htmlBody()).contains("złożył(a) zamówienie").contains("Produkty").doesNotContain("Gesamt");

        // A Polish order stays Polish
        String token2 = sf("POST", "/cart", null, Map.of(), null).get("token").asString();
        sf("POST", "/cart/items", null, Map.of("X-Cart-Token", token2), Map.of("variantId", product.get("variants").get(0).get("id").asString(), "quantity", 1));
        String polish = uniqueEmail("klient");
        sf("POST", "/checkout", null, Map.of("X-Cart-Token", token2), Map.of("email", polish, "phone", "600100200", "firstName", "Jan",
                "lastName", "Nowak", "paymentMethod", "BANK_TRANSFER", "shippingMethodId", shipping, "termsAccepted", true, "marketingConsent", false,
                "shippingAddress", Map.of("name", "Jan Nowak", "line1", "ul. Długa 3", "postalCode", "31-001", "city", "Kraków", "countryCode", "PL")));
        assertThat(emails.awaitEmail(polish, "Potwierdzenie zamówienia").htmlBody()).contains("Dziękujemy za zamówienie").contains("1 szt.")
                .contains("Wiadomość od sklepu");

        // Another store cannot read or write these translations
        ApiClient other = registeredUser(uniqueEmail("obcy"));
        String tb = createStore(other, "Obcy", uniqueSlug("obcy"));
        assertThat(other.get(base(tb) + "/content/" + termsId + "/translations").status()).isEqualTo(404);
        assertThat(other.put(base(tb) + "/languages/de/faq", Map.of("items", List.of(Map.of("id", question, "question", "x")))).status())
                .isEqualTo(404);
    }
}
