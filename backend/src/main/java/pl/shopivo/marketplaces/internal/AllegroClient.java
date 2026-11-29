package pl.shopivo.marketplaces.internal;

import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Allegro REST API (developer.allegro.pl) through Shopivo's one registered application (Client_ID / Client_Secret from
 * the platform configuration): authorization code flow, tokens refreshed with the refresh token (12 h / 3 months),
 * {@code application/vnd.allegro.public.v1+json}, errors as {@code {"errors":[{code, message, userMessage, path}]}}.
 * Tokens are never logged.
 */
@Component
public class AllegroClient {

    public static final MediaType ALLEGRO_JSON = MediaType.parseMediaType("application/vnd.allegro.public.v1+json");

    /** A failed call; the message is safe to show to the merchant (Allegro's own userMessage when there is one). */
    public static class AllegroException extends RuntimeException {
        private final int status;

        public AllegroException(int status, String message) {
            super(message);
            this.status = status;
        }

        public int status() {
            return status;
        }
    }

    public record Tokens(String accessToken, String refreshToken, Instant expiresAt) {
    }

    private final RestClient http;
    private final JsonMapper json;
    private final String clientId;
    private final String clientSecret;
    private final boolean sandbox;
    private final String authUrl;
    private final String apiUrl;

    AllegroClient(JsonMapper json, @Value("${shopivo.allegro.client-id:}") String clientId, @Value("${shopivo.allegro.client-secret:}") String clientSecret,
            @Value("${shopivo.allegro.sandbox:false}") boolean sandbox, @Value("${shopivo.allegro.auth-url:}") String authUrl,
            @Value("${shopivo.allegro.api-url:}") String apiUrl) {
        HttpClient client = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).followRedirects(HttpClient.Redirect.NEVER).build();
        JdkClientHttpRequestFactory factory = new JdkClientHttpRequestFactory(client);
        factory.setReadTimeout(Duration.ofSeconds(30));
        this.http = RestClient.builder().requestFactory(factory).defaultHeader("User-Agent", "Shopivo/1.0").build();
        this.json = json;
        this.clientId = clientId == null ? "" : clientId.strip();
        this.clientSecret = clientSecret == null ? "" : clientSecret.strip();
        this.sandbox = sandbox;
        this.authUrl = !authUrl.isBlank() ? authUrl : sandbox ? "https://allegro.pl.allegrosandbox.pl" : "https://allegro.pl";
        this.apiUrl = !apiUrl.isBlank() ? apiUrl : sandbox ? "https://api.allegro.pl.allegrosandbox.pl" : "https://api.allegro.pl";
    }

    /** The platform has its Allegro application keys (without them the integration is not offered). */
    public boolean configured() {
        return !clientId.isEmpty() && !clientSecret.isEmpty();
    }

    public boolean sandbox() {
        return sandbox;
    }

    /** Where buyers see an offer. */
    public String offerUrl(String offerId) {
        return (sandbox ? "https://allegro.pl.allegrosandbox.pl" : "https://allegro.pl") + "/oferta/" + offerId;
    }

    public String authorizeUrl(String redirectUri, String state) {
        return authUrl + "/auth/oauth/authorize?response_type=code&client_id=" + enc(clientId) + "&redirect_uri=" + enc(redirectUri)
                + "&state=" + enc(state) + "&prompt=confirm";
    }

    public Tokens exchange(String code, String redirectUri) {
        return token("grant_type=authorization_code&code=" + enc(code) + "&redirect_uri=" + enc(redirectUri));
    }

    public Tokens refresh(String refreshToken, String redirectUri) {
        return token("grant_type=refresh_token&refresh_token=" + enc(refreshToken) + "&redirect_uri=" + enc(redirectUri));
    }

    private Tokens token(String form) {
        String basic = Base64.getEncoder().encodeToString((clientId + ":" + clientSecret).getBytes(StandardCharsets.UTF_8));
        String body;
        try {
            body = http.post().uri(authUrl + "/auth/oauth/token").header("Authorization", "Basic " + basic)
                    .contentType(MediaType.APPLICATION_FORM_URLENCODED).body(form)
                    .exchange((req, res) -> {
                        String b = new String(res.getBody().readAllBytes(), StandardCharsets.UTF_8);
                        if (res.getStatusCode().isError()) throw new AllegroException(res.getStatusCode().value(), "Allegro nie wydało dostępu. Połącz konto ponownie.");
                        return b;
                    });
        } catch (AllegroException e) {
            throw e;
        } catch (RestClientException e) {
            throw new AllegroException(0, "Nie udało się połączyć z Allegro. Spróbuj ponownie za chwilę.");
        }
        JsonNode t = json.readTree(body);
        return new Tokens(t.path("access_token").asString(), t.path("refresh_token").asString(null),
                Instant.now().plusSeconds(t.path("expires_in").asLong(43_199)));
    }

    public JsonNode get(String token, String path) {
        return call(token, "GET", path, null);
    }

    public JsonNode post(String token, String path, JsonNode body) {
        return call(token, "POST", path, body);
    }

    public JsonNode patch(String token, String path, JsonNode body) {
        return call(token, "PATCH", path, body);
    }

    private JsonNode call(String token, String method, String path, JsonNode body) {
        String text;
        try {
            var spec = switch (method) {
                case "POST" -> http.post();
                case "PATCH" -> http.patch();
                default -> http.get();
            };
            var s = spec.uri(apiUrl + path).header("Authorization", "Bearer " + token).header("Accept-Language", "pl-PL").accept(ALLEGRO_JSON);
            if (body != null) ((RestClient.RequestBodySpec) s).contentType(ALLEGRO_JSON).body(json.writeValueAsString(body));
            text = s.exchange((req, res) -> {
                String b = new String(res.getBody().readAllBytes(), StandardCharsets.UTF_8);
                int status = res.getStatusCode().value();
                if (status == 401) throw new AllegroException(401, "Allegro nie przyjęło dostępu. Połącz konto ponownie.");
                if (res.getStatusCode().isError()) throw new AllegroException(status, message(b, status));
                return b;
            });
        } catch (AllegroException e) {
            throw e;
        } catch (RestClientException e) {
            throw new AllegroException(0, "Nie udało się połączyć z Allegro. Spróbuj ponownie za chwilę.");
        }
        return json.readTree(text == null || text.isBlank() ? "{}" : text);
    }

    /** Allegro's userMessage(s) — written for the seller, in Polish with Accept-Language pl-PL. */
    private String message(String body, int status) {
        try {
            StringBuilder s = new StringBuilder();
            for (JsonNode e : json.readTree(body).path("errors")) {
                String m = e.path("userMessage").asString("");
                if (m.isBlank()) m = e.path("message").asString("");
                if (!m.isBlank() && s.indexOf(m) < 0) s.append(s.isEmpty() ? "" : " ").append(m);
            }
            if (!s.isEmpty()) return "Allegro: " + (s.length() > 400 ? s.substring(0, 400) : s);
        } catch (RuntimeException ignored) {
            // not JSON
        }
        return "Allegro zwróciło błąd (" + status + ").";
    }

    private static String enc(String s) {
        return URLEncoder.encode(s == null ? "" : s, StandardCharsets.UTF_8);
    }
}
