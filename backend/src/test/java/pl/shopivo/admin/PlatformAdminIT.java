package pl.shopivo.admin;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import pl.shopivo.support.ApiClient;
import pl.shopivo.support.IntegrationTest;

class PlatformAdminIT extends IntegrationTest {

    private ApiClient admin() {
        return login("admin@shopivo.test", "Platforma!Testowa-2026");
    }

    private static boolean merchantDenied(ApiClient merchant) {
        return merchant.get("/api/v1/admin/stats/growth").status() == 403;
    }

    @Test
    void merchantsCannotUseAdminApi() {
        ApiClient merchant = registeredUser(uniqueEmail("merchant"));
        assertThat(merchant.get("/api/v1/admin/overview").status()).isEqualTo(403);
        assertThat(merchant.get("/api/v1/admin/tenants").status()).isEqualTo(403);
        assertThat(client().get("/api/v1/admin/overview").status()).isEqualTo(401);
    }

    @Test
    void adminSeesPlatformAndCanSuspendStoresAndUsers() {
        String ownerEmail = uniqueEmail("susp");
        ApiClient owner = registeredUser(ownerEmail);
        String slug = uniqueSlug("zawieszony");
        String tenant = createStore(owner, "Do zawieszenia", slug);
        ApiClient admin = admin();

        var overview = admin.get("/api/v1/admin/overview");
        assertThat(overview.status()).isEqualTo(200);
        assertThat(overview.json().get("stores").asLong()).isPositive();
        assertThat(overview.json().get("users").asLong()).isPositive();

        // Listing without filters (regression: untyped NULL parameter) and with each filter
        assertThat(admin.get("/api/v1/admin/tenants").status()).isEqualTo(200);
        assertThat(admin.get("/api/v1/admin/tenants?status=ACTIVE").json().get("items").toString()).contains(slug);
        assertThat(admin.get("/api/v1/admin/tenants?status=SUSPENDED&q=zawieszenia").json().get("items").size()).isZero();
        assertThat(admin.get("/api/v1/admin/users").status()).isEqualTo(200);
        assertThat(admin.get("/api/v1/admin/users?q=" + ownerEmail.substring(0, 8)).json().get("items").toString()).contains(ownerEmail);
        // Growth statistics: zero-filled daily series that include today's registration and store
        var growth = admin.get("/api/v1/admin/stats/growth?days=7").json();
        assertThat(growth.get("days").size()).isEqualTo(7);
        assertThat(growth.get("users").size()).isEqualTo(7);
        assertThat(growth.get("stores").get(6).asLong()).isPositive();
        assertThat(growth.get("users").get(6).asLong()).isPositive();
        assertThat(admin.get("/api/v1/admin/overview?days=7").json().get("storesInPeriod").asLong()).isPositive();
        assertThat(merchantDenied(owner)).isTrue();
        var list = admin.get("/api/v1/admin/tenants?q=" + "zawieszenia");
        assertThat(list.json().get("items").toString()).contains(slug, ownerEmail);

        var suspended = admin.post("/api/v1/admin/tenants/" + tenant + "/suspend", Map.of("reason", "Naruszenie regulaminu"));
        assertThat(suspended.status()).as(suspended.body()).isEqualTo(200);
        assertThat(owner.get("/api/v1/tenants/" + tenant + "/store").status()).isEqualTo(404);
        assertThat(owner.get("/api/v1/stores").json().get(0).get("tenantStatus").asString()).isEqualTo("SUSPENDED");
        assertThat(admin.post("/api/v1/admin/tenants/" + tenant + "/reactivate", null).status()).isEqualTo(200);
        assertThat(owner.get("/api/v1/tenants/" + tenant + "/store").status()).isEqualTo(200);

        String userId = owner.get("/api/v1/auth/me").json().get("id").asString();
        assertThat(admin.post("/api/v1/admin/users/" + userId + "/suspend", null).status()).isEqualTo(200);
        assertThat(owner.get("/api/v1/auth/me").status()).isEqualTo(401);
        var blockedLogin = client().post("/api/v1/auth/login", Map.of("email", ownerEmail, "password", PASSWORD, "rememberMe", false));
        assertThat(blockedLogin.code()).isEqualTo("ACCOUNT_SUSPENDED");
        assertThat(admin.post("/api/v1/admin/users/" + userId + "/reactivate", null).status()).isEqualTo(200);
        login(ownerEmail, PASSWORD);

        var audit = admin.get("/api/v1/admin/audit-logs?tenantId=" + tenant);
        assertThat(audit.json().get("items").toString()).contains("admin.tenant.suspended", "admin.tenant.reactivated");
    }

