package pl.shopivo.invoicing.internal;

import java.net.http.HttpClient;
import java.time.Duration;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.MediaType;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Fakturownia API (github.com/fakturownia/api): the merchant's account at {@code https://<domain>.fakturownia.pl}, the
 * API token in {@code Authorization: Bearer}. Validation errors come as 422 with {@code {"code":"error","message":…}}.
 * The token is never logged.
 */
@Component
public class FakturowniaClient {

    /** A failed call; the message is safe to show to the merchant. */
    public static class FakturowniaException extends RuntimeException {
        private final String code;

        public FakturowniaException(String code, String message) {
            super(message);
            this.code = code;
        }

        public String code() {
            return code;
        }
    }

    private final RestClient http;
    private final JsonMapper json;
    private final String urlTemplate;

    FakturowniaClient(JsonMapper json, @Value("${shopivo.fakturownia.url-template:https://{domain}.fakturownia.pl}") String urlTemplate) {
        HttpClient client = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).followRedirects(HttpClient.Redirect.NEVER).build();
        JdkClientHttpRequestFactory factory = new JdkClientHttpRequestFactory(client);
        factory.setReadTimeout(Duration.ofSeconds(30));
        this.http = RestClient.builder().requestFactory(factory).defaultHeader("User-Agent", "Shopivo/1.0").build();
        this.json = json;
        this.urlTemplate = urlTemplate;
    }

    /** The account's public address (links to invoices are built on it). */
    public String base(String domain) {
        return urlTemplate.replace("{domain}", domain);
    }

    public JsonNode get(String domain, String token, String path) {
        return exchange(domain, token, "GET", path, null);
    }

    public JsonNode post(String domain, String token, String path, JsonNode body) {
        return exchange(domain, token, "POST", path, body);
    }

    private JsonNode exchange(String domain, String token, String method, String path, JsonNode body) {
        String text;
        try {
            var spec = (method.equals("GET") ? http.get() : http.post()).uri(base(domain) + path)
                    .header("Authorization", "Bearer " + token).accept(MediaType.APPLICATION_JSON);
            if (body != null) ((RestClient.RequestBodySpec) spec).contentType(MediaType.APPLICATION_JSON).body(json.writeValueAsString(body));
            text = spec.exchange((req, res) -> {
                String b = new String(res.getBody().readAllBytes(), java.nio.charset.StandardCharsets.UTF_8);
                HttpStatusCode s = res.getStatusCode();
                if (s.value() == 401 || s.value() == 403) throw new FakturowniaException("UNAUTHORIZED", "Fakturownia nie przyjęła tokenu API. Sprawdź token i adres konta.");
                if (s.value() == 404) throw new FakturowniaException("NOT_FOUND", "Nie znaleziono konta Fakturowni pod tym adresem.");
                if (s.value() == 422) throw new FakturowniaException("INVALID", "Fakturownia odrzuciła fakturę: " + message(b));
                if (s.isError()) throw new FakturowniaException("ERROR", "Fakturownia zwróciła błąd (" + s.value() + ").");
                return b;
            });
        } catch (FakturowniaException e) {
            throw e;
        } catch (RestClientException e) {
            throw new FakturowniaException("UNREACHABLE", "Nie udało się połączyć z Fakturownią. Spróbuj ponownie za chwilę.");
        }
        try {
            return json.readTree(text == null || text.isBlank() ? "{}" : text);
        } catch (RuntimeException e) {
            throw new FakturowniaException("BAD_RESPONSE", "Fakturownia zwróciła nieczytelną odpowiedź.");
        }
    }

    /** The validation messages of a 422 answer, in one line. */
    private String message(String body) {
        try {
            JsonNode m = json.readTree(body).path("message");
            if (m.isString()) return cut(m.asString());
            StringBuilder s = new StringBuilder();
            m.properties().forEach(e -> {
                if (!s.isEmpty()) s.append("; ");
                s.append(e.getKey()).append(": ");
                if (e.getValue().isArray()) e.getValue().forEach(x -> s.append(x.asString()).append(' '));
                else s.append(e.getValue().asString());
            });
            return cut(s.isEmpty() ? body : s.toString().strip());
        } catch (RuntimeException e) {
            return cut(body);
        }
    }

    private static String cut(String s) {
        return s.length() > 300 ? s.substring(0, 300) : s;
    }
}
