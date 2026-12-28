package pl.shopivo.admin;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import pl.shopivo.support.ApiClient;
import pl.shopivo.support.IntegrationTest;
import tools.jackson.databind.JsonNode;

/** Staff see which integrations stores connected and where something needs attention — never the credentials. */
class IntegrationsOverviewIT extends IntegrationTest {

    private static JsonNode find(JsonNode list, String key) {
        for (JsonNode n : list) if (n.get("key").asString().equals(key)) return n;
        return null;
    }

    @Test
    void staffSeeConnectedIntegrationsWithoutSecrets() {
        ApiClient admin = login("admin@shopivo.test", "Platforma!Testowa-2026");
        ApiClient owner = registeredUser(uniqueEmail("integracje"));
        String t = createStore(owner, "Sklep Integracje", uniqueSlug("integracje"));
        String base = "/api/v1/tenants/" + t;

        String secret = "sekret-integracji-987";
        assertThat(owner.put(base + "/online-payments", Map.of("providerId", "fake", "credentials", Map.of("secret", secret),
                "sandbox", true, "version", -1)).status()).isEqualTo(200);
        var key = owner.post(base + "/api-keys", Map.of("name", "ERP", "scopes", List.of("PRODUCTS_READ")));
        assertThat(key.status()).as(key.body()).isEqualTo(201);

        assertThat(owner.get("/api/v1/admin/integrations").status()).isEqualTo(403);
        var list = admin.get("/api/v1/admin/integrations");
        assertThat(list.status()).as(list.body()).isEqualTo(200);
        assertThat(find(list.json(), "payments-stripe")).isNotNull();
        JsonNode fake = find(list.json(), "payments-fake");
        assertThat(fake).isNotNull();
        assertThat(fake.get("stores").asLong()).isPositive();
        assertThat(fake.get("problems").asLong()).isPositive(); // saved but never verified
        assertThat(find(list.json(), "api-keys").get("stores").asLong()).isPositive();

        var detail = admin.get("/api/v1/admin/integrations/payments-fake");
        assertThat(detail.status()).isEqualTo(200);
        JsonNode row = null;
        for (JsonNode r : detail.json().get("stores")) if (r.get("tenantId").asString().equals(t)) row = r;
        assertThat(row).isNotNull();
        assertThat(row.get("storeName").asString()).isEqualTo("Sklep Integracje");
        assertThat(row.get("status").asString()).isEqualTo("WARNING");
        assertThat(row.get("detail").asString()).isEqualTo("Tryb testowy");
        assertThat(detail.body()).doesNotContain(secret);

        var keys = admin.get("/api/v1/admin/integrations/api-keys");
        assertThat(keys.body()).contains("Sklep Integracje", "1 aktywny klucz").doesNotContain(key.json().get("token").asString());
        assertThat(admin.get("/api/v1/admin/integrations/nieznana").status()).isEqualTo(404);
    }
}
