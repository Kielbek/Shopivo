package pl.shopivo.retention;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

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
import pl.shopivo.email.EmailMessage;
import pl.shopivo.shared.tenancy.TenantContext;
import pl.shopivo.support.ApiClient;
import pl.shopivo.support.IntegrationTest;
import tools.jackson.databind.JsonNode;

/** Welcome code in the newsletter welcome, its reminder, and "we miss you" — consent, once per address, code bound to it. */
class RetentionEmailsIT extends IntegrationTest {

    private static final Pattern LINK_TOKEN = Pattern.compile("#t=([A-Za-z0-9_.-]+)");
    private static final Pattern WELCOME_CODE = Pattern.compile("WITAJ-[A-Z0-9]{8}");
    private static final Pattern WINBACK_CODE = Pattern.compile("WRACAJ-[A-Z0-9]{8}");

    @Autowired
    JdbcTemplate jdbc;
    @Autowired
    RetentionEmails retention;

    record Shop(ApiClient owner, String tenant, String host, String variant, String shipping) {
    }

    record Res(int status, JsonNode json, String body) {
    }

    private Res sf(String host, String path, String cart, Object body) throws Exception {
        var b = post("/api/v1/storefront" + path).header("Host", host).header("X-Requested-With", "shopivo");
        if (cart != null) b.header("X-Cart-Token", cart);
        if (body != null) b.contentType(MediaType.APPLICATION_JSON).content(jsonMapper.writeValueAsString(body));
        MockHttpServletResponse r = mvc.perform(b.with(req -> {
            req.setRemoteAddr("198.51.100." + (int) (Math.random() * 250 + 1));
            return req;
        })).andReturn().getResponse();
        String content = r.getContentAsString(StandardCharsets.UTF_8);
        return new Res(r.getStatus(), content.isBlank() ? null : jsonMapper.readTree(content), content);
    }

    private Shop shop(String name) {
        ApiClient owner = registeredUser(uniqueEmail(name));
        String slug = uniqueSlug(name);
        String t = createStore(owner, "Sklep " + name, slug);
        Map<String, Object> v = new HashMap<>(Map.of("optionValues", Map.of(), "sku", "KUB-1", "priceMinor", 10000, "trackInventory", false,
                "allowBackorder", false, "initialStock", 0));
        var product = owner.post("/api/v1/tenants/" + t + "/products", Map.of("name", "Kubek", "status", "ACTIVE", "variants", List.of(v), "version", 0));
        var shipping = owner.post("/api/v1/tenants/" + t + "/shipping-methods", Map.of("name", "Kurier", "type", "COURIER", "priceMinor", 1000,
                "active", true, "version", 0));
        owner.put("/api/v1/tenants/" + t + "/payment-settings", Map.of("bankTransferEnabled", false, "codEnabled", true, "codFeeMinor", 0,
                "unpaidCancelDays", 7, "version", -1));
        publishStore(owner, t);
        ApiClient admin = login("admin@shopivo.test", "Platforma!Testowa-2026");
        admin.put("/api/v1/admin/subscriptions/" + t + "/overrides/marketing.tools", Map.of("value", "true", "reason", "Test e-maili"));
        return new Shop(owner, t, slug + ".shopivo.test", product.json().get("variants").get(0).get("id").asString(),
                shipping.json().get("id").asString());
    }

    private static Map<String, Object> settings(boolean welcome, int percent, boolean winback, int winbackPercent) {
        Map<String, Object> s = new HashMap<>();
        s.put("welcomeEnabled", welcome);
        s.put("welcomePercent", percent);
        s.put("welcomeValidDays", 14);
        s.put("welcomeReminder", true);
        s.put("winbackEnabled", winback);
        s.put("winbackDays", 90);
        s.put("winbackPercent", winbackPercent);
        s.put("winbackValidDays", 14);
        return s;
    }

