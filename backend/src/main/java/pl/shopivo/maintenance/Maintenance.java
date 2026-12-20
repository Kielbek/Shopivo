package pl.shopivo.maintenance;

import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;
import pl.shopivo.audit.AuditEntry;
import pl.shopivo.audit.AuditLog;
import pl.shopivo.shared.error.BusinessRuleException;
import pl.shopivo.shared.tenancy.TenantContext;

/**
 * The platform's maintenance mode. Read on every write request, so the state is kept in memory for a few seconds:
 * another instance of the backend sees a change within {@link #CACHE_MILLIS}.
 */
@Service
public class Maintenance {

    /** {@code until}: when the work is planned to end (shown to people), or null when unknown. */
    public record State(boolean enabled, String message, Instant until, Instant updatedAt) {
    }

    static final long CACHE_MILLIS = 5_000;
    private static final ZoneId ZONE = ZoneId.of("Europe/Warsaw");

    private record Cached(State state, long at) {
    }

    private final JdbcTemplate jdbc;
    private final TransactionTemplate tx;
    private final AuditLog auditLog;
    private volatile Cached cached;

    Maintenance(JdbcTemplate jdbc, TransactionTemplate tx, AuditLog auditLog) {
        this.jdbc = jdbc;
        this.tx = tx;
        this.auditLog = auditLog;
    }

    public State state() {
        Cached c = cached;
        if (c != null && System.currentTimeMillis() - c.at() < CACHE_MILLIS) return c.state();
        // a platform table without row-level security: readable in any context
        State s = jdbc.query("select enabled, message, until, updated_at from platform_maintenance where id = 1", (rs, i) -> {
            Timestamp until = rs.getTimestamp("until");
            return new State(rs.getBoolean("enabled"), rs.getString("message"), until == null ? null : until.toInstant(),
                    rs.getTimestamp("updated_at").toInstant());
        }).stream().findFirst().orElse(new State(false, null, null, null));
        cached = new Cached(s, System.currentTimeMillis());
        return s;
    }

    public boolean enabled() {
        return state().enabled();
    }

    /** Turns maintenance on or off; the message and the planned end are kept only while it is on. */
    public State save(boolean enabled, String message, Instant until, UUID actor) {
        String text = message == null || message.isBlank() ? null : message.strip();
        if (text != null && text.length() > 300) throw new BusinessRuleException("MESSAGE_TOO_LONG", "Komunikat może mieć najwyżej 300 znaków.");
        if (enabled && until != null && (until.isBefore(Instant.now()) || until.isAfter(Instant.now().plus(Duration.ofDays(30))))) {
            throw new BusinessRuleException("INVALID_UNTIL", "Planowany koniec musi być w ciągu najbliższych 30 dni.");
        }
        TenantContext.runAsSystem(() -> tx.executeWithoutResult(s -> {
            jdbc.update("update platform_maintenance set enabled = ?, message = ?, until = ?, updated_by = ?, updated_at = now() where id = 1",
                    enabled, enabled ? text : null, enabled && until != null ? Timestamp.from(until) : null, actor);
            Map<String, Object> details = new HashMap<>();
            if (enabled && until != null) details.put("until", until.toString());
            auditLog.record(AuditEntry.platform(enabled ? "platform.maintenance.enabled" : "platform.maintenance.disabled", "platform", "maintenance")
                    .with(details));
        }));
        cached = null;
        return state();
    }

    /** What a refused request says: when to try again, if the end is planned. */
    String refusal(State s) {
        if (s.until() != null && s.until().isAfter(Instant.now())) {
            return "Trwają prace serwisowe. Zmiany i zamówienia są chwilowo wstrzymane — spróbuj ponownie po "
                    + DateTimeFormatter.ofPattern("HH:mm").withZone(ZONE).format(s.until()) + ".";
        }
        return "Trwają prace serwisowe. Zmiany i zamówienia są chwilowo wstrzymane — spróbuj ponownie za kilka minut.";
    }

    /** Seconds for {@code Retry-After}: until the planned end (at least a minute), otherwise five minutes. */
    long retryAfterSeconds(State s) {
        if (s.until() == null) return 300;
        return Math.max(60, Duration.between(Instant.now(), s.until()).toSeconds());
    }
}
