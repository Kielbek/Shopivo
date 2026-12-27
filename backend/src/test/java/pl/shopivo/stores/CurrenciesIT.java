package pl.shopivo.stores;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import java.math.BigDecimal;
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
 * Extra currencies: the merchant adds EUR, sets prices by hand or fills them from the NBP rate, gives delivery a price
 * in EUR; the customer switches the storefront to EUR and pays in it (no cash on delivery, no amount codes); the order
 * keeps EUR amounts with the NBP rate for VAT and a factor for the statistics.
 */
class CurrenciesIT extends IntegrationTest {

    @Autowired
    private JdbcTemplate jdbc;

    private String host;

    private static String base(String t) {
        return "/api/v1/tenants/" + t;
    }

    private record Res(int status, JsonNode json) {
        String code() {
            return json == null || json.get("code") == null ? null : json.get("code").asString();
        }
    }

    private Res sf(String method, String path, String currency, Map<String, String> headers, Object body) throws Exception {
        var b = ("GET".equals(method) ? get("/api/v1/storefront" + path) : post("/api/v1/storefront" + path)).header("Host", host);
        if (currency != null) b.header("X-Shop-Currency", currency);
        headers.forEach(b::header);
        if (body != null) b.contentType(MediaType.APPLICATION_JSON).content(jsonMapper.writeValueAsString(body));
        MockHttpServletResponse r = mvc.perform(b.with(req -> {
            req.setRemoteAddr("198.26.0." + (int) (Math.random() * 250 + 1));
            return req;
        })).andReturn().getResponse();
        String c = r.getContentAsString(java.nio.charset.StandardCharsets.UTF_8);
        return new Res(r.getStatus(), c.isBlank() ? null : jsonMapper.readTree(c));
    }

    private static Map<String, Object> code(String code, String valueType, long value) {
        return new HashMap<>(Map.of("code", code, "kind", "ORDER", "valueType", valueType, "value", value, "scope", "ALL", "productIds", List.of(),
                "categoryIds", List.of(), "excludeSale", false, "oncePerCustomer", false, "active", true));
    }

