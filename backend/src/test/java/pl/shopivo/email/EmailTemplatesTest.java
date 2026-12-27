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
}
