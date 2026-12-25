package pl.shopivo.orders.internal;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.text.NumberFormat;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

/**
 * The texts of the e-mails a store sends its customer about an order, in the language the order was placed in
 * ({@code email/i18n/orders.<language>.json}; Polish when the order has no language or the language has no file).
 * Placeholders are {@code {name}}; amounts are formatted for the language and in the order's currency.
 */
final class OrderMailText {

    static final List<String> LANGUAGES = List.of("pl", "en", "de", "cs", "sk", "uk");
    private static final Map<String, Map<String, String>> TEXTS = load();
    private static final Map<String, String> SYMBOLS = Map.of("PLN", "zł", "EUR", "€", "CZK", "Kč", "GBP", "£", "USD", "$",
            "UAH", "₴", "HUF", "Ft", "RON", "lei", "SEK", "kr", "DKK", "kr");

    private final String language;
    private final Map<String, String> texts;

    private OrderMailText(String language) {
        this.language = language;
        this.texts = TEXTS.get(language);
    }

    static OrderMailText of(String language) {
        return new OrderMailText(language != null && TEXTS.containsKey(language) ? language : "pl");
    }

    String language() {
        return language;
    }

    /** The text under a key with its placeholders filled in: name, value, name, value… */
    String t(String key, Object... args) {
        String s = texts.getOrDefault(key, TEXTS.get("pl").get(key));
        if (s == null) throw new IllegalArgumentException("No e-mail text " + key);
        for (int i = 0; i + 1 < args.length; i += 2) s = s.replace("{" + args[i] + "}", String.valueOf(args[i + 1]));
        return s;
    }

    /** All texts, for the template (table headings, footer). */
    Map<String, String> all() {
        return texts;
    }

    String money(long minor, String currency) {
        Locale locale = Locale.forLanguageTag(switch (language) {
            case "en" -> "en-GB";
            case "de" -> "de-DE";
            case "cs" -> "cs-CZ";
            case "sk" -> "sk-SK";
            case "uk" -> "uk-UA";
            default -> "pl-PL";
        });
        NumberFormat f = NumberFormat.getNumberInstance(locale);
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
            try (InputStream in = OrderMailText.class.getResourceAsStream("/email/i18n/orders." + lang + ".json")) {
                if (in == null) throw new IllegalStateException("Missing e-mail texts for " + lang);
                out.put(lang, json.readValue(in, new TypeReference<Map<String, String>>() { }));
            } catch (IOException e) {
                throw new UncheckedIOException(e);
            }
        }
        return Map.copyOf(out);
    }
}
