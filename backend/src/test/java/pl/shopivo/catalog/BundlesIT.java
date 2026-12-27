package pl.shopivo.catalog;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;

import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import pl.shopivo.support.ApiClient;
import pl.shopivo.support.IntegrationTest;
import tools.jackson.databind.JsonNode;

/** Product bundles: stock derived from the components, orders reserve and write off the components, composition rules. */
class BundlesIT extends IntegrationTest {

    private static String base(String t) {
        return "/api/v1/tenants/" + t;
    }

    private static Map<String, Object> variant(String sku, long price, boolean track, int stock) {
        Map<String, Object> v = new HashMap<>();
        v.put("optionValues", Map.of());
        v.put("sku", sku);
        v.put("priceMinor", price);
        v.put("trackInventory", track);
        v.put("allowBackorder", false);
        v.put("initialStock", stock);
        return v;
    }

    private static JsonNode product(ApiClient owner, String t, String name, String type, Map<String, Object> variant) {
        var res = owner.post(base(t) + "/products", Map.of("name", name, "status", "ACTIVE", "type", type, "variants", List.of(variant), "version", 0));
        assertThat(res.status()).as(res.body()).isEqualTo(201);
        return res.json();
    }

    private static String variantOf(JsonNode product) {
        return product.get("variants").get(0).get("id").asString();
    }

    private static int stock(ApiClient owner, String t, JsonNode product) {
        return owner.get(base(t) + "/products/" + product.get("id").asString()).json().get("variants").get(0).get("available").asInt();
    }

    private static Map<String, Object> component(String variantId, int quantity) {
        return Map.of("variantId", variantId, "quantity", quantity);
    }

    private static Map<String, Object> customer(String shipping) {
        Map<String, Object> c = new HashMap<>();
        c.put("email", "zestaw@example.com");
        c.put("phone", "+48 600 100 200");
        c.put("firstName", "Ola");
        c.put("lastName", "Klientka");
        c.put("shippingAddress", Map.of("name", "Ola Klientka", "line1", "ul. Polna 2", "postalCode", "00-001", "city", "Warszawa", "countryCode", "PL"));
        c.put("shippingMethodId", shipping);
        c.put("paymentMethod", "COD");
        c.put("termsAccepted", true);
        c.put("marketingConsent", false);
        return c;
    }

