package pl.shopivo.catalog;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pl.shopivo.audit.AuditEntry;
import pl.shopivo.audit.AuditLog;
import pl.shopivo.shared.error.BusinessRuleException;
import pl.shopivo.shared.error.NotFoundException;
import pl.shopivo.shared.tenancy.TenantContext;
import pl.shopivo.stores.ExchangeRates;
import pl.shopivo.stores.StoreCurrencies;
import pl.shopivo.stores.Stores;

/**
 * Prices of variants in the store's extra currencies, set by the merchant (same tax basis as the main price: gross or
 * net as the store's prices). A variant without a price in a currency is not sold in it. Each change goes to the
 * Omnibus history of that currency.
 */
@Service
public class CurrencyPrices {

    public record Price(long priceMinor, Long compareAtMinor) {
    }

    /** One variant: its main price and its prices in the extra currencies (absent = not sold in that currency). */
    public record VariantPrices(UUID variantId, String title, long priceMinor, Long compareAtMinor, Map<String, Price> prices) {
    }

    public record ProductPrices(String mainCurrency, List<String> currencies, List<VariantPrices> variants) {
    }

    public enum Rounding { NONE, WHOLE, NINETY_NINE }

    /** How many variants of the store have no price in each extra currency (the panel's reminder). */
    public record Coverage(String currency, int missing, int total) {
    }

    private final JdbcTemplate jdbc;
    private final StoreCurrencies currencies;
    private final ExchangeRates rates;
    private final Stores stores;
    private final PriceHistory history;
    private final AuditLog auditLog;
    private final Inventory inventory;

    CurrencyPrices(JdbcTemplate jdbc, StoreCurrencies currencies, ExchangeRates rates, Stores stores, PriceHistory history, AuditLog auditLog,
            Inventory inventory) {
        this.jdbc = jdbc;
        this.currencies = currencies;
        this.rates = rates;
        this.stores = stores;
        this.history = history;
        this.auditLog = auditLog;
        this.inventory = inventory;
    }

    @Transactional(readOnly = true)
    public ProductPrices product(UUID productId) {
        UUID tenant = TenantContext.requireTenantId();
        List<String> extra = currencies.extra();
        List<VariantPrices> out = new ArrayList<>();
        Map<UUID, Map<String, Price>> byVariant = new LinkedHashMap<>();
        jdbc.query("""
                select cp.variant_id, cp.currency, cp.price_minor, cp.compare_at_minor from variant_currency_prices cp
                join product_variants v on v.id = cp.variant_id where v.tenant_id = ? and v.product_id = ?
                """, rs -> {
                    byVariant.computeIfAbsent(rs.getObject(1, UUID.class), k -> new LinkedHashMap<>()).put(rs.getString(2),
                            new Price(rs.getLong(3), rs.getObject(4) == null ? null : rs.getLong(4)));
                }, tenant, productId);
        jdbc.query("select id, option_values_json, price_minor, compare_at_minor from product_variants where tenant_id = ? and product_id = ? order by position",
                rs -> {
                    UUID id = rs.getObject(1, UUID.class);
                    Map<String, Price> prices = new LinkedHashMap<>();
                    byVariant.getOrDefault(id, Map.of()).forEach((c, p) -> {
                        if (extra.contains(c)) prices.put(c, p);
                    });
                    out.add(new VariantPrices(id, inventory.variantTitle(rs.getString(2)), rs.getLong(3), rs.getObject(4) == null ? null : rs.getLong(4), prices));
                }, tenant, productId);
        if (out.isEmpty()) throw new NotFoundException("Nie znaleziono produktu.");
        return new ProductPrices(stores.current().defaultCurrency(), extra, out);
    }

    /**
     * Sets the prices of a product's variants in the extra currencies: for each variant the full map of its prices
     * (a currency left out stops selling the variant in it). Unknown variants and currencies are refused.
     */
    @Transactional
    public ProductPrices update(UUID productId, Map<UUID, Map<String, Price>> prices) {
        UUID tenant = TenantContext.requireTenantId();
        List<String> extra = currencies.extra();
        ProductPrices current = product(productId);
        Instant now = Instant.now();
        int changed = 0;
        for (VariantPrices v : current.variants()) {
            Map<String, Price> wanted = prices.getOrDefault(v.variantId(), Map.of());
            for (var e : wanted.entrySet()) {
                if (!extra.contains(e.getKey())) {
                    throw new BusinessRuleException("CURRENCY_NOT_ENABLED", "Sklep nie sprzedaje w walucie " + e.getKey() + ". Dodaj ją w ustawieniach.");
                }
                validate(e.getValue());
            }
            for (String c : extra) {
                Price before = v.prices().get(c);
                Price after = wanted.get(c);
                if (java.util.Objects.equals(before, after)) continue;
                changed++;
                if (after == null) {
                    jdbc.update("delete from variant_currency_prices where variant_id = ? and tenant_id = ? and currency = ?", v.variantId(), tenant, c);
                    history.close(v.variantId(), c, now);
                } else {
                    put(tenant, v.variantId(), c, after);
                    history.record(v.variantId(), c, after.priceMinor(), now);
                }
            }
        }
        for (UUID id : prices.keySet()) {
            if (current.variants().stream().noneMatch(v -> v.variantId().equals(id))) throw new NotFoundException("Nie znaleziono wariantu.");
        }
        if (changed > 0) {
            auditLog.record(AuditEntry.tenant("product.currency_prices_updated", tenant, "product", productId).with(Map.of("changes", changed)));
        }
        return product(productId);
    }

