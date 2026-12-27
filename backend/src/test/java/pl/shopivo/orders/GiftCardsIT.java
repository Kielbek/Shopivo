package pl.shopivo.orders;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import java.time.Duration;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpServletResponse;
import pl.shopivo.shared.tenancy.TenantContext;
import pl.shopivo.support.ApiClient;
import pl.shopivo.support.IntegrationTest;
import tools.jackson.databind.JsonNode;

/**
 * Gift cards: issued in the panel with a code shown once, typed at checkout into the discount code field, spent over
 * several orders (whole order, or part with the rest paid by the chosen method), returned to the card on cancel, corrected
 * and switched off by the merchant, invisible to other stores.
 */
class GiftCardsIT extends IntegrationTest {

    @Autowired
    private JdbcTemplate jdbc;

    @Autowired
    private GiftCards giftCards;

    private String host;
    private String shipping;

    private static String base(String t) {
        return "/api/v1/tenants/" + t;
    }

    private record Res(int status, JsonNode json) {
        String code() {
            return json == null || json.get("code") == null ? null : json.get("code").asString();
        }
    }

    private Res sf(String method, String path, Map<String, String> headers, Object body) throws Exception {
        var b = (switch (method) {
            case "GET" -> get("/api/v1/storefront" + path);
            case "DELETE" -> delete("/api/v1/storefront" + path);
            default -> post("/api/v1/storefront" + path);
        }).header("Host", host);
        headers.forEach(b::header);
        if (body != null) b.contentType(MediaType.APPLICATION_JSON).content(jsonMapper.writeValueAsString(body));
        MockHttpServletResponse r = mvc.perform(b.with(req -> {
            req.setRemoteAddr("198.25.0." + (int) (Math.random() * 250 + 1));
            return req;
        })).andReturn().getResponse();
        String c = r.getContentAsString(java.nio.charset.StandardCharsets.UTF_8);
        return new Res(r.getStatus(), c.isBlank() ? null : jsonMapper.readTree(c));
    }

    private String cart(String variant, int quantity) throws Exception {
        String token = sf("POST", "/cart", Map.of(), null).json().get("token").asString();
        assertThat(sf("POST", "/cart/items", Map.of("X-Cart-Token", token), Map.of("variantId", variant, "quantity", quantity)).status()).isEqualTo(200);
        return token;
    }

    private Res checkout(String cart, String payment, Long expectedGiftCard) throws Exception {
        Map<String, Object> body = new HashMap<>(Map.of("email", "karta@example.com", "phone", "600100200", "firstName", "Ola",
                "lastName", "Karta", "paymentMethod", payment, "shippingMethodId", shipping, "termsAccepted", true, "marketingConsent", false,
                "shippingAddress", Map.of("name", "Ola Karta", "line1", "ul. Krótka 1", "postalCode", "00-001", "city", "Warszawa", "countryCode", "PL")));
        if (expectedGiftCard != null) body.put("expectedGiftCardMinor", expectedGiftCard);
        return sf("POST", "/checkout", Map.of("X-Cart-Token", cart), body);
    }

    private Map<String, Object> order(String t, long number) {
        return TenantContext.callInTenant(UUID.fromString(t), () -> jdbc.queryForMap(
                "select id, payment_method, payment_status, payment_fee_minor, total_minor, gift_card_minor, paid_minor, version from orders where tenant_id = ? and number = ?",
                UUID.fromString(t), number));
    }