    private void subscribe(String host, String email) throws Exception {
        assertThat(sf(host, "/newsletter", null, Map.of("email", email)).status()).isEqualTo(202);
        Matcher m = LINK_TOKEN.matcher(emails.awaitEmail(email, "Potwierdź zapis").htmlBody());
        assertThat(m.find()).isTrue();
        assertThat(sf(host, "/newsletter/confirm", null, Map.of("token", m.group(1))).status()).isEqualTo(204);
    }

    private Res order(Shop s, String email, String code, boolean consent) throws Exception {
        Res cart = sf(s.host(), "/cart", null, null);
        String token = cart.json().get("token").asString();
        assertThat(sf(s.host(), "/cart/items", token, Map.of("variantId", s.variant(), "quantity", 1)).status()).isEqualTo(200);
        if (code != null) {
            Res applied = sf(s.host(), "/cart/discount", token, Map.of("code", code));
            if (applied.status() != 200) return applied;
        }
        Map<String, Object> c = new HashMap<>();
        c.put("email", email);
        c.put("phone", "+48 600 100 200");
        c.put("firstName", "Ewa");
        c.put("lastName", "Klientka");
        c.put("shippingAddress", Map.of("name", "Ewa Klientka", "line1", "ul. Długa 1", "postalCode", "00-001", "city", "Warszawa", "countryCode", "PL"));
        c.put("shippingMethodId", s.shipping());
        c.put("paymentMethod", "COD");
        c.put("termsAccepted", true);
        c.put("marketingConsent", consent);
        return sf(s.host(), "/checkout", token, c);
    }

    private static String code(Pattern p, EmailMessage mail) {
        Matcher m = p.matcher(mail.htmlBody());
        assertThat(m.find()).as(mail.htmlBody()).isTrue();
        return m.group();
    }

    @Test
    void welcomeCodeGoesOnceToNewAddressesAndWorksOnlyForThatAddress() throws Exception {
        Shop s = shop("powitanie");
        String url = "/api/v1/tenants/" + s.tenant() + "/marketing/retention";
        JsonNode defaults = s.owner().get(url).json();
        assertThat(defaults.get("welcomeEnabled").asBoolean()).isFalse();
        assertThat(defaults.get("welcomePercent").asInt()).isEqualTo(10);
        assertThat(s.owner().put(url, settings(true, 60, false, 10)).status()).isEqualTo(422);
        var saved = s.owner().put(url, settings(true, 15, false, 10));
        assertThat(saved.status()).as(saved.body()).isEqualTo(200);

        String anna = uniqueEmail("anna");
        subscribe(s.host(), anna);
        EmailMessage welcome = emails.awaitEmail(anna, "Witamy w sklepie");
        assertThat(welcome.htmlBody()).contains("15% rabatu na pierwsze zakupy", "Przejdź do sklepu", "Wypisz się");
        String code = code(WELCOME_CODE, welcome);
        // Not among the merchant's codes
        assertThat(s.owner().get("/api/v1/tenants/" + s.tenant() + "/discount-codes").body()).doesNotContain(code);

        // Another address cannot order with it; the addressee can, once
        Res stranger = order(s, uniqueEmail("obcy"), code, false);
        assertThat(stranger.status()).as(stranger.body()).isEqualTo(409);
        assertThat(stranger.body()).contains("innego adresu e-mail");
        Res placed = order(s, anna.toUpperCase(), code, false);
        assertThat(placed.status()).as(placed.body()).isEqualTo(201);
        assertThat(placed.json().get("totalMinor").asLong()).isEqualTo(10000 - 1500 + 1000);
        assertThat(order(s, anna, code, false).status()).isIn(409, 422);

        // An address that has already ordered gets the plain welcome
        String buyer = uniqueEmail("kupujacy");
        assertThat(order(s, buyer, null, false).status()).isEqualTo(201);
        subscribe(s.host(), buyer);
        EmailMessage plain = emails.awaitEmail(buyer, "Zapisano na newsletter");
        assertThat(WELCOME_CODE.matcher(plain.htmlBody()).find()).isFalse();

        JsonNode stats = s.owner().get(url).json().get("welcome");
        assertThat(stats.get("sent").asLong()).isEqualTo(1);
        assertThat(stats.get("orders").asLong()).isEqualTo(1);
        assertThat(stats.get("revenueMinor").asLong()).isEqualTo(placed.json().get("totalMinor").asLong());
    }

