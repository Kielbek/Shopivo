package pl.shopivo.stores;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.sql.Timestamp;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import pl.shopivo.shared.error.BusinessRuleException;
import pl.shopivo.shared.tenancy.TenantContext;

/**
 * The OSS threshold counter and the quarterly report. Orders count from the day they were placed, cancelled ones are
 * left out, refunds are not subtracted (they are corrected in a later return). Amounts in złoty use the NBP rate the
 * order keeps; the OSS return is filed in euro: orders in euro as they are, the rest converted with the ECB rate of the
 * quarter's last day, which the merchant types in.
 */
@Service
public class OssReport {

    /** Art. 22a ustawy o VAT: 10 000 euro, i.e. 42 000 zł, of distance sales to other EU countries a year. */
    public static final long THRESHOLD_PLN_MINOR = 4_200_000L;

    private static final ZoneId ZONE = ZoneId.of("Europe/Warsaw");

    /**
     * Consumer orders whose goods go to (or, for digital orders, whose buyer is in) another EU country. Amounts in PLN
     * minor units; orders in another currency without a known rate yet are counted in {@code unknownRate}.
     */
    private static final String EU_CONSUMER_SALES = """
            with o as (
                select o.*, upper(coalesce(o.vat_country, o.shipping_address_json::jsonb ->> 'countryCode',
                           o.billing_json::jsonb -> 'address' ->> 'countryCode', 'PL')) as country
                from orders o
                where o.tenant_id = ? and o.status <> 'CANCELED' and o.created_at >= ? and o.created_at < ?
                  and coalesce(o.billing_json::jsonb ->> 'taxId', '') = ''
            )
            select coalesce(sum(case when currency = 'PLN' then total_minor - tax_minor
                                     else round((total_minor - tax_minor) * exchange_rate) end), 0) as net_pln,
                   count(*) filter (where currency <> 'PLN' and exchange_rate is null) as unknown_rate
            from o where country in (%s)""".formatted(String.join(", ",
            OssVat.STANDARD_RATES.keySet().stream().sorted().map(c -> "'" + c + "'").toList()));

    public record YearSales(int year, long netPlnMinor, long unknownRate) {
    }

    public record Threshold(long limitPlnMinor, YearSales currentYear, YearSales previousYear, boolean exceeded) {
    }

    public record Row(String country, String countryName, int rateBps, String currency, long grossMinor, long netMinor, long vatMinor,
            Long netPlnMinor, Long vatPlnMinor, BigDecimal netEur, BigDecimal vatEur) {
    }

    public record CountryTotal(String country, String countryName, Long vatPlnMinor, BigDecimal vatEur) {
    }

    public record Report(int year, int quarter, LocalDate from, LocalDate to, BigDecimal ecbRate, int orders, long unknownRate,
            List<Row> rows, List<CountryTotal> countries, BigDecimal totalVatEur) {
    }

    private final JdbcTemplate jdbc;

