package pl.shopivo.orders;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pl.shopivo.orders.OrderModel.ShippingMethodView;
import pl.shopivo.orders.OrderModel.ShippingType;
import pl.shopivo.shared.error.BusinessRuleException;
import pl.shopivo.shared.error.ConflictException;
import pl.shopivo.shared.error.NotFoundException;
import pl.shopivo.shared.persistence.UuidV7;
import pl.shopivo.shared.tenancy.TenantContext;

/** Shipping methods with flat prices and an optional free-shipping threshold (carrier integrations: Phase 5). */
@Service
public class ShippingMethods {

    static final int MAX = 30;

    private final JdbcTemplate jdbc;
    /** Lazy: the shipping module depends on orders. */
    private final org.springframework.beans.factory.ObjectProvider<ShippingCarriers> carriers;

    private final pl.shopivo.stores.StoreCurrencies currencies;
    private final pl.shopivo.audit.AuditLog auditLog;

    ShippingMethods(JdbcTemplate jdbc, org.springframework.beans.factory.ObjectProvider<ShippingCarriers> carriers,
            pl.shopivo.stores.StoreCurrencies currencies, pl.shopivo.audit.AuditLog auditLog) {
        this.currencies = currencies;
        this.auditLog = auditLog;
        this.carriers = carriers;
        this.jdbc = jdbc;
    }

    public record ShippingInput(String name, String description, ShippingType type, long priceMinor, Long freeFromMinor,
            boolean active, Integer position, long version, String carrier, List<String> countries) {
    }

    static final RowMapper<ShippingMethodView> MAPPER = (rs, i) -> new ShippingMethodView(rs.getObject("id", UUID.class),
            rs.getString("name"), rs.getString("description"), ShippingType.valueOf(rs.getString("type")), rs.getLong("price_minor"),
            rs.getObject("free_from_minor") == null ? null : rs.getLong("free_from_minor"), rs.getBoolean("active"),
            rs.getInt("position"), rs.getLong("version"), rs.getString("carrier"), countries(rs.getArray("countries")));

    private static List<String> countries(java.sql.Array a) throws java.sql.SQLException {
        return a == null ? List.of("PL") : List.of((String[]) a.getArray());
    }

    /**
     * In the customer's extra currency a method costs the price the merchant set for that currency and is not offered
     * without one; its free-shipping threshold follows the NBP rate. The panel always sees main-currency prices.
     */
    private static final String SELECT = """
            select m.*, cp.price_minor as currency_price from shipping_methods m
            left join shipping_method_currency_prices cp on cp.method_id = m.id and cp.currency = app_currency()
            """;

    private ShippingMethodView inCurrency(ShippingMethodView m, Long currencyPrice) {
        if (!currencies.foreign()) return m;
        if (currencyPrice == null) return null;
        return new ShippingMethodView(m.id(), m.name(), m.description(), m.type(), currencyPrice, currencies.thresholdOrNull(m.freeFromMinor()),
                m.active(), m.position(), m.version(), m.carrier(), m.countries());
    }

    private List<ShippingMethodView> query(String where, Object... args) {
        return jdbc.query(SELECT + where, (rs, i) -> {
            ShippingMethodView m = MAPPER.mapRow(rs, i);
            return inCurrency(m, rs.getObject("currency_price") == null ? null : rs.getLong("currency_price"));
        }, args).stream().filter(java.util.Objects::nonNull).toList();
    }

    @Transactional(readOnly = true)
    public List<ShippingMethodView> list(boolean activeOnly) {
        return query("where m.tenant_id = ?" + (activeOnly ? " and m.active" : "") + " order by m.position, lower(m.name)",
                TenantContext.requireTenantId());
    }

    /**
     * The lowest free-shipping threshold among active methods ("darmowa dostawa od …" in the store), or null when no
     * active method ships for free.
     */
    @Transactional(readOnly = true)
    public Long freeShippingFrom() {
        return list(true).stream().map(ShippingMethodView::freeFromMinor).filter(java.util.Objects::nonNull).min(Long::compare).orElse(null);
    }

    @Transactional(readOnly = true)
    public ShippingMethodView get(UUID id) {
        return query("where m.id = ? and m.tenant_id = ?", id, TenantContext.requireTenantId())
                .stream().findFirst().orElseThrow(() -> new NotFoundException("Nie znaleziono metody dostawy."));
    }

