package pl.shopivo.loyalty;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.request;

import jakarta.servlet.http.Cookie;
import java.time.Duration;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpServletResponse;
import pl.shopivo.shared.tenancy.TenantContext;
import pl.shopivo.support.ApiClient;
import pl.shopivo.support.IntegrationTest;
import tools.jackson.databind.JsonNode;

/**
 * Loyalty programme: a customer with an account earns points for a paid order (pending first), the merchant corrects
 * them, the customer exchanges them for a personal code that works only for them, and canceling the order takes the
 * points back. Guests earn nothing; other stores see nothing.
 */
class LoyaltyIT extends IntegrationTest {

    private static final String PW = "Bardzo-Dobre-Haslo-1";

    @Autowired
    private JdbcTemplate jdbc;

    @Autowired
    private Loyalty loyalty;

    private String host;

    private static String base(String t) {
        return "/api/v1/tenants/" + t;
    }

    private record Res(int status, JsonNode json, String setCookie) {
        String code() {
            return json == null || json.get("code") == null ? null : json.get("code").asString();
        }

        String session() {
            Matcher m = Pattern.compile("shopivo_customer=([^;]*)").matcher(setCookie == null ? "" : setCookie);
            return m.find() ? m.group(1) : null;
        }
    }

    private Res sf(HttpMethod method, String path, String session, Map<String, String> headers, Object body) throws Exception {
        var b = request(method, "/api/v1/storefront" + path).header("Host", host).header("X-Requested-With", "shopivo");
        if (session != null) b.cookie(new Cookie("shopivo_customer", session));
        headers.forEach(b::header);
        if (body != null) b.contentType(MediaType.APPLICATION_JSON).content(jsonMapper.writeValueAsString(body));
        MockHttpServletResponse r = mvc.perform(b.with(req -> {
            req.setRemoteAddr("198.51.100." + (int) (Math.random() * 250 + 1));
            return req;
        })).andReturn().getResponse();
        String c = r.getContentAsString(java.nio.charset.StandardCharsets.UTF_8);
        return new Res(r.getStatus(), c.isBlank() ? null : jsonMapper.readTree(c), r.getHeader("Set-Cookie"));
    }

    private Res order(String variant, int quantity, String email, String code) throws Exception {
        String cart = sf(HttpMethod.POST, "/cart", null, Map.of(), null).json().get("token").asString();
        sf(HttpMethod.POST, "/cart/items", null, Map.of("X-Cart-Token", cart), Map.of("variantId", variant, "quantity", quantity));
        if (code != null) {
            Res applied = sf(HttpMethod.POST, "/cart/discount", null, Map.of("X-Cart-Token", cart), Map.of("code", code));
            assertThat(applied.status()).as(String.valueOf(applied.json())).isEqualTo(200);
        }
        String shipping = sf(HttpMethod.GET, "/checkout/options", null, Map.of(), null).json().get("shippingMethods").get(0).get("id").asString();
        Map<String, Object> c = new HashMap<>(Map.of("email", email, "firstName", "Ola", "lastName", "Punkt", "paymentMethod", "COD",
                "shippingMethodId", shipping, "termsAccepted", true, "marketingConsent", false,
                "shippingAddress", Map.of("name", "Ola Punkt", "line1", "ul. Lipowa 2", "postalCode", "00-002", "city", "Warszawa", "countryCode", "PL")));
        return sf(HttpMethod.POST, "/checkout", null, Map.of("X-Cart-Token", cart), c);
    }

    private JsonNode orderOf(ApiClient owner, String t, long number) {
        String id = owner.get(base(t) + "/orders?q=" + number).json().get("items").get(0).get("id").asString();
        return owner.get(base(t) + "/orders/" + id).json();
    }

    private String link(String email, String subject, String path) {
        String body = emails.awaitEmail(email, subject).textBody();
        Matcher m = Pattern.compile(Pattern.quote(path) + "#t=([A-Za-z0-9_-]+)").matcher(body);
        assertThat(m.find()).as(body).isTrue();
        return m.group(1);
    }

