package pl.shopivo.privacy;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import pl.shopivo.shared.tenancy.TenantContext;
import pl.shopivo.support.ApiClient;
import pl.shopivo.support.IntegrationTest;

class AccountPrivacyIT extends IntegrationTest {

    @Autowired
    JdbcTemplate jdbc;

    @Test
    void exportContainsOnlyTheCallersPersonalData() {
        String email = uniqueEmail("rodo-export");
        ApiClient user = registeredUser(email);
        createStore(user, "Sklep Eksport", uniqueSlug("rodo-export"));

        var res = user.get("/api/v1/account/privacy/export");
        assertThat(res.status()).as(res.body()).isEqualTo(200);
        assertThat(res.json().get("account").get("email").asString()).isEqualTo(email);
        assertThat(res.json().get("account").get("createdAt").asString()).matches("\\d{4}-\\d{2}-\\d{2}T.*Z");
        assertThat(res.json().get("account").has("passwordHash")).isFalse();
        assertThat(res.body()).doesNotContain("$2").doesNotContain("token_hash");
        assertThat(res.json().get("stores").get(0).get("store").asString()).isEqualTo("Sklep Eksport");
        assertThat(res.json().get("stores").get(0).get("role").asString()).isEqualTo("OWNER");
        assertThat(res.json().get("sessions").size()).isGreaterThanOrEqualTo(1);

        // Not signed in → no data
        assertThat(client().get("/api/v1/account/privacy/export").status()).isEqualTo(401);
    }

    @Test
    void teamMemberDeletesAccountImmediately() {
        ApiClient owner = registeredUser(uniqueEmail("rodo-owner"));
        String tenant = createStore(owner, "Sklep Zespół", uniqueSlug("rodo-team"));
        String memberEmail = uniqueEmail("rodo-member");
        ApiClient member = registeredUser(memberEmail);
        owner.post("/api/v1/tenants/" + tenant + "/invitations", Map.of("email", memberEmail, "role", "ORDER_MANAGER"));
        member.post("/api/v1/invitations/accept", Map.of("token", emails.awaitToken(memberEmail, "Zaproszenie")));
        assertThat(member.get("/api/v1/account/privacy/deletion").json().get("soleOwnerOf")).isEmpty();

        // Wrong password → refused, nothing changes
        assertThat(member.post("/api/v1/account/privacy/delete", Map.of("password", "zle-haslo")).json().get("code").asString())
                .isEqualTo("CONFIRMATION_FAILED");
        assertThat(member.get("/api/v1/auth/me").status()).isNotEqualTo(401);

        var deleted = member.post("/api/v1/account/privacy/delete", Map.of("password", PASSWORD));
        assertThat(deleted.status()).as(deleted.body()).isEqualTo(204);

        // Signed out everywhere, cannot sign in again, gone from the team, personal data erased
        assertThat(member.get("/api/v1/account/privacy/export").status()).isEqualTo(401);
        assertThat(client().post("/api/v1/auth/login", Map.of("email", memberEmail, "password", PASSWORD, "rememberMe", false)).status())
                .isIn(401, 403);
        assertThat(owner.get("/api/v1/tenants/" + tenant + "/members").body()).doesNotContain(memberEmail);
        assertThat(TenantContext.callAsSystem(() -> jdbc.queryForList("select id from users where email = ?", memberEmail.toLowerCase()))).isEmpty();
        var erased = TenantContext.callAsSystem(() -> jdbc.queryForMap(
                "select first_name, password_hash, status from users where email like 'usuniety-%' order by updated_at desc limit 1"));
        assertThat(erased.get("first_name")).isEqualTo("Usunięte");
        assertThat(erased.get("password_hash")).isNull();
        assertThat(erased.get("status")).isEqualTo("DELETED");
    }

    @Test
    void soleOwnerSendsADeletionRequestInstead() {
        String email = uniqueEmail("rodo-sole");
        ApiClient owner = registeredUser(email);
        createStore(owner, "Sklep Jedyny", uniqueSlug("rodo-sole"));

        var status = owner.get("/api/v1/account/privacy/deletion");
        assertThat(status.json().get("hasPassword").asBoolean()).isTrue();
        assertThat(status.json().get("soleOwnerOf").get(0).get("name").asString()).isEqualTo("Sklep Jedyny");
        assertThat(owner.post("/api/v1/account/privacy/delete", Map.of("password", PASSWORD)).json().get("code").asString())
                .isEqualTo("SOLE_STORE_OWNER");

        assertThat(owner.post("/api/v1/account/privacy/deletion-request", Map.of("password", "zle")).status()).isEqualTo(422);
        var req = owner.post("/api/v1/account/privacy/deletion-request", Map.of("password", PASSWORD, "note", "Proszę o usunięcie"));
        assertThat(req.status()).as(req.body()).isEqualTo(202);
        String message = TenantContext.callAsSystem(() -> jdbc.queryForObject(
                "select message from contact_messages where email = ? and topic = 'PRIVACY'", String.class, email.toLowerCase()));
        assertThat(message).contains("art. 17 RODO").contains("Sklep Jedyny").contains("Proszę o usunięcie");
        // The account still works until staff close the store
        assertThat(owner.get("/api/v1/account/privacy/deletion").status()).isEqualTo(200);
    }
}