    /** Prices of a method in the store's extra currencies (absent = not offered when the customer pays in it). */
    @Transactional(readOnly = true)
    public Map<String, Long> currencyPrices(UUID id) {
        UUID tenant = TenantContext.requireTenantId();
        exists(id, tenant);
        Map<String, Long> out = new java.util.LinkedHashMap<>();
        List<String> extra = currencies.extra();
        jdbc.query("select currency, price_minor from shipping_method_currency_prices where method_id = ? and tenant_id = ? order by currency",
                rs -> {
                    if (extra.contains(rs.getString(1))) out.put(rs.getString(1), rs.getLong(2));
                }, id, tenant);
        return out;
    }

    @Transactional
    public Map<String, Long> setCurrencyPrices(UUID id, Map<String, Long> prices) {
        UUID tenant = TenantContext.requireTenantId();
        exists(id, tenant);
        List<String> extra = currencies.extra();
        for (var e : prices.entrySet()) {
            if (!extra.contains(e.getKey())) {
                throw new BusinessRuleException("CURRENCY_NOT_ENABLED", "Sklep nie sprzedaje w walucie " + e.getKey() + ". Dodaj ją w ustawieniach.");
            }
            if (e.getValue() == null || e.getValue() < 0 || e.getValue() > 10_000_000) {
                throw new BusinessRuleException("INVALID_PRICE", "Nieprawidłowa cena dostawy.");
            }
        }
        jdbc.update("delete from shipping_method_currency_prices where method_id = ? and tenant_id = ?", id, tenant);
        prices.forEach((c, p) -> jdbc.update(
                "insert into shipping_method_currency_prices (method_id, tenant_id, currency, price_minor) values (?, ?, ?, ?)", id, tenant, c, p));
        auditLog.record(pl.shopivo.audit.AuditEntry.tenant("shipping.currency_prices_updated", tenant, "shipping_method", id)
                .with(Map.of("currencies", List.copyOf(new java.util.TreeSet<>(prices.keySet())))));
        return currencyPrices(id);
    }

    private void exists(UUID id, UUID tenant) {
        Integer n = jdbc.queryForObject("select count(*) from shipping_methods where id = ? and tenant_id = ?", Integer.class, id, tenant);
        if (n == null || n == 0) throw new NotFoundException("Nie znaleziono metody dostawy.");
    }

    @Transactional
    public ShippingMethodView create(ShippingInput in) {
        validate(in);
        UUID tenant = TenantContext.requireTenantId();
        Integer count = jdbc.queryForObject("select count(*) from shipping_methods where tenant_id = ?", Integer.class, tenant);
        if (count != null && count >= MAX) throw new BusinessRuleException("SHIPPING_LIMIT", "Najwyżej " + MAX + " metod dostawy.");
        UUID id = UuidV7.generate();
        jdbc.update("""
                insert into shipping_methods (id, tenant_id, name, description, type, price_minor, free_from_minor, active, position, carrier, countries)
                values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?::varchar(2)[])
                """, id, tenant, in.name().trim(), blank(in.description()), in.type().name(), in.priceMinor(), in.freeFromMinor(),
                in.active(), in.position() == null ? (count == null ? 0 : count) : in.position(), blank(in.carrier()), countriesOf(in));
        return get(id);
    }

    @Transactional
    public ShippingMethodView update(UUID id, ShippingInput in) {
        validate(in);
        int updated = jdbc.update("""
                update shipping_methods set name = ?, description = ?, type = ?, price_minor = ?, free_from_minor = ?, active = ?,
                    position = coalesce(?, position), carrier = ?, countries = coalesce(?::varchar(2)[], countries), version = version + 1
                where id = ? and tenant_id = ? and version = ?
                """, in.name().trim(), blank(in.description()), in.type().name(), in.priceMinor(), in.freeFromMinor(), in.active(),
                in.position(), blank(in.carrier()), in.countries() == null ? null : countriesOf(in), id, TenantContext.requireTenantId(), in.version());
        if (updated == 0) {
            get(id);
            throw new ConflictException("VERSION_CONFLICT", "Metoda dostawy została w międzyczasie zmieniona.");
        }
        return get(id);
    }

    /** The store's free-shipping rule: one threshold and the methods it covers. */
    public record FreeShipping(Long fromMinor, List<UUID> methodIds) {
    }