    /**
     * Gives every variant without a price in {@code currency} one converted from its main price at the newest NBP rate,
     * rounded as chosen (whole units, or .99 below the next whole unit). With {@code overwrite} existing prices are
     * recalculated too. Compare-at prices convert the same way. Returns how many variants got a price.
     */
    @Transactional
    public int fill(String currency, Rounding rounding, boolean overwrite) {
        UUID tenant = TenantContext.requireTenantId();
        if (!currencies.extra().contains(currency)) {
            throw new BusinessRuleException("CURRENCY_NOT_ENABLED", "Sklep nie sprzedaje w walucie " + currency + ". Dodaj ją w ustawieniach.");
        }
        String main = stores.current().defaultCurrency();
        BigDecimal mainRate = rates.latest(main).map(ExchangeRates.Rate::mid).orElse(null);
        BigDecimal targetRate = rates.latest(currency).map(ExchangeRates.Rate::mid).orElse(null);
        if (mainRate == null || targetRate == null) {
            throw new BusinessRuleException("EXCHANGE_RATE_MISSING", "Brak kursu NBP dla " + currency + " — spróbuj ponownie po pobraniu kursów.");
        }
        record Row(UUID id, long price, Long compareAt) {
        }
        List<Row> rows = jdbc.query("""
                select v.id, v.price_minor, v.compare_at_minor from product_variants v
                where v.tenant_id = ? and (? or not exists (select 1 from variant_currency_prices cp where cp.variant_id = v.id and cp.currency = ?))
                """, (rs, i) -> new Row(rs.getObject(1, UUID.class), rs.getLong(2), rs.getObject(3) == null ? null : rs.getLong(3)), tenant, overwrite, currency);
        Instant now = Instant.now();
        for (Row r : rows) {
            long price = convert(r.price(), mainRate, targetRate, rounding);
            Long compare = r.compareAt() == null ? null : convert(r.compareAt(), mainRate, targetRate, rounding);
            if (compare != null && compare <= price) compare = null;
            put(tenant, r.id(), currency, new Price(price, compare));
            history.record(r.id(), currency, price, now);
        }
        if (!rows.isEmpty()) {
            auditLog.record(AuditEntry.tenant("product.currency_prices_filled", tenant, "store", tenant)
                    .with(Map.of("currency", currency, "variants", rows.size(), "rounding", rounding.name())));
        }
        return rows.size();
    }

    @Transactional(readOnly = true)
    public List<Coverage> coverage() {
        UUID tenant = TenantContext.requireTenantId();
        Integer total = jdbc.queryForObject("select count(*) from product_variants where tenant_id = ?", Integer.class, tenant);
        List<Coverage> out = new ArrayList<>();
        for (String c : currencies.extra()) {
            Integer priced = jdbc.queryForObject("select count(*) from variant_currency_prices where tenant_id = ? and currency = ?", Integer.class, tenant, c);
            int t = total == null ? 0 : total;
            out.add(new Coverage(c, Math.max(0, t - (priced == null ? 0 : priced)), t));
        }
        return out;
    }

    static long convert(long minor, BigDecimal fromRate, BigDecimal toRate, Rounding rounding) {
        BigDecimal value = BigDecimal.valueOf(minor).multiply(fromRate).divide(toRate, 0, RoundingMode.HALF_UP);
        long v = value.longValueExact();
        return switch (rounding) {
            case NONE -> Math.max(1, v);
            case WHOLE -> Math.max(100, Math.round(v / 100.0) * 100);
            case NINETY_NINE -> Math.max(99, (long) Math.ceil(v / 100.0) * 100 - 1);
        };
    }

    private void put(UUID tenant, UUID variant, String currency, Price p) {
        jdbc.update("""
                insert into variant_currency_prices (variant_id, tenant_id, currency, price_minor, compare_at_minor) values (?, ?, ?, ?, ?)
                on conflict (variant_id, currency) do update set price_minor = excluded.price_minor, compare_at_minor = excluded.compare_at_minor,
                    updated_at = now()
                """, variant, tenant, currency, p.priceMinor(), p.compareAtMinor());
    }

    private static void validate(Price p) {
        if (p == null || p.priceMinor() < 1 || p.priceMinor() > 100_000_000_00L) {
            throw new BusinessRuleException("INVALID_PRICE", "Podaj cenę większą od zera.");
        }
        if (p.compareAtMinor() != null && p.compareAtMinor() <= p.priceMinor()) {
            throw new BusinessRuleException("INVALID_COMPARE_AT", "Cena przed obniżką musi być wyższa od ceny.");
        }
    }
}
