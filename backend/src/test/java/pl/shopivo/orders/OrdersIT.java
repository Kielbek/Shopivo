package pl.shopivo.orders;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.Executors;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpServletResponse;
import pl.shopivo.orders.internal.OrderJobs;
import pl.shopivo.shared.tenancy.TenantContext;
import pl.shopivo.support.ApiClient;
import pl.shopivo.support.IntegrationTest;
import tools.jackson.databind.JsonNode;

class OrdersIT extends IntegrationTest {

    static final String IBAN = "PL61109010140000071219812874";

    @Autowired
    JdbcTemplate jdbc;
    @Autowired
    org.springframework.transaction.support.TransactionTemplate tx;
    @Autowired
    OrderJobs jobs;

    record Shop(ApiClient owner, String ownerEmail, String tenant, String host, String tracked, String digital, String shippingId) {
    }

    private static String base(String tenant) {
        return "/api/v1/tenants/" + tenant;
    }

    private Shop shop(int stock) {
        String email = uniqueEmail("seller");
        ApiClient owner = registeredUser(email);
        String slug = uniqueSlug("shop");
        String t = createStore(owner, "Sklep Sprzedażowy", slug);
        String tracked = product(owner, t, "Wazon", "WAZ-1", 12000, true, stock, "PHYSICAL");
        String digital = product(owner, t, "E-book", null, 2990, false, 0, "DIGITAL");
        var shipping = owner.post(base(t) + "/shipping-methods", Map.of("name", "Kurier InPost", "type", "COURIER", "priceMinor", 1599,
                "freeFromMinor", 50000, "active", true, "version", 0));
        assertThat(shipping.status()).as(shipping.body()).isEqualTo(201);
        var settings = owner.put(base(t) + "/payment-settings", Map.of("bankTransferEnabled", true, "bankAccountHolder", "Sklep Sp. z o.o.",
                "bankAccountNumber", "61 1090 1014 0000 0712 1981 2874", "codEnabled", true, "codFeeMinor", 500, "unpaidCancelDays", 7, "version", -1));
        assertThat(settings.status()).as(settings.body()).isEqualTo(200);
        assertThat(settings.json().get("bankAccountNumber").asString()).isEqualTo(IBAN);
        publishStore(owner, t);
        return new Shop(owner, email, t, slug + ".shopivo.test", tracked, digital, shipping.json().get("id").asString());
    }

    private String product(ApiClient owner, String t, String name, String sku, long price, boolean track, int stock, String type) {
        Map<String, Object> v = new HashMap<>();
        v.put("optionValues", Map.of());
        v.put("sku", sku);
        v.put("priceMinor", price);
        v.put("trackInventory", track);
        v.put("allowBackorder", false);
        v.put("initialStock", stock);
        var res = owner.post(base(t) + "/products", Map.of("name", name, "status", "ACTIVE", "type", type, "variants", List.of(v), "version", 0));
        assertThat(res.status()).as(res.body()).isEqualTo(201);
        return res.json().get("variants").get(0).get("id").asString();
    }

    @Test
    void partialCheckoutOrdersOnlySelectedLinesAndKeepsTheRest() throws Exception {
        Shop s = shop(5);
        String token = newCart(s.host());
        sf("POST", s.host(), "/cart/items", token, Map.of("variantId", s.digital(), "quantity", 1));
        sf("POST", s.host(), "/cart/items", token, Map.of("variantId", s.tracked(), "quantity", 2));
        Res none = sf("PATCH", s.host(), "/cart/selection", token, Map.of("variantIds", List.of()));
        assertThat(none.status()).as(none.body()).isEqualTo(200);
        assertThat(none.json().get("checkoutReady").asBoolean()).isFalse();
        var buyer = customer("koszyk@example.com", "BANK_TRANSFER", s.shippingId());
        assertThat(sf("POST", s.host(), "/checkout", token, buyer).code()).isEqualTo("EMPTY_CART");
        var digital = sf("PATCH", s.host(), "/cart/selection", token, Map.of("variantIds", List.of(s.digital()))).json();
        assertThat(digital.get("requiresShipping").asBoolean()).isFalse();
        assertThat(digital.get("subtotalMinor").asLong()).isEqualTo(2990);
        var selected = sf("PATCH", s.host(), "/cart/selection", token, Map.of("variantIds", List.of(s.tracked()))).json();
        assertThat(selected.get("lines").size()).isEqualTo(2);
        assertThat(selected.get("excludedVariantIds").get(0).asString()).isEqualTo(s.digital());
        assertThat(selected.get("subtotalMinor").asLong()).isEqualTo(24000);
        var stale = mvc.perform(post("/api/v1/storefront/checkout").header("Host", s.host())
                .header("X-Cart-Token", token).header("X-Cart-Lines", s.digital() + ":1")
                .contentType(MediaType.APPLICATION_JSON).content(jsonMapper.writeValueAsString(buyer))).andReturn().getResponse();
        assertThat(stale.getStatus()).isEqualTo(409);
        assertThat(stale.getContentAsString()).contains("CART_CHANGED");
        Res order = sf("POST", s.host(), "/checkout", token, buyer);
        assertThat(order.status()).as(order.body()).isEqualTo(201);
        assertThat(order.json().get("totalMinor").asLong()).isEqualTo(25599);
        String next = order.json().get("remainingCartToken").asString();
        var left = sf("GET", s.host(), "/cart", next, null).json();
        assertThat(left.get("lines").size()).isEqualTo(1);
        assertThat(left.get("lines").get(0).get("variantId").asString()).isEqualTo(s.digital());
        assertThat(left.get("subtotalMinor").asLong()).isEqualTo(2990);
        assertThat(sf("POST", s.host(), "/checkout", token, buyer).code()).isEqualTo("CART_ALREADY_ORDERED");
    }

    @Test
    void cartDistinguishesDigitalAndPhysicalShippingNeeds() throws Exception {
        Shop s = shop(5);
        String token = newCart(s.host());
        assertThat(sf("GET", s.host(), "/cart", token, null).json().get("requiresShipping").asBoolean()).isFalse();
        Res digital = sf("POST", s.host(), "/cart/items", token, Map.of("variantId", s.digital(), "quantity", 1));
        assertThat(digital.status()).isEqualTo(200);
        assertThat(digital.json().get("requiresShipping").asBoolean()).isFalse();
        Res mixed = sf("POST", s.host(), "/cart/items", token, Map.of("variantId", s.tracked(), "quantity", 1));
        assertThat(mixed.status()).isEqualTo(200);
        assertThat(mixed.json().get("requiresShipping").asBoolean()).isTrue();
        Res backToDigital = sf("PATCH", s.host(), "/cart/items/" + s.tracked(), token, Map.of("quantity", 0));
        assertThat(backToDigital.status()).isEqualTo(200);
        assertThat(backToDigital.json().get("requiresShipping").asBoolean()).isFalse();
    }

    // ---------------------------------------------------------------- storefront http helpers

    record Res(int status, JsonNode json, String body) {
        String code() {
            return json != null && json.has("code") ? json.get("code").asString() : null;
        }
    }

    private Res sf(String method, String host, String path, String cartToken, Object body) throws Exception {
        var builder = (method.equals("GET") ? get("/api/v1/storefront" + path) : method.equals("PATCH")
                ? org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch("/api/v1/storefront" + path)
                : post("/api/v1/storefront" + path)).header("Host", host);
        if (cartToken != null) builder.header(path.startsWith("/orders") ? "X-Order-Token" : "X-Cart-Token", cartToken);
        if (body != null) builder.contentType(MediaType.APPLICATION_JSON).content(jsonMapper.writeValueAsString(body));
        MockHttpServletResponse r = mvc.perform(builder.with(req -> {
            req.setRemoteAddr("192.0.2." + (int) (Math.random() * 250 + 1));
            return req;
        })).andReturn().getResponse();
        String content = r.getContentAsString(java.nio.charset.StandardCharsets.UTF_8);
        return new Res(r.getStatus(), content.isBlank() ? null : jsonMapper.readTree(content), content);
    }

    private String newCart(String host) throws Exception {
        Res r = sf("POST", host, "/cart", null, null);
        assertThat(r.status()).as(r.body()).isEqualTo(201);
        return r.json().get("token").asString();
    }

    private Map<String, Object> customer(String email, String payment, String shippingId) {
        Map<String, Object> c = new HashMap<>();
        c.put("email", email);
        c.put("phone", "+48 600 100 200");
        c.put("firstName", "Anna");
        c.put("lastName", "Klientka");
        c.put("shippingAddress", Map.of("name", "Anna Klientka", "line1", "ul. Piotrkowska 1", "postalCode", "90-001", "city", "Łódź", "countryCode", "PL"));
        c.put("shippingMethodId", shippingId);
        c.put("paymentMethod", payment);
        c.put("termsAccepted", true);
        c.put("marketingConsent", false);
        return c;
    }

    // ---------------------------------------------------------------- tests

    @Test
    void paidRuleAndPackingAreScopedAndVersioned() {
        Shop s = shop(6);
        String url = base(s.tenant());
        var rules = s.owner().get(url + "/order-rules").json();
        assertThat(rules.get("acceptPaid").asBoolean()).isFalse();
        var input = Map.of("acceptPaid", true, "shipOnScan", false, "reminderHours", 0, "staleDays", 3,
                "vipMinor", 1, "version", rules.get("version").asLong());
        assertThat(s.owner().put(url + "/order-rules", input).status()).isEqualTo(200);
        assertThat(s.owner().put(url + "/order-rules", input).status()).isEqualTo(409);
        var order = s.owner().post(url + "/orders", Map.of("lines", List.of(Map.of("variantId", s.tracked(), "quantity", 2)),
                "customer", customer("pack@example.com", "COD", s.shippingId()))).json();
        String path = url + "/orders/" + order.get("id").asString();
        var paid = s.owner().post(path + "/paid", Map.of("version", order.get("version").asLong())).json();
        assertThat(paid.get("status").asString()).isEqualTo("PROCESSING");
        assertThat(s.owner().get(path + "/packing").json().get("tag").asString()).isEqualTo("VIP");
        String item = paid.get("items").get(0).get("id").asString();
        var incomplete = Map.of("version",paid.get("version").asLong(),"counts",Map.of(item,1),"parcels",1);
        assertThat(s.owner().post(path + "/packing",incomplete).code()).isEqualTo("INCOMPLETE");
        var packed = Map.of("version",paid.get("version").asLong(),"counts",Map.of(item,2),"parcels",1);
        assertThat(s.owner().post(path + "/packing",packed).status()).isEqualTo(200);
        assertThat(s.owner().post(path + "/packing",packed).status()).isEqualTo(409);
        Shop other = shop(1);
        assertThat(other.owner().get(base(other.tenant()) + "/orders/" + order.get("id").asString() + "/packing").status()).isEqualTo(404);
    }

