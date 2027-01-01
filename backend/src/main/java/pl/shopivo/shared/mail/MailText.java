package pl.shopivo.shared.mail;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.text.NumberFormat;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

/**
 * The texts of the e-mails a store sends its customers (account, newsletter, reminders, reviews, downloads, gift
 * cards, back in stock, cart), in the language the customer used in the store ({@code email/i18n/customer.<language>.json};
 * Polish when there is none or the language has no file). Placeholders are {@code {name}}. Orders have their own
 * texts in the orders module.
 */
public final class MailText {

    public static final List<String> LANGUAGES = List.of("pl", "en", "de", "cs", "sk", "uk");
    private static final Map<String, Map<String, String>> TEXTS = load();
    private static final Map<String, String> SYMBOLS = Map.of("PLN", "zł", "EUR", "€", "CZK", "Kč", "GBP", "£", "USD", "$",
            "UAH", "₴", "HUF", "Ft", "RON", "lei", "SEK", "kr", "DKK", "kr");

    private final String language;
    private final Map<String, String> texts;

    private MailText(String language) {
        this.language = language;
        this.texts = TEXTS.get(language);
    }

    /** The texts in a language (null or unknown = Polish). */
    public static MailText of(String language) {
        return new MailText(language != null && TEXTS.containsKey(language) ? language : "pl");
    }

    public String language() {
        return language;
    }

    /** The language to store with what the customer asked for: null for Polish (the store's main language). */
    public String stored() {
        return "pl".equals(language) ? null : language;
    }

    /** The text under a key with its placeholders filled in: name, value, name, value… */
    public String t(String key, Object... args) {
        String s = texts.getOrDefault(key, TEXTS.get("pl").get(key));
        if (s == null) throw new IllegalArgumentException("No e-mail text " + key);
        for (int i = 0; i + 1 < args.length; i += 2) s = s.replace("{" + args[i] + "}", String.valueOf(args[i + 1]));
        return s;
    }

    /** A store page in the customer's language: "/konto/logowanie" → "/en/konto/logowanie". */
    public String path(String path) {
        return "pl".equals(language) ? path : "/" + language + path;
    }

    /** Puts the texts the layout reads (footer, button fallback) and the document language into the template values. */
    public Map<String, Object> into(Map<String, Object> vars) {
        vars.put("t", texts);
        vars.put("lang", language);
        return vars;
    }

    public Locale locale() {
        return Locale.forLanguageTag(switch (language) {
            case "en" -> "en-GB";
            case "de" -> "de-DE";
            case "cs" -> "cs-CZ";
            case "sk" -> "sk-SK";
            case "uk" -> "uk-UA";
            default -> "pl-PL";
        });
    }

    /** A day as people write it in the language ("1 stycznia 2027", "1 January 2027"). */
    public String day(Instant at, ZoneId zone) {
        return DateTimeFormatter.ofPattern("d MMMM yyyy", locale()).format(at.atZone(zone));
    }

    public String money(long minor, String currency) {
        NumberFormat f = NumberFormat.getNumberInstance(locale());
        f.setMinimumFractionDigits(2);
        f.setMaximumFractionDigits(2);
        String code = currency == null ? "PLN" : currency;
        String symbol = SYMBOLS.getOrDefault(code, code);
        String number = f.format(minor / 100.0).replace('\u202F', '\u00A0');
        boolean before = "en".equals(language) && List.of("€", "£", "$").contains(symbol);
        return before ? symbol + number : number + " " + symbol;
    }

    private static Map<String, Map<String, String>> load() {
        JsonMapper json = JsonMapper.builder().build();
        Map<String, Map<String, String>> out = new HashMap<>();
        for (String lang : LANGUAGES) {
            try (InputStream in = MailText.class.getResourceAsStream("/email/i18n/customer." + lang + ".json")) {
                if (in == null) throw new IllegalStateException("Missing e-mail texts for " + lang);
                out.put(lang, Map.copyOf(json.readValue(in, new TypeReference<Map<String, String>>() { })));
            } catch (IOException e) {
                throw new UncheckedIOException(e);
            }
        }
        return Map.copyOf(out);
    }
}
