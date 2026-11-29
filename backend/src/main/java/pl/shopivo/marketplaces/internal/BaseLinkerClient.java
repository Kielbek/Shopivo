package pl.shopivo.marketplaces.internal;

import java.net.http.HttpClient;
import java.time.Duration;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;

/**
 * BaseLinker API (https://api.baselinker.com): one endpoint, form fields {@code method} and {@code parameters} (JSON),
 * the merchant's token in the {@code X-BLToken} header. Answers carry {@code status} SUCCESS or ERROR with
 * {@code error_code} / {@code error_message}. The token is never logged.
 */
@Component
public class BaseLinkerClient {

    /** A failed call: the API said ERROR, or it could not be reached. The message is safe to show to the merchant. */
    public static class BaseLinkerException extends RuntimeException {
        private final String code;

        public BaseLinkerException(String code, String message) {
            super(message);
            this.code = code;
        }

        public String code() {
            return code;
        }
    }

    private final RestClient http;
    private final JsonMapper json;
    private final String url;

    BaseLinkerClient(JsonMapper json, @Value("${shopivo.baselinker.api-url:https://api.baselinker.com/connector.php}") String url) {
        HttpClient client = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).followRedirects(HttpClient.Redirect.NEVER).build();
        JdkClientHttpRequestFactory factory = new JdkClientHttpRequestFactory(client);
        factory.setReadTimeout(Duration.ofSeconds(60));
        this.http = RestClient.builder().requestFactory(factory).defaultHeader("User-Agent", "Shopivo/1.0").build();
        this.json = json;
        this.url = url;
    }

    public ObjectNode params() {
        return json.createObjectNode();
    }

    public JsonNode call(String token, String method, ObjectNode parameters) {
        var form = new LinkedMultiValueMap<String, String>();
        form.add("method", method);
        form.add("parameters", json.writeValueAsString(parameters));
        String body;
        try {
            body = http.post().uri(url).header("X-BLToken", token).contentType(MediaType.APPLICATION_FORM_URLENCODED)
                    .body(form).retrieve().body(String.class);
        } catch (RestClientException e) {
            throw new BaseLinkerException("UNREACHABLE", "Nie udało się połączyć z BaseLinkerem. Spróbuj ponownie za chwilę.");
        }
        JsonNode r;
        try {
            r = json.readTree(body == null ? "" : body);
        } catch (RuntimeException e) {
            throw new BaseLinkerException("BAD_RESPONSE", "BaseLinker zwrócił nieczytelną odpowiedź.");
        }
        if (!"SUCCESS".equals(r.path("status").asString(""))) {
            String code = r.path("error_code").asString("ERROR");
            String message = r.path("error_message").asString("");
            if ("ERROR_BAD_TOKEN".equals(code) || "ERROR_USER_INACTIVE".equals(code)) {
                throw new BaseLinkerException(code, "BaseLinker nie przyjął tokenu. Sprawdź token API w BaseLinkerze (Moje konto → API).");
            }
            throw new BaseLinkerException(code, "BaseLinker: " + (message.isBlank() ? code : message.length() > 300 ? message.substring(0, 300) : message));
        }
        return r;
    }
}
