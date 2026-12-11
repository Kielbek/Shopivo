package pl.shopivo.stores;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import pl.shopivo.support.ApiClient;
import pl.shopivo.support.IntegrationTest;
import tools.jackson.databind.JsonNode;

/** Analytics tags: validated ids, tenant isolation, exposed to the storefront only once the store is live. */
class StoreTrackingIT extends IntegrationTest {

    private JsonNode publicStore(String host) throws Exception {
        String body = mvc.perform(get("/api/v1/storefront/store").header("Host", host)).andReturn().getResponse()
                .getContentAsString(java.nio.charset.StandardCharsets.UTF_8);
        return jsonMapper.readTree(body);
    }

    @Test
    void tagsAreValidatedIsolatedAndPublishedWithTheStore() throws Exception {
        ApiClient owner = registeredUser(uniqueEmail("tagi"));
        String slug = uniqueSlug("tagi");
        String host = slug + ".shopivo.test";
        String t = createStore(owner, "Sklep z tagami", slug);
        String url = "/api/v1/tenants/" + t + "/tracking";

        assertThat(owner.get(url).json().get("ga4Id").isNull()).isTrue();
        Map<String, Object> bad = new HashMap<>();
        bad.put("ga4Id", "UA-1234-1");
        bad.put("gtmId", null);
        bad.put("metaPixelId", null);
        assertThat(owner.put(url, bad).status()).isEqualTo(422);
        bad.put("ga4Id", null);
        bad.put("metaPixelId", "<script>");
        assertThat(owner.put(url, bad).status()).isEqualTo(422);

        Map<String, Object> ok = new HashMap<>();
        ok.put("ga4Id", " g-abc123xyz ");
        ok.put("gtmId", "");
        ok.put("metaPixelId", "1234567890");
        var saved = owner.put(url, ok);
        assertThat(saved.status()).as(saved.body()).isEqualTo(200);
        assertThat(saved.json().get("ga4Id").asString()).isEqualTo("G-ABC123XYZ");
        assertThat(saved.json().get("gtmId").isNull()).isTrue();

        ApiClient other = registeredUser(uniqueEmail("tagi-obcy"));
        createStore(other, "Obcy", uniqueSlug("tagi-obcy"));
        assertThat(other.get(url).status()).isIn(403, 404);
        assertThat(other.put(url, ok).status()).isIn(403, 404);

        // Not published yet: the storefront gets no tags
        assertThat(publicStore(host).get("tracking").isNull()).isTrue();
        Map<String, Object> v = new HashMap<>(Map.of("optionValues", Map.of(), "sku", "T-1", "priceMinor", 1000, "trackInventory", false,
                "allowBackorder", false, "initialStock", 0));
        owner.post("/api/v1/tenants/" + t + "/products", Map.of("name", "Produkt", "status", "ACTIVE", "variants", List.of(v), "version", 0));
        owner.post("/api/v1/tenants/" + t + "/shipping-methods", Map.of("name", "Kurier", "type", "COURIER", "priceMinor", 1000, "active", true, "version", 0));
        owner.put("/api/v1/tenants/" + t + "/payment-settings", Map.of("bankTransferEnabled", false, "codEnabled", true, "codFeeMinor", 0,
                "unpaidCancelDays", 7, "version", -1));
        publishStore(owner, t);
        JsonNode tracking = publicStore(host).get("tracking");
        assertThat(tracking.get("ga4Id").asString()).isEqualTo("G-ABC123XYZ");
        assertThat(tracking.get("metaPixelId").asString()).isEqualTo("1234567890");
    }
}
