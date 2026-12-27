package pl.shopivo.email;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import pl.shopivo.shared.config.ShopivoProperties;

/** Renders every e-mail template with sample data (previews land in target/email-preview for a visual check). */
class EmailTemplatesTest {

    private final EmailTemplates templates = new EmailTemplates(
            new ShopivoProperties("sklepo.test", "https://app.sklepo.test", null, null, null, null, null, null));

    private EmailMessage render(String template, Map<String, Object> vars) throws IOException {
        EmailMessage m = templates.render(template, "jan@example.com", vars);
        Path dir = Path.of("target", "email-preview");
        Files.createDirectories(dir);
        Files.writeString(dir.resolve(template + (vars.containsKey("brand") ? "-store" : "") + ".html"), m.htmlBody());
        assertThat(m.htmlBody()).doesNotContain("${").doesNotContain(" th:");
        return m;
    }

    @Test
    void invitationShowsDetailsButtonFallbackAndPreheader() throws IOException {
        EmailMessage m = render("invitation", Map.of("storeName", "Kwiaciarnia Róża", "inviterName", "Anna Kowalska",
                "roleLabel", "Menedżer", "link", "https://app.sklepo.test/zaproszenie?token=abc",
                "preheader", "Anna Kowalska zaprasza Cię do zespołu sklepu Kwiaciarnia Róża w Sklepoo.",
                "details", List.of(Map.of("label", "Sklep", "value", "Kwiaciarnia Róża"), Map.of("label", "Rola", "value", "Menedżer"),
                        Map.of("label", "Zaprasza", "value", "Anna Kowalska"), Map.of("label", "Ważne do", "value", "17 grudnia 2026, 14:05"))));
        assertThat(m.subject()).isEqualTo("Zaproszenie do zespołu sklepu Kwiaciarnia Róża");
        assertThat(m.htmlBody()).contains("Przyjmij zaproszenie", "Menedżer", "17 grudnia 2026, 14:05", "data-preheader",
                "https://app.sklepo.test/regulamin", "Polityka prywatności");
        // Plain-text part: link visible, hidden preheader left out.
        assertThat(m.textBody()).contains("Przyjmij zaproszenie: https://app.sklepo.test/zaproszenie?token=abc")
                .doesNotContain("zaprasza Cię do zespołu sklepu Kwiaciarnia Róża w Sklepoo.");
    }

    @Test
    void accountTemplatesRender() throws IOException {
        for (String t : List.of("verify-email", "password-reset")) {
            EmailMessage m = render(t, Map.of("firstName", "Jan", "link", "https://app.sklepo.test/x?token=1"));
            assertThat(m.htmlBody()).contains("Cześć <span>Jan</span>", "https://app.sklepo.test/x?token=1");
        }
        for (String t : List.of("account-exists", "password-changed", "mfa-enabled")) {
            assertThat(render(t, Map.of("firstName", "Jan")).htmlBody()).contains("Jan", "sklepo");
        }
    }

    @Test
    void subscriptionNoticeRenders() throws IOException {
        EmailMessage m = render("subscription-notice", Map.of("subject", "Subskrypcja sklepu Róża wygasła", "heading", "Subskrypcja wygasła",
                "lines", List.of("Sklep nie przyjmuje teraz nowych zamówień."), "ctaLabel", "Odnów subskrypcję",
                "link", "https://app.sklepo.test/sklep/1/subskrypcja"));
        assertThat(m.subject()).isEqualTo("Subskrypcja sklepu Róża wygasła");
        assertThat(m.htmlBody()).contains("Odnów subskrypcję");
    }

    @Test
    void storeMessageIsBrandedWithTheStoreAndPlatformNoticeWithSklepo() throws IOException {
        Map<String, Object> vars = new HashMap<>(Map.of("subject", "Potwierdzenie zamówienia nr 1001", "heading", "Przyjęliśmy Twoje zamówienie",
                "lines", List.of("Dziękujemy za zamówienie w sklepie Kwiaciarnia Róża."), "storeName", "Kwiaciarnia Róża",
                "items", List.of(Map.of("name", "Bukiet róż", "quantity", 2, "total", "198,00 zł")),
                "totals", List.of(Map.of("label", "Produkty", "value", "198,00 zł"), Map.of("label", "Razem (w tym VAT 37,02 zł)", "value", "213,99 zł"))));
        vars.put("brand", "Kwiaciarnia Róża");
        vars.put("illustration", "order");
        EmailMessage customer = render("order-notice", vars);
        // A store's message carries the store's brand only: no Sklepoo logo or illustration
        assertThat(customer.htmlBody()).contains("Wiadomość od sklepu", "Bukiet róż", "213,99 zł").doesNotContain("/regulamin")
                .doesNotContain("/email/order.png").doesNotContain("/icon-192.png");

        vars.remove("brand");
        vars.put("footnote", "Powiadomienie dotyczy sklepu Kwiaciarnia Róża.");
        vars.put("actionUrl", "https://app.sklepo.test/sklep/1/zamowienia/2");
        vars.put("actionLabel", "Otwórz zamówienie");
        EmailMessage merchant = render("order-notice", vars);
        assertThat(merchant.htmlBody()).contains("Otwórz zamówienie", "Powiadomienie dotyczy sklepu", "/regulamin",
                        "https://app.sklepo.test/email/order.png", "https://app.sklepo.test/icon-192.png", "na adres <span")
                .doesNotContain("Wiadomość od sklepu");
    }

