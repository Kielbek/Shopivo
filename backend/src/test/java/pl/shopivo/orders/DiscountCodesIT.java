package pl.shopivo.orders;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletResponse;
import pl.shopivo.shared.tenancy.TenantContext;
import pl.shopivo.support.ApiClient;
import pl.shopivo.support.IntegrationTest;
import tools.jackson.databind.JsonNode;

/**
 * Discount codes of the four kinds (off products, off the order, buy X get Y, free delivery): computed on the server from
 * catalogue prices, checked again at checkout, spread over the order lines for VAT, limited by uses and per customer.
 */
class DiscountCodesIT extends IntegrationTest {

    @org.springframework.beans.factory.annotation.Autowired
    private org.springframework.jdbc.core.JdbcTemplate jdbc;

    private static String base(String t) {
        return "/api/v1/tenants/" + t;
    }

    private record Res(int status, JsonNode json) {
        String code() {
            return json == null || json.get("code") == null ? null : json.get("code").asString();
        }

        String detail() {
            return json == null || json.get("detail") == null ? "" : json.get("detail").asString();
        }
    }

    private Res sf(String method, String host, String path, Map<String, String> headers, Object body) throws Exception {
        var b = (switch (method) {
            case "GET" -> get("/api/v1/storefront" + path);
            case "DELETE" -> delete("/api/v1/storefront" + path);
            default -> post("/api/v1/storefront" + path);
        }).header("Host", host);
        headers.forEach(b::header);
        if (body != null) b.contentType(MediaType.APPLICATION_JSON).content(jsonMapper.writeValueAsString(body));
        MockHttpServletResponse r = mvc.perform(b.with(req -> {
            req.setRemoteAddr("198.24.0." + (int) (Math.random() * 250 + 1));
            return req;
        })).andReturn().getResponse();
        String c = r.getContentAsString(java.nio.charset.StandardCharsets.UTF_8);
        return new Res(r.getStatus(), c.isBlank() ? null : jsonMapper.readTree(c));
    }

    private static Map<String, Object> product(String name, String sku, long price, List<String> categories) {
        Map<String, Object> v = new HashMap<>(Map.of("optionValues", Map.of(), "sku", sku, "priceMinor", price, "trackInventory", false,
                "allowBackorder", false, "initialStock", 0));
        Map<String, Object> p = new HashMap<>(Map.of("name", name, "status", "ACTIVE", "variants", List.of(v), "version", 0));
        p.put("categoryIds", categories);
        return p;
    }

    private static Map<String, Object> code(String code, String kind, String valueType, long value) {
        Map<String, Object> m = new HashMap<>(Map.of("kind", kind, "value", value, "scope", "ALL", "productIds", List.of(),
                "categoryIds", List.of(), "excludeSale", false, "oncePerCustomer", false, "active", true));
        if (valueType != null) m.put("valueType", valueType);
        if (code != null) m.put("code", code);
        return m;
    }

    private String host;
    private String shipping;

    private String cart(Map<String, Integer> items) throws Exception {
        String token = sf("POST", host, "/cart", Map.of(), null).json().get("token").asString();
        for (var e : items.entrySet()) {
            assertThat(sf("POST", host, "/cart/items", Map.of("X-Cart-Token", token), Map.of("variantId", e.getKey(), "quantity", e.getValue())).status())
                    .isEqualTo(200);
        }
        return token;
    }

    private Res apply(String cart, String code) throws Exception {
        return sf("POST", host, "/cart/discount", Map.of("X-Cart-Token", cart), Map.of("code", code));
    }

    private Res checkout(String cart, String email) throws Exception {
        return sf("POST", host, "/checkout", Map.of("X-Cart-Token", cart), Map.of("email", email, "phone", "600100200", "firstName", "Ola",
                "lastName", "Kod", "paymentMethod", "COD", "shippingMethodId", shipping, "termsAccepted", true, "marketingConsent", false,
                "shippingAddress", Map.of("name", "Ola Kod", "line1", "ul. Krótka 1", "postalCode", "00-001", "city", "Warszawa", "countryCode", "PL")));
    }

    private Map<String, Object> order(String t, long number) {
        return TenantContext.callInTenant(UUID.fromString(t), () -> jdbc.queryForMap(
                "select id, discount_minor, discount_code, shipping_minor, subtotal_minor, total_minor, tax_minor, version from orders where tenant_id = ? and number = ?",
                UUID.fromString(t), number));
    }

