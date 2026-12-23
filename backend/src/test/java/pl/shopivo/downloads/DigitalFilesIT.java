package pl.shopivo.downloads;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;

import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletResponse;
import pl.shopivo.email.EmailMessage;
import pl.shopivo.support.ApiClient;
import pl.shopivo.support.IntegrationTest;
import tools.jackson.databind.JsonNode;

/** Files of a digital product: upload in the panel, the e-mail after payment, the link's limits and a fresh link. */
class DigitalFilesIT extends IntegrationTest {

    private static final Pattern LINK = Pattern.compile("/pobierz/([A-Za-z0-9_-]{20,100})/([0-9a-f-]{36})");

    private MockHttpServletResponse download(String host, String token, String fileId) throws Exception {
        return mvc.perform(get("/api/v1/storefront/downloads/" + token + "/" + fileId).header("Host", host).with(r -> {
            r.setRemoteAddr("203.0.113." + (int) (Math.random() * 250 + 1));
            return r;
        })).andReturn().getResponse();
    }

    private static JsonNode product(ApiClient owner, String t, String name, String type) {
        Map<String, Object> v = new HashMap<>(Map.of("optionValues", Map.of(), "priceMinor", 4900, "trackInventory", false,
                "allowBackorder", false, "initialStock", 0));
        var p = owner.post("/api/v1/tenants/" + t + "/products", Map.of("name", name, "status", "ACTIVE", "type", type, "variants", List.of(v), "version", 0));
        assertThat(p.status()).as(p.body()).isEqualTo(201);
        return p.json();
    }

    private void ready(ApiClient owner, String t) {
        owner.post("/api/v1/tenants/" + t + "/shipping-methods", Map.of("name", "Kurier", "type", "COURIER", "priceMinor", 1000, "active", true, "version", 0));
        owner.put("/api/v1/tenants/" + t + "/payment-settings", Map.of("bankTransferEnabled", false, "codEnabled", true, "codFeeMinor", 0,
                "unpaidCancelDays", 7, "version", -1));
    }