    @Test
    void cardIsIssuedSpentOverOrdersAndReturnedOnCancel() throws Exception {
        ApiClient owner = registeredUser(uniqueEmail("karty"));
        String slug = uniqueSlug("karty");
        String t = createStore(owner, "Sklep z kartami", slug);
        host = slug + ".shopivo.test";
        Map<String, Object> v = new HashMap<>(Map.of("optionValues", Map.of(), "sku", "K-1", "priceMinor", 6_000, "trackInventory", false,
                "allowBackorder", false, "initialStock", 0));
        String mug = owner.post(base(t) + "/products", Map.of("name", "Kubek", "status", "ACTIVE", "variants", List.of(v), "version", 0))
                .json().get("variants").get(0).get("id").asString();
        owner.post(base(t) + "/shipping-methods", Map.of("name", "Kurier", "type", "COURIER", "priceMinor", 1_000, "active", true, "version", 0));
        owner.put(base(t) + "/payment-settings", Map.of("bankTransferEnabled", true, "bankAccountHolder", "Sklep", "bankAccountNumber",
                "PL61109010140000071219812874", "codEnabled", true, "codFeeMinor", 500, "unpaidCancelDays", 7, "version", -1));
        publishStore(owner, t);
        shipping = sf("GET", "/checkout/options", Map.of(), null).json().get("shippingMethods").get(0).get("id").asString();

        // Panel: validation, then a card of 100 zł; the full code comes back once
        assertThat(owner.post(base(t) + "/gift-cards", Map.of("amountMinor", 50, "send", false)).code()).isEqualTo("INVALID_AMOUNT");
        assertThat(owner.post(base(t) + "/gift-cards", Map.of("amountMinor", 10_000, "send", true)).code()).isEqualTo("EMAIL_REQUIRED");
        var issued = owner.post(base(t) + "/gift-cards", Map.of("amountMinor", 10_000, "recipientName", "Ania", "message", "Wszystkiego dobrego",
                "send", false));
        assertThat(issued.status()).isEqualTo(201);
        String code = issued.json().get("code").asString();
        assertThat(code).matches("[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}");
        String cardId = issued.json().get("card").get("id").asString();
        assertThat(issued.json().get("card").get("last4").asString()).isEqualTo(code.substring(15));
        assertThat(issued.json().get("card").get("status").asString()).isEqualTo("ACTIVE");
        assertThat(owner.get(base(t) + "/gift-cards/" + cardId).body()).doesNotContain(code.substring(0, 9));
        // stored only as a hash and encrypted
        Map<String, Object> row = TenantContext.callInTenant(UUID.fromString(t),
                () -> jdbc.queryForMap("select code_hash, code_encrypted from gift_cards where id = ?", UUID.fromString(cardId)));
        assertThat(row.values().toString()).doesNotContain(code.replace("-", ""));
        assertThat(owner.get(base(t) + "/gift-cards?q=" + code.substring(15)).json().size()).isEqualTo(1);

        // A wrong code of the right form reads like a wrong discount code
        String first = cart(mug, 1);
        assertThat(sf("POST", "/cart/discount", Map.of("X-Cart-Token", first), Map.of("code", "AAAA-BBBB-CCCC-DDDD")).code())
                .isEqualTo("DISCOUNT_CODE_NOT_FOUND");
        // Typed in lower case with spaces
        var applied = sf("POST", "/cart/discount", Map.of("X-Cart-Token", first), Map.of("code", code.toLowerCase().replace("-", " ")));
        assertThat(applied.status()).isEqualTo(200);
        assertThat(applied.json().get("giftCard").get("balanceMinor").asLong()).isEqualTo(10_000);
        assertThat(applied.json().get("giftCards").asBoolean()).isTrue();

        // 60 + 10 delivery = 70 zł, the card covers it: paid with the card, no COD fee
        assertThat(checkout(first, "COD", 6_500L).code()).isEqualTo("PRICES_CHANGED");
        var placed = checkout(first, "COD", 7_000L);
        assertThat(placed.status()).isEqualTo(201);
        Map<String, Object> o1 = order(t, placed.json().get("number").asLong());
        assertThat(o1.get("payment_method")).isEqualTo("GIFT_CARD");
        assertThat(o1.get("payment_status")).isEqualTo("PAID");
        assertThat(o1.get("payment_fee_minor")).isEqualTo(0L);
        assertThat(o1.get("total_minor")).isEqualTo(7_000L);
        assertThat(o1.get("gift_card_minor")).isEqualTo(7_000L);
        assertThat(owner.get(base(t) + "/gift-cards/" + cardId).json().get("card").get("balanceMinor").asLong()).isEqualTo(3_000);
        var o1View = owner.get(base(t) + "/orders/" + o1.get("id"));
        assertThat(o1View.json().get("giftCardMinor").asLong()).isEqualTo(7_000);
        // Changing products would need the card recalculated: refused
        assertThat(owner.get(base(t) + "/orders/" + o1.get("id") + "/edit").json().get("itemsEditable").asBoolean()).isFalse();

        // Second order: 70 + 5 COD fee = 75 zł, the card has 30 zł left: 45 zł at delivery
        String second = cart(mug, 1);
        assertThat(sf("POST", "/cart/discount", Map.of("X-Cart-Token", second), Map.of("code", code)).json().get("giftCard").get("balanceMinor").asLong())
                .isEqualTo(3_000);
        // Paying "with the card" when it does not cover the order is refused
        assertThat(checkout(second, "GIFT_CARD", 3_000L).code()).isEqualTo("PAYMENT_REQUIRED");
        var partial = checkout(second, "COD", 3_000L);
        assertThat(partial.status()).isEqualTo(201);
        Map<String, Object> o2 = order(t, partial.json().get("number").asLong());
        assertThat(o2.get("payment_method")).isEqualTo("COD");
        assertThat(o2.get("payment_status")).isEqualTo("UNPAID");
        assertThat(o2.get("total_minor")).isEqualTo(7_500L);
        assertThat(o2.get("gift_card_minor")).isEqualTo(3_000L);
        var used = owner.get(base(t) + "/gift-cards/" + cardId).json();
        assertThat(used.get("card").get("balanceMinor").asLong()).isZero();
        assertThat(used.get("card").get("status").asString()).isEqualTo("USED");
        assertThat(used.get("transactions").size()).isEqualTo(3);

        // A used-up card is refused with a reason
        String third = cart(mug, 1);
        assertThat(sf("POST", "/cart/discount", Map.of("X-Cart-Token", third), Map.of("code", code)).code()).isEqualTo("GIFT_CARD_NOT_USABLE");

        // Canceling returns what each order took
        assertThat(owner.post(base(t) + "/orders/" + o2.get("id") + "/status", Map.of("status", "CANCELED", "version", o2.get("version"))).status())
                .isEqualTo(200);
        assertThat(owner.get(base(t) + "/gift-cards/" + cardId).json().get("card").get("balanceMinor").asLong()).isEqualTo(3_000);
        assertThat(owner.post(base(t) + "/orders/" + o1.get("id") + "/status", Map.of("status", "CANCELED", "version", o1.get("version"))).status())
                .isEqualTo(200);
        var back = owner.get(base(t) + "/gift-cards/" + cardId).json();
        assertThat(back.get("card").get("balanceMinor").asLong()).isEqualTo(10_000);
        assertThat(back.get("transactions").get(0).get("kind").asString()).isEqualTo("REFUNDED");
        assertThat(order(t, placed.json().get("number").asLong()).get("payment_status")).isEqualTo("REFUNDED");

        // Merchant's correction needs a reason; a disabled card cannot be used
        assertThat(owner.post(base(t) + "/gift-cards/" + cardId + "/adjust", Map.of("deltaMinor", -500)).code()).isEqualTo("NOTE_REQUIRED");
        assertThat(owner.post(base(t) + "/gift-cards/" + cardId + "/adjust", Map.of("deltaMinor", -20_000, "note", "x")).code()).isEqualTo("BALANCE_NEGATIVE");
        assertThat(owner.post(base(t) + "/gift-cards/" + cardId + "/adjust", Map.of("deltaMinor", -500, "note", "Reklamacja"))
                .json().get("card").get("balanceMinor").asLong()).isEqualTo(9_500);
        assertThat(owner.post(base(t) + "/gift-cards/" + cardId + "/disable", Map.of()).json().get("card").get("status").asString()).isEqualTo("DISABLED");
        assertThat(sf("POST", "/cart/discount", Map.of("X-Cart-Token", third), Map.of("code", code)).code()).isEqualTo("GIFT_CARD_NOT_USABLE");
        assertThat(owner.post(base(t) + "/gift-cards/" + cardId + "/enable", Map.of()).json().get("card").get("status").asString()).isEqualTo("ACTIVE");

        // A card applied, then switched off before the order: the order is refused, the cart can drop the card
        String fourth = cart(mug, 1);
        sf("POST", "/cart/discount", Map.of("X-Cart-Token", fourth), Map.of("code", code));
        owner.post(base(t) + "/gift-cards/" + cardId + "/disable", Map.of());
        assertThat(checkout(fourth, "COD", null).code()).isEqualTo("GIFT_CARD_INVALID");
        assertThat(sf("DELETE", "/cart/gift-card", Map.of("X-Cart-Token", fourth), null).json().get("giftCard").isNull()).isTrue();
        assertThat(checkout(fourth, "COD", null).status()).isEqualTo(201);

        // Another store sees nothing
        ApiClient other = registeredUser(uniqueEmail("karty-inny"));
        String t2 = createStore(other, "Inny sklep", uniqueSlug("karty-inny"));
        assertThat(other.get(base(t2) + "/gift-cards/" + cardId).status()).isEqualTo(404);
        assertThat(other.get(base(t2) + "/gift-cards").json().size()).isZero();
        assertThat(other.get(base(t) + "/gift-cards").status()).isIn(403, 404);
    }