    @Test
    void codesOfEveryKindAreComputedOnTheServer() throws Exception {
        ApiClient owner = registeredUser(uniqueEmail("kody"));
        String slug = uniqueSlug("kody");
        String t = createStore(owner, "Sklep z kodami", slug);
        host = slug + ".shopivo.test";
        String cat = owner.post(base(t) + "/categories", Map.of("name", "Buty", "visible", true, "version", 0)).json().get("id").asString();
        String shoes = owner.post(base(t) + "/products", product("Buty", "B-1", 10_000, List.of(cat))).json().get("variants").get(0).get("id").asString();
        String socks = owner.post(base(t) + "/products", product("Skarpety", "S-1", 3_000, List.of())).json().get("variants").get(0).get("id").asString();
        owner.post(base(t) + "/shipping-methods", Map.of("name", "Kurier", "type", "COURIER", "priceMinor", 1000, "active", true, "version", 0));
        owner.put(base(t) + "/payment-settings", Map.of("bankTransferEnabled", false, "codEnabled", true, "codFeeMinor", 0, "unpaidCancelDays", 7, "version", -1));
        publishStore(owner, t);
        shipping = sf("GET", host, "/checkout/options", Map.of(), null).json().get("shippingMethods").get(0).get("id").asString();

        // Panel: validation, codes unique regardless of case
        assertThat(owner.post(base(t) + "/discount-codes", code("Ź!", "ORDER", "PERCENT", 10)).code()).isEqualTo("INVALID_CODE");
        Map<String, Object> order10 = code("lato10", "ORDER", "PERCENT", 10);
        order10.put("minSubtotalMinor", 10_000);
        var created = owner.post(base(t) + "/discount-codes", order10);
        assertThat(created.status()).isEqualTo(201);
        assertThat(created.json().get("code").asString()).isEqualTo("LATO10");
        assertThat(created.json().get("status").asString()).isEqualTo("ACTIVE");
        assertThat(owner.post(base(t) + "/discount-codes", code("Lato10", "ORDER", "PERCENT", 5)).code()).isEqualTo("DISCOUNT_CODE_EXISTS");
        Map<String, Object> shoes20 = code("BUTY20", "PRODUCTS", "AMOUNT", 2_000);
        shoes20.put("scope", "CATEGORIES");
        shoes20.put("categoryIds", List.of(cat));
        owner.post(base(t) + "/discount-codes", shoes20);
        Map<String, Object> threeForTwo = code("2PLUS1", "BUY_X_GET_Y", "PERCENT", 100);
        threeForTwo.put("buyQuantity", 2);
        threeForTwo.put("getQuantity", 1);
        owner.post(base(t) + "/discount-codes", threeForTwo);
        owner.post(base(t) + "/discount-codes", code("DOSTAWA", "FREE_SHIPPING", null, 0));
        Map<String, Object> once = code("RAZ", "ORDER", "PERCENT", 5);
        once.put("oncePerCustomer", true);
        once.put("usageLimit", 1);
        String onceId = owner.post(base(t) + "/discount-codes", once).json().get("id").asString();

        // Unknown code, minimum order value
        String small = cart(Map.of(socks, 1));
        assertThat(apply(small, "NIEMA").code()).isEqualTo("DISCOUNT_CODE_NOT_FOUND");
        Res tooSmall = apply(small, " lato10 ");
        assertThat(tooSmall.code()).isEqualTo("DISCOUNT_CODE_NOT_APPLICABLE");
        assertThat(tooSmall.detail()).contains("od 100 zł").contains("brakuje 70 zł");

        // Off the order: 10% of 130 = 13 zł, spread over lines; VAT on what is paid
        String c1 = cart(Map.of(shoes, 1, socks, 1));
        JsonNode applied = apply(c1, "lato10").json();
        assertThat(applied.get("discount").get("amountMinor").asLong()).isEqualTo(1_300);
        assertThat(applied.get("discount").get("label").asString()).isEqualTo("−10% na zamówienie");
        Res placed = checkout(c1, "ola@example.com");
        assertThat(placed.status()).isEqualTo(201);
        assertThat(placed.json().get("totalMinor").asLong()).isEqualTo(13_000 - 1_300 + 1_000);
        Map<String, Object> o1 = order(t, placed.json().get("number").asLong());
        assertThat(o1.get("discount_minor")).isEqualTo(1_300L);
        assertThat(o1.get("discount_code")).isEqualTo("LATO10");
        // 23% VAT included in 117 zł of products + 10 zł delivery
        assertThat(((Number) o1.get("tax_minor")).longValue()).isEqualTo(Math.round(9_000 * 2_300 / 12_300.0) + Math.round(2_700 * 2_300 / 12_300.0)
                + Math.round(1_000 * 2_300 / 12_300.0));
        List<Long> lineDiscounts = TenantContext.callInTenant(UUID.fromString(t), () -> jdbc.queryForList(
                "select discount_minor from order_items where order_id = ? order by position", Long.class, o1.get("id")));
        assertThat(lineDiscounts).containsExactlyInAnyOrder(1_000L, 300L);

        // Off products: 20 zł off each pair of shoes (category), socks not covered
        String c2 = cart(Map.of(shoes, 2, socks, 1));
        assertThat(apply(c2, "buty20").json().get("discount").get("amountMinor").asLong()).isEqualTo(4_000);
        assertThat(apply(cart(Map.of(socks, 2)), "BUTY20").detail()).contains("nie obejmuje produktów w koszyku");

        // Buy 2, get the cheapest one free
        assertThat(apply(cart(Map.of(socks, 2)), "2plus1").detail()).contains("Dodaj jeszcze 1 szt.");
        JsonNode three = apply(cart(Map.of(shoes, 1, socks, 2)), "2PLUS1").json();
        assertThat(three.get("discount").get("amountMinor").asLong()).isEqualTo(3_000);
        assertThat(three.get("discount").get("label").asString()).isEqualTo("Kup 2, kolejny gratis");

        // Free delivery
        String c3 = cart(Map.of(socks, 1));
        assertThat(apply(c3, "dostawa").json().get("discount").get("freeShipping").asBoolean()).isTrue();
        Res free = checkout(c3, "ola@example.com");
        assertThat(free.json().get("totalMinor").asLong()).isEqualTo(3_000);
        assertThat(order(t, free.json().get("number").asLong()).get("shipping_minor")).isEqualTo(0L);

        // Removing a code
        String c4 = cart(Map.of(shoes, 1));
        apply(c4, "LATO10");
        assertThat(sf("DELETE", host, "/cart/discount", Map.of("X-Cart-Token", c4), null).json().get("discount").isNull()).isTrue();

        // Once per customer and a usage limit of 1; a canceled order gives the use back
        String c5 = cart(Map.of(socks, 1));
        apply(c5, "RAZ");
        Res first = checkout(c5, "jan@example.com");
        assertThat(first.status()).isEqualTo(201);
        String c6 = cart(Map.of(socks, 1));
        assertThat(apply(c6, "RAZ").detail()).contains("wykorzystany");
        assertThat(owner.get(base(t) + "/discount-codes/" + onceId).json().get("status").asString()).isEqualTo("USED_UP");
        Map<String, Object> o5 = order(t, first.json().get("number").asLong());
        assertThat(owner.post(base(t) + "/orders/" + o5.get("id") + "/status", Map.of("status", "CANCELED", "reason", "test",
                "version", o5.get("version"))).status()).isEqualTo(200);
        assertThat(owner.get(base(t) + "/discount-codes/" + onceId).json().get("usedCount").asInt()).isZero();
        assertThat(apply(c6, "RAZ").status()).isEqualTo(200);

        // The code stops applying between the cart and the order: nothing is ordered
        String c7 = cart(Map.of(shoes, 1));
        apply(c7, "LATO10");
        TenantContext.runInTenant(UUID.fromString(t), () -> jdbc.update("update discount_codes set active = false where tenant_id = ? and code = 'LATO10'",
                UUID.fromString(t)));
        Res refused = checkout(c7, "ola@example.com");
        assertThat(refused.status()).isEqualTo(409);
        assertThat(refused.code()).isEqualTo("DISCOUNT_CODE_INVALID");
        assertThat(sf("GET", host, "/cart", Map.of("X-Cart-Token", c7), null).json().get("discount").get("problem").asString()).contains("nieaktywny");

        // Automatic discount: no code, applies by itself to a cart that qualifies (here: from 3 items), shown by its title
        TenantContext.runInTenant(UUID.fromString(t), () -> jdbc.update("update discount_codes set active = false where tenant_id = ?", UUID.fromString(t)));
        Map<String, Object> auto = code(null, "ORDER", "PERCENT", 5);
        auto.put("method", "AUTOMATIC");
        auto.put("title", "Trzy sztuki taniej");
        auto.put("minQuantity", 3);
        var autoCreated = owner.post(base(t) + "/discount-codes", auto);
        assertThat(autoCreated.status()).isEqualTo(201);
        assertThat(autoCreated.json().get("code").isNull()).isTrue();
        assertThat(sf("GET", host, "/cart", Map.of("X-Cart-Token", cart(Map.of(socks, 2))), null).json().get("discount").isNull()).isTrue();
        String c8 = cart(Map.of(socks, 3));
        JsonNode autoCart = sf("GET", host, "/cart", Map.of("X-Cart-Token", c8), null).json().get("discount");
        assertThat(autoCart.get("automatic").asBoolean()).isTrue();
        assertThat(autoCart.get("name").asString()).isEqualTo("Trzy sztuki taniej");
        assertThat(autoCart.get("amountMinor").asLong()).isEqualTo(450);
        Map<String, Object> autoOrder = new HashMap<>(Map.of("email", "auto@example.com", "phone", "600100200", "firstName", "Ola", "lastName", "Auto",
                "paymentMethod", "COD", "shippingMethodId", shipping, "termsAccepted", true, "marketingConsent", false,
                "shippingAddress", Map.of("name", "Ola Auto", "line1", "ul. Krótka 1", "postalCode", "00-001", "city", "Warszawa", "countryCode", "PL")));
        autoOrder.put("expectedDiscountMinor", 450);
        Res autoPlaced = sf("POST", host, "/checkout", Map.of("X-Cart-Token", c8), autoOrder);
        assertThat(autoPlaced.status()).isEqualTo(201);
        assertThat(order(t, autoPlaced.json().get("number").asLong()).get("discount_code")).isEqualTo("Trzy sztuki taniej");
        // The customer saw a different discount (e.g. it ran out meanwhile) → nothing is ordered
        String c9 = cart(Map.of(socks, 3));
        autoOrder.put("expectedDiscountMinor", 999);
        assertThat(sf("POST", host, "/checkout", Map.of("X-Cart-Token", c9), autoOrder).code()).isEqualTo("PRICES_CHANGED");
        TenantContext.runInTenant(UUID.fromString(t), () -> jdbc.update("update discount_codes set active = false where tenant_id = ?", UUID.fromString(t)));

        // Buy shoes, get socks: buy and get items differ; 50% off each "get" piece; at most once per order
        Map<String, Object> bxgy = code("BUTYSKARPETY", "BUY_X_GET_Y", "PERCENT", 50);
        bxgy.put("scope", "CATEGORIES");
        bxgy.put("categoryIds", List.of(cat));
        bxgy.put("buyQuantity", 1);
        bxgy.put("getQuantity", 1);
        bxgy.put("getScope", "PRODUCTS");
        bxgy.put("getProductIds", List.of(owner.get(base(t) + "/products?page=0&size=10&q=Skarpety").json().get("items").get(0).get("id").asString()));
        bxgy.put("maxPerOrder", 1);
        assertThat(owner.post(base(t) + "/discount-codes", bxgy).status()).isEqualTo(201);
        assertThat(apply(cart(Map.of(socks, 2)), "BUTYSKARPETY").detail()).contains("objęte warunkiem");
        assertThat(apply(cart(Map.of(shoes, 1)), "BUTYSKARPETY").detail()).contains("Dodaj do koszyka produkt");
        // 2 pairs of shoes + 2 socks: once per order → one sock at −50%
        assertThat(apply(cart(Map.of(shoes, 2, socks, 2)), "BUTYSKARPETY").json().get("discount").get("amountMinor").asLong()).isEqualTo(1_500);
        // Amount condition: for 150 zł of shoes, one sock free
        bxgy.put("code", "ZAKUPY150");
        bxgy.remove("buyQuantity");
        bxgy.put("buyAmountMinor", 15_000);
        bxgy.put("value", 100);
        owner.post(base(t) + "/discount-codes", bxgy);
        assertThat(apply(cart(Map.of(shoes, 1, socks, 1)), "ZAKUPY150").detail()).contains("brakuje 50 zł");
        JsonNode gift = apply(cart(Map.of(shoes, 2, socks, 1)), "ZAKUPY150").json().get("discount");
        assertThat(gift.get("amountMinor").asLong()).isEqualTo(3_000);
        assertThat(gift.get("label").asString()).isEqualTo("Przy zakupie za 150 zł, 1 szt. gratis");

        // Free delivery only for rates up to 5 zł: the 10 zł courier is paid
        Map<String, Object> cheapShip = code("TANIAWYSYLKA", "FREE_SHIPPING", null, 0);
        cheapShip.put("freeShippingMaxMinor", 500);
        owner.post(base(t) + "/discount-codes", cheapShip);
        String c10 = cart(Map.of(socks, 1));
        apply(c10, "taniawysylka");
        assertThat(checkout(c10, "w@example.com").json().get("totalMinor").asLong()).isEqualTo(3_000 + 1_000);

        // The store switches the code field off (Sklep i zakupy): no new codes, an applied one stops counting
        owner.post(base(t) + "/discount-codes", code("WYLACZONE", "ORDER", "PERCENT", 10));
        String c11 = cart(Map.of(shoes, 1, socks, 1));
        assertThat(apply(c11, "wylaczone").status()).isEqualTo(200);
        Map<String, Object> checkoutPrefs = new java.util.HashMap<>(Map.of("phoneField", "OPTIONAL", "companyField", true, "noteField", true,
                "orderPrefix", "", "discountField", false, "marketingConsent", true));
        assertThat(owner.put(base(t) + "/preferences/checkout", checkoutPrefs).json().get("checkout").get("discountField").asBoolean()).isFalse();
        assertThat(apply(cart(Map.of(shoes, 1)), "wylaczone").code()).isEqualTo("DISCOUNT_CODES_OFF");
        assertThat(checkout(c11, "bezkodu@example.com").json().get("totalMinor").asLong()).isEqualTo(13_000 + 1_000);
        checkoutPrefs.put("discountField", true);
        owner.put(base(t) + "/preferences/checkout", checkoutPrefs);

        // Another account cannot see the store's codes
        assertThat(registeredUser(uniqueEmail("obcy")).get(base(t) + "/discount-codes").status()).isIn(403, 404);
    }

