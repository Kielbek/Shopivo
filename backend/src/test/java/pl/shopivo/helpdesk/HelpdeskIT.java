package pl.shopivo.helpdesk;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.Map;
import org.junit.jupiter.api.Test;
import pl.shopivo.email.EmailMessage;
import pl.shopivo.support.ApiClient;
import pl.shopivo.support.IntegrationTest;

/** A store's team opens a support ticket, staff answer in the admin panel, the store replies and closes it. */
class HelpdeskIT extends IntegrationTest {

    private ApiClient admin() {
        return login("admin@shopivo.test", "Platforma!Testowa-2026");
    }

    @Test
    void storeAndStaffTalkInATicket() {
        String ownerEmail = uniqueEmail("pomoc");
        ApiClient owner = registeredUser(ownerEmail);
        String t = createStore(owner, "Sklep Pomoc", uniqueSlug("pomoc"));
        String base = "/api/v1/tenants/" + t + "/support-tickets";

        assertThat(owner.post(base, Map.of("subject", "Hi", "category", "BILLING", "body", "Za krótko")).code()).isEqualTo("INVALID_SUBJECT");
        assertThat(owner.post(base, Map.of("subject", "Faktura", "body", "Nie widzę faktury za grudzień.")).code()).isEqualTo("INVALID_CATEGORY");
        var created = owner.post(base, Map.of("subject", "Brak faktury\r\nBcc: x@example.com", "category", "BILLING",
                "body", "Dzień dobry,\nnie widzę faktury za grudzień."));
        assertThat(created.status()).as(created.body()).isEqualTo(200);
        String id = created.json().get("id").asString();
        long number = created.json().get("number").asLong();
        assertThat(created.json().get("status").asString()).isEqualTo("OPEN");
        assertThat(created.json().get("subject").asString()).doesNotContain("\n");

        EmailMessage notice = emails.awaitEmail("kontakt@shopivo.test", "Nowe zgłoszenie #" + number);
        assertThat(notice.htmlBody()).contains("https://admin.shopivo.test/zgloszenia/" + id, "Sklep Pomoc");

        // Another store cannot see it
        ApiClient stranger = registeredUser(uniqueEmail("obcy"));
        String other = createStore(stranger, "Sklep Obcy", uniqueSlug("obcy"));
        assertThat(stranger.get("/api/v1/tenants/" + other + "/support-tickets/" + id).status()).isEqualTo(404);
        assertThat(stranger.get(base + "/" + id).status()).isIn(403, 404);
        assertThat(owner.get("/api/v1/admin/support-tickets").status()).isEqualTo(403);

        // Staff see it, waiting for them, and answer
        ApiClient admin = admin();
        var list = admin.get("/api/v1/admin/support-tickets?status=OPEN&q=" + number);
        assertThat(list.status()).as(list.body()).isEqualTo(200);
        assertThat(list.json().get("page").get("items").toString()).contains(id, "Sklep Pomoc");
        assertThat(list.json().get("counts").get("OPEN").asLong()).isPositive();
        assertThat(admin.get("/api/v1/admin/support-tickets/summary").json().get("open").asLong()).isPositive();
        assertThat(owner.get("/api/v1/admin/support-tickets/summary").status()).isEqualTo(403);
        var answered = admin.post("/api/v1/admin/support-tickets/" + id + "/messages", Map.of("body", "Faktura jest już w zakładce Subskrypcja."));
        assertThat(answered.status()).as(answered.body()).isEqualTo(200);
        assertThat(answered.json().get("status").asString()).isEqualTo("ANSWERED");

        EmailMessage answer = emails.awaitEmail(ownerEmail, "Odpowiedź na zgłoszenie #" + number);
        assertThat(answer.htmlBody()).contains("https://app.shopivo.test/sklep/" + t + "/pomoc/" + id, "Faktura jest już");

        // The store sees the answer (staff by first name) and replies: waiting for staff again
        var seen = owner.get(base + "/" + id).json();
        assertThat(seen.get("status").asString()).isEqualTo("ANSWERED");
        assertThat(seen.get("messages").size()).isEqualTo(2);
        assertThat(seen.get("messages").get(1).get("fromStaff").asBoolean()).isTrue();
        assertThat(owner.post(base + "/" + id + "/messages", Map.of("body", "Dziękuję, jest.")).json().get("status").asString()).isEqualTo("OPEN");
        emails.awaitEmail("kontakt@shopivo.test", "Odpowiedź w zgłoszeniu #" + number);

        // Closing and reopening
        assertThat(owner.post(base + "/" + id + "/close", Map.of()).json().get("status").asString()).isEqualTo("CLOSED");
        assertThat(owner.get(base + "?status=CLOSED").json().get("items").toString()).contains(id);
        assertThat(admin.put("/api/v1/admin/support-tickets/" + id + "/closed", Map.of("closed", false)).json().get("status").asString()).isEqualTo("OPEN");
        assertThat(admin.put("/api/v1/admin/support-tickets/" + id + "/closed", Map.of("closed", true)).json().get("status").asString()).isEqualTo("CLOSED");

        var audit = admin.get("/api/v1/admin/audit-logs?size=100").json().get("items").toString();
        assertThat(audit).contains("admin.support.replied", "admin.support.closed", "admin.support.reopened");
    }
}