    @Test
    void cardsBoughtInTheStoreAreIssuedAfterPaymentWithoutDiscounts() throws Exception {
        ApiClient owner = registeredUser(uniqueEmail("karty-sklep"));
        String slug = uniqueSlug("karty-sklep");
        String t = createStore(owner, "Sklep z kartami", slug);
        host = slug + ".shopivo.test";
        var cardProduct = owner.post(base(t) + "/products", Map.of("name", "Karta podarunkowa 100 zł", "type", "DIGITAL", "status", "ACTIVE", "version", 0,
                "variants", List.of(Map.of("optionValues", Map.of(), "priceMinor", 10_000, "trackInventory", false, "allowBackorder", false, "initialStock", 0)))).json();
        String cardProductId = cardProduct.get("id").asString();
        String cardVariant = cardProduct.get("variants").get(0).get("id").asString();
        var mugProduct = owner.post(base(t) + "/products", Map.of("name", "Kubek", "status", "ACTIVE", "version", 0, "variants", List.of(Map.of("optionValues",
                Map.of(), "sku", "K-2", "priceMinor", 6_000, "trackInventory", false, "allowBackorder", false, "initialStock", 0)))).json();
        String mug = mugProduct.get("variants").get(0).get("id").asString();
        owner.post(base(t) + "/shipping-methods", Map.of("name", "Kurier", "type", "COURIER", "priceMinor", 1_000, "active", true, "version", 0));
        owner.put(base(t) + "/payment-settings", Map.of("bankTransferEnabled", true, "bankAccountHolder", "Sklep", "bankAccountNumber",
                "PL61109010140000071219812874", "codEnabled", true, "codFeeMinor", 0, "unpaidCancelDays", 7, "version", -1));
        publishStore(owner, t);
        shipping = sf("GET", "/checkout/options", Map.of(), null).json().get("shippingMethods").get(0).get("id").asString();

        // Only a digital product can be a gift card
        assertThat(owner.put(base(t) + "/products/" + mugProduct.get("id").asString() + "/gift-card", Map.of("giftCard", true)).code())
                .isEqualTo("GIFT_CARD_DIGITAL");
        assertThat(owner.put(base(t) + "/products/" + cardProductId + "/gift-card", Map.of("giftCard", true)).json().get("giftCard").asBoolean()).isTrue();
        assertThat(owner.get(base(t) + "/products/" + cardProductId + "/gift-card").json().get("giftCard").asBoolean()).isTrue();
        owner.post(base(t) + "/discount-codes", Map.of("kind", "ORDER", "valueType", "PERCENT", "value", 10, "scope", "ALL", "productIds", List.of(),
                "categoryIds", List.of(), "excludeSale", false, "oncePerCustomer", false, "active", true, "code", "DZIESIEC"));
        String existing = owner.post(base(t) + "/gift-cards", Map.of("amountMinor", 5_000, "send", false)).json().get("code").asString();

        // Two cards and a mug: the code takes 10% off the mug only; a gift card cannot pay for gift cards
        String cart = cart(cardVariant, 2);
        assertThat(sf("POST", "/cart/items", Map.of("X-Cart-Token", cart), Map.of("variantId", mug, "quantity", 1)).status()).isEqualTo(200);
        assertThat(sf("POST", "/cart/discount", Map.of("X-Cart-Token", cart), Map.of("code", existing)).code()).isEqualTo("GIFT_CARD_FOR_GIFT_CARD");
        var withCode = sf("POST", "/cart/discount", Map.of("X-Cart-Token", cart), Map.of("code", "dziesiec"));
        assertThat(withCode.json().get("discount").get("amountMinor").asLong()).isEqualTo(600);
        var placed = checkout(cart, "BANK_TRANSFER", null);
        assertThat(placed.status()).isEqualTo(201);
        Map<String, Object> o = order(t, placed.json().get("number").asLong());
        assertThat(o.get("total_minor")).isEqualTo(26_400L);
        String orderId = o.get("id").toString();

        // Nothing before payment; after it two cards of 100 zł, e-mailed to the buyer
        assertThat(owner.get(base(t) + "/gift-cards/by-order/" + orderId).json().size()).isZero();
        assertThat(owner.post(base(t) + "/orders/" + orderId + "/paid", Map.of("version", o.get("version"))).status()).isEqualTo(200);
        await().atMost(Duration.ofSeconds(10)).until(() -> owner.get(base(t) + "/gift-cards/by-order/" + orderId).json().size() == 2);
        var bought = owner.get(base(t) + "/gift-cards/by-order/" + orderId).json();
        assertThat(bought.get(0).get("initialMinor").asLong()).isEqualTo(10_000);
        assertThat(bought.get(0).get("source").asString()).isEqualTo("ORDER");
        assertThat(bought.get(0).get("recipientEmail").asString()).isEqualTo("karta@example.com");
        await().atMost(Duration.ofSeconds(10)).until(() -> owner.get(base(t) + "/gift-cards/" + bought.get(1).get("id").asString()).json()
                .get("card").get("sentAt").isString());
        // Issuing again (another payment event) adds nothing
        TenantContext.runInTenant(UUID.fromString(t), () -> assertThat(giftCards.issueForPaidOrder(UUID.fromString(orderId))).isZero());

        // Canceling the order switches its cards off
        long version = order(t, placed.json().get("number").asLong()).get("version") instanceof Number n ? n.longValue() : 0;
        assertThat(owner.post(base(t) + "/orders/" + orderId + "/status", Map.of("status", "CANCELED", "version", version)).status()).isEqualTo(200);
        assertThat(owner.get(base(t) + "/gift-cards/by-order/" + orderId).json().get(0).get("status").asString()).isEqualTo("DISABLED");
    }
}
