package pl.shopivo.stockalerts;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpServletResponse;
import pl.shopivo.email.EmailMessage;
import pl.shopivo.support.ApiClient;
import pl.shopivo.support.IntegrationTest;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ObjectNode;

/** „Powiadom mnie, gdy wróci”: the request from the storefront, its rules, the one e-mail and the panel's overview. */
class StockAlertsIT extends IntegrationTest {

    @Autowired
    JdbcTemplate jdbc;
    @Autowired
    StockAlerts alerts;

    record Res(int status, JsonNode json, String body) {
    }

    private Res ask(String host, Object variant, String email, boolean header) throws Exception {
        var builder = post("/api/v1/storefront/stock-alerts").header("Host", host).contentType(MediaType.APPLICATION_JSON)
                .content(jsonMapper.writeValueAsString(Map.of("variantId", String.valueOf(variant), "email", email)));
        if (header) builder.header("X-Requested-With", "shopivo");
        MockHttpServletResponse r = mvc.perform(builder.with(req -> {
            req.setRemoteAddr("198.51.100." + (int) (Math.random() * 250 + 1));
            return req;
        })).andReturn().getResponse();
        String content = r.getContentAsString(StandardCharsets.UTF_8);
        return new Res(r.getStatus(), content.isBlank() ? null : jsonMapper.readTree(content), content);
    }

    private static String product(ApiClient owner, String t, String name, boolean tracked) {
        Map<String, Object> v = new HashMap<>(Map.of("optionValues", Map.of(), "sku", name.substring(0, 3).toUpperCase() + "-1", "priceMinor", 4900,
                "trackInventory", tracked, "allowBackorder", false, "initialStock", 0));
        var p = owner.post("/api/v1/tenants/" + t + "/products", Map.of("name", name, "status", "ACTIVE", "variants", List.of(v), "version", 0));
        assertThat(p.status()).as(p.body()).isEqualTo(201);
        return p.json().get("variants").get(0).get("id").asString();
    }

    private String store(ApiClient owner, String name, String slug) {
        String t = createStore(owner, name, slug);
        owner.post("/api/v1/tenants/" + t + "/shipping-methods", Map.of("name", "Kurier", "type", "COURIER", "priceMinor", 1000, "active", true, "version", 0));
        owner.put("/api/v1/tenants/" + t + "/payment-settings", Map.of("bankTransferEnabled", false, "codEnabled", true, "codFeeMinor", 0,
                "unpaidCancelDays", 7, "version", -1));
        return t;
    }

    @Test
    void oneEmailWhenTheVariantIsBackAndTheMerchantSeesWhatCustomersWaitFor() throws Exception {
        ApiClient owner = registeredUser(uniqueEmail("wraca"));
        String slug = uniqueSlug("wraca");
        String host = slug + ".shopivo.test";
        String t = store(owner, "Sklep Powrotów", slug);
        String soldOut = product(owner, t, "Kubek ceramiczny", true);
        String inStock = product(owner, t, "Talerz płaski", false);
        publishStore(owner, t);

        // Saved once per address and variant, address normalised
        String shopper = uniqueEmail("czeka");
        assertThat(ask(host, soldOut, shopper.toUpperCase(), true).status()).isEqualTo(202);
        assertThat(ask(host, soldOut, shopper, true).status()).isEqualTo(202);
        assertThat(pl.shopivo.shared.tenancy.TenantContext.callAsSystem(() -> jdbc.queryForObject(
                "select count(*) from stock_alerts where tenant_id = ?::uuid and email = ?", Integer.class, t, shopper)))
                .isEqualTo(1);

        // Rules: header, address, variant sold here, sold out right now
        assertThat(ask(host, soldOut, shopper, false).status()).isEqualTo(403);
        assertThat(ask(host, soldOut, "nie-mail", true).status()).isEqualTo(422);
        Res available = ask(host, inStock, shopper, true);
        assertThat(available.status()).isEqualTo(422);
        assertThat(available.json().get("code").asString()).isEqualTo("AVAILABLE");
        assertThat(ask(host, UUID.randomUUID(), shopper, true).status()).isEqualTo(404);

        // Another store cannot ask for this store's variant, nor read its list
        ApiClient other = registeredUser(uniqueEmail("obcy"));
        String otherSlug = uniqueSlug("obcy");
        String otherT = store(other, "Obcy Sklep", otherSlug);
        product(other, otherT, "Coś innego", false);
        publishStore(other, otherT);
        assertThat(ask(otherSlug + ".shopivo.test", soldOut, shopper, true).status()).isEqualTo(404);
        assertThat(other.get("/api/v1/tenants/" + t + "/stock-alerts").status()).isEqualTo(404);

        // The panel: one variant, one person waiting, not on sale
        JsonNode overview = owner.get("/api/v1/tenants/" + t + "/stock-alerts").json();
        assertThat(overview.get("open").asInt()).isEqualTo(1);
        assertThat(overview.get("items").get(0).get("productName").asString()).isEqualTo("Kubek ceramiczny");
        assertThat(overview.get("items").get(0).get("waiting").asInt()).isEqualTo(1);
        assertThat(overview.get("items").get(0).get("onSale").asBoolean()).isFalse();

        // Still sold out: nothing goes out
        alerts.notifyDue(100);
        assertThat(emails.count(shopper, "Znowu dostępne")).isZero();

        // Goods received: one e-mail with the link to the variant, the request closed
        var adjusted = owner.post("/api/v1/tenants/" + t + "/inventory/" + soldOut + "/adjust", Map.of("mode", "DELTA", "quantity", 3, "reason", "RECEIPT"));
        assertThat(adjusted.status()).as(adjusted.body()).isEqualTo(200);
        alerts.notifyDue(100);
        EmailMessage mail = emails.awaitEmail(shopper, "Znowu dostępne");
        assertThat(mail.subject()).isEqualTo("Znowu dostępne: Kubek ceramiczny");
        assertThat(mail.htmlBody()).contains("Sklep Powrotów", "/produkt/", "?wariant=" + soldOut, "Zobacz produkt", "jednorazowa");
        alerts.notifyDue(100);
        assertThat(emails.count(shopper, "Znowu dostępne")).isEqualTo(1);
        overview = owner.get("/api/v1/tenants/" + t + "/stock-alerts").json();
        assertThat(overview.get("open").asInt()).isZero();
        assertThat(overview.get("sent30d").asInt()).isEqualTo(1);

        // Switched off in Sklep i zakupy → Katalog: the form is refused
        ObjectNode catalog = (ObjectNode) owner.get("/api/v1/tenants/" + t + "/preferences").json().get("catalog");
        assertThat(catalog.get("backInStock").asBoolean()).isTrue();
        catalog.put("backInStock", false);
        var saved = owner.put("/api/v1/tenants/" + t + "/preferences/catalog", catalog);
        assertThat(saved.status()).as(saved.body()).isEqualTo(200);
        owner.post("/api/v1/tenants/" + t + "/inventory/" + soldOut + "/adjust", Map.of("mode", "SET", "quantity", 0, "reason", "CORRECTION"));
        Res off = ask(host, soldOut, uniqueEmail("pozno"), true);
        assertThat(off.status()).isEqualTo(422);
        assertThat(off.json().get("code").asString()).isEqualTo("BACK_IN_STOCK_OFF");
    }
}
