package pl.shopivo.webhooks;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpConnectTimeoutException;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.net.http.HttpTimeoutException;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.HexFormat;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.stereotype.Component;

/** One HTTPS POST: signed body, short timeouts, no redirects; the answer's body is not read. */
@Component
class WebhookSender {

    static final Duration TIMEOUT = Duration.ofSeconds(10);
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5))
            .followRedirects(HttpClient.Redirect.NEVER).build();

    record Result(Integer status, String error, int durationMs) {
        boolean ok() {
            return status != null && status >= 200 && status < 300;
        }
    }

    Result send(URI url, String deliveryId, String eventType, String body, String secret, long timestamp) {
        long start = System.nanoTime();
        HttpRequest request = HttpRequest.newBuilder(url).timeout(TIMEOUT)
                .header("Content-Type", "application/json")
                .header("User-Agent", "Shopivo-Webhooks/1")
                .header("Shopivo-Event", eventType)
                .header("Shopivo-Delivery", deliveryId)
                .header("Shopivo-Signature", signature(secret, timestamp, body))
                .POST(HttpRequest.BodyPublishers.ofString(body, StandardCharsets.UTF_8)).build();
        try {
            HttpResponse<Void> response = http.send(request, HttpResponse.BodyHandlers.discarding());
            return new Result(response.statusCode(), response.statusCode() / 100 == 2 ? null : "Serwer odpowiedział kodem " + response.statusCode() + ".",
                    elapsed(start));
        } catch (HttpConnectTimeoutException e) {
            return new Result(null, "Nie udało się połączyć z serwerem w 5 s.", elapsed(start));
        } catch (HttpTimeoutException e) {
            return new Result(null, "Serwer nie odpowiedział w 10 s.", elapsed(start));
        } catch (IOException e) {
            return new Result(null, "Nie udało się połączyć z serwerem.", elapsed(start));
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return new Result(null, "Wysyłka przerwana.", elapsed(start));
        }
    }

    /** {@code t=<unix seconds>,v1=<hex HMAC-SHA256 of "t.body">} — the receiver recomputes it with the endpoint's secret. */
    static String signature(String secret, long timestamp, String body) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            byte[] digest = mac.doFinal((timestamp + "." + body).getBytes(StandardCharsets.UTF_8));
            return "t=" + timestamp + ",v1=" + HexFormat.of().formatHex(digest);
        } catch (java.security.GeneralSecurityException e) {
            throw new IllegalStateException(e);
        }
    }

    private static int elapsed(long start) {
        return (int) Math.min(Integer.MAX_VALUE, (System.nanoTime() - start) / 1_000_000);
    }
}
