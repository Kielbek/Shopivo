package pl.shopivo.push;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pl.shopivo.push.internal.PushSender;
import pl.shopivo.push.internal.WebPushCrypto;
import pl.shopivo.shared.error.BusinessRuleException;
import pl.shopivo.shared.error.NotFoundException;
import pl.shopivo.shared.ratelimit.RateLimiter;
import pl.shopivo.shared.persistence.UuidV7;
import tools.jackson.databind.json.JsonMapper;

/**
 * Devices (browsers) where a user turned on push notifications, and sending to them. A device belongs to the user,
 * not to a store; the endpoint and keys come from the browser and are never shown back.
 */
@Service
public class PushNotifications {

    static final int MAX_DEVICES = 20;

    public record Config(boolean enabled, String publicKey) {
    }

    public record Device(UUID id, String label, Instant createdAt, Instant lastUsedAt) {
    }

    /** What the service worker shows: title, text, the panel page a click opens and a tag replacing older notices. */
    public record Message(String title, String body, String url, String tag) {
    }

    private record Target(UUID id, String endpoint, String p256dh, String auth) {
    }

    private final JdbcTemplate jdbc;
    private final PushSender sender;
    private final RateLimiter rateLimiter;
    private final JsonMapper json = JsonMapper.builder().build();

    PushNotifications(JdbcTemplate jdbc, PushSender sender, RateLimiter rateLimiter) {
        this.jdbc = jdbc;
        this.sender = sender;
        this.rateLimiter = rateLimiter;
    }

    public Config config() {
        return new Config(sender.enabled(), sender.publicKey());
    }

    @Transactional(readOnly = true)
    public List<Device> devices(UUID userId) {
        return jdbc.query("select id, label, created_at, last_used_at from push_subscriptions where user_id = ? order by created_at desc",
                (rs, i) -> new Device(rs.getObject(1, UUID.class), rs.getString(2), rs.getTimestamp(3).toInstant(),
                        Optional.ofNullable(rs.getTimestamp(4)).map(Timestamp::toInstant).orElse(null)), userId);
    }

    /**
     * Saves this browser for the user. The same browser subscribing again (also after another person used it) keeps
     * one row, now the current user's. Past {@value #MAX_DEVICES} devices the oldest one is dropped.
     */
    @Transactional
    public UUID subscribe(UUID userId, String endpoint, String p256dh, String auth, String userAgent) {
        if (!sender.enabled()) throw new BusinessRuleException("PUSH_DISABLED", "Powiadomienia push nie są włączone na tym serwerze.");
        if (endpoint == null || endpoint.length() > 1000 || !sender.acceptsEndpoint(endpoint)) {
            throw new BusinessRuleException("INVALID_PUSH_ENDPOINT", "Ta przeglądarka podała nieobsługiwany adres powiadomień.");
        }
        if (!WebPushCrypto.validKeys(p256dh, auth)) {
            throw new BusinessRuleException("INVALID_PUSH_KEYS", "Ta przeglądarka podała nieprawidłowe klucze powiadomień.");
        }
        rateLimiter.consume("push-subscribe:" + userId, 20, java.time.Duration.ofHours(1));
        String label = DeviceLabel.of(userAgent);
        record Existing(UUID id, UUID userId, String p256dh, String auth) {
        }
        List<Existing> existing = jdbc.query("select id, user_id, p256dh, auth from push_subscriptions where endpoint = ?",
                (rs, i) -> new Existing(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class), rs.getString(3), rs.getString(4)), endpoint);
        UUID id;
        if (!existing.isEmpty()) {
            Existing row = existing.getFirst();
            // Another account's device moves over only from that very browser (same keys): knowing an endpoint alone
            // must not let someone take over, or silence, another person's notifications.
            if (!row.userId().equals(userId) && !(row.p256dh().equals(p256dh) && row.auth().equals(auth))) {
                throw new BusinessRuleException("INVALID_PUSH_KEYS", "Ta przeglądarka podała nieprawidłowe klucze powiadomień.");
            }
            id = row.id();
            jdbc.update("update push_subscriptions set user_id = ?, p256dh = ?, auth = ?, label = ?, created_at = now() where id = ?",
                    userId, p256dh, auth, label, id);
        } else {
            id = UuidV7.generate();
            jdbc.update("insert into push_subscriptions (id, user_id, endpoint, p256dh, auth, label) values (?, ?, ?, ?, ?, ?)",
                    id, userId, endpoint, p256dh, auth, label);
        }
        jdbc.update("""
                delete from push_subscriptions where user_id = ? and id not in
                  (select id from push_subscriptions where user_id = ? order by created_at desc limit ?)
                """, userId, userId, MAX_DEVICES);
        return id;
    }

    @Transactional
    public void remove(UUID userId, UUID id) {
        if (jdbc.update("delete from push_subscriptions where id = ? and user_id = ?", id, userId) == 0) {
            throw new NotFoundException("Nie znaleziono urządzenia.");
        }
    }

    /** A sample notice to one of the user's devices, so they see how it looks and that it arrives. */
    public void sendTest(UUID userId, UUID id) {
        Target target = jdbc.query("select id, endpoint, p256dh, auth from push_subscriptions where id = ? and user_id = ?",
                (rs, i) -> new Target(rs.getObject(1, UUID.class), rs.getString(2), rs.getString(3), rs.getString(4)), id, userId)
                .stream().findFirst().orElseThrow(() -> new NotFoundException("Nie znaleziono urządzenia."));
        rateLimiter.consume("push-test:" + userId, 10, java.time.Duration.ofMinutes(10));
        switch (deliver(target, new Message("Powiadomienia działają",
                "Tak zobaczysz każde nowe zamówienie ze swojego sklepu.", "/powiadomienia", "test"))) {
            case DELIVERED -> { }
            case GONE -> throw new BusinessRuleException("PUSH_EXPIRED",
                    "Ta przeglądarka wyłączyła powiadomienia. Włącz je na tym urządzeniu jeszcze raz.");
            case FAILED -> throw new BusinessRuleException("PUSH_FAILED",
                    "Nie udało się wysłać powiadomienia. Spróbuj ponownie za chwilę.");
        }
    }

    /** Sends to every device of these users; returns how many devices got it. Devices the browser dropped are removed. */
    public int sendToUsers(List<UUID> userIds, Message message) {
        if (userIds.isEmpty() || !sender.enabled()) return 0;
        List<Target> targets = jdbc.query("select id, endpoint, p256dh, auth from push_subscriptions where user_id = any(?)",
                (rs, i) -> new Target(rs.getObject(1, UUID.class), rs.getString(2), rs.getString(3), rs.getString(4)),
                (Object) userIds.toArray(UUID[]::new));
        int delivered = 0;
        for (Target t : targets) {
            if (deliver(t, message) == PushSender.Result.DELIVERED) delivered++;
        }
        return delivered;
    }

    private PushSender.Result deliver(Target target, Message message) {
        PushSender.Result result = sender.send(target.endpoint(), target.p256dh(), target.auth(),
                json.writeValueAsString(Map.of("title", message.title(), "body", message.body(), "url", message.url(), "tag", message.tag())));
        if (result == PushSender.Result.DELIVERED) {
            jdbc.update("update push_subscriptions set last_used_at = now() where id = ?", target.id());
        } else if (result == PushSender.Result.GONE) {
            jdbc.update("delete from push_subscriptions where id = ?", target.id());
        }
        return result;
    }
}
