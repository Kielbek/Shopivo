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
        return claims(clientId, email, sub, nonce, verified, null);
    }

    private static String claims(String clientId, String email, String sub, String nonce, boolean verified, String picture) {
        long now = Instant.now().getEpochSecond();
        return "{" + (picture == null ? "" : "\"picture\":\"" + picture + "\",") + "\"iss\":\"https://accounts.google.com\",\"aud\":\"" + clientId + "\",\"sub\":\"" + sub + "\",\"email\":\"" + email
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

    /** Signs in with Google as the given e-mail and returns the redirect. */
    private MockHttpServletResponse googleSignIn(String clientId, String email, String sub) throws Exception {
        return googleSignIn(clientId, email, sub, null);
    }

    private MockHttpServletResponse googleSignIn(String clientId, String email, String sub, String picture) throws Exception {
        MockHttpSession session = new MockHttpSession();
        Map<String, String> q = authorize(session);
        GOOGLE.next = claims(clientId, email, sub, q.get("nonce"), true, picture);
        return callback(session, q.get("state"));
    }

    private ApiClient withSession(MockHttpServletResponse res) {
        Cookie cookie = res.getCookie("__Host-shopivo_session");
        assertThat(cookie).isNotNull();
        ApiClient c = client();
        c.setCookie("__Host-shopivo_session", cookie.getValue());
        return c;
    }

    @Test
    void googleSignInJoinsTheAccountMadeWithAPasswordForTheSameEmail() throws Exception {
        ApiClient admin = login("admin@shopivo.test", "Platforma!Testowa-2026");
        String clientId = "link-" + System.nanoTime() + ".apps.googleusercontent.com";
        assertThat(admin.put(ENDPOINT, config(true, clientId, "GOCSPX-sekret-testowy")).status()).isEqualTo(200);

        // An account made with e-mail and password (confirmed mailbox)
        String email = uniqueEmail("linked");
        String userId = registeredUser(email).get("/api/v1/auth/me").json().get("id").asString();

        // Google with the same address (other letter case): the same account, not a new one; the password keeps working
        String sub = "link-sub-" + System.nanoTime();
        MockHttpServletResponse first = googleSignIn(clientId, email.toUpperCase(), sub);
        assertThat(first.getRedirectedUrl()).doesNotContain("blad=");
        var me = withSession(first).get("/api/v1/auth/me").json();
        assertThat(me.get("id").asString()).isEqualTo(userId);
        assertThat(me.get("firstName").asString()).isEqualTo("Jan"); // the account's own data, not Google's
        ApiClient linked = login(email, PASSWORD);

        // Both ways of signing in are listed on the account (password and the Google address)
        var methods = linked.get("/api/v1/account/sign-in-methods").json();
        assertThat(methods.get("password").asBoolean()).isTrue();
        assertThat(methods.get("providers").size()).isEqualTo(1);
        assertThat(methods.get("providers").get(0).get("provider").asString()).isEqualTo("GOOGLE");
        assertThat(methods.get("providers").get(0).get("email").asString()).isEqualToIgnoringCase(email);

        // Next time the Google identity itself leads to the account
        assertThat(withSession(googleSignIn(clientId, email, sub)).get("/api/v1/auth/me").json().get("id").asString()).isEqualTo(userId);

        // Someone registered this address with their own password but never confirmed it: after the mailbox owner signs
        // in with Google the account is theirs and that password no longer opens it
        String taken = uniqueEmail("pre-registered");
        assertThat(client().post("/api/v1/auth/register", Map.of("email", taken, "password", "Cudze-Haslo-2026!",
                "firstName", "Obcy", "lastName", "Ktos", "acceptTerms", true)).status()).isEqualTo(202);
        MockHttpServletResponse owner = googleSignIn(clientId, taken, "owner-sub-" + System.nanoTime());
        assertThat(owner.getRedirectedUrl()).doesNotContain("blad=");
        assertThat(withSession(owner).get("/api/v1/auth/me").json().get("email").asString()).isEqualTo(taken);
        var stolen = client().post("/api/v1/auth/login", Map.of("email", taken, "password", "Cudze-Haslo-2026!", "rememberMe", false));
        assertThat(stolen.status()).isNotEqualTo(200);

        assertThat(admin.put(ENDPOINT, config(false, clientId, "")).status()).isEqualTo(200);
    }

    private static java.awt.image.BufferedImage image(ApiClient.Response res) throws Exception {
        return javax.imageio.ImageIO.read(new java.io.ByteArrayInputStream(res.raw().getContentAsByteArray()));
    }

    private static byte[] png(int w, int h, java.awt.Color color) throws Exception {
        java.awt.image.BufferedImage img = new java.awt.image.BufferedImage(w, h, java.awt.image.BufferedImage.TYPE_INT_RGB);
        java.awt.Graphics2D g = img.createGraphics();
        g.setColor(color);
        g.fillRect(0, 0, w, h);
        g.dispose();
        java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream();
        javax.imageio.ImageIO.write(img, "png", out);
        return out.toByteArray();
    }

    @Test
    void profilePhotoComesFromGoogleUntilTheUserUploadsTheirOwn() throws Exception {
        ApiClient admin = login("admin@shopivo.test", "Platforma!Testowa-2026");
        String clientId = "photo-" + System.nanoTime() + ".apps.googleusercontent.com";
        assertThat(admin.put(ENDPOINT, config(true, clientId, "GOCSPX-sekret-testowy")).status()).isEqualTo(200);
        String email = uniqueEmail("photo");
        String sub = "photo-sub-" + System.nanoTime();
        String picture = GOOGLE.photoUrl("ewa-" + System.nanoTime());

        // First sign-in: the Google photo is copied (asked for in 256 px), as a 256 × 256 JPEG of the centre
        int before = GOOGLE.photoRequests.size();
        ApiClient user = withSession(googleSignIn(clientId, email, sub, picture));
        assertThat(GOOGLE.photoRequests.size()).isEqualTo(before + 1);
        assertThat(GOOGLE.photoRequests.getLast()).endsWith("=s256-c");
        var me = user.get("/api/v1/auth/me").json();
        assertThat(me.get("avatarVersion").isNull()).isFalse();
        assertThat(me.get("avatarSource").asString()).isEqualTo("GOOGLE");
        // Made with Google only: no password to change
        var methods = user.get("/api/v1/account/sign-in-methods").json();
        assertThat(methods.get("password").asBoolean()).isFalse();
        assertThat(methods.get("providers").get(0).get("provider").asString()).isEqualTo("GOOGLE");
        var photo = user.get("/api/v1/account/avatar");
        assertThat(photo.status()).isEqualTo(200);
        assertThat(photo.raw().getContentType()).isEqualTo("image/jpeg");
        assertThat(photo.raw().getHeader("Cache-Control")).contains("private");
        var img = image(photo);
        assertThat(img.getWidth()).isEqualTo(200); // never scaled up: the photo's short side
        assertThat(img.getHeight()).isEqualTo(200);
        assertThat(new java.awt.Color(img.getRGB(100, 100)).getRed()).isGreaterThan(200);

        // The same photo is not downloaded again on the next sign-in
        withSession(googleSignIn(clientId, email, sub, picture));
        assertThat(GOOGLE.photoRequests.size()).isEqualTo(before + 1);

        // Own photo: square, scaled down to 256 px; a later Google sign-in with another photo keeps it
        var uploaded = user.upload("/api/v1/account/avatar", png(900, 600, new java.awt.Color(0x20, 0x40, 0xD0)), "ja.png", "image/png");
        assertThat(uploaded.status()).isEqualTo(200);
        assertThat(uploaded.json().get("avatarVersion").asLong()).isGreaterThan(0);
        assertThat(user.get("/api/v1/auth/me").json().get("avatarSource").asString()).isEqualTo("UPLOAD");
        withSession(googleSignIn(clientId, email, sub, GOOGLE.photoUrl("inne-" + System.nanoTime())));
        assertThat(GOOGLE.photoRequests.size()).isEqualTo(before + 1);
        var own = image(user.get("/api/v1/account/avatar"));
        assertThat(own.getWidth()).isEqualTo(256);
        assertThat(own.getHeight()).isEqualTo(256);
        assertThat(new java.awt.Color(own.getRGB(128, 128)).getBlue()).isGreaterThan(180);

        // Not an image: refused; the photo stays
        assertThat(user.upload("/api/v1/account/avatar", "nie obraz".getBytes(StandardCharsets.UTF_8), "a.png", "image/png").code())
                .isEqualTo("UNSUPPORTED_IMAGE");
        assertThat(user.get("/api/v1/account/avatar").status()).isEqualTo(200);

        // Only the signed-in user's own photo, and only when signed in
        assertThat(client().get("/api/v1/account/avatar").status()).isEqualTo(401);

        // Removed: gone, and /me says so
        assertThat(user.delete("/api/v1/account/avatar").status()).isEqualTo(204);
        assertThat(user.get("/api/v1/account/avatar").status()).isEqualTo(404);
        assertThat(user.get("/api/v1/auth/me").json().get("avatarVersion").isNull()).isTrue();

        assertThat(admin.put(ENDPOINT, config(false, clientId, "")).status()).isEqualTo(200);
    }
}