    @Test
    void storeCardShowsCountsTeamAndDomains() {
        String ownerEmail = uniqueEmail("karta");
        ApiClient owner = registeredUser(ownerEmail);
        String slug = uniqueSlug("karta");
        String tenant = createStore(owner, "Karta sklepu", slug);
        var v = Map.of("optionValues", Map.of(), "priceMinor", 4900, "trackInventory", false, "allowBackorder", false, "initialStock", 0);
        assertThat(owner.post("/api/v1/tenants/" + tenant + "/products", Map.of("name", "Kubek", "status", "ACTIVE", "variants", List.of(v), "version", 0)).status()).isEqualTo(201);
        assertThat(owner.post("/api/v1/tenants/" + tenant + "/products", Map.of("name", "Szkic", "status", "DRAFT", "variants", List.of(v), "version", 0)).status()).isEqualTo(201);

        var card = admin().get("/api/v1/admin/tenants/" + tenant + "/details");
        assertThat(card.status()).as(card.body()).isEqualTo(200);
        var json = card.json();
        assertThat(json.get("row").get("tenant").get("name").asString()).isEqualTo("Karta sklepu");
        assertThat(json.get("storeUrl").asString()).contains(slug);
        var counts = json.get("facts").get("counts");
        assertThat(counts.get("products").asLong()).isEqualTo(2);
        assertThat(counts.get("activeProducts").asLong()).isEqualTo(1);
        assertThat(counts.get("orders").asLong()).isZero();
        assertThat(counts.get("currency").asString()).isEqualTo("PLN");
        var team = json.get("facts").get("team");
        assertThat(team.size()).isEqualTo(1);
        assertThat(team.get(0).get("email").asString()).isEqualTo(ownerEmail);
        assertThat(team.get(0).get("role").asString()).isEqualTo("OWNER");
        assertThat(json.get("facts").get("domains").toString()).contains(slug, "PLATFORM_SUBDOMAIN");

        assertThat(owner.get("/api/v1/admin/tenants/" + tenant + "/details").status()).isEqualTo(403);
    }

    @Test
    void adminManagesPlatformStaff() {
        ApiClient admin = admin();
        String supportEmail = uniqueEmail("wsparcie");
        ApiClient support = registeredUser(supportEmail);
        assertThat(support.get("/api/v1/admin/overview").status()).isEqualTo(403);

        assertThat(admin.post("/api/v1/admin/staff", Map.of("email", "nikt-" + supportEmail, "role", "PLATFORM_SUPPORT")).code())
                .isEqualTo("STAFF_ACCOUNT_NOT_FOUND");
        var added = admin.post("/api/v1/admin/staff", Map.of("email", supportEmail.toUpperCase(), "role", "PLATFORM_SUPPORT"));
        assertThat(added.status()).as(added.body()).isEqualTo(200);
        String id = added.json().get("id").asString();
        assertThat(admin.post("/api/v1/admin/staff", Map.of("email", supportEmail, "role", "PLATFORM_SUPPORT")).code()).isEqualTo("ALREADY_STAFF");
        assertThat(admin.get("/api/v1/admin/staff").json().toString()).contains(supportEmail, "PLATFORM_SUPPORT");

        // Support reads the platform at once (same session) but cannot change it
        assertThat(support.get("/api/v1/admin/overview").status()).isEqualTo(200);
        assertThat(support.post("/api/v1/admin/staff", Map.of("email", supportEmail, "role", "PLATFORM_ADMIN")).status()).isEqualTo(403);
        String adminId = admin.get("/api/v1/auth/me").json().get("id").asString();
        assertThat(admin.put("/api/v1/admin/staff/" + adminId, Map.of("role", "PLATFORM_SUPPORT")).code()).isEqualTo("CANNOT_CHANGE_OWN_ROLE");

        assertThat(admin.put("/api/v1/admin/staff/" + id, Map.of("role", "PLATFORM_ADMIN")).json().get("platformRole").asString()).isEqualTo("PLATFORM_ADMIN");
        assertThat(admin.delete("/api/v1/admin/staff/" + id).status()).isEqualTo(200);
        assertThat(support.get("/api/v1/admin/overview").status()).isEqualTo(403);
        assertThat(admin.delete("/api/v1/admin/staff/" + id).code()).isEqualTo("NOT_STAFF");

        var audit = admin.get("/api/v1/admin/audit-logs?size=100").json().get("items").toString();
        assertThat(audit).contains("admin.staff.added", "admin.staff.role_changed", "admin.staff.removed");
    }

