package pl.shopivo.shared.config;

import io.micrometer.core.instrument.Gauge;
import io.micrometer.core.instrument.MeterRegistry;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicLong;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import pl.shopivo.shared.tenancy.TenantContext;

/**
 * Platform health numbers that Actuator does not know about, for the alert rules in {@code monitoring/prometheus}.
 * Counted once a minute in the background (a scrape never touches the database) across all tenants; only counts,
 * no tenant ids or personal data. Every replica exports the same platform-wide values — alert rules use {@code max}.
 */
@Component
public class OperationalMetrics {

    private static final Logger log = LoggerFactory.getLogger(OperationalMetrics.class);

    /** Same limit as {@link SchedulingConfiguration.EventRedelivery#MAX_ATTEMPTS}. */
    private static final int EVENT_MAX_ATTEMPTS = 10;

    private final JdbcTemplate jdbc;
    private final Map<String, AtomicLong> values = new ConcurrentHashMap<>();

    public OperationalMetrics(JdbcTemplate jdbc, MeterRegistry registry) {
        this.jdbc = jdbc;
        gauge(registry, "shopivo.events.pending", "Event publications (e-mails, invoices, integrations) not processed yet and still retried");
        gauge(registry, "shopivo.events.dead", "Event publications that failed " + EVENT_MAX_ATTEMPTS + " times and are no longer retried");
        gauge(registry, "shopivo.events.oldest.pending.seconds", "Age of the oldest event publication still waiting to be processed");
        gauge(registry, "shopivo.billing.webhooks.failed", "Payment provider webhooks of the platform billing that failed in the last 7 days");
        gauge(registry, "shopivo.billing.webhooks.stuck", "Payment provider webhooks of the platform billing received over 30 minutes ago and still not processed");
        gauge(registry, "shopivo.domains.failed", "Custom store domains in status FAILED");
        gauge(registry, "shopivo.maintenance.enabled", "1 while the platform maintenance mode is on");
        gauge(registry, "shopivo.metrics.refresh.timestamp.seconds", "When these numbers were last counted successfully");
    }

    private void gauge(MeterRegistry registry, String name, String description) {
        AtomicLong value = values.computeIfAbsent(name, n -> new AtomicLong());
        Gauge.builder(name, value, AtomicLong::get).description(description).strongReference(true).register(registry);
    }

    @Scheduled(fixedDelayString = "${shopivo.metrics.refresh:PT1M}", initialDelayString = "PT10S")
    public void refresh() {
        try {
            TenantContext.runAsSystem(() -> {
                set("shopivo.events.pending", count("select count(*) from event_publication where completion_date is null and completion_attempts < ?", EVENT_MAX_ATTEMPTS));
                set("shopivo.events.dead", count("select count(*) from event_publication where completion_date is null and completion_attempts >= ?", EVENT_MAX_ATTEMPTS));
                set("shopivo.events.oldest.pending.seconds", count("""
                        select coalesce(extract(epoch from now() - min(publication_date)), 0)::bigint
                        from event_publication where completion_date is null and completion_attempts < ?""", EVENT_MAX_ATTEMPTS));
                set("shopivo.billing.webhooks.failed", count("select count(*) from webhook_events where status = 'FAILED' and received_at > now() - interval '7 days'"));
                set("shopivo.billing.webhooks.stuck", count("select count(*) from webhook_events where status = 'RECEIVED' and received_at < now() - interval '30 minutes'"));
                set("shopivo.domains.failed", count("select count(*) from store_domains where status = 'FAILED'"));
                set("shopivo.maintenance.enabled", count("select count(*) from platform_maintenance where enabled"));
            });
            set("shopivo.metrics.refresh.timestamp.seconds", System.currentTimeMillis() / 1000);
        } catch (RuntimeException e) {
            // The values stay as they were; the alert on a stale refresh timestamp reports it.
            log.warn("Operational metrics could not be refreshed: {}", e.getClass().getSimpleName());
        }
    }

    private long count(String sql, Object... args) {
        Long n = jdbc.queryForObject(sql, Long.class, args);
        return n == null ? 0 : n;
    }

    private void set(String name, long value) {
        values.get(name).set(value);
    }
}
