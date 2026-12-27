package pl.shopivo.webhooks;

import java.net.URI;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import pl.shopivo.audit.AuditEntry;
import pl.shopivo.audit.AuditLog;
import pl.shopivo.shared.crypto.SecretEncryptor;
import pl.shopivo.shared.crypto.Tokens;
import pl.shopivo.shared.error.BusinessRuleException;
import pl.shopivo.shared.error.NotFoundException;
import pl.shopivo.shared.persistence.UuidV7;
import pl.shopivo.shared.plan.PlanFeature;
import pl.shopivo.shared.plan.PlanFeatures;
import pl.shopivo.shared.tenancy.TenantContext;
import tools.jackson.databind.json.JsonMapper;

/**
 * Webhook endpoints of a store and their deliveries. An event becomes one delivery per endpoint that listens to it;
 * a delivery is retried with growing pauses (1 min … 24 h, 8 attempts) until the endpoint answers 2xx. Bodies carry
 * ids only — no customer data leaves in a webhook.
 */
@Service
public class Webhooks {

    static final int MAX_ENDPOINTS = 10;
    static final int MAX_ATTEMPTS = 8;
    private static final long[] BACKOFF_SECONDS = {60, 300, 900, 3600, 3 * 3600, 6 * 3600, 12 * 3600, 24 * 3600};
    public static final String SECRET_PREFIX = "whsec_";

    public record Endpoint(UUID id, String url, String description, List<String> events, boolean enabled, Instant createdAt,
            String lastStatus, Instant lastAt) {
    }

    /** The signing secret comes back only on creation and rotation. */
    public record EndpointWithSecret(Endpoint endpoint, String secret) {
    }

    public record Delivery(UUID id, String eventType, String status, int attempts, Integer lastStatus, String lastError, Integer durationMs,
            Instant createdAt, Instant deliveredAt, Instant nextAttemptAt, String payload) {
    }

    public record EventType(String type, String label) {
    }

    private final JdbcTemplate jdbc;
    private final SecretEncryptor encryptor;
    private final WebhookTargets targets;
    private final WebhookSender sender;
    private final PlanFeatures planFeatures;
    private final AuditLog auditLog;
    private final JsonMapper json;

    Webhooks(JdbcTemplate jdbc, SecretEncryptor encryptor, WebhookTargets targets, WebhookSender sender, PlanFeatures planFeatures,
            AuditLog auditLog, JsonMapper json) {
        this.jdbc = jdbc;
        this.encryptor = encryptor;
        this.targets = targets;
        this.sender = sender;
        this.planFeatures = planFeatures;
        this.auditLog = auditLog;
        this.json = json;
    }

    public List<EventType> eventTypes() {
        return java.util.Arrays.stream(WebhookEvent.values()).map(e -> new EventType(e.type(), e.label())).toList();
    }

    // ------------------------------------------------------------------ endpoints

    public List<Endpoint> list() {
        return jdbc.query(ENDPOINT_SELECT + " where e.tenant_id = ? order by e.created_at", (rs, i) -> toEndpoint(rs), TenantContext.requireTenantId());
    }

    public EndpointWithSecret create(String url, String description, List<String> events, UUID actor) {
        UUID tenant = TenantContext.requireTenantId();
        planFeatures.require(tenant, PlanFeature.EXTERNAL_INTEGRATIONS);
        URI uri = targets.validate(url);
        String[] types = eventsOf(events);
        Integer count = jdbc.queryForObject("select count(*) from webhook_endpoints where tenant_id = ?", Integer.class, tenant);
        if (count != null && count >= MAX_ENDPOINTS) {
            throw new BusinessRuleException("WEBHOOK_LIMIT", "Sklep może mieć najwyżej " + MAX_ENDPOINTS + " adresów webhooków.");
        }
        UUID id = UuidV7.generate();
        String secret = SECRET_PREFIX + Tokens.newToken();
        jdbc.update(con -> {
            var ps = con.prepareStatement("insert into webhook_endpoints (id, tenant_id, url, description, events, secret_enc, created_by) values (?, ?, ?, ?, ?, ?, ?)");
            ps.setObject(1, id);
            ps.setObject(2, tenant);
            ps.setString(3, uri.toString());
            ps.setString(4, clean(description));
            ps.setArray(5, con.createArrayOf("text", types));
            ps.setString(6, encryptor.encrypt(secret, aad(id)));
            ps.setObject(7, actor);
            return ps;
        });
        auditLog.record(AuditEntry.tenant("webhook.created", tenant, "webhook", id).with(Map.of("host", uri.getHost(), "events", List.of(types))));
        return new EndpointWithSecret(get(id), secret);
    }

