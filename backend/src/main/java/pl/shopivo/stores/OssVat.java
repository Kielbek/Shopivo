package pl.shopivo.stores;

import java.util.ArrayList;
import java.util.HashMap;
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
import pl.shopivo.shared.tenancy.TenantContext;

/**
 * VAT OSS (procedura unijna, art. 130a–130d ustawy o VAT). Off by default: every order carries Polish VAT. Turned on,
 * a consumer order shipped to another EU country carries that country's VAT; the gross price does not change, only
 * the VAT inside it. Products with the standard Polish rate get the country's standard rate; products with a reduced
 * Polish rate (5%, 8%) get the reduced rate the merchant set for the country, otherwise its standard rate. 0% stays 0%.
 * Built-in standard rates are a starting point: the merchant can change any of them.
 */
@Service
public class OssVat {

    /** Standard VAT rates of the other EU countries (bps), as published by the European Commission in 2025. */
    public static final Map<String, Integer> STANDARD_RATES = Map.ofEntries(
            Map.entry("AT", 2000), Map.entry("BE", 2100), Map.entry("BG", 2000), Map.entry("CY", 1900), Map.entry("CZ", 2100),
            Map.entry("DE", 1900), Map.entry("DK", 2500), Map.entry("EE", 2400), Map.entry("ES", 2100), Map.entry("FI", 2550),
            Map.entry("FR", 2000), Map.entry("GR", 2400), Map.entry("HR", 2500), Map.entry("HU", 2700), Map.entry("IE", 2300),
            Map.entry("IT", 2200), Map.entry("LT", 2100), Map.entry("LU", 1700), Map.entry("LV", 2100), Map.entry("MT", 1800),
            Map.entry("NL", 2100), Map.entry("PT", 2300), Map.entry("RO", 2100), Map.entry("SE", 2500), Map.entry("SI", 2200),
            Map.entry("SK", 2300));

    /** Polish names, in the order the panel lists them. */
    public static final Map<String, String> COUNTRY_NAMES;

    static {
        Map<String, String> n = new LinkedHashMap<>();
        n.put("AT", "Austria"); n.put("BE", "Belgia"); n.put("BG", "Bułgaria"); n.put("HR", "Chorwacja"); n.put("CY", "Cypr");
        n.put("CZ", "Czechy"); n.put("DK", "Dania"); n.put("EE", "Estonia"); n.put("FI", "Finlandia"); n.put("FR", "Francja");
        n.put("GR", "Grecja"); n.put("ES", "Hiszpania"); n.put("NL", "Holandia"); n.put("IE", "Irlandia"); n.put("LT", "Litwa");
        n.put("LU", "Luksemburg"); n.put("LV", "Łotwa"); n.put("MT", "Malta"); n.put("DE", "Niemcy"); n.put("PT", "Portugalia");
        n.put("RO", "Rumunia"); n.put("SK", "Słowacja"); n.put("SI", "Słowenia"); n.put("SE", "Szwecja"); n.put("HU", "Węgry");
        n.put("IT", "Włochy");
        COUNTRY_NAMES = java.util.Collections.unmodifiableMap(n);
    }

    public record CountryRate(String country, String name, int defaultStandardBps, Integer standardBps, Integer reducedBps) {
        public int effectiveStandard() {
            return standardBps != null ? standardBps : defaultStandardBps;
        }
    }

    public record OssSettings(boolean enabled, List<CountryRate> rates) {
    }

    public record RateUpdate(String country, Integer standardBps, Integer reducedBps) {
    }

    /** The VAT of an order: the country (null = Polish VAT), whether it is OSS, and the rate for each Polish rate. */
    public record Taxation(String country, boolean oss, Map<Integer, Integer> rates) {
        public static final Taxation POLISH = new Taxation(null, false, Map.of());

        public int rate(int polishRateBps) {
            return oss ? rates.getOrDefault(polishRateBps, polishRateBps) : polishRateBps;
        }
    }

    private final JdbcTemplate jdbc;
    private final AuditLog auditLog;

    OssVat(JdbcTemplate jdbc, AuditLog auditLog) {
        this.jdbc = jdbc;
        this.auditLog = auditLog;
    }

