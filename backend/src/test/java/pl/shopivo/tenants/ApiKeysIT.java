package pl.shopivo.tenants;

import static org.assertj.core.api.Assertions.assertThat;

import jakarta.servlet.http.Cookie;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;
import pl.shopivo.shared.tenancy.TenantContext;
import pl.shopivo.support.ApiClient;
import pl.shopivo.support.IntegrationTest;
import tools.jackson.databind.JsonNode;

/**
 * API keys: a key works only on its own store's addresses with the chosen permissions (no CSRF, no cookie), never on
 * the team, keys or billing; it shrinks with its creator's role, dies when the creator leaves or the key is revoked,
 * and changes made with it are recorded as the creator with the key's id.
 */
class ApiKeysIT extends IntegrationTest {

    @Autowired
    private JdbcTemplate jdbc;

    private record Res(int status, JsonNode json) {
        String code() {
            return json == null || json.get("code") == null ? null : json.get("code").asString();
        }
    }

    private Res call(String method, String path, String key, Object body, Cookie cookie) throws Exception {
        MockHttpServletRequestBuilder b = MockMvcRequestBuilders.request(org.springframework.http.HttpMethod.valueOf(method), path);
        if (key != null) b.header("Authorization", "Bearer " + key);
        if (cookie != null) b.cookie(cookie);
        if (body != null) b.contentType(MediaType.APPLICATION_JSON).content(jsonMapper.writeValueAsString(body));
        MockHttpServletResponse r = mvc.perform(b).andReturn().getResponse();
        String c = r.getContentAsString(java.nio.charset.StandardCharsets.UTF_8);
        return new Res(r.getStatus(), c.isBlank() ? null : jsonMapper.readTree(c));
    }

    private static String base(String t) {
        return "/api/v1/tenants/" + t;
    }

    private static Map<String, Object> product(String name) {
        return Map.of("name", name, "status", "DRAFT", "version", 0, "variants", List.of(Map.of("optionValues", Map.of(), "priceMinor", 1000,
                "trackInventory", false, "allowBackorder", false, "initialStock", 0)));
    }

