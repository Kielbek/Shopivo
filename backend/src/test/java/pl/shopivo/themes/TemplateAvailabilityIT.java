package pl.shopivo.themes;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import pl.shopivo.support.ApiClient;
import pl.shopivo.support.IntegrationTest;
import tools.jackson.databind.JsonNode;

/** Staff hide a template: new choices stop, a store that already uses it keeps it, the default cannot be hidden. */
class TemplateAvailabilityIT extends IntegrationTest {

    private static List<String> codes(JsonNode presets) {
        List<String> out = new ArrayList<>();
        presets.forEach(p -> out.add(p.get("code").asString()));
        return out;
    }

    private static long version(ApiClient c, String tenant) {
        return c.get("/api/v1/tenants/" + tenant + "/theme").json().get("state").get("version").asLong();
    }

    @Test
    void hiddenTemplateLeavesTheGalleryButStaysWithItsStores() {
        ApiClient admin = login("admin@shopivo.test", "Platforma!Testowa-2026");
        ApiClient owner = registeredUser(uniqueEmail("motyw"));
        String fresh = createStore(owner, "Sklep Bez Nordivo", uniqueSlug("motyw-a"));
        String user = createStore(owner, "Sklep Z Nordivo", uniqueSlug("motyw-b"));
        assertThat(owner.put("/api/v1/tenants/" + user + "/theme", Map.of("code", "NORDIVO", "version", version(owner, user))).status())
                .isEqualTo(200);

        assertThat(owner.get("/api/v1/admin/templates").status()).isEqualTo(403);
        var list = admin.get("/api/v1/admin/templates");
        assertThat(list.status()).isEqualTo(200);
        assertThat(list.json().size()).isEqualTo(ThemeRegistry.PRESETS.size());
        list.json().forEach(t -> {
            assertThat(t.get("isDefault").asBoolean()).isEqualTo("VELMIRA".equals(t.get("code").asString()));
            assertThat(t.get("sections").asInt()).isPositive();
            // New stores that never chose a template count towards the default one
            if (t.get("isDefault").asBoolean()) assertThat(t.get("stores").asLong()).isPositive();
        });

        assertThat(admin.put("/api/v1/admin/templates/VELMIRA/availability", Map.of("available", false)).code()).isEqualTo("TEMPLATE_DEFAULT");
        assertThat(admin.put("/api/v1/admin/templates/NIEMA/availability", Map.of("available", false)).status()).isEqualTo(404);
        assertThat(owner.put("/api/v1/admin/templates/NORDIVO/availability", Map.of("available", false)).status()).isEqualTo(403);
        try {
            var hidden = admin.put("/api/v1/admin/templates/NORDIVO/availability", Map.of("available", false));
            assertThat(hidden.status()).as(hidden.body()).isEqualTo(200);
            hidden.json().forEach(t -> assertThat(t.get("available").asBoolean()).isEqualTo(!"NORDIVO".equals(t.get("code").asString())));
            assertThat(owner.get("/api/v1/template-availability").json().get("hidden").toString()).contains("NORDIVO");

            // A store that does not use it: gone from the gallery, cannot be chosen
            assertThat(codes(owner.get("/api/v1/tenants/" + fresh + "/theme").json().get("presets"))).doesNotContain("NORDIVO").contains("VELMIRA");
            assertThat(owner.put("/api/v1/tenants/" + fresh + "/theme", Map.of("code", "NORDIVO", "version", version(owner, fresh))).code())
                    .isEqualTo("THEME_UNAVAILABLE");

            // The store that uses it keeps it in the gallery and can save and publish it
            assertThat(codes(owner.get("/api/v1/tenants/" + user + "/theme").json().get("presets"))).contains("NORDIVO");
            assertThat(owner.put("/api/v1/tenants/" + user + "/theme", Map.of("code", "NORDIVO", "version", version(owner, user))).status())
                    .isEqualTo(200);
            assertThat(owner.post("/api/v1/tenants/" + user + "/theme/publish", Map.of()).status()).isEqualTo(200);
        } finally {
            assertThat(admin.put("/api/v1/admin/templates/NORDIVO/availability", Map.of("available", true)).status()).isEqualTo(200);
        }
        assertThat(owner.put("/api/v1/tenants/" + fresh + "/theme", Map.of("code", "NORDIVO", "version", version(owner, fresh))).status())
                .isEqualTo(200);
        assertThat(admin.get("/api/v1/admin/audit-logs?size=100").json().get("items").toString())
                .contains("admin.template.hidden", "admin.template.shown");
    }
}
