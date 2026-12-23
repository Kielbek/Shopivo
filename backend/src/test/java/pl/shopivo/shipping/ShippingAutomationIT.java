package pl.shopivo.shipping;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import java.time.Duration;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.apache.pdfbox.Loader;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletResponse;
import pl.shopivo.support.ApiClient;
import pl.shopivo.support.IntegrationTest;
import tools.jackson.databind.JsonNode;

/** Default parcel, shipments for many orders at once, their labels in one PDF, and shipments created by themselves. */
class ShippingAutomationIT extends IntegrationTest {

    private static String base(String t) {
        return "/api/v1/tenants/" + t;
    }

    record Shop(ApiClient owner, String tenant, String host, String variant, String lockerMethod, String courierMethod) {
    }

    private Shop shop() throws Exception {
        ApiClient owner = registeredUser(uniqueEmail("auto-ship"));
        String slug = uniqueSlug("auto-ship");
        String t = createStore(owner, "Sklep Etykiety", slug);
        Map<String, Object> v = new HashMap<>(Map.of("optionValues", Map.of(), "sku", "AS-1", "priceMinor", 5000, "trackInventory", false,
                "allowBackorder", false, "initialStock", 0));
        String variant = owner.post(base(t) + "/products", Map.of("name", "Kubek", "status", "ACTIVE", "variants", List.of(v), "version", 0))
                .json().get("variants").get(0).get("id").asString();
        var pay = owner.put(base(t) + "/payment-settings", Map.of("bankTransferEnabled", true, "bankAccountHolder", "Sklep Etykiety",
                "bankAccountNumber", "PL61109010140000071219812874", "codEnabled", true, "codFeeMinor", 0, "unpaidCancelDays", 7, "version", -1));
        assertThat(pay.status()).as(pay.body()).isEqualTo(200);
        owner.put(base(t) + "/carriers/fake", Map.of("credentials", Map.of("apiKey", "klucz-dev-123"), "sandbox", true, "version", -1));
        owner.post(base(t) + "/carriers/fake/test", Map.of());
        owner.post(base(t) + "/carriers/fake/enabled", Map.of("enabled", true));
        String locker = owner.post(base(t) + "/shipping-methods", new HashMap<>(Map.of("name", "Paczkomat", "type", "PARCEL_LOCKER",
                "priceMinor", 1399, "active", true, "version", 0, "carrier", "fake"))).json().get("id").asString();
        String courier = owner.post(base(t) + "/shipping-methods", new HashMap<>(Map.of("name", "Kurier", "type", "COURIER",
                "priceMinor", 1599, "active", true, "version", 0, "carrier", "fake"))).json().get("id").asString();
        publishStore(owner, t);
        return new Shop(owner, t, slug + ".shopivo.test", variant, locker, courier);
    }

    /** Places an order in the store; returns its id. */
    private String order(Shop s, String method, String payment) throws Exception {
        String cart = sf(s.host(), "/cart", Map.of(), null).get("token").asString();
        sf(s.host(), "/cart/items", Map.of("X-Cart-Token", cart), Map.of("variantId", s.variant(), "quantity", 1));
        Map<String, Object> c = new HashMap<>(Map.of("email", uniqueEmail("klient"), "phone", "600 100 200", "firstName", "Ewa",
                "lastName", "Odbiorca", "paymentMethod", payment, "shippingMethodId", method, "termsAccepted", true, "marketingConsent", false,
                "shippingAddress", Map.of("name", "Ewa Odbiorca", "line1", "ul. Długa 3", "postalCode", "30-001", "city", "Kraków", "countryCode", "PL")));
        if (method.equals(s.lockerMethod())) c.put("pickupPointCode", "KRA01M");
        JsonNode placed = sf(s.host(), "/checkout", Map.of("X-Cart-Token", cart), c);
        long number = placed.get("number").asLong();
        return s.owner().get(base(s.tenant()) + "/orders?q=" + number).json().get("items").get(0).get("id").asString();
    }

    private JsonNode sf(String host, String path, Map<String, String> headers, Object body) throws Exception {
        var b = post("/api/v1/storefront" + path).header("Host", host);
        headers.forEach(b::header);
        if (body != null) b.contentType(MediaType.APPLICATION_JSON).content(jsonMapper.writeValueAsString(body));
        MockHttpServletResponse r = mvc.perform(b.with(req -> {
            req.setRemoteAddr("198.21.0." + (int) (Math.random() * 250 + 1));
            return req;
        })).andReturn().getResponse();
        String content = r.getContentAsString(java.nio.charset.StandardCharsets.UTF_8);
        assertThat(r.getStatus()).as(content).isLessThan(300);
        return jsonMapper.readTree(content);
    }

