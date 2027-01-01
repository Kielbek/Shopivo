package pl.shopivo.contact;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import java.util.HashMap;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import pl.shopivo.email.EmailMessage;
import pl.shopivo.support.ApiClient;
import pl.shopivo.support.IntegrationTest;

/** The contact form on Sklepoo's website: stored for platform staff, forwarded by e-mail, protected against abuse. */
class ContactIT extends IntegrationTest {

    private int send(String ip, Map<String, Object> body, boolean header) throws Exception {
        var b = post("/api/v1/contact").contentType(MediaType.APPLICATION_JSON).content(jsonMapper.writeValueAsString(body));
        if (header) b.header("X-Requested-With", "shopivo");
        return mvc.perform(b.with(req -> {
            req.setRemoteAddr(ip);
            return req;
        })).andReturn().getResponse().getStatus();
    }

    private static Map<String, Object> message(String email, String text) {
        return message("Jan Kowalski", email, text);
    }

    private static Map<String, Object> message(String name, String email, String text) {
        return new HashMap<>(Map.of("name", name, "email", email, "topic", "MIGRATION", "message", text));
    }

    @Test
    void storedForStaffAndForwardedWithReplyTo() throws Exception {
        String email = uniqueEmail("kontakt");
        // The sender's name tries to inject a header; it also tells this message apart from the other tests' ones
        String name = "Anna\r\nBcc: zly@example.com Nowak";
        assertThat(send("203.0.113.10", message(name, email, "Chcę przenieść sklep z innej platformy."), false)).isEqualTo(403);
        assertThat(send("203.0.113.10", message(name, "nie-mail", "Chcę przenieść sklep z innej platformy."), true)).isEqualTo(422);
        assertThat(send("203.0.113.10", message(name, email, "Za krótko"), true)).isEqualTo(422);
        assertThat(send("203.0.113.10", message(name, email.toUpperCase(), "Chcę przenieść sklep z innej platformy.\nMam 300 produktów."), true)).isEqualTo(202);

        EmailMessage mail = emails.awaitEmail("kontakt@shopivo.test", "Anna Bcc: zly@example.com Nowak");
        assertThat(mail.subject()).doesNotContain("\n").doesNotContain("\r").contains("Anna Bcc: zly@example.com Nowak");
        assertThat(mail.replyTo()).isEqualTo(email.toLowerCase());
        assertThat(mail.textBody()).contains("Mam 300 produktów.").contains("https://admin.shopivo.test/wiadomosci");

        // A bot filling the hidden field is answered like a person, but nothing is stored or sent
        String botEmail = uniqueEmail("bot");
        Map<String, Object> bot = message(name, botEmail, "Kup tanie linki SEO, najlepsza oferta!");
        bot.put("website", "https://spam.example");
        assertThat(send("203.0.113.11", bot, true)).isEqualTo(202);

        ApiClient admin = login("admin@shopivo.test", "Platforma!Testowa-2026");
        var list = admin.get("/api/v1/admin/contact-messages?handled=false&size=100").json().get("items");
        assertThat(list.toString()).contains(email.toLowerCase()).doesNotContain(botEmail);
        String id = null;
        for (var item : list) {
            if (item.get("email").asString().equals(email.toLowerCase())) id = item.get("id").asString();
        }
        assertThat(admin.get("/api/v1/admin/contact-messages/summary").json().get("unhandled").asLong()).isPositive();
        assertThat(admin.put("/api/v1/admin/contact-messages/" + id + "/handled", Map.of("handled", true)).status()).isEqualTo(204);
        assertThat(admin.get("/api/v1/admin/contact-messages?handled=true&size=100").body()).contains(id);
        assertThat(admin.get("/api/v1/admin/contact-messages?handled=false&size=100").body()).doesNotContain(id);

        // Merchants and visitors cannot read the messages
        assertThat(registeredUser(uniqueEmail("kupiec")).get("/api/v1/admin/contact-messages").status()).isEqualTo(403);
        assertThat(client().get("/api/v1/admin/contact-messages").status()).isEqualTo(401);
        assertThat(client().get("/api/v1/contact").status()).isEqualTo(200);
    }

