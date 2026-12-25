package pl.shopivo.analytics;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pl.shopivo.shared.error.BusinessRuleException;
import pl.shopivo.shared.tenancy.TenantContext;
import pl.shopivo.stores.Stores;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Statystyki → Klienci: who bought in a period (new or returning), how many come back, what a customer is worth over
 * time, monthly cohorts, where customers live and the best customers.
 * <p>
 * A customer is an e-mail address (case-insensitive) — the same customer whether they bought as a guest or with an
 * account. Canceled orders are left out everywhere. "New" = the customer's first order ever falls in the period;
 * "returning" = they had ordered before the period. Lifetime figures (repeat rate, value of a customer, orders per
 * customer) count all orders placed up to the end of the period.
 */
@Service
public class CustomerStats {

    private final NamedParameterJdbcTemplate named;
    private final Stores stores;
    private final JsonMapper json;

    CustomerStats(JdbcTemplate jdbc, Stores stores, JsonMapper json) {
        this.named = new NamedParameterJdbcTemplate(jdbc);
        this.stores = stores;
        this.json = json;
    }

    /**
     * Period: {@code customers} who ordered, of them {@code newCustomers} (first order in the period) and
     * {@code returningCustomers}; their orders and revenue; {@code withAccount}: customers of the period that have a
     * customer account in the store. Lifetime (up to the end of the period): {@code allCustomers}, of them
     * {@code repeatCustomers} with 2+ orders, {@code allRevenueMinor} (their spending), {@code allOrders};
     * {@code medianDaysToSecond}: median days between the first and the second order (null without repeat customers).
     */
    public record Totals(long customers, long newCustomers, long returningCustomers, long orders, long ordersNew, long ordersReturning,
            long revenueMinor, long revenueNewMinor, long revenueReturningMinor, long withAccount, long allCustomers, long repeatCustomers,
            long allOrders, long allRevenueMinor, Double medianDaysToSecond) {
    }

    /** Orders of a day: the customer's first order ever, or a later one. */
    public record Day(LocalDate day, long firstOrders, long repeatOrders) {
    }

    /** Customers by how many orders they placed in total (1, 2, 3, 4 = four or more). */
    public record Bucket(int orders, long customers) {
    }

    /**
     * Customers whose first order fell in {@code month}: {@code active[k]} of them ordered in the k-th month after it
     * ({@code active[0]} = the cohort size), {@code revenueMinor[k]} what the cohort spent that month. Months after the
     * end of the period are not listed.
     */
    public record Cohort(LocalDate month, long size, List<Long> active, List<Long> revenueMinor) {
    }

    public record Place(String key, String name, long customers, long orders, long revenueMinor) {
    }

    /** A customer of the period: orders and spending in the period and in total. */
    public record Top(UUID customerId, String name, String email, long orders, long revenueMinor, long allOrders, long allRevenueMinor,
            LocalDate firstOrder, LocalDate lastOrder) {
    }

    /** {@code cohorts} is null when the plan has no advanced analytics (they reach a year back). */
    public record Report(Totals totals, List<Day> daily, List<Bucket> frequency, List<Cohort> cohorts, List<Place> countries, List<Place> cities,
            List<Top> top) {
    }

    static final int MAX_DAYS = 731;
    static final int COHORT_MONTHS = 12;

    private record Range(UUID tenant, Timestamp start, Timestamp end, LocalDate from, LocalDate to, String zone) {
    }

    public ZoneId zone() {
        return ZoneId.of(stores.current().timezone());
    }

    @Transactional(readOnly = true)
    public Totals totals(LocalDate from, LocalDate to) {
        return totals(range(from, to));
    }

    @Transactional(readOnly = true)
    public Report report(LocalDate from, LocalDate to, boolean cohorts) {
        return report(range(from, to), cohorts);
    }

    private Range range(LocalDate from, LocalDate to) {
        if (from == null || to == null || to.isBefore(from)) {
            throw new BusinessRuleException("INVALID_PERIOD", "Wybierz poprawny okres (początek przed końcem).");
        }
        if (ChronoUnit.DAYS.between(from, to) + 1 > MAX_DAYS) {
            throw new BusinessRuleException("PERIOD_TOO_LONG", "Okres może mieć najwyżej dwa lata.");
        }
        ZoneId zone = zone();
        return new Range(TenantContext.requireTenantId(), Timestamp.from(from.atStartOfDay(zone).toInstant()),
                Timestamp.from(to.plusDays(1).atStartOfDay(zone).toInstant()), from, to, zone.getId());
    }

