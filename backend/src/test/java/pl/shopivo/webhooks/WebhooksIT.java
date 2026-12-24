package pl.shopivo.webhooks;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;

import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import pl.shopivo.shared.tenancy.TenantContext;
import pl.shopivo.support.ApiClient;
import pl.shopivo.support.IntegrationTest;
import tools.jackson.databind.JsonNode;

/**
 * Webhooks: the merchant adds an address and gets the secret once; a test event and a paid order arrive signed with
 * it, carrying ids only; a failing receiver is retried later and can be retried by hand; keys cannot touch webhooks.
 */
class WebhooksIT extends IntegrationTest {

    @Autowired
    private Webhooks webhooks;

    @Autowired
    private JdbcTemplate jdbc;

    private HttpServer server;
    private final List<Map<String, String>> received = new CopyOnWriteArrayList<>();
    private final AtomicInteger answer = new AtomicInteger(200);

    @BeforeEach
    void receiver() throws Exception {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/hook", exchange -> {
            String body = new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
            received.add(Map.of("body", body, "event", exchange.getRequestHeaders().getFirst("Shopivo-Event"),
                    "signature", exchange.getRequestHeaders().getFirst("Shopivo-Signature"),
                    "delivery", exchange.getRequestHeaders().getFirst("Shopivo-Delivery")));
            exchange.sendResponseHeaders(answer.get(), -1);
            exchange.close();
        });
        server.start();
    }

    @AfterEach
    void stop() {
        server.stop(0);
    }

    private String url() {
        return "http://127.0.0.1:" + server.getAddress().getPort() + "/hook";
    }

    private static String base(String t) {
        return "/api/v1/tenants/" + t;
    }

    @Test
    void signedEventsWithRetries() throws Exception {
        ApiClient owner = registeredUser(uniqueEmail("webhooki"));
        String t = createStore(owner, "Sklep z webhookami", uniqueSlug("wh"));

        // Adding: a known event, an address; the secret comes back once
        assertThat(owner.post(base(t) + "/webhooks", Map.of("url", url(), "events", List.of("order.deleted"))).code()).isEqualTo("WEBHOOK_EVENTS");
        assertThat(owner.post(base(t) + "/webhooks", Map.of("url", "ftp://x", "events", List.of("order.paid"))).code()).isEqualTo("WEBHOOK_URL");
        var created = owner.post(base(t) + "/webhooks", Map.of("url", url(), "description", "ERP", "events", List.of("order.paid", "order.created")));
        assertThat(created.status()).as(created.body()).isEqualTo(201);
        String secret = created.json().get("secret").asString();
        String id = created.json().get("endpoint").get("id").asString();
        assertThat(secret).startsWith("whsec_");
        assertThat(owner.get(base(t) + "/webhooks").body()).doesNotContain(secret).contains("ERP");

        // Test event: delivered at once, signed with the secret
        JsonNode ping = owner.post(base(t) + "/webhooks/" + id + "/test", Map.of()).json();
        assertThat(ping.get("status").asString()).isEqualTo("DELIVERED");
        assertThat(ping.get("lastStatus").asInt()).isEqualTo(200);
        Map<String, String> first = received.get(0);
        assertThat(first.get("event")).isEqualTo("ping");
        long ts = Long.parseLong(first.get("signature").replaceAll("^t=(\\d+),.*$", "$1"));
        assertThat(first.get("signature")).isEqualTo(WebhookSender.signature(secret, ts, first.get("body")));
        assertThat(first.get("delivery")).isEqualTo(ping.get("id").asString());

        // A paid order: order.created and order.paid, with the order's id and number only
        String variant = owner.post(base(t) + "/products", Map.of("name", "Kubek", "status", "ACTIVE", "version", 0, "variants", List.of(Map.of(
                "optionValues", Map.of(), "priceMinor", 3000, "trackInventory", false, "allowBackorder", false, "initialStock", 0))))
                .json().get("variants").get(0).get("id").asString();
        String ship = owner.post(base(t) + "/shipping-methods", Map.of("name", "Kurier", "type", "COURIER", "priceMinor", 1000, "active", true, "version", 0))
                .json().get("id").asString();
        String buyer = uniqueEmail("kupujaca");
        var order = owner.post(base(t) + "/orders", Map.of("lines", List.of(Map.of("variantId", variant, "quantity", 1)),
                "customer", Map.of("email", buyer, "firstName", "Ola", "lastName", "Nowak", "paymentMethod", "MANUAL", "termsAccepted", false,
                        "marketingConsent", false, "shippingMethodId", ship,
                        "shippingAddress", Map.of("name", "Ola Nowak", "line1", "ul. Polna 2", "postalCode", "00-001", "city", "Warszawa", "countryCode", "PL"))));
        assertThat(order.status()).as(order.body()).isEqualTo(201);
        String orderId = order.json().get("id").asString();
        owner.post(base(t) + "/orders/" + orderId + "/paid", Map.of("version", order.json().get("version").asLong()));
        await().atMost(Duration.ofSeconds(10)).until(() -> {
            webhooks.deliverDue(50);
            return received.stream().filter(r -> "order.paid".equals(r.get("event"))).count() == 1
                    && received.stream().anyMatch(r -> "order.created".equals(r.get("event")));
        });
        JsonNode paid = jsonMapper.readTree(received.stream().filter(r -> "order.paid".equals(r.get("event"))).findFirst().orElseThrow().get("body"));
        assertThat(paid.get("type").asString()).isEqualTo("order.paid");
        assertThat(paid.get("storeId").asString()).isEqualTo(t);
        assertThat(paid.get("data").get("orderId").asString()).isEqualTo(orderId);
        assertThat(paid.get("data").get("number").asLong()).isPositive();
        assertThat(paid.toString()).doesNotContain(buyer).doesNotContain("Nowak");

        // A failing receiver: kept for a later attempt with the reason; a manual retry once it works again
        answer.set(500);
        JsonNode failed = owner.post(base(t) + "/webhooks/" + id + "/test", Map.of()).json();
        assertThat(failed.get("status").asString()).isEqualTo("PENDING");
        assertThat(failed.get("attempts").asInt()).isEqualTo(1);
        assertThat(failed.get("lastError").asString()).contains("500");
        assertThat(failed.get("nextAttemptAt").isNull()).isFalse();
        assertThat(webhooks.deliverDue(50)).isZero(); // not due yet
        answer.set(204);
        JsonNode retried = owner.post(base(t) + "/webhooks/deliveries/" + failed.get("id").asString() + "/retry", Map.of()).json();
        assertThat(retried.get("status").asString()).isEqualTo("DELIVERED");
        assertThat(retried.get("attempts").asInt()).isEqualTo(2);
        assertThat(owner.get(base(t) + "/webhooks/" + id + "/deliveries").json().size()).isGreaterThanOrEqualTo(4);

        // Eight failures and it stops
        answer.set(500);
        JsonNode gaveUp = owner.post(base(t) + "/webhooks/" + id + "/test", Map.of()).json();
        String gaveUpId = gaveUp.get("id").asString();
        for (int i = 0; i < 7; i++) {
            TenantContext.runInTenant(UUID.fromString(t), () -> jdbc.update("update webhook_deliveries set next_attempt_at = now() - interval '1 second' where id = ?::uuid", gaveUpId));
            webhooks.deliverDue(50);
        }
        String status = TenantContext.callInTenant(UUID.fromString(t), () -> jdbc.queryForObject("select status from webhook_deliveries where id = ?::uuid", String.class, gaveUpId));
        assertThat(status).isEqualTo("FAILED");

        // Disabled: no new deliveries; another store sees nothing; an API key cannot reach webhooks
        owner.put(base(t) + "/webhooks/" + id, Map.of("url", url(), "events", List.of("order.paid"), "enabled", false));
        assertThat(TenantContext.callInTenant(UUID.fromString(t), () -> webhooks.enqueue(WebhookEvent.ORDER_PAID, Map.of("orderId", orderId)))).isZero();
        ApiClient other = registeredUser(uniqueEmail("webhooki-inny"));
        createStore(other, "Inny", uniqueSlug("wh-inny"));
        assertThat(other.get(base(t) + "/webhooks").status()).isEqualTo(404);
        String key = owner.post(base(t) + "/api-keys", Map.of("name", "ERP", "scopes", List.of("ORDERS_READ"))).json().get("token").asString();
        var viaKey = mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get(base(t) + "/webhooks")
                .header("Authorization", "Bearer " + key)).andReturn().getResponse();
        assertThat(viaKey.getStatus()).isEqualTo(403);

        // Rotation: a new secret, the old one no longer signs
        String rotated = owner.post(base(t) + "/webhooks/" + id + "/rotate-secret", Map.of()).json().get("secret").asString();
        assertThat(rotated).startsWith("whsec_").isNotEqualTo(secret);
        assertThat(owner.delete(base(t) + "/webhooks/" + id).status()).isEqualTo(204);
        assertThat(owner.get(base(t) + "/webhooks").json().size()).isZero();
    }
}
