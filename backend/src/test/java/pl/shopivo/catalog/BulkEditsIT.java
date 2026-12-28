package pl.shopivo.catalog;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import pl.shopivo.support.ApiClient;
import pl.shopivo.support.IntegrationTest;
import tools.jackson.databind.JsonNode;

/** Prices and stock of many products at once: preview, apply, price history, stock movements, limits, tenants. */
class BulkEditsIT extends IntegrationTest {

    @org.springframework.beans.factory.annotation.Autowired
    MarkdownEnds markdownEnds;

    private static JsonNode product(ApiClient owner, String t, String name, long price, boolean track, int stock) {
        Map<String, Object> v = new HashMap<>(Map.of("optionValues", Map.of(), "priceMinor", price, "trackInventory", track,
                "allowBackorder", false, "initialStock", stock));
        var p = owner.post("/api/v1/tenants/" + t + "/products", Map.of("name", name, "status", "ACTIVE", "variants", List.of(v), "version", 0));
        assertThat(p.status()).as(p.body()).isEqualTo(201);
        return p.json();
    }

    private static Map<String, Object> prices(List<String> ids, String mode, Object percent, Object amount, String rounding, boolean previous,
            boolean apply) {
        Map<String, Object> change = new HashMap<>();
        change.put("mode", mode);
        change.put("percent", percent);
        change.put("amountMinor", amount);
        change.put("rounding", rounding);
        change.put("showPrevious", previous);
        return Map.of("ids", ids, "change", change, "apply", apply);
    }

    @Test
    void aMarkdownWithAnEndBringsThePriceBack() {
        ApiClient owner = registeredUser(uniqueEmail("koniec"));
        String t = createStore(owner, "Koniec", uniqueSlug("koniec"));
        String base = "/api/v1/tenants/" + t;
        JsonNode mug = product(owner, t, "Kubek", 10000, false, 0);
        JsonNode plate = product(owner, t, "Talerz", 20000, false, 0);
        String mugId = mug.get("id").asString();
        String plateId = plate.get("id").asString();
        String end = java.time.LocalDateTime.now(Products.WARSAW).plusDays(3).withSecond(0).withNano(0).toString();

        Map<String, Object> body = new HashMap<>(prices(List.of(mugId, plateId), "PERCENT", -20, null, "NONE", true, true));
        @SuppressWarnings("unchecked") Map<String, Object> change = (Map<String, Object>) body.get("change");
        change.put("endsAt", end);
        var r = owner.post(base + "/products/bulk/prices", body);
        assertThat(r.status()).as(r.body()).isEqualTo(200);
        var ends = owner.get(base + "/products/" + mugId + "/markdown");
        assertThat(ends.json().size()).isEqualTo(1);
        assertThat(ends.json().get(0).get("restorePriceMinor").asLong()).isEqualTo(10000);

        // A second markdown on top still ends at the price from before the first
        change.put("percent", -50);
        owner.post(base + "/products/bulk/prices", Map.of("ids", List.of(mugId), "change", change, "apply", true));
        assertThat(owner.get(base + "/products/" + mugId).json().get("variants").get(0).get("priceMinor").asLong()).isEqualTo(4000);

        // The plate's price is changed by hand in the meantime: that price stays
        owner.post(base + "/products/bulk/prices", prices(List.of(plateId), "SET", null, 15000, "NONE", false, true));
        assertThat(owner.get(base + "/products/" + plateId + "/markdown").json().size()).isZero();

        // The end passes
        markdownEnds.runOnce(java.time.Instant.now().plus(java.time.Duration.ofDays(4)));
        JsonNode mugNow = owner.get(base + "/products/" + mugId).json().get("variants").get(0);
        assertThat(mugNow.get("priceMinor").asLong()).isEqualTo(10000);
        assertThat(mugNow.get("compareAtMinor").isNull()).isTrue();
        assertThat(owner.get(base + "/products/" + plateId).json().get("variants").get(0).get("priceMinor").asLong()).isEqualTo(15000);
        assertThat(owner.get(base + "/products/" + mugId + "/markdown").json().size()).isZero();

        // Ending by hand, and the rules: only a reduction, in the future, at most a year
        change.put("percent", -10);
        owner.post(base + "/products/bulk/prices", Map.of("ids", List.of(mugId), "change", change, "apply", true));
        assertThat(owner.delete(base + "/products/" + mugId + "/markdown").json().get("variants").asInt()).isEqualTo(1);
        assertThat(owner.get(base + "/products/" + mugId).json().get("variants").get(0).get("priceMinor").asLong()).isEqualTo(10000);
        change.put("percent", 10);
        assertThat(owner.post(base + "/products/bulk/prices", Map.of("ids", List.of(mugId), "change", change, "apply", false)).code()).isEqualTo("NOT_A_MARKDOWN");
        change.put("percent", -10);
        change.put("endsAt", "2020-01-01T10:00");
        assertThat(owner.post(base + "/products/bulk/prices", Map.of("ids", List.of(mugId), "change", change, "apply", false)).code()).isEqualTo("INVALID_END");
        change.put("endsAt", java.time.LocalDateTime.now(Products.WARSAW).plusYears(2).withNano(0).toString());
        assertThat(owner.post(base + "/products/bulk/prices", Map.of("ids", List.of(mugId), "change", change, "apply", false)).code()).isEqualTo("INVALID_END");
    }

