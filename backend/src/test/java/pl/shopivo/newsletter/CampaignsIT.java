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
import pl.shopivo.storefront.StorefrontIT;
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
        assertThat(toAnna.htmlBody()).contains("Jesień w sklepie", "Zajrzyj do nas.", "https://" + host + "/api/v1/storefront/newsletter/click?c=", "Wypisz się");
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

    @Test
    void campaignWithPhotoProductsAndSchedule() throws Exception {
        ApiClient owner = registeredUser(uniqueEmail("plan-kampanii"));
        String slug = uniqueSlug("plan-kampanii");
        String host = slug + ".shopivo.test";
        String t = createStore(owner, "Sklep Planu", slug);
        Map<String, Object> v = new HashMap<>(Map.of("optionValues", Map.of(), "sku", "P-1", "priceMinor", 12990, "trackInventory", false,
                "allowBackorder", false, "initialStock", 0));
        var product = owner.post(base(t) + "/products", Map.of("name", "Wazon lniany", "status", "ACTIVE", "variants", List.of(v), "version", 0));
        String productId = product.json().get("id").asString();
        Map<String, Object> v2 = new HashMap<>(v);
        v2.put("sku", "P-2");
        String draftProduct = owner.post(base(t) + "/products", Map.of("name", "Szkic", "status", "DRAFT", "variants", List.of(v2), "version", 0))
                .json().get("id").asString();
        owner.post(base(t) + "/shipping-methods", Map.of("name", "Kurier", "type", "COURIER", "priceMinor", 1000, "active", true, "version", 0));
        owner.put(base(t) + "/payment-settings", Map.of("bankTransferEnabled", false, "codEnabled", true, "codFeeMinor", 0, "unpaidCancelDays", 7, "version", -1));
        publishStore(owner, t);
        String anna = uniqueEmail("anna-plan");
        subscribe(host, anna);

        Map<String, Object> draft = new HashMap<>(Map.of("subject", "Wazony na wiosnę", "heading", "Nowe wazony", "body", "Ręcznie robione.",
                "productIds", List.of(productId, draftProduct), "version", 0));
        // Only active products of this store
        assertThat(owner.post(base(t) + "/newsletter/campaigns", draft).code()).isEqualTo("INVALID_PRODUCT");
        draft.put("productIds", List.of(productId, UUID.randomUUID().toString(), UUID.randomUUID().toString(), UUID.randomUUID().toString(),
                UUID.randomUUID().toString()));
        assertThat(owner.post(base(t) + "/newsletter/campaigns", draft).code()).isEqualTo("TOO_MANY_PRODUCTS");
        draft.put("productIds", List.of(productId));
        var created = owner.post(base(t) + "/newsletter/campaigns", draft);
        assertThat(created.status()).as(created.body()).isEqualTo(201);
        String id = created.json().get("id").asString();
        assertThat(created.json().get("productIds").get(0).asString()).isEqualTo(productId);

        // Main photo: upload, describe, replace
        var photo = owner.upload(base(t) + "/newsletter/campaigns/" + id + "/image", StorefrontIT.png(1600, 900), "wazon.png", "image/png");
        assertThat(photo.status()).as(photo.body()).isEqualTo(200);
        String firstImage = photo.json().get("image").get("id").asString();
        var described = owner.put(base(t) + "/newsletter/campaigns/" + id + "/image", Map.of("alt", "Wazony na stole"));
        assertThat(described.json().get("image").get("alt").asString()).isEqualTo("Wazony na stole");
        var replaced = owner.upload(base(t) + "/newsletter/campaigns/" + id + "/image", StorefrontIT.png(1200, 800), "nowy.png", "image/png");
        assertThat(replaced.json().get("image").get("id").asString()).isNotEqualTo(firstImage);
        Integer images = TenantContext.callInTenant(UUID.fromString(t), () -> jdbc.queryForObject(
                "select count(*) from media_assets where owner_type = 'CAMPAIGN' and owner_id = ?", Integer.class, UUID.fromString(id)));
        assertThat(images).isEqualTo(1);

        // Schedule: too soon is refused, then a proper time freezes the content
        long version = replaced.json().get("version").asLong();
        assertThat(owner.post(base(t) + "/newsletter/campaigns/" + id + "/schedule",
                Map.of("at", java.time.Instant.now().plusSeconds(60).toString(), "version", version)).code()).isEqualTo("INVALID_SCHEDULE");
        var scheduled = owner.post(base(t) + "/newsletter/campaigns/" + id + "/schedule",
                Map.of("at", java.time.Instant.now().plus(java.time.Duration.ofDays(1)).toString(), "version", version));
        assertThat(scheduled.status()).as(scheduled.body()).isEqualTo(200);
        assertThat(scheduled.json().get("status").asString()).isEqualTo("SCHEDULED");
        draft.put("version", scheduled.json().get("version").asLong());
        assertThat(owner.put(base(t) + "/newsletter/campaigns/" + id, draft).status()).isIn(409, 422);
        assertThat(owner.delete(base(t) + "/newsletter/campaigns/" + id + "/image").status()).isEqualTo(409);

        // Back to a draft, schedule again, and let the job start it once the time has come
        var unscheduled = owner.post(base(t) + "/newsletter/campaigns/" + id + "/unschedule", Map.of());
        assertThat(unscheduled.json().get("status").asString()).isEqualTo("DRAFT");
        assertThat(unscheduled.json().get("scheduledAt").isNull()).isTrue();
        var again = owner.post(base(t) + "/newsletter/campaigns/" + id + "/schedule",
                Map.of("at", java.time.Instant.now().plus(java.time.Duration.ofHours(2)).toString(), "version", unscheduled.json().get("version").asLong()));
        assertThat(again.json().get("status").asString()).isEqualTo("SCHEDULED");
        TenantContext.runAsSystem(() -> jdbc.update("update newsletter_campaigns set scheduled_at = now() - interval '1 minute' where id = ?",
                UUID.fromString(id)));
        campaigns.startScheduled();
        assertThat(owner.get(base(t) + "/newsletter/campaigns/" + id).json().get("status").asString()).isEqualTo("SENDING");
        while (campaigns.sendDue(50) > 0) {
            // drains pending deliveries
        }
        assertThat(owner.get(base(t) + "/newsletter/campaigns/" + id).json().get("status").asString()).isEqualTo("SENT");

        String html = emails.awaitEmail(anna, "Wazony na wiosnę").htmlBody();
        assertThat(html).contains("Wazon lniany", "129,90", "https://" + host + "/api/v1/storefront/newsletter/click?c=", "Wazony na stole", "/api/v1/media/" + t);
        assertThat(html).doesNotContain("Szkic");
    }

    private Map<String, Object> panelOrder(String email, String shippingId) {
        Map<String, Object> c = new HashMap<>();
        c.put("email", email);
        c.put("phone", "+48 600 100 200");
        c.put("firstName", "Anna");
        c.put("lastName", "Klientka");
        c.put("shippingAddress", Map.of("name", "Anna Klientka", "line1", "ul. Piotrkowska 1", "postalCode", "90-001", "city", "Łódź", "countryCode", "PL"));
        c.put("shippingMethodId", shippingId);
        c.put("paymentMethod", "COD");
        c.put("termsAccepted", true);
        c.put("marketingConsent", false);
        return c;
    }

    private static final Pattern CLICK = Pattern.compile("href=\"(https://[^\"]+/api/v1/storefront/newsletter/click\\?[^\"]+)\"");

    @Test
    void audienceGroupsFormattingClicksRevenueTestsAndCopies() throws Exception {
        ApiClient owner = registeredUser(uniqueEmail("wyniki"));
        String slug = uniqueSlug("wyniki");
        String host = slug + ".shopivo.test";
        String t = createStore(owner, "Sklep Wyników", slug);
        String ceramics = owner.post(base(t) + "/categories", Map.of("name", "Ceramika", "visible", true, "version", 0)).json().get("id").asString();
        String mugs = owner.post(base(t) + "/categories", Map.of("name", "Kubki", "parentId", ceramics, "visible", true, "version", 0))
                .json().get("id").asString();
        String other = owner.post(base(t) + "/categories", Map.of("name", "Tekstylia", "visible", true, "version", 0)).json().get("id").asString();
        Map<String, Object> v = new HashMap<>(Map.of("optionValues", Map.of(), "sku", "W-1", "priceMinor", 5000, "trackInventory", false,
                "allowBackorder", false, "initialStock", 0));
        Map<String, Object> product = new HashMap<>(Map.of("name", "Kubek", "status", "ACTIVE", "variants", List.of(v), "version", 0));
        product.put("categoryIds", List.of(mugs));
        String variant = owner.post(base(t) + "/products", product).json().get("variants").get(0).get("id").asString();
        String shipping = owner.post(base(t) + "/shipping-methods", Map.of("name", "Kurier", "type", "COURIER", "priceMinor", 1000, "active", true, "version", 0))
                .json().get("id").asString();
        owner.put(base(t) + "/payment-settings", Map.of("bankTransferEnabled", false, "codEnabled", true, "codFeeMinor", 0, "unpaidCancelDays", 7, "version", -1));
        publishStore(owner, t);

        String anna = uniqueEmail("anna-wyniki");
        String jan = uniqueEmail("jan-wyniki");
        subscribe(host, anna);
        subscribe(host, jan);
        // Anna has bought a mug before (a subcategory of Ceramika)
        var first = owner.post(base(t) + "/orders", Map.of("lines", List.of(Map.of("variantId", variant, "quantity", 1)), "customer", panelOrder(anna, shipping)));
        assertThat(first.status()).as(first.body()).isEqualTo(201);

        String camp = base(t) + "/newsletter/campaigns";
        assertThat(owner.get(camp + "/audience").json().get("count").asLong()).isEqualTo(2);
        assertThat(owner.get(camp + "/audience?type=CUSTOMERS").json().get("count").asLong()).isEqualTo(1);
        assertThat(owner.get(camp + "/audience?type=NON_CUSTOMERS").json().get("count").asLong()).isEqualTo(1);
        assertThat(owner.get(camp + "/audience?type=CATEGORY_BUYERS&categoryId=" + ceramics).json().get("count").asLong()).isEqualTo(1);
        assertThat(owner.get(camp + "/audience?type=CATEGORY_BUYERS&categoryId=" + other).json().get("count").asLong()).isZero();

        Map<String, Object> draft = new HashMap<>(Map.of("subject", "Dziękujemy za zakupy", "body", "**Nowość** w sklepie. Zobacz [zły link](javascript:alert(1)).",
                "buttonLabel", "Do sklepu", "buttonUrl", "/produkty", "audience", "CUSTOMERS", "version", 0));
        assertThat(owner.post(camp, draft).code()).isEqualTo("INVALID_LINK");
        draft.put("body", "**Nowość** w sklepie. Przeczytaj [poradnik](/produkty?promocje=tak).");
        draft.put("audience", "CATEGORY_BUYERS");
        assertThat(owner.post(camp, draft).code()).isEqualTo("INVALID_AUDIENCE");
        draft.put("audience", "CUSTOMERS");
        var created = owner.post(camp, draft);
        assertThat(created.status()).as(created.body()).isEqualTo(201);
        String id = created.json().get("id").asString();
        assertThat(created.json().get("audience").asString()).isEqualTo("CUSTOMERS");
        owner.upload(camp + "/" + id + "/image", pl.shopivo.storefront.StorefrontIT.png(1200, 600), "foto.png", "image/png");

        // Tests to other addresses: direct links with UTM tags, at most 3 at once
        String partner = uniqueEmail("wspolnik");
        String second = uniqueEmail("drugi");
        var tested = owner.post(camp + "/" + id + "/test", Map.of("to", List.of(partner, second)));
        assertThat(tested.status()).as(tested.body()).isEqualTo(200);
        String testHtml = emails.awaitEmail(partner, "Dziękujemy za zakupy").htmlBody();
        assertThat(emails.awaitEmail(second, "Dziękujemy za zakupy").subject()).startsWith("[TEST]");
        assertThat(testHtml).contains("<strong", "Nowość", "https://" + host + "/produkty?utm_source=newsletter&amp;utm_medium=email&amp;utm_campaign=dziekujemy-za-zakupy")
                .doesNotContain("/newsletter/click");
        assertThat(owner.post(camp + "/" + id + "/test", Map.of("to", List.of("a@x.pl", "b@x.pl", "c@x.pl", "d@x.pl"))).code()).isEqualTo("TOO_MANY_ADDRESSES");
        assertThat(owner.post(camp + "/" + id + "/test", Map.of("to", List.of("to-nie-adres"))).code()).isEqualTo("INVALID_EMAIL");

        long version = owner.get(camp + "/" + id).json().get("version").asLong();
        var sent = owner.post(camp + "/" + id + "/send", Map.of("version", version));
        assertThat(sent.json().get("recipientsCount").asInt()).isEqualTo(1); // only Anna ordered
        while (campaigns.sendDue(50) > 0) {
            // drains pending deliveries
        }
        assertThat(emails.count(jan, "Dziękujemy za zakupy")).isZero();
        String html = emails.awaitEmail(anna, "Dziękujemy za zakupy").htmlBody();
        Matcher m = CLICK.matcher(html);
        List<String> links = new java.util.ArrayList<>();
        while (m.find()) links.add(m.group(1).replace("&amp;", "&"));
        assertThat(links).hasSize(2); // the link in the text and the button

        // Clicking redirects to the store with UTM tags and is counted (twice the same link = one person, two clicks)
        String button = links.get(1);
        String path = button.substring(button.indexOf("/api/"));
        for (int i = 0; i < 2; i++) {
            var res = mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get(path).header("Host", host)).andReturn().getResponse();
            assertThat(res.getStatus()).isEqualTo(302);
            assertThat(res.getHeader("Location")).isEqualTo("https://" + host + "/produkty?utm_source=newsletter&utm_medium=email&utm_campaign=dziekujemy-za-zakupy");
        }
        // An altered target leads to the home page, not anywhere else
        String forged = path.replaceAll("u=[^&]+", "u=" + java.util.Base64.getUrlEncoder().withoutPadding().encodeToString("https://zlo.example".getBytes()));
        var res = mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get(forged).header("Host", host)).andReturn().getResponse();
        assertThat(res.getHeader("Location")).isEqualTo("/");

        // Anna orders after the click: attributed to the campaign (the order from before is not)
        var after = owner.post(base(t) + "/orders", Map.of("lines", List.of(Map.of("variantId", variant, "quantity", 2)), "customer", panelOrder(anna, shipping)));
        long total = after.json().get("totalMinor").asLong();
        var details = owner.get(camp + "/" + id).json().get("stats");
        assertThat(details.get("clickers").asInt()).isEqualTo(1);
        assertThat(details.get("clicks").asInt()).isEqualTo(2);
        assertThat(details.get("orders").asInt()).isEqualTo(1);
        assertThat(details.get("revenueMinor").asLong()).isEqualTo(total);
        assertThat(details.get("links").get(0).get("url").asString()).isEqualTo("https://" + host + "/produkty");
        var listed = owner.get(camp).json().get("campaigns").get(0);
        assertThat(listed.get("stats").get("orders").asInt()).isEqualTo(1);

        // Copy: a new draft with the same content, recipients and photo
        var copy = owner.post(camp + "/" + id + "/duplicate", Map.of());
        assertThat(copy.status()).as(copy.body()).isEqualTo(201);
        assertThat(copy.json().get("subject").asString()).isEqualTo("Kopia: Dziękujemy za zakupy");
        assertThat(copy.json().get("status").asString()).isEqualTo("DRAFT");
        assertThat(copy.json().get("audience").asString()).isEqualTo("CUSTOMERS");
        assertThat(copy.json().get("image").isNull()).isFalse();
        assertThat(owner.delete(camp + "/" + copy.json().get("id").asString()).status()).isEqualTo(204);
    }
}
