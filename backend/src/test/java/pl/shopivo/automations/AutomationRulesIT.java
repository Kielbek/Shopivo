package pl.shopivo.automations;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;

import java.time.Duration;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import pl.shopivo.support.ApiClient;
import pl.shopivo.support.IntegrationTest;
import tools.jackson.databind.JsonNode;

/** "When → if → then" rules: conditions, actions, history on the order and the rule, once per order, switched off. */
class AutomationRulesIT extends IntegrationTest {

    private static Map<String, Object> variant(String sku, long price) {
        Map<String, Object> v = new HashMap<>();
        v.put("optionValues", Map.of());
        v.put("sku", sku);
        v.put("priceMinor", price);
        v.put("trackInventory", false);
        v.put("allowBackorder", false);
        return v;
    }

    private record Shop(ApiClient owner, String base, String ownerEmail, String ship) {
        JsonNode order(String email, String variantId, int quantity) {
            var placed = owner.post(base + "/orders", Map.of("lines", List.of(Map.of("variantId", variantId, "quantity", quantity)),
                    "customer", Map.of("email", email, "firstName", "Ola", "lastName", "Nowak", "paymentMethod", "MANUAL",
                            "termsAccepted", false, "marketingConsent", false, "shippingMethodId", ship,
                            "shippingAddress", Map.of("name", "Ola Nowak", "line1", "ul. Polna 1", "postalCode", "00-001", "city", "Warszawa"))));
            assertThat(placed.status()).as(placed.body()).isEqualTo(201);
            return placed.json();
        }

        JsonNode rule(Map<String, Object> body) {
            var created = owner.post(base + "/automations", body);
            assertThat(created.status()).as(created.body()).isEqualTo(201);
            return created.json();
        }

        int runs(JsonNode rule) {
            return owner.get(base + "/automations/" + rule.get("id").asString() + "/runs").json().size();
        }

        String tags(JsonNode order) {
            return owner.get(base + "/customers/" + order.get("customerId").asString()).json().get("tags").toString();
        }
    }

