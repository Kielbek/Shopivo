package pl.shopivo.domains.internal;

import java.net.http.HttpClient;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Cloudflare for SaaS — Custom Hostnames API ({@code /zones/{zone_id}/custom_hostnames}), authenticated with an API token
 * that has the "SSL and Certificates: Edit" permission on the platform zone. Certificates are issued by Cloudflare (DV,
 * HTTP validation once the merchant's CNAME points at the platform's fallback origin). Without a token and zone id the
 * feature is off ({@link #configured()}); the token is never logged.
 */
@Component
public class CloudflareCustomHostnames {

    private static final Logger log = LoggerFactory.getLogger(CloudflareCustomHostnames.class);

    /** What Cloudflare reported about one custom hostname. */
    public record Hostname(String id, String status, String sslStatus, String txtName, String txtValue, String error) {
    }

    /** A failed call; the message is safe to show to the merchant. */
    public static class CloudflareException extends RuntimeException {
        private final boolean notFound;
        private final boolean conflict;

        CloudflareException(String message, boolean notFound, boolean conflict) {
            super(message);
            this.notFound = notFound;
            this.conflict = conflict;
        }

        public boolean notFound() {
            return notFound;
        }

        public boolean conflict() {
            return conflict;
        }
    }

    private final RestClient http;
    private final JsonMapper json;
    private final String apiUrl;
    private final String token;
    private final String zoneId;

    CloudflareCustomHostnames(JsonMapper json,
            @Value("${shopivo.domains.cloudflare.api-url:https://api.cloudflare.com/client/v4}") String apiUrl,
            @Value("${shopivo.domains.cloudflare.api-token:}") String token,
            @Value("${shopivo.domains.cloudflare.zone-id:}") String zoneId) {
        HttpClient client = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).followRedirects(HttpClient.Redirect.NEVER).build();
        JdkClientHttpRequestFactory factory = new JdkClientHttpRequestFactory(client);
        factory.setReadTimeout(Duration.ofSeconds(20));
        this.http = RestClient.builder().requestFactory(factory).defaultHeader("User-Agent", "Shopivo/1.0").build();
        this.json = json;
        this.apiUrl = apiUrl.replaceAll("/+$", "");
        this.token = token == null ? "" : token.trim();
        this.zoneId = zoneId == null ? "" : zoneId.trim();
    }

    public boolean configured() {
        return !token.isEmpty() && !zoneId.isEmpty();
    }

    public Hostname create(String hostname) {
        Map<String, Object> body = Map.of("hostname", hostname,
                "ssl", Map.of("method", "http", "type", "dv", "settings", Map.of("min_tls_version", "1.2")));
        return parse(call("POST", "/zones/" + zoneId + "/custom_hostnames", body));
    }

    public Hostname get(String id) {
        return parse(call("GET", "/zones/" + zoneId + "/custom_hostnames/" + id, null));
    }

    /** Deletes the hostname; one Cloudflare no longer knows counts as deleted. */
    public void delete(String id) {
        try {
            call("DELETE", "/zones/" + zoneId + "/custom_hostnames/" + id, null);
        } catch (CloudflareException e) {
            if (!e.notFound()) throw e;
        }
    }

    private JsonNode call(String method, String path, Object body) {
        if (!configured()) throw new CloudflareException("Domeny własne nie są skonfigurowane na tej platformie.", false, false);
        String text;
        int status;
        try {
            var spec = switch (method) {
                case "POST" -> http.post().uri(apiUrl + path).contentType(MediaType.APPLICATION_JSON).body(json.writeValueAsString(body));
                case "DELETE" -> http.delete().uri(apiUrl + path);
                default -> http.get().uri(apiUrl + path);
            };
            var result = spec.header("Authorization", "Bearer " + token).accept(MediaType.APPLICATION_JSON)
                    .exchange((req, res) -> Map.entry(res.getStatusCode().value(),
                            new String(res.getBody().readAllBytes(), StandardCharsets.UTF_8)));
            status = result.getKey();
            text = result.getValue();
        } catch (RestClientException e) {
            log.warn("Cloudflare custom hostnames unavailable: {}", e.getClass().getSimpleName());
            throw new CloudflareException("Nie udało się połączyć z Cloudflare. Spróbuj ponownie za chwilę.", false, false);
        }
        JsonNode node;
        try {
            node = text.isBlank() ? json.createObjectNode() : json.readTree(text);
        } catch (RuntimeException e) {
            throw new CloudflareException("Cloudflare zwrócił nieczytelną odpowiedź (" + status + ").", false, false);
        }
        if (status == 404) throw new CloudflareException("Cloudflare nie zna tej domeny.", true, false);
        if (status >= 400 || node.path("success").isBoolean() && !node.path("success").asBoolean()) {
            String message = firstError(node);
            // 1406: "Duplicate custom hostname found" — the hostname is already attached to some Cloudflare zone.
            boolean conflict = status == 409 || message.contains("1406") || message.toLowerCase().contains("duplicate");
            if (status == 401 || status == 403) log.error("Cloudflare rejected the API token (HTTP {})", status);
            else log.warn("Cloudflare custom hostnames call failed: HTTP {} {}", status, message);
            throw new CloudflareException(conflict ? "Ta domena jest już podłączona do innej usługi w Cloudflare."
                    : "Cloudflare odrzucił żądanie (" + status + ").", false, conflict);
        }
        return node.path("result");
    }

    private static String firstError(JsonNode node) {
        JsonNode errors = node.path("errors");
        if (errors.isArray() && !errors.isEmpty()) {
            JsonNode e = errors.get(0);
            return e.path("code").asString("") + " " + e.path("message").asString("");
        }
        return "";
    }

    private static Hostname parse(JsonNode r) {
        JsonNode ownership = r.path("ownership_verification");
        String txtName = ownership.path("type").asString("").equals("txt") ? text(ownership, "name") : null;
        String txtValue = txtName == null ? null : text(ownership, "value");
        String error = null;
        JsonNode verificationErrors = r.path("verification_errors");
        if (verificationErrors.isArray() && !verificationErrors.isEmpty()) {
            error = verificationErrors.get(0).asString("");
        } else {
            JsonNode sslErrors = r.path("ssl").path("validation_errors");
            if (sslErrors.isArray() && !sslErrors.isEmpty()) error = sslErrors.get(0).path("message").asString("");
        }
        return new Hostname(text(r, "id"), text(r, "status"), text(r.path("ssl"), "status"), txtName, txtValue,
                error == null || error.isBlank() ? null : error);
    }

    private static String text(JsonNode node, String field) {
        JsonNode v = node.path(field);
        return v.isString() ? v.asString() : null;
    }
}