    @Test
    void bundleStockFollowsComponentsAndOrdersMoveTheComponents() throws Exception {
        ApiClient owner = registeredUser(uniqueEmail("zestawy"));
        String slug = uniqueSlug("zestawy");
        String t = createStore(owner, "Sklep Zestawów", slug);
        JsonNode mug = product(owner, t, "Kubek", "PHYSICAL", variant("KUB-1", 3000, true, 10));
        JsonNode saucer = product(owner, t, "Spodek", "PHYSICAL", variant("SPO-1", 1500, true, 4));
        JsonNode spoon = product(owner, t, "Łyżeczka", "PHYSICAL", variant("LYZ-1", 500, false, 0));
        JsonNode ebook = product(owner, t, "Poradnik", "DIGITAL", variant(null, 2000, false, 0));
        JsonNode set = product(owner, t, "Zestaw śniadaniowy", "PHYSICAL", variant("ZES-1", 9900, true, 0));
        String bundleUrl = base(t) + "/products/" + set.get("id").asString() + "/bundle";
        var shipping = owner.post(base(t) + "/shipping-methods", Map.of("name", "Kurier", "type", "COURIER", "priceMinor", 1000, "active", true, "version", 0));
        owner.put(base(t) + "/payment-settings", Map.of("bankTransferEnabled", false, "codEnabled", true, "codFeeMinor", 0,
                "unpaidCancelDays", 7, "version", -1));

        assertThat(owner.get(bundleUrl).json().get("components").size()).isZero();

        // Rules: no self, no digital, no duplicates, quantity 1..100
        assertThat(owner.put(bundleUrl, Map.of("components", List.of(component(variantOf(set), 1)))).code()).isEqualTo("BUNDLE_SELF");
        assertThat(owner.put(bundleUrl, Map.of("components", List.of(component(variantOf(ebook), 1)))).code()).isEqualTo("BUNDLE_DIGITAL");
        assertThat(owner.put(bundleUrl, Map.of("components", List.of(component(variantOf(mug), 1), component(variantOf(mug), 2)))).code())
                .isEqualTo("DUPLICATE_COMPONENT");
        assertThat(owner.put(bundleUrl, Map.of("components", List.of(component(variantOf(mug), 0)))).code()).isEqualTo("INVALID_QUANTITY");

        var saved = owner.put(bundleUrl, Map.of("components", List.of(component(variantOf(mug), 3), component(variantOf(saucer), 1),
                component(variantOf(spoon), 2))));
        assertThat(saved.status()).as(saved.body()).isEqualTo(200);
        JsonNode view = saved.json();
        assertThat(view.get("components").size()).isEqualTo(3);
        assertThat(view.get("componentsPriceMinor").asLong()).isEqualTo(3 * 3000 + 1500 + 2 * 500);
        // min(10 / 3, 4 / 1); the untracked spoon does not limit
        assertThat(view.get("available").asInt()).isEqualTo(3);
        assertThat(stock(owner, t, set)).isEqualTo(3);

        // A component cannot be a bundle, and a bundle cannot go into another bundle
        String otherUrl = base(t) + "/products/" + mug.get("id").asString() + "/bundle";
        assertThat(owner.put(otherUrl, Map.of("components", List.of(component(variantOf(saucer), 1)))).code()).isEqualTo("BUNDLE_IN_BUNDLE");
        JsonNode gift = product(owner, t, "Prezent", "PHYSICAL", variant("PRE-1", 15000, true, 0));
        assertThat(owner.put(base(t) + "/products/" + gift.get("id").asString() + "/bundle",
                Map.of("components", List.of(component(variantOf(set), 1)))).code()).isEqualTo("BUNDLE_IN_BUNDLE");

        // Its stock is not set by hand and it is not listed in Magazyn
        assertThat(owner.post(base(t) + "/inventory/" + variantOf(set) + "/adjust", Map.of("mode", "SET", "quantity", 50, "reason", "CORRECTION")).code())
                .isEqualTo("BUNDLE_STOCK");
        assertThat(owner.get(base(t) + "/inventory?size=50").body()).doesNotContain(variantOf(set)).contains(variantOf(mug));

        // Receiving components raises the bundle's stock
        owner.post(base(t) + "/inventory/" + variantOf(mug) + "/adjust", Map.of("mode", "SET", "quantity", 30, "reason", "CORRECTION"));
        assertThat(stock(owner, t, set)).isEqualTo(4);

        // The storefront sees the stock and the composition
        publishStore(owner, t);
        String host = slug + ".shopivo.test";
        var r = mvc.perform(get("/api/v1/storefront/products/" + set.get("slug").asString()).header("Host", host)).andReturn().getResponse();
        JsonNode pub = jsonMapper.readTree(r.getContentAsString(StandardCharsets.UTF_8));
        assertThat(pub.get("variants").get(0).get("available").asBoolean()).isTrue();
        assertThat(pub.get("bundle").size()).isEqualTo(3);
        assertThat(pub.get("bundle").get(0).get("name").asString()).isEqualTo("Kubek");
        assertThat(pub.get("bundle").get(0).get("quantity").asInt()).isEqualTo(3);
        assertThat(pub.get("bundle").get(0).get("slug").asString()).isEqualTo(mug.get("slug").asString());

        // An order of 2 sets reserves the components: 6 mugs, 2 saucers
        var order = owner.post(base(t) + "/orders", Map.of("lines", List.of(Map.of("variantId", variantOf(set), "quantity", 2)),
                "customer", customer(shipping.json().get("id").asString())));
        assertThat(order.status()).as(order.body()).isEqualTo(201);
        JsonNode mugNow = owner.get(base(t) + "/products/" + mug.get("id").asString()).json().get("variants").get(0);
        assertThat(mugNow.get("reserved").asInt()).isEqualTo(6);
        assertThat(stock(owner, t, saucer)).isEqualTo(2);
        assertThat(stock(owner, t, set)).isEqualTo(2); // min(24 / 3, 2)
        // The order shows what goes into each set (order detail, packing slip)
        JsonNode parts = order.json().get("items").get(0).get("parts");
        assertThat(parts.size()).isEqualTo(3); // mug, saucer, untracked spoon
        assertThat(parts.get(0).get("name").asString()).isEqualTo(mug.get("name").asString());
        assertThat(parts.get(0).get("quantity").asInt()).isEqualTo(3);
        assertThat(parts.get(1).get("quantity").asInt()).isEqualTo(1);
        assertThat(owner.get(base(t) + "/orders/" + order.json().get("id").asString()).json().get("items").get(0).get("parts").size()).isEqualTo(3);
        // More than the components allow fails
        var tooMany = owner.post(base(t) + "/orders", Map.of("lines", List.of(Map.of("variantId", variantOf(set), "quantity", 3)),
                "customer", customer(shipping.json().get("id").asString())));
        assertThat(tooMany.code()).isEqualTo("INSUFFICIENT_STOCK");
        assertThat(stock(owner, t, saucer)).isEqualTo(2); // nothing half-reserved

        // While the order holds stock, the composition is locked; a component cannot be deleted at all
        assertThat(owner.put(bundleUrl, Map.of("components", List.of(component(variantOf(mug), 1)))).code()).isEqualTo("BUNDLE_HAS_OPEN_ORDERS");
        assertThat(owner.delete(base(t) + "/products/" + saucer.get("id").asString()).code()).isEqualTo("PRODUCT_IN_BUNDLE");

        // Shipping writes off the components
        String orderId = order.json().get("id").asString();
        var shipped = owner.post(base(t) + "/orders/" + orderId + "/status", Map.of("status", "SHIPPED", "version", order.json().get("version").asLong()));
        assertThat(shipped.json().get("status").asString()).as(shipped.body()).isEqualTo("SHIPPED");
        mugNow = owner.get(base(t) + "/products/" + mug.get("id").asString()).json().get("variants").get(0);
        assertThat(mugNow.get("onHand").asInt()).isEqualTo(24);
        assertThat(mugNow.get("reserved").asInt()).isZero();
        assertThat(owner.get(base(t) + "/inventory/" + variantOf(mug) + "/movements").body()).contains("SALE");

        // A second order canceled: its reservation goes back
        var second = owner.post(base(t) + "/orders", Map.of("lines", List.of(Map.of("variantId", variantOf(set), "quantity", 1)),
                "customer", customer(shipping.json().get("id").asString())));
        assertThat(stock(owner, t, saucer)).isEqualTo(1);
        owner.post(base(t) + "/orders/" + second.json().get("id").asString() + "/status",
                Map.of("status", "CANCELED", "reason", "Test", "version", second.json().get("version").asLong()));
        assertThat(stock(owner, t, saucer)).isEqualTo(2);
        assertThat(stock(owner, t, set)).isEqualTo(2);

        // Dissolved: a normal product again, stock counted by hand from zero
        var dissolved = owner.put(bundleUrl, Map.of("components", List.of()));
        assertThat(dissolved.status()).as(dissolved.body()).isEqualTo(200);
        assertThat(stock(owner, t, set)).isZero();
        assertThat(owner.post(base(t) + "/inventory/" + variantOf(set) + "/adjust", Map.of("mode", "SET", "quantity", 5, "reason", "CORRECTION")).status())
                .isEqualTo(200);
        assertThat(owner.delete(base(t) + "/products/" + saucer.get("id").asString()).status()).isEqualTo(204);
    }
}
