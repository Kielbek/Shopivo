package pl.shopivo.storepayments;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import pl.shopivo.shared.tenancy.TenantContext;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletResponse;
import pl.shopivo.support.ApiClient;
import pl.shopivo.support.IntegrationTest;
import tools.jackson.databind.JsonNode;

/** Refunds of online payments sent through the operator from the panel (the dev/test simulator accepts them). */
class RefundsIT extends IntegrationTest {

    static final String SECRET = "sekret-sprzedawcy-123";

    private static String base(String t) {
        return "/api/v1/tenants/" + t;
    }

    record Res(int status, JsonNode json, String body) {
        String code() {
            return json != null && json.has("code") ? json.get("code").asString() : null;
        }
    }

    private Res sf(String method, String host, String path, Map<String, String> headers, Object body) throws Exception {
        var b = (method.equals("GET") ? get("/api/v1/storefront" + path) : post("/api/v1/storefront" + path)).header("Host", host);
        headers.forEach(b::header);
        if (body != null) b.contentType(MediaType.APPLICATION_JSON).content(jsonMapper.writeValueAsString(body));
        MockHttpServletResponse r = mvc.perform(b.with(req -> {
            req.setRemoteAddr("198.19.0." + (int) (Math.random() * 250 + 1));
            return req;
        })).andReturn().getResponse();
        String content = r.getContentAsString(java.nio.charset.StandardCharsets.UTF_8);
        return new Res(r.getStatus(), content.isBlank() || !content.startsWith("{") ? null : jsonMapper.readTree(content), content);
    }

    /** Signs like the operator would (the dev/test simulator uses HMAC-SHA256 over the body). */
    private static String sign(String body, String secret) throws Exception {
        javax.crypto.Mac mac = javax.crypto.Mac.getInstance("HmacSHA256");
        mac.init(new javax.crypto.spec.SecretKeySpec(secret.getBytes(java.nio.charset.StandardCharsets.UTF_8), "HmacSHA256"));
        return java.util.HexFormat.of().formatHex(mac.doFinal(body.getBytes(java.nio.charset.StandardCharsets.UTF_8)));
    }

    private int notify(String tenant, String provider, Map<String, Object> payload, String secret) throws Exception {
        String body = jsonMapper.writeValueAsString(payload);
        return mvc.perform(post("/api/v1/webhooks/store-payments/" + tenant + "/" + provider).contentType(MediaType.APPLICATION_JSON)
                .content(body).header("X-Fake-Signature", sign(body, secret))).andReturn().getResponse().getStatus();
    }

    record Shop(ApiClient owner, String tenant, String host, String variant) {
    }

    private Shop shop(String prefix) {
        ApiClient owner = registeredUser(uniqueEmail(prefix));
        String slug = uniqueSlug(prefix);
        String t = createStore(owner, "Sklep Płatności", slug);
        Map<String, Object> v = new HashMap<>(Map.of("optionValues", Map.of(), "sku", "PAY-1", "priceMinor", 12345, "trackInventory", true,
                "allowBackorder", false, "initialStock", 5));
        String variant = owner.post(base(t) + "/products", Map.of("name", "Lampa", "status", "ACTIVE", "variants", List.of(v), "version", 0))
                .json().get("variants").get(0).get("id").asString();
        owner.post(base(t) + "/shipping-methods", Map.of("name", "Kurier", "type", "COURIER", "priceMinor", 1500, "active", true, "version", 0));
        return new Shop(owner, t, slug + ".shopivo.test", variant);
    }

    private Res order(Shop s, String paymentMethod) throws Exception {
        String cart = sf("POST", s.host(), "/cart", Map.of(), null).json().get("token").asString();
        sf("POST", s.host(), "/cart/items", Map.of("X-Cart-Token", cart), Map.of("variantId", s.variant(), "quantity", 1));
        String shipping = sf("GET", s.host(), "/checkout/options", Map.of(), null).json().get("shippingMethods").get(0).get("id").asString();
        return sf("POST", s.host(), "/checkout", Map.of("X-Cart-Token", cart), Map.of("email", uniqueEmail("klient"), "firstName", "Ola",
                "lastName", "Płatna", "paymentMethod", paymentMethod, "shippingMethodId", shipping, "termsAccepted", true, "marketingConsent", false,
                "shippingAddress", Map.of("name", "Ola", "line1", "ul. A 1", "postalCode", "00-001", "city", "Warszawa", "countryCode", "PL")));
    }

    private JsonNode orderByNumber(Shop s, long number) {
        String id = s.owner().get(base(s.tenant()) + "/orders?q=" + number).json().get("items").get(0).get("id").asString();
        return s.owner().get(base(s.tenant()) + "/orders/" + id).json();
    }

    private String paidOrder(Shop s) throws Exception {
        s.owner().put(base(s.tenant()) + "/online-payments", Map.of("providerId", "fake", "credentials", Map.of("secret", SECRET), "sandbox", true,
                "version", -1));
        s.owner().post(base(s.tenant()) + "/online-payments/test", Map.of());
        s.owner().post(base(s.tenant()) + "/online-payments/enabled", Map.of("enabled", true));
        publishStore(s.owner(), s.tenant());
        Res placed = order(s, "ONLINE");
        assertThat(placed.status()).as(placed.body()).isEqualTo(201);
        long number = placed.json().get("number").asLong();
        sf("POST", s.host(), "/orders/pay", Map.of("X-Order-Token", placed.json().get("orderToken").asString()), null);
        assertThat(notify(s.tenant(), "fake", Map.of("externalId", attemptId(s.tenant(), number), "paymentId", "op-" + number, "status", "PAID",
                "amount", 13845, "currency", "PLN"), SECRET)).isEqualTo(200);
        return orderByNumber(s, number).get("id").asString();
    }