    @Test
    void storeSellsInEuroWithItsOwnPricesAndTheOrderKeepsTheRate() throws Exception {
        // NBP table A of yesterday: 1 EUR = 4.00 PLN (a round rate keeps the sums readable)
        jdbc.update("""
                insert into exchange_rates (currency, effective_date, mid, table_no) values ('EUR', current_date - 1, 4.0, '001/A/NBP/TEST')
                on conflict (currency, effective_date) do update set mid = excluded.mid, table_no = excluded.table_no""");
        jdbc.update("delete from exchange_rates where currency = 'EUR' and effective_date >= current_date");

        ApiClient owner = registeredUser(uniqueEmail("waluty"));
        String slug = uniqueSlug("waluty");
        String t = createStore(owner, "Sklep w euro", slug);
        host = slug + ".shopivo.test";
        Map<String, Object> v = new HashMap<>(Map.of("optionValues", Map.of(), "sku", "W-1", "priceMinor", 10_000, "trackInventory", false,
                "allowBackorder", false, "initialStock", 0));
        var product = owner.post(base(t) + "/products", Map.of("name", "Lampa", "status", "ACTIVE", "variants", List.of(v), "version", 0)).json();
        String productId = product.get("id").asString();
        String productSlug = product.get("slug").asString();
        String variant = product.get("variants").get(0).get("id").asString();
        String courier = owner.post(base(t) + "/shipping-methods", Map.of("name", "Kurier", "type", "COURIER", "priceMinor", 1_500,
                "freeFromMinor", 30_000, "active", true, "version", 0, "countries", List.of("PL", "DE"))).json().get("id").asString();
        owner.post(base(t) + "/shipping-methods", Map.of("name", "Poczta", "type", "COURIER", "priceMinor", 1_200, "active", true, "version", 0));
        owner.put(base(t) + "/payment-settings", Map.of("bankTransferEnabled", true, "bankAccountHolder", "Sklep", "bankAccountNumber",
                "PL61109010140000071219812874", "codEnabled", true, "codFeeMinor", 500, "unpaidCancelDays", 7, "version", -1));
        publishStore(owner, t);

        // Settings: only supported currencies, not the main one; the newest NBP rate is shown
        assertThat(owner.put(base(t) + "/currencies", Map.of("currencies", List.of("XYZ"))).code()).isEqualTo("CURRENCY_NOT_SUPPORTED");
        assertThat(owner.put(base(t) + "/currencies", Map.of("currencies", List.of("PLN"))).code()).isEqualTo("CURRENCY_NOT_SUPPORTED");
        var settings = owner.put(base(t) + "/currencies", Map.of("currencies", List.of("eur")));
        assertThat(settings.status()).isEqualTo(200);
        assertThat(settings.json().get("main").asString()).isEqualTo("PLN");
        assertThat(settings.json().get("extra").toString()).isEqualTo("[\"EUR\"]");
        assertThat(settings.json().get("rates").toString()).contains("\"EUR\"").contains("4.0");

        // The storefront offers EUR; an unknown currency falls back to the main one
        assertThat(sf("GET", "/store", null, Map.of(), null).json().get("currency").asString()).isEqualTo("PLN");
        var store = sf("GET", "/store", "EUR", Map.of(), null).json();
        assertThat(store.get("currency").asString()).isEqualTo("EUR");
        assertThat(store.get("currencies").toString()).isEqualTo("[\"PLN\",\"EUR\"]");
        assertThat(sf("GET", "/store", "USD", Map.of(), null).json().get("currency").asString()).isEqualTo("PLN");

        // Without a EUR price the product is not sold in EUR
        assertThat(owner.get(base(t) + "/currency-prices/coverage").json().get(0).get("missing").asInt()).isEqualTo(1);
        String cartToken = sf("POST", "/cart", "EUR", Map.of(), null).json().get("token").asString();
        assertThat(sf("POST", "/cart/items", "EUR", Map.of("X-Cart-Token", cartToken), Map.of("variantId", variant, "quantity", 1)).status())
                .isEqualTo(404);

        // Fill from the rate: 100 zł / 4 = 25 EUR, rounded to .99 below the next whole euro
        assertThat(owner.post(base(t) + "/currency-prices/fill", Map.of("currency", "EUR", "rounding", "NINETY_NINE", "overwrite", false))
                .json().get("variants").asInt()).isEqualTo(1);
        var prices = owner.get(base(t) + "/products/" + productId + "/currency-prices").json();
        assertThat(prices.get("variants").get(0).get("prices").get("EUR").get("priceMinor").asLong()).isEqualTo(2_499);
        // … and set by hand (compare-at must be higher)
        assertThat(owner.put(base(t) + "/products/" + productId + "/currency-prices",
                Map.of(variant, Map.of("EUR", Map.of("priceMinor", 2_300, "compareAtMinor", 2_000)))).code()).isEqualTo("INVALID_COMPARE_AT");
        assertThat(owner.put(base(t) + "/products/" + productId + "/currency-prices",
                Map.of(variant, Map.of("USD", Map.of("priceMinor", 2_300)))).code()).isEqualTo("CURRENCY_NOT_ENABLED");
        assertThat(owner.put(base(t) + "/products/" + productId + "/currency-prices",
                Map.of(variant, Map.of("EUR", Map.of("priceMinor", 2_300)))).status()).isEqualTo(200);
        var page = sf("GET", "/products/" + productSlug, "EUR", Map.of(), null).json();
        assertThat(page.get("currency").asString()).isEqualTo("EUR");
        assertThat(page.get("variants").get(0).get("priceMinor").asLong()).isEqualTo(2_300);
        assertThat(sf("GET", "/products/" + productSlug, null, Map.of(), null).json().get("variants").get(0).get("priceMinor").asLong())
                .isEqualTo(10_000);

        // Delivery: only methods with a EUR price; free-delivery threshold 300 zł = 75 EUR; no cash on delivery
        assertThat(owner.put(base(t) + "/shipping-methods/" + courier + "/currency-prices", Map.of("EUR", 500)).status()).isEqualTo(200);
        var options = sf("GET", "/checkout/options", "EUR", Map.of(), null).json();
        assertThat(options.get("shippingMethods").size()).isEqualTo(1);
        assertThat(options.get("shippingMethods").get(0).get("priceMinor").asLong()).isEqualTo(500);
        assertThat(options.get("shippingMethods").get(0).get("freeFromMinor").asLong()).isEqualTo(7_500);
        assertThat(options.get("paymentMethods").toString()).contains("BANK_TRANSFER").doesNotContain("COD");
        assertThat(sf("GET", "/checkout/options", null, Map.of(), null).json().get("shippingMethods").size()).isEqualTo(2);

        // The cart follows the customer's currency
        var cart = sf("POST", "/cart/items", "EUR", Map.of("X-Cart-Token", cartToken), Map.of("variantId", variant, "quantity", 1));
        assertThat(cart.status()).isEqualTo(200);
        assertThat(cart.json().get("currency").asString()).isEqualTo("EUR");
        assertThat(cart.json().get("subtotalMinor").asLong()).isEqualTo(2_300);
        assertThat(sf("GET", "/cart", null, Map.of("X-Cart-Token", cartToken), null).json().get("subtotalMinor").asLong()).isEqualTo(10_000);

        // Discount codes: an amount set in złoty does not work in EUR, a percentage does
        owner.post(base(t) + "/discount-codes", code("MINUS10", "AMOUNT", 1_000));
        owner.post(base(t) + "/discount-codes", code("PROC10", "PERCENT", 10));
        assertThat(sf("POST", "/cart/discount", "EUR", Map.of("X-Cart-Token", cartToken), Map.of("code", "MINUS10")).json().toString())
                .contains("tylko przy płatności w PLN");
        var discounted = sf("POST", "/cart/discount", "EUR", Map.of("X-Cart-Token", cartToken), Map.of("code", "PROC10"));
        assertThat(discounted.json().get("discount").get("amountMinor").asLong()).isEqualTo(230);

        // Checkout: COD refused, bank transfer in EUR
        Map<String, Object> body = new HashMap<>(Map.of("email", "euro@example.com", "phone", "600100200", "firstName", "Eva",
                "lastName", "Euro", "paymentMethod", "COD", "shippingMethodId", courier, "termsAccepted", true, "marketingConsent", false,
                "shippingAddress", Map.of("name", "Eva Euro", "line1", "Hauptstraße 1", "postalCode", "10115", "city", "Berlin", "countryCode", "DE")));
        assertThat(sf("POST", "/checkout", "EUR", Map.of("X-Cart-Token", cartToken), body).code()).isEqualTo("PAYMENT_METHOD_UNAVAILABLE");
        body.put("paymentMethod", "BANK_TRANSFER");
        var placed = sf("POST", "/checkout", "EUR", Map.of("X-Cart-Token", cartToken), body);
        assertThat(placed.status()).isEqualTo(201);
        assertThat(placed.json().get("currency").asString()).isEqualTo("EUR");
        // 23.00 − 2.30 + 5.00 delivery
        assertThat(placed.json().get("totalMinor").asLong()).isEqualTo(2_570);
        Map<String, Object> order = TenantContext.callInTenant(UUID.fromString(t), () -> jdbc.queryForMap(
                "select currency, total_minor, exchange_rate, exchange_rate_table, main_rate from orders where tenant_id = ? and number = ?",
                UUID.fromString(t), placed.json().get("number").asLong()));
        assertThat(order.get("currency")).isEqualTo("EUR");
        assertThat((BigDecimal) order.get("exchange_rate")).isEqualByComparingTo("4.0");
        assertThat(order.get("exchange_rate_table")).isEqualTo("001/A/NBP/TEST");
        assertThat((BigDecimal) order.get("main_rate")).isEqualByComparingTo("4.0");

        // Statistics in złoty: 25.70 EUR × 4 = 102.80 zł
        var stats = owner.get(base(t) + "/orders/stats").json();
        assertThat(stats.get("revenueTodayMinor").asLong()).isEqualTo(10_280);

        // The main currency cannot change while EUR is offered
        assertThat(TenantContext.callInTenant(UUID.fromString(t), () -> jdbc.queryForObject(
                "select count(*) from store_currencies where tenant_id = ?", Integer.class, UUID.fromString(t)))).isEqualTo(1);
    }
}
