package pl.shopivo.orders;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;

import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import pl.shopivo.email.EmailMessage;
import pl.shopivo.shared.tenancy.TenantContext;
import pl.shopivo.support.ApiClient;
import pl.shopivo.support.IntegrationTest;
import tools.jackson.databind.JsonNode;

/** Abandoned cart reminders: contact from checkout, consent rules, the e-mail and restoring the cart from its link. */
class CartRecoveryIT extends IntegrationTest {

    private static final Pattern RESTORE = Pattern.compile("/koszyk\\?przywroc=([A-Za-z0-9_-]+)");

    @Autowired
    JdbcTemplate jdbc;
    @Autowired
    CartRecovery recovery;

    record Res(int status, JsonNode json, String body) {
    }

    private Res sf(MockHttpServletRequestBuilder builder, String host, String cartToken, Object body) throws Exception {
        builder.header("Host", host);
        if (cartToken != null) builder.header("X-Cart-Token", cartToken);
        if (body != null) builder.contentType(MediaType.APPLICATION_JSON).content(jsonMapper.writeValueAsString(body));
        MockHttpServletResponse r = mvc.perform(builder.with(req -> {
            req.setRemoteAddr("203.0.113." + (int) (Math.random() * 250 + 1));
            return req;
        })).andReturn().getResponse();
        String content = r.getContentAsString(StandardCharsets.UTF_8);
        return new Res(r.getStatus(), content.isBlank() ? null : jsonMapper.readTree(content), content);
    }

    private String cartWithItem(String host, String variant) throws Exception {
        Res cart = sf(post("/api/v1/storefront/cart"), host, null, null);
        assertThat(cart.status()).as(cart.body()).isEqualTo(201);
        String token = cart.json().get("token").asString();
        Res added = sf(post("/api/v1/storefront/cart/items"), host, token, Map.of("variantId", variant, "quantity", 2));
        assertThat(added.status()).as(added.body()).isEqualTo(200);
        return token;
    }

    private void contact(String host, String cart, String email, boolean consent) throws Exception {
        Res r = sf(put("/api/v1/storefront/cart/contact"), host, cart, Map.of("email", email, "marketingConsent", consent));
        assertThat(r.status()).as(r.body()).isEqualTo(204);
    }

    private void backdate(String t) {
        TenantContext.runInTenant(UUID.fromString(t), () -> jdbc.update(
                "update carts set updated_at = now() - interval '2 hours' where tenant_id = ? and contact_email is not null", UUID.fromString(t)));
    }

    private static void product(ApiClient owner, String t) {
        Map<String, Object> v = new HashMap<>(Map.of("optionValues", Map.of(), "sku", "X-1", "priceMinor", 1000, "trackInventory", false,
                "allowBackorder", false, "initialStock", 0));
        owner.post("/api/v1/tenants/" + t + "/products", Map.of("name", "Inny", "status", "ACTIVE", "variants", List.of(v), "version", 0));
        owner.post("/api/v1/tenants/" + t + "/shipping-methods", Map.of("name", "Kurier", "type", "COURIER", "priceMinor", 1000, "active", true, "version", 0));
        owner.put("/api/v1/tenants/" + t + "/payment-settings", Map.of("bankTransferEnabled", false, "codEnabled", true, "codFeeMinor", 0,
                "unpaidCancelDays", 7, "version", -1));
    }

