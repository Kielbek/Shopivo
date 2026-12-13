package pl.shopivo.shipping;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import pl.shopivo.support.ApiClient;
import pl.shopivo.support.IntegrationTest;
import tools.jackson.databind.JsonNode;

/** Furgonetka.pl "Własne": token from the panel, Furgonetka pulls orders to ship and posts tracking numbers back. */
class FurgonetkaFeedIT extends IntegrationTest {

    private static String base(String t) {
        return "/api/v1/tenants/" + t;
    }

    record Res(int status, JsonNode json, String body) {
    }

    private Res call(MockHttpServletRequestBuilder b, String authorization, Object body) throws Exception {
        if (authorization != null) b.header("Authorization", authorization);
        if (body != null) b.contentType(MediaType.APPLICATION_JSON).content(jsonMapper.writeValueAsString(body));
        MockHttpServletResponse r = mvc.perform(b.with(req -> {
            req.setRemoteAddr("198.30.0." + (int) (Math.random() * 250 + 1));
            return req;
        })).andReturn().getResponse();
        String content = r.getContentAsString(java.nio.charset.StandardCharsets.UTF_8);
        return new Res(r.getStatus(), content.isBlank() ? null : jsonMapper.readTree(content), content);
    }

    private Res pull(String t, String authorization, String datetime) throws Exception {
        var b = get("/api/v1/webhooks/furgonetka/" + t + "/orders").param("limit", "100");
        if (datetime != null) b.param("datetime", datetime);
        return call(b, authorization, null);
    }

    private Res sf(String host, String path, Map<String, String> headers, Object body) throws Exception {
        var b = post("/api/v1/storefront" + path).header("Host", host);
        headers.forEach(b::header);
        return call(b, null, body);
    }

