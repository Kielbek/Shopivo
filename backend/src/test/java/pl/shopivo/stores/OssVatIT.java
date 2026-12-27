package pl.shopivo.stores;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;
import java.time.ZoneId;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import pl.shopivo.shared.tenancy.TenantContext;
import pl.shopivo.support.ApiClient;
import pl.shopivo.support.IntegrationTest;
import tools.jackson.databind.JsonNode;

/**
 * VAT OSS: off, an order to Germany carries Polish VAT; on, it carries German VAT inside the same gross price (the
 * merchant's reduced rate for products with a reduced Polish rate); an order to Poland stays Polish. The threshold
 * counter adds up consumer sales to other EU countries, the quarterly report groups OSS orders by country and rate.
 */
class OssVatIT extends IntegrationTest {

    @Autowired
    private JdbcTemplate jdbc;

    private static String base(String t) {
        return "/api/v1/tenants/" + t;
    }

    private static Map<String, Object> product(String name, long price, int vat) {
        Map<String, Object> v = new HashMap<>(Map.of("optionValues", Map.of(), "priceMinor", price, "trackInventory", false,
                "allowBackorder", false, "initialStock", 0));
        return Map.of("name", name, "status", "ACTIVE", "vatRateBps", vat, "variants", List.of(v), "version", 0);
    }

    private static Map<String, Object> customer(String shipping, String country, String postal) {
        Map<String, Object> c = new HashMap<>();
        c.put("email", "oss@example.com");
        c.put("firstName", "Anna");
        c.put("lastName", "Schmidt");
        c.put("shippingAddress", Map.of("name", "Anna Schmidt", "line1", "Hauptstraße 1", "postalCode", postal, "city", "Berlin", "countryCode", country));
        c.put("shippingMethodId", shipping);
        c.put("paymentMethod", "COD");
        c.put("termsAccepted", true);
        c.put("marketingConsent", false);
        return c;
    }