    @Test
    void remindersGoOnlyWithConsentAndRestoreTheCart() throws Exception {
        ApiClient owner = registeredUser(uniqueEmail("koszyki"));
        String slug = uniqueSlug("koszyki");
        String host = slug + ".shopivo.test";
        String t = createStore(owner, "Sklep Koszyków", slug);
        Map<String, Object> v = new HashMap<>(Map.of("optionValues", Map.of(), "sku", "KUB-1", "priceMinor", 4500, "trackInventory", false,
                "allowBackorder", false, "initialStock", 0));
        var product = owner.post("/api/v1/tenants/" + t + "/products", Map.of("name", "Kubek ceramiczny", "status", "ACTIVE",
                "variants", List.of(v), "version", 0));
        String variant = product.json().get("variants").get(0).get("id").asString();
        owner.post("/api/v1/tenants/" + t + "/shipping-methods", Map.of("name", "Kurier", "type", "COURIER", "priceMinor", 1000, "active", true, "version", 0));
        owner.put("/api/v1/tenants/" + t + "/payment-settings", Map.of("bankTransferEnabled", false, "codEnabled", true, "codFeeMinor", 0,
                "unpaidCancelDays", 7, "version", -1));
        publishStore(owner, t);
        String settings = "/api/v1/tenants/" + t + "/marketing/cart-recovery";

        // Off by default; switching on needs the marketing tools
        assertThat(owner.get(settings).json().get("enabled").asBoolean()).isFalse();
        ApiClient admin = login("admin@shopivo.test", "Platforma!Testowa-2026");
        admin.put("/api/v1/admin/subscriptions/" + t + "/overrides/marketing.tools", Map.of("value", "false", "reason", "Test koszyków"));
        assertThat(owner.put(settings, Map.of("enabled", true, "delayHours", 1)).status()).isEqualTo(402);
        admin.put("/api/v1/admin/subscriptions/" + t + "/overrides/marketing.tools", Map.of("value", "true", "reason", "Test koszyków"));
        assertThat(owner.put(settings, Map.of("enabled", true, "delayHours", 0)).status()).isEqualTo(422);
        var saved = owner.put(settings, Map.of("enabled", true, "delayHours", 1));
        assertThat(saved.status()).as(saved.body()).isEqualTo(200);
        assertThat(saved.json().get("enabled").asBoolean()).isTrue();

        String withConsent = uniqueEmail("zgoda");
        String noConsent = uniqueEmail("bez-zgody");
        String cartA = cartWithItem(host, variant);
        contact(host, cartA, withConsent.toUpperCase(), true);
        String cartB = cartWithItem(host, variant);
        contact(host, cartB, noConsent, false);
        Res bad = sf(put("/api/v1/storefront/cart/contact"), host, cartB, Map.of("email", "nie-mail", "marketingConsent", true));
        assertThat(bad.status()).isEqualTo(422);

        // Not due yet
        recovery.remindDue(100);
        assertThat(emails.count(withConsent, "Twój koszyk")).isZero();

        backdate(t);
        recovery.remindDue(100);
        EmailMessage reminder = emails.awaitEmail(withConsent, "Twój koszyk");
        assertThat(reminder.htmlBody()).contains("Kubek ceramiczny", "90,00", "Wróć do koszyka", "Wypisz się");
        assertThat(reminder.headers()).containsKey("List-Unsubscribe");
        assertThat(emails.count(noConsent, "Twój koszyk")).isZero();
        // Each cart is reminded once
        backdate(t);
        recovery.remindDue(100);
        assertThat(emails.count(withConsent, "Twój koszyk")).isEqualTo(1);

        Matcher m = RESTORE.matcher(reminder.htmlBody());
        assertThat(m.find()).isTrue();
        Res restored = sf(post("/api/v1/storefront/cart/recover"), host, null, Map.of("token", m.group(1)));
        assertThat(restored.status()).as(restored.body()).isEqualTo(200);
        String newToken = restored.json().get("token").asString();
        assertThat(newToken).isNotEqualTo(cartA);
        Res cart = sf(get("/api/v1/storefront/cart"), host, newToken, null);
        assertThat(cart.json().get("lines").get(0).get("quantity").asInt()).isEqualTo(2);
        assertThat(sf(post("/api/v1/storefront/cart/recover"), host, null, Map.of("token", "zly-token")).status()).isIn(404, 422);

        // Another store's host cannot use the link
        String otherSlug = uniqueSlug("obcy-koszyk");
        ApiClient other = registeredUser(uniqueEmail("obcy-koszyk"));
        String t2 = createStore(other, "Obcy", otherSlug);
        product(other, t2);
        publishStore(other, t2);
        assertThat(sf(post("/api/v1/storefront/cart/recover"), otherSlug + ".shopivo.test", null, Map.of("token", m.group(1))).status()).isIn(404, 422);

        var stats = owner.get(settings).json();
        assertThat(stats.get("sent30d").asLong()).isEqualTo(1);
        assertThat(stats.get("recovered30d").asLong()).isZero(); // counted once the restored cart is ordered
    }
}