    @Test
    void storeShoppingPreferencesShapeCartCheckoutAndNumbering() throws Exception {
        Shop s = shop(10);
        ApiClient o = s.owner();
        String t = s.tenant();
        JsonNode defaults = o.get(base(t) + "/preferences").json();
        assertThat(defaults.get("checkout").get("phoneField").asString()).isEqualTo("OPTIONAL");
        assertThat(defaults.get("aftersale").get("returnDays").asInt()).isEqualTo(14);

        Map<String, Object> checkout = new HashMap<>();
        checkout.put("minOrderMinor", 29000L);
        checkout.put("maxQuantity", 2);
        checkout.put("phoneField", "REQUIRED");
        checkout.put("companyField", false);
        checkout.put("noteField", false);
        checkout.put("orderPrefix", "sk-");
        JsonNode saved = o.put(base(t) + "/preferences/checkout", checkout).json();
        assertThat(saved.get("checkout").get("orderPrefix").asString()).isEqualTo("SK-");
        Map<String, Object> bad = new HashMap<>(checkout);
        bad.put("orderPrefix", "ZA-DŁUGI#");
        assertThat(o.put(base(t) + "/preferences/checkout", bad).code()).isEqualTo("INVALID_ORDER_PREFIX");
        bad = new HashMap<>(checkout);
        bad.put("maxQuantity", 0);
        assertThat(o.put(base(t) + "/preferences/checkout", bad).code()).isEqualTo("INVALID_MAX_QUANTITY");
        assertThat(o.put(base(t) + "/preferences/aftersale", Map.of("returnDays", 7, "reviewsEnabled", true, "reviewsAutoMin", 0)).code())
                .as("never below the statutory 14 days").isEqualTo("INVALID_RETURN_DAYS");
        assertThat(o.put(base(t) + "/preferences/aftersale", Map.of("returnDays", 30, "reviewsEnabled", true, "reviewsAutoMin", 4)).json()
                .get("aftersale").get("returnDays").asInt()).isEqualTo(30);

        // Cart: quantity limit and the missing amount to the minimum order
        String cart = newCart(s.host());
        assertThat(sf("POST", s.host(), "/cart/items", cart, Map.of("variantId", s.tracked(), "quantity", 3)).code()).isEqualTo("QUANTITY_LIMIT");
        Res view = sf("POST", s.host(), "/cart/items", cart, Map.of("variantId", s.tracked(), "quantity", 2));
        assertThat(view.status()).as(view.body()).isEqualTo(200);
        assertThat(view.json().get("maxQuantity").asInt()).isEqualTo(2);
        assertThat(view.json().get("minimumMissingMinor").asLong()).isEqualTo(29000 - 24000);
        assertThat(view.json().get("checkoutReady").asBoolean()).isFalse();
        assertThat(sf("POST", s.host(), "/cart/items", cart, Map.of("variantId", s.tracked(), "quantity", 1)).code()).isEqualTo("QUANTITY_LIMIT");
        assertThat(sf("POST", s.host(), "/checkout", cart, customer("ola@example.com", "BANK_TRANSFER", s.shippingId())).code()).isEqualTo("MIN_ORDER");
        view = sf("POST", s.host(), "/cart/items", cart, Map.of("variantId", s.digital(), "quantity", 2));
        assertThat(view.json().get("minimumMissingMinor").isNull()).isTrue();

        // Checkout: phone required, company and note fields switched off
        Map<String, Object> noPhone = customer("ola@example.com", "BANK_TRANSFER", s.shippingId());
        noPhone.remove("phone");
        assertThat(sf("POST", s.host(), "/checkout", cart, noPhone).code()).isEqualTo("PHONE_REQUIRED");

        // Numbering: never back, then the next order carries the prefix in e-mails
        assertThat(o.get(base(t) + "/order-numbering").json().get("nextNumber").asLong()).isEqualTo(1001);
        assertThat(o.put(base(t) + "/order-numbering", Map.of("nextNumber", 1000)).code()).isEqualTo("NUMBER_TOO_LOW");
        assertThat(o.put(base(t) + "/order-numbering", Map.of("nextNumber", 5000)).json().get("nextNumber").asLong()).isEqualTo(5000);

        Map<String, Object> ok = customer("ola@example.com", "BANK_TRANSFER", s.shippingId());
        ok.put("billing", Map.of("invoice", true, "companyName", "Firma Oli", "taxId", "526-000-12-46"));
        ok.put("customerNote", "Proszę dzwonić");
        Res placed = sf("POST", s.host(), "/checkout", cart, ok);
        assertThat(placed.status()).as(placed.body()).isEqualTo(201);
        assertThat(placed.json().get("number").asLong()).isEqualTo(5000);
        assertThat(emails.awaitEmail("ola@example.com", "Potwierdzenie zamówienia nr SK-5000")).isNotNull();
        assertThat(o.put(base(t) + "/order-numbering", Map.of("nextNumber", 5000)).code()).isEqualTo("NUMBER_TOO_LOW");
        String id = TenantContext.callInTenant(UUID.fromString(t), () -> jdbc.queryForObject(
                "select id::text from orders where tenant_id = ? and number = 5000", String.class, UUID.fromString(t)));
        JsonNode order = o.get(base(t) + "/orders/" + id).json();
        assertThat(order.get("customerNote").isNull()).as("the note field was off").isTrue();
        assertThat(order.toString()).doesNotContain("Firma Oli");
    }


    @Test
    void shippingMethodsChooseTheCountriesTheyDeliverToAndCheckoutFollowsThem() throws Exception {
        Shop s = shop(5);
        ApiClient o = s.owner();
        String t = s.tenant();
        var countries = o.get(base(t) + "/shipping-countries").json();
        assertThat(countries.size()).isEqualTo(27);
        assertThat(countries.get(0).get("code").asString()).isEqualTo("PL");
        assertThat(o.get(base(t) + "/shipping-methods").json().get(0).get("countries").get(0).asString()).isEqualTo("PL");

        assertThat(o.post(base(t) + "/shipping-methods", Map.of("name", "USA", "type", "COURIER", "priceMinor", 9900, "active", true,
                "version", 0, "countries", List.of("US"))).json().get("code").asString()).isEqualTo("SHIPPING_COUNTRY_UNSUPPORTED");
        var abroad = o.post(base(t) + "/shipping-methods", Map.of("name", "Kurier UE", "type", "COURIER", "priceMinor", 4900, "active", true,
                "version", 0, "countries", List.of("de", "AT")));
        assertThat(abroad.status()).as(abroad.body()).isEqualTo(201);
        // kept in the list's order (Poland first, then by Polish name)
        assertThat(abroad.json().get("countries").toString()).isEqualTo("[\"AT\",\"DE\"]");
        String abroadId = abroad.json().get("id").asString();

        Res options = sf("GET", s.host(), "/checkout/options", null, null);
        assertThat(options.json().get("countries").toString()).contains("\"code\":\"PL\"").contains("\"code\":\"DE\"");
        List<String> codes = new ArrayList<>();
        options.json().get("countries").forEach(c -> codes.add(c.get("code").asString()));
        assertThat(codes).containsExactly("PL", "AT", "DE");

        String cart = newCart(s.host());
        assertThat(sf("POST", s.host(), "/cart/items", cart, Map.of("variantId", s.tracked(), "quantity", 1)).status()).isEqualTo(200);
        Map<String, Object> toBerlin = customer("hans@example.com", "BANK_TRANSFER", s.shippingId());
        toBerlin.put("shippingAddress", Map.of("name", "Hans Kunde", "line1", "Unter den Linden 1", "postalCode", "10115", "city", "Berlin", "countryCode", "DE"));
        // the Polish courier does not go to Germany
        assertThat(sf("POST", s.host(), "/checkout", cart, toBerlin).code()).isEqualTo("SHIPPING_COUNTRY_UNAVAILABLE");
        toBerlin.put("shippingMethodId", abroadId);
        Map<String, Object> badPostal = new HashMap<>(toBerlin);
        badPostal.put("shippingAddress", Map.of("name", "Hans Kunde", "line1", "Unter den Linden 1", "postalCode", "1011", "city", "Berlin", "countryCode", "DE"));
        assertThat(sf("POST", s.host(), "/checkout", cart, badPostal).code()).isEqualTo("INVALID_POSTAL_CODE");
        Map<String, Object> toPoland = customer("anna@example.com", "BANK_TRANSFER", abroadId);
        assertThat(sf("POST", s.host(), "/checkout", cart, toPoland).code()).isEqualTo("SHIPPING_COUNTRY_UNAVAILABLE");
        Res placed = sf("POST", s.host(), "/checkout", cart, toBerlin);
        assertThat(placed.status()).as(placed.body()).isEqualTo(201);
        long number = placed.json().get("number").asLong();
        String country = TenantContext.callInTenant(UUID.fromString(t), () -> tx.execute(st -> jdbc.queryForObject(
                "select shipping_address_json::jsonb->>'countryCode' from orders where tenant_id = ?::uuid and number = ?", String.class, t, number)));
        assertThat(country).isEqualTo("DE");

        // an update without countries keeps them
        var renamed = o.put(base(t) + "/shipping-methods/" + abroadId, Map.of("name", "Kurier Europa", "type", "COURIER", "priceMinor", 4900,
                "active", true, "version", abroad.json().get("version").asLong()));
        assertThat(renamed.status()).as(renamed.body()).isEqualTo(200);
        assertThat(renamed.json().get("countries").size()).isEqualTo(2);
    }