    @Test
    void rulesRunOncePerOrderAndLeaveATrace() {
        String ownerEmail = uniqueEmail("auto");
        ApiClient owner = registeredUser(ownerEmail);
        String t = createStore(owner, "Automaty", uniqueSlug("automaty"));
        String base = "/api/v1/tenants/" + t;
        String lamp = owner.post(base + "/products", Map.of("name", "Lampa", "status", "ACTIVE", "version", 0,
                "variants", List.of(variant("LAM-1", 30000)))).json().get("variants").get(0).get("id").asString();
        JsonNode candleProduct = owner.post(base + "/products", Map.of("name", "Świeca", "status", "ACTIVE", "version", 0,
                "variants", List.of(variant("SWI-1", 5000)))).json();
        String candle = candleProduct.get("variants").get(0).get("id").asString();
        String ship = owner.post(base + "/shipping-methods", Map.of("name", "Kurier", "type", "COURIER", "priceMinor", 1500,
                "active", true, "version", 0)).json().get("id").asString();
        Shop shop = new Shop(owner, base, ownerEmail, ship);

        // What a rule needs: an action, sensible values, the store's own product
        assertThat(owner.post(base + "/automations", Map.of("name", "Pusta", "trigger", "ORDER_PLACED", "actions", List.of())).code())
                .isEqualTo("ACTION_REQUIRED");
        assertThat(owner.post(base + "/automations", Map.of("name", "Zła", "trigger", "ORDER_PLACED",
                "conditions", List.of(Map.of("type", "CUSTOMER_ORDER_COUNT_AT_LEAST", "count", 1)),
                "actions", List.of(Map.of("type", "MARK_PROCESSING")))).code()).isEqualTo("INVALID_COUNT");
        ApiClient other = registeredUser(uniqueEmail("obcy"));
        String otherT = createStore(other, "Obcy", uniqueSlug("obcy"));
        String foreign = other.post("/api/v1/tenants/" + otherT + "/products", Map.of("name", "Cudzy", "status", "ACTIVE", "version", 0,
                "variants", List.of(variant("CUD-1", 100)))).json().get("id").asString();
        assertThat(owner.post(base + "/automations", Map.of("name", "Cudzy", "trigger", "ORDER_PLACED",
                "conditions", List.of(Map.of("type", "CONTAINS_PRODUCT", "productId", foreign)),
                "actions", List.of(Map.of("type", "MARK_PROCESSING")))).code()).isEqualTo("INVALID_PRODUCT");
        assertThat(other.get(base + "/automations").status()).isEqualTo(404);

        JsonNode big = shop.rule(Map.of("name", "Duże zamówienie", "trigger", "ORDER_PLACED",
                "conditions", List.of(Map.of("type", "ORDER_TOTAL_AT_LEAST", "amountMinor", 50000)),
                "actions", List.of(Map.of("type", "TAG_CUSTOMER", "tag", "VIP"),
                        Map.of("type", "NOTIFY_TEAM", "text", "Zapakuj starannie."),
                        Map.of("type", "ORDER_NOTE", "text", "Dołożyć gratis"))));
        JsonNode regular = shop.rule(Map.of("name", "Stały klient", "trigger", "ORDER_PLACED",
                "conditions", List.of(Map.of("type", "CUSTOMER_ORDER_COUNT_AT_LEAST", "count", 3)),
                "actions", List.of(Map.of("type", "TAG_CUSTOMER", "tag", "stały"))));
        JsonNode candles = shop.rule(Map.of("name", "Opłacone świece", "trigger", "ORDER_PAID",
                "conditions", List.of(Map.of("type", "CONTAINS_PRODUCT", "productId", candleProduct.get("id").asString())),
                "actions", List.of(Map.of("type", "MARK_PROCESSING"))));
        assertThat(candles.get("conditions").get(0).get("productName").asString()).isEqualTo("Świeca");
        assertThat(owner.get(base + "/automations").json().size()).isEqualTo(3);

        // A large order: the customer tagged, the team e-mailed, a note and an entry on the order's timeline
        String buyer = uniqueEmail("klientka");
        JsonNode first = shop.order(buyer, lamp, 2);
        String firstId = first.get("id").asString();
        var mail = emails.awaitEmail(ownerEmail, "Duże zamówienie: zamówienie nr " + first.get("number").asLong());
        assertThat(mail.htmlBody()).contains("Zapakuj starannie.", "615,00 zł", "Ola Nowak", "/zamowienia/" + firstId, "Automatyzacjach");
        await().atMost(Duration.ofSeconds(10)).until(() -> shop.runs(big) == 1);
        assertThat(shop.tags(first)).contains("VIP").doesNotContain("stały");
        JsonNode events = owner.get(base + "/orders/" + firstId).json().get("events");
        assertThat(events.toString()).contains("Automatyzacja „Duże zamówienie”: tag klienta „VIP”, e-mail do zespołu (1 osoba), notatka w zamówieniu",
                "Dołożyć gratis");
        JsonNode run = owner.get(base + "/automations/" + big.get("id").asString() + "/runs").json().get(0);
        assertThat(run.get("orderNumber").asLong()).isEqualTo(first.get("number").asLong());
        assertThat(run.get("failed").asBoolean()).isFalse();

        // Small orders do not match; the third order of the same customer makes them regular
        JsonNode second = shop.order(buyer, candle, 1);
        JsonNode third = shop.order(buyer, candle, 1);
        await().atMost(Duration.ofSeconds(10)).until(() -> shop.runs(regular) == 1);
        assertThat(shop.tags(third)).contains("VIP", "stały");
        assertThat(shop.runs(big)).isEqualTo(1);

        // Paid with a candle: accepted for processing, once — paying never happens twice, but the run is guarded anyway
        JsonNode paid = owner.post(base + "/orders/" + third.get("id").asString() + "/paid", Map.of("version", third.get("version").asLong())).json();
        assertThat(paid.get("paymentStatus").asString()).isEqualTo("PAID");
        await().atMost(Duration.ofSeconds(10)).until(() ->
                "PROCESSING".equals(owner.get(base + "/orders/" + third.get("id").asString()).json().get("status").asString()));
        assertThat(shop.runs(candles)).isEqualTo(1);
        assertThat(owner.get(base + "/orders/" + second.get("id").asString()).json().get("status").asString()).isEqualTo("NEW");

        // Switched off: a large order no longer triggers it
        assertThat(owner.put(base + "/automations/" + big.get("id").asString() + "/enabled", Map.of("enabled", false))
                .json().get("enabled").asBoolean()).isFalse();
        shop.order(buyer, lamp, 3);
        await().atMost(Duration.ofSeconds(10)).until(() -> shop.runs(regular) == 2);
        assertThat(shop.runs(big)).isEqualTo(1);
        assertThat(emails.count(ownerEmail, "Duże zamówienie: zamówienie nr")).isEqualTo(1);

        // Editing keeps the version check; deleting removes the rule and its history
        JsonNode current = owner.get(base + "/automations").json().get(1);
        Map<String, Object> edit = new HashMap<>(Map.of("name", "Stały klient (3+)", "trigger", "ORDER_PLACED",
                "conditions", List.of(Map.of("type", "CUSTOMER_ORDER_COUNT_AT_LEAST", "count", 3)),
                "actions", List.of(Map.of("type", "TAG_CUSTOMER", "tag", "stały")), "version", current.get("version").asLong()));
        assertThat(owner.put(base + "/automations/" + regular.get("id").asString(), edit).json().get("name").asString()).isEqualTo("Stały klient (3+)");
        assertThat(owner.put(base + "/automations/" + regular.get("id").asString(), edit).code()).isEqualTo("VERSION_CONFLICT");
        assertThat(owner.delete(base + "/automations/" + regular.get("id").asString()).status()).isEqualTo(204);
        assertThat(owner.get(base + "/automations").json().size()).isEqualTo(2);
    }
}