    @Test
    void theBuyerGetsTheFilesAfterPaymentWithinTheLimits() throws Exception {
        ApiClient owner = registeredUser(uniqueEmail("cyfra"));
        String slug = uniqueSlug("cyfra");
        String host = slug + ".shopivo.test";
        String t = createStore(owner, "Pracownia Plików", slug);
        String base = "/api/v1/tenants/" + t;
        JsonNode ebook = product(owner, t, "Poradnik ceramiki", "DIGITAL");
        String productId = ebook.get("id").asString();
        JsonNode physical = product(owner, t, "Kubek", "PHYSICAL");
        ready(owner, t);
        publishStore(owner, t);

        // Upload: only digital products, names without folders, empty files refused
        byte[] pdf = "%PDF-1.7 poradnik".getBytes(StandardCharsets.UTF_8);
        var up = owner.uploadRaw(base + "/products/" + productId + "/files?name=" + java.net.URLEncoder.encode("C:\\tmp\\Poradnik ceramiki.pdf",
                StandardCharsets.UTF_8).replace("+", "%20") + "&type=application/pdf", pdf);
        assertThat(up.status()).as(up.body()).isEqualTo(200);
        assertThat(up.json().get("name").asString()).isEqualTo("Poradnik ceramiki.pdf");
        assertThat(up.json().get("sizeBytes").asLong()).isEqualTo(pdf.length);
        String fileId = up.json().get("id").asString();
        assertThat(owner.uploadRaw(base + "/products/" + productId + "/files?name=pusty.pdf", new byte[0]).status()).isEqualTo(422);
        var notDigital = owner.uploadRaw(base + "/products/" + physical.get("id").asString() + "/files?name=a.pdf", pdf);
        assertThat(notDigital.json().get("code").asString()).isEqualTo("NOT_DIGITAL");
        assertThat(owner.get(base + "/products/" + productId + "/files").json()).hasSize(1);

        // Another store sees nothing
        ApiClient other = registeredUser(uniqueEmail("obcy"));
        createStore(other, "Obcy", uniqueSlug("obcy"));
        assertThat(other.get(base + "/products/" + productId + "/files").status()).isEqualTo(404);

        // An order: nothing before payment
        String buyer = uniqueEmail("kupujacy");
        var order = owner.post(base + "/orders", Map.of("lines", List.of(Map.of("variantId", ebook.get("variants").get(0).get("id").asString(), "quantity", 1)),
                "customer", Map.of("email", buyer, "firstName", "Ola", "lastName", "Nowak", "paymentMethod", "MANUAL", "termsAccepted", false,
                        "marketingConsent", false)));
        assertThat(order.status()).as(order.body()).isEqualTo(201);
        String orderId = order.json().get("id").asString();
        JsonNode before = owner.get(base + "/orders/" + orderId + "/downloads").json();
        assertThat(before.get("sentAt").isNull()).isTrue();
        assertThat(owner.post(base + "/orders/" + orderId + "/downloads/resend", Map.of()).json().get("code").asString()).isEqualTo("NOT_PAID");

        // Paid: one e-mail with a link per file
        var paid = owner.post(base + "/orders/" + orderId + "/paid", Map.of("version", order.json().get("version").asLong()));
        assertThat(paid.status()).as(paid.body()).isEqualTo(200);
        EmailMessage mail = emails.awaitEmail(buyer, "gotowe do pobrania");
        assertThat(mail.htmlBody()).contains("Poradnik ceramiki.pdf", "Pobierz", "Pracownia Plików");
        Matcher m = LINK.matcher(mail.htmlBody());
        assertThat(m.find()).isTrue();
        String token = m.group(1);
        assertThat(m.group(2)).isEqualTo(fileId);

        // The file, as an attachment, five times
        for (int i = 0; i < DigitalFiles.DOWNLOAD_LIMIT; i++) {
            MockHttpServletResponse r = download(host, token, fileId);
            assertThat(r.getStatus()).isEqualTo(200);
            assertThat(r.getContentAsByteArray()).isEqualTo(pdf);
            assertThat(r.getHeader("Content-Disposition")).startsWith("attachment;").contains("filename*=UTF-8''Poradnik%20ceramiki.pdf");
            assertThat(r.getContentType()).isEqualTo("application/octet-stream");
        }
        MockHttpServletResponse limit = download(host, token, fileId);
        assertThat(limit.getStatus()).isEqualTo(410);
        assertThat(limit.getContentAsString(StandardCharsets.UTF_8)).contains("pobrano już 5 razy");
        assertThat(owner.get(base + "/orders/" + orderId + "/downloads").json().get("files").get(0).get("downloads").asInt()).isEqualTo(5);

        // Wrong token, or the link on another store's address
        assertThat(download(host, "x".repeat(43), fileId).getStatus()).isEqualTo(404);
        String otherSlug = uniqueSlug("inny");
        createStore(other, "Inny", otherSlug);
        assertThat(download(otherSlug + ".shopivo.test", token, fileId).getStatus()).isEqualTo(404);

        // A fresh link: the old one stops working, counts start again
        var resent = owner.post(base + "/orders/" + orderId + "/downloads/resend", Map.of());
        assertThat(resent.status()).as(resent.body()).isEqualTo(200);
        assertThat(resent.json().get("files").get(0).get("downloads").asInt()).isZero();
        assertThat(emails.count(buyer, "gotowe do pobrania")).isEqualTo(2);
        assertThat(download(host, token, fileId).getStatus()).isEqualTo(404);
        String newest = null;
        for (EmailMessage e : emails.sent().stream().filter(x -> x.to().equalsIgnoreCase(buyer)).toList()) {
            Matcher mm = LINK.matcher(e.htmlBody());
            if (mm.find() && !mm.group(1).equals(token)) newest = mm.group(1);
        }
        assertThat(newest).isNotNull();
        assertThat(download(host, newest, fileId).getStatus()).isEqualTo(200);

        // The product cannot be deleted while the link works; an unsold file can be removed
        var del = owner.delete(base + "/products/" + productId);
        assertThat(del.json().get("code").asString()).isEqualTo("PRODUCT_HAS_DOWNLOADS");
        var spare = owner.uploadRaw(base + "/products/" + productId + "/files?name=extra.zip", new byte[] {1, 2, 3});
        assertThat(owner.delete(base + "/products/" + productId + "/files/" + spare.json().get("id").asString()).status()).isEqualTo(204);
        assertThat(owner.get(base + "/products/" + productId + "/files").json()).hasSize(1);

        // A canceled order closes the link
        owner.post(base + "/orders/" + orderId + "/status", Map.of("status", "CANCELED", "reason", "test",
                "version", owner.get(base + "/orders/" + orderId).json().get("version").asLong()));
        assertThat(download(host, newest, fileId).getStatus()).isEqualTo(410);
    }
}
