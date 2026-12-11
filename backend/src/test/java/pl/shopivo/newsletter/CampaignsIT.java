package pl.shopivo.newsletter;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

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
import pl.shopivo.email.EmailMessage;
import pl.shopivo.shared.tenancy.TenantContext;
import pl.shopivo.support.ApiClient;
import pl.shopivo.support.IntegrationTest;

/** Newsletter campaigns from the panel: plan gate, test e-mail, sending in batches, one-click and link unsubscribe. */
class CampaignsIT extends IntegrationTest {

    private static final Pattern LINK_TOKEN = Pattern.compile("#t=([A-Za-z0-9_.-]+)");

    @Autowired
    Campaigns campaigns;
    @Autowired
    JdbcTemplate jdbc;

    private static String base(String t) {
        return "/api/v1/tenants/" + t;
    }

    private int sf(String host, String path, Object body) throws Exception {
        var b = post("/api/v1/storefront" + path).header("Host", host).header("X-Requested-With", "shopivo");
        if (body != null) b.contentType(MediaType.APPLICATION_JSON).content(jsonMapper.writeValueAsString(body));
        return mvc.perform(b.with(req -> {
            req.setRemoteAddr("198.51.100." + (int) (Math.random() * 250 + 1));
            return req;
        })).andReturn().getResponse().getStatus();
    }

    private static String token(String html) {
        Matcher m = LINK_TOKEN.matcher(html);
        assertThat(m.find()).isTrue();
        return m.group(1);
    }

    private void subscribe(String host, String email) throws Exception {
        assertThat(sf(host, "/newsletter", Map.of("email", email))).isEqualTo(202);
        String confirm = token(emails.awaitEmail(email, "Potwierdź zapis").htmlBody());
        assertThat(sf(host, "/newsletter/confirm", Map.of("token", confirm))).isEqualTo(204);
    }

