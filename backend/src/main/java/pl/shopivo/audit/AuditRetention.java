package pl.shopivo.audit;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;
import pl.shopivo.shared.error.BusinessRuleException;
import pl.shopivo.shared.tenancy.TenantContext;

/**
 * How long the audit log is kept. Without a period (the default) nothing is removed; with one, a nightly job deletes
 * older entries in batches through the database function {@code purge_audit_logs}: the application itself has no
 * DELETE on the table.
 */
@Service
public class AuditRetention {

    private static final Logger log = LoggerFactory.getLogger(AuditRetention.class);
    /** Choices offered in the admin panel; the database also refuses anything under 12 months. */
    public static final Set<Integer> PERIODS = Set.of(12, 24, 36, 60, 120);
    private static final int BATCH = 5_000;
    private static final int MAX_BATCHES = 200;

    /** {@code months} null = without limit; {@code toRemove}: entries already older than the period. */
    public record State(Integer months, Instant updatedAt, Instant oldestEntryAt, long toRemove) {
    }

    private final JdbcTemplate jdbc;
    private final TransactionTemplate tx;
    private final AuditLog auditLog;

    AuditRetention(JdbcTemplate jdbc, TransactionTemplate tx, AuditLog auditLog) {
        this.jdbc = jdbc;
        this.tx = tx;
        this.auditLog = auditLog;
    }

    public State state() {
        return TenantContext.callAsSystem(() -> tx.execute(s -> {
            var row = jdbc.queryForMap("select months, updated_at from platform_audit_retention where id = 1");
            Integer months = (Integer) row.get("months");
            Timestamp oldest = jdbc.queryForObject("select min(created_at) from audit_logs", Timestamp.class);
            long toRemove = months == null ? 0 : jdbc.queryForObject(
                    "select count(*) from audit_logs where created_at < now() - make_interval(months => ?)", Long.class, months);
            return new State(months, ((Timestamp) row.get("updated_at")).toInstant(), oldest == null ? null : oldest.toInstant(), toRemove);
        }));
    }

    public State save(Integer months, UUID actor) {
        if (months != null && !PERIODS.contains(months)) {
            throw new BusinessRuleException("INVALID_RETENTION", "Wybierz 12, 24, 36, 60 lub 120 miesięcy albo „bez limitu”.");
        }
        TenantContext.runAsSystem(() -> tx.executeWithoutResult(s -> {
            jdbc.update("update platform_audit_retention set months = ?, updated_by = ?, updated_at = now() where id = 1", months, actor);
            auditLog.record(AuditEntry.platform("platform.audit.retention.changed", "platform", "audit-retention")
                    .with(Map.of("months", months == null ? "none" : months)));
        }));
        return state();
    }

    @Scheduled(cron = "${shopivo.audit.retention-cron:0 53 3 * * *}")
    @SchedulerLock(name = "audit.retention", lockAtMostFor = "PT30M")
    public void nightly() {
        purge();
    }

    /** Removes entries older than the period, oldest first, in batches of {@value #BATCH}; returns how many. */
    public int purge() {
        int total = 0;
        for (int i = 0; i < MAX_BATCHES; i++) {
            Integer removed = TenantContext.callAsSystem(() -> tx.execute(s ->
                    jdbc.queryForObject("select purge_audit_logs(?)", Integer.class, BATCH)));
            total += removed == null ? 0 : removed;
            if (removed == null || removed < BATCH) break;
        }
        if (total > 0) {
            int count = total;
            TenantContext.runAsSystem(() -> tx.executeWithoutResult(s ->
                    auditLog.recordSystem(AuditEntry.platform("platform.audit.purged", "platform", "audit-retention")
                            .with(Map.of("removed", count)))));
            log.info("Audit retention removed {} entries", total);
        }
        return total;
    }
}
