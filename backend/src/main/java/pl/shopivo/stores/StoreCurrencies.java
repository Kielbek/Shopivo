package pl.shopivo.stores;

import java.time.Duration;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pl.shopivo.audit.AuditEntry;
import pl.shopivo.audit.AuditLog;
import pl.shopivo.shared.error.BusinessRuleException;
import pl.shopivo.shared.tenancy.CurrencyContext;
import pl.shopivo.shared.tenancy.TenantContext;

/**
 * Currencies a store sells in: its main currency plus extra ones (prices set by the merchant per variant and per
 * shipping method). The storefront names the customer's currency per request; {@link #current()} is what amounts of
 * that request are in.
 */
@Service
public class StoreCurrencies {

    /** Extra currencies a store can add: published in NBP table A and taken by card operators. */
    public static final List<String> SUPPORTED = List.of("EUR", "USD", "GBP", "CZK", "CHF", "SEK", "DKK", "NOK", "HUF", "RON", "PLN");
    static final int MAX_EXTRA = 5;

    public record CurrencySettings(String main, List<String> extra, List<String> supported) {
    }

    private final JdbcTemplate jdbc;
    private final Stores stores;
    private final ExchangeRates rates;
    private final AuditLog auditLog;
    private final com.github.benmanes.caffeine.cache.Cache<UUID, List<String>> offered =
            com.github.benmanes.caffeine.cache.Caffeine.newBuilder().expireAfterWrite(Duration.ofSeconds(30)).maximumSize(50_000).build();

    StoreCurrencies(JdbcTemplate jdbc, Stores stores, ExchangeRates rates, AuditLog auditLog) {
        this.jdbc = jdbc;
        this.stores = stores;
        this.rates = rates;
        this.auditLog = auditLog;
    }

    public CurrencySettings settings() {
        String main = stores.current().defaultCurrency();
        return new CurrencySettings(main, extra(), SUPPORTED.stream().filter(c -> !c.equals(main)).toList());
    }

    /** Extra currencies of the current store, in the order the store lists them. */
    public List<String> extra() {
        return jdbc.queryForList("select currency from store_currencies where tenant_id = ? order by position, currency", String.class,
                TenantContext.requireTenantId());
    }

    @Transactional
    public CurrencySettings update(List<String> requested) {
        UUID tenant = TenantContext.requireTenantId();
        String main = stores.current().defaultCurrency();
        Set<String> wanted = new LinkedHashSet<>();
        for (String c : requested == null ? List.<String>of() : requested) {
            String code = c == null ? "" : c.strip().toUpperCase(java.util.Locale.ROOT);
            if (!SUPPORTED.contains(code) || code.equals(main)) {
                throw new BusinessRuleException("CURRENCY_NOT_SUPPORTED", "Nie można dodać waluty " + code + ".");
            }
            wanted.add(code);
        }
        if (wanted.size() > MAX_EXTRA) throw new BusinessRuleException("CURRENCY_LIMIT", "Sklep może mieć najwyżej " + MAX_EXTRA + " dodatkowych walut.");
        List<String> before = extra();
        jdbc.update("delete from store_currencies where tenant_id = ?", tenant);
        int position = 0;
        for (String c : wanted) {
            jdbc.update("insert into store_currencies (tenant_id, currency, position) values (?, ?, ?)", tenant, c, position++);
        }
        offered.invalidate(tenant);
        if (!before.equals(new ArrayList<>(wanted))) {
            auditLog.record(AuditEntry.tenant("store.currencies_updated", tenant, "store", tenant).with(Map.of("currencies", List.copyOf(wanted))));
        }
        return settings();
    }

    /**
     * For a storefront request: binds the customer's currency when the store sells in it (an extra currency); anything
     * else — the main currency, an unknown code, none — leaves the main currency. Call before any query of the request.
     */
    public void bindRequested(UUID tenant, String requested) {
        CurrencyContext.clear();
        if (requested == null || requested.isBlank()) return;
        String code = requested.strip().toUpperCase(java.util.Locale.ROOT);
        List<String> extras = offered.get(tenant, id -> TenantContext.callInTenant(id, this::extra));
        if (extras.contains(code)) CurrencyContext.bind(code);
    }

    /** Currencies the storefront offers: main first. */
    public List<String> offered() {
        List<String> out = new ArrayList<>();
        out.add(stores.current().defaultCurrency());
        out.addAll(extra());
        return out;
    }

    /** The store's main currency (the one prices, thresholds and reports are kept in). */
    public String main() {
        return stores.current().defaultCurrency();
    }

    /** The currency amounts of this request are in. */
    public String current() {
        return CurrencyContext.current().orElseGet(() -> stores.current().defaultCurrency());
    }

    public boolean foreign() {
        return CurrencyContext.current().isPresent();
    }

    /**
     * A threshold set in the main currency (minimum order, free delivery from, a code's minimum) in the request's
     * currency: the same amount at the newest NBP rate, rounded up to a whole unit. Empty when the rate is unknown.
     */
    public Optional<Long> threshold(long mainMinor) {
        if (!foreign()) return Optional.of(mainMinor);
        return rates.convertThreshold(mainMinor, stores.current().defaultCurrency(), current());
    }

    /** Nullable form of {@link #threshold}: null in, null out; unknown rate → null (the threshold does not apply). */
    public Long thresholdOrNull(Long mainMinor) {
        return mainMinor == null ? null : threshold(mainMinor).orElse(null);
    }
}
