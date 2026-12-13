package pl.shopivo.activity;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import pl.shopivo.support.ApiClient;
import pl.shopivo.support.IntegrationTest;

/** The bell's feed: a new order and a sold-out product show up for the store's owner, and for nobody else. */
class StoreActivityIT extends IntegrationTest {

    @Test
    void newOrderAndSoldOutProductAppear() throws Exception {
        ApiClient owner = registeredUser(uniqueEmail("dzwonek"));
        String t = createStore(owner, "Sklep Dzwonek", uniqueSlug("dzwonek"));
        String b = "/api/v1/tenants/" + t;
        assertThat(owner.get(b + "/activity").json().size()).isZero();

        Map<String, Object> free = new HashMap<>(Map.of("optionValues", Map.of(), "sku", "D-1", "priceMinor", 2500, "trackInventory", false,
                "allowBackorder", false, "initialStock", 0));
        var product = owner.post(b + "/products", Map.of("name", "Świeca", "status", "ACTIVE", "variants", List.of(free), "version", 0)).json();
        Map<String, Object> tracked = new HashMap<>(Map.of("optionValues", Map.of(), "sku", "D-2", "priceMinor", 3000, "trackInventory", true,
                "allowBackorder", false, "initialStock", 0));
        owner.post(b + "/products", Map.of("name", "Wazon", "status", "ACTIVE", "variants", List.of(tracked), "version", 0));
        var ship = owner.post(b + "/shipping-methods", Map.of("name", "Kurier", "type", "COURIER", "priceMinor", 1000, "active", true, "version", 0)).json();

        Map<String, Object> address = new HashMap<>(Map.of("name", "Ewa Nowak", "line1", "Polna 1", "postalCode", "00-001", "city", "Warszawa",
                "countryCode", "PL"));
        Map<String, Object> customer = new HashMap<>(Map.of("email", uniqueEmail("ewa"), "firstName", "Ewa", "lastName", "Nowak",
                "shippingAddress", address, "shippingMethodId", ship.get("id").asString(), "paymentMethod", "BANK_TRANSFER",
                "termsAccepted", true, "marketingConsent", false));
        var order = owner.post(b + "/orders", Map.of("lines", List.of(Map.of("variantId", product.get("variants").get(0).get("id").asString(), "quantity", 2)),
                "customer", customer));
        assertThat(order.status()).isEqualTo(201);

        var feed = owner.get(b + "/activity").json();
        List<String> kinds = new ArrayList<>();
        feed.forEach(n -> kinds.add(n.get("kind").asString()));
        assertThat(kinds).contains("ORDER", "LOW_STOCK");
        var o = first(feed, "ORDER");
        assertThat(o).isNotNull();
        assertThat(o.get("title").asString()).startsWith("Nowe zamówienie #");
        assertThat(o.get("detail").asString()).isEqualTo("Ewa Nowak · 2 szt.");
        assertThat(o.get("ref").asString()).isEqualTo(order.json().get("id").asString());
        var s = first(feed, "LOW_STOCK");
        assertThat(s.get("title").asString()).isEqualTo("Wyprzedane: Wazon");

        // Taken care of: no longer in the feed
        owner.post(b + "/orders/" + o.get("ref").asString() + "/status", Map.of("status", "PROCESSING", "version", order.json().get("version").asLong()));
        assertThat(first(owner.get(b + "/activity").json(), "ORDER")).isNull();

        // Another store's member sees nothing of it
        ApiClient other = registeredUser(uniqueEmail("obcy"));
        createStore(other, "Obcy", uniqueSlug("obcy"));
        assertThat(other.get(b + "/activity").status()).isIn(403, 404);
    }

    private static tools.jackson.databind.JsonNode first(tools.jackson.databind.JsonNode feed, String kind) {
        for (var n : feed) if (n.get("kind").asString().equals(kind)) return n;
        return null;
    }
}