    @Test
    void reminderGoesBeforeTheCodeExpiresOnlyToSubscribersWhoDidNotUseIt() throws Exception {
        Shop s = shop("przypomnienie");
        s.owner().put("/api/v1/tenants/" + s.tenant() + "/marketing/retention", settings(true, 10, false, 10));
        String still = uniqueEmail("zapisana");
        String gone = uniqueEmail("wypisana");
        subscribe(s.host(), still);
        subscribe(s.host(), gone);
        String code = code(WELCOME_CODE, emails.awaitEmail(still, "Witamy w sklepie"));
        emails.awaitEmail(gone, "Witamy w sklepie");

        UUID tenant = UUID.fromString(s.tenant());
        retention.remindDue(500);
        assertThat(emails.count(still, "wygasa")).isZero(); // 14 days left
        TenantContext.runInTenant(tenant, () -> {
            jdbc.update("update discount_codes set ends_at = now() + interval '2 days' where tenant_id = ? and issued_by = 'WELCOME'", tenant);
            jdbc.update("update newsletter_subscribers set status = 'UNSUBSCRIBED', unsubscribed_at = now() where tenant_id = ? and email = ?",
                    tenant, gone.toLowerCase());
        });
        retention.remindDue(500);
        EmailMessage reminder = emails.awaitEmail(still, "wygasa");
        assertThat(reminder.htmlBody()).contains(code, "10% rabatu na pierwsze zakupy");
        assertThat(reminder.headers()).containsKey("List-Unsubscribe");
        retention.remindDue(500);
        assertThat(emails.count(still, "wygasa")).isEqualTo(1);
        assertThat(emails.count(gone, "wygasa")).isZero();
    }

    @Test
    void weMissYouGoesOncePerPauseWithConsentAndNotToLongGoneCustomers() throws Exception {
        Shop s = shop("powrot");
        String url = "/api/v1/tenants/" + s.tenant() + "/marketing/retention";
        assertThat(s.owner().put(url, settings(false, 10, true, 20)).status()).isEqualTo(200);
        String lapsed = uniqueEmail("dawno");
        String noConsent = uniqueEmail("bez-zgody");
        String longGone = uniqueEmail("bardzo-dawno");
        String recent = uniqueEmail("niedawno");
        for (String e : List.of(lapsed, longGone, recent)) assertThat(order(s, e, null, true).status()).isEqualTo(201);
        assertThat(order(s, noConsent, null, false).status()).isEqualTo(201);

        UUID tenant = UUID.fromString(s.tenant());
        TenantContext.runInTenant(tenant, () -> {
            jdbc.update("update orders set created_at = now() - interval '100 days' where tenant_id = ? and lower(email) in (?, ?)",
                    tenant, lapsed.toLowerCase(), noConsent.toLowerCase());
            jdbc.update("update orders set created_at = now() - interval '200 days' where tenant_id = ? and lower(email) = ?", tenant, longGone.toLowerCase());
        });
        retention.winBackDue(300);
        EmailMessage mail = emails.awaitEmail(lapsed, "Dawno Cię nie było");
        assertThat(mail.htmlBody()).contains("Ewa, dawno Cię nie było", "20% rabatu na kolejne zakupy", "Zobacz sklep");
        String code = code(WINBACK_CODE, mail);
        assertThat(emails.count(noConsent, "Dawno Cię nie było")).isZero();
        assertThat(emails.count(longGone, "Dawno Cię nie było")).isZero();
        assertThat(emails.count(recent, "Dawno Cię nie było")).isZero();

        // Once per pause
        retention.winBackDue(300);
        assertThat(emails.count(lapsed, "Dawno Cię nie było")).isEqualTo(1);
        Res back = order(s, lapsed, code, true);
        assertThat(back.status()).as(back.body()).isEqualTo(201);
        assertThat(s.owner().get(url).json().get("winback").get("orders").asLong()).isEqualTo(1);
    }
}