    /**
     * All non-canceled orders up to the end of the period ({@code o}, the shipping address only for the period's own
     * orders), every customer's first order, order count and spending ({@code f}) and the period's orders with their
     * customer's figures ({@code p}). Materialized: each is computed once per statement, however many parts read it —
     * the report reads them about fifteen times and the orders of the whole history are the costly part.
     */
    private static final String BASE = """
            with o as materialized (
              select id, lower(email) as k, customer_id, first_name, last_name, email, created_at,
                     round(total_minor * coalesce(main_rate, 0)) as total_minor, -- in the main currency
                     case when created_at >= :start then shipping_address_json end as address
              from orders where tenant_id = :tenant and status <> 'CANCELED' and created_at < :end),
            f as materialized (select k, min(created_at) as first_at, count(*) as n, sum(total_minor) as spent from o group by k),
            p as materialized (select o.*, f.first_at, f.n, f.spent from o join f on f.k = o.k where o.created_at >= :start)
            """;

    /** Period totals, lifetime totals and the median gap between a customer's first and second order. */
    private static final String TOTALS = """
            (select json_build_array(count(distinct k), count(distinct k) filter (where first_at >= :start), count(*),
                    count(*) filter (where first_at >= :start), coalesce(sum(total_minor), 0),
                    coalesce(sum(total_minor) filter (where first_at >= :start), 0),
                    count(distinct k) filter (where exists (select 1 from customer_accounts ca where ca.tenant_id = :tenant and ca.email = p.k)))
             from p) as period,
            (select json_build_array(count(*), count(*) filter (where n >= 2), coalesce(sum(n), 0), coalesce(sum(spent), 0)) from f) as lifetime,
            (select percentile_cont(0.5) within group (order by extract(epoch from gap) / 86400)
             from (select row_number() over w as rn, lead(created_at) over w - created_at as gap
                   from o window w as (partition by k order by created_at, id)) gaps
             where rn = 1 and gap is not null) as median
            """;

    /** The report's lists, each a JSON array of rows; the place expressions are fixed (never user input). */
    private static final String LISTS = """
            (select json_agg(json_build_array(d, a, b)) from (
               select (created_at at time zone cast(:zone as text))::date as d, count(*) filter (where created_at = first_at) as a,
                      count(*) filter (where created_at > first_at) as b
               from p group by 1) x) as daily,
            (select json_agg(json_build_array(b, c)) from (select least(n, 4) as b, count(*) as c from f group by 1) x) as frequency,
            (select json_agg(json_build_array(fm, om, c, r)) from (
               select date_trunc('month', f.first_at at time zone cast(:zone as text))::date as fm,
                      date_trunc('month', o.created_at at time zone cast(:zone as text))::date as om, count(distinct o.k) as c,
                      sum(o.total_minor) as r
               from o join f on f.k = o.k where :cohorts and f.first_at >= :cohortStart group by 1, 2) x) as cohorts,
            (select json_agg(json_build_array(place, c, n, r) order by r desc, n desc, place) from (
               select upper(nullif(trim(cast(address as jsonb) ->> 'countryCode'), '')) as place, count(distinct k) as c, count(*) as n,
                      sum(total_minor) as r
               from p group by 1 having upper(nullif(trim(cast(address as jsonb) ->> 'countryCode'), '')) is not null
               order by 4 desc, 3 desc, 1 limit 15) x) as countries,
            (select json_agg(json_build_array(place, c, n, r) order by r desc, n desc, place) from (
               select initcap(lower(nullif(trim(cast(address as jsonb) ->> 'city'), ''))) as place, count(distinct k) as c, count(*) as n,
                      sum(total_minor) as r
               from p group by 1 having initcap(lower(nullif(trim(cast(address as jsonb) ->> 'city'), ''))) is not null
               order by 4 desc, 3 desc, 1 limit 15) x) as cities,
            (select json_agg(json_build_array(customer_id, name, email, c, r, n, spent, first_day, last_day) order by r desc, c desc, email) from (
               select (array_agg(customer_id order by created_at desc) filter (where customer_id is not null))[1] as customer_id,
                      (array_agg(trim(first_name || ' ' || last_name) order by created_at desc))[1] as name,
                      (array_agg(email order by created_at desc))[1] as email, count(*) as c, sum(total_minor) as r, min(n) as n,
                      min(spent) as spent, (min(first_at) at time zone cast(:zone as text))::date as first_day,
                      (max(created_at) at time zone cast(:zone as text))::date as last_day
               from p group by k order by 5 desc, 4 desc, 3 limit 20) x) as top
            """;

    private MapSqlParameterSource params(Range r) {
        return new MapSqlParameterSource().addValue("tenant", r.tenant()).addValue("start", r.start()).addValue("end", r.end())
                .addValue("zone", r.zone());
    }

    private Totals totals(Range r) {
        return named.queryForObject(BASE + "select " + TOTALS, params(r), (rs, i) -> totals(rs));
    }

