package pl.shopivo.digests;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import pl.shopivo.email.EmailMessage;
import pl.shopivo.support.ApiClient;
import pl.shopivo.support.IntegrationTest;
import tools.jackson.databind.JsonNode;

/** Daily and weekly summary e-mails: own setting per member, content by role, sent once per period, nothing when empty. */
class StoreDigestsIT extends IntegrationTest {

    private static final ZoneId WARSAW = ZoneId.of("Europe/Warsaw");

    @Autowired
    StoreDigests digests;

    /** 8:00 tomorrow in the store's zone: the daily digest about today is due. */
    private static Instant tomorrowMorning() {
        return LocalDate.now(WARSAW).plusDays(1).atTime(LocalTime.of(8, 0)).atZone(WARSAW).toInstant();
    }

    private static Map<String, Object> variant(String sku, long price, int stock) {
        Map<String, Object> v = new HashMap<>();
        v.put("optionValues", Map.of());
        v.put("sku", sku);
        v.put("priceMinor", price);
        v.put("trackInventory", true);
        v.put("allowBackorder", false);
        v.put("initialStock", stock);
        return v;
    }

    @Test
    void dailySummaryByRoleOncePerDay() {
        String ownerEmail = uniqueEmail("wlasciciel");
        ApiClient owner = registeredUser(ownerEmail);
        String t = createStore(owner, "Pracownia Gliny", uniqueSlug("glina"));
        String base = "/api/v1/tenants/" + t;
        String mug = owner.post(base + "/products", Map.of("name", "Kubek z uchem", "status", "ACTIVE", "version", 0,
                "variants", List.of(variant("KUB-D", 4500, 4)))).json().get("variants").get(0).get("id").asString();
        String ship = owner.post(base + "/shipping-methods", Map.of("name", "Kurier", "type", "COURIER", "priceMinor", 1500,
                "active", true, "version", 0)).json().get("id").asString();
        var placed = owner.post(base + "/orders", Map.of("lines", List.of(Map.of("variantId", mug, "quantity", 2)),
                "customer", Map.of("email", uniqueEmail("klient"), "firstName", "Ola", "lastName", "Nowak", "paymentMethod", "MANUAL",
                        "termsAccepted", false, "marketingConsent", false, "shippingMethodId", ship,
                        "shippingAddress", Map.of("name", "Ola Nowak", "line1", "ul. Polna 1", "postalCode", "00-001", "city", "Warszawa"))));
        assertThat(placed.status()).as(placed.body()).isEqualTo(201);

        // Off until the member turns it on; the owner gets every section
        JsonNode setting = owner.get(base + "/digest").json();
        assertThat(setting.get("frequency").asString()).isEqualTo("OFF");
        assertThat(setting.get("email").asString()).isEqualToIgnoringCase(ownerEmail);
        assertThat(setting.get("sections").toString()).contains("SALES", "ORDERS", "STOCK");
        assertThat(owner.put(base + "/digest", Map.of("frequency", "WEEKLY")).json().get("frequency").asString()).isEqualTo("WEEKLY");
        assertThat(owner.put(base + "/digest", Map.of("frequency", "DAILY")).json().get("frequency").asString()).isEqualTo("DAILY");

        // Customer service: orders and stock, no sales figures
        String staffEmail = uniqueEmail("obsluga");
        ApiClient staff = registeredUser(staffEmail);
        owner.post(base + "/invitations", Map.of("email", staffEmail, "role", "CUSTOMER_SUPPORT"));
        staff.post("/api/v1/invitations/accept", Map.of("token", emails.awaitToken(staffEmail, "Zaproszenie")));
        JsonNode staffSetting = staff.get(base + "/digest").json();
        assertThat(staffSetting.get("sections").toString()).doesNotContain("SALES").contains("ORDERS", "STOCK");
        staff.put(base + "/digest", Map.of("frequency", "DAILY"));

        // Not before the next morning: turning it on does not send anything right away
        digests.sendDue(Instant.now());
        assertThat(emails.count(ownerEmail, "w sklepie Pracownia Gliny")).isZero();

        digests.sendDue(tomorrowMorning());
        EmailMessage mail = emails.awaitEmail(ownerEmail, "Wczoraj w sklepie Pracownia Gliny");
        assertThat(mail.htmlBody()).contains("Podsumowanie dnia", "Sprzedaż", "Przychód", "105,00 zł", "Zamówienia",
                "Nowe — do przyjęcia", "Czekają na wpłatę", "/zamowienia?status=NEW", "Kubek z uchem", "2 szt.", "Niski stan (1)",
                "/sklep/" + t);
        EmailMessage staffMail = emails.awaitEmail(staffEmail, "Wczoraj w sklepie Pracownia Gliny");
        assertThat(staffMail.htmlBody()).contains("Nowe — do przyjęcia", "Kubek z uchem").doesNotContain("Sprzedaż", "105,00 zł");

        // Once per day, even when the job runs again
        digests.sendDue(tomorrowMorning().plusSeconds(3600));
        assertThat(emails.count(ownerEmail, "Wczoraj w sklepie Pracownia Gliny")).isEqualTo(1);

        // A test digest on demand, weekly layout
        assertThat(owner.post(base + "/digest/test", Map.of("frequency", "WEEKLY")).status()).isEqualTo(204);
        assertThat(emails.awaitEmail(ownerEmail, "Próbne podsumowanie: Tydzień w sklepie Pracownia Gliny").htmlBody())
                .contains("Podsumowanie tygodnia", "105,00 zł", ", do ");

        // Switched off: nothing the next day
        assertThat(owner.put(base + "/digest", Map.of("frequency", "OFF")).json().get("frequency").asString()).isEqualTo("OFF");
        digests.sendDue(tomorrowMorning().plusSeconds(86_400));
        assertThat(emails.count(ownerEmail, "Wczoraj w sklepie Pracownia Gliny")).isEqualTo(1);

        // Another store's member cannot read or change it
        ApiClient other = registeredUser(uniqueEmail("obcy"));
        createStore(other, "Obcy", uniqueSlug("obcy"));
        assertThat(other.get(base + "/digest").status()).isEqualTo(404);
        assertThat(other.put(base + "/digest", Map.of("frequency", "DAILY")).status()).isEqualTo(404);
    }

