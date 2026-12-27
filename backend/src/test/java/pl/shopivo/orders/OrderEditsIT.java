package pl.shopivo.orders;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import pl.shopivo.support.ApiClient;
import pl.shopivo.support.IntegrationTest;
import tools.jackson.databind.JsonNode;

/** Changing an order after it was placed: products, stock reservations, totals, the payment difference, the address. */
class OrderEditsIT extends IntegrationTest {

    private static Map<String, Object> variant(String sku, long price, int stock) {
        Map<String, Object> v = new HashMap<>();
        v.put("optionValues", Map.of());
        v.put("sku", sku);
        v.put("priceMinor", price);
        v.put("trackInventory", true);
        v.put("allowBackorder", false);
        v.put("initialStock", stock);
        return v;
    }

    private static int reserved(ApiClient owner, String base, String sku) {
        return owner.get(base + "/inventory?q=" + sku).json().get("items").get(0).get("reserved").asInt();
    }

    @Test
    void productsQuantitiesAndPaymentDifference() {
        ApiClient owner = registeredUser(uniqueEmail("edycja"));
        String t = createStore(owner, "Edycja", uniqueSlug("edycja"));
        String base = "/api/v1/tenants/" + t;
        String mug = owner.post(base + "/products", Map.of("name", "Kubek", "status", "ACTIVE", "version", 0,
                "variants", List.of(variant("KUB-1", 3000, 10)))).json().get("variants").get(0).get("id").asString();
        String bowl = owner.post(base + "/products", Map.of("name", "Miska", "status", "ACTIVE", "version", 0,
                "variants", List.of(variant("MIS-1", 2000, 3)))).json().get("variants").get(0).get("id").asString();
        String ship = owner.post(base + "/shipping-methods", Map.of("name", "Kurier", "type", "COURIER", "priceMinor", 1500,
                "active", true, "version", 0)).json().get("id").asString();
        String buyer = uniqueEmail("klient");
        var placed = owner.post(base + "/orders", Map.of("lines", List.of(Map.of("variantId", mug, "quantity", 2)),
                "customer", Map.of("email", buyer, "firstName", "Ola", "lastName", "Nowak", "paymentMethod", "MANUAL",
                        "termsAccepted", false, "marketingConsent", false, "shippingMethodId", ship,
                        "shippingAddress", Map.of("name", "Ola Nowak", "line1", "ul. Polna 1", "postalCode", "00-001", "city", "Warszawa"))));
        assertThat(placed.status()).as(placed.body()).isEqualTo(201);
        JsonNode order = placed.json();
        String id = order.get("id").asString();
        String item = order.get("items").get(0).get("id").asString();
        assertThat(order.get("totalMinor").asLong()).isEqualTo(7500);
        assertThat(reserved(owner, base, "KUB-1")).isEqualTo(2);

        var state = owner.get(base + "/orders/" + id + "/edit").json();
        assertThat(state.get("itemsEditable").asBoolean()).isTrue();
        assertThat(state.get("balanceMinor").isNull()).isTrue();

        // Preview: 3 mugs and 2 bowls — nothing is saved, stock untouched
        List<Map<String, Object>> lines = List.of(Map.of("itemId", item, "quantity", 3), Map.of("variantId", bowl, "quantity", 2));
        var preview = owner.post(base + "/orders/" + id + "/edit/preview", Map.of("lines", lines));
        assertThat(preview.status()).as(preview.body()).isEqualTo(200);
        assertThat(preview.json().get("subtotalMinor").asLong()).isEqualTo(13000);
        assertThat(preview.json().get("totalMinor").asLong()).isEqualTo(14500);
        assertThat(preview.json().get("valid").asBoolean()).isTrue();
        assertThat(reserved(owner, base, "KUB-1")).isEqualTo(2);

        // More bowls than in stock: shown in the preview, refused on save
        var tooMany = owner.post(base + "/orders/" + id + "/edit/preview", Map.of("lines",
                List.of(Map.of("itemId", item, "quantity", 2), Map.of("variantId", bowl, "quantity", 4)))).json();
        assertThat(tooMany.get("valid").asBoolean()).isFalse();
        assertThat(tooMany.get("lines").get(1).get("problem").asString()).contains("tylko 3 szt.");
        long version = order.get("version").asLong();
        assertThat(owner.post(base + "/orders/" + id + "/edit", Map.of("lines",
                List.of(Map.of("itemId", item, "quantity", 2), Map.of("variantId", bowl, "quantity", 4)), "version", version,
                "notifyCustomer", false)).code()).isEqualTo("INSUFFICIENT_STOCK");
        // No change, empty order, stale version
        assertThat(owner.post(base + "/orders/" + id + "/edit", Map.of("lines", List.of(Map.of("itemId", item, "quantity", 2)),
                "version", version, "notifyCustomer", false)).code()).isEqualTo("NO_CHANGES");
        assertThat(owner.post(base + "/orders/" + id + "/edit", Map.of("lines", List.of(Map.of("itemId", item, "quantity", 0)),
                "version", version, "notifyCustomer", false)).code()).isEqualTo("EMPTY_ORDER");
        assertThat(owner.post(base + "/orders/" + id + "/edit", Map.of("lines", lines, "version", version + 5,
                "notifyCustomer", false)).code()).isEqualTo("VERSION_CONFLICT");

        // Save, with an e-mail to the customer
        var edited = owner.post(base + "/orders/" + id + "/edit", Map.of("lines", lines, "version", version, "notifyCustomer", true));
        assertThat(edited.status()).as(edited.body()).isEqualTo(200);
        order = edited.json();
        assertThat(order.get("totalMinor").asLong()).isEqualTo(14500);
        assertThat(order.get("items")).hasSize(2);
        assertThat(reserved(owner, base, "KUB-1")).isEqualTo(3);
        assertThat(reserved(owner, base, "MIS-1")).isEqualTo(2);
        assertThat(order.get("events").toString()).contains("Zmieniono produkty").contains("dodano 2 × Miska");
        assertThat(emails.awaitEmail(buyer, "Zmiana w zamówieniu").htmlBody()).contains("Miska");

        // Paid in full, then a mug removed: the store owes the difference until it is settled
        order = owner.post(base + "/orders/" + id + "/paid", Map.of("version", order.get("version").asLong())).json();
        String bowlItem = order.get("items").get(1).get("id").asString();
        order = owner.post(base + "/orders/" + id + "/edit", Map.of("lines", List.of(Map.of("itemId", item, "quantity", 2),
                Map.of("itemId", bowlItem, "quantity", 2)), "version", order.get("version").asLong(), "notifyCustomer", false)).json();
        assertThat(order.get("totalMinor").asLong()).isEqualTo(11500);
        assertThat(reserved(owner, base, "KUB-1")).isEqualTo(2);
        state = owner.get(base + "/orders/" + id + "/edit").json();
        assertThat(state.get("paidMinor").asLong()).isEqualTo(14500);
        assertThat(state.get("balanceMinor").asLong()).isEqualTo(-3000);
        order = owner.post(base + "/orders/" + id + "/balance/settled", Map.of("version", order.get("version").asLong())).json();
        assertThat(order.get("events").toString()).contains("Zwrócono klientowi różnicę 30,00");
        assertThat(owner.get(base + "/orders/" + id + "/edit").json().get("balanceMinor").asLong()).isZero();
        assertThat(owner.post(base + "/orders/" + id + "/balance/settled", Map.of("version", order.get("version").asLong())).code())
                .isEqualTo("NOTHING_TO_SETTLE");

        // A removed line gives its reservation back
        order = owner.post(base + "/orders/" + id + "/edit", Map.of("lines", List.of(Map.of("itemId", item, "quantity", 2)),
                "version", order.get("version").asLong(), "notifyCustomer", false)).json();
        assertThat(order.get("items")).hasSize(1);
        assertThat(reserved(owner, base, "MIS-1")).isZero();

        // The delivery address can be changed; an invalid one is refused
        var bad = owner.put(base + "/orders/" + id + "/shipping-address", Map.of("address",
                Map.of("name", "Ola", "line1", "Nowa 2", "postalCode", "123", "city", "Kraków"), "version", order.get("version").asLong()));
        assertThat(bad.code()).isEqualTo("INVALID_POSTAL_CODE");
        order = owner.put(base + "/orders/" + id + "/shipping-address", Map.of("address",
                Map.of("name", "Ola Nowak", "line1", "ul. Nowa 2", "postalCode", "30-001", "city", "Kraków"),
                "version", order.get("version").asLong())).json();
        assertThat(order.get("shippingAddress").get("city").asString()).isEqualTo("Kraków");

        // Shipped: nothing can be changed any more
        order = owner.post(base + "/orders/" + id + "/status", Map.of("status", "SHIPPED", "version", order.get("version").asLong())).json();
        state = owner.get(base + "/orders/" + id + "/edit").json();
        assertThat(state.get("itemsEditable").asBoolean()).isFalse();
        assertThat(state.get("addressEditable").asBoolean()).isFalse();
        assertThat(owner.post(base + "/orders/" + id + "/edit/preview", Map.of("lines", List.of(Map.of("itemId", item, "quantity", 1))))
                .code()).isEqualTo("ORDER_NOT_EDITABLE");

        // Another store cannot see or change the order
        ApiClient other = registeredUser(uniqueEmail("obcy"));
        String t2 = createStore(other, "Obcy", uniqueSlug("obcy"));
        assertThat(other.get("/api/v1/tenants/" + t2 + "/orders/" + id + "/edit").status()).isEqualTo(404);
        assertThat(other.get(base + "/orders/" + id + "/edit").status()).isEqualTo(404);
    }