    public Endpoint update(UUID id, String url, String description, List<String> events, boolean enabled) {
        UUID tenant = TenantContext.requireTenantId();
        get(id);
        planFeatures.require(tenant, PlanFeature.EXTERNAL_INTEGRATIONS);
        URI uri = targets.validate(url);
        String[] types = eventsOf(events);
        jdbc.update(con -> {
            var ps = con.prepareStatement("update webhook_endpoints set url = ?, description = ?, events = ?, enabled = ?, updated_at = now() where id = ? and tenant_id = ?");
            ps.setString(1, uri.toString());
            ps.setString(2, clean(description));
            ps.setArray(3, con.createArrayOf("text", types));
            ps.setBoolean(4, enabled);
            ps.setObject(5, id);
            ps.setObject(6, tenant);
            return ps;
        });
        auditLog.record(AuditEntry.tenant("webhook.updated", tenant, "webhook", id).with(Map.of("host", uri.getHost(), "enabled", enabled)));
        return get(id);
    }

    public void delete(UUID id) {
        UUID tenant = TenantContext.requireTenantId();
        Endpoint e = get(id);
        jdbc.update("delete from webhook_endpoints where id = ? and tenant_id = ?", id, tenant);
        auditLog.record(AuditEntry.tenant("webhook.deleted", tenant, "webhook", id).with(Map.of("host", URI.create(e.url()).getHost())));
    }

    public EndpointWithSecret rotateSecret(UUID id) {
        UUID tenant = TenantContext.requireTenantId();
        get(id);
        String secret = SECRET_PREFIX + Tokens.newToken();
        jdbc.update("update webhook_endpoints set secret_enc = ?, updated_at = now() where id = ? and tenant_id = ?", encryptor.encrypt(secret, aad(id)), id, tenant);
        auditLog.record(AuditEntry.tenant("webhook.secret_rotated", tenant, "webhook", id));
        return new EndpointWithSecret(get(id), secret);
    }

    public List<Delivery> deliveries(UUID endpointId) {
        get(endpointId);
        return jdbc.query(DELIVERY_SELECT + " where tenant_id = ? and endpoint_id = ? order by created_at desc, id desc limit 50",
                (rs, i) -> toDelivery(rs), TenantContext.requireTenantId(), endpointId);
    }

    // ------------------------------------------------------------------ events and deliveries

    /** A test event ("ping") sent at once; the answer is in the returned delivery. */
    public Delivery ping(UUID endpointId) {
        UUID tenant = TenantContext.requireTenantId();
        planFeatures.require(tenant, PlanFeature.EXTERNAL_INTEGRATIONS);
        get(endpointId);
        UUID delivery = insertDelivery(tenant, endpointId, "ping", Map.of("message", "Test webhooka z panelu Shopivo."));
        attempt(delivery);
        return delivery(delivery);
    }

    /** Sends a failed or waiting delivery again now. */
    public Delivery retry(UUID deliveryId) {
        UUID tenant = TenantContext.requireTenantId();
        delivery(deliveryId);
        jdbc.update("update webhook_deliveries set status = 'PENDING', next_attempt_at = now() where id = ? and tenant_id = ? and status <> 'DELIVERED'",
                deliveryId, tenant);
        attempt(deliveryId);
        return delivery(deliveryId);
    }

