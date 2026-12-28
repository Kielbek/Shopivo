package pl.shopivo.admin;

import java.lang.management.ManagementFactory;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import org.springframework.data.redis.core.RedisCallback;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;
import pl.shopivo.shared.tenancy.TenantContext;

/**
 * "Stan systemu" for platform staff: whether the database and Redis answer, and how the background work is doing
 * (events waiting for their listeners, payment notifications, merchant webhooks, newsletters, invoices). Read-only;
 * only counts and dates, never payloads or personal data.
 */
@RestController
class SystemStatus {

    enum Level { OK, WARN, DOWN }

    record Service(String key, String label, Level level, Long latencyMs, String detail) {
    }

    record Queue(String key, String label, Level level, long pending, long failed24h, Instant oldestPending) {
    }

    record Report(Instant checkedAt, long uptimeSeconds, Level overall, List<Service> services, List<Queue> queues) {
    }

    /** Work waiting longer than this is reported as delayed. */
    static final Duration STALE = Duration.ofHours(1);

    private final JdbcTemplate jdbc;
    private final StringRedisTemplate redis;

    SystemStatus(JdbcTemplate jdbc, StringRedisTemplate redis) {
        this.jdbc = jdbc;
        this.redis = redis;
    }

    @GetMapping("/api/v1/admin/system-status")
    ResponseEntity<Report> status() {
        List<Service> services = List.of(database(), redis());
        List<Queue> queues = TenantContext.callAsSystem(this::queues);
        Level overall = services.stream().anyMatch(s -> s.level() == Level.DOWN) ? Level.DOWN
                : services.stream().anyMatch(s -> s.level() != Level.OK) || queues.stream().anyMatch(q -> q.level() != Level.OK) ? Level.WARN
                : Level.OK;
        long uptime = ManagementFactory.getRuntimeMXBean().getUptime() / 1000;
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(new Report(Instant.now(), uptime, overall, services, queues));
    }

    private Service database() {
        long start = System.nanoTime();
        try {
            jdbc.queryForObject("select 1", Integer.class);
            return new Service("database", "Baza danych", Level.OK, (System.nanoTime() - start) / 1_000_000, null);
        } catch (RuntimeException e) {
            return new Service("database", "Baza danych", Level.DOWN, null, "Brak odpowiedzi");
        }
    }

    private Service redis() {
        long start = System.nanoTime();
        try {
            String pong = redis.execute((RedisCallback<String>) c -> c.ping());
            long ms = (System.nanoTime() - start) / 1_000_000;
            return "PONG".equalsIgnoreCase(Objects.toString(pong, ""))
                    ? new Service("redis", "Redis (limity żądań, pamięć podręczna)", Level.OK, ms, null)
                    : new Service("redis", "Redis (limity żądań, pamięć podręczna)", Level.WARN, ms, "Nietypowa odpowiedź");
        } catch (RuntimeException e) {
            // Rate limits fail open without Redis, so the shop keeps working; staff should still know.
            return new Service("redis", "Redis (limity żądań, pamięć podręczna)", Level.DOWN, null, "Brak połączenia — limity żądań są wyłączone");
        }
    }

    private List<Queue> queues() {
        List<Queue> out = new ArrayList<>();
        out.add(queue("events", "Zadania w tle (e-maile, faktury, integracje)",
                "select count(*) from event_publication where completion_date is null",
                "select min(publication_date) from event_publication where completion_date is null",
                "select count(*) from event_publication where status = 'FAILED' and publication_date > now() - interval '24 hours'"));
        out.add(queue("payment-notifications", "Powiadomienia od operatorów płatności",
                "select count(*) from webhook_events where status = 'RECEIVED'",
                "select min(received_at) from webhook_events where status = 'RECEIVED'",
                "select count(*) from webhook_events where status = 'FAILED' and received_at > now() - interval '24 hours'"));
        out.add(queue("merchant-webhooks", "Webhooki sprzedawców",
                "select count(*) from webhook_deliveries where status = 'PENDING'",
                "select min(created_at) from webhook_deliveries where status = 'PENDING'",
                "select count(*) from webhook_deliveries where status = 'FAILED' and created_at > now() - interval '24 hours'"));
        out.add(queue("newsletters", "Wysyłka newsletterów",
                "select count(*) from newsletter_deliveries where status = 'PENDING'",
                "select min(c.sending_at) from newsletter_campaigns c where c.status = 'SENDING'",
                "select count(*) from newsletter_deliveries d join newsletter_campaigns c on c.id = d.campaign_id"
                        + " where d.status = 'FAILED' and c.sending_at > now() - interval '24 hours'"));
        out.add(queue("order-invoices", "Faktury do zamówień (Fakturownia sklepów)",
                null, null,
                "select count(*) from order_invoices where status = 'FAILED' and updated_at > now() - interval '24 hours'"));
        out.add(queue("subscription-invoices", "Faktury za subskrypcje",
                "select count(*) from subscription_invoices where status = 'PENDING'",
                "select min(updated_at) from subscription_invoices where status = 'PENDING'",
                "select count(*) from subscription_invoices where status = 'FAILED' and updated_at > now() - interval '24 hours'"));
        return out;
    }

    private Queue queue(String key, String label, String pendingSql, String oldestSql, String failedSql) {
        long pending = pendingSql == null ? 0 : count(pendingSql);
        Timestamp oldest = oldestSql == null ? null : jdbc.queryForObject(oldestSql, Timestamp.class);
        long failed = count(failedSql);
        Instant oldestAt = oldest == null ? null : oldest.toInstant();
        boolean stale = oldestAt != null && oldestAt.isBefore(Instant.now().minus(STALE));
        return new Queue(key, label, failed > 0 || stale ? Level.WARN : Level.OK, pending, failed, oldestAt);
    }

    private long count(String sql) {
        Long n = jdbc.queryForObject(sql, Long.class);
        return n == null ? 0 : n;
    }
}