    @Test
    void onlyTheChosenVariantsOfAProductAreRepriced() {
        ApiClient owner = registeredUser(uniqueEmail("wariant"));
        String t = createStore(owner, "Wariant", uniqueSlug("wariant"));
        String base = "/api/v1/tenants/" + t;
        List<Map<String, Object>> vs = List.of("S", "M", "L").stream().map(size -> {
            Map<String, Object> v = new HashMap<>(Map.of("optionValues", Map.of("Rozmiar", size), "priceMinor", 10000, "trackInventory", false,
                    "allowBackorder", false, "initialStock", 0));
            return v;
        }).toList();
        var created = owner.post(base + "/products", Map.of("name", "Koszulka", "status", "ACTIVE",
                "options", List.of(Map.of("name", "Rozmiar", "values", List.of("S", "M", "L"))), "variants", vs, "version", 0));
        assertThat(created.status()).as(created.body()).isEqualTo(201);
        String id = created.json().get("id").asString();
        String large = created.json().get("variants").get(2).get("id").asString();

        Map<String, Object> body = new HashMap<>(prices(List.of(id), "PERCENT", -30, null, "NONE", true, true));
        body.put("variantIds", List.of(large));
        var r = owner.post(base + "/products/bulk/prices", body);
        assertThat(r.status()).as(r.body()).isEqualTo(200);
        assertThat(r.json().get("rows").size()).isEqualTo(1);
        JsonNode now = owner.get(base + "/products/" + id).json().get("variants");
        assertThat(now.get(0).get("priceMinor").asLong()).isEqualTo(10000);
        assertThat(now.get(1).get("priceMinor").asLong()).isEqualTo(10000);
        assertThat(now.get(2).get("priceMinor").asLong()).isEqualTo(7000);
        assertThat(now.get(2).get("compareAtMinor").asLong()).isEqualTo(10000);

        // A variant of another product does not count as a choice
        body.put("variantIds", List.of(java.util.UUID.randomUUID().toString()));
        assertThat(owner.post(base + "/products/bulk/prices", body).code()).isEqualTo("NOTHING_SELECTED");
    }