    @Test
    void pointsAreEarnedPendingCorrectedRedeemedAndTakenBackOnCancel() throws Exception {
        ApiClient owner = registeredUser(uniqueEmail("punkty"));
        String slug = uniqueSlug("punkty");
        String t = createStore(owner, "Sklep z punktami", slug);
        host = slug + ".shopivo.test";
        String variant = owner.post(base(t) + "/products", Map.of("name", "Świeca", "status", "ACTIVE", "version", 0, "variants", List.of(Map.of(
                "optionValues", Map.of(), "sku", "SW-1", "priceMinor", 4_000, "trackInventory", false, "allowBackorder", false, "initialStock", 0))))
                .json().get("variants").get(0).get("id").asString();
        owner.post(base(t) + "/shipping-methods", Map.of("name", "Kurier", "type", "COURIER", "priceMinor", 1_000, "active", true, "version", 0));
        owner.put(base(t) + "/payment-settings", Map.of("bankTransferEnabled", false, "codEnabled", true, "codFeeMinor", 0, "unpaidCancelDays", 7, "version", -1));
        publishStore(owner, t);

        // Settings: validated, then on (1 pt per zł, 100 pts = 5 zł, 14 days waiting)
        assertThat(owner.get(base(t) + "/loyalty/settings").json().get("enabled").asBoolean()).isFalse();
        assertThat(owner.put(base(t) + "/loyalty/settings", Map.of("enabled", true, "pointsPerZloty", 0, "pointsPerReward", 100, "rewardMinor", 500,
                "pendingDays", 14)).status()).isEqualTo(422);
        assertThat(owner.put(base(t) + "/loyalty/settings", Map.of("enabled", true, "pointsPerZloty", 1, "pointsPerReward", 100, "rewardMinor", 500,
                "pendingDays", 14, "inStore", true)).json().get("enabled").asBoolean()).isTrue();

        // A customer with a verified account
        String email = uniqueEmail("klientka-pkt");
        assertThat(sf(HttpMethod.POST, "/account/register", null, Map.of(), Map.of("email", email, "password", PW, "firstName", "Ola",
                "lastName", "Punkt", "termsAccepted", true)).status()).isEqualTo(202);
        String token = link(email, "Potwierdź konto", "/konto/potwierdz");
        String session = sf(HttpMethod.POST, "/account/verify", null, Map.of(), Map.of("token", token, "password", PW)).session();
        assertThat(session).isNotBlank();
        assertThat(sf(HttpMethod.GET, "/account/loyalty", null, Map.of(), null).status()).isEqualTo(401);

        // Order 2 × 40 zł + 10 zł delivery: 80 pts once paid (delivery does not count); a guest earns nothing
        long number = order(variant, 2, email, null).json().get("number").asLong();
        long guest = order(variant, 1, uniqueEmail("gosc"), null).json().get("number").asLong();
        assertThat(sf(HttpMethod.GET, "/account/loyalty", session, Map.of(), null).json().get("pending").asInt()).isZero();
        for (long n : List.of(number, guest)) {
            JsonNode o = orderOf(owner, t, n);
            assertThat(owner.post(base(t) + "/orders/" + o.get("id").asString() + "/paid", Map.of("version", o.get("version").asLong())).status()).isEqualTo(200);
        }
        await().atMost(Duration.ofSeconds(10)).until(() -> sf(HttpMethod.GET, "/account/loyalty", session, Map.of(), null).json().get("pending").asInt() == 80);
        JsonNode view = sf(HttpMethod.GET, "/account/loyalty", session, Map.of(), null).json();
        assertThat(view.get("enabled").asBoolean()).isTrue();
        assertThat(view.get("balance").asInt()).isZero();
        assertThat(view.get("redeemableUnits").asInt()).isZero();
        assertThat(view.get("transactions").get(0).get("kind").asString()).isEqualTo("EARNED");
        assertThat(view.get("transactions").get(0).get("orderNumber").asLong()).isEqualTo(number);
        assertThat(sf(HttpMethod.POST, "/account/loyalty/redeem", session, Map.of(), Map.of("units", 1)).code()).isEqualTo("LOYALTY_NOT_ENOUGH");
        assertThat(owner.get(base(t) + "/loyalty/members").json().size()).isEqualTo(1);

        // The waiting period is over; the merchant adds 40 pts with a reason
        TenantContext.runInTenant(UUID.fromString(t), () -> jdbc.update(
                "update loyalty_transactions set available_at = now() - interval '1 minute' where tenant_id = ?", UUID.fromString(t)));
        String accountId = owner.get(base(t) + "/loyalty/members").json().get(0).get("accountId").asString();
        assertThat(owner.post(base(t) + "/loyalty/members/" + accountId + "/adjust", Map.of("points", 40, "note", " ")).status()).isEqualTo(422);
        JsonNode adjusted = owner.post(base(t) + "/loyalty/members/" + accountId + "/adjust", Map.of("points", 40, "note", "Przeprosiny za opóźnienie")).json();
        assertThat(adjusted.get("member").get("balance").asInt()).isEqualTo(120);
        assertThat(owner.get(base(t) + "/loyalty/by-email?email=" + email.toUpperCase()).json().get("member").get("balance").asInt()).isEqualTo(120);

        // 100 pts → a 5 zł code only for this customer, once
        view = sf(HttpMethod.GET, "/account/loyalty", session, Map.of(), null).json();
        assertThat(view.get("redeemableUnits").asInt()).isEqualTo(1);
        assertThat(sf(HttpMethod.POST, "/account/loyalty/redeem", session, Map.of(), Map.of("units", 2)).code()).isEqualTo("LOYALTY_NOT_ENOUGH");
        JsonNode reward = sf(HttpMethod.POST, "/account/loyalty/redeem", session, Map.of(), Map.of("units", 1)).json();
        String code = reward.get("code").asString();
        assertThat(code).startsWith("PKT-");
        assertThat(reward.get("amountMinor").asLong()).isEqualTo(500);
        assertThat(sf(HttpMethod.GET, "/account/loyalty", session, Map.of(), null).json().get("balance").asInt()).isEqualTo(20);
        // not in the merchant's list of codes
        assertThat(owner.get(base(t) + "/discount-codes").json().toString()).doesNotContain(code);
        // someone else cannot use it; the customer can (40 zł − 5 zł)
        assertThat(order(variant, 1, uniqueEmail("ktos"), code).status()).isEqualTo(409);
        Res withCode = order(variant, 1, email, code);
        assertThat(withCode.status()).isEqualTo(201);
        JsonNode second = orderOf(owner, t, withCode.json().get("number").asLong());
        assertThat(owner.get(base(t) + "/orders/" + second.get("id").asString()).json().get("discountMinor").asLong()).isEqualTo(500);
        assertThat(sf(HttpMethod.GET, "/account/loyalty", session, Map.of(), null).json().get("codes").get(0).get("used").asBoolean()).isTrue();

        // Canceling the first order takes its 80 pts back (the balance may go below zero)
        JsonNode first = orderOf(owner, t, number);
        long version = owner.get(base(t) + "/orders/" + first.get("id").asString()).json().get("version").asLong();
        assertThat(owner.post(base(t) + "/orders/" + first.get("id").asString() + "/status", Map.of("status", "CANCELED", "version", version)).status())
                .isEqualTo(200);
        await().atMost(Duration.ofSeconds(10)).until(() -> sf(HttpMethod.GET, "/account/loyalty", session, Map.of(), null).json().get("balance").asInt() == -60);
        assertThat(sf(HttpMethod.GET, "/account/loyalty", session, Map.of(), null).json().get("transactions").get(0).get("kind").asString()).isEqualTo("REVOKED");
        // running it again changes nothing
        TenantContext.runInTenant(UUID.fromString(t), () -> assertThat(loyalty.syncOrder(UUID.fromString(first.get("id").asString()))).isZero());

        String card = view.get("cardNumber").asString();
        assertThat(card).matches("[A-F0-9]{16}");
        assertThat(owner.post(base(t) + "/loyalty/card", Map.of("card", card)).json()
                .get("member").get("accountId").asString()).isEqualTo(accountId);
        String sales = base(t) + "/loyalty/members/" + accountId + "/sales";
        Map<String, Object> sale = Map.of("amountMinor", 2399, "receipt", "K1/124", "expectedPoints", 23);
        int before = sf(HttpMethod.GET, "/account/loyalty", session, Map.of(), null).json().get("pending").asInt();
        assertThat(owner.post(sales, sale).json().get("member").get("pending").asInt()).isEqualTo(before + 23);
        assertThat(owner.post(sales, sale).status()).isEqualTo(422);
        assertThat(sf(HttpMethod.GET, "/account/loyalty", session, Map.of(), null).json().get("pending").asInt()).isEqualTo(before + 23);

        // Another store sees nothing
        ApiClient other = registeredUser(uniqueEmail("punkty-inny"));
        createStore(other, "Inny sklep", uniqueSlug("punkty-inny"));
        assertThat(other.get(base(t) + "/loyalty/members").status()).isIn(403, 404);
    }
}