    @Test
    void campaignIsSentToConfirmedSubscribersAndCanBeUnsubscribed() throws Exception {
        String ownerEmail = uniqueEmail("kampania");
        ApiClient owner = registeredUser(ownerEmail);
        String slug = uniqueSlug("kampania");
        String host = slug + ".shopivo.test";
        String t = createStore(owner, "Sklep Kampanii", slug);
        Map<String, Object> v = new HashMap<>(Map.of("optionValues", Map.of(), "sku", "K-1", "priceMinor", 1000, "trackInventory", false,
                "allowBackorder", false, "initialStock", 0));
        owner.post(base(t) + "/products", Map.of("name", "Produkt", "status", "ACTIVE", "variants", List.of(v), "version", 0));
        owner.post(base(t) + "/shipping-methods", Map.of("name", "Kurier", "type", "COURIER", "priceMinor", 1000, "active", true, "version", 0));
        owner.put(base(t) + "/payment-settings", Map.of("bankTransferEnabled", false, "codEnabled", true, "codFeeMinor", 0, "unpaidCancelDays", 7, "version", -1));
        publishStore(owner, t);

        Map<String, Object> draft = new HashMap<>(Map.of("subject", "Nowa kolekcja jesienna", "preheader", "Zobacz, co nowego",
                "heading", "Jesień w sklepie", "body", "Mamy nowe produkty.\n\nZajrzyj do nas.", "buttonLabel", "Zobacz",
                "buttonUrl", "/kolekcje/jesien", "version", 0));
        // The plan without marketing tools cannot create campaigns
        ApiClient admin = login("admin@shopivo.test", "Platforma!Testowa-2026");
        admin.put("/api/v1/admin/subscriptions/" + t + "/overrides/marketing.tools", Map.of("value", "false", "reason", "Test kampanii"));
        assertThat(owner.post(base(t) + "/newsletter/campaigns", draft).status()).isEqualTo(402);
        assertThat(admin.put("/api/v1/admin/subscriptions/" + t + "/overrides/marketing.tools", Map.of("value", "true", "reason", "Test kampanii"))
                .status()).isBetween(200, 204);

        draft.put("buttonUrl", "javascript:alert(1)");
        assertThat(owner.post(base(t) + "/newsletter/campaigns", draft).status()).isEqualTo(422);
        draft.put("buttonUrl", "/kolekcje/jesien");
        var created = owner.post(base(t) + "/newsletter/campaigns", draft);
        assertThat(created.status()).as(created.body()).isEqualTo(201);
        String id = created.json().get("id").asString();

        // Nobody confirmed yet: nothing to send
        assertThat(owner.post(base(t) + "/newsletter/campaigns/" + id + "/send", Map.of("version", 0)).code()).isEqualTo("NO_SUBSCRIBERS");

        String anna = uniqueEmail("anna");
        String jan = uniqueEmail("jan");
        String pending = uniqueEmail("pending");
        subscribe(host, anna);
        subscribe(host, jan);
        assertThat(sf(host, "/newsletter", Map.of("email", pending))).isEqualTo(202);
        assertThat(owner.get(base(t) + "/newsletter/campaigns").json().get("audience").asLong()).isEqualTo(2);

        // Test e-mail goes to the signed-in user only
        assertThat(owner.post(base(t) + "/newsletter/campaigns/" + id + "/test", Map.of()).status()).isBetween(200, 204);
        EmailMessage test = emails.awaitEmail(ownerEmail, "Nowa kolekcja jesienna");
        assertThat(test.subject()).contains("[TEST]");

        // Another store cannot touch it
        ApiClient other = registeredUser(uniqueEmail("obcy"));
        createStore(other, "Obcy", uniqueSlug("obcy"));
        assertThat(other.post(base(t) + "/newsletter/campaigns/" + id + "/send", Map.of("version", 0)).status()).isIn(403, 404);

        long version = owner.get(base(t) + "/newsletter/campaigns/" + id).json().get("version").asLong();
        var sent = owner.post(base(t) + "/newsletter/campaigns/" + id + "/send", Map.of("version", version));
        assertThat(sent.status()).as(sent.body()).isEqualTo(200);
        assertThat(sent.json().get("status").asString()).isEqualTo("SENDING");
        assertThat(sent.json().get("recipientsCount").asInt()).isEqualTo(2);
        // Once sending, the content is frozen
        draft.put("version", sent.json().get("version").asLong());
        assertThat(owner.put(base(t) + "/newsletter/campaigns/" + id, draft).status()).isIn(409, 422);

        while (campaigns.sendDue(50) > 0) {
            // drains this and any other test's pending deliveries
        }
        var done = owner.get(base(t) + "/newsletter/campaigns/" + id).json();
        assertThat(done.get("status").asString()).isEqualTo("SENT");
        assertThat(done.get("sentCount").asInt()).isEqualTo(2);
        assertThat(emails.count(pending, "Nowa kolekcja jesienna")).isZero();

        EmailMessage toAnna = emails.awaitEmail(anna, "Nowa kolekcja jesienna");
        assertThat(toAnna.htmlBody()).contains("Jesień w sklepie", "Zajrzyj do nas.", "https://" + host + "/kolekcje/jesien", "Wypisz się");
        assertThat(toAnna.headers()).containsEntry("List-Unsubscribe-Post", "List-Unsubscribe=One-Click");
        assertThat(toAnna.headers().get("List-Unsubscribe")).contains("/api/v1/storefront/newsletter/unsubscribe-one-click?t=");

        // One-click unsubscribe (as a mail client does it) for Anna, the link for Jan
        String oneClick = toAnna.headers().get("List-Unsubscribe");
        String query = oneClick.substring(oneClick.indexOf("?t=") + 3, oneClick.length() - 1);
        int status = mvc.perform(post("/api/v1/storefront/newsletter/unsubscribe-one-click?t=" + query).header("Host", host)
                .contentType(MediaType.APPLICATION_FORM_URLENCODED).content("List-Unsubscribe=One-Click")).andReturn().getResponse().getStatus();
        assertThat(status).isBetween(200, 204);
        assertThat(mvc.perform(post("/api/v1/storefront/newsletter/unsubscribe-one-click?t=sfalszowany.podpis").header("Host", host))
                .andReturn().getResponse().getStatus()).isEqualTo(204); // an invalid signature changes nothing and reveals nothing

        String janToken = token(emails.awaitEmail(jan, "Nowa kolekcja jesienna").htmlBody());
        assertThat(sf(host, "/newsletter/unsubscribe", Map.of("token", janToken))).isEqualTo(204);

        assertThat(owner.get(base(t) + "/newsletter/summary").json().get("counts").get("UNSUBSCRIBED").asLong()).isEqualTo(2);
        Integer optOuts = TenantContext.callInTenant(UUID.fromString(t),
                () -> jdbc.queryForObject("select count(*) from marketing_opt_outs where tenant_id = ?", Integer.class, UUID.fromString(t)));
        assertThat(optOuts).isEqualTo(2);
        assertThat(owner.get(base(t) + "/newsletter/campaigns").json().get("audience").asLong()).isZero();
    }
}
