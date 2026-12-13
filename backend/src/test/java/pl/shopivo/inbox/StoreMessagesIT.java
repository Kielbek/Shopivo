package pl.shopivo.inbox;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import pl.shopivo.email.EmailMessage;
import pl.shopivo.support.ApiClient;
import pl.shopivo.support.IntegrationTest;

/** The store contact form: a customer writes, the store sees counters, reads, replies by e-mail and archives. */
class StoreMessagesIT extends IntegrationTest {

    private static String base(String t) {
        return "/api/v1/tenants/" + t + "/messages";
    }

    private int contact(String host, Map<String, Object> body, boolean header) throws Exception {
        var b = post("/api/v1/storefront/contact").header("Host", host).contentType(MediaType.APPLICATION_JSON)
                .content(jsonMapper.writeValueAsString(body));
        if (header) b.header("X-Requested-With", "shopivo");
        return mvc.perform(b.with(req -> {
            req.setRemoteAddr("203.0.113." + (int) (Math.random() * 250 + 1));
            return req;
        })).andReturn().getResponse().getStatus();
    }

    @Test
    void customerWritesAndStoreReplies() throws Exception {
        ApiClient owner = registeredUser(uniqueEmail("skrzynka"));
        String slug = uniqueSlug("skrzynka");
        String host = slug + ".shopivo.test";
        String t = createStore(owner, "Sklep Skrzynka", slug);
        Map<String, Object> v = new HashMap<>(Map.of("optionValues", Map.of(), "sku", "S-1", "priceMinor", 1000, "trackInventory", false,
                "allowBackorder", false, "initialStock", 0));
        owner.post("/api/v1/tenants/" + t + "/products", Map.of("name", "Produkt", "status", "ACTIVE", "variants", List.of(v), "version", 0));
        owner.post("/api/v1/tenants/" + t + "/shipping-methods", Map.of("name", "Kurier", "type", "COURIER", "priceMinor", 1000, "active", true, "version", 0));
        owner.put("/api/v1/tenants/" + t + "/payment-settings", Map.of("bankTransferEnabled", false, "codEnabled", true, "codFeeMinor", 0, "unpaidCancelDays", 7, "version", -1));
        publishStore(owner, t);

        String customer = uniqueEmail("klientka");
        Map<String, Object> msg = new HashMap<>(Map.of("name", "Anna\r\nBcc: x@example.com", "email", customer, "subject", "Pytanie o rozmiar",
                "orderNumber", "1001", "message", "Dzień dobry,\nczy sukienka jest dostępna w rozmiarze M?"));
        assertThat(contact(host, msg, false)).isEqualTo(403);
        assertThat(contact(host, Map.of("name", "A", "email", "zly-adres", "message", "Za krótko"), true)).isEqualTo(422);
        // The honeypot: answered like a success, nothing stored
        Map<String, Object> bot = new HashMap<>(msg);
        bot.put("website", "http://spam.example");
        assertThat(contact(host, bot, true)).isEqualTo(202);
        assertThat(contact(host, msg, true)).isEqualTo(202);

        EmailMessage notice = emails.awaitEmail("zamowienia@example.com", "Pytanie o rozmiar");
        assertThat(notice.replyTo()).isEqualTo(customer);
        assertThat(notice.subject()).doesNotContain("\n").contains("Anna Bcc");
        assertThat(notice.htmlBody()).contains("/sklep/" + t + "/wiadomosci/");

        var counts = owner.get(base(t) + "/summary").json();
        assertThat(counts.get("unread").asLong()).isEqualTo(1);
        assertThat(counts.get("unanswered").asLong()).isEqualTo(1);
        var list = owner.get(base(t) + "?filter=UNREAD").json().get("items");
        assertThat(list.size()).isEqualTo(1);
        String id = list.get(0).get("id").asString();
        assertThat(owner.get(base(t) + "?q=rozmiarze").json().get("items").size()).isEqualTo(1);
        assertThat(owner.get(base(t) + "?q=nieistnieje").json().get("items").size()).isZero();

        // Another store sees nothing
        ApiClient other = registeredUser(uniqueEmail("obca"));
        createStore(other, "Obca", uniqueSlug("obca"));
        assertThat(other.get(base(t) + "/" + id).status()).isIn(403, 404);

        // Opening marks read
        var opened = owner.get(base(t) + "/" + id).json();
        assertThat(opened.get("orderNumber").asString()).isEqualTo("1001");
        assertThat(opened.get("readAt").isNull()).isFalse();
        assertThat(owner.get(base(t) + "/summary").json().get("unread").asLong()).isZero();
        assertThat(owner.put(base(t) + "/" + id + "/read", Map.of("value", false)).json().get("readAt").isNull()).isTrue();

        // Reply: stored, e-mailed to the customer, counters updated
        assertThat(owner.post(base(t) + "/" + id + "/replies", Map.of("body", " ")).status()).isEqualTo(422);
        var replied = owner.post(base(t) + "/" + id + "/replies", Map.of("body", "Tak, rozmiar M jest dostępny.\nPozdrawiamy"));
        assertThat(replied.status()).as(replied.body()).isEqualTo(200);
        assertThat(replied.json().get("replies").size()).isEqualTo(1);
        assertThat(replied.json().get("replies").get(0).get("sentByName").asString()).isEqualTo("Jan Testowy");
        EmailMessage answer = emails.awaitEmail(customer, "Re: Pytanie o rozmiar");
        assertThat(answer.htmlBody()).contains("rozmiar M jest dostępny", "Sklep Skrzynka", "czy sukienka jest dostępna");
        var after = owner.get(base(t) + "/summary").json();
        assertThat(after.get("unanswered").asLong()).isZero();
        assertThat(after.get("unread").asLong()).isZero();

        // Archive
        assertThat(owner.put(base(t) + "/" + id + "/archived", Map.of("value", true)).status()).isEqualTo(200);
        assertThat(owner.get(base(t)).json().get("items").size()).isZero();
        assertThat(owner.get(base(t) + "?filter=ARCHIVED").json().get("items").size()).isEqualTo(1);
        assertThat(owner.delete(base(t) + "/" + id).status()).isEqualTo(204);
        assertThat(owner.get(base(t) + "/summary").json().get("all").asLong()).isZero();
    }
}