    @Test
    void rateLimitedPerAddressAndPerSender() throws Exception {
        String email = uniqueEmail("limit");
        for (int i = 0; i < 3; i++) {
            assertThat(send("203.0.113." + (20 + i), message(email, "Pytanie numer " + i + " o cennik."), true)).isEqualTo(202);
        }
        assertThat(send("203.0.113.30", message(email, "Czwarte pytanie o cennik."), true)).isEqualTo(429);
        for (int i = 0; i < 5; i++) {
            assertThat(send("203.0.113.40", message(uniqueEmail("ip" + i), "Pytanie z jednego adresu."), true)).isEqualTo(202);
        }
        assertThat(send("203.0.113.40", message(uniqueEmail("ip-x"), "Szóste pytanie z adresu."), true)).isEqualTo(429);
    }

    /** The legal pages of the platform read who runs it from configuration; missing values stay empty, never invented. */
    @Test
    void operatorDataIsPublicAndComesFromConfiguration() throws Exception {
        var response = mvc.perform(get("/api/v1/legal/operator")).andReturn().getResponse();
        assertThat(response.getStatus()).isEqualTo(200);
        var json = jsonMapper.readTree(response.getContentAsString());
        assertThat(json.get("name").asString()).isEqualTo("Sklepo Test sp. z o.o.");
        assertThat(json.get("email").asString()).isEqualTo("prawne@shopivo.test");
        assertThat(json.get("address").isNull()).isTrue();
        assertThat(json.get("taxId").isNull()).isTrue();
        assertThat(json.get("hostingProvider").isNull()).isTrue();
    }

    /** The admin edits the operator data in the panel; the public pages follow, and a reset goes back to configuration. */
    @Test
    void adminEditsOperatorDataAndCanGoBackToConfiguration() throws Exception {
        var admin = login("admin@shopivo.test", "Platforma!Testowa-2026");
        try {
            var state = admin.get("/api/v1/admin/operator").json();
            assertThat(state.get("source").asString()).isEqualTo("CONFIG");
            assertThat(state.get("operator").get("name").asString()).isEqualTo("Sklepo Test sp. z o.o.");

            var owner = registeredUser(uniqueEmail("operator-owner"));
            assertThat(owner.put("/api/v1/admin/operator", Map.of("name", "X")).status()).isEqualTo(403);
            assertThat(admin.put("/api/v1/admin/operator", Map.of("name", "Firma", "email", "bez-malpy")).code()).isEqualTo("INVALID_EMAIL");
            assertThat(admin.put("/api/v1/admin/operator", Map.of("name", "Firma", "taxId", "abc")).code()).isEqualTo("INVALID_TAX_ID");

            var saved = admin.put("/api/v1/admin/operator", Map.of("name", " Nowa Firma sp. z o.o. ", "address", "ul. Testowa 1, 00-001 Warszawa",
                    "taxId", "PL 123-456-78-90", "email", "kontakt@shopivo.test"));
            assertThat(saved.status()).as(saved.body()).isEqualTo(200);
            assertThat(saved.json().get("source").asString()).isEqualTo("PANEL");

            var pub = jsonMapper.readTree(mvc.perform(get("/api/v1/legal/operator")).andReturn().getResponse().getContentAsString());
            assertThat(pub.get("name").asString()).isEqualTo("Nowa Firma sp. z o.o.");
            assertThat(pub.get("taxId").asString()).isEqualTo("PL 123-456-78-90");
            assertThat(pub.get("registry").isNull()).isTrue(); // cleared fields are not filled in from configuration
        } finally {
            var reset = admin.delete("/api/v1/admin/operator");
            assertThat(reset.status()).isEqualTo(200);
            assertThat(reset.json().get("source").asString()).isEqualTo("CONFIG");
        }
        var pub = jsonMapper.readTree(mvc.perform(get("/api/v1/legal/operator")).andReturn().getResponse().getContentAsString());
        assertThat(pub.get("email").asString()).isEqualTo("prawne@shopivo.test");
    }
}