    @Test
    void storefrontCheckoutReservesStockAndMerchantFulfilsTheOrder() throws Exception {
        Shop s = shop(2);
        String cart = newCart(s.host());

        assertThat(sf("POST", s.host(), "/cart/items", cart, Map.of("variantId", s.tracked(), "quantity", 3)).code()).isEqualTo("INSUFFICIENT_STOCK");
        assertThat(sf("POST", s.host(), "/cart/items", cart, Map.of("variantId", s.tracked(), "quantity", 2)).status()).isEqualTo(200);
        Res view = sf("POST", s.host(), "/cart/items", cart, Map.of("variantId", s.digital(), "quantity", 1));
        assertThat(view.json().get("subtotalMinor").asLong()).isEqualTo(2 * 12000 + 2990);
        assertThat(view.json().get("checkoutReady").asBoolean()).isTrue();

        Res options = sf("GET", s.host(), "/checkout/options", null, null);
        assertThat(options.json().get("shippingMethods").size()).isEqualTo(1);
        assertThat(options.json().get("paymentMethods").size()).isEqualTo(2);

        // Server-side validation
        Map<String, Object> noTerms = customer("anna@example.com", "BANK_TRANSFER", s.shippingId());
        noTerms.put("termsAccepted", false);
        assertThat(sf("POST", s.host(), "/checkout", cart, noTerms).code()).isEqualTo("TERMS_REQUIRED");
        Map<String, Object> badPostal = customer("anna@example.com", "BANK_TRANSFER", s.shippingId());
        badPostal.put("shippingAddress", Map.of("name", "A", "line1", "x", "postalCode", "90001", "city", "Łódź"));
        assertThat(sf("POST", s.host(), "/checkout", cart, badPostal).code()).isEqualTo("INVALID_POSTAL_CODE");
        Map<String, Object> badNip = customer("anna@example.com", "BANK_TRANSFER", s.shippingId());
        badNip.put("billing", Map.of("invoice", true, "companyName", "Firma", "taxId", "1234567890"));
        assertThat(sf("POST", s.host(), "/checkout", cart, badNip).code()).isEqualTo("INVALID_NIP");
        assertThat(sf("POST", s.host(), "/checkout", cart, customer("anna@example.com", "MANUAL", s.shippingId())).code())
                .isEqualTo("PAYMENT_METHOD_UNAVAILABLE");

        Map<String, Object> ok = customer("Anna@Example.com", "BANK_TRANSFER", s.shippingId());
        ok.put("billing", Map.of("invoice", true, "companyName", "Pracownia Anny", "taxId", "526-000-12-46"));
        ok.put("marketingConsent", true);
        Res placed = sf("POST", s.host(), "/checkout", cart, ok);
        assertThat(placed.status()).as(placed.body()).isEqualTo(201);
        assertThat(placed.json().get("number").asLong()).isEqualTo(1001);
        long total = 2 * 12000 + 2990 + 1599;
        assertThat(placed.json().get("totalMinor").asLong()).isEqualTo(total);
        String orderToken = placed.json().get("orderToken").asString();
        assertThat(sf("POST", s.host(), "/checkout", cart, ok).code()).isEqualTo("CART_ALREADY_ORDERED");

        // Stock is reserved: nobody else can buy it
        String other = newCart(s.host());
        assertThat(sf("POST", s.host(), "/cart/items", other, Map.of("variantId", s.tracked(), "quantity", 1)).code()).isEqualTo("INSUFFICIENT_STOCK");

        // Customer confirmation page and e-mails
        Res status = sf("GET", s.host(), "/orders/status", orderToken, null);
        assertThat(status.status()).isEqualTo(200);
        assertThat(status.json().get("bankTransfer").get("bankAccountNumber").asString()).isEqualTo(IBAN);
        assertThat(sf("GET", s.host(), "/orders/status", "zly-token", null).status()).isEqualTo(404);
        assertThat(emails.awaitEmail("anna@example.com", "Potwierdzenie zamówienia nr 1001").textBody())
                .contains("61 1090 1014 0000 0712 1981 2874").contains("Wazon").contains("285,89 zł");
        assertThat(emails.awaitEmail("zamowienia@example.com", "Nowe zamówienie nr 1001").textBody()).contains("Anna Klientka");

        // Merchant side
        var list = s.owner().get(base(s.tenant()) + "/orders?q=1001").json();
        assertThat(list.get("totalItems").asInt()).isEqualTo(1);
        String orderId = list.get("items").get(0).get("id").asString();
        JsonNode order = s.owner().get(base(s.tenant()) + "/orders/" + orderId).json();
        assertThat(order.get("billing").get("taxId").asString()).isEqualTo("5260001246");
        // The exact terms the customer accepted are recorded with the order
        assertThat(order.get("termsAcceptedAt").isNull()).isFalse();
        var terms = s.owner().get(base(s.tenant()) + "/content/revisions/" + order.get("termsRevisionId").asString());
        assertThat(terms.status()).as(terms.body()).isEqualTo(200);
        assertThat(terms.json().get("body").asString()).contains("Prawo odstąpienia od umowy");
        assertThat(order.get("taxMinor").asLong()).isEqualTo(Math.round(24000 * 23 / 123.0) + Math.round(2990 * 23 / 123.0) + Math.round(1599 * 23 / 123.0));
        long version = order.get("version").asLong();
        assertThat(s.owner().post(base(s.tenant()) + "/orders/" + orderId + "/status", Map.of("status", "COMPLETED", "version", version)).code())
                .isEqualTo("INVALID_TRANSITION");
        String today = java.time.LocalDate.now(java.time.ZoneId.of("Europe/Warsaw")).toString();
        String summaryUrl = base(s.tenant()) + "/reports/summary?from=" + today + "&to=" + today;
        JsonNode pending = s.owner().get(summaryUrl).json().get("paymentTotals");
        assertThat(pending.get("unpaidOrders").asLong()).isEqualTo(1);
        assertThat(pending.get("unpaidMinor").asLong()).isEqualTo(order.get("totalMinor").asLong());
        assertThat(pending.get("paidMinor").asLong()).isZero();

        order = s.owner().post(base(s.tenant()) + "/orders/" + orderId + "/paid", Map.of("version", version)).json();
        assertThat(order.get("paymentStatus").asString()).isEqualTo("PAID");
        assertThat(s.owner().post(base(s.tenant()) + "/orders/" + orderId + "/paid", Map.of("version", version)).code()).isEqualTo("VERSION_CONFLICT");
        order = s.owner().post(base(s.tenant()) + "/orders/" + orderId + "/status",
                Map.of("status", "SHIPPED", "trackingNumber", "620000111222333", "version", order.get("version").asLong())).json();
        assertThat(order.get("status").asString()).isEqualTo("SHIPPED");
        var inventory = s.owner().get(base(s.tenant()) + "/inventory?q=WAZ").json().get("items").get(0);
        assertThat(inventory.get("onHand").asInt()).isZero();
        assertThat(inventory.get("reserved").asInt()).isZero();
        var movements = s.owner().get(base(s.tenant()) + "/inventory/" + s.tracked() + "/movements").json();
        assertThat(movements.get(0).get("reason").asString()).isEqualTo("SALE");
        assertThat(movements.get(0).get("reference").asString()).isEqualTo("Zamówienie #1001");
        assertThat(emails.awaitEmail("anna@example.com", "zostało wysłane").textBody()).contains("620000111222333");
        assertThat(s.owner().post(base(s.tenant()) + "/orders/" + orderId + "/status",
                Map.of("status", "CANCELED", "version", order.get("version").asLong())).code()).isEqualTo("INVALID_TRANSITION");
        order = s.owner().post(base(s.tenant()) + "/orders/" + orderId + "/notes", Map.of("message", "Klientka prosiła o ostrożne pakowanie")).json();
        order = s.owner().post(base(s.tenant()) + "/orders/" + orderId + "/status", Map.of("status", "COMPLETED", "version", order.get("version").asLong())).json();
        assertThat(order.get("events").toString()).contains("ostrożne pakowanie", "Status: wysłane");

        // Customers
        var customers = s.owner().get(base(s.tenant()) + "/customers").json().get("items");
        assertThat(customers.size()).isEqualTo(1);
        assertThat(customers.get(0).get("email").asString()).isEqualTo("anna@example.com");
        assertThat(customers.get(0).get("ordersCount").asInt()).isEqualTo(1);
        assertThat(customers.get(0).get("totalSpentMinor").asLong()).isEqualTo(total);
        // The first shipping address becomes the customer's default address
        assertThat(customers.get(0).get("address").get("city").asString()).isEqualTo("Łódź");
        assertThat(s.owner().get(base(s.tenant()) + "/customers/marketing-export.csv").body()).contains("anna@example.com");
        assertThat(s.owner().get(base(s.tenant()) + "/orders/stats").json().get("orders30d").asInt()).isEqualTo(1);
        // Best sellers of the period (overview): the order's lines, by revenue
        JsonNode top = s.owner().get(base(s.tenant()) + "/orders/top-products?days=30").json();
        assertThat(top.size()).isEqualTo(order.get("items").size());
        long sold = 0;
        for (JsonNode t : top) {
            assertThat(t.get("quantity").asLong()).isPositive();
            sold += t.get("revenueMinor").asLong();
        }
        assertThat(sold).isEqualTo(order.get("subtotalMinor").asLong());
        assertThat(top.get(0).get("revenueMinor").asLong()).isGreaterThanOrEqualTo(top.get(top.size() - 1).get("revenueMinor").asLong());

        // Reports of any period: today has the order, last month nothing; invalid and too long periods are refused
        String monthAgo = java.time.LocalDate.now(java.time.ZoneId.of("Europe/Warsaw")).minusDays(40).toString();
        String weekAgo = java.time.LocalDate.now(java.time.ZoneId.of("Europe/Warsaw")).minusDays(6).toString();
        JsonNode sum = s.owner().get(summaryUrl).json();
        JsonNode payments = sum.get("paymentTotals");
        assertThat(payments.get("paidOrders").asLong()).isEqualTo(1);
        assertThat(payments.get("paidMinor").asLong()).isEqualTo(order.get("totalMinor").asLong());
        assertThat(payments.get("unpaidMinor").asLong()).isZero();
        assertThat(payments.get("refundedOrders").asLong()).isZero();
        assertThat(sum.get("orders").asLong()).isEqualTo(1);
        assertThat(sum.get("revenueMinor").asLong()).isEqualTo(order.get("totalMinor").asLong());
        assertThat(sum.get("units").asLong()).isPositive();
        assertThat(sum.get("customers").asLong()).isEqualTo(1);
        assertThat(sum.get("newCustomers").asLong()).isEqualTo(1);
        assertThat(sum.get("returningCustomers").asLong()).isZero();
        assertThat(sum.get("bySource").get(0).get("key").asString()).isEqualTo("STOREFRONT");
        assertThat(sum.get("cartsConverted").asLong()).isEqualTo(1);
        JsonNode empty = s.owner().get(base(s.tenant()) + "/reports/summary?from=" + monthAgo + "&to=" + weekAgo).json();
        assertThat(empty.get("orders").asLong()).isZero();
        assertThat(s.owner().get(base(s.tenant()) + "/reports/daily?from=" + weekAgo + "&to=" + today).json().size()).isEqualTo(7);
        assertThat(s.owner().get(base(s.tenant()) + "/reports/top-products?from=" + today + "&to=" + today).json().size()).isEqualTo(top.size());
        assertThat(s.owner().get(base(s.tenant()) + "/reports/summary?from=" + today + "&to=" + weekAgo).code()).isEqualTo("INVALID_PERIOD");
        assertThat(s.owner().get(base(s.tenant()) + "/reports/daily?from=2020-01-01&to=" + today).code()).isEqualTo("PERIOD_TOO_LONG");
    }

    private String shippedOrder(Shop s, String email, int daysAgo) {
        var manual = s.owner().post(base(s.tenant()) + "/orders", Map.of("lines", List.of(Map.of("variantId", s.tracked(), "quantity", 1)),
                "customer", customer(email, "COD", s.shippingId())));
        assertThat(manual.status()).as(manual.body()).isEqualTo(201);
        String id = manual.json().get("id").asString();
        var shipped = s.owner().post(base(s.tenant()) + "/orders/" + id + "/status", Map.of("status", "SHIPPED", "version", manual.json().get("version").asLong()));
        assertThat(shipped.json().get("status").asString()).as(shipped.body()).isEqualTo("SHIPPED");
        TenantContext.runAsSystem(() -> jdbc.update("update orders set shipped_at = now() - make_interval(days => ?) where id = ?", daysAgo, UUID.fromString(id)));
        return id;
    }

