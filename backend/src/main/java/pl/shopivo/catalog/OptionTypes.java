package pl.shopivo.catalog;

import java.util.Locale;
import java.util.Set;
import java.util.regex.Pattern;

/** How a product option is shown in the shop: buttons with the value ({@code text}) or colour swatches ({@code color}). */
public final class OptionTypes {

    public static final String TEXT = "text";
    public static final String COLOR = "color";
    public static final Set<String> TYPES = Set.of(TEXT, COLOR);

    private static final Set<String> COLOR_NAMES = Set.of("kolor", "kolory", "barwa", "kolor ramy", "kolor obudowy", "color", "colour");
    private static final Pattern HEX = Pattern.compile("^#[0-9a-f]{6}$");

    private OptionTypes() {
    }

    /** The given type when valid, otherwise guessed from the option name. */
    public static String type(String given, String name) {
        if (given != null && TYPES.contains(given)) return given;
        return name != null && COLOR_NAMES.contains(name.trim().toLowerCase(Locale.ROOT)) ? COLOR : TEXT;
    }

    /** {@code #rrggbb} (lower case) or {@code multi} for a multicoloured value. */
    public static boolean isColor(String value) {
        return value != null && (value.equals("multi") || HEX.matcher(value).matches());
    }
}