    @Test
    void singleUseCodesWorkOnceEach() throws Exception {
        ApiClient owner = registeredUser(uniqueEmail("jednorazowe"));
        String slug = uniqueSlug("jednorazowe");
        String t = createStore(owner, "Sklep z kartami", slug);
        host = slug + ".shopivo.test";
        String socks = owner.post(base(t) + "/products", product("Skarpety", "S-1", 3_000, List.of())).json().get("variants").get(0).get("id").asString();
        owner.post(base(t) + "/shipping-methods", Map.of("name", "Kurier", "type", "COURIER", "priceMinor", 1000, "active", true, "version", 0));
        owner.put(base(t) + "/payment-settings", Map.of("bankTransferEnabled", false, "codEnabled", true, "codFeeMinor", 0, "unpaidCancelDays", 7, "version", -1));
        publishStore(owner, t);
        shipping = sf("GET", host, "/checkout/options", Map.of(), null).json().get("shippingMethods").get(0).get("id").asString();
        String id = owner.post(base(t) + "/discount-codes", code("KARTA10", "ORDER", "PERCENT", 10)).json().get("id").asString();
        Map<String, Object> free = code(null, "FREE_SHIPPING", null, 0);
        free.put("method", "AUTOMATIC");
        free.put("title", "Darmowa dostawa");
        free.put("minSubtotalMinor", 100_000);
        String auto = owner.post(base(t) + "/discount-codes", free).json().get("id").asString();

        // Validation: count, prefix, only for a code discount
        assertThat(owner.post(base(t) + "/discount-codes/" + id + "/unique-codes", Map.of("count", 1001)).code()).isEqualTo("DISCOUNT_UNIQUE_COUNT");
        assertThat(owner.post(base(t) + "/discount-codes/" + id + "/unique-codes", Map.of("count", 2, "prefix", "ŻÓŁW")).code())
                .isEqualTo("DISCOUNT_UNIQUE_PREFIX");
        Map<String, Object> autoCodes = new HashMap<>(Map.of("count", 2));
        assertThat(owner.post(base(t) + "/discount-codes/" + auto + "/unique-codes", autoCodes).code()).isEqualTo("DISCOUNT_UNIQUE_AUTOMATIC");

        var made = owner.post(base(t) + "/discount-codes/" + id + "/unique-codes", Map.of("count", 50, "prefix", "kwiecien", "uniqueOnly", true));
        assertThat(made.status()).isEqualTo(200);
        assertThat(made.json().get("total").asInt()).isEqualTo(50);
        assertThat(made.json().get("uniqueOnly").asBoolean()).isTrue();
        java.util.Set<String> all = new java.util.HashSet<>();
        made.json().get("codes").forEach(c -> all.add(c.get("code").asString()));
        assertThat(all).hasSize(50).allMatch(c -> c.matches("KWIECIEN-[A-Z2-9]{8}"));
        String one = made.json().get("codes").get(0).get("code").asString();
        String two = made.json().get("codes").get(1).get("code").asString();
        var view = owner.get(base(t) + "/discount-codes/" + id).json();
        assertThat(view.get("uniqueTotal").asInt()).isEqualTo(50);
        assertThat(view.get("uniqueOnly").asBoolean()).isTrue();

        // The shared code is off; a single-use code works and is shown to the customer as typed
        String c1 = cart(Map.of(socks, 1));
        assertThat(apply(c1, "KARTA10").code()).isEqualTo("DISCOUNT_CODE_NOT_FOUND");
        Res applied = apply(c1, one.toLowerCase());
        assertThat(applied.status()).isEqualTo(200);
        assertThat(applied.json().get("discount").get("code").asString()).isEqualTo(one);
        assertThat(applied.json().get("discount").get("amountMinor").asLong()).isEqualTo(300);
        String c2 = cart(Map.of(socks, 1));
        assertThat(apply(c2, one).status()).isEqualTo(200);
        Res placed = checkout(c1, "ola@example.com");
        assertThat(placed.status()).isEqualTo(201);
        Map<String, Object> o1 = order(t, placed.json().get("number").asLong());
        assertThat(o1.get("discount_code")).isEqualTo(one);
        assertThat(o1.get("discount_minor")).isEqualTo(300L);

        // The other cart that held it meanwhile cannot order with it; a new cart cannot apply it
        Res late = checkout(c2, "jan@example.com");
        assertThat(late.status()).isEqualTo(409);
        assertThat(late.detail()).contains("wykorzystany");
        assertThat(apply(cart(Map.of(socks, 1)), one).detail()).contains("wykorzystany");
        assertThat(apply(cart(Map.of(socks, 1)), two).status()).isEqualTo(200);
        var list = owner.get(base(t) + "/discount-codes/" + id + "/unique-codes").json();
        assertThat(list.get("used").asInt()).isEqualTo(1);
        assertThat(list.get("codes").get(0).get("orderNumber").asLong()).isEqualTo(placed.json().get("number").asLong());

        // A discount's own code cannot repeat a single-use code
        assertThat(owner.post(base(t) + "/discount-codes", code(two, "ORDER", "PERCENT", 5)).code()).isEqualTo("DISCOUNT_CODE_EXISTS");

        // A canceled order gives the code back
        assertThat(owner.post(base(t) + "/orders/" + o1.get("id") + "/status", Map.of("status", "CANCELED", "reason", "test",
                "version", o1.get("version"))).status()).isEqualTo(200);
        assertThat(apply(cart(Map.of(socks, 1)), one).status()).isEqualTo(200);

        // The shared code back on; deleting unused codes keeps nothing used (none now)
        owner.post(base(t) + "/discount-codes/" + id + "/unique-codes", Map.of("uniqueOnly", false));
        assertThat(apply(cart(Map.of(socks, 1)), "KARTA10").status()).isEqualTo(200);
        var left = owner.delete(base(t) + "/discount-codes/" + id + "/unique-codes");
        assertThat(left.json().get("total").asInt()).isZero();
        assertThat(apply(cart(Map.of(socks, 1)), two).code()).isEqualTo("DISCOUNT_CODE_NOT_FOUND");

        // Another account cannot read them
        assertThat(registeredUser(uniqueEmail("obcy")).get(base(t) + "/discount-codes/" + id + "/unique-codes").status()).isIn(403, 404);
    }
}