    /**
     * Free shipping is one rule for the store: the threshold (null = off) applies to the listed methods and no other
     * (pickup is usually free anyway, a pallet courier may never be). Stored on each method, which is what checkout reads.
     */
    @Transactional
    public FreeShipping setFreeShipping(FreeShipping in) {
        Long from = in.fromMinor();
        if (from != null && (from < 0 || from > 100_000_000)) throw new BusinessRuleException("INVALID_PRICE", "Nieprawidłowa kwota darmowej dostawy.");
        List<UUID> ids = in.methodIds() == null ? List.of() : in.methodIds().stream().distinct().toList();
        if (from != null && ids.isEmpty()) throw new BusinessRuleException("NO_METHODS", "Zaznacz co najmniej jeden sposób dostawy.");
        UUID tenant = TenantContext.requireTenantId();
        List<UUID> own = jdbc.queryForList("select id from shipping_methods where tenant_id = ?", UUID.class, tenant);
        if (!own.containsAll(ids)) throw new NotFoundException("Nie znaleziono metody dostawy.");
        for (UUID id : own) {
            Long value = from != null && ids.contains(id) ? from : null;
            jdbc.update("""
                    update shipping_methods set free_from_minor = ?, version = version + 1
                    where id = ? and tenant_id = ? and free_from_minor is distinct from ?
                    """, value, id, tenant, value);
        }
        return freeShipping();
    }

    /** The current rule: the lowest threshold in use and the methods that have one. */
    @Transactional(readOnly = true)
    public FreeShipping freeShipping() {
        UUID tenant = TenantContext.requireTenantId();
        Long from = jdbc.queryForObject("select min(free_from_minor) from shipping_methods where tenant_id = ?", Long.class, tenant);
        List<UUID> ids = jdbc.queryForList("select id from shipping_methods where tenant_id = ? and free_from_minor is not null order by position",
                UUID.class, tenant);
        return new FreeShipping(from, ids);
    }

    @Transactional
    public void delete(UUID id) {
        if (jdbc.update("delete from shipping_methods where id = ? and tenant_id = ?", id, TenantContext.requireTenantId()) == 0) {
            throw new NotFoundException("Nie znaleziono metody dostawy.");
        }
    }

    /** Price for a cart value (free above the threshold). */
    static long priceFor(ShippingMethodView m, long subtotalMinor) {
        return m.freeFromMinor() != null && subtotalMinor >= m.freeFromMinor() ? 0 : m.priceMinor();
    }

    private void validate(ShippingInput in) {
        validateBasics(in);
        String carrier = blank(in.carrier());
        if (carrier != null) {
            ShippingCarriers c = carriers.getIfAvailable();
            if (c == null || !c.enabled().containsKey(carrier)) {
                throw new BusinessRuleException("CARRIER_NOT_CONNECTED", "Najpierw połącz i włącz konto przewoźnika (Ustawienia → Integracje).");
            }
            if (!c.supports(carrier, in.type())) {
                throw new BusinessRuleException("CARRIER_UNSUPPORTED", "Ten przewoźnik nie obsługuje wybranego rodzaju dostawy.");
            }
        }
    }

    private static void validateBasics(ShippingInput in) {
        if (in.name() == null || in.name().isBlank() || in.name().trim().length() > 100) {
            throw new BusinessRuleException("INVALID_NAME", "Nazwa metody dostawy: 1–100 znaków.");
        }
        if (in.type() == null) throw new BusinessRuleException("INVALID_TYPE", "Wybierz rodzaj dostawy.");
        if (in.priceMinor() < 0 || in.priceMinor() > 10_000_000 || (in.freeFromMinor() != null && in.freeFromMinor() < 0)) {
            throw new BusinessRuleException("INVALID_PRICE", "Nieprawidłowa cena dostawy.");
        }
        if (in.description() != null && in.description().length() > 300) {
            throw new BusinessRuleException("TOO_LONG", "Opis może mieć najwyżej 300 znaków.");
        }
    }

    /** The method's countries as a Postgres array literal ("{PL,DE}"); checked by {@link ShippingCountries}. */
    private static String countriesOf(ShippingInput in) {
        List<String> codes = ShippingCountries.normalize(in.countries());
        // parcel lockers of the connected carriers are in Poland only
        if (in.type() == ShippingType.PARCEL_LOCKER && blank(in.carrier()) != null && !codes.equals(List.of("PL"))) {
            throw new BusinessRuleException("SHIPPING_COUNTRY_UNSUPPORTED", "Paczkomaty przewoźnika są tylko w Polsce. Zostaw sam kraj Polska.");
        }
        return "{" + String.join(",", codes) + "}";
    }

    private static String blank(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }
}