    @Test
    void orderWithoutDeliveryAndRepeatedProduct() {
        ApiClient owner = registeredUser(uniqueEmail("rabat"));
        String t = createStore(owner, "Rabat", uniqueSlug("rabat"));
        String base = "/api/v1/tenants/" + t;
        String guide = owner.post(base + "/products", Map.of("name", "Poradnik", "type", "DIGITAL", "status", "ACTIVE", "version", 0,
                "variants", List.of(Map.of("optionValues", Map.of(), "priceMinor", 4900, "trackInventory", false, "allowBackorder", false,
                        "initialStock", 0)))).json().get("variants").get(0).get("id").asString();
        String mug = owner.post(base + "/products", Map.of("name", "Kubek", "status", "ACTIVE", "version", 0,
                "variants", List.of(variant("KUB-2", 3000, 10)))).json().get("variants").get(0).get("id").asString();
        var order = owner.post(base + "/orders", Map.of("lines", List.of(Map.of("variantId", guide, "quantity", 1)),
                "customer", Map.of("email", uniqueEmail("k"), "firstName", "Jan", "lastName", "Kos", "paymentMethod", "MANUAL",
                        "termsAccepted", false, "marketingConsent", false))).json();
        String id = order.get("id").asString();
        // An order without delivery cannot take a product that ships
        assertThat(owner.post(base + "/orders/" + id + "/edit/preview", Map.of("lines", List.of(
                Map.of("itemId", order.get("items").get(0).get("id").asString(), "quantity", 1), Map.of("variantId", mug, "quantity", 1))))
                .code()).isEqualTo("SHIPPING_REQUIRED");
        assertThat(owner.get(base + "/orders/" + id + "/edit").json().get("addressEditable").asBoolean()).isFalse();

        // The same product added again goes onto its line at the price it was sold at
        var preview = owner.post(base + "/orders/" + id + "/edit/preview", Map.of("lines", List.of(
                Map.of("itemId", order.get("items").get(0).get("id").asString(), "quantity", 1), Map.of("variantId", guide, "quantity", 1)))).json();
        assertThat(preview.get("lines")).hasSize(1);
        assertThat(preview.get("lines").get(0).get("quantity").asInt()).isEqualTo(2);
        assertThat(preview.get("totalMinor").asLong()).isEqualTo(9800);
    }
}