    @Test
    void shippedOrdersCompleteByThemselvesWhenTheStoreWantsIt() throws Exception {
        Shop s = shop(10);
        String old = shippedOrder(s, "stara@example.com", 8);
        String recent = shippedOrder(s, "nowa@example.com", 2);

        // off by default: nothing changes
        jobs.completeShippedAt(Instant.now());
        assertThat(s.owner().get(base(s.tenant()) + "/orders/" + old).json().get("status").asString()).isEqualTo("SHIPPED");

        assertThat(s.owner().put(base(s.tenant()) + "/preferences/aftersale", Map.of("returnDays", 14, "reviewsEnabled", true, "reviewsAutoMin", 0,
                "autoCompleteDays", 5)).code()).isEqualTo("INVALID_AUTO_COMPLETE_DAYS");
        assertThat(s.owner().put(base(s.tenant()) + "/preferences/aftersale", Map.of("returnDays", 14, "reviewsEnabled", true, "reviewsAutoMin", 0,
                "autoCompleteDays", 7)).json().get("aftersale").get("autoCompleteDays").asInt()).isEqualTo(7);

        jobs.completeShippedAt(Instant.now());
        var done = s.owner().get(base(s.tenant()) + "/orders/" + old).json();
        assertThat(done.get("status").asString()).isEqualTo("COMPLETED");
        assertThat(done.toString()).contains("automatycznie, 7 dni po wysyłce");
        assertThat(s.owner().get(base(s.tenant()) + "/orders/" + recent).json().get("status").asString()).isEqualTo("SHIPPED");
    }

    private Map<String, Object> pausePrefs(boolean paused, String message, String resumeOn) {
        Map<String, Object> prefs = new HashMap<>();
        prefs.put("minOrderMinor", null);
        prefs.put("maxQuantity", null);
        prefs.put("phoneField", "OPTIONAL");
        prefs.put("companyField", true);
        prefs.put("noteField", true);
        prefs.put("orderPrefix", "");
        prefs.put("ordersPaused", paused);
        prefs.put("pauseMessage", message);
        prefs.put("ordersResumeOn", resumeOn);
        return prefs;
    }

    @Test
    void storeCanPauseTakingOrders() throws Exception {
        Shop s = shop(10);
        String tomorrow = java.time.LocalDate.now(java.time.ZoneId.of("Europe/Warsaw")).plusDays(1).toString();
        assertThat(s.owner().put(base(s.tenant()) + "/preferences/checkout", pausePrefs(true, null, "2020-01-01")).code())
                .isEqualTo("INVALID_RESUME_DATE");
        var saved = s.owner().put(base(s.tenant()) + "/preferences/checkout", pausePrefs(true, "Urlop do poniedziałku.", tomorrow)).json().get("checkout");
        assertThat(saved.get("ordersPaused").asBoolean()).isTrue();
        assertThat(saved.get("ordersResumeOn").asString()).isEqualTo(tomorrow);

        // the storefront cannot order; the customer sees the store's message
        String cart = newCart(s.host());
        sf("POST", s.host(), "/cart/items", cart, Map.of("variantId", s.tracked(), "quantity", 1));
        Res refused = sf("POST", s.host(), "/checkout", cart, customer("urlop@example.com", "COD", s.shippingId()));
        assertThat(refused.code()).isEqualTo("ORDERS_PAUSED");
        assertThat(refused.json().get("detail").asString()).isEqualTo("Urlop do poniedziałku.");
        // the merchant still enters orders by hand
        assertThat(s.owner().post(base(s.tenant()) + "/orders", Map.of("lines", List.of(Map.of("variantId", s.tracked(), "quantity", 1)),
                "customer", customer("telefon@example.com", "COD", s.shippingId()))).status()).isEqualTo(201);

        // switched off: orders again (a resume date only counts while paused)
        var resumed = s.owner().put(base(s.tenant()) + "/preferences/checkout", pausePrefs(false, null, tomorrow)).json().get("checkout");
        assertThat(resumed.get("ordersResumeOn").isNull()).isTrue();
        assertThat(sf("POST", s.host(), "/checkout", cart, customer("urlop@example.com", "COD", s.shippingId())).status()).isEqualTo(201);
    }

    @Test
    void giftMessageReachesTheOrderOnlyWhenTheStoreOffersIt() throws Exception {
        Shop s = shop(5);
        String cart = newCart(s.host());
        sf("POST", s.host(), "/cart/items", cart, Map.of("variantId", s.tracked(), "quantity", 1));
        Map<String, Object> buyer = customer("prezent@example.com", "COD", s.shippingId());
        buyer.put("giftMessage", "Wszystkiego najlepszego!");
        // not offered: the text is ignored
        assertThat(sf("POST", s.host(), "/checkout", cart, buyer).status()).isEqualTo(201);
        String first = s.owner().get(base(s.tenant()) + "/orders").json().get("items").get(0).get("id").asString();
        assertThat(s.owner().get(base(s.tenant()) + "/orders/" + first).json().get("giftMessage").isNull()).isTrue();

        Map<String, Object> prefs = pausePrefs(false, null, null);
        prefs.put("giftNote", true);
        assertThat(s.owner().put(base(s.tenant()) + "/preferences/checkout", prefs).json().get("checkout").get("giftNote").asBoolean()).isTrue();
        String cart2 = newCart(s.host());
        sf("POST", s.host(), "/cart/items", cart2, Map.of("variantId", s.tracked(), "quantity", 1));
        buyer.put("giftMessage", "x".repeat(301));
        assertThat(sf("POST", s.host(), "/checkout", cart2, buyer).code()).isEqualTo("GIFT_MESSAGE_TOO_LONG");
        buyer.put("giftMessage", "  Wszystkiego najlepszego, Kasiu! — Tomek  ");
        assertThat(sf("POST", s.host(), "/checkout", cart2, buyer).status()).isEqualTo(201);
        String second = s.owner().get(base(s.tenant()) + "/orders").json().get("items").get(0).get("id").asString();
        assertThat(s.owner().get(base(s.tenant()) + "/orders/" + second).json().get("giftMessage").asString())
                .isEqualTo("Wszystkiego najlepszego, Kasiu! — Tomek");
        var free = s.owner().get(base(s.tenant()) + "/orders/" + second).json();
        assertThat(free.get("giftFeeMinor").asLong()).isZero();

        // the merchant's own price of the note: added to the total (with VAT) only when the customer writes one
        prefs.put("giftNoteFeeMinor", 1_000_001);
        assertThat(s.owner().put(base(s.tenant()) + "/preferences/checkout", prefs).code()).isEqualTo("INVALID_GIFT_FEE");
        prefs.put("giftNoteFeeMinor", 500);
        assertThat(s.owner().put(base(s.tenant()) + "/preferences/checkout", prefs).json().get("checkout").get("giftNoteFeeMinor").asLong()).isEqualTo(500);
        assertThat(sf("GET", s.host(), "/store", null, null).json().get("preferences").get("checkout").get("giftNoteFeeMinor").asLong()).isEqualTo(500);
        String cart3 = newCart(s.host());
        sf("POST", s.host(), "/cart/items", cart3, Map.of("variantId", s.tracked(), "quantity", 1));
        assertThat(sf("POST", s.host(), "/checkout", cart3, buyer).json().get("totalMinor").asLong()).isEqualTo(free.get("totalMinor").asLong() + 500);
        String third = s.owner().get(base(s.tenant()) + "/orders").json().get("items").get(0).get("id").asString();
        var paid = s.owner().get(base(s.tenant()) + "/orders/" + third).json();
        assertThat(paid.get("giftFeeMinor").asLong()).isEqualTo(500);
        assertThat(paid.get("taxMinor").asLong()).isEqualTo(free.get("taxMinor").asLong() + 93); // 23% VAT included in 5,00 zł
        // no note written: no charge
        String cart4 = newCart(s.host());
        sf("POST", s.host(), "/cart/items", cart4, Map.of("variantId", s.tracked(), "quantity", 1));
        buyer.put("giftMessage", "   ");
        assertThat(sf("POST", s.host(), "/checkout", cart4, buyer).json().get("totalMinor").asLong()).isEqualTo(free.get("totalMinor").asLong());
    }

    @Test
    void giftWrappingIsChargedAtTheStoresPriceOnlyWhenChosen() throws Exception {
        Shop s = shop(5);
        Map<String, Object> buyer = customer("paczka@example.com", "COD", s.shippingId());
        buyer.put("giftWrap", true);
        // not offered: the choice is ignored
        String cart = newCart(s.host());
        sf("POST", s.host(), "/cart/items", cart, Map.of("variantId", s.tracked(), "quantity", 1));
        long plain = sf("POST", s.host(), "/checkout", cart, buyer).json().get("totalMinor").asLong();
        String first = s.owner().get(base(s.tenant()) + "/orders").json().get("items").get(0).get("id").asString();
        assertThat(s.owner().get(base(s.tenant()) + "/orders/" + first).json().get("giftWrap").asBoolean()).isFalse();

        Map<String, Object> prefs = pausePrefs(false, null, null);
        prefs.put("giftWrap", true);
        prefs.put("giftWrapFeeMinor", -1);
        assertThat(s.owner().put(base(s.tenant()) + "/preferences/checkout", prefs).code()).isEqualTo("INVALID_GIFT_WRAP_FEE");
        prefs.put("giftWrapFeeMinor", 1299);
        var saved = s.owner().put(base(s.tenant()) + "/preferences/checkout", prefs).json().get("checkout");
        assertThat(saved.get("giftWrap").asBoolean()).isTrue();
        assertThat(saved.get("giftWrapFeeMinor").asLong()).isEqualTo(1299);

        String cart2 = newCart(s.host());
        sf("POST", s.host(), "/cart/items", cart2, Map.of("variantId", s.tracked(), "quantity", 1));
        assertThat(sf("POST", s.host(), "/checkout", cart2, buyer).json().get("totalMinor").asLong()).isEqualTo(plain + 1299);
        String second = s.owner().get(base(s.tenant()) + "/orders").json().get("items").get(0).get("id").asString();
        var wrapped = s.owner().get(base(s.tenant()) + "/orders/" + second).json();
        assertThat(wrapped.get("giftWrap").asBoolean()).isTrue();
        assertThat(wrapped.get("giftWrapFeeMinor").asLong()).isEqualTo(1299);

        // not chosen: nothing charged
        buyer.put("giftWrap", false);
        String cart3 = newCart(s.host());
        sf("POST", s.host(), "/cart/items", cart3, Map.of("variantId", s.tracked(), "quantity", 1));
        assertThat(sf("POST", s.host(), "/checkout", cart3, buyer).json().get("totalMinor").asLong()).isEqualTo(plain);
    }

    @Test
    void productPageShowsRecentOrdersFromTheStoresThreshold() throws Exception {
        Shop s = shop(20);
        Map<String, Object> catalog = new HashMap<>(Map.of("soldOut", "SHOW", "defaultSort", "NEWEST", "pageSize", 12, "newBadgeDays", 0,
                "lowStockBadge", 3, "showStockCount", false, "saleBadge", "PERCENT", "soldCountMin", 4));
        assertThat(s.owner().put(base(s.tenant()) + "/preferences/catalog", catalog).code()).isEqualTo("INVALID_SOLD_COUNT");
        catalog.put("soldCountMin", 3);
        assertThat(s.owner().put(base(s.tenant()) + "/preferences/catalog", catalog).json().get("catalog").get("soldCountMin").asInt()).isEqualTo(3);
        Map<String, Object> manual = Map.of("lines", List.of(Map.of("variantId", s.tracked(), "quantity", 2)),
                "customer", customer("staly@example.com", "COD", s.shippingId()));
        for (int i = 0; i < 2; i++) assertThat(s.owner().post(base(s.tenant()) + "/orders", manual).status()).isEqualTo(201);
        // below the threshold: nothing to show (one or two sales are no social proof)
        assertThat(sf("GET", s.host(), "/products/wazon", null, null).json().get("soldRecently").isNull()).isTrue();
        assertThat(s.owner().post(base(s.tenant()) + "/orders", manual).status()).isEqualTo(201);
        // orders, not pieces: 3 orders of 2 pieces each
        assertThat(sf("GET", s.host(), "/products/wazon", null, null).json().get("soldRecently").asInt()).isEqualTo(3);
        // switched off: hidden again
        catalog.put("soldCountMin", 0);
        s.owner().put(base(s.tenant()) + "/preferences/catalog", catalog);
        assertThat(sf("GET", s.host(), "/products/wazon", null, null).json().get("soldRecently").isNull()).isTrue();
    }

