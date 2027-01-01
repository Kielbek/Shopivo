package pl.shopivo.shared.mail;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.InputStream;
import java.time.Instant;
import java.time.ZoneId;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.junit.jupiter.api.Test;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

class MailTextTest {

    private static final Pattern PLACEHOLDER = Pattern.compile("\\{([a-z]+)}");

    @Test
    void everyLanguageHasTheSameKeysAndPlaceholders() throws Exception {
        Map<String, String> pl = read("pl");
        for (String lang : MailText.LANGUAGES) {
            Map<String, String> texts = read(lang);
            assertThat(texts.keySet()).as(lang).isEqualTo(pl.keySet());
            pl.forEach((key, text) -> assertThat(placeholders(texts.get(key))).as(lang + " " + key).isEqualTo(placeholders(text)));
            texts.forEach((key, text) -> assertThat(text).as(lang + " " + key).isNotBlank());
        }
    }

    @Test
    void noGenderedPolish() throws Exception {
        read("pl").forEach((key, text) -> assertThat(text).as(key).doesNotContain("(-aś)", "(a)"));
    }

    @Test
    void fillsPlaceholdersAndLocalizesLinksDatesAndMoney() {
        MailText en = MailText.of("en");
        assertThat(en.t("account.verify.subject", "store", "Fala")).isEqualTo("Confirm your account at Fala");
        assertThat(en.path("/konto/logowanie")).isEqualTo("/en/konto/logowanie");
        assertThat(en.day(Instant.parse("2027-01-15T10:00:00Z"), ZoneId.of("Europe/Warsaw"))).isEqualTo("15 January 2027");
        assertThat(en.money(12_345, "EUR")).isEqualTo("€123.45");
        MailText pl = MailText.of(null);
        assertThat(pl.path("/konto/logowanie")).isEqualTo("/konto/logowanie");
        assertThat(pl.stored()).isNull();
        assertThat(pl.money(12_345, "PLN")).isEqualTo("123,45 zł");
        assertThat(MailText.of("fr").language()).isEqualTo("pl");
    }

    private static Set<String> placeholders(String text) {
        Set<String> out = new TreeSet<>();
        Matcher m = PLACEHOLDER.matcher(text);
        while (m.find()) out.add(m.group(1));
        return out;
    }

    private static Map<String, String> read(String lang) throws Exception {
        try (InputStream in = MailTextTest.class.getResourceAsStream("/email/i18n/customer." + lang + ".json")) {
            return JsonMapper.builder().build().readValue(in, new TypeReference<Map<String, String>>() { });
        }
    }
}