    private JsonNode shipmentsOf(Shop s, String orderId) {
        return s.owner().get(base(s.tenant()) + "/orders/" + orderId + "/shipments").json();
    }

    @Test
    void defaultParcelBulkShipmentsAndOneLabelFile() throws Exception {
        Shop s = shop();
        String t = s.tenant();

        // Default parcel: column defaults until saved; validated like a shipment
        JsonNode d = s.owner().get(base(t) + "/shipping-defaults").json();
        assertThat(d.get("autoCreate").asBoolean()).isFalse();
        assertThat(d.get("lockerTemplate").asString()).isEqualTo("small");
        Map<String, Object> parcel = new HashMap<>(Map.of("autoCreate", false, "lockerTemplate", "huge", "weightGrams", 2500,
                "lengthMm", 400, "widthMm", 300, "heightMm", 200, "sendingMethod", "COURIER_PICKUP"));
        assertThat(s.owner().put(base(t) + "/shipping-defaults", parcel).code()).isEqualTo("INVALID_PARCEL");
        parcel.put("lockerTemplate", "MEDIUM");
        parcel.put("weightGrams", 40_000);
        assertThat(s.owner().put(base(t) + "/shipping-defaults", parcel).code()).isEqualTo("INVALID_PARCEL");
        parcel.put("weightGrams", 2500);
        JsonNode saved = s.owner().put(base(t) + "/shipping-defaults", parcel).json();
        assertThat(saved.get("lockerTemplate").asString()).isEqualTo("medium");
        assertThat(saved.get("weightGrams").asInt()).isEqualTo(2500);

        // Bulk: two orders get shipments with the default parcel, a canceled one and a foreign id are skipped
        String lockerOrder = order(s, s.lockerMethod(), "COD");
        String courierOrder = order(s, s.courierMethod(), "BANK_TRANSFER");
        String canceled = order(s, s.courierMethod(), "BANK_TRANSFER");
        long version = s.owner().get(base(t) + "/orders/" + canceled).json().get("version").asLong();
        s.owner().post(base(t) + "/orders/" + canceled + "/status", Map.of("status", "CANCELED", "version", version));
        String unknown = java.util.UUID.randomUUID().toString();
        var bulk = s.owner().post(base(t) + "/shipments/bulk", Map.of("orderIds", List.of(lockerOrder, courierOrder, canceled, unknown)));
        assertThat(bulk.status()).as(bulk.body()).isEqualTo(200);
        Map<String, String> outcome = new HashMap<>();
        bulk.json().forEach(r -> outcome.put(r.get("orderId").asString(), r.get("outcome").asString()));
        assertThat(outcome).containsEntry(lockerOrder, "CREATED").containsEntry(courierOrder, "CREATED")
                .containsEntry(canceled, "SKIPPED").containsEntry(unknown, "SKIPPED");
        assertThat(shipmentsOf(s, lockerOrder).get(0).get("service").asString()).isEqualTo("PARCEL_LOCKER");
        assertThat(shipmentsOf(s, courierOrder).get(0).get("service").asString()).isEqualTo("COURIER");
        // the parcel actually sent to the carrier is the saved default
        String sent = jdbcParcel(t, courierOrder);
        assertThat(sent).contains("\"weightGrams\":2500").contains("\"lengthMm\":400");
        assertThat(jdbcParcel(t, lockerOrder)).contains("\"template\":\"medium\"");
        // repeated: nothing is created twice
        var again = s.owner().post(base(t) + "/shipments/bulk", Map.of("orderIds", List.of(lockerOrder)));
        assertThat(again.json().get(0).get("outcome").asString()).isEqualTo("SKIPPED");
        assertThat(again.json().get(0).get("message").asString()).contains("ma już przesyłkę");
        assertThat(shipmentsOf(s, lockerOrder).size()).isEqualTo(1);
        List<String> tooMany = new ArrayList<>();
        for (int i = 0; i < Shipments.BULK_LIMIT + 1; i++) tooMany.add(java.util.UUID.randomUUID().toString());
        assertThat(s.owner().post(base(t) + "/shipments/bulk", Map.of("orderIds", tooMany)).code()).isEqualTo("TOO_MANY_ORDERS");

        // One PDF with both labels; the canceled order is listed as missing
        var labels = s.owner().post(base(t) + "/shipments/labels", Map.of("orderIds", List.of(lockerOrder, courierOrder, canceled)));
        assertThat(labels.status()).isEqualTo(200);
        assertThat(labels.raw().getContentType()).isEqualTo("application/pdf");
        assertThat(labels.raw().getHeader("X-Labels-Count")).isEqualTo("2");
        long canceledNumber = s.owner().get(base(t) + "/orders/" + canceled).json().get("number").asLong();
        assertThat(labels.raw().getHeader("X-Labels-Missing")).isEqualTo(String.valueOf(canceledNumber));
        try (var pdf = Loader.loadPDF(labels.raw().getContentAsByteArray())) {
            assertThat(pdf.getNumberOfPages()).isEqualTo(2);
        }
        assertThat(s.owner().post(base(t) + "/shipments/labels", Map.of("orderIds", List.of(canceled))).code()).isEqualTo("NO_LABELS");

        // Isolation: another store can neither create shipments for these orders nor download their labels
        ApiClient other = registeredUser(uniqueEmail("auto-ship-b"));
        String tb = createStore(other, "Inny", uniqueSlug("auto-ship-b"));
        String fresh = order(s, s.courierMethod(), "BANK_TRANSFER");
        var foreign = other.post(base(tb) + "/shipments/bulk", Map.of("orderIds", List.of(fresh)));
        assertThat(foreign.json().get(0).get("outcome").asString()).isEqualTo("SKIPPED");
        assertThat(foreign.json().get(0).get("number").isNull()).isTrue();
        assertThat(shipmentsOf(s, fresh).size()).isZero();
        assertThat(other.post(base(tb) + "/shipments/labels", Map.of("orderIds", List.of(lockerOrder))).code()).isEqualTo("NO_LABELS");
        assertThat(other.put(base(t) + "/shipping-defaults", parcel).status()).isEqualTo(404);
    }

