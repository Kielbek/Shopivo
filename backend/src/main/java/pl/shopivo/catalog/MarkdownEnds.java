package pl.shopivo.catalog;

import java.time.Instant;
import java.util.UUID;
import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import pl.shopivo.shared.tenancy.TenantContext;

/** Every minute: markdowns whose end has passed go back to the price from before them. */
@Component
class MarkdownEnds {

    private final JdbcTemplate jdbc;
    private final BulkEdits edits;

    MarkdownEnds(JdbcTemplate jdbc, BulkEdits edits) {
        this.jdbc = jdbc;
        this.edits = edits;
    }

    private record Due(UUID tenant, UUID variant) {
    }

    @Scheduled(cron = "0 * * * * *")
    @SchedulerLock(name = "catalog.markdown.end", lockAtMostFor = "PT5M")
    public void run() {
        runOnce(Instant.now());
    }

    void runOnce(Instant now) {
        var due = TenantContext.callAsSystem(() -> jdbc.query(
                "select tenant_id, variant_id from variant_markdowns where ends_at <= ? order by ends_at limit 500",
                (rs, n) -> new Due(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class)), java.sql.Timestamp.from(now)));
        for (Due d : due) TenantContext.runInTenant(d.tenant(), () -> edits.restore(d.tenant(), d.variant(), now, true));
    }
}
