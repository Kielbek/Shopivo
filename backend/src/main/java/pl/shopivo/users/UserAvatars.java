package pl.shopivo.users;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Duration;
import java.time.Instant;
import java.util.Collection;
import java.util.HashMap;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.io.InputStream;
import java.io.IOException;
import java.sql.Timestamp;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import pl.shopivo.audit.AuditEntry;
import pl.shopivo.audit.AuditLog;
import pl.shopivo.media.ImageProcessor;

/**
 * Profile photos of panel users: a 256 px square JPEG kept in the database (a few kB each). Set by an upload, or copied
 * from the Google account on sign-in when the user has not uploaded one — copied rather than linked, so viewing the panel
 * never calls Google.
 */
@Service
public class UserAvatars {

    public static final int SIZE = 256;
    private static final int MAX_DOWNLOAD = 2 * 1024 * 1024;
    private static final Logger log = LoggerFactory.getLogger(UserAvatars.class);

    public record Avatar(byte[] image, Instant updatedAt) {
    }

    private final JdbcTemplate jdbc;
    private final ImageProcessor images;
    private final AuditLog audit;
    private final List<String> pictureHosts;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(3))
            .followRedirects(HttpClient.Redirect.NEVER).build();

    UserAvatars(JdbcTemplate jdbc, ImageProcessor images, AuditLog audit,
            @Value("${shopivo.google.picture-hosts:googleusercontent.com}") List<String> pictureHosts) {
        this.jdbc = jdbc;
        this.images = images;
        this.audit = audit;
        this.pictureHosts = pictureHosts.stream().map(String::trim).filter(h -> !h.isEmpty()).toList();
    }

    public Optional<Avatar> find(UUID userId) {
        return jdbc.query("select image, updated_at from user_avatars where user_id = ?",
                rs -> rs.next() ? Optional.of(new Avatar(rs.getBytes(1), rs.getTimestamp(2).toInstant())) : Optional.empty(), userId);
    }

    /** When the photo last changed (its cache-busting version) and where it came from (UPLOAD or GOOGLE). */
    public record Info(Instant version, String source) {
    }

    public Optional<Info> info(UUID userId) {
        return jdbc.query("select updated_at, source from user_avatars where user_id = ?",
                rs -> rs.next() ? Optional.of(new Info(rs.getTimestamp(1).toInstant(), rs.getString(2))) : Optional.empty(), userId);
    }

    /** Photo versions of many users at once (users without a photo are absent). */
    public Map<UUID, Instant> versions(Collection<UUID> userIds) {
        Map<UUID, Instant> out = new HashMap<>();
        if (userIds.isEmpty()) return out;
        jdbc.query("select user_id, updated_at from user_avatars where user_id = any(?)",
                rs -> { out.put(rs.getObject(1, UUID.class), rs.getTimestamp(2).toInstant()); },
                (Object) userIds.toArray(UUID[]::new));
        return out;
    }

    public Instant upload(UUID userId, byte[] data) {
        byte[] image = images.squareJpeg(data, SIZE);
        Instant now = save(userId, image, "UPLOAD", null);
        audit.record(AuditEntry.platform("account.avatar.updated", "user", userId));
        return now;
    }

    public void remove(UUID userId) {
        if (jdbc.update("delete from user_avatars where user_id = ?", userId) > 0) {
            audit.record(AuditEntry.platform("account.avatar.removed", "user", userId));
        }
    }

    /**
     * Copies the Google profile photo, unless the user uploaded their own or already has this very photo. Best effort:
     * any failure leaves the account as it was (sign-in must not depend on it).
     */
    public void syncFromProvider(UUID userId, String pictureUrl) {
        if (pictureUrl == null || pictureUrl.isBlank()) return;
        try {
            URI uri = URI.create(pictureUrl.trim());
            if (!allowed(uri)) return;
            String ref = sha256(uri.toString());
            Map<String, Object> current = jdbc.query("select source, source_ref from user_avatars where user_id = ?",
                    rs -> rs.next() ? Map.<String, Object>of("source", rs.getString(1), "ref", String.valueOf(rs.getString(2))) : null, userId);
            if (current != null && ("UPLOAD".equals(current.get("source")) || ref.equals(current.get("ref")))) return;
            byte[] data = download(sized(uri));
            if (data == null) return;
            save(userId, images.squareJpeg(data, SIZE), "GOOGLE", ref);
        } catch (RuntimeException e) {
            log.info("Profile photo from the sign-in provider not copied: {}", e.getClass().getSimpleName());
        }
    }

    private Instant save(UUID userId, byte[] image, String source, String ref) {
        Instant now = Instant.now();
        jdbc.update("""
                insert into user_avatars (user_id, image, source, source_ref, updated_at) values (?, ?, ?, ?, ?)
                on conflict (user_id) do update set image = excluded.image, source = excluded.source,
                    source_ref = excluded.source_ref, updated_at = excluded.updated_at""",
                userId, image, source, ref, Timestamp.from(now));
        return now;
    }

    /** Only the provider's own image hosts, over HTTPS (plain HTTP only to this machine, for local stand-ins). */
    private boolean allowed(URI uri) {
        String host = uri.getHost();
        if (host == null || uri.getUserInfo() != null) return false;
        boolean loopback = host.equals("127.0.0.1") || host.equals("localhost");
        if (!"https".equals(uri.getScheme()) && !("http".equals(uri.getScheme()) && loopback)) return false;
        String h = host.toLowerCase();
        return pictureHosts.stream().anyMatch(allowed -> h.equals(allowed) || h.endsWith("." + allowed));
    }

    /** Google serves its photos at 96 px by default ("=s96-c"); ask for one big enough for a sharp 256 px copy. */
    static URI sized(URI uri) {
        String s = uri.toString();
        return URI.create(s.matches(".*=s\\d+(-c)?$") ? s.replaceAll("=s\\d+(-c)?$", "=s" + SIZE + "-c") : s);
    }

    private byte[] download(URI uri) {
        try {
            HttpResponse<InputStream> response = http.send(HttpRequest.newBuilder(uri).timeout(Duration.ofSeconds(5)).GET().build(),
                    HttpResponse.BodyHandlers.ofInputStream());
            try (InputStream body = response.body()) {
                if (response.statusCode() != 200) return null;
                byte[] data = body.readNBytes(MAX_DOWNLOAD + 1);
                return data.length > MAX_DOWNLOAD ? null : data;
            }
        } catch (IOException e) {
            return null;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return null;
        }
    }

    private static String sha256(String value) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
