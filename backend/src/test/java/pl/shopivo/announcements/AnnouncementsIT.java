package pl.shopivo.announcements;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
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

/** Staff write announcements; each store sees only the ones meant for it, and each person can close a closable one. */
class AnnouncementsIT extends IntegrationTest {

    @Autowired
    JdbcTemplate jdbc;

    @Test
    void audienceDismissalAndEnd() {
        ApiClient admin = login("admin@shopivo.test", "Platforma!Testowa-2026");
        ApiClient owner = registeredUser(uniqueEmail("komunikat"));
        String store = createStore(owner, "Komunikaty A", uniqueSlug("kom-a"));
        ApiClient other = registeredUser(uniqueEmail("komunikat-b"));
        String otherStore = createStore(other, "Komunikaty B", uniqueSlug("kom-b"));
        String path = "/api/v1/tenants/" + store + "/announcements";
        String otherPath = "/api/v1/tenants/" + otherStore + "/announcements";

        assertThat(owner.get("/api/v1/admin/announcements").status()).isEqualTo(403);
        assertThat(owner.post("/api/v1/admin/announcements", Map.of("title", "x", "body", "y")).status()).isEqualTo(403);

        // To all stores, with a link inside the merchant panel
        var all = admin.post("/api/v1/admin/announcements", Map.of("title", "Przerwa techniczna w nocy", "body",
                "W nocy z soboty na niedzielę panel może działać wolniej.", "tone", "WARNING", "linkUrl", "/subskrypcja",
                "linkLabel", "Szczegóły"));
        assertThat(all.status()).as(all.body()).isEqualTo(201);
        String allId = all.json().get("id").asString();
        assertThat(all.json().get("status").asString()).isEqualTo("ACTIVE");
        assertThat(all.json().get("reach").asLong()).isPositive();

        // Only the first store
        var chosen = admin.post("/api/v1/admin/announcements", Map.of("title", "Wiadomość dla wybranego sklepu", "body",
                "Treść dla jednego sklepu.", "audience", "STORES", "tenantIds", List.of(store), "dismissible", false));
        assertThat(chosen.status()).as(chosen.body()).isEqualTo(201);
        String chosenId = chosen.json().get("id").asString();
        assertThat(chosen.json().get("stores").get(0).get("name").asString()).isEqualTo("Komunikaty A");

        // A plan neither store is on
        String plan = TenantContext.callAsSystem(() -> jdbc.queryForObject(
                "select p.code from subscriptions s join subscription_plans p on p.id = s.plan_id where s.tenant_id = ?", String.class,
                UUID.fromString(store)));
        String otherPlan = TenantContext.callAsSystem(() -> jdbc.queryForList(
                "select code from subscription_plans where code <> ? order by code", String.class, plan)).getFirst();
        var onOtherPlan = admin.post("/api/v1/admin/announcements", Map.of("title", "Dla innego planu", "body", "Nie dla tego sklepu.",
                "audience", "PLANS", "planCodes", List.of(otherPlan)));
        assertThat(onOtherPlan.status()).as(onOtherPlan.body()).isEqualTo(201);
        var onPlan = admin.post("/api/v1/admin/announcements", Map.of("title", "Dla planu sklepu", "body", "Dla planu tego sklepu.",
                "audience", "PLANS", "planCodes", List.of(plan)));
        assertThat(onPlan.status()).as(onPlan.body()).isEqualTo(201);

        // Scheduled for later: not shown yet
        var later = admin.post("/api/v1/admin/announcements", Map.of("title", "Zaplanowany", "body", "Pojawi się jutro.",
                "startsAt", Instant.now().plus(1, ChronoUnit.DAYS).toString()));
        assertThat(later.json().get("status").asString()).isEqualTo("SCHEDULED");

        List<String> seen = titles(owner.get(path).json());
        assertThat(seen).contains("Przerwa techniczna w nocy", "Wiadomość dla wybranego sklepu")
                .doesNotContain("Dla innego planu", "Zaplanowany");
        assertThat(seen.getFirst()).isEqualTo("Przerwa techniczna w nocy"); // warnings first
        List<String> seenByOther = titles(other.get(otherPath).json());
        assertThat(seenByOther).contains("Przerwa techniczna w nocy").doesNotContain("Wiadomość dla wybranego sklepu", "Dla innego planu");

        // Closing is per person; a bar that cannot be closed stays
        assertThat(owner.post(path + "/" + allId + "/dismiss", Map.of()).status()).isEqualTo(204);
        assertThat(titles(owner.get(path).json())).doesNotContain("Przerwa techniczna w nocy");
        assertThat(titles(other.get(otherPath).json())).contains("Przerwa techniczna w nocy");
        assertThat(owner.post(path + "/" + chosenId + "/dismiss", Map.of()).code()).isEqualTo("NOT_DISMISSIBLE");
        assertThat(other.post(otherPath + "/" + chosenId + "/dismiss", Map.of()).status()).isEqualTo(404);
        assertThat(admin.get("/api/v1/admin/announcements/" + allId).json().get("dismissals").asLong()).isEqualTo(1);

        // Ending takes it down at once
        var ended = admin.post("/api/v1/admin/announcements/" + chosenId + "/end", Map.of());
        assertThat(ended.json().get("status").asString()).isEqualTo("ENDED");
        assertThat(titles(owner.get(path).json())).doesNotContain("Wiadomość dla wybranego sklepu");

        // Validation
        assertThat(admin.post("/api/v1/admin/announcements", Map.of("title", "Link", "body", "Zły link.", "linkUrl", "javascript:alert(1)",
                "linkLabel", "Kliknij")).code()).isEqualTo("INVALID_LINK");
        assertThat(admin.post("/api/v1/admin/announcements", Map.of("title", "Bez sklepów", "body", "Treść.", "audience", "STORES"))
                .code()).isEqualTo("NO_STORES");
        assertThat(admin.post("/api/v1/admin/announcements", Map.of("title", "Zły plan", "body", "Treść.", "audience", "PLANS",
                "planCodes", List.of("nie-ma-takiego"))).code()).isEqualTo("UNKNOWN_PLAN");

        // Edit and delete
        var edited = admin.put("/api/v1/admin/announcements/" + allId, Map.of("title", "Przerwa techniczna — zmiana godziny", "body",
                "Przerwa przesunięta na niedzielę.", "tone", "INFO"));
        assertThat(edited.status()).as(edited.body()).isEqualTo(200);
        assertThat(edited.json().get("linkUrl").isNull()).isTrue();
        assertThat(admin.delete("/api/v1/admin/announcements/" + allId).status()).isEqualTo(204);
        assertThat(admin.get("/api/v1/admin/announcements/" + allId).status()).isEqualTo(404);
        for (var r : List.of(onOtherPlan, onPlan, later, ended)) admin.delete("/api/v1/admin/announcements/" + r.json().get("id").asString());
    }

    @Test
    void links() {
        assertThat(Announcements.validLink("/subskrypcja")).isTrue();
        assertThat(Announcements.validLink("https://sklepoo.pl/blog/nowosci")).isTrue();
        assertThat(Announcements.validLink("//evil.example")).isFalse();
        assertThat(Announcements.validLink("http://sklepoo.pl")).isFalse();
        assertThat(Announcements.validLink("https://user@evil.example")).isFalse();
        assertThat(Announcements.validLink("javascript:alert(1)")).isFalse();
    }

    private static List<String> titles(JsonNode list) {
        List<String> out = new ArrayList<>();
        for (JsonNode n : list) out.add(n.get("title").asString());
        return out;
    }
}