    @Test
    void ordersToAnotherEuCountryCarryItsVatOnceOssIsOn() throws Exception {
        ApiClient owner = registeredUser(uniqueEmail("oss"));
        String t = createStore(owner, "Sklep OSS", uniqueSlug("oss"));
        String lamp = owner.post(base(t) + "/products", product("Lampa", 12_300, 2300)).json().get("variants").get(0).get("id").asString();
        String book = owner.post(base(t) + "/products", product("Książka", 10_800, 800)).json().get("variants").get(0).get("id").asString();
        String courier = owner.post(base(t) + "/shipping-methods", Map.of("name", "Kurier", "type", "COURIER", "priceMinor", 1_000,
                "active", true, "version", 0, "countries", List.of("PL", "DE"))).json().get("id").asString();
        owner.put(base(t) + "/payment-settings", Map.of("bankTransferEnabled", false, "codEnabled", true, "codFeeMinor", 0,
                "unpaidCancelDays", 7, "version", -1));
        List<Map<String, Object>> lines = List.of(Map.of("variantId", lamp, "quantity", 1), Map.of("variantId", book, "quantity", 1));

        // Off: Polish VAT. 123 zł at 23% = 23,00; 108 zł at 8% = 8,00; delivery 10 zł at 23% = 1,87
        JsonNode settings = owner.get(base(t) + "/oss").json();
        assertThat(settings.get("enabled").asBoolean()).isFalse();
        assertThat(settings.get("rates").size()).isEqualTo(26);
        assertThat(settings.get("threshold").get("limitPlnMinor").asLong()).isEqualTo(4_200_000);
        JsonNode polish = owner.post(base(t) + "/orders", Map.of("lines", lines, "customer", customer(courier, "DE", "10115"))).json();
        assertThat(polish.get("taxMinor").asLong()).isEqualTo(2_300 + 800 + 187);
        assertThat(polish.get("totalMinor").asLong()).isEqualTo(24_100);

        // Validation: only other EU countries, 0–30%
        assertThat(owner.put(base(t) + "/oss", Map.of("enabled", true, "rates", List.of(Map.of("country", "PL", "reducedBps", 800)))).code())
                .isEqualTo("OSS_COUNTRY");
        assertThat(owner.put(base(t) + "/oss", Map.of("enabled", true, "rates", List.of(Map.of("country", "DE", "reducedBps", 3500)))).code())
                .isEqualTo("OSS_RATE");
        // On, with Germany's reduced rate for books set by the merchant
        JsonNode on = owner.put(base(t) + "/oss", Map.of("enabled", true, "rates", List.of(Map.of("country", "DE", "standardBps", 1900, "reducedBps", 700)))).json();
        assertThat(on.get("enabled").asBoolean()).isTrue();
        JsonNode de = null;
        for (JsonNode r : on.get("rates")) if ("DE".equals(r.get("country").asString())) de = r;
        assertThat(de.get("defaultStandardBps").asInt()).isEqualTo(1900);
        assertThat(de.get("standardBps").isNull()).isTrue(); // same as the built-in rate: not stored
        assertThat(de.get("reducedBps").asInt()).isEqualTo(700);

        // Germany: the same gross price, German VAT inside: 123 × 19/119 = 19,64; 108 × 7/107 = 7,07; 10 × 19/119 = 1,60
        JsonNode german = owner.post(base(t) + "/orders", Map.of("lines", lines, "customer", customer(courier, "DE", "10115"))).json();
        assertThat(german.get("totalMinor").asLong()).isEqualTo(24_100);
        assertThat(german.get("taxMinor").asLong()).isEqualTo(1_964 + 707 + 160);
        assertThat(german.get("items").get(0).get("vatRateBps").asInt()).isIn(1900, 700);
        String germanId = german.get("id").asString();
        Map<String, Object> row = TenantContext.callInTenant(java.util.UUID.fromString(t),
                () -> jdbc.queryForMap("select vat_country, oss, service_vat_bps from orders where id = ?::uuid", germanId));
        assertThat(row).containsEntry("vat_country", "DE").containsEntry("oss", true).containsEntry("service_vat_bps", 1900);

        // Poland stays Polish
        JsonNode home = owner.post(base(t) + "/orders", Map.of("lines", lines, "customer", customer(courier, "PL", "00-001"))).json();
        assertThat(home.get("taxMinor").asLong()).isEqualTo(2_300 + 800 + 187);

        // Threshold: both German orders (net), not the Polish one
        JsonNode threshold = owner.get(base(t) + "/oss").json().get("threshold");
        long expectedNet = (24_100 - polish.get("taxMinor").asLong()) + (24_100 - german.get("taxMinor").asLong());
        assertThat(threshold.get("currentYear").get("netPlnMinor").asLong()).isEqualTo(expectedNet);
        assertThat(threshold.get("exceeded").asBoolean()).isFalse();

        // Quarterly report: only the OSS order, by rate; euro from the ECB rate typed in (4,00)
        LocalDate today = LocalDate.now(ZoneId.of("Europe/Warsaw"));
        int quarter = (today.getMonthValue() - 1) / 3 + 1;
        JsonNode report = owner.get(base(t) + "/oss/report?year=" + today.getYear() + "&quarter=" + quarter + "&ecbRate=4.00").json();
        assertThat(report.get("orders").asInt()).isEqualTo(1);
        JsonNode rows = report.get("rows");
        assertThat(rows.size()).isEqualTo(2);
        assertThat(rows.get(0).get("rateBps").asInt()).isEqualTo(1900);
        assertThat(rows.get(0).get("grossMinor").asLong()).isEqualTo(13_300);
        assertThat(rows.get(0).get("vatMinor").asLong()).isEqualTo(1_964 + 160);
        assertThat(rows.get(0).get("vatPlnMinor").asLong()).isEqualTo(2_124);
        assertThat(rows.get(0).get("vatEur").decimalValue()).isEqualByComparingTo("5.31");
        assertThat(rows.get(1).get("rateBps").asInt()).isEqualTo(700);
        assertThat(rows.get(1).get("vatMinor").asLong()).isEqualTo(707);
        assertThat(report.get("countries").get(0).get("country").asString()).isEqualTo("DE");
        assertThat(report.get("countries").get(0).get("vatPlnMinor").asLong()).isEqualTo(2_831);
        assertThat(report.get("totalVatEur").decimalValue()).isEqualByComparingTo("7.08");
        assertThat(owner.get(base(t) + "/oss/report?year=" + today.getYear() + "&quarter=5").code()).isEqualTo("OSS_PERIOD");

        // Turned off again: new orders carry Polish VAT, the report keeps the OSS order
        owner.put(base(t) + "/oss", Map.of("enabled", false, "rates", List.of()));
        assertThat(owner.post(base(t) + "/orders", Map.of("lines", lines, "customer", customer(courier, "DE", "10115"))).json()
                .get("taxMinor").asLong()).isEqualTo(2_300 + 800 + 187);
    }
}
