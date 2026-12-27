package pl.shopivo.audit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.sql.Timestamp;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.support.TransactionTemplate;
import pl.shopivo.shared.tenancy.TenantContext;
import pl.shopivo.support.ApiClient;
import pl.shopivo.support.IntegrationTest;

class AuditRetentionIT extends IntegrationTest {

    private static final String ENDPOINT = "/api/v1/admin/audit-retention";

    @Autowired
    JdbcTemplate jdbc;
    @Autowired
    TransactionTemplate tx;
    @Autowired
    AuditRetention retention;

    private UUID entry(String action, Instant at) {
        UUID id = UUID.randomUUID();
        TenantContext.runAsSystem(() -> tx.executeWithoutResult(s -> jdbc.update(
                "insert into audit_logs (id, actor_type, action, created_at) values (?, 'SYSTEM', ?, ?)", id, action, Timestamp.from(at))));
        return id;
    }

    private boolean exists(UUID id) {
        return Boolean.TRUE.equals(TenantContext.callAsSystem(() -> tx.execute(s ->
                jdbc.queryForObject("select exists(select 1 from audit_logs where id = ?)", Boolean.class, id))));
    }

    @Test
    void oldEntriesAreRemovedOnlyAfterTheAdminSetsAPeriod() {
        ApiClient admin = login("admin@shopivo.test", "Platforma!Testowa-2026");
        Instant now = Instant.now();
        UUID ancient = entry("test.retention.ancient", now.minus(800, ChronoUnit.DAYS)); // ~26 months
        UUID yearAndHalf = entry("test.retention.older", now.minus(550, ChronoUnit.DAYS)); // ~18 months
        UUID recent = entry("test.retention.recent", now.minus(30, ChronoUnit.DAYS));

        // Default: without limit, nothing is removed
        var state = admin.get(ENDPOINT).json();
        assertThat(state.get("months").isNull()).isTrue();
        assertThat(state.get("toRemove").asLong()).isZero();
        assertThat(retention.purge()).isZero();
        assertThat(exists(ancient)).isTrue();

        // Only the offered periods; anything under 12 months is refused (also by the database itself)
        assertThat(admin.put(ENDPOINT, Map.of("months", 6)).code()).isEqualTo("INVALID_RETENTION");
        assertThatThrownBy(() -> TenantContext.runAsSystem(() -> tx.executeWithoutResult(s ->
                jdbc.update("update platform_audit_retention set months = 3 where id = 1"))))
                .rootCause().hasMessageContaining("platform_audit_retention_months_check");

        // A merchant may not even read it (admin API)
        assertThat(registeredUser(uniqueEmail("merchant")).get(ENDPOINT).status()).isEqualTo(403);

        // 24 months: the 26-month-old entry goes, the rest stays
        var saved = admin.put(ENDPOINT, Map.of("months", 24));
        assertThat(saved.status()).isEqualTo(200);
        assertThat(saved.json().get("months").asInt()).isEqualTo(24);
        assertThat(saved.json().get("toRemove").asLong()).isGreaterThanOrEqualTo(1);
        assertThat(retention.purge()).isGreaterThanOrEqualTo(1);
        assertThat(exists(ancient)).isFalse();
        assertThat(exists(yearAndHalf)).isTrue();
        assertThat(exists(recent)).isTrue();

        // 12 months: the 18-month-old entry goes too; the run itself is in the log
        admin.put(ENDPOINT, Map.of("months", 12));
        assertThat(retention.purge()).isGreaterThanOrEqualTo(1);
        assertThat(exists(yearAndHalf)).isFalse();
        assertThat(exists(recent)).isTrue();
        Long purgedRuns = TenantContext.callAsSystem(() -> tx.execute(s -> jdbc.queryForObject(
                "select count(*) from audit_logs where action = 'platform.audit.purged'", Long.class)));
        assertThat(purgedRuns).isGreaterThanOrEqualTo(2);

        // The application still cannot delete entries itself
        assertThatThrownBy(() -> TenantContext.runAsSystem(() -> tx.executeWithoutResult(s ->
                jdbc.update("delete from audit_logs where id = ?", recent))))
                .rootCause().hasMessageContaining("permission denied");
        assertThat(exists(recent)).isTrue();

        // Back to without limit
        var off = admin.put(ENDPOINT, java.util.Collections.singletonMap("months", null));
        assertThat(off.status()).isEqualTo(200);
        assertThat(off.json().get("months").isNull()).isTrue();
    }
}
