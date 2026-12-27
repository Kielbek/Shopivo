package pl.shopivo.orders;

import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Pattern;
import pl.shopivo.shared.error.BusinessRuleException;
import pl.shopivo.stores.OssVat;

/**
 * Countries a store can ship to: Poland and the other EU countries (their VAT is handled by OSS). Each has its postal
 * code format, checked at checkout and when an order's address is changed.
 */
public final class ShippingCountries {

    /** Poland first, then the other EU countries by their Polish name. */
    public static final List<String> CODES;
    /** Polish names. */
    public static final Map<String, String> NAMES;

    private static final Map<String, Pattern> POSTAL = Map.ofEntries(
            Map.entry("PL", Pattern.compile("\\d{2}-\\d{3}")), Map.entry("AT", Pattern.compile("\\d{4}")),
            Map.entry("BE", Pattern.compile("\\d{4}")), Map.entry("BG", Pattern.compile("\\d{4}")),
            Map.entry("CY", Pattern.compile("\\d{4}")), Map.entry("CZ", Pattern.compile("\\d{3} ?\\d{2}")),
            Map.entry("DE", Pattern.compile("\\d{5}")), Map.entry("DK", Pattern.compile("\\d{4}")),
            Map.entry("EE", Pattern.compile("\\d{5}")), Map.entry("ES", Pattern.compile("\\d{5}")),
            Map.entry("FI", Pattern.compile("\\d{5}")), Map.entry("FR", Pattern.compile("\\d{5}")),
            Map.entry("GR", Pattern.compile("\\d{3} ?\\d{2}")), Map.entry("HR", Pattern.compile("\\d{5}")),
            Map.entry("HU", Pattern.compile("\\d{4}")), Map.entry("IE", Pattern.compile("[A-Z]\\d[\\dW] ?[A-Z\\d]{4}")),
            Map.entry("IT", Pattern.compile("\\d{5}")), Map.entry("LT", Pattern.compile("(LT-)?\\d{5}")),
            Map.entry("LU", Pattern.compile("(L-)?\\d{4}")), Map.entry("LV", Pattern.compile("(LV-)?\\d{4}")),
            Map.entry("MT", Pattern.compile("[A-Z]{3} ?\\d{4}")), Map.entry("NL", Pattern.compile("\\d{4} ?[A-Z]{2}")),
            Map.entry("PT", Pattern.compile("\\d{4}-\\d{3}")), Map.entry("RO", Pattern.compile("\\d{6}")),
            Map.entry("SE", Pattern.compile("\\d{3} ?\\d{2}")), Map.entry("SI", Pattern.compile("\\d{4}")),
            Map.entry("SK", Pattern.compile("\\d{3} ?\\d{2}")));

    /** What the error message shows as the format. */
    private static final Map<String, String> EXAMPLE = Map.ofEntries(
            Map.entry("PL", "00-000"), Map.entry("AT", "1010"), Map.entry("BE", "1000"), Map.entry("BG", "1000"),
            Map.entry("CY", "1010"), Map.entry("CZ", "110 00"), Map.entry("DE", "10115"), Map.entry("DK", "1050"),
            Map.entry("EE", "10111"), Map.entry("ES", "28001"), Map.entry("FI", "00100"), Map.entry("FR", "75001"),
            Map.entry("GR", "105 57"), Map.entry("HR", "10000"), Map.entry("HU", "1011"), Map.entry("IE", "D02 X285"),
            Map.entry("IT", "00118"), Map.entry("LT", "01100"), Map.entry("LU", "1009"), Map.entry("LV", "1050"),
            Map.entry("MT", "VLT 1117"), Map.entry("NL", "1011 AB"), Map.entry("PT", "1000-001"), Map.entry("RO", "010011"),
            Map.entry("SE", "111 22"), Map.entry("SI", "1000"), Map.entry("SK", "811 01"));

    static {
        Map<String, String> n = new LinkedHashMap<>();
        n.put("PL", "Polska");
        n.putAll(OssVat.COUNTRY_NAMES);
        NAMES = Collections.unmodifiableMap(n);
        CODES = Collections.unmodifiableList(new ArrayList<>(n.keySet()));
    }

    private ShippingCountries() {
    }

    public static boolean supported(String code) {
        return code != null && NAMES.containsKey(code);
    }

    public static String name(String code) {
        return NAMES.getOrDefault(code, code);
    }

    /** Upper case, single spaces ("1011ab" → "1011AB"). */
    public static String normalizePostal(String postal) {
        return postal == null ? null : postal.strip().replaceAll("\\s+", " ").toUpperCase(Locale.ROOT);
    }

    /** Refuses a postal code that does not match the country's format (countries outside the list are not checked). */
    public static void checkPostal(String country, String postal) {
        Pattern p = POSTAL.get(country);
        if (p != null && !p.matcher(postal).matches()) {
            throw new BusinessRuleException("INVALID_POSTAL_CODE", "Kod pocztowy w formacie " + EXAMPLE.get(country) + ".");
        }
    }

    /** The given countries, checked, without repeats, in the list's order; Poland when none are given. */
    public static List<String> normalize(List<String> countries) {
        if (countries == null || countries.isEmpty()) return List.of("PL");
        List<String> codes = countries.stream().map(c -> c == null ? "" : c.strip().toUpperCase(Locale.ROOT)).distinct().toList();
        for (String c : codes) {
            if (!supported(c)) throw new BusinessRuleException("SHIPPING_COUNTRY_UNSUPPORTED", "Nieobsługiwany kraj dostawy: " + c + ".");
        }
        return CODES.stream().filter(codes::contains).toList();
    }
}
