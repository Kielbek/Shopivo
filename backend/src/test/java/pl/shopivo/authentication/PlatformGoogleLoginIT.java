package pl.shopivo.authentication;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;

import jakarta.servlet.http.Cookie;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.HashMap;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.web.util.UriComponentsBuilder;
import pl.shopivo.support.ApiClient;
import pl.shopivo.support.IntegrationTest;

/** "Zaloguj się przez Google" in the merchant panel: the platform admin sets the client, merchants sign in with it. */
class PlatformGoogleLoginIT extends IntegrationTest {

    private static final String ENDPOINT = "/api/v1/admin/login-providers/google";

    private static String claims(String clientId, String email, String sub, String nonce, boolean verified) {
        long now = Instant.now().getEpochSecond();
        return "{\"iss\":\"https://accounts.google.com\",\"aud\":\"" + clientId + "\",\"sub\":\"" + sub + "\",\"email\":\"" + email
                + "\",\"email_verified\":" + verified + ",\"given_name\":\"Ewa\",\"family_name\":\"Kowal\",\"nonce\":\"" + nonce
                + "\",\"iat\":" + now + ",\"exp\":" + (now + 600) + "}";
    }

    private static Map<String, Object> config(boolean enabled, String clientId, String secret) {
        Map<String, Object> body = new HashMap<>();
        body.put("enabled", enabled);
        body.put("clientId", clientId);
        body.put("clientSecret", secret);
        return body;
    }

    /** Starts the flow and returns the query of the redirect to Google. */
    private Map<String, String> authorize(MockHttpSession session) throws Exception {
        MockHttpServletResponse res = mvc.perform(get("/api/v1/auth/oauth2/authorization/google").session(session)).andReturn().getResponse();
        assertThat(res.getStatus()).isEqualTo(302);
        String location = res.getRedirectedUrl();
        assertThat(location).startsWith("https://accounts.google.com/o/oauth2/v2/auth?");
        Map<String, String> q = new HashMap<>();
        UriComponentsBuilder.fromUriString(location).build().getQueryParams()
                .forEach((k, v) -> q.put(k, URLDecoder.decode(v.getFirst(), StandardCharsets.UTF_8)));
        return q;
    }

    private MockHttpServletResponse callback(MockHttpSession session, String state) throws Exception {
        return mvc.perform(get("/api/v1/auth/oauth2/callback/google").param("code", "kod-z-google").param("state", state).session(session))
                .andReturn().getResponse();
    }

    @Test
    void adminConfiguresGoogleAndMerchantsSignInWithIt() throws Exception {
        ApiClient admin = login("admin@shopivo.test", "Platforma!Testowa-2026");
        String clientId = "it-" + System.nanoTime() + ".apps.googleusercontent.com";

        // Validation and permissions
        assertThat(admin.put(ENDPOINT, config(true, "zly-identyfikator", "GOCSPX-sekret-testowy")).code()).isEqualTo("INVALID_CLIENT_ID");
        assertThat(admin.put(ENDPOINT, config(true, clientId, "")).code()).isEqualTo("GOOGLE_LOGIN_INCOMPLETE");
        assertThat(registeredUser(uniqueEmail("not-admin")).put(ENDPOINT, config(true, clientId, "GOCSPX-sekret-testowy")).status()).isEqualTo(403);

        var saved = admin.put(ENDPOINT, config(true, clientId, "GOCSPX-sekret-testowy"));
        assertThat(saved.status()).isEqualTo(200);
        assertThat(saved.json().get("secretConfigured").asBoolean()).isTrue();
        assertThat(saved.json().get("source").asString()).isEqualTo("panel");
        assertThat(saved.json().get("redirectUri").asString()).endsWith("/api/v1/auth/oauth2/callback/google");
        assertThat(saved.body()).doesNotContain("GOCSPX");
        assertThat(admin.get(ENDPOINT).body()).doesNotContain("GOCSPX");
        assertThat(client().get("/api/v1/auth/providers").body()).isEqualTo("[\"google\"]");

        // Authorization code flow with PKCE, state and nonce
        MockHttpSession session = new MockHttpSession();
        Map<String, String> q = authorize(session);
        assertThat(q).containsEntry("client_id", clientId).containsEntry("response_type", "code").containsEntry("code_challenge_method", "S256")
                .containsKeys("state", "nonce", "code_challenge");
        assertThat(q.get("redirect_uri")).endsWith("/api/v1/auth/oauth2/callback/google");
        assertThat(q.get("scope")).contains("openid", "email", "profile");

        String email = uniqueEmail("google-panel");
        GOOGLE.next = claims(clientId, email, "panel-sub-" + System.nanoTime(), q.get("nonce"), true);
        MockHttpServletResponse done = callback(session, q.get("state"));
        assertThat(done.getStatus()).isEqualTo(302);
        assertThat(done.getRedirectedUrl()).doesNotContain("blad=").endsWith("/");
        assertThat(GOOGLE.calls.getLast()).containsEntry("grant_type", "authorization_code").containsEntry("code", "kod-z-google")
                .containsKey("code_verifier");
        Cookie sessionCookie = done.getCookie("__Host-shopivo_session");
        assertThat(sessionCookie).isNotNull();
        assertThat(sessionCookie.isHttpOnly()).isTrue();

        ApiClient merchant = client();
        merchant.setCookie("__Host-shopivo_session", sessionCookie.getValue());
        var me = merchant.get("/api/v1/auth/me");
        assertThat(me.status()).isEqualTo(200);
        assertThat(me.json().get("email").asString()).isEqualTo(email);
        assertThat(me.json().get("firstName").asString()).isEqualTo("Ewa");

        // The state is single-use
        assertThat(callback(session, q.get("state")).getRedirectedUrl()).contains("/logowanie?blad=oauth");

        // A Google account without a verified e-mail is refused
        MockHttpSession second = new MockHttpSession();
        Map<String, String> q2 = authorize(second);
        GOOGLE.next = claims(clientId, uniqueEmail("unverified"), "panel-sub-" + System.nanoTime(), q2.get("nonce"), false);
        MockHttpServletResponse refused = callback(second, q2.get("state"));
        assertThat(refused.getRedirectedUrl()).contains("/logowanie?blad=oauth-email");
        assertThat(refused.getCookie("__Host-shopivo_session")).isNull();

        // Switched off: no button, and the old link goes back to the login page
        var off = admin.put(ENDPOINT, config(false, clientId, ""));
        assertThat(off.status()).isEqualTo(200);
        assertThat(off.json().get("secretConfigured").asBoolean()).isTrue(); // kept for re-enabling
        assertThat(client().get("/api/v1/auth/providers").body()).isEqualTo("[]");
        MockHttpServletResponse disabled = mvc.perform(get("/api/v1/auth/oauth2/authorization/google").session(new MockHttpSession()))
                .andReturn().getResponse();
        assertThat(disabled.getRedirectedUrl()).endsWith("/logowanie?blad=oauth-wylaczone");
    }
}
