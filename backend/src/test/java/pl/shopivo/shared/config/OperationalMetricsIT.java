package pl.shopivo.shared.config;

import static org.assertj.core.api.Assertions.assertThat;

import io.micrometer.core.instrument.MeterRegistry;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import pl.shopivo.support.ApiClient;
import pl.shopivo.support.IntegrationTest;

/** The numbers behind the alert rules in monitoring/prometheus count real rows, not cached guesses. */
class OperationalMetricsIT extends IntegrationTest {

    @Autowired
    OperationalMetrics metrics;
    @Autowired
    MeterRegistry registry;
    @Autowired
    JdbcTemplate jdbc;

    private double gauge(String name) {
        return registry.get(name).gauge().value();
    }

    @Test
    void countsMaintenanceAndEventsThatAreNoLongerRetried() throws Exception {
        UUID dead = UUID.randomUUID();
        ApiClient admin = login("admin@shopivo.test", "Platforma!Testowa-2026");
        try {
            metrics.refresh();
            double before = gauge("shopivo.events.dead");
            assertThat(gauge("shopivo.maintenance.enabled")).isZero();
            assertThat(gauge("shopivo.metrics.refresh.timestamp.seconds")).isGreaterThan(0);

            // An e-mail that failed 10 times (e.g. SMTP down for over a day)
            jdbc.update("""
                    insert into event_publication (id, listener_id, event_type, serialized_event, publication_date, status, completion_attempts)
                    values (?, 'test.listener', 'test.Event', '{}', now() - interval '2 days', 'FAILED', 10)""", dead);
            assertThat(admin.put("/api/v1/admin/maintenance", Map.of("enabled", true)).status()).isEqualTo(200);

            metrics.refresh();
            assertThat(gauge("shopivo.events.dead")).isEqualTo(before + 1);
            assertThat(gauge("shopivo.maintenance.enabled")).isEqualTo(1);
        } finally {
            jdbc.update("delete from event_publication where id = ?", dead);
            admin.put("/api/v1/admin/maintenance", Map.of("enabled", false));
        }
    }
}
