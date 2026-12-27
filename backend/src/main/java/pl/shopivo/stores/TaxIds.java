package pl.shopivo.stores;

public final class TaxIds {

    private static final int[] NIP_WEIGHTS = {6, 5, 7, 2, 3, 4, 5, 6, 7};

    /** EU member states (ISO codes): their VAT numbers can be checked in VIES. */
    public static final java.util.Set<String> EU = java.util.Set.of("AT", "BE", "BG", "CY", "CZ", "DE", "DK", "EE", "ES",
            "FI", "FR", "GR", "HR", "HU", "IE", "IT", "LT", "LU", "LV", "MT", "NL", "PL", "PT", "RO", "SE", "SI", "SK");

    private TaxIds() {
    }

    /** The prefix VIES uses for a country (Greece is EL there, GR in ISO). */
    public static String viesPrefix(String countryCode) {
        return "GR".equals(countryCode) ? "EL" : countryCode;
    }

    /**
     * A foreign tax / VAT number as stored: upper case, without spaces, dots and dashes, and without the country prefix
     * ("DE 123.456.789" → "123456789"). Null for a blank value.
     */
    public static String normalizeForeign(String countryCode, String value) {
        if (value == null || value.isBlank()) return null;
        String v = value.strip().toUpperCase(java.util.Locale.ROOT).replaceAll("[\\s.\\-/]", "");
        String prefix = countryCode == null ? null : viesPrefix(countryCode);
        if (prefix != null && v.startsWith(prefix) && v.length() > prefix.length() + 1) v = v.substring(prefix.length());
        else if (countryCode != null && v.startsWith(countryCode) && v.length() > countryCode.length() + 1) v = v.substring(countryCode.length());
        return v;
    }

    /** Normalizes "123-456-32-18" / "PL1234563218" to digits only. */
    public static String normalizeNip(String value) {
        if (value == null) {
            return null;
        }
        String v = value.trim().toUpperCase();
        if (v.startsWith("PL")) {
            v = v.substring(2);
        }
        return v.replaceAll("[\\s-]", "");
    }

    /** Validates a Polish NIP checksum. */
    public static boolean isValidNip(String value) {
        String nip = normalizeNip(value);
        if (nip == null || !nip.matches("\\d{10}")) {
            return false;
        }
        int sum = 0;
        for (int i = 0; i < 9; i++) {
            sum += (nip.charAt(i) - '0') * NIP_WEIGHTS[i];
        }
        int control = sum % 11;
        return control != 10 && control == nip.charAt(9) - '0';
    }
}
