package pl.shopivo.marketplaces;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;

import java.net.URI;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletResponse;
import pl.shopivo.support.ApiClient;
import pl.shopivo.support.FakeAllegro;
import pl.shopivo.support.IntegrationTest;
import tools.jackson.databind.JsonNode;

/** Allegro: sign-in through Shopivo's application, offers by EAN, sales off the stock, stock back to the offers. */
class AllegroIT extends IntegrationTest {

    private static String base(String t) {
        return "/api/v1/tenants/" + t;
    }

    private static Map<String, Object> variant(Map<String, String> values, String sku, long price, int stock, String ean) {
        Map<String, Object> v = new HashMap<>(Map.of("optionValues", values, "sku", sku, "priceMinor", price, "trackInventory", true,
                "allowBackorder", false, "initialStock", stock));
        if (ean != null) v.put("ean", ean);
        return v;
    }

    private MockHttpServletResponse callback(String query) throws Exception {
        return mvc.perform(get("/api/v1/oauth/allegro/callback?" + query)).andReturn().getResponse();
    }

    private static String param(String url, String name) {
        for (String p : URI.create(url).getRawQuery().split("&")) {
            if (p.startsWith(name + "=")) return URLDecoder.decode(p.substring(name.length() + 1), StandardCharsets.UTF_8);
        }
        return null;
    }

