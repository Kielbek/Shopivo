package pl.shopivo.subscriptions;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;
import java.time.ZoneId;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import pl.shopivo.support.ApiClient;
import pl.shopivo.support.IntegrationTest;

/** Plan functions are enforced: changes refused (402), reads and switching off still possible, the history limited. */
class PlanFeaturesIT extends IntegrationTest {

    private static Map<String, Object> code(String code) {
        return new HashMap<>(Map.of("code", code, "kind", "ORDER", "valueType", "PERCENT", "value", 10, "scope", "ALL",
                "productIds", List.of(), "categoryIds", List.of(), "excludeSale", false, "oncePerCustomer", false, "active", true));
    }

    @Test
    void functionsOutsideThePlanAreRefusedButStayReadableAndRemovable() {
        ApiClient owner = registeredUser(uniqueEmail("plan"));
        String t = createStore(owner, "Sklep Planu", uniqueSlug("plan"));
        String base = "/api/v1/tenants/" + t;
        // The trial includes the marketing tools: a code can be created.
        var created = owner.post(base + "/discount-codes", code("START10"));
        assertThat(created.status()).as(created.body()).isEqualTo(201);
        String id = created.json().get("id").asString();

        ApiClient admin = login("admin@shopivo.test", "Platforma!Testowa-2026");
        for (String key : List.of("marketing.tools", "integrations.external", "analytics.advanced")) {
            assertThat(admin.put("/api/v1/admin/subscriptions/" + t + "/overrides/" + key, Map.of("value", "false", "reason", "Test planu"))
                    .status()).isEqualTo(204);
        }

        var refused = owner.post(base + "/discount-codes", code("NOWY5"));
        assertThat(refused.status()).isEqualTo(402);
        assertThat(refused.code()).isEqualTo("FEATURE_NOT_IN_PLAN");
        assertThat(refused.body()).contains("Narzędzia marketingowe", "marketing.tools");
        assertThat(owner.put(base + "/discount-codes/" + id, code("START10")).status()).isEqualTo(402);
        assertThat(owner.get(base + "/discount-codes").status()).isEqualTo(200);
        assertThat(owner.get(base + "/promotions").status()).isEqualTo(200);
        assertThat(owner.delete(base + "/discount-codes/" + id).status()).isEqualTo(204);

        assertThat(owner.put(base + "/integrations/baselinker/token", Map.of("token", "x".repeat(40))).code()).isEqualTo("FEATURE_NOT_IN_PLAN");
        assertThat(owner.get(base + "/integrations/baselinker").status()).isEqualTo(200);

        LocalDate today = LocalDate.now(ZoneId.of("Europe/Warsaw"));
        assertThat(owner.get(base + "/reports/summary?from=" + today.minusDays(59) + "&to=" + today).status()).isEqualTo(200);
        var old = owner.get(base + "/reports/summary?from=" + today.minusDays(200) + "&to=" + today);
        assertThat(old.status()).isEqualTo(402);
        assertThat(old.code()).isEqualTo("FEATURE_NOT_IN_PLAN");

        // Back in the plan: everything works again.
        assertThat(admin.put("/api/v1/admin/subscriptions/" + t + "/overrides/marketing.tools", Map.of("value", "true", "reason", "Test")).status())
                .isEqualTo(204);
        assertThat(owner.post(base + "/discount-codes", code("NOWY5")).status()).isEqualTo(201);
    }
}
