package pl.shopivo.admin;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import pl.shopivo.shared.tenancy.TenantContext;
import pl.shopivo.support.ApiClient;
import pl.shopivo.support.IntegrationTest;
import tools.jackson.databind.JsonNode;

/** New and incomplete stores show up in the moderation queue; a decision takes them out, a warning reaches the owners. */
class StoreModerationIT extends IntegrationTest {

    @Autowired
    JdbcTemplate jdbc;

    @Test
    void queueNotesAndDecisions() {
        ApiClient admin = login("admin@shopivo.test", "Platforma!Testowa-2026");
        String ownerEmail = uniqueEmail("moderacja");
        ApiClient owner = registeredUser(ownerEmail);
        String store = createStore(owner, "Moderacja A", uniqueSlug("mod-a"));
        String base = "/api/v1/admin/tenants/" + store + "/moderation";

        // Staff only; a draft store is not in the queue
        assertThat(owner.get("/api/v1/admin/moderation").status()).isEqualTo(403);
        assertThat(owner.get(base).status()).isEqualTo(403);
        assertThat(inQueue(admin, store)).isNull();

        // Published two days ago, without terms or privacy policy
        markPublished(store);
        JsonNode row = inQueue(admin, store);
        assertThat(row).isNotNull();
        assertThat(texts(row.get("signals"))).containsExactlyInAnyOrder("NEW_STORE", "MISSING_LEGAL");
        assertThat(texts(row.get("missingLegal"))).containsExactlyInAnyOrder("TERMS", "PRIVACY");

        // Legal pages published: that signal goes away
        publishLegalPages(owner, store);
        assertThat(texts(inQueue(admin, store).get("signals"))).containsExactly("NEW_STORE");

        // An internal note keeps the store in the queue and is never visible to the store
        var note = admin.post(base + "/notes", Map.of("body", "Sprawdzić zdjęcia produktów po weekendzie."));
        assertThat(note.status()).as(note.body()).isEqualTo(201);
        assertThat(note.json().get("kind").asString()).isEqualTo("NOTE");
        assertThat(inQueue(admin, store)).isNotNull();
        assertThat(admin.post(base + "/notes", Map.of("body", " ")).code()).isEqualTo("BODY_REQUIRED");
        Long visibleToStore = TenantContext.callInTenant(UUID.fromString(store),
                () -> jdbc.queryForObject("select count(*) from store_moderation_events", Long.class));
        assertThat(visibleToStore).isZero();

        // A warning: e-mailed to the owner, the store leaves the queue
        assertThat(admin.post(base + "/decisions", Map.of("kind", "WARNING", "body", "Za krótko")).code()).isEqualTo("BODY_TOO_SHORT");
        var warning = admin.post(base + "/decisions", Map.of("kind", "WARNING",
                "body", "Uzupełnij opisy produktów i dodaj zdjęcia.\nPodaj czas wysyłki przy każdym produkcie."));
        assertThat(warning.status()).as(warning.body()).isEqualTo(201);
        var mail = emails.awaitEmail(ownerEmail, "Prośba o poprawki w sklepie Moderacja A");
        assertThat(mail.textBody()).contains("Uzupełnij opisy produktów", "Podaj czas wysyłki");
        assertThat(inQueue(admin, store)).isNull();

        var view = admin.get(base).json();
        assertThat(view.get("events").size()).isEqualTo(2);
        assertThat(view.get("events").get(0).get("kind").asString()).isEqualTo("WARNING");
        assertThat(texts(view.get("events").get(0).get("signals"))).containsExactly("NEW_STORE");
        boolean inRecent = false;
        for (JsonNode d : admin.get("/api/v1/admin/moderation").json().get("recent")) {
            inRecent |= d.get("tenantId").asString().equals(store) && d.get("kind").asString().equals("WARNING");
        }
        assertThat(inRecent).isTrue();

        // Suspension goes through the usual suspension of the store
        assertThat(admin.post(base + "/decisions", Map.of("kind", "SUSPENDED", "body", " ")).code()).isEqualTo("BODY_REQUIRED");
        var suspended = admin.post(base + "/decisions", Map.of("kind", "SUSPENDED", "body", "Sprzedaż podróbek."));
        assertThat(suspended.status()).as(suspended.body()).isEqualTo(201);
        assertThat(admin.get("/api/v1/admin/tenants/" + store).json().get("tenant").get("status").asString()).isEqualTo("SUSPENDED");
        assertThat(admin.post(base + "/decisions", Map.of("kind", "OK")).code()).isEqualTo("INVALID_STATUS");
        assertThat(admin.post(base + "/decisions", Map.of("kind", "NOTE", "body", "x")).code()).isEqualTo("INVALID_DECISION");
        assertThat(admin.get("/api/v1/admin/tenants/" + UUID.randomUUID() + "/moderation").status()).isEqualTo(404);
    }

    @Test
    void okWithoutComment() {
        ApiClient admin = login("admin@shopivo.test", "Platforma!Testowa-2026");
        ApiClient owner = registeredUser(uniqueEmail("moderacja-b"));
        String store = createStore(owner, "Moderacja B", uniqueSlug("mod-b"));
        markPublished(store);
        assertThat(inQueue(admin, store)).isNotNull();
        var ok = admin.post("/api/v1/admin/tenants/" + store + "/moderation/decisions", Map.of("kind", "OK"));
        assertThat(ok.status()).as(ok.body()).isEqualTo(201);
        assertThat(ok.json().get("body").isNull()).isTrue();
        assertThat(inQueue(admin, store)).isNull();
    }

    private void markPublished(String tenant) {
        TenantContext.runAsSystem(() -> jdbc.update(
                "update stores set status = 'PUBLISHED', published_at = now() - interval '2 days' where tenant_id = ?",
                UUID.fromString(tenant)));
    }

    private static JsonNode inQueue(ApiClient admin, String tenant) {
        var res = admin.get("/api/v1/admin/moderation");
        assertThat(res.status()).as(res.body()).isEqualTo(200);
        for (JsonNode row : res.json().get("queue")) {
            if (row.get("tenantId").asString().equals(tenant)) return row;
        }
        return null;
    }

    private static List<String> texts(JsonNode array) {
        List<String> out = new ArrayList<>();
        array.forEach(n -> out.add(n.asString()));
        return out;
    }
}