    @Test
    void pricesAndStockOfSelectedProductsChangeTogether() {
        ApiClient owner = registeredUser(uniqueEmail("zbiorczo"));
        String t = createStore(owner, "Zbiorczo", uniqueSlug("zbiorczo"));
        String base = "/api/v1/tenants/" + t;
        JsonNode mug = product(owner, t, "Kubek", 4990, true, 10);
        JsonNode plate = product(owner, t, "Talerz", 12900, true, 3);
        JsonNode ebook = product(owner, t, "Poradnik", 3900, false, 0);
        List<String> ids = List.of(mug.get("id").asString(), plate.get("id").asString(), ebook.get("id").asString());

        // Preview: -20%, ending in ,99, old price shown as the price before the reduction; nothing saved yet
        var preview = owner.post(base + "/products/bulk/prices", prices(ids, "PERCENT", -20, null, "END_99", true, false));
        assertThat(preview.status()).as(preview.body()).isEqualTo(200);
        assertThat(preview.json().get("changed").asInt()).isEqualTo(3);
        assertThat(preview.json().get("applied").asBoolean()).isFalse();
        JsonNode first = preview.json().get("rows").get(0); // sorted by name: Kubek
        assertThat(first.get("productName").asString()).isEqualTo("Kubek");
        assertThat(first.get("newPriceMinor").asLong()).isEqualTo(3999); // 39,92 → 39,99
        assertThat(first.get("newCompareAtMinor").asLong()).isEqualTo(4990);
        assertThat(owner.get(base + "/products/" + mug.get("id").asString()).json().get("variants").get(0).get("priceMinor").asLong()).isEqualTo(4990);

        // Apply: saved, the product version moved on, the price history records it
        var applied = owner.post(base + "/products/bulk/prices", prices(ids, "PERCENT", -20, null, "END_99", true, true));
        assertThat(applied.json().get("applied").asBoolean()).isTrue();
        JsonNode mugNow = owner.get(base + "/products/" + mug.get("id").asString()).json();
        assertThat(mugNow.get("version").asLong()).isGreaterThan(mug.get("version").asLong());
        JsonNode mugVariant = mugNow.get("variants").get(0);
        assertThat(mugVariant.get("priceMinor").asLong()).isEqualTo(3999);
        assertThat(mugVariant.get("compareAtMinor").asLong()).isEqualTo(4990);
        assertThat(mugVariant.get("lowestPrice30dMinor").asLong()).isEqualTo(4990);
        assertThat(owner.get(base + "/products/" + plate.get("id").asString()).json().get("variants").get(0).get("priceMinor").asLong())
                .isEqualTo(10299); // 103,20 → 102,99

        // Raising the price above the "price before" drops it (it would mislead)
        owner.post(base + "/products/bulk/prices", prices(List.of(mug.get("id").asString()), "SET", null, 5500, "NONE", false, true));
        JsonNode raised = owner.get(base + "/products/" + mug.get("id").asString()).json().get("variants").get(0);
        assertThat(raised.get("priceMinor").asLong()).isEqualTo(5500);
        assertThat(raised.get("compareAtMinor").isNull()).isTrue();

        // A price that would go to zero is refused with the product named; nothing changes
        var zero = owner.post(base + "/products/bulk/prices", prices(ids, "AMOUNT", null, -4000, "NONE", false, true));
        assertThat(zero.code()).isEqualTo("INVALID_PRICE");
        assertThat(zero.json().get("detail").asString()).contains("Poradnik");
        assertThat(owner.get(base + "/products/" + plate.get("id").asString()).json().get("variants").get(0).get("priceMinor").asLong()).isEqualTo(10299);
        assertThat(owner.post(base + "/products/bulk/prices", prices(ids, "PERCENT", 0, null, "NONE", false, false)).code()).isEqualTo("INVALID_PERCENT");

        // Stock: +5 for tracked variants, the digital one is skipped; a movement with the reason is recorded
        var stockPreview = owner.post(base + "/products/bulk/stock", Map.of("ids", ids, "change", Map.of("mode", "ADD", "quantity", 5), "apply", false));
        assertThat(stockPreview.status()).as(stockPreview.body()).isEqualTo(200);
        assertThat(stockPreview.json().get("changed").asInt()).isEqualTo(2);
        assertThat(stockPreview.json().get("skipped").asInt()).isEqualTo(1);
        owner.post(base + "/products/bulk/stock", Map.of("ids", ids, "change", Map.of("mode", "ADD", "quantity", 5), "apply", true));
        String mugVariantId = mugVariant.get("id").asString();
        assertThat(owner.get(base + "/products/" + mug.get("id").asString()).json().get("variants").get(0).get("onHand").asInt()).isEqualTo(15);
        JsonNode movement = owner.get(base + "/inventory/" + mugVariantId + "/movements").json().get(0);
        assertThat(movement.get("delta").asInt()).isEqualTo(5);
        assertThat(movement.get("reason").asString()).isEqualTo("RECEIPT");
        assertThat(movement.get("note").asString()).isEqualTo("Zmiana zbiorcza");

        // Taking away more than a product has is refused as a whole; SET sets every tracked variant
        var negative = owner.post(base + "/products/bulk/stock", Map.of("ids", ids, "change", Map.of("mode", "ADD", "quantity", -10), "apply", true));
        assertThat(negative.code()).isEqualTo("NEGATIVE_STOCK");
        assertThat(negative.json().get("detail").asString()).contains("Talerz");
        assertThat(owner.get(base + "/products/" + mug.get("id").asString()).json().get("variants").get(0).get("onHand").asInt()).isEqualTo(15);
        owner.post(base + "/products/bulk/stock", Map.of("ids", ids, "change", Map.of("mode", "SET", "quantity", 7), "apply", true));
        assertThat(owner.get(base + "/products/" + plate.get("id").asString()).json().get("variants").get(0).get("onHand").asInt()).isEqualTo(7);

        // Another store's products are not found and not changed
        ApiClient other = registeredUser(uniqueEmail("obcy"));
        String t2 = createStore(other, "Obcy", uniqueSlug("obcy"));
        var foreign = other.post("/api/v1/tenants/" + t2 + "/products/bulk/prices", prices(ids, "PERCENT", 50, null, "NONE", false, true));
        assertThat(foreign.json().get("changed").asInt()).isZero();
        assertThat(owner.get(base + "/products/" + plate.get("id").asString()).json().get("variants").get(0).get("priceMinor").asLong()).isEqualTo(10299);
    }
}
