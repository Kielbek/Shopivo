package pl.shopivo.analytics;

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
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pl.shopivo.shared.error.BusinessRuleException;
import pl.shopivo.shared.tenancy.TenantContext;
import pl.shopivo.stores.Stores;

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

    private final JdbcTemplate jdbc;
    private final Stores stores;

    CustomerStats(JdbcTemplate jdbc, Stores stores) {
        this.jdbc = jdbc;
        this.stores = stores;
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
        Range r = range(from, to);
        return new Report(totals(r), daily(r), frequency(r), cohorts ? cohorts(r) : null, places("upper(nullif(trim(a ->> 'countryCode'), ''))", r),
                places("initcap(lower(nullif(trim(a ->> 'city'), '')))", r), top(r));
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

    /** All non-canceled orders up to the end of the period, with the customer key and the customer's first order. */
    private static final String ORDERS = """
            with o as (
              select id, lower(email) as k, customer_id, first_name, last_name, email, created_at, total_minor, shipping_address_json
              from orders where tenant_id = ? and status <> 'CANCELED' and created_at < ?),
            f as (select k, min(created_at) as first_at, count(*) as n, sum(total_minor) as spent from o group by k)
            """;

    private Totals totals(Range r) {
        long[] p = jdbc.queryForObject(ORDERS + """
                select count(distinct o.k), count(distinct o.k) filter (where f.first_at >= ?), count(*),
                       count(*) filter (where f.first_at >= ?), coalesce(sum(o.total_minor), 0),
                       coalesce(sum(o.total_minor) filter (where f.first_at >= ?), 0),
                       count(distinct o.k) filter (where exists (select 1 from customer_accounts ca where ca.tenant_id = ? and ca.email = o.k))
                from o join f on f.k = o.k where o.created_at >= ?
                """, (rs, i) -> new long[] {rs.getLong(1), rs.getLong(2), rs.getLong(3), rs.getLong(4), rs.getLong(5), rs.getLong(6), rs.getLong(7)},
                r.tenant(), r.end(), r.start(), r.start(), r.start(), r.tenant(), r.start());
        long[] all = jdbc.queryForObject(ORDERS + """
                select count(*), count(*) filter (where n >= 2), coalesce(sum(n), 0), coalesce(sum(spent), 0) from f
                """, (rs, i) -> new long[] {rs.getLong(1), rs.getLong(2), rs.getLong(3), rs.getLong(4)}, r.tenant(), r.end());
        Double median = jdbc.queryForObject(ORDERS + """
                , gaps as (select row_number() over w as rn, lead(created_at) over w - created_at as gap
                           from o window w as (partition by k order by created_at, id))
                select percentile_cont(0.5) within group (order by extract(epoch from gap) / 86400)
                from gaps where rn = 1 and gap is not null
                """, Double.class, r.tenant(), r.end());
        return new Totals(p[0], p[1], p[0] - p[1], p[2], p[3], p[2] - p[3], p[4], p[5], p[4] - p[5], p[6], all[0], all[1], all[2], all[3],
                median == null ? null : Math.round(median * 10) / 10.0);
    }

    private List<Day> daily(Range r) {
        Map<LocalDate, long[]> days = new TreeMap<>();
        for (LocalDate d = r.from(); !d.isAfter(r.to()); d = d.plusDays(1)) days.put(d, new long[2]);
        jdbc.query(ORDERS + """
                select (o.created_at at time zone cast(? as text))::date, count(*) filter (where o.created_at = f.first_at),
                       count(*) filter (where o.created_at > f.first_at)
                from o join f on f.k = o.k where o.created_at >= ? group by 1
                """, rs -> {
                    long[] v = days.get(rs.getObject(1, LocalDate.class));
                    if (v != null) {
                        v[0] = rs.getLong(2);
                        v[1] = rs.getLong(3);
                    }
                }, r.tenant(), r.end(), r.zone(), r.start());
        return days.entrySet().stream().map(e -> new Day(e.getKey(), e.getValue()[0], e.getValue()[1])).toList();
    }

    private List<Bucket> frequency(Range r) {
        long[] counts = new long[5];
        jdbc.query(ORDERS + "select least(n, 4), count(*) from f group by 1", rs -> {
            counts[rs.getInt(1)] = rs.getLong(2);
        }, r.tenant(), r.end());
        return List.of(new Bucket(1, counts[1]), new Bucket(2, counts[2]), new Bucket(3, counts[3]), new Bucket(4, counts[4]));
    }

    /** The 12 monthly cohorts ending with the month of the period's end. */
    private List<Cohort> cohorts(Range r) {
        LocalDate last = r.to().withDayOfMonth(1);
        LocalDate first = last.minusMonths(COHORT_MONTHS - 1L);
        Map<LocalDate, long[][]> rows = new LinkedHashMap<>();
        for (LocalDate m = first; !m.isAfter(last); m = m.plusMonths(1)) {
            int span = (int) ChronoUnit.MONTHS.between(m, last) + 1;
            rows.put(m, new long[][] {new long[span], new long[span]});
        }
        jdbc.query(ORDERS + """
                , m as (select o.k, date_trunc('month', o.created_at at time zone cast(? as text))::date as om,
                               date_trunc('month', f.first_at at time zone cast(? as text))::date as fm, o.total_minor
                        from o join f on f.k = o.k)
                select fm, om, count(distinct k), sum(total_minor) from m where fm >= ? group by 1, 2
                """, rs -> {
                    LocalDate fm = rs.getObject(1, LocalDate.class);
                    long[][] v = rows.get(fm);
                    if (v == null) return;
                    int k = (int) ChronoUnit.MONTHS.between(fm, rs.getObject(2, LocalDate.class));
                    if (k >= 0 && k < v[0].length) {
                        v[0][k] = rs.getLong(3);
                        v[1][k] = rs.getLong(4);
                    }
                }, r.tenant(), r.end(), r.zone(), r.zone(), first);
        List<Cohort> out = new ArrayList<>();
        rows.forEach((m, v) -> out.add(new Cohort(m, v[0][0], toList(v[0]), toList(v[1]))));
        return out;
    }

    private static List<Long> toList(long[] a) {
        List<Long> l = new ArrayList<>(a.length);
        for (long x : a) l.add(x);
        return l;
    }

    /** Customers, orders and revenue of the period by a fixed expression on the shipping address {@code a} (never user input). */
    private List<Place> places(String expr, Range r) {
        return jdbc.query(ORDERS + """
                , g as (select o.k, o.total_minor, %s as place
                        from o left join lateral (select cast(o.shipping_address_json as jsonb) as a) j on true where o.created_at >= ?)
                select place, count(distinct k), count(*), sum(total_minor) from g where place is not null
                group by 1 order by 4 desc, 3 desc, 1 limit 15
                """.formatted(expr), (rs, i) -> new Place(rs.getString(1), rs.getString(1), rs.getLong(2), rs.getLong(3), rs.getLong(4)),
                r.tenant(), r.end(), r.start());
    }

    private List<Top> top(Range r) {
        return jdbc.query(ORDERS + """
                select (array_agg(o.customer_id order by o.created_at desc) filter (where o.customer_id is not null))[1],
                       (array_agg(trim(o.first_name || ' ' || o.last_name) order by o.created_at desc))[1],
                       (array_agg(o.email order by o.created_at desc))[1],
                       count(*), sum(o.total_minor), min(f.n), min(f.spent),
                       (min(f.first_at) at time zone cast(? as text))::date, (max(o.created_at) at time zone cast(? as text))::date
                from o join f on f.k = o.k where o.created_at >= ?
                group by o.k order by 5 desc, 4 desc, 3 limit 20
                """, (rs, i) -> new Top(rs.getObject(1, UUID.class), rs.getString(2), rs.getString(3), rs.getLong(4), rs.getLong(5), rs.getLong(6),
                rs.getLong(7), rs.getObject(8, LocalDate.class), rs.getObject(9, LocalDate.class)), r.tenant(), r.end(), r.zone(), r.zone(), r.start());
    }
}