    @Test
    void staffHelpsWithAccounts() throws Exception {
        String email = uniqueEmail("pomoc");
        ApiClient owner = registeredUser(email);
        String tenant = createStore(owner, "Sklep z pomocą", uniqueSlug("pomoc"));
        String userId = owner.get("/api/v1/auth/me").json().get("id").asString();
        ApiClient admin = admin();

        var details = admin.get("/api/v1/admin/users/" + userId).json();
        assertThat(details.get("user").get("email").asString()).isEqualTo(email);
        assertThat(details.get("stores").get(0).get("tenantId").asString()).isEqualTo(tenant);
        assertThat(details.get("stores").get(0).get("role").asString()).isEqualTo("OWNER");

        // Reset link goes to the account's own mailbox; the staff member never gets it
        emails.clear(email);
        assertThat(admin.post("/api/v1/admin/users/" + userId + "/password-reset", null).status()).isEqualTo(204);
        assertThat(emails.awaitToken(email, "Ustaw nowe hasło")).isNotBlank();

        // Two-step verification off for a lost phone: all sessions end, the password still signs in
        String secret = owner.post("/api/v1/account/mfa/totp/setup", null).json().get("secret").asString();
        assertThat(owner.post("/api/v1/account/mfa/totp/confirm", Map.of("code", totp(secret, 0))).status()).isEqualTo(200);
        assertThat(admin.post("/api/v1/admin/users/" + userId + "/mfa-reset", null).status()).isEqualTo(204);
        assertThat(owner.get("/api/v1/auth/me").status()).isEqualTo(401);
        assertThat(admin.get("/api/v1/admin/users/" + userId).json().get("user").get("mfaEnabled").asBoolean()).isFalse();
        var relogin = client().post("/api/v1/auth/login", Map.of("email", email, "password", PASSWORD, "rememberMe", false));
        assertThat(relogin.json().get("mfaRequired").asBoolean()).isFalse();
        assertThat(admin.post("/api/v1/admin/users/" + userId + "/mfa-reset", null).code()).isEqualTo("MFA_NOT_ENABLED");

        // Support may send the reset link but not turn verification off
        String supportEmail = uniqueEmail("wsp2");
        registeredUser(supportEmail);
        admin.post("/api/v1/admin/staff", Map.of("email", supportEmail, "role", "PLATFORM_SUPPORT"));
        ApiClient support = login(supportEmail, PASSWORD);
        assertThat(support.get("/api/v1/admin/users/" + userId).status()).isEqualTo(200);
        assertThat(support.post("/api/v1/admin/users/" + userId + "/mfa-reset", null).status()).isEqualTo(403);
        assertThat(login(email, PASSWORD).get("/api/v1/admin/users/" + userId).status()).isEqualTo(403);
    }

    /** RFC 6238 TOTP, independent re-implementation for the test. */
    private static String totp(String base32, long offset) throws Exception {
        byte[] key = new org.apache.commons.codec.binary.Base32().decode(base32);
        long step = java.time.Instant.now().getEpochSecond() / 30 + offset;
        javax.crypto.Mac mac = javax.crypto.Mac.getInstance("HmacSHA1");
        mac.init(new javax.crypto.spec.SecretKeySpec(key, "HmacSHA1"));
        byte[] h = mac.doFinal(java.nio.ByteBuffer.allocate(8).putLong(step).array());
        int o = h[h.length - 1] & 0xF;
        int bin = ((h[o] & 0x7F) << 24) | ((h[o + 1] & 0xFF) << 16) | ((h[o + 2] & 0xFF) << 8) | (h[o + 3] & 0xFF);
        return String.format("%06d", bin % 1_000_000);
    }

    @Test
    void staffSeesSystemStatus() {
        ApiClient owner = registeredUser(uniqueEmail("status"));
        assertThat(owner.get("/api/v1/admin/system-status").status()).isEqualTo(403);

        var status = admin().get("/api/v1/admin/system-status");
        assertThat(status.status()).as(status.body()).isEqualTo(200);
        var json = status.json();
        assertThat(json.get("services").toString()).contains("\"database\"", "\"redis\"");
        for (var s : json.get("services")) assertThat(s.get("level").asString()).isEqualTo("OK");
        assertThat(json.get("queues").size()).isEqualTo(6);
        assertThat(json.get("uptimeSeconds").asLong()).isPositive();
    }
}
