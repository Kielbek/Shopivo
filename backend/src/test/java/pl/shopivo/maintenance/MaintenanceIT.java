package pl.shopivo.maintenance;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.HashMap;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletResponse;
import pl.shopivo.support.ApiClient;
import pl.shopivo.support.IntegrationTest;

/** The platform team turns maintenance on: writes of merchants and customers wait, reading and the admin keep working. */
class MaintenanceIT extends IntegrationTest {

    private static final String ADMIN = "/api/v1/admin/maintenance";

    private static Map<String, Object> save(boolean enabled, String message, Instant until) {
        Map<String, Object> body = new HashMap<>();
        body.put("enabled", enabled);
        body.put("message", message);
        body.put("until", until == null ? null : until.toString());
        return body;
    }

    @Test
    void writesWaitWhileReadingAndTheAdminKeepWorking() throws Exception {
        ApiClient owner = registeredUser(uniqueEmail("serwis"));
        String slug = uniqueSlug("serwis");
        String t = createStore(owner, "Serwis", slug);
        ApiClient admin = login("admin@shopivo.test", "Platforma!Testowa-2026");
        try {
            assertThat(client().get("/api/v1/maintenance").json().get("enabled").asBoolean()).isFalse();
            // Only the platform admin turns it on; the planned end must be soon and in the future
            assertThat(owner.put(ADMIN, save(true, null, null)).status()).isEqualTo(403);
            assertThat(admin.put(ADMIN, save(true, null, Instant.now().minusSeconds(60))).code()).isEqualTo("INVALID_UNTIL");
            assertThat(admin.put(ADMIN, save(true, null, Instant.now().plus(40, ChronoUnit.DAYS))).code()).isEqualTo("INVALID_UNTIL");

            Instant until = Instant.now().plus(2, ChronoUnit.HOURS);
            var on = admin.put(ADMIN, save(true, "Przenosimy bazę danych.", until));
            assertThat(on.status()).isEqualTo(200);
            assertThat(on.json().get("enabled").asBoolean()).isTrue();
            var notice = client().get("/api/v1/maintenance").json();
            assertThat(notice.get("message").asString()).isEqualTo("Przenosimy bazę danych.");
            assertThat(notice.has("updatedBy")).isFalse();

            // A merchant's change waits, with the time to try again
            var refused = owner.post("/api/v1/tenants/" + t + "/categories", Map.of("name", "Nowa", "visible", true, "version", 0));
            assertThat(refused.status()).isEqualTo(503);
            assertThat(refused.code()).isEqualTo("MAINTENANCE");
            assertThat(refused.json().get("detail").asString()).contains("spróbuj ponownie po");
            long retry = Long.parseLong(refused.raw().getHeader("Retry-After"));
            assertThat(retry).isBetween(7000L, 7200L);
            // Reading works
            assertThat(owner.get("/api/v1/tenants/" + t + "/categories").status()).isEqualTo(200);
            // A customer's cart waits too; a payment operator's webhook is not refused
            assertThat(storefront(slug, "/api/v1/storefront/cart").getStatus()).isEqualTo(503);
            assertThat(storefront(slug, "/api/v1/webhooks/store-payments/" + t + "/payu").getStatus()).isNotEqualTo(503);
            // The audit log of the platform has it
            assertThat(admin.get("/api/v1/admin/audit-logs?size=20").body()).contains("platform.maintenance.enabled");
        } finally {
            assertThat(admin.put(ADMIN, save(false, "zostaje?", null)).status()).isEqualTo(200);
        }
        var off = client().get("/api/v1/maintenance").json();
        assertThat(off.get("enabled").asBoolean()).isFalse();
        assertThat(off.get("message").isNull()).isTrue();
        assertThat(owner.post("/api/v1/tenants/" + t + "/categories", Map.of("name", "Nowa", "visible", true, "version", 0)).status()).isEqualTo(201);
    }

    private MockHttpServletResponse storefront(String slug, String path) throws Exception {
        return mvc.perform(post(path).header("Host", slug + ".shopivo.test").contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andReturn().getResponse();
    }
}
