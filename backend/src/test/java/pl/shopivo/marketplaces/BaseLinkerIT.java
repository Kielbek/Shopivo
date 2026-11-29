package pl.shopivo.marketplaces;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import pl.shopivo.support.ApiClient;
import pl.shopivo.support.FakeBaseLinker;
import pl.shopivo.support.IntegrationTest;
import tools.jackson.databind.JsonNode;

/** BaseLinker: the store's catalogue goes to BaseLinker, marketplace sales come back as stock movements. */
class BaseLinkerIT extends IntegrationTest {

    private static String base(String t) {
        return "/api/v1/tenants/" + t;
    }

    private static Map<String, Object> variant(Map<String, String> values, String sku, long price, int stock, String ean) {
        Map<String, Object> v = new HashMap<>(Map.of("optionValues", values, "sku", sku, "priceMinor", price, "trackInventory", true,
                "allowBackorder", false, "initialStock", stock));
        if (ean != null) v.put("ean", ean);
        return v;
    }

    private static int onHand(ApiClient owner, String t, String productId, int i) {
        return owner.get(base(t) + "/products/" + productId).json().get("variants").get(i).get("onHand").asInt();
    }

    @Test
    void catalogueGoesToBaseLinkerAndMarketplaceSalesLowerTheStock() throws Exception {
        BASELINKER.reset();
        ApiClient owner = registeredUser(uniqueEmail("bl"));
        String t = createStore(owner, "Sklep BL", uniqueSlug("bl"));
        String bl = base(t) + "/integrations/baselinker";
        Map<String, Object> shirt = new HashMap<>(Map.of("name", "Koszulka", "description", "**Bawełna**", "status", "ACTIVE", "vatRateBps", 2300,
                "version", 0, "options", List.of(Map.of("name", "Rozmiar", "values", List.of("S", "M")))));
        shirt.put("variants", List.of(variant(Map.of("Rozmiar", "S"), "KOS-S", 7900, 4, null), variant(Map.of("Rozmiar", "M"), "KOS-M", 7900, 2, null)));
        String shirtId = owner.post(base(t) + "/products", shirt).json().get("id").asString();
        Map<String, Object> mug = new HashMap<>(Map.of("name", "Kubek", "status", "ACTIVE", "vatRateBps", 2300, "version", 0));
        mug.put("variants", List.of(variant(Map.of(), "KUB-1", 3900, 10, "5901234123457")));
        owner.post(base(t) + "/products", mug);
        Map<String, Object> draft = new HashMap<>(Map.of("name", "Szkic", "status", "DRAFT", "version", 0));
        draft.put("variants", List.of(variant(Map.of(), "SZ-1", 1000, 1, null)));
        owner.post(base(t) + "/products", draft);

        assertThat(owner.get(bl).json().get("connected").asBoolean()).isFalse();
        assertThat(owner.put(bl + "/token", Map.of("token", "zly-token-123")).code()).isEqualTo("BASELINKER_ERROR_BAD_TOKEN");
        assertThat(owner.put(bl + "/token", Map.of("token", "x")).code()).isEqualTo("INVALID_TOKEN");
        var connected = owner.put(bl + "/token", Map.of("token", FakeBaseLinker.TOKEN));
        assertThat(connected.status()).as(connected.body()).isEqualTo(200);
        JsonNode cat = connected.json().get(0);
        assertThat(cat.get("id").asLong()).isEqualTo(FakeBaseLinker.INVENTORY);
        assertThat(cat.get("priceGroups").get(0).get("name").asString()).isEqualTo("Standard (PLN)");
        assertThat(cat.get("warehouses").size()).as("only BaseLinker's own warehouses take stock").isEqualTo(1);
        assertThat(cat.get("warehouses").get(0).get("name").asString()).isEqualTo("Magazyn główny");
        assertThat(owner.get(bl).json().toString()).doesNotContain(FakeBaseLinker.TOKEN);
        assertThat(owner.post(bl + "/sync", Map.of()).code()).isEqualTo("BASELINKER_NOT_CONFIGURED");

        long v = owner.get(bl).json().get("version").asLong();
        assertThat(owner.put(bl + "/settings", Map.of("inventoryId", 999, "priceGroupId", FakeBaseLinker.PRICE_GROUP, "warehouseId", FakeBaseLinker.WAREHOUSE,
                "enabled", true, "version", v)).code()).isEqualTo("INVALID_CATALOGUE");
        assertThat(owner.put(bl + "/settings", Map.of("inventoryId", FakeBaseLinker.INVENTORY, "priceGroupId", FakeBaseLinker.PRICE_GROUP,
                "warehouseId", "shop_2334", "enabled", true, "version", v)).code()).isEqualTo("INVALID_WAREHOUSE");
        var configured = owner.put(bl + "/settings", Map.of("inventoryId", FakeBaseLinker.INVENTORY, "priceGroupId", FakeBaseLinker.PRICE_GROUP,
                "warehouseId", FakeBaseLinker.WAREHOUSE, "enabled", true, "version", v));
        assertThat(configured.status()).as(configured.body()).isEqualTo(200);

        // First run: a parent with two variants and a single product; drafts stay out
        var first = owner.post(bl + "/sync", Map.of());
        assertThat(first.status()).as(first.body()).isEqualTo(200);
        assertThat(first.json().get("status").asString()).isEqualTo("OK");
        assertThat(BASELINKER.calls("addInventoryProduct")).hasSize(4);
        JsonNode parent = BASELINKER.products.values().stream().filter(p -> !p.has("parent_id") && p.path("text_fields").path("name").asString().equals("Koszulka")).findFirst().orElseThrow();
        assertThat(parent.get("text_fields").get("description").asString()).isEqualTo("Bawełna");
        JsonNode small = BASELINKER.products.values().stream().filter(p -> "KOS-S".equals(p.path("sku").asString())).findFirst().orElseThrow();
        assertThat(small.has("parent_id")).isTrue();
        assertThat(small.get("prices").get(String.valueOf(FakeBaseLinker.PRICE_GROUP)).asDouble()).isEqualTo(79.0);
        assertThat(small.get("stock").get(FakeBaseLinker.WAREHOUSE).asInt()).isEqualTo(4);
        assertThat(small.get("tax_rate").asDouble()).isEqualTo(23.0);
        JsonNode mugBl = BASELINKER.products.values().stream().filter(p -> "KUB-1".equals(p.path("sku").asString())).findFirst().orElseThrow();
        assertThat(mugBl.get("ean").asString()).isEqualTo("5901234123457");
        assertThat(mugBl.has("parent_id")).isFalse();
        assertThat(BASELINKER.products.values().toString()).doesNotContain("SZ-1");
        assertThat(owner.get(bl).json().get("linkedProducts").asInt()).isEqualTo(3);

        // Second run: nothing changed — only prices and stock in bulk
        BASELINKER.calls.clear();
        owner.post(bl + "/sync", Map.of());
        assertThat(BASELINKER.calls("addInventoryProduct")).isEmpty();
        assertThat(BASELINKER.calls("updateInventoryProductsStock")).hasSize(1);
        assertThat(BASELINKER.calls("updateInventoryProductsPrices").getFirst().parameters().get("products").size()).isEqualTo(3);

        // A sale on Allegro (through BaseLinker) lowers the store's stock, once; orders from before the connection are left alone
        long smallId = BASELINKER.products.entrySet().stream().filter(e -> "KOS-S".equals(e.getValue().path("sku").asString())).findFirst().orElseThrow().getKey();
        long parentId = small.get("parent_id").asLong();
        long now = Instant.now().getEpochSecond();
        BASELINKER.addOrder(9001, now + 5, "allegro", parentId, String.valueOf(smallId), 3);
        BASELINKER.addOrder(8000, 1_000_000, "allegro", parentId, String.valueOf(smallId), 1);
        var withSale = owner.post(bl + "/sync", Map.of()).json();
        assertThat(withSale.get("salesApplied").asInt()).isEqualTo(1);
        assertThat(onHand(owner, t, shirtId, 0)).isEqualTo(1);
        assertThat(BASELINKER.stock.get(smallId).get(FakeBaseLinker.WAREHOUSE).asInt()).as("BaseLinker gets the stock back").isEqualTo(1);
        owner.post(bl + "/sync", Map.of());
        assertThat(onHand(owner, t, shirtId, 0)).as("each sale once").isEqualTo(1);
        assertThat(owner.get(bl).json().get("marketplaceSales").asInt()).isEqualTo(1);
        var movements = owner.get(base(t) + "/inventory/" + owner.get(base(t) + "/products/" + shirtId).json().get("variants").get(0).get("id").asString() + "/movements");
        assertThat(movements.body()).contains("BaseLinker").contains("BL-9001");

        // Other stores see nothing
        ApiClient other = registeredUser(uniqueEmail("bl-obcy"));
        createStore(other, "Obcy", uniqueSlug("bl-obcy"));
        assertThat(other.get(bl).status()).isEqualTo(404);
        assertThat(other.post(bl + "/sync", Map.of()).status()).isEqualTo(404);

        assertThat(owner.delete(bl).status()).isEqualTo(204);
        assertThat(owner.get(bl).json().get("connected").asBoolean()).isFalse();
    }
}
