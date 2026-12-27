package pl.shopivo.shared.tenancy;

import java.util.Optional;
import java.util.function.Supplier;

/**
 * The customer's language for the current storefront request, when it is an extra language of the store (null =
 * Polish). Set after the store accepted it; passed to PostgreSQL as {@code app.language} on connection checkout, so
 * {@code shop_products} and {@code shop_categories} answer with the store's translations.
 */
public final class LanguageContext {

    private static final ThreadLocal<String> CURRENT = new ThreadLocal<>();

    private LanguageContext() {
    }

    /** The extra language of this request, empty for Polish. */
    public static Optional<String> current() {
        return Optional.ofNullable(CURRENT.get());
    }

    public static void bind(String language) {
        if (language == null) CURRENT.remove();
        else CURRENT.set(language);
    }

    public static void clear() {
        CURRENT.remove();
    }

    /** Runs with the given extra language (null = Polish) and restores the previous one. Before any connection is taken. */
    public static <T> T call(String language, Supplier<T> action) {
        String previous = CURRENT.get();
        bind(language);
        try {
            return action.get();
        } finally {
            bind(previous);
        }
    }
}