    /** One delivery for every enabled endpoint of the current store listening to the event. Returns how many. */
    public int enqueue(WebhookEvent event, Map<String, Object> data) {
        UUID tenant = TenantContext.requireTenantId();
        if (!planFeatures.enabled(tenant, PlanFeature.EXTERNAL_INTEGRATIONS)) return 0;
        List<UUID> endpoints = jdbc.queryForList("select id from webhook_endpoints where tenant_id = ? and enabled and ? = any(events)",
                UUID.class, tenant, event.type());
        String eventId = UuidV7.generate().toString();
        for (UUID endpoint : endpoints) insertDelivery(tenant, endpoint, event.type(), data, eventId);
        return endpoints.size();
    }

    /**
     * Sends what is due, across stores (scheduled job). Due rows are claimed first (pushed 5 minutes ahead, skipping
     * rows another instance holds), then sent one by one outside any transaction.
     */
    public int deliverDue(int limit) {
        List<Map<String, Object>> claimed = TenantContext.callAsSystem(() -> jdbc.queryForList("""
                with due as (select id from webhook_deliveries where status = 'PENDING' and next_attempt_at <= now()
                             order by next_attempt_at limit ? for update skip locked)
                update webhook_deliveries d set next_attempt_at = now() + interval '5 minutes' from due where d.id = due.id
                returning d.id, d.tenant_id""", limit));
        for (Map<String, Object> row : claimed) {
            TenantContext.runInTenant((UUID) row.get("tenant_id"), () -> attempt((UUID) row.get("id")));
        }
        return claimed.size();
    }

    /** Deliveries older than 30 days go (the log is for troubleshooting, not an archive). */
    public int purgeOld() {
        return TenantContext.callAsSystem(() -> jdbc.update("delete from webhook_deliveries where created_at < now() - interval '30 days'"));
    }

    private void attempt(UUID deliveryId) {
        UUID tenant = TenantContext.requireTenantId();
        Map<String, Object> row = jdbc.queryForList("""
                select d.event_type, d.payload, d.attempts, e.id as endpoint_id, e.url, e.secret_enc, e.enabled
                from webhook_deliveries d join webhook_endpoints e on e.id = d.endpoint_id
                where d.id = ? and d.tenant_id = ? and d.status = 'PENDING'""", deliveryId, tenant).stream().findFirst().orElse(null);
        if (row == null) return;
        int attempts = ((Number) row.get("attempts")).intValue() + 1;
        WebhookSender.Result result;
        if (!(Boolean) row.get("enabled")) {
            result = new WebhookSender.Result(null, "Adres webhooka jest wyłączony.", 0);
            attempts = MAX_ATTEMPTS;
        } else {
            URI uri = URI.create((String) row.get("url"));
            try {
                targets.checkBeforeSending(uri);
                String secret = encryptor.decrypt((String) row.get("secret_enc"), aad((UUID) row.get("endpoint_id")));
                result = sender.send(uri, deliveryId.toString(), (String) row.get("event_type"), (String) row.get("payload"), secret,
                        Instant.now().getEpochSecond());
            } catch (BusinessRuleException e) {
                result = new WebhookSender.Result(null, e.getMessage(), 0);
            }
        }
        if (result.ok()) {
            jdbc.update("update webhook_deliveries set status = 'DELIVERED', attempts = ?, last_status = ?, last_error = null, duration_ms = ?, delivered_at = now() where id = ?",
                    attempts, result.status(), result.durationMs(), deliveryId);
        } else if (attempts >= MAX_ATTEMPTS) {
            jdbc.update("update webhook_deliveries set status = 'FAILED', attempts = ?, last_status = ?, last_error = ?, duration_ms = ? where id = ?",
                    attempts, result.status(), cut(result.error()), result.durationMs(), deliveryId);
        } else {
            jdbc.update("update webhook_deliveries set attempts = ?, last_status = ?, last_error = ?, duration_ms = ?, next_attempt_at = ? where id = ?",
                    attempts, result.status(), cut(result.error()), result.durationMs(),
                    Timestamp.from(Instant.now().plusSeconds(BACKOFF_SECONDS[attempts - 1])), deliveryId);
        }
    }

    private UUID insertDelivery(UUID tenant, UUID endpoint, String type, Map<String, Object> data) {
        return insertDelivery(tenant, endpoint, type, data, UuidV7.generate().toString());
    }

