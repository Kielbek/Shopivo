package pl.shopivo.content;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletResponse;
import pl.shopivo.support.ApiClient;
import pl.shopivo.support.IntegrationTest;
import tools.jackson.databind.JsonNode;

/** The contact page: several e-mails and phones, customer service hours, the form on or off. */
class ContactPageIT extends IntegrationTest {

    private static String base(String t) {
        return "/api/v1/tenants/" + t;
    }

    private MockHttpServletResponse sf(String host, String path) throws Exception {
        return mvc.perform(get("/api/v1/storefront" + path).header("Host", host)).andReturn().getResponse();
    }

    private JsonNode json(MockHttpServletResponse r) throws Exception {
        return jsonMapper.readTree(r.getContentAsString(StandardCharsets.UTF_8));
    }

    private static Map<String, Object> channel(String type, String label, String value) {
        Map<String, Object> m = new HashMap<>();
        m.put("type", type);
        m.put("label", label);
        m.put("value", value);
        return m;
    }

    private static List<Map<String, Object>> weekdays(String from, String to) {
        List<Map<String, Object>> days = new ArrayList<>();
        for (int d = 1; d <= 7; d++) {
            Map<String, Object> m = new HashMap<>(Map.of("day", d, "open", d <= 5));
            if (d <= 5) {
                m.put("from", from);
                m.put("to", to);
            }
            days.add(m);
        }
        return days;
    }

    private static Map<String, Object> settings(List<?> channels, List<?> hours, boolean form) {
        Map<String, Object> m = new HashMap<>();
        m.put("formEnabled", form);
        m.put("title", "Kontakt z nami");
        m.put("intro", "Odpowiadamy w dni robocze.");
        m.put("channels", channels);
        m.put("hours", hours);
        m.put("hoursNote", "W święta nieczynne.");
        m.put("responseTime", "Odpowiadamy w ciągu 24 godzin");
        m.put("showAddress", true);
        return m;
    }

    private void readyToPublish(ApiClient owner, String t) {
        Map<String, Object> v = new HashMap<>(Map.of("optionValues", Map.of(), "sku", "K-1", "priceMinor", 4900, "trackInventory", false,
                "allowBackorder", false, "initialStock", 0));
        owner.post(base(t) + "/products", Map.of("name", "Produkt", "status", "ACTIVE", "variants", List.of(v), "version", 0));
        owner.post(base(t) + "/shipping-methods", Map.of("name", "Kurier", "type", "COURIER", "priceMinor", 1500, "active", true, "version", 0));
        owner.put(base(t) + "/payment-settings", Map.of("bankTransferEnabled", false, "codEnabled", true, "codFeeMinor", 0,
                "unpaidCancelDays", 7, "version", -1));
    }

    @Test
    void contactPageHasSeveralChannelsHoursAndAFormThatCanBeSwitchedOff() throws Exception {
        ApiClient owner = registeredUser(uniqueEmail("contact"));
        String slug = uniqueSlug("contact");
        String host = slug + ".shopivo.test";
        String t = createStore(owner, "Sklep z kontaktem", slug);

        // Before the first save: built from the store's settings, form on
        JsonNode first = owner.get(base(t) + "/contact-settings").json();
        assertThat(first.get("saved").asBoolean()).isFalse();
        assertThat(first.get("formEnabled").asBoolean()).isTrue();

        // Validation
        assertThat(owner.put(base(t) + "/contact-settings", settings(List.of(channel("PHONE", "Biuro", "+48 600 100 200")), List.of(), true)).code())
                .isEqualTo("EMAIL_REQUIRED");
        assertThat(owner.put(base(t) + "/contact-settings", settings(List.of(channel("EMAIL", "", "nie-mail")), List.of(), true)).code())
                .isEqualTo("EMAIL_INVALID");
        assertThat(owner.put(base(t) + "/contact-settings",
                settings(List.of(channel("EMAIL", "", "a@b.pl"), channel("PHONE", "", "abc")), List.of(), true)).code()).isEqualTo("PHONE_INVALID");
        assertThat(owner.put(base(t) + "/contact-settings",
                settings(List.of(channel("EMAIL", "", "a@b.pl"), channel("PHONE", "", "12-34-5")), List.of(), true)).code()).isEqualTo("PHONE_INVALID");
        assertThat(owner.put(base(t) + "/contact-settings",
                settings(List.of(channel("EMAIL", "", "a@b.pl")), weekdays("17:00", "09:00"), true)).code()).isEqualTo("HOURS_INVALID");
        assertThat(owner.put(base(t) + "/contact-settings",
                settings(List.of(channel("EMAIL", "", "a@b.pl")), weekdays("09:00", "17:00").subList(0, 3), true)).code()).isEqualTo("HOURS_INVALID");

        // Two e-mails and two phones (a duplicate is dropped), weekday hours
        var saved = owner.put(base(t) + "/contact-settings", settings(List.of(
                channel("EMAIL", "Obsługa klienta", "pomoc@sklep.pl"),
                channel("EMAIL", "Zwroty i reklamacje", "zwroty@sklep.pl"),
                channel("EMAIL", "Duplikat", "POMOC@sklep.pl"),
                channel("PHONE", "Infolinia", "+48 600 100 200"),
                channel("PHONE", "Hurt", "22 123 45 67")), weekdays("09:00", "17:00"), true));
        assertThat(saved.status()).as(saved.body()).isEqualTo(200);
        assertThat(saved.json().get("saved").asBoolean()).isTrue();
        assertThat(saved.json().get("channels").size()).isEqualTo(4);

        // Not published: nothing public
        assertThat(sf(host, "/contact").getStatus()).isEqualTo(404);
        readyToPublish(owner, t);
        publishStore(owner, t);

        JsonNode page = json(sf(host, "/contact"));
        assertThat(page.get("title").asString()).isEqualTo("Kontakt z nami");
        assertThat(page.get("formEnabled").asBoolean()).isTrue();
        assertThat(page.get("channels").size()).isEqualTo(4);
        assertThat(page.get("hours").size()).isEqualTo(2);
        assertThat(page.get("hours").get(0).get("days").asString()).isEqualTo("Pon–Pt");
        assertThat(page.get("hours").get(0).get("hours").asString()).isEqualTo("9:00–17:00");
        assertThat(page.get("hours").get(1).get("days").asString()).isEqualTo("Sob–Nd");
        assertThat(page.get("hours").get(1).get("open").asBoolean()).isFalse();
        assertThat(page.get("openingSpec").get(0).get("days").size()).isEqualTo(5);
        assertThat(page.get("responseTime").asString()).contains("24 godzin");

        // Form off
        owner.put(base(t) + "/contact-settings", settings(List.of(channel("EMAIL", "", "pomoc@sklep.pl")), List.of(), false));
        JsonNode off = json(sf(host, "/contact"));
        assertThat(off.get("formEnabled").asBoolean()).isFalse();
        assertThat(off.get("hours").size()).isZero();

        // Template preview: an example address only
        assertThat(mvc.perform(get("/api/v1/storefront/demo/NORDIVO/contact")).andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8))
                .contains("example.com");

        // Another store can't read or change it
        ApiClient other = registeredUser(uniqueEmail("contact-other"));
        assertThat(other.get(base(t) + "/contact-settings").status()).isIn(403, 404);
        assertThat(other.put(base(t) + "/contact-settings", settings(List.of(channel("EMAIL", "", "x@y.pl")), List.of(), true)).status()).isIn(403, 404);
    }
}
