package pl.shopivo.shared.tenancy;

import java.util.Optional;
import java.util.function.Supplier;

/**
 * The customer's currency for the current storefront request, when it is an extra currency of the store (null = the
 * store's main currency). Set after the store accepted it; passed to PostgreSQL as {@code app.currency} on connection
 * checkout, so {@code variant_prices} answers in it.
 */
public final class CurrencyContext {

    private static final ThreadLocal<String> CURRENT = new ThreadLocal<>();

    private CurrencyContext() {
    }

    /** The extra currency of this request, empty for the main one. */
    public static Optional<String> current() {
        return Optional.ofNullable(CURRENT.get());
    }

    public static void bind(String currency) {
        if (currency == null) CURRENT.remove();
        else CURRENT.set(currency);
    }

    public static void clear() {
        CURRENT.remove();
    }

    /** Runs with the given extra currency (null = main) and restores the previous one. Before any connection is taken. */
    public static <T> T call(String currency, Supplier<T> action) {
        String previous = CURRENT.get();
        bind(currency);
        try {
            return action.get();
        } finally {
            bind(previous);
        }
    }
}