    @Test
    void sellerConnectsListsByEanAndAllegroSalesLowerTheStock() throws Exception {
        ALLEGRO.reset();
        ApiClient owner = registeredUser(uniqueEmail("allegro"));
        String t = createStore(owner, "Sklep Allegro", uniqueSlug("allegro"));
        String al = base(t) + "/integrations/allegro";
        Map<String, Object> mug = new HashMap<>(Map.of("name", "Kubek ceramiczny", "status", "ACTIVE", "vatRateBps", 2300, "version", 0,
                "options", List.of(Map.of("name", "Kolor", "values", List.of("Biały", "Czarny")))));
        mug.put("variants", List.of(variant(Map.of("Kolor", "Biały"), "KUB-B", 4900, 5, FakeAllegro.KNOWN_GTIN),
                variant(Map.of("Kolor", "Czarny"), "KUB-C", 4900, 3, "5901234123464")));
        String mugId = owner.post(base(t) + "/products", mug).json().get("id").asString();
        Map<String, Object> noEan = new HashMap<>(Map.of("name", "Talerz bez kodu", "status", "ACTIVE", "vatRateBps", 2300, "version", 0));
        noEan.put("variants", List.of(variant(Map.of(), "TAL-1", 2900, 4, null)));
        String noEanId = owner.post(base(t) + "/products", noEan).json().get("id").asString();

        JsonNode before = owner.get(al).json();
        assertThat(before.get("available").asBoolean()).isTrue();
        assertThat(before.get("connected").asBoolean()).isFalse();
        assertThat(owner.post(base(t) + "/products/" + mugId + "/allegro", Map.of()).status()).as("not connected").isEqualTo(404);

        // Sign-in at Allegro: our application's client id, our callback, a one-use state
        String url = owner.post(al + "/connect", Map.of()).json().get("url").asString();
        assertThat(url).startsWith(ALLEGRO.url() + "/auth/oauth/authorize?response_type=code&client_id=" + FakeAllegro.CLIENT_ID);
        assertThat(param(url, "redirect_uri")).endsWith("/api/v1/oauth/allegro/callback");
        String state = param(url, "state");
        assertThat(callback("state=wymyslony&code=" + FakeAllegro.CODE).getHeader("Location")).endsWith("/sklepy?blad=polaczenie-wygaslo");
        var back = callback("state=" + state + "&code=" + FakeAllegro.CODE);
        assertThat(back.getStatus()).isEqualTo(302);
        assertThat(back.getHeader("Location")).endsWith("/sklep/" + t + "/integracje/allegro?allegro=polaczono");
        assertThat(callback("state=" + state + "&code=" + FakeAllegro.CODE).getHeader("Location")).as("state works once").endsWith("blad=polaczenie-wygaslo");
        JsonNode connected = owner.get(al).json();
        assertThat(connected.get("connected").asBoolean()).isTrue();
        assertThat(connected.get("login").asString()).isEqualTo(FakeAllegro.LOGIN);
        assertThat(connected.toString()).doesNotContain(ALLEGRO.accessToken);

        // "Wystaw na Allegro": by EAN; a GTIN Allegro does not know comes back with Allegro's own explanation
        assertThat(owner.post(base(t) + "/products/" + noEanId + "/allegro", Map.of()).code()).isEqualTo("EAN_REQUIRED");
        var listed = owner.post(base(t) + "/products/" + mugId + "/allegro", Map.of());
        assertThat(listed.status()).as(listed.body()).isEqualTo(200);
        JsonNode white = listed.json().get(0);
        JsonNode black = listed.json().get(1);
        assertThat(white.get("status").asString()).isEqualTo("LISTED");
        assertThat(white.get("url").asString()).startsWith("https://allegro.pl.allegrosandbox.pl/oferta/");
        assertThat(black.get("status").asString()).isEqualTo("FAILED");
        assertThat(black.get("error").asString()).contains("Nie znaleźliśmy produktu o podanym numerze GTIN");
        String offerId = white.get("offerId").asString();
        JsonNode sent = ALLEGRO.offerState.get(offerId);
        assertThat(sent.get("productSet").get(0).get("product").get("idType").asString()).isEqualTo("GTIN");
        assertThat(sent.get("sellingMode").get("price").get("amount").asString()).isEqualTo("49.00");
        assertThat(sent.get("stock").get("available").asInt()).isEqualTo(5);
        assertThat(sent.get("publication").get("status").asString()).isEqualTo("ACTIVE");
        assertThat(sent.get("external").get("id").asString()).isEqualTo(white.get("variantId").asString());
        int posts = ALLEGRO.calls("POST", "/sale/product-offers").size();
        owner.post(base(t) + "/products/" + mugId + "/allegro", Map.of());
        assertThat(ALLEGRO.calls("POST", "/sale/product-offers").size() - posts).as("an existing offer is not listed again").isEqualTo(1);

        // Nothing changed: no updates; a paid Allegro order lowers the store stock once and the offer gets the new stock
        assertThat(owner.post(al + "/sync", Map.of()).json().get("offersUpdated").asInt()).isZero();
        ALLEGRO.addSale(offerId, 2);
        var sync = owner.post(al + "/sync", Map.of()).json();
        assertThat(sync.get("status").asString()).isEqualTo("OK");
        assertThat(sync.get("salesApplied").asInt()).isEqualTo(1);
        assertThat(owner.get(base(t) + "/products/" + mugId).json().get("variants").get(0).get("onHand").asInt()).isEqualTo(3);
        assertThat(ALLEGRO.offerState.get(offerId).get("stock").get("available").asInt()).isEqualTo(3);
        owner.post(al + "/sync", Map.of());
        assertThat(owner.get(base(t) + "/products/" + mugId).json().get("variants").get(0).get("onHand").asInt()).as("each sale once").isEqualTo(3);
        assertThat(owner.get(al).json().get("sales").asInt()).isEqualTo(1);

        // Other stores: nothing
        ApiClient other = registeredUser(uniqueEmail("allegro-obcy"));
        createStore(other, "Obcy", uniqueSlug("allegro-obcy"));
        assertThat(other.get(base(t) + "/products/" + mugId + "/allegro").status()).isEqualTo(404);
        assertThat(other.post(al + "/sync", Map.of()).status()).isEqualTo(404);

        assertThat(owner.delete(al).status()).isEqualTo(204);
        assertThat(owner.get(al).json().get("connected").asBoolean()).isFalse();
    }
}