    public static boolean otherEuCountry(String country) {
        return country != null && STANDARD_RATES.containsKey(country);
    }

    public OssSettings settings() {
        UUID tenant = TenantContext.requireTenantId();
        Boolean enabled = jdbc.queryForObject("select oss_enabled from stores where tenant_id = ?", Boolean.class, tenant);
        Map<String, Integer[]> own = new HashMap<>();
        jdbc.query("select country, standard_bps, reduced_bps from store_oss_rates where tenant_id = ?", rs -> {
            own.put(rs.getString(1), new Integer[] {(Integer) rs.getObject(2), (Integer) rs.getObject(3)});
        }, tenant);
        List<CountryRate> rates = new ArrayList<>();
        COUNTRY_NAMES.forEach((code, name) -> {
            Integer[] o = own.getOrDefault(code, new Integer[2]);
            rates.add(new CountryRate(code, name, STANDARD_RATES.get(code), o[0], o[1]));
        });
        return new OssSettings(Boolean.TRUE.equals(enabled), rates);
    }

    @Transactional
    public OssSettings update(boolean enabled, List<RateUpdate> rates) {
        UUID tenant = TenantContext.requireTenantId();
        List<RateUpdate> list = rates == null ? List.of() : rates;
        for (RateUpdate r : list) {
            if (r == null || !otherEuCountry(r.country())) {
                throw new BusinessRuleException("OSS_COUNTRY", "Nieznany kraj UE: " + (r == null ? "" : r.country()) + ".");
            }
            for (Integer bps : new Integer[] {r.standardBps(), r.reducedBps()}) {
                if (bps != null && (bps < 0 || bps > 3000)) throw new BusinessRuleException("OSS_RATE", "Stawka VAT musi mieć od 0% do 30%.");
            }
        }
        boolean was = settings().enabled();
        jdbc.update("update stores set oss_enabled = ? where tenant_id = ?", enabled, tenant);
        for (RateUpdate r : list) {
            Integer standard = r.standardBps() != null && r.standardBps().equals(STANDARD_RATES.get(r.country())) ? null : r.standardBps();
            if (standard == null && r.reducedBps() == null) {
                jdbc.update("delete from store_oss_rates where tenant_id = ? and country = ?", tenant, r.country());
            } else {
                jdbc.update("""
                        insert into store_oss_rates (tenant_id, country, standard_bps, reduced_bps) values (?, ?, ?, ?)
                        on conflict (tenant_id, country) do update set standard_bps = excluded.standard_bps,
                            reduced_bps = excluded.reduced_bps, updated_at = now()""", tenant, r.country(), standard, r.reducedBps());
            }
        }
        auditLog.record(AuditEntry.tenant(was == enabled ? "store.oss_rates_updated" : enabled ? "store.oss_enabled" : "store.oss_disabled",
                tenant, "store", tenant).with(Map.of("countries", list.size())));
        return settings();
    }

    /**
     * How an order is taxed. OSS applies to consumers only: an order with a company tax id is left with Polish VAT
     * (intra-community supply to a business is outside OSS and is not handled here).
     */
    public Taxation taxation(String shippingCountry, boolean business) {
        if (business || !otherEuCountry(shippingCountry)) return Taxation.POLISH;
        OssSettings s = settings();
        if (!s.enabled()) return Taxation.POLISH;
        return of(s, shippingCountry);
    }

    /** The rates of an order already taxed under OSS in that country (an edited order keeps its country). */
    public Taxation forOrder(String vatCountry) {
        return otherEuCountry(vatCountry) ? of(settings(), vatCountry) : Taxation.POLISH;
    }

    private static Taxation of(OssSettings s, String shippingCountry) {
        CountryRate r = s.rates().stream().filter(x -> x.country().equals(shippingCountry)).findFirst().orElseThrow();
        int standard = r.effectiveStandard();
        int reduced = r.reducedBps() != null ? r.reducedBps() : standard;
        return new Taxation(shippingCountry, true, Map.of(2300, standard, 800, reduced, 500, reduced, 0, 0));
    }
}
