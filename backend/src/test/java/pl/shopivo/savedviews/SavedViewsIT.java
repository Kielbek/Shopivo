package pl.shopivo.savedviews;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import pl.shopivo.support.ApiClient;
import pl.shopivo.support.IntegrationTest;

/** Saved views of the orders and products lists, and the payment-method filter of the orders list. */
class SavedViewsIT extends IntegrationTest {

    @Test
    void viewsAreSavedPerStoreAndList() {
        ApiClient owner = registeredUser(uniqueEmail("widoki"));
        String t = createStore(owner, "Widoki", uniqueSlug("widoki"));
        String base = "/api/v1/tenants/" + t;

        var cod = owner.post(base + "/orders/views", Map.of("name", "  Pobranie ", "filters", Map.of("method", "COD", "status", "NEW", "q", "")));
        assertThat(cod.status()).as(cod.body()).isEqualTo(201);
        assertThat(cod.json().get("name").asString()).isEqualTo("Pobranie");
        assertThat(cod.json().get("filters").has("q")).isFalse(); // empty filters are not stored
        String id = cod.json().get("id").asString();

        // Same name (any case) refused; unknown filter or value refused; a view needs at least one filter
        assertThat(owner.post(base + "/orders/views", Map.of("name", "pobranie", "filters", Map.of("status", "NEW"))).code()).isEqualTo("NAME_TAKEN");
        assertThat(owner.post(base + "/orders/views", Map.of("name", "X", "filters", Map.of("method", "BITCOIN"))).code()).isEqualTo("INVALID_FILTER");
        assertThat(owner.post(base + "/orders/views", Map.of("name", "X", "filters", Map.of("tenant", "abc"))).code()).isEqualTo("INVALID_FILTER");
        assertThat(owner.post(base + "/orders/views", Map.of("name", "X", "filters", Map.of())).code()).isEqualTo("NO_FILTERS");
        assertThat(owner.post(base + "/orders/views", Map.of("name", "", "filters", Map.of("status", "NEW"))).code()).isEqualTo("INVALID_NAME");

        // Products have their own views and filters
        assertThat(owner.post(base + "/products/views", Map.of("name", "Pobranie", "filters", Map.of("lowStock", "true"))).status()).isEqualTo(201);
        assertThat(owner.post(base + "/products/views", Map.of("name", "Zła", "filters", Map.of("method", "COD"))).code()).isEqualTo("INVALID_FILTER");
        assertThat(owner.get(base + "/products/views").json()).hasSize(1);

        // Update: new name and the filters now set on the list
        var renamed = owner.put(base + "/orders/views/" + id, Map.of("name", "Pobranie – nowe", "filters", Map.of("method", "COD", "payment", "UNPAID")));
        assertThat(renamed.status()).as(renamed.body()).isEqualTo(200);
        var list = owner.get(base + "/orders/views").json();
        assertThat(list).hasSize(1);
        assertThat(list.get(0).get("name").asString()).isEqualTo("Pobranie – nowe");
        assertThat(list.get(0).get("filters").get("payment").asString()).isEqualTo("UNPAID");
        assertThat(list.get(0).get("filters").has("status")).isFalse();

        // Another store sees and changes nothing
        ApiClient other = registeredUser(uniqueEmail("obcy"));
        String t2 = createStore(other, "Obcy", uniqueSlug("obcy"));
        assertThat(other.get("/api/v1/tenants/" + t2 + "/orders/views").json()).isEmpty();
        assertThat(other.delete("/api/v1/tenants/" + t2 + "/orders/views/" + id).status()).isEqualTo(404);
        assertThat(other.get(base + "/orders/views").status()).isEqualTo(404);

        assertThat(owner.delete(base + "/orders/views/" + id).status()).isEqualTo(204);
        assertThat(owner.get(base + "/orders/views").json()).isEmpty();
    }

    @Test
    void ordersCanBeFilteredByPaymentMethod() {
        ApiClient owner = registeredUser(uniqueEmail("metoda"));
        String t = createStore(owner, "Metoda", uniqueSlug("metoda"));
        String base = "/api/v1/tenants/" + t;
        var p = owner.post(base + "/products", Map.of("name", "Poradnik", "type", "DIGITAL", "status", "ACTIVE", "version", 0, "variants",
                List.of(Map.of("optionValues", Map.of(), "priceMinor", 4900, "trackInventory", false, "allowBackorder", false, "initialStock", 0))));
        String variant = p.json().get("variants").get(0).get("id").asString();
        var order = owner.post(base + "/orders", Map.of("lines", List.of(Map.of("variantId", variant, "quantity", 1)),
                "customer", Map.of("email", uniqueEmail("klient"), "firstName", "Ola", "lastName", "Nowak", "paymentMethod", "MANUAL",
                        "termsAccepted", false, "marketingConsent", false)));
        assertThat(order.status()).as(order.body()).isEqualTo(201);
        assertThat(owner.get(base + "/orders?paymentMethod=MANUAL").json().get("totalItems").asInt()).isEqualTo(1);
        assertThat(owner.get(base + "/orders?paymentMethod=COD").json().get("totalItems").asInt()).isZero();
    }
}