    @Test
    void shareButtonsAreOffUntilTheStoreSwitchesThemOn() throws Exception {
        Shop s = shop(1);
        assertThat(sf("GET", s.host(), "/store", null, null).json().get("preferences").get("catalog").get("shareButtons").asBoolean()).isFalse();
        Map<String, Object> catalog = new HashMap<>(Map.of("soldOut", "SHOW", "defaultSort", "NEWEST", "pageSize", 12, "newBadgeDays", 0,
                "lowStockBadge", 3, "showStockCount", false, "saleBadge", "PERCENT", "shareButtons", true));
        assertThat(s.owner().put(base(s.tenant()) + "/preferences/catalog", catalog).json().get("catalog").get("shareButtons").asBoolean()).isTrue();
        assertThat(sf("GET", s.host(), "/store", null, null).json().get("preferences").get("catalog").get("shareButtons").asBoolean()).isTrue();
        // a client that does not know the setting (no field) switches it off, like the other on/off options
        catalog.remove("shareButtons");
        assertThat(s.owner().put(base(s.tenant()) + "/preferences/catalog", catalog).json().get("catalog").get("shareButtons").asBoolean()).isFalse();
    }

    @Test
    void boughtTogetherIsOffUntilTheStoreSwitchesItOn() throws Exception {
        Shop s = shop(1);
        assertThat(sf("GET", s.host(), "/store", null, null).json().get("preferences").get("catalog").get("boughtTogether").asBoolean()).isFalse();
        Map<String, Object> catalog = new HashMap<>(Map.of("soldOut", "SHOW", "defaultSort", "NEWEST", "pageSize", 12, "newBadgeDays", 0,
                "lowStockBadge", 3, "showStockCount", false, "saleBadge", "PERCENT", "boughtTogether", true));
        assertThat(s.owner().put(base(s.tenant()) + "/preferences/catalog", catalog).json().get("catalog").get("boughtTogether").asBoolean()).isTrue();
        assertThat(sf("GET", s.host(), "/store", null, null).json().get("preferences").get("catalog").get("boughtTogether").asBoolean()).isTrue();
        catalog.remove("boughtTogether");
        assertThat(s.owner().put(base(s.tenant()) + "/preferences/catalog", catalog).json().get("catalog").get("boughtTogether").asBoolean()).isFalse();
    }

    private int visit(String host, String ip, String ua, Map<String, Object> hit) throws Exception {
        return mvc.perform(post("/api/v1/storefront/visits").header("Host", host).header("User-Agent", ua)
                .contentType(MediaType.APPLICATION_JSON).content(jsonMapper.writeValueAsString(hit)).with(req -> {
                    req.setRemoteAddr(ip);
                    return req;
                })).andReturn().getResponse().getStatus();
    }

    @Test
    void storeCountsVisitsWithoutCookiesAndAttributesOrdersToTheirSource() throws Exception {
        Shop s = shop(5);
        String chrome = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36";
        String iphone = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
        String productId = null;
        for (var it : s.owner().get(base(s.tenant()) + "/products").json().get("items")) {
            if (it.get("name").asString().equals("Wazon")) productId = it.get("id").asString();
        }
        // visitor A: from Instagram, views the product, adds it to the cart, checks out and orders
        assertThat(visit(s.host(), "198.51.100.7", chrome, Map.of("event", "view", "type", "index", "path", "/?utm_source=instagram&utm_medium=social&utm_campaign=wiosna",
                "referrer", "https://l.instagram.com/"))).isEqualTo(204);
        visit(s.host(), "198.51.100.7", chrome, Map.of("event", "view", "type", "product", "path", "/produkt/wazon", "referrer", "https://" + s.host() + "/", "product", productId));
        visit(s.host(), "198.51.100.7", chrome, Map.of("event", "cart", "type", "product", "path", "/produkt/wazon", "product", productId));
        visit(s.host(), "198.51.100.7", chrome, Map.of("event", "view", "type", "checkout", "path", "/zamowienie"));
        String cart = newCart(s.host());
        sf("POST", s.host(), "/cart/items", cart, Map.of("variantId", s.tracked(), "quantity", 1));
        Res placed = sf("POST", s.host(), "/checkout", cart, customer("ruch@example.com", "COD", s.shippingId()));
        assertThat(placed.status()).as(placed.body()).isEqualTo(201);
        long number = placed.json().get("number").asLong();
        visit(s.host(), "198.51.100.7", chrome, Map.of("event", "view", "type", "order", "path", "/zamowienie/potwierdzenie", "order", number));
        // the same confirmation again (reload) does not count the order twice
        visit(s.host(), "198.51.100.7", chrome, Map.of("event", "view", "type", "order", "path", "/zamowienie/potwierdzenie", "order", number));
        // visitor B: from Google on a phone, searches and finds nothing
        visit(s.host(), "198.51.100.8", iphone, Map.of("event", "view", "type", "catalog", "path", "/szukaj?q=Kubek", "referrer", "https://www.google.pl/",
                "term", "  Kubek ", "results", 0));
        // not counted: a crawler, a merchant's preview without a type, and nonsense
        visit(s.host(), "198.51.100.9", "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)", Map.of("event", "view", "type", "index", "path", "/"));
        visit(s.host(), "198.51.100.9", chrome, Map.of("event", "view", "type", "<script>", "path", "/"));

        var today = java.time.LocalDate.now(java.time.ZoneId.of("Europe/Warsaw"));
        var report = s.owner().get(base(s.tenant()) + "/analytics/traffic?from=" + today + "&to=" + today);
        assertThat(report.status()).as(report.body()).isEqualTo(200);
        var t = report.json().get("totals");
        assertThat(t.get("visitors").asLong()).isEqualTo(2);
        assertThat(t.get("pageViews").asLong()).isEqualTo(6);
        assertThat(t.get("productViewers").asLong()).isEqualTo(1);
        assertThat(t.get("cartAdders").asLong()).isEqualTo(1);
        assertThat(t.get("checkouts").asLong()).isEqualTo(1);
        assertThat(t.get("buyers").asLong()).isEqualTo(1);
        assertThat(t.get("orders").asLong()).isEqualTo(1);
        assertThat(t.get("revenueMinor").asLong()).isEqualTo(placed.json().get("totalMinor").asLong());
        assertThat(report.json().get("sourceNames").toString()).contains("\"key\":\"SOCIAL\",\"name\":\"instagram\"").contains("\"name\":\"Google\"");
        assertThat(report.json().get("campaigns").get(0).get("key").asString()).isEqualTo("wiosna");
        assertThat(report.json().get("devices").toString()).contains("MOBILE").contains("DESKTOP");
        assertThat(report.json().get("products").get(0).get("views").asLong()).isEqualTo(1);
        assertThat(report.json().get("products").get(0).get("adds").asLong()).isEqualTo(1);
        assertThat(report.json().get("products").get(0).get("unitsSold").asLong()).isEqualTo(1);
        assertThat(report.json().get("missing").get(0).get("term").asString()).isEqualTo("kubek");
        // nothing that identifies a person is stored: no address, no browser string
        String stored = pl.shopivo.shared.tenancy.TenantContext.callInTenant(UUID.fromString(s.tenant()), () -> tx.execute(st -> jdbc.queryForList("select * from store_visitors where tenant_id = ?::uuid", s.tenant()).toString()));
        assertThat(stored).contains("SOCIAL").doesNotContain("198.51.100").doesNotContain("Chrome").doesNotContain("iPhone");
    }

    @Test
    void salesReportSplitsTheMoneyAndLeavesCanceledOrdersOut() throws Exception {
        Shop s = shop(10);
        String cart = newCart(s.host());
        sf("POST", s.host(), "/cart/items", cart, Map.of("variantId", s.tracked(), "quantity", 2));
        Res first = sf("POST", s.host(), "/checkout", cart, customer("sprzedaz@example.com", "COD", s.shippingId()));
        assertThat(first.status()).as(first.body()).isEqualTo(201);
        String cart2 = newCart(s.host());
        sf("POST", s.host(), "/cart/items", cart2, Map.of("variantId", s.tracked(), "quantity", 1));
        Res second = sf("POST", s.host(), "/checkout", cart2, customer("drugi@example.com", "COD", s.shippingId()));
        tools.jackson.databind.JsonNode row = null;
        for (var it : s.owner().get(base(s.tenant()) + "/orders").json().get("items")) {
            if (it.get("number").asLong() == second.json().get("number").asLong()) row = it;
        }
        var full = s.owner().get(base(s.tenant()) + "/orders/" + row.get("id").asString()).json();
        var canceled = s.owner().post(base(s.tenant()) + "/orders/" + full.get("id").asString() + "/status",
                Map.of("status", "CANCELED", "reason", "Test", "version", full.get("version").asLong()));
        assertThat(canceled.json().get("status").asString()).isEqualTo("CANCELED");

        var today = java.time.LocalDate.now(java.time.ZoneId.of("Europe/Warsaw"));
        var report = s.owner().get(base(s.tenant()) + "/analytics/sales?from=" + today + "&to=" + today);
        assertThat(report.status()).as(report.body()).isEqualTo(200);
        var t = report.json().get("totals");
        var o = first.json();
        assertThat(t.get("orders").asLong()).isEqualTo(1);
        assertThat(t.get("units").asLong()).isEqualTo(2);
        assertThat(t.get("totalMinor").asLong()).isEqualTo(o.get("totalMinor").asLong());
        assertThat(t.get("productsMinor").asLong() - t.get("discountsMinor").asLong() + t.get("shippingMinor").asLong() + t.get("feesMinor").asLong())
                .isEqualTo(t.get("totalMinor").asLong());
        assertThat(t.get("canceled").asLong()).isEqualTo(1);
        assertThat(t.get("canceledMinor").asLong()).isEqualTo(second.json().get("totalMinor").asLong());
        assertThat(t.get("customers").asLong()).isEqualTo(1);
        assertThat(report.json().get("daily").get(0).get("units").asLong()).isEqualTo(2);
        var cell = report.json().get("heatmap").get(0);
        assertThat(cell.get("orders").asLong()).isEqualTo(1);
        assertThat(cell.get("weekday").asInt()).isEqualTo(today.getDayOfWeek().getValue());
        // A short period also comes hour by hour for each of its days; the canceled order is left out of both
        var hourly = report.json().get("hourly");
        assertThat(hourly.size()).isEqualTo(1);
        assertThat(hourly.get(0).get("day").asString()).isEqualTo(today.toString());
        assertThat(hourly.get(0).get("hour").asInt()).isEqualTo(cell.get("hour").asInt());
        assertThat(hourly.get(0).get("orders").asLong()).isEqualTo(1);
        assertThat(report.json().get("payments").get(0).get("key").asString()).isEqualTo("COD");
        assertThat(report.json().get("sources").get(0).get("key").asString()).isEqualTo("STOREFRONT");
        assertThat(report.json().get("statuses").toString()).contains("CANCELED");
        var product = report.json().get("products").get(0);
        assertThat(product.get("units").asLong()).isEqualTo(2);
        assertThat(product.get("orders").asLong()).isEqualTo(1);
        var totals = s.owner().get(base(s.tenant()) + "/analytics/sales/totals?from=" + today + "&to=" + today);
        assertThat(totals.json().get("totalMinor").asLong()).isEqualTo(o.get("totalMinor").asLong());
    }