    private Report report(Range r, boolean cohorts) {
        LocalDate cohortStart = r.to().withDayOfMonth(1).minusMonths(COHORT_MONTHS - 1L);
        MapSqlParameterSource params = params(r).addValue("cohorts", cohorts)
                .addValue("cohortStart", Timestamp.from(cohortStart.atStartOfDay(ZoneId.of(r.zone())).toInstant()));
        return named.queryForObject(BASE + "select " + TOTALS + ", " + LISTS, params, (rs, i) -> new Report(totals(rs), daily(r, rows(rs, "daily")),
                frequency(rows(rs, "frequency")), cohorts ? cohorts(r, cohortStart, rows(rs, "cohorts")) : null, places(rows(rs, "countries")),
                places(rows(rs, "cities")), top(rows(rs, "top"))));
    }

    private JsonNode rows(ResultSet rs, String column) throws SQLException {
        String text = rs.getString(column);
        return text == null ? json.createArrayNode() : json.readTree(text);
    }

    private Totals totals(ResultSet rs) throws SQLException {
        JsonNode p = rows(rs, "period");
        JsonNode all = rows(rs, "lifetime");
        double median = rs.getDouble("median");
        boolean noMedian = rs.wasNull();
        long customers = p.get(0).asLong();
        long fresh = p.get(1).asLong();
        long orders = p.get(2).asLong();
        long ordersNew = p.get(3).asLong();
        long revenue = p.get(4).asLong();
        long revenueNew = p.get(5).asLong();
        return new Totals(customers, fresh, customers - fresh, orders, ordersNew, orders - ordersNew, revenue, revenueNew, revenue - revenueNew,
                p.get(6).asLong(), all.get(0).asLong(), all.get(1).asLong(), all.get(2).asLong(), all.get(3).asLong(),
                noMedian ? null : Math.round(median * 10) / 10.0);
    }

    private static List<Day> daily(Range r, JsonNode rows) {
        Map<LocalDate, long[]> days = new TreeMap<>();
        for (LocalDate d = r.from(); !d.isAfter(r.to()); d = d.plusDays(1)) days.put(d, new long[2]);
        for (JsonNode row : rows) {
            long[] v = days.get(LocalDate.parse(row.get(0).asString()));
            if (v != null) {
                v[0] = row.get(1).asLong();
                v[1] = row.get(2).asLong();
            }
        }
        return days.entrySet().stream().map(e -> new Day(e.getKey(), e.getValue()[0], e.getValue()[1])).toList();
    }

    private static List<Bucket> frequency(JsonNode rows) {
        long[] counts = new long[5];
        for (JsonNode row : rows) counts[row.get(0).asInt()] = row.get(1).asLong();
        return List.of(new Bucket(1, counts[1]), new Bucket(2, counts[2]), new Bucket(3, counts[3]), new Bucket(4, counts[4]));
    }

    /** The 12 monthly cohorts ending with the month of the period's end. */
    private static List<Cohort> cohorts(Range r, LocalDate first, JsonNode found) {
        LocalDate last = r.to().withDayOfMonth(1);
        Map<LocalDate, long[][]> rows = new LinkedHashMap<>();
        for (LocalDate m = first; !m.isAfter(last); m = m.plusMonths(1)) {
            int span = (int) ChronoUnit.MONTHS.between(m, last) + 1;
            rows.put(m, new long[][] {new long[span], new long[span]});
        }
        for (JsonNode row : found) {
            LocalDate fm = LocalDate.parse(row.get(0).asString());
            long[][] v = rows.get(fm);
            if (v == null) continue;
            int k = (int) ChronoUnit.MONTHS.between(fm, LocalDate.parse(row.get(1).asString()));
            if (k >= 0 && k < v[0].length) {
                v[0][k] = row.get(2).asLong();
                v[1][k] = row.get(3).asLong();
            }
        }
        List<Cohort> out = new ArrayList<>();
        rows.forEach((m, v) -> out.add(new Cohort(m, v[0][0], toList(v[0]), toList(v[1]))));
        return out;
    }

    private static List<Place> places(JsonNode rows) {
        List<Place> out = new ArrayList<>();
        for (JsonNode row : rows) {
            out.add(new Place(row.get(0).asString(), row.get(0).asString(), row.get(1).asLong(), row.get(2).asLong(), row.get(3).asLong()));
        }
        return out;
    }

    private static List<Top> top(JsonNode rows) {
        List<Top> out = new ArrayList<>();
        for (JsonNode row : rows) {
            JsonNode id = row.get(0);
            out.add(new Top(id.isNull() ? null : UUID.fromString(id.asString()), row.get(1).isNull() ? null : row.get(1).asString(),
                    row.get(2).asString(), row.get(3).asLong(), row.get(4).asLong(), row.get(5).asLong(), row.get(6).asLong(),
                    LocalDate.parse(row.get(7).asString()), LocalDate.parse(row.get(8).asString())));
        }
        return out;
    }

    private static List<Long> toList(long[] a) {
        List<Long> l = new ArrayList<>(a.length);
        for (long x : a) l.add(x);
        return l;
    }
}