    @Test
    void partialAndFullRefundsGoThroughTheOperator() throws Exception {
        Shop s = shop("refund");
        String order = paidOrder(s);
        String path = base(s.tenant()) + "/orders/" + order + "/refunds";

        var overview = s.owner().get(path);
        assertThat(overview.status()).as(overview.body()).isEqualTo(200);
        assertThat(overview.json().get("refundable").asBoolean()).isTrue();
        assertThat(overview.json().get("paidMinor").asLong()).isEqualTo(13845);
        assertThat(overview.json().get("refundedMinor").asLong()).isZero();

        // Validation: zero and more than paid
        assertThat(s.owner().post(path, Map.of("amountMinor", 0)).code()).isEqualTo("INVALID_REFUND_AMOUNT");
        assertThat(s.owner().post(path, Map.of("amountMinor", 13846)).code()).isEqualTo("INVALID_REFUND_AMOUNT");

        // Operator rejects (simulator: amounts ending in 13 groszy) → 422, recorded as failed, does not count
        var rejected = s.owner().post(path, Map.of("amountMinor", 513));
        assertThat(rejected.code()).isEqualTo("REFUND_FAILED");
        assertThat(rejected.json().get("detail").asString()).contains("Symulator odrzucił");

        // Partial refund: payment stays PAID, history notes it
        var partial = s.owner().post(path, Map.of("amountMinor", 3845));
        assertThat(partial.status()).as(partial.body()).isEqualTo(200);
        assertThat(partial.json().get("refundedMinor").asLong()).isEqualTo(3845);
        assertThat(partial.json().get("refunds")).hasSize(2);
        assertThat(partial.json().get("refunds").get(0).get("status").asString()).isEqualTo("SUCCEEDED");
        JsonNode afterPartial = s.owner().get(base(s.tenant()) + "/orders/" + order).json();
        assertThat(afterPartial.get("paymentStatus").asString()).isEqualTo("PAID");
        assertThat(afterPartial.toString()).contains("Zwrócono część płatności przez operatora: 38,45 zł");

        // Cannot exceed what is left; the rest refunds fully → REFUNDED
        assertThat(s.owner().post(path, Map.of("amountMinor", 10001)).code()).isEqualTo("INVALID_REFUND_AMOUNT");
        var full = s.owner().post(path, Map.of("amountMinor", 10000));
        assertThat(full.status()).as(full.body()).isEqualTo(200);
        assertThat(full.json().get("refundable").asBoolean()).isFalse();
        assertThat(s.owner().get(base(s.tenant()) + "/orders/" + order).json().get("paymentStatus").asString()).isEqualTo("REFUNDED");
        assertThat(s.owner().post(path, Map.of("amountMinor", 1)).code()).isEqualTo("ALREADY_REFUNDED");

        // Isolation: another store cannot see or refund this order
        ApiClient other = registeredUser(uniqueEmail("refund-b"));
        String otherTenant = createStore(other, "Obcy", uniqueSlug("refund-b"));
        assertThat(other.get(base(otherTenant) + "/orders/" + order + "/refunds").status()).isEqualTo(404);
        assertThat(other.post(base(otherTenant) + "/orders/" + order + "/refunds", Map.of("amountMinor", 100)).status()).isEqualTo(404);
        assertThat(other.get(base(s.tenant()) + "/orders/" + order + "/refunds").status()).isEqualTo(404);
    }

    @Test
    void pendingRefundConsumesCapacityWithoutConfirmingPayment() throws Exception {
        Shop s = shop("refundpending");
        String order = paidOrder(s);
        String url = base(s.tenant()) + "/orders/" + order;
        TenantContext.runAsSystem(() -> jdbc.update("""
                insert into order_refunds (id, tenant_id, order_id, payment_id, provider_id, amount_minor, currency, status)
                select gen_random_uuid(), tenant_id, order_id, id, provider_id, 3845, currency, 'PROCESSING'
                from order_payments where order_id = ?::uuid and status = 'PAID'
                """, order));
        var result = s.owner().post(url + "/refunds", Map.of("amountMinor", 10000));
        assertThat(result.status()).as(result.body()).isEqualTo(200);
        assertThat(result.json().get("pendingMinor").asLong()).isEqualTo(3845);
        assertThat(result.json().get("refundedMinor").asLong()).isEqualTo(10000);
        assertThat(result.json().get("refundable").asBoolean()).isFalse();
        assertThat(s.owner().get(url).json().get("paymentStatus").asString()).isEqualTo("PAID");
        assertThat(s.owner().post(url + "/refunds", Map.of("amountMinor", 1)).code()).isEqualTo("ALREADY_REFUNDED");
    }

    @Autowired
    JdbcTemplate jdbc;

    private String attemptId(String tenant, long number) {
        return TenantContext.callAsSystem(() -> jdbc.queryForObject("""
                select p.id::text from order_payments p join orders o on o.id = p.order_id
                where o.tenant_id = ?::uuid and o.number = ? order by p.created_at desc limit 1
                """, String.class, tenant, number));
    }
}