    @Test
    void furgonetkaPullsOrdersToShipAndSendsTrackingNumbers() throws Exception {
        ApiClient owner = registeredUser(uniqueEmail("fg"));
        String slug = uniqueSlug("fg");
        String host = slug + ".shopivo.test";
        String t = createStore(owner, "Sklep Furgonetka", slug);
        Map<String, Object> v = new HashMap<>(Map.of("optionValues", Map.of(), "sku", "FG-1", "priceMinor", 5000, "trackInventory", false,
                "allowBackorder", false, "initialStock", 0, "weightGrams", 750));
        String variant = owner.post(base(t) + "/products", Map.of("name", "Kubek", "status", "ACTIVE", "variants", List.of(v), "version", 0))
                .json().get("variants").get(0).get("id").asString();
        owner.put(base(t) + "/payment-settings", Map.of("bankTransferEnabled", false, "codEnabled", true, "codFeeMinor", 0,
                "unpaidCancelDays", 7, "version", -1));
        String courier = owner.post(base(t) + "/shipping-methods", Map.of("name", "Kurier", "type", "COURIER", "priceMinor", 1500,
                "active", true, "version", 0)).json().get("id").asString();
        String pickup = owner.post(base(t) + "/shipping-methods", Map.of("name", "Odbiór osobisty", "type", "PICKUP", "priceMinor", 0,
                "active", true, "version", 0)).json().get("id").asString();
        publishStore(owner, t);

        long[] numbers = new long[2];
        String[] methods = {courier, pickup};
        for (int i = 0; i < 2; i++) {
            String cart = sf(host, "/cart", Map.of(), null).json().get("token").asString();
            sf(host, "/cart/items", Map.of("X-Cart-Token", cart), Map.of("variantId", variant, "quantity", 2));
            Map<String, Object> c = new HashMap<>(Map.of("email", uniqueEmail("klient"), "phone", "600100200", "firstName", "Anna",
                    "lastName", "Nowak", "paymentMethod", "COD", "shippingMethodId", methods[i], "termsAccepted", true, "marketingConsent", false,
                    "shippingAddress", Map.of("name", "Anna Maria Nowak", "line1", "ul. Polna 1/2", "postalCode", "80-300", "city", "Gdańsk",
                            "countryCode", "PL")));
            Res placed = sf(host, "/checkout", Map.of("X-Cart-Token", cart), c);
            assertThat(placed.status()).as(placed.body()).isEqualTo(201);
            numbers[i] = placed.json().get("number").asLong();
        }

        // Off until the merchant generates a token
        JsonNode settings = owner.get(base(t) + "/furgonetka-feed").json();
        assertThat(settings.get("enabled").asBoolean()).isFalse();
        assertThat(settings.get("url").asString()).endsWith("/api/v1/webhooks/furgonetka/" + t);
        assertThat(pull(t, "cokolwiek", null).status()).isEqualTo(401);
        settings = owner.post(base(t) + "/furgonetka-feed/token", Map.of()).json();
        String token = settings.get("token").asString();
        assertThat(token).hasSizeGreaterThan(20);
        assertThat(owner.get(base(t) + "/furgonetka-feed").json().get("token").asString()).isEqualTo(token);
        assertThat(pull(t, null, null).status()).isEqualTo(401);
        assertThat(pull(t, "zly-token-123", null).status()).isEqualTo(401);

        // Furgonetka pulls (changes become visible once their second is over): the courier order, not the pickup one
        Thread.sleep(1100);
        Res first = pull(t, token, null);
        assertThat(first.status()).as(first.body()).isEqualTo(200);
        assertThat(first.json().size()).isEqualTo(1);
        JsonNode o = first.json().get(0);
        assertThat(o.get("sourceOrderId").asString()).isEqualTo(String.valueOf(numbers[0]));
        assertThat(o.get("totalPrice").asDouble()).isEqualTo(115.0);
        assertThat(o.get("totalPaid").asDouble()).isZero();
        assertThat(o.get("codAmount").asDouble()).isEqualTo(115.0);
        assertThat(o.get("shippingCost").asDouble()).isEqualTo(15.0);
        assertThat(o.get("serviceDescription").asString()).isEqualTo("Kurier");
        assertThat(o.get("totalWeight").asDouble()).isEqualTo(1.5);
        assertThat(o.get("datetimeOrder").asString()).matches("\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}");
        JsonNode address = o.get("shippingAddress");
        assertThat(address.get("name").asString()).isEqualTo("Anna Maria");
        assertThat(address.get("surname").asString()).isEqualTo("Nowak");
        assertThat(address.get("street").asString()).isEqualTo("ul. Polna 1/2");
        assertThat(address.get("postcode").asString()).isEqualTo("80-300");
        assertThat(address.get("phone").asString()).isNotBlank();
        JsonNode product = o.get("products").get(0);
        assertThat(product.get("name").asString()).isEqualTo("Kubek");
        assertThat(product.get("quantity").asInt()).isEqualTo(2);
        assertThat(product.get("priceGross").asDouble()).isEqualTo(50.0);
        assertThat(product.get("sku").asString()).isEqualTo("FG-1");
        // "Bearer …" works too; nothing newer than the last change
        String cursor = o.get("sourceDatetimeChange").asString();
        Res again = pull(t, "Bearer " + token, cursor);
        assertThat(again.status()).isEqualTo(200);
        assertThat(again.json().size()).isZero();
        assertThat(owner.get(base(t) + "/furgonetka-feed").json().get("lastPullCount").asInt()).isZero();

        // Furgonetka sends the parcel number: it lands on the order, which comes back in the next pull
        var tracking = post("/api/v1/webhooks/furgonetka/" + t + "/orders/" + numbers[0] + "/tracking_number");
        Res sent = call(tracking, token, Map.of("tracking", Map.of("number", "6200123456789", "courierService", "dpd")));
        assertThat(sent.status()).as(sent.body()).isEqualTo(200);
        String orderId = owner.get(base(t) + "/orders?q=" + numbers[0]).json().get("items").get(0).get("id").asString();
        JsonNode order = owner.get(base(t) + "/orders/" + orderId).json();
        assertThat(order.get("trackingNumber").asString()).isEqualTo("6200123456789");
        assertThat(order.get("events").toString()).contains("Furgonetka (DPD)").contains("6200123456789");
        assertThat(call(post("/api/v1/webhooks/furgonetka/" + t + "/orders/999999/tracking_number"), token,
                Map.of("tracking", Map.of("number", "6200123456789", "courierService", "dpd"))).status()).isEqualTo(404);
        assertThat(call(post("/api/v1/webhooks/furgonetka/" + t + "/orders/" + numbers[0] + "/tracking_number"), "zly-token-123",
                Map.of("tracking", Map.of("number", "1111", "courierService", "dpd"))).status()).isEqualTo(401);
        Thread.sleep(1100);
        Res afterTracking = pull(t, token, cursor);
        assertThat(afterTracking.json().size()).isEqualTo(1);

        // Another store's token does not open this store; a new token replaces the old one; turning off closes the API
        ApiClient other = registeredUser(uniqueEmail("fg-b"));
        String tb = createStore(other, "Inny", uniqueSlug("fg-b"));
        String otherToken = other.post(base(tb) + "/furgonetka-feed/token", Map.of()).json().get("token").asString();
        assertThat(pull(t, otherToken, null).status()).isEqualTo(401);
        assertThat(pull(tb, token, null).status()).isEqualTo(401);
        String renewed = owner.post(base(t) + "/furgonetka-feed/token", Map.of()).json().get("token").asString();
        assertThat(pull(t, token, null).status()).isEqualTo(401);
        assertThat(pull(t, renewed, null).status()).isEqualTo(200);
        assertThat(owner.delete(base(t) + "/furgonetka-feed").status()).isEqualTo(204);
        assertThat(pull(t, renewed, null).status()).isEqualTo(401);
    }
}