    @Test
    void quietStoreSendsNothing() {
        String email = uniqueEmail("cisza");
        ApiClient owner = registeredUser(email);
        String t = createStore(owner, "Cichy Sklep", uniqueSlug("cichy"));
        owner.put("/api/v1/tenants/" + t + "/digest", Map.of("frequency", "DAILY"));
        digests.sendDue(tomorrowMorning());
        assertThat(emails.count(email, "w sklepie Cichy Sklep")).isZero();
    }

    @Test
    void momentOfEachFrequency() {
        // Thursday 2026-12-24 06:30 Warsaw: daily = yesterday 7:00, weekly = Monday 21 Dec 7:00
        Instant before = LocalDate.of(2026, 12, 24).atTime(6, 30).atZone(WARSAW).toInstant();
        assertThat(StoreDigests.moment(StoreDigests.Frequency.DAILY, before, WARSAW))
                .isEqualTo(LocalDate.of(2026, 12, 23).atTime(7, 0).atZone(WARSAW).toInstant());
        assertThat(StoreDigests.moment(StoreDigests.Frequency.WEEKLY, before, WARSAW))
                .isEqualTo(LocalDate.of(2026, 12, 21).atTime(7, 0).atZone(WARSAW).toInstant());
        // Monday 6:59 → the previous Monday
        Instant monday = LocalDate.of(2026, 12, 21).atTime(6, 59).atZone(WARSAW).toInstant();
        assertThat(StoreDigests.moment(StoreDigests.Frequency.WEEKLY, monday, WARSAW))
                .isEqualTo(LocalDate.of(2026, 12, 14).atTime(7, 0).atZone(WARSAW).toInstant());
        assertThat(StoreDigests.change(150, 100, "x")).isEqualTo("+50% wobec x");
        assertThat(StoreDigests.change(50, 100, "x")).isEqualTo("−50% wobec x");
        assertThat(StoreDigests.change(50, 0, "x")).isEmpty();
    }
}