    @Test
    void productStatsCountProfitStockDaysAndProductsThatDoNotSell() throws Exception {
        Shop s = shop(10);
        String lamp = product(s.owner(), s.tenant(), "Lampa", "LAM-1", 25000, true, 5, "PHYSICAL");
        UUID tenant = UUID.fromString(s.tenant());
        pl.shopivo.shared.tenancy.TenantContext.callInTenant(tenant, () -> tx.execute(st -> {
            jdbc.update("update product_variants set cost_minor = 7000 where id = ?::uuid", s.tracked());
            return jdbc.update("update product_variants set cost_minor = 15000 where id = ?::uuid", lamp);
        }));
        String cart = newCart(s.host());
        sf("POST", s.host(), "/cart/items", cart, Map.of("variantId", s.tracked(), "quantity", 2));
        assertThat(sf("POST", s.host(), "/checkout", cart, customer("produkty@example.com", "COD", s.shippingId())).status()).isEqualTo(201);

        var today = java.time.LocalDate.now(java.time.ZoneId.of("Europe/Warsaw"));
        var report = s.owner().get(base(s.tenant()) + "/analytics/products?from=" + today + "&to=" + today);
        assertThat(report.status()).as(report.body()).isEqualTo(200);
        var vase = report.json().get("products").get(0);
        assertThat(vase.get("name").asString()).isEqualTo("Wazon");
        assertThat(vase.get("units").asLong()).isEqualTo(2);
        assertThat(vase.get("revenueMinor").asLong()).isEqualTo(24000);
        assertThat(vase.get("costMinor").asLong()).isEqualTo(14000);
        // 10 in stock, 2 reserved by the order: 8 left at 2 a day lasts 4 days
        assertThat(vase.get("available").asLong()).isEqualTo(8);
        assertThat(vase.get("daysOfStock").asLong()).isEqualTo(4);
        assertThat(report.json().get("runningOut").get(0).get("name").asString()).isEqualTo("Wazon");
        var idle = report.json().get("notSelling");
        assertThat(idle.size()).isEqualTo(1);
        assertThat(idle.get(0).get("name").asString()).isEqualTo("Lampa");
        assertThat(idle.get(0).get("stockCostMinor").asLong()).isEqualTo(75000);
        var t = report.json().get("totals");
        assertThat(t.get("revenueWithCostMinor").asLong() - t.get("costMinor").asLong()).isEqualTo(10000);
        assertThat(t.get("productsNotSelling").asLong()).isEqualTo(1);
        assertThat(t.get("unitsWithoutCost").asLong()).isZero();

        // the cost is kept from the day of sale: raising it later does not change the profit already made
        pl.shopivo.shared.tenancy.TenantContext.callInTenant(tenant, () -> tx.execute(st ->
                jdbc.update("update product_variants set cost_minor = 11000 where id = ?::uuid", s.tracked())));
        var later = s.owner().get(base(s.tenant()) + "/analytics/products?from=" + today + "&to=" + today);
        assertThat(later.json().get("products").get(0).get("costMinor").asLong()).isEqualTo(14000);
        // ...but the stock is valued at the current cost (8 left + 2 reserved on hand)
        assertThat(later.json().get("products").get(0).get("stockCostMinor").asLong()).isEqualTo(110000);
    }

    @Test
    void customerStatsTellNewFromReturningCustomers() throws Exception {
        Shop s = shop(10);
        for (String email : List.of("Staly@example.com", "staly@example.com", "nowy@example.com")) {
            String cart = newCart(s.host());
            sf("POST", s.host(), "/cart/items", cart, Map.of("variantId", s.tracked(), "quantity", 1));
            assertThat(sf("POST", s.host(), "/checkout", cart, customer(email, "COD", s.shippingId())).status()).isEqualTo(201);
        }
        // the regular customer's first order was placed 40 days ago (the same e-mail in another letter case is the same customer)
        UUID tenant = UUID.fromString(s.tenant());
        pl.shopivo.shared.tenancy.TenantContext.callInTenant(tenant, () -> tx.execute(st -> jdbc.update("""
                update orders set created_at = created_at - interval '40 days' where id = (
                  select id from orders where tenant_id = ?::uuid and lower(email) = 'staly@example.com' order by number limit 1)
                """, s.tenant())));

        var today = java.time.LocalDate.now(java.time.ZoneId.of("Europe/Warsaw"));
        var report = s.owner().get(base(s.tenant()) + "/analytics/customers?from=" + today + "&to=" + today);
        assertThat(report.status()).as(report.body()).isEqualTo(200);
        var t = report.json().get("totals");
        assertThat(t.get("customers").asLong()).isEqualTo(2);
        assertThat(t.get("newCustomers").asLong()).isEqualTo(1);
        assertThat(t.get("returningCustomers").asLong()).isEqualTo(1);
        assertThat(t.get("orders").asLong()).isEqualTo(2);
        assertThat(t.get("ordersReturning").asLong()).isEqualTo(1);
        assertThat(t.get("revenueNewMinor").asLong() + t.get("revenueReturningMinor").asLong()).isEqualTo(t.get("revenueMinor").asLong());
        assertThat(t.get("allCustomers").asLong()).isEqualTo(2);
        assertThat(t.get("repeatCustomers").asLong()).isEqualTo(1);
        assertThat(t.get("allOrders").asLong()).isEqualTo(3);
        assertThat(t.get("medianDaysToSecond").asDouble()).isBetween(39.9, 40.1);
        var day = report.json().get("daily").get(0);
        assertThat(day.get("firstOrders").asLong()).isEqualTo(1);
        assertThat(day.get("repeatOrders").asLong()).isEqualTo(1);
        assertThat(report.json().get("frequency").get(0).get("customers").asLong()).isEqualTo(1);
        assertThat(report.json().get("frequency").get(1).get("customers").asLong()).isEqualTo(1);
        assertThat(report.json().get("cities").get(0).get("name").asString()).isEqualTo("Łódź");
        assertThat(report.json().get("cities").get(0).get("customers").asLong()).isEqualTo(2);
        assertThat(report.json().get("countries").get(0).get("key").asString()).isEqualTo("PL");
        var top = report.json().get("top");
        assertThat(top.size()).isEqualTo(2);
        var regular = top.get(0).get("email").asString().equalsIgnoreCase("staly@example.com") ? top.get(0) : top.get(1);
        assertThat(regular.get("allOrders").asLong()).isEqualTo(2);
        assertThat(regular.get("orders").asLong()).isEqualTo(1);
        assertThat(regular.get("firstOrder").asString()).isEqualTo(today.minusDays(40).toString());
        // cohorts: this month's cohort holds the new customer; the regular one belongs to the month of the first order
        var cohorts = report.json().get("cohorts");
        assertThat(cohorts.size()).isEqualTo(12);
        long inCohorts = 0;
        for (var c : cohorts) inCohorts += c.get("size").asLong();
        assertThat(inCohorts).isEqualTo(2);
        assertThat(cohorts.get(11).get("active").size()).isEqualTo(1);
        var totals = s.owner().get(base(s.tenant()) + "/analytics/customers/totals?from=" + today + "&to=" + today);
        assertThat(totals.json().get("newCustomers").asLong()).isEqualTo(1);
    }

