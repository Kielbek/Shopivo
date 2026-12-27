package pl.shopivo.push.internal;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import pl.shopivo.shared.config.ShopivoProperties;

/**
 * Delivers encrypted messages to browser push services. Only the push services of the major browsers are contacted
 * (the endpoint comes from the browser, so any other host is refused: the server never posts to an address a user
 * typed in). VAPID keys come from the environment; without them push is off, except where temporary keys are allowed
 * (development and tests), which last until the server restarts.
 */
@Component
public class PushSender {

    private static final Logger log = LoggerFactory.getLogger(PushSender.class);

    public enum Result { DELIVERED, GONE, FAILED }

    private final WebPushCrypto.Keys keys;
    private final String subject;
    private final List<String> allowedHosts;
    private final boolean allowInsecure;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5))
            .followRedirects(HttpClient.Redirect.NEVER).build();

    PushSender(@Value("${shopivo.push.vapid-public-key:}") String publicKey, @Value("${shopivo.push.vapid-private-key:}") String privateKey,
            @Value("${shopivo.push.temporary-keys:false}") boolean temporaryKeys, @Value("${shopivo.push.subject:}") String subject,
            @Value("${shopivo.push.allowed-hosts:}") String allowedHosts,
            @Value("${shopivo.push.allow-insecure-endpoints:false}") boolean allowInsecure, ShopivoProperties properties) {
        if (!publicKey.isBlank() && !privateKey.isBlank()) {
            this.keys = WebPushCrypto.Keys.parse(publicKey, privateKey);
        } else if (temporaryKeys) {
            this.keys = WebPushCrypto.Keys.generate();
            log.info("Push notifications use temporary VAPID keys (until restart); set SHOPIVO_PUSH_VAPID_* for real use");
        } else {
            this.keys = null;
        }
        this.subject = subject.isBlank() ? properties.appUrl() : subject;
        this.allowedHosts = Arrays.stream(allowedHosts.split(",")).map(String::trim).filter(s -> !s.isEmpty())
                .map(s -> s.toLowerCase(Locale.ROOT)).toList();
        this.allowInsecure = allowInsecure;
    }

    public boolean enabled() {
        return keys != null;
    }

    /** The application server key the browser subscribes with; null when push is off. */
    public String publicKey() {
        return keys == null ? null : keys.publicKeyBase64();
    }

    /** True for an https address of a known push service (http only where tests allow it). */
    public boolean acceptsEndpoint(String endpoint) {
        try {
            URI uri = URI.create(endpoint);
            String scheme = uri.getScheme(), host = uri.getHost();
            if (host == null || uri.getUserInfo() != null) return false;
            if (!"https".equals(scheme) && !(allowInsecure && "http".equals(scheme))) return false;
            // Push services listen on the default port; any other would turn a subscription into a port probe.
            if (uri.getPort() != -1 && !(uri.getPort() == 443 || allowInsecure)) return false;
            String h = host.toLowerCase(Locale.ROOT);
            return allowedHosts.stream().anyMatch(a -> a.startsWith("*.") ? h.endsWith(a.substring(1)) : h.equals(a));
        } catch (IllegalArgumentException e) {
            return false;
        }
    }

    public Result send(String endpoint, String p256dh, String auth, String json) {
        if (keys == null || !acceptsEndpoint(endpoint)) return Result.FAILED;
        URI uri = URI.create(endpoint);
        String audience = uri.getScheme() + "://" + uri.getRawAuthority();
        byte[] body = WebPushCrypto.encrypt(json.getBytes(StandardCharsets.UTF_8), p256dh, auth);
        HttpRequest request = HttpRequest.newBuilder(uri).timeout(Duration.ofSeconds(10))
                .header("Content-Type", "application/octet-stream")
                .header("Content-Encoding", "aes128gcm")
                .header("TTL", "86400")
                .header("Urgency", "high")
                .header("Authorization", WebPushCrypto.vapidAuthorization(keys, audience, subject,
                        Instant.now().plus(Duration.ofHours(12)).getEpochSecond()))
                .POST(HttpRequest.BodyPublishers.ofByteArray(body)).build();
        try {
            int status = http.send(request, HttpResponse.BodyHandlers.discarding()).statusCode();
            if (status >= 200 && status < 300) return Result.DELIVERED;
            if (status == 404 || status == 410) return Result.GONE;
            log.warn("Push service {} answered {}", uri.getHost(), status);
            return Result.FAILED;
        } catch (java.io.IOException e) {
            log.warn("Push service {} unreachable: {}", uri.getHost(), e.getClass().getSimpleName());
            return Result.FAILED;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return Result.FAILED;
        }
    }
}