    @Test
    void digestShowsSalesAsTilesAndDownloadsAndCampaignRender() throws IOException {
        Map<String, Object> digest = new HashMap<>(Map.of("subject", "Podsumowanie dnia — Kwiaciarnia Róża", "heading", "Wczoraj w sklepie Kwiaciarnia Róża",
                "intro", "Środa, 16 grudnia 2026", "actionUrl", "https://app.sklepo.test/sklep/1", "footnote", "Podsumowania wyłączysz w ustawieniach powiadomień.",
                "sales", List.of(Map.of("label", "Przychód", "value", "1 240,00 zł", "change", "+12% wobec poprzedniego dnia"),
                        Map.of("label", "Zamówienia", "value", "9", "change", ""), Map.of("label", "Średnia wartość", "value", "137,78 zł", "change", "")),
                "tasks", List.of(Map.of("label", "Do wysłania", "value", "3", "url", "https://app.sklepo.test/sklep/1/zamowienia"))));
        String html = render("store-digest", digest).htmlBody();
        assertThat(html).contains("1 240,00 zł", "+12% wobec poprzedniego dnia", "137,78 zł", "Do wysłania", "/email/report.png");

        String files = render("downloads", Map.of("subject", "Twoje pliki", "heading", "Pliki do pobrania", "lines", List.of("Dziękujemy."),
                "brand", "Pracownia", "files", List.of(Map.of("name", "Poradnik.pdf", "size", "2,4 MB", "url", "https://x.test/d/1")))).htmlBody();
        assertThat(files).contains("Poradnik.pdf", "2,4 MB", "https://x.test/d/1", "Pracownia");

        String campaign = render("newsletter-campaign", Map.of("subject", "Nowa kolekcja", "heading", "Nowa kolekcja jest już w sklepie",
                "brand", "Pracownia", "paragraphs", List.of(), "unsubscribeUrl", "https://x.test/wypisz")).htmlBody();
        assertThat(campaign).contains("Nowa kolekcja jest już w sklepie", "Wypisz się");
    }

    @Test
    void storeMessagesShareTheStoreLayoutWithIconPhotosAndDetails() throws IOException {
        String img = "https://app.sklepo.test/email/order.png";
        Map<String, Object> vars = new HashMap<>(Map.of("subject", "Potwierdzenie zamówienia nr RZ-1001", "heading", "Przyjęliśmy Twoje zamówienie",
                "lines", List.of("Dziękujemy za zamówienie w sklepie Kwiaciarnia Róża. Poniżej jego podsumowanie."),
                "items", List.of(Map.of("name", "Bukiet róż", "variant", "Czerwone · 21 szt.", "quantity", "1 szt.", "total", "189,00 zł", "image", img),
                        Map.of("name", "Wazon szklany", "quantity", "1 szt.", "total", "59,00 zł")),
                "totals", List.of(Map.of("label", "Produkty", "value", "248,00 zł"), Map.of("label", "Rabat (WIOSNA10)", "value", "−24,80 zł"),
                        Map.of("label", "Dostawa: Kurier", "value", "14,99 zł"), Map.of("label", "Razem (w tym VAT 44,54 zł)", "value", "238,19 zł")),
                "info", List.of(Map.of("label", "Zamówienie", "lines", List.of("RZ-1001", "27 grudnia 2026")),
                        Map.of("label", "Dostawa", "lines", List.of("Kurier", "Jan Kowalski", "ul. Kwiatowa 5", "00-001 Warszawa")),
                        Map.of("label", "Płatność", "lines", List.of("Płatność online")))));
        vars.putAll(Map.of("brand", "Kwiaciarnia Róża", "brandIcon", "https://app.sklepo.test/icon-192.png", "storeUrl", "https://roza.sklepo.test",
                "storeHost", "roza.sklepo.test", "storeEmail", "kontakt@roza.test"));
        EmailMessage m = templates.render("order-notice", "jan@example.com", vars);
        Files.writeString(Path.of("target", "email-preview", "store-order.html"), m.htmlBody());
        assertThat(m.htmlBody()).contains("https://app.sklepo.test/icon-192.png", img, "Czerwone · 21 szt.", "Rabat (WIOSNA10)",
                "ul. Kwiatowa 5", "Płatność online", "roza.sklepo.test", "mailto:kontakt@roza.test").doesNotContain("/regulamin");

        Map<String, Object> cart = new HashMap<>(vars);
        cart.keySet().removeAll(List.of("info", "brandIcon"));
        cart.putAll(Map.of("subject", "Twój koszyk czeka", "heading", "Zostawiłeś(-aś) coś w koszyku", "actionUrl", "https://roza.sklepo.test/koszyk",
                "actionLabel", "Wróć do koszyka", "unsubscribeUrl", "https://roza.sklepo.test/newsletter?wypisz=1",
                "totals", List.of(Map.of("label", "Razem", "value", "248,00 zł"))));
        Files.writeString(Path.of("target", "email-preview", "store-cart.html"), templates.render("order-notice", "jan@example.com", cart).htmlBody());

        Map<String, Object> code = new HashMap<>(Map.of("subject", "Dziękujemy za zapis", "heading", "Dziękujemy za zapis!",
                "lines", List.of("Od teraz będziesz otrzymywać nowości i promocje sklepu Kwiaciarnia Róża."), "offerLabel", "10% rabatu na pierwsze zakupy",
                "offerCode", "WITAJ-ABCD2345", "offerNote", "Wpisz kod w koszyku.", "actionUrl", "https://roza.sklepo.test/produkty", "actionLabel", "Przejdź do sklepu"));
        code.putAll(Map.of("brand", "Kwiaciarnia Róża", "brandIcon", "https://app.sklepo.test/icon-192.png", "storeUrl", "https://roza.sklepo.test",
                "storeHost", "roza.sklepo.test", "unsubscribeUrl", "https://roza.sklepo.test/newsletter?wypisz=1"));
        Files.writeString(Path.of("target", "email-preview", "store-code.html"), templates.render("order-notice", "jan@example.com", code).htmlBody());
    }
}