    @Test
    void marketingStatsCountCodesPromotionsNewsletterAndRecoveredCarts() throws Exception {
        Shop s = shop(10);
        String t = s.tenant();
        Map<String, Object> code = new HashMap<>(Map.of("code", "ZIMA10", "kind", "ORDER", "valueType", "PERCENT", "value", 10, "scope", "ALL",
                "productIds", List.of(), "categoryIds", List.of(), "excludeSale", false, "oncePerCustomer", false, "active", true));
        assertThat(s.owner().post(base(t) + "/discount-codes", code).status()).isEqualTo(201);
        var promo = s.owner().post(base(t) + "/promotions", Map.of("name", "Zimowa", "type", "PERCENT", "value", 20, "scope", "ALL",
                "productIds", List.of(), "categoryIds", List.of(), "endsAt", java.time.LocalDateTime.now(java.time.ZoneId.of("Europe/Warsaw")).plusDays(7).withNano(0).withSecond(0).toString()));
        assertThat(promo.status()).as(promo.body()).isEqualTo(201);

        String withCode = newCart(s.host());
        sf("POST", s.host(), "/cart/items", withCode, Map.of("variantId", s.tracked(), "quantity", 1));
        assertThat(sf("POST", s.host(), "/cart/discount", withCode, Map.of("code", "zima10")).status()).isEqualTo(200);
        Res first = sf("POST", s.host(), "/checkout", withCode, customer("kod@example.com", "COD", s.shippingId()));
        assertThat(first.status()).as(first.body()).isEqualTo(201);
        String plain = newCart(s.host());
        sf("POST", s.host(), "/cart/items", plain, Map.of("variantId", s.tracked(), "quantity", 2));
        Res second = sf("POST", s.host(), "/checkout", plain, customer("klik@example.com", "COD", s.shippingId()));
        assertThat(second.status()).isEqualTo(201);

        UUID tenant = UUID.fromString(t);
        UUID campaign = UUID.randomUUID(), subscriber = UUID.randomUUID();
        pl.shopivo.shared.tenancy.TenantContext.callInTenant(tenant, () -> tx.execute(st -> {
            // newsletter: one confirmed today, one who left today
            jdbc.update("insert into newsletter_subscribers (id, tenant_id, email, status, confirmed_at) values (?, ?::uuid, 'klik@example.com', 'CONFIRMED', now())",
                    subscriber, t);
            jdbc.update("""
                    insert into newsletter_subscribers (id, tenant_id, email, status, confirmed_at, unsubscribed_at)
                    values (?, ?::uuid, 'pa@example.com', 'UNSUBSCRIBED', now() - interval '90 days', now())""", UUID.randomUUID(), t);
            // a campaign sent an hour ago (but today in Poland, also just after midnight) whose link the second customer clicked before ordering
            jdbc.update("""
                    insert into newsletter_campaigns (id, tenant_id, subject, body, status, recipients_count, sent_count, sent_at)
                    values (?, ?::uuid, 'Zimowe nowości', 'x', 'SENT', 1, 1, greatest(now() - interval '1 hour', (date_trunc('day', now() at time zone 'Europe/Warsaw') at time zone 'Europe/Warsaw')))""", campaign, t);
            jdbc.update("insert into newsletter_deliveries (campaign_id, subscriber_id, tenant_id, email, status, sent_at) values (?, ?, ?::uuid, 'klik@example.com', 'SENT', now())",
                    campaign, subscriber, t);
            jdbc.update("insert into newsletter_clicks (tenant_id, campaign_id, subscriber_id, url, first_at) values (?::uuid, ?, ?, 'https://x/', greatest(now() - interval '30 minutes', (date_trunc('day', now() at time zone 'Europe/Warsaw') at time zone 'Europe/Warsaw') + interval '1 second'))",
                    t, campaign, subscriber);
            // the first order came from a cart restored by the reminder link
            return jdbc.update("""
                    update carts set recovered_from = id where tenant_id = ?::uuid
                      and order_id = (select id from orders where tenant_id = ?::uuid and lower(email) = 'kod@example.com')""", t, t);
        }));

        var today = java.time.LocalDate.now(java.time.ZoneId.of("Europe/Warsaw"));
        var report = s.owner().get(base(t) + "/analytics/marketing?from=" + today + "&to=" + today);
        assertThat(report.status()).as(report.body()).isEqualTo(200);
        var tot = report.json().get("totals");
        assertThat(tot.get("orders").asLong()).isEqualTo(2);
        assertThat(tot.get("codeOrders").asLong()).isEqualTo(1);
        assertThat(tot.get("codeRevenueMinor").asLong()).isEqualTo(first.json().get("totalMinor").asLong());
        assertThat(tot.get("discountsMinor").asLong()).isPositive();
        assertThat(tot.get("subscribers").asLong()).isEqualTo(1);
        assertThat(tot.get("subscribed").asLong()).isEqualTo(1);
        assertThat(tot.get("unsubscribed").asLong()).isEqualTo(1);
        assertThat(tot.get("campaigns").asLong()).isEqualTo(1);
        assertThat(tot.get("clickers").asLong()).isEqualTo(1);
        assertThat(tot.get("campaignOrders").asLong()).isEqualTo(1);
        assertThat(tot.get("campaignRevenueMinor").asLong()).isEqualTo(second.json().get("totalMinor").asLong());
        assertThat(tot.get("recoveredOrders").asLong()).isEqualTo(1);
        assertThat(tot.get("recoveredRevenueMinor").asLong()).isEqualTo(first.json().get("totalMinor").asLong());
        var c = report.json().get("codes").get(0);
        assertThat(c.get("code").asString()).isEqualTo("ZIMA10");
        assertThat(c.get("orders").asLong()).isEqualTo(1);
        assertThat(c.get("newCustomers").asLong()).isEqualTo(1);
        var p = report.json().get("promotions").get(0);
        assertThat(p.get("name").asString()).isEqualTo("Zimowa");
        assertThat(p.get("orders").asLong()).isEqualTo(2);
        assertThat(p.get("units").asLong()).isEqualTo(3);
        assertThat(report.json().get("campaigns").get(0).get("subject").asString()).isEqualTo("Zimowe nowości");
        var day = report.json().get("newsletter").get(0);
        assertThat(day.get("subscribed").asLong()).isEqualTo(1);
        assertThat(day.get("unsubscribed").asLong()).isEqualTo(1);
        assertThat(s.owner().get(base(t) + "/analytics/marketing/totals?from=" + today + "&to=" + today).json().get("codeOrders").asLong()).isEqualTo(1);
    }

    @Test
    void fulfillmentStatsJudgeShippingAgainstTheDispatchPromise() throws Exception {
        Shop s = shop(10);
        String t = s.tenant();
        Map<String, Object> prefs = pausePrefs(false, null, null);
        prefs.put("dispatchDays", 1);
        prefs.put("dispatchCutoff", "14:00");
        assertThat(s.owner().put(base(t) + "/preferences/checkout", prefs).status()).isEqualTo(200);
        List<Long> numbers = new java.util.ArrayList<>();
        for (String email : List.of("a@example.com", "b@example.com", "c@example.com", "d@example.com")) {
            String cart = newCart(s.host());
            sf("POST", s.host(), "/cart/items", cart, Map.of("variantId", s.tracked(), "quantity", 1));
            Res r = sf("POST", s.host(), "/checkout", cart, customer(email, "COD", s.shippingId()));
            assertThat(r.status()).as(r.body()).isEqualTo(201);
            numbers.add(r.json().get("number").asLong());
        }
        var today = java.time.LocalDate.now(java.time.ZoneId.of("Europe/Warsaw"));
        var placed = today.minusDays(29).atTime(10, 0).atZone(java.time.ZoneId.of("Europe/Warsaw")).toInstant();
        UUID tenant = UUID.fromString(t);
        pl.shopivo.shared.tenancy.TenantContext.callInTenant(tenant, () -> tx.execute(st -> {
            String set = "update orders set created_at = ?, status = ?, shipped_at = ? where tenant_id = ?::uuid and number = ?";
            // A: shipped five hours after it was placed (on time whatever the weekday); B: shipped four weeks later (late)
            jdbc.update(set, java.sql.Timestamp.from(placed), "SHIPPED", java.sql.Timestamp.from(placed.plus(java.time.Duration.ofHours(5))), t, numbers.get(0));
            jdbc.update(set, java.sql.Timestamp.from(placed), "SHIPPED", java.sql.Timestamp.from(placed.plus(java.time.Duration.ofDays(28))), t, numbers.get(1));
            // C: placed 20 days ago and still waiting; D: canceled
            jdbc.update("update orders set created_at = now() - interval '20 days' where tenant_id = ?::uuid and number = ?", t, numbers.get(2));
            jdbc.update("update orders set status = 'CANCELED', canceled_at = now(), cancel_reason = 'Klient zrezygnował' where tenant_id = ?::uuid and number = ?",
                    t, numbers.get(3));
            UUID orderA = jdbc.queryForObject("select id from orders where tenant_id = ?::uuid and number = ?", UUID.class, t, numbers.get(0));
            UUID product = jdbc.queryForObject("select product_id from order_items where order_id = ? limit 1", UUID.class, orderA);
            jdbc.update("insert into product_reviews (id, tenant_id, product_id, order_id, author_name, rating, status) values (?, ?::uuid, ?, ?, 'Ala', 4, 'PENDING')",
                    UUID.randomUUID(), t, product, orderA);
            return jdbc.update("insert into return_requests (id, tenant_id, number, order_id, kind, status) values (?, ?::uuid, 1, ?, 'COMPLAINT', 'REQUESTED')",
                    UUID.randomUUID(), t, orderA);
        }));

        var report = s.owner().get(base(t) + "/analytics/fulfillment?from=" + today.minusDays(29) + "&to=" + today);
        assertThat(report.status()).as(report.body()).isEqualTo(200);
        var tot = report.json().get("totals");
        assertThat(tot.get("orders").asLong()).isEqualTo(3);
        assertThat(tot.get("shipped").asLong()).isEqualTo(2);
        assertThat(tot.get("dispatchDays").asInt()).isEqualTo(1);
        assertThat(tot.get("judged").asLong()).isEqualTo(2);
        assertThat(tot.get("onTime").asLong()).isEqualTo(1);
        assertThat(tot.get("medianHours").asDouble()).isEqualTo((5 + 28 * 24) / 2.0);
        assertThat(tot.get("canceled").asLong()).isEqualTo(1);
        assertThat(tot.get("complaints").asLong()).isEqualTo(1);
        assertThat(tot.get("reviews").asLong()).isEqualTo(1);
        assertThat(tot.get("avgRating").asDouble()).isEqualTo(4.0);
        assertThat(tot.get("pendingReviews").asLong()).isEqualTo(1);
        assertThat(tot.get("waiting").asLong()).isEqualTo(1);
        assertThat(tot.get("waitingLate").asLong()).isEqualTo(1);
        assertThat(report.json().get("times").get(0).get("orders").asLong()).isEqualTo(1);
        assertThat(report.json().get("times").get(4).get("orders").asLong()).isEqualTo(1);
        assertThat(report.json().get("cancelReasons").get(0).get("reason").asString()).isEqualTo("Klient zrezygnował");
        assertThat(report.json().get("late").get(0).get("number").asString()).endsWith(String.valueOf(numbers.get(2)));
        assertThat(report.json().get("late").get(0).get("workingDaysLate").asLong()).isPositive();
        assertThat(report.json().get("ratings").get(3).asLong()).isEqualTo(1);
        assertThat(report.json().get("methods").get(0).get("shipped").asLong()).isEqualTo(2);
    }

    @Test
    void cartSuggestionsAreOffUntilTheStoreSwitchesThemOn() throws Exception {
        Shop s = shop(1);
        assertThat(sf("GET", s.host(), "/store", null, null).json().get("preferences").get("checkout").get("cartSuggestions").asBoolean()).isFalse();
        Map<String, Object> prefs = pausePrefs(false, null, null);
        prefs.put("cartSuggestions", true);
        assertThat(s.owner().put(base(s.tenant()) + "/preferences/checkout", prefs).json().get("checkout").get("cartSuggestions").asBoolean()).isTrue();
        assertThat(sf("GET", s.host(), "/store", null, null).json().get("preferences").get("checkout").get("cartSuggestions").asBoolean()).isTrue();
        // a client that does not know the setting (no field) switches it off
        prefs.remove("cartSuggestions");
        assertThat(s.owner().put(base(s.tenant()) + "/preferences/checkout", prefs).json().get("checkout").get("cartSuggestions").asBoolean()).isFalse();
    }

    @Test
    void adultsOnlyStoreRecordsTheCustomersAgeStatement() throws Exception {
        Shop s = shop(5);
        Map<String, Object> prefs = pausePrefs(false, null, null);
        prefs.put("ageGate", true);
        assertThat(s.owner().put(base(s.tenant()) + "/preferences/checkout", prefs).json().get("checkout").get("ageGate").asBoolean()).isTrue();

        String cart = newCart(s.host());
        sf("POST", s.host(), "/cart/items", cart, Map.of("variantId", s.tracked(), "quantity", 1));
        // without the statement: refused
        assertThat(sf("POST", s.host(), "/checkout", cart, customer("dorosly@example.com", "COD", s.shippingId())).code())
                .isEqualTo("AGE_CONFIRMATION_REQUIRED");
        Map<String, Object> adult = customer("dorosly@example.com", "COD", s.shippingId());
        adult.put("ageConfirmed", true);
        assertThat(sf("POST", s.host(), "/checkout", cart, adult).status()).isEqualTo(201);
        String orderId = s.owner().get(base(s.tenant()) + "/orders").json().get("items").get(0).get("id").asString();
        assertThat(s.owner().get(base(s.tenant()) + "/orders/" + orderId).json().get("events").toString())
                .contains("Klient oświadczył, że ma ukończone 18 lat");
        // the merchant's own orders (phone sales) do not need it
        assertThat(s.owner().post(base(s.tenant()) + "/orders", Map.of("lines", List.of(Map.of("variantId", s.tracked(), "quantity", 1)),
                "customer", customer("telefon@example.com", "COD", s.shippingId()))).status()).isEqualTo(201);
    }