    @Test
    void shipmentCreatedByItselfWhenPaidOrPlacedWithCashOnDelivery() throws Exception {
        Shop s = shop();
        String t = s.tenant();
        // off by default: nothing happens
        String before = order(s, s.lockerMethod(), "COD");
        Thread.sleep(500);
        assertThat(shipmentsOf(s, before).size()).isZero();

        s.owner().put(base(t) + "/shipping-defaults", Map.of("autoCreate", true, "lockerTemplate", "large", "weightGrams", 1000,
                "lengthMm", 300, "widthMm", 200, "heightMm", 100, "sendingMethod", "PARCEL_LOCKER"));
        // cash on delivery: right after the order is placed
        String cod = order(s, s.lockerMethod(), "COD");
        await().atMost(Duration.ofSeconds(10)).until(() -> shipmentsOf(s, cod).size() == 1);
        assertThat(shipmentsOf(s, cod).get(0).get("labelAvailable").asBoolean()).isTrue();
        assertThat(jdbcParcel(t, cod)).contains("\"template\":\"large\"");

        // bank transfer: not before the payment arrives
        String transfer = order(s, s.courierMethod(), "BANK_TRANSFER");
        Thread.sleep(500);
        assertThat(shipmentsOf(s, transfer).size()).isZero();
        long version = s.owner().get(base(t) + "/orders/" + transfer).json().get("version").asLong();
        s.owner().post(base(t) + "/orders/" + transfer + "/paid", Map.of("version", version));
        await().atMost(Duration.ofSeconds(10)).until(() -> shipmentsOf(s, transfer).size() == 1);
        assertThat(shipmentsOf(s, transfer).get(0).get("service").asString()).isEqualTo("COURIER");

        // a paid order that already has a shipment does not get a second one
        String manual = order(s, s.courierMethod(), "BANK_TRANSFER");
        s.owner().post(base(t) + "/orders/" + manual + "/shipments", Map.of("weightGrams", 500, "lengthMm", 100, "widthMm", 100, "heightMm", 100));
        version = s.owner().get(base(t) + "/orders/" + manual).json().get("version").asLong();
        s.owner().post(base(t) + "/orders/" + manual + "/paid", Map.of("version", version));
        Thread.sleep(1000);
        assertThat(shipmentsOf(s, manual).size()).isEqualTo(1);
    }

    private String jdbcParcel(String tenant, String orderId) {
        return pl.shopivo.shared.tenancy.TenantContext.callAsSystem(() -> jdbc.queryForObject(
                "select parcel_json from shipments where tenant_id = ?::uuid and order_id = ?::uuid order by created_at desc limit 1",
                String.class, tenant, orderId)).replace(" ", "");
    }

    @org.springframework.beans.factory.annotation.Autowired
    org.springframework.jdbc.core.JdbcTemplate jdbc;
}