    private UUID insertDelivery(UUID tenant, UUID endpoint, String type, Map<String, Object> data, String eventId) {
        UUID id = UuidV7.generate();
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("id", eventId);
        body.put("type", type);
        body.put("createdAt", Instant.now().toString());
        body.put("storeId", tenant.toString());
        body.put("data", data);
        jdbc.update("insert into webhook_deliveries (id, tenant_id, endpoint_id, event_type, payload) values (?, ?, ?, ?, ?)",
                id, tenant, endpoint, type, json.writeValueAsString(body));
        return id;
    }

    // ------------------------------------------------------------------ helpers

    private Endpoint get(UUID id) {
        return jdbc.query(ENDPOINT_SELECT + " where e.id = ? and e.tenant_id = ?", (rs, i) -> toEndpoint(rs), id, TenantContext.requireTenantId())
                .stream().findFirst().orElseThrow(() -> new NotFoundException("Nie znaleziono webhooka."));
    }

    private Delivery delivery(UUID id) {
        return jdbc.query(DELIVERY_SELECT + " where id = ? and tenant_id = ?", (rs, i) -> toDelivery(rs), id, TenantContext.requireTenantId())
                .stream().findFirst().orElseThrow(() -> new NotFoundException("Nie znaleziono wysyłki webhooka."));
    }

    private static String[] eventsOf(List<String> events) {
        Set<String> out = new LinkedHashSet<>();
        for (String e : events == null ? List.<String>of() : events) {
            out.add(WebhookEvent.ofType(e).orElseThrow(() -> new BusinessRuleException("WEBHOOK_EVENTS", "Nieznane zdarzenie: " + e + ".")).type());
        }
        if (out.isEmpty()) throw new BusinessRuleException("WEBHOOK_EVENTS", "Wybierz co najmniej jedno zdarzenie.");
        return out.toArray(String[]::new);
    }

    private static String aad(UUID endpointId) {
        return "webhook:" + endpointId;
    }

    private static String clean(String s) {
        if (s == null || s.isBlank()) return null;
        String t = s.trim();
        return t.length() > 120 ? t.substring(0, 120) : t;
    }

    private static String cut(String s) {
        return s == null ? null : s.length() > 300 ? s.substring(0, 300) : s;
    }

    private static final String ENDPOINT_SELECT = """
            select e.id, e.url, e.description, e.events, e.enabled, e.created_at,
                   (select d.status from webhook_deliveries d where d.endpoint_id = e.id order by d.created_at desc limit 1) as last_status,
                   (select d.created_at from webhook_deliveries d where d.endpoint_id = e.id order by d.created_at desc limit 1) as last_at
            from webhook_endpoints e""";

    private static final String DELIVERY_SELECT = """
            select id, event_type, status, attempts, last_status, last_error, duration_ms, created_at, delivered_at, next_attempt_at, payload
            from webhook_deliveries""";

    private static Endpoint toEndpoint(ResultSet rs) throws SQLException {
        List<String> events = new ArrayList<>();
        for (Object o : (Object[]) rs.getArray("events").getArray()) events.add(String.valueOf(o));
        return new Endpoint(rs.getObject("id", UUID.class), rs.getString("url"), rs.getString("description"), events, rs.getBoolean("enabled"),
                instant(rs.getTimestamp("created_at")), rs.getString("last_status"), instant(rs.getTimestamp("last_at")));
    }

    private static Delivery toDelivery(ResultSet rs) throws SQLException {
        return new Delivery(rs.getObject("id", UUID.class), rs.getString("event_type"), rs.getString("status"), rs.getInt("attempts"),
                (Integer) rs.getObject("last_status"), rs.getString("last_error"), (Integer) rs.getObject("duration_ms"),
                instant(rs.getTimestamp("created_at")), instant(rs.getTimestamp("delivered_at")),
                "PENDING".equals(rs.getString("status")) ? instant(rs.getTimestamp("next_attempt_at")) : null, rs.getString("payload"));
    }

    private static Instant instant(Timestamp t) {
        return t == null ? null : t.toInstant();
    }
}