    @Test
    void keysActWithTheirPermissionsOnTheirStoreOnly() throws Exception {
        ApiClient owner = registeredUser(uniqueEmail("klucze"));
        String t = createStore(owner, "Sklep z API", uniqueSlug("api"));
        String other = createStore(registeredUser(uniqueEmail("klucze-inny")), "Inny sklep", uniqueSlug("api-inny"));
        assertThat(owner.post(base(t) + "/products", product("Kubek")).status()).isEqualTo(201);

        // Creating: a name, known and grantable permissions
        assertThat(owner.get(base(t) + "/api-keys").json().size()).isZero();
        assertThat(owner.post(base(t) + "/api-keys", Map.of("name", " ", "scopes", List.of("PRODUCTS_READ"))).code()).isEqualTo("API_KEY_NAME");
        assertThat(owner.post(base(t) + "/api-keys", Map.of("name", "ERP", "scopes", List.of("TEAM_MANAGE"))).code()).isEqualTo("API_KEY_SCOPE");
        assertThat(owner.post(base(t) + "/api-keys", Map.of("name", "ERP", "scopes", List.of())).code()).isEqualTo("API_KEY_SCOPE");
        var created = owner.post(base(t) + "/api-keys", Map.of("name", "ERP", "scopes", List.of("PRODUCTS_READ", "ORDERS_READ")));
        assertThat(created.status()).as(created.body()).isEqualTo(201);
        String key = created.json().get("token").asString();
        assertThat(key).startsWith("shpk_").hasSizeGreaterThan(40);
        JsonNode view = created.json().get("key");
        assertThat(key).startsWith(view.get("prefix").asString());
        assertThat(owner.get(base(t) + "/api-keys").body()).doesNotContain(key);

        // Reading what it may; no cookie and no CSRF token needed
        Res first = call("GET", base(t) + "/products", key, null, null);
        assertThat(first.status()).as(String.valueOf(first.json())).isEqualTo(200);
        assertThat(call("GET", base(t) + "/orders", key, null, null).status()).isEqualTo(200);
        assertThat(call("GET", base(t) + "/customers", key, null, null).status()).isEqualTo(403);
        assertThat(call("POST", base(t) + "/products", key, product("Talerz"), null).status()).isEqualTo(403);
        // Not the panel-only settings, not another store, not addresses outside a store
        assertThat(call("GET", base(t) + "/api-keys", key, null, null).code()).isEqualTo("API_KEY_PANEL_ONLY");
        assertThat(call("GET", base(t) + "/members", key, null, null).code()).isEqualTo("API_KEY_PANEL_ONLY");
        assertThat(call("GET", base(other) + "/products", key, null, null).status()).isEqualTo(401);
        assertThat(call("GET", "/api/v1/stores", key, null, null).code()).isEqualTo("API_KEY_PATH");
        assertThat(call("GET", base(t) + "/products", "shpk_zly", null, null).code()).isEqualTo("INVALID_API_KEY");
        // A wrong key does not fall back to the panel session sent alongside it
        Cookie session = new Cookie("shopivo_session", owner.cookie("shopivo_session"));
        assertThat(call("GET", base(t) + "/products", "shpk_zly", null, session).status()).isEqualTo(401);
        assertThat(TenantContext.callInTenant(UUID.fromString(t), () -> jdbc.queryForObject(
                "select last_used_at is not null from tenant_api_keys where id = ?::uuid", Boolean.class, view.get("id").asString()))).isTrue();

        // A writing key: the change is recorded as the owner, with the key's id
        String writer = owner.post(base(t) + "/api-keys", Map.of("name", "Hurtownia", "scopes", List.of("PRODUCTS_READ", "PRODUCTS_WRITE")))
                .json().get("token").asString();
        Res made = call("POST", base(t) + "/products", writer, product("Talerz"), null);
        assertThat(made.status()).isEqualTo(201);
        String writerId = owner.get(base(t) + "/api-keys").json().get(0).get("id").asString();
        assertThat(TenantContext.callInTenant(UUID.fromString(t), () -> jdbc.queryForObject(
                "select count(*) from audit_logs where tenant_id = ?::uuid and metadata ->> 'apiKeyId' = ?", Integer.class, t, writerId))).isPositive();

        // Revoked: dead at once, listed as revoked
        assertThat(owner.delete(base(t) + "/api-keys/" + writerId).json().get("revokedAt").isNull()).isFalse();
        assertThat(call("GET", base(t) + "/products", writer, null, null).status()).isEqualTo(401);

        // A key follows its creator: a narrower role narrows it, leaving the store ends it
        String adminEmail = uniqueEmail("klucze-admin");
        ApiClient admin = registeredUser(adminEmail);
        owner.post(base(t) + "/invitations", Map.of("email", adminEmail, "role", "ADMIN"));
        admin.post("/api/v1/invitations/accept", Map.of("token", emails.awaitToken(adminEmail, "Zaproszenie")));
        String adminKey = admin.post(base(t) + "/api-keys", Map.of("name", "Raporty", "scopes", List.of("CUSTOMERS_READ", "PRODUCTS_READ")))
                .json().get("token").asString();
        assertThat(call("GET", base(t) + "/customers", adminKey, null, null).status()).isEqualTo(200);
        String membership = null;
        for (JsonNode m : owner.get(base(t) + "/members").json()) {
            if (m.get("email").asString().equals(adminEmail)) membership = m.get("membershipId").asString();
        }
        assertThat(owner.patch(base(t) + "/members/" + membership, Map.of("role", "PRODUCT_MANAGER")).status()).isEqualTo(200);
        assertThat(call("GET", base(t) + "/customers", adminKey, null, null).status()).isEqualTo(403);
        assertThat(call("GET", base(t) + "/products", adminKey, null, null).status()).isEqualTo(200);
        assertThat(owner.delete(base(t) + "/members/" + membership).status()).isIn(200, 204);
        assertThat(call("GET", base(t) + "/products", adminKey, null, null).status()).isEqualTo(401);
    }
}