    @Test
    void storeTellsCustomersWhenOrdersShip() throws Exception {
        Shop s = shop(3);
        Map<String, Object> prefs = pausePrefs(false, null, null);
        prefs.put("dispatchDays", 4);
        assertThat(s.owner().put(base(s.tenant()) + "/preferences/checkout", prefs).code()).isEqualTo("INVALID_DISPATCH_DAYS");
        prefs.put("dispatchDays", 0);
        prefs.put("dispatchCutoff", "25:00");
        assertThat(s.owner().put(base(s.tenant()) + "/preferences/checkout", prefs).code()).isEqualTo("INVALID_DISPATCH_CUTOFF");
        prefs.put("dispatchDays", 1);
        prefs.put("dispatchCutoff", "12:30");
        var saved = s.owner().put(base(s.tenant()) + "/preferences/checkout", prefs).json().get("checkout");
        assertThat(saved.get("dispatchDays").asInt()).isEqualTo(1);
        assertThat(saved.get("dispatchCutoff").asString()).isEqualTo("12:30");
        // the storefront gets it with the rest of the store's settings
        var store = sf("GET", s.host(), "/store", null, null).json();
        assertThat(store.get("preferences").get("checkout").get("dispatchDays").asInt()).isEqualTo(1);
        // not set: not shown, the hour falls back to 14:00
        var off = s.owner().put(base(s.tenant()) + "/preferences/checkout", pausePrefs(false, null, null)).json().get("checkout");
        assertThat(off.get("dispatchDays").isNull()).isTrue();
        assertThat(off.get("dispatchCutoff").asString()).isEqualTo("14:00");
    }

    @Test
    void cancelingReleasesStockAndUnpaidTransfersExpire() throws Exception {
        Shop s = shop(5);
        // Manual order from the panel (COD), then cancel
        var manual = s.owner().post(base(s.tenant()) + "/orders", Map.of("lines", List.of(Map.of("variantId", s.tracked(), "quantity", 2)),
                "customer", customer("jan@example.com", "COD", s.shippingId())));
        assertThat(manual.status()).as(manual.body()).isEqualTo(201);
        assertThat(manual.json().get("paymentFeeMinor").asLong()).isEqualTo(500);
        assertThat(manual.json().get("source").asString()).isEqualTo("PANEL");
        assertThat(s.owner().get(base(s.tenant()) + "/inventory?q=WAZ").json().get("items").get(0).get("reserved").asInt()).isEqualTo(2);
        var canceled = s.owner().post(base(s.tenant()) + "/orders/" + manual.json().get("id").asString() + "/status",
                Map.of("status", "CANCELED", "reason", "Klient zrezygnował", "version", manual.json().get("version").asLong()));
        assertThat(canceled.json().get("status").asString()).isEqualTo("CANCELED");
        var item = s.owner().get(base(s.tenant()) + "/inventory?q=WAZ").json().get("items").get(0);
        assertThat(item.get("reserved").asInt()).isZero();
        assertThat(item.get("onHand").asInt()).isEqualTo(5);
        assertThat(emails.awaitEmail("jan@example.com", "zostało anulowane").textBody()).contains("Klient zrezygnował");
        assertThat(s.owner().get(base(s.tenant()) + "/customers?q=jan").json().get("items").get(0).get("ordersCount").asInt()).isZero();

        // Bank transfer not paid in time → cancelled by the job
        String cart = newCart(s.host());
        sf("POST", s.host(), "/cart/items", cart, Map.of("variantId", s.tracked(), "quantity", 3));
        Res placed = sf("POST", s.host(), "/checkout", cart, customer("ewa@example.com", "BANK_TRANSFER", s.shippingId()));
        assertThat(placed.status()).as(placed.body()).isEqualTo(201);
        TenantContext.runAsSystem(() -> jdbc.update("update orders set created_at = now() - interval '8 days' where tenant_id = ? and number = ?",
                UUID.fromString(s.tenant()), placed.json().get("number").asLong()));
        jobs.cancelUnpaidAt(Instant.now());
        var expired = s.owner().get(base(s.tenant()) + "/orders?status=CANCELED").json().get("items");
        assertThat(expired.toString()).contains("ewa@example.com");
        assertThat(s.owner().get(base(s.tenant()) + "/inventory?q=WAZ").json().get("items").get(0).get("reserved").asInt()).isZero();
    }

    @Test
    void lastItemCannotBeSoldTwiceUnderConcurrency() throws Exception {
        Shop s = shop(1);
        List<String> carts = new ArrayList<>();
        for (int i = 0; i < 6; i++) {
            String cart = newCart(s.host());
            assertThat(sf("POST", s.host(), "/cart/items", cart, Map.of("variantId", s.tracked(), "quantity", 1)).status()).isEqualTo(200);
            carts.add(cart);
        }
        var pool = Executors.newFixedThreadPool(6);
        List<Callable<Integer>> tasks = new ArrayList<>();
        for (int i = 0; i < carts.size(); i++) {
            String cart = carts.get(i);
            String email = "k" + i + "@example.com";
            tasks.add(() -> sf("POST", s.host(), "/checkout", cart, customer(email, "COD", s.shippingId())).status());
        }
        List<Integer> results = new ArrayList<>();
        for (var f : pool.invokeAll(tasks)) results.add(f.get());
        pool.shutdown();
        assertThat(results.stream().filter(r -> r == 201).count()).isEqualTo(1);
        assertThat(results.stream().filter(r -> r == 422).count()).isEqualTo(5);
        var item = s.owner().get(base(s.tenant()) + "/inventory?q=WAZ").json().get("items").get(0);
        assertThat(item.get("reserved").asInt()).isEqualTo(1);
    }

    @Test
    void freeShippingIsOneRuleForChosenMethods() throws Exception {
        Shop a = shop(3);
        Shop b = shop(3);
        var pickup = a.owner().post(base(a.tenant()) + "/shipping-methods", Map.of("name", "Odbiór osobisty", "type", "PICKUP", "priceMinor", 0,
                "active", true, "version", 0));
        String pickupId = pickup.json().get("id").asString();
        // The courier keeps its threshold, the pickup gets none; the rule reads back as one threshold
        var set = a.owner().put(base(a.tenant()) + "/shipping-methods/free-shipping", Map.of("fromMinor", 20000, "methodIds", List.of(a.shippingId())));
        assertThat(set.status()).as(set.body()).isEqualTo(200);
        assertThat(set.json().get("fromMinor").asLong()).isEqualTo(20000);
        assertThat(set.json().get("methodIds").get(0).asString()).isEqualTo(a.shippingId());
        var methods = a.owner().get(base(a.tenant()) + "/shipping-methods").json();
        for (var m : methods) {
            if (m.get("id").asString().equals(a.shippingId())) assertThat(m.get("freeFromMinor").asLong()).isEqualTo(20000);
            if (m.get("id").asString().equals(pickupId)) assertThat(m.get("freeFromMinor").isNull()).isTrue();
        }
        // No methods with a threshold is refused; another store's method is unknown
        assertThat(a.owner().put(base(a.tenant()) + "/shipping-methods/free-shipping", Map.of("fromMinor", 1000, "methodIds", List.of())).status()).isEqualTo(422);
        assertThat(a.owner().put(base(a.tenant()) + "/shipping-methods/free-shipping",
                Map.of("fromMinor", 1000, "methodIds", List.of(b.shippingId()))).status()).isEqualTo(404);
        // Switched off: no method ships free
        var off = new java.util.HashMap<String, Object>();
        off.put("fromMinor", null);
        off.put("methodIds", List.of());
        assertThat(a.owner().put(base(a.tenant()) + "/shipping-methods/free-shipping", off).json().get("fromMinor").isNull()).isTrue();
        assertThat(b.owner().get(base(b.tenant()) + "/shipping-methods/free-shipping").json().get("fromMinor").asLong()).isEqualTo(50000);
    }

    @Test
    void ordersAndCartsAreIsolatedBetweenStores() throws Exception {
        Shop a = shop(3);
        Shop b = shop(3);
        String cartA = newCart(a.host());
        // A cart token of store A is unknown on store B's host; B cannot add A's variants
        assertThat(sf("GET", b.host(), "/cart", cartA, null).status()).isEqualTo(404);
        String cartB = newCart(b.host());
        assertThat(sf("POST", b.host(), "/cart/items", cartB, Map.of("variantId", a.tracked(), "quantity", 1)).status()).isEqualTo(404);

        sf("POST", a.host(), "/cart/items", cartA, Map.of("variantId", a.tracked(), "quantity", 1));
        Res placed = sf("POST", a.host(), "/checkout", cartA, customer("x@example.com", "COD", a.shippingId()));
        assertThat(placed.status()).isEqualTo(201);
        // Order tokens are store-scoped too
        assertThat(sf("GET", b.host(), "/orders/status", placed.json().get("orderToken").asString(), null).status()).isEqualTo(404);
        String orderId = a.owner().get(base(a.tenant()) + "/orders").json().get("items").get(0).get("id").asString();
        assertThat(b.owner().get(base(b.tenant()) + "/orders/" + orderId).status()).isEqualTo(404);
        assertThat(b.owner().get(base(b.tenant()) + "/orders").json().get("totalItems").asInt()).isZero();
        assertThat(b.owner().get(base(b.tenant()) + "/customers").json().get("totalItems").asInt()).isZero();
        // Search (trigram indexes reached through order_search_ids) finds the store's own orders and nothing else
        long number = placed.json().get("number").asLong();
        for (String q : List.of("x@exam", "KLIENTKA", "anna k", String.valueOf(number))) {
            JsonNode found = a.owner().get(base(a.tenant()) + "/orders?q=" + q).json();
            assertThat(found.get("totalItems").asInt()).as(q).isEqualTo(1);
            assertThat(found.get("items").get(0).get("id").asString()).isEqualTo(orderId);
            assertThat(b.owner().get(base(b.tenant()) + "/orders?q=" + q).json()
                    .get("totalItems").asInt()).as(q).isZero();
        }
        assertThat(a.owner().get(base(a.tenant()) + "/orders?q=nikt").json().get("totalItems").asInt()).isZero();
        // A shipping method of another store cannot be used
        assertThat(b.owner().post(base(b.tenant()) + "/orders", Map.of("lines", List.of(Map.of("variantId", b.tracked(), "quantity", 1)),
                "customer", customer("y@example.com", "COD", a.shippingId()))).status()).isEqualTo(404);

        // Product managers cannot see orders
        String pmEmail = uniqueEmail("pm");
        ApiClient pm = registeredUser(pmEmail);
        a.owner().post("/api/v1/tenants/" + a.tenant() + "/invitations", Map.of("email", pmEmail, "role", "PRODUCT_MANAGER"));
        pm.post("/api/v1/invitations/accept", Map.of("token", emails.awaitToken(pmEmail, "Zaproszenie")));
        assertThat(pm.get(base(a.tenant()) + "/orders").status()).isEqualTo(403);
        assertThat(pm.get(base(a.tenant()) + "/customers").status()).isEqualTo(403);
    }
}