    OssReport(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public Threshold threshold() {
        int year = LocalDate.now(ZONE).getYear();
        YearSales current = year(year);
        YearSales previous = year(year - 1);
        return new Threshold(THRESHOLD_PLN_MINOR, current, previous,
                current.netPlnMinor() > THRESHOLD_PLN_MINOR || previous.netPlnMinor() > THRESHOLD_PLN_MINOR);
    }

    private YearSales year(int year) {
        UUID tenant = TenantContext.requireTenantId();
        return jdbc.queryForObject(EU_CONSUMER_SALES, (rs, i) -> new YearSales(year, rs.getLong("net_pln"), rs.getLong("unknown_rate")),
                tenant, start(LocalDate.of(year, 1, 1)), start(LocalDate.of(year + 1, 1, 1)));
    }

    public Report quarter(int year, int quarter, BigDecimal ecbRate) {
        if (quarter < 1 || quarter > 4 || year < 2021 || year > 2100) {
            throw new BusinessRuleException("OSS_PERIOD", "Wybierz rok i kwartał.");
        }
        if (ecbRate != null && ecbRate.signum() <= 0) throw new BusinessRuleException("OSS_ECB_RATE", "Kurs EBC musi być większy od zera.");
        UUID tenant = TenantContext.requireTenantId();
        LocalDate from = LocalDate.of(year, (quarter - 1) * 3 + 1, 1);
        LocalDate to = from.plusMonths(3);
        // gross per order, country and rate: items at their rate, delivery and fees at the order's service rate
        record Part(UUID order, String country, int rate, String currency, long gross, BigDecimal plnRate) {
        }
        List<Part> parts = new ArrayList<>();
        Object[] args = {tenant, start(from), start(to)};
        jdbc.query("""
                select o.id, o.vat_country, i.vat_rate_bps, o.currency, sum(i.line_total_minor - i.discount_minor) as gross,
                       case when o.currency = 'PLN' then 1 else o.exchange_rate end as pln_rate
                from orders o join order_items i on i.order_id = o.id and i.tenant_id = o.tenant_id
                where o.tenant_id = ? and o.oss and o.status <> 'CANCELED' and o.created_at >= ? and o.created_at < ?
                group by o.id, o.vat_country, i.vat_rate_bps, o.currency, o.exchange_rate""",
                rs -> {
                    parts.add(new Part(rs.getObject(1, UUID.class), rs.getString(2), rs.getInt(3), rs.getString(4), rs.getLong(5), rs.getBigDecimal(6)));
                }, args);
        jdbc.query("""
                select o.id, o.vat_country, o.service_vat_bps, o.currency,
                       o.shipping_minor + o.payment_fee_minor + o.gift_fee_minor + o.gift_wrap_fee_minor as gross,
                       case when o.currency = 'PLN' then 1 else o.exchange_rate end as pln_rate
                from orders o
                where o.tenant_id = ? and o.oss and o.status <> 'CANCELED' and o.created_at >= ? and o.created_at < ?
                  and o.shipping_minor + o.payment_fee_minor + o.gift_fee_minor + o.gift_wrap_fee_minor > 0""",
                rs -> {
                    parts.add(new Part(rs.getObject(1, UUID.class), rs.getString(2), rs.getInt(3), rs.getString(4), rs.getLong(5), rs.getBigDecimal(6)));
                }, args);

        record Key(String country, int rate, String currency) implements Comparable<Key> {
            public int compareTo(Key o) {
                int c = country.compareTo(o.country);
                if (c != 0) return c;
                c = Integer.compare(o.rate, rate);
                return c != 0 ? c : currency.compareTo(o.currency);
            }
        }
        class Sum {
            long gross, net, vat;
            BigDecimal netPln = BigDecimal.ZERO, vatPln = BigDecimal.ZERO;
            boolean unknown;
        }
        Map<Key, Sum> sums = new TreeMap<>();
        java.util.Set<UUID> orders = new java.util.HashSet<>();
        java.util.Set<UUID> unknown = new java.util.HashSet<>();
        for (Part p : parts) {
            orders.add(p.order());
            long vat = p.rate() == 0 ? 0 : Math.round(p.gross() * p.rate() / (double) (10_000 + p.rate()));
            Sum s = sums.computeIfAbsent(new Key(p.country(), p.rate(), p.currency()), k -> new Sum());
            s.gross += p.gross();
            s.vat += vat;
            s.net += p.gross() - vat;
            if (p.plnRate() == null) {
                s.unknown = true;
                unknown.add(p.order());
            } else {
                s.netPln = s.netPln.add(p.plnRate().multiply(BigDecimal.valueOf(p.gross() - vat)));
                s.vatPln = s.vatPln.add(p.plnRate().multiply(BigDecimal.valueOf(vat)));
            }
        }
        List<Row> rows = new ArrayList<>();
        Map<String, BigDecimal[]> byCountry = new TreeMap<>();
        BigDecimal totalEur = BigDecimal.ZERO;
        boolean eurComplete = true;
        for (var e : sums.entrySet()) {
            Key k = e.getKey();
            Sum s = e.getValue();
            Long netPln = s.unknown ? null : s.netPln.setScale(0, RoundingMode.HALF_UP).longValueExact();
            Long vatPln = s.unknown ? null : s.vatPln.setScale(0, RoundingMode.HALF_UP).longValueExact();
            BigDecimal netEur = null;
            BigDecimal vatEur = null;
            if ("EUR".equals(k.currency())) {
                netEur = BigDecimal.valueOf(s.net, 2);
                vatEur = BigDecimal.valueOf(s.vat, 2);
            } else if (ecbRate != null && netPln != null) {
                netEur = BigDecimal.valueOf(netPln, 2).divide(ecbRate, 2, RoundingMode.HALF_UP);
                vatEur = BigDecimal.valueOf(vatPln, 2).divide(ecbRate, 2, RoundingMode.HALF_UP);
            }
            rows.add(new Row(k.country(), OssVat.COUNTRY_NAMES.getOrDefault(k.country(), k.country()), k.rate(), k.currency(),
                    s.gross, s.net, s.vat, netPln, vatPln, netEur, vatEur));
            BigDecimal[] c = byCountry.computeIfAbsent(k.country(), x -> new BigDecimal[] {BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ONE, BigDecimal.ONE});
            if (vatPln == null) c[2] = null; else if (c[2] != null) c[0] = c[0].add(BigDecimal.valueOf(vatPln));
            if (vatEur == null) c[3] = null; else if (c[3] != null) c[1] = c[1].add(vatEur);
            if (vatEur == null) eurComplete = false; else totalEur = totalEur.add(vatEur);
        }
        List<CountryTotal> countries = byCountry.entrySet().stream().map(e -> new CountryTotal(e.getKey(),
                OssVat.COUNTRY_NAMES.getOrDefault(e.getKey(), e.getKey()),
                e.getValue()[2] == null ? null : e.getValue()[0].longValueExact(), e.getValue()[3] == null ? null : e.getValue()[1])).toList();
        return new Report(year, quarter, from, to.minusDays(1), ecbRate, orders.size(), unknown.size(), rows, countries,
                eurComplete ? totalEur : null);
    }

    private static Timestamp start(LocalDate day) {
        return Timestamp.from(day.atStartOfDay(ZONE).toInstant());
    }
}
