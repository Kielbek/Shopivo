package pl.shopivo.analytics;

import java.sql.Timestamp;
import java.time.DayOfWeek;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.MonthDay;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pl.shopivo.shared.error.BusinessRuleException;
import pl.shopivo.shared.tenancy.TenantContext;
import pl.shopivo.stores.Stores;

/**
 * Statystyki → Realizacja: how fast orders leave, whether they leave on the day the store promises (Sklep i zakupy →
 * Czas wysyłki), what waits right now, cancellations, returns and complaints, and product reviews.
 * <p>
 * The ship clock starts when the order is placed, or when it is paid for bank transfers and online payments (stores ship
 * after the money arrives). The promised day uses the store's current dispatch setting and Polish working days, exactly
 * as the storefront shows it: orders after the cut-off hour or on a day off count from the next working day.
 */
@Service
public class FulfillmentStats {

    static final int MAX_DAYS = 731;
    private static final ZoneId WARSAW = ZoneId.of("Europe/Warsaw");

    private final JdbcTemplate jdbc;
    private final Stores stores;

    FulfillmentStats(JdbcTemplate jdbc, Stores stores) {
        this.jdbc = jdbc;
        this.stores = stores;
    }

    /**
     * Orders placed in the period (not canceled): {@code shipped} of them, the median and average hours to ship;
     * {@code judged}/{@code onTime}: shipped orders checked against the promised day (only with a dispatch time set —
     * {@code dispatchDays} null otherwise). {@code canceled}: orders of the period canceled. Returns and complaints: filed
     * in the period, {@code resolveDays}: average days from filing to the decision. Reviews written in the period.
     * Right now: {@code waiting} orders to ship (paid or not needing payment first), of them {@code waitingLate} past the
     * promised day, and {@code awaitingPayment} transfers not paid yet.
     */
    public record Totals(long orders, long shipped, Double medianHours, Double avgHours, Integer dispatchDays, String dispatchCutoff,
            long judged, long onTime, long canceled, long canceledMinor, long ordersAll, long withdrawals, long complaints, Double resolveDays,
            long reviews, Double avgRating, long pendingReviews, long waiting, long waitingLate, long awaitingPayment) {
    }

    /** Shipped orders by time to ship: H24 (up to 24 h), H48, H72, D5 (up to 5 days), MORE. */
    public record Bucket(String key, long orders) {
    }

    public record Day(LocalDate day, long placed, long shipped) {
    }

    /** Delivery method: shipped orders, median hours, and how many of the judged ones left on time. */
    public record Method(String name, long shipped, Double medianHours, long judged, long onTime) {
    }

    public record Reason(String reason, long orders) {
    }

    /** An open order past its promised ship day. */
    public record Late(UUID orderId, String number, Instant placedAt, LocalDate promised, long workingDaysLate, long totalMinor, String status) {
    }

    public record Report(Totals totals, List<Bucket> times, List<Day> daily, List<Method> methods, List<Reason> cancelReasons,
            List<Bucket> returnStatuses, List<Long> ratings, List<Late> late) {
    }

    private record Order(UUID id, long number, Instant created, Instant paid, String method, String status, Instant shipped, String delivery,
            long total) {
    }

    private record Prefs(Integer days, String cutoff, String prefix) {
    }

    public ZoneId zone() {
        return ZoneId.of(stores.current().timezone());
    }

    @Transactional(readOnly = true)
    public Totals totals(LocalDate from, LocalDate to) {
        return report(from, to).totals();
    }

    @Transactional(readOnly = true)
    public Report report(LocalDate from, LocalDate to) {
        if (from == null || to == null || to.isBefore(from)) {
            throw new BusinessRuleException("INVALID_PERIOD", "Wybierz poprawny okres (początek przed końcem).");
        }
        if (ChronoUnit.DAYS.between(from, to) + 1 > MAX_DAYS) {
            throw new BusinessRuleException("PERIOD_TOO_LONG", "Okres może mieć najwyżej dwa lata.");
        }
        ZoneId zone = zone();
        UUID t = TenantContext.requireTenantId();
        Timestamp start = Timestamp.from(from.atStartOfDay(zone).toInstant());
        Timestamp end = Timestamp.from(to.plusDays(1).atStartOfDay(zone).toInstant());
        Prefs prefs = jdbc.query("select dispatch_days, dispatch_cutoff, order_prefix from store_preferences where tenant_id = ?",
                (rs, i) -> new Prefs(rs.getObject(1, Integer.class), rs.getString(2), rs.getString(3)), t).stream().findFirst()
                .orElse(new Prefs(null, "14:00", ""));

        List<Order> orders = jdbc.query("""
                select id, number, created_at, paid_at, payment_method, status, shipped_at, coalesce(shipping_method_name, ''), total_minor
                from orders where tenant_id = ? and created_at >= ? and created_at < ?
                """, (rs, i) -> order(rs), t, start, end);

        // --- shipping times and promises (orders of the period that are not canceled)
        List<Double> hours = new ArrayList<>();
        long[] buckets = new long[5];
        long judged = 0, onTime = 0, canceled = 0, canceledMinor = 0;
        Map<String, List<Double>> byMethodHours = new TreeMap<>();
        Map<String, long[]> byMethod = new TreeMap<>();
        Map<LocalDate, long[]> days = new TreeMap<>();
        for (LocalDate d = from; !d.isAfter(to); d = d.plusDays(1)) days.put(d, new long[2]);
        for (Order o : orders) {
            if ("CANCELED".equals(o.status())) {
                canceled++;
                canceledMinor += o.total();
                continue;
            }
            long[] day = days.get(o.created().atZone(zone).toLocalDate());
            if (day != null) day[0]++;
            if (o.shipped() == null) continue;
            long[] shipDay = days.get(o.shipped().atZone(zone).toLocalDate());
            if (shipDay != null) shipDay[1]++;
            Instant clock = clockStart(o);
            double h = Math.max(0, Duration.between(clock, o.shipped()).toMinutes() / 60.0);
            hours.add(h);
            buckets[h <= 24 ? 0 : h <= 48 ? 1 : h <= 72 ? 2 : h <= 120 ? 3 : 4]++;
            String name = o.delivery().isBlank() ? "Bez metody dostawy" : o.delivery();
            byMethodHours.computeIfAbsent(name, k -> new ArrayList<>()).add(h);
            long[] m = byMethod.computeIfAbsent(name, k -> new long[3]);
            m[0]++;
            if (prefs.days() != null) {
                judged++;
                m[1]++;
                if (!o.shipped().atZone(WARSAW).toLocalDate().isAfter(promisedDay(clock, prefs.days(), prefs.cutoff()))) {
                    onTime++;
                    m[2]++;
                }
            }
        }
        List<Method> methods = new ArrayList<>();
        byMethod.forEach((name, m) -> methods.add(new Method(name, m[0], median(byMethodHours.get(name)), m[1], m[2])));
        methods.sort(Comparator.comparingLong(Method::shipped).reversed().thenComparing(Method::name));

        // --- right now: orders waiting to ship
        LocalDate today = LocalDate.now(WARSAW);
        List<Order> open = jdbc.query("""
                select id, number, created_at, paid_at, payment_method, status, shipped_at, coalesce(shipping_method_name, ''), total_minor
                from orders where tenant_id = ? and status in ('NEW', 'PROCESSING') and shipped_at is null
                """, (rs, i) -> order(rs), t);
        long waiting = 0, awaitingPayment = 0;
        List<Late> late = new ArrayList<>();
        for (Order o : open) {
            if (needsPaymentFirst(o) && o.paid() == null) {
                awaitingPayment++;
                continue;
            }
            waiting++;
            if (prefs.days() == null) continue;
            LocalDate promised = promisedDay(clockStart(o), prefs.days(), prefs.cutoff());
            if (promised.isBefore(today)) {
                late.add(new Late(o.id(), prefs.prefix() + o.number(), o.created(), promised, workingDaysBetween(promised, today), o.total(), o.status()));
            }
        }
        late.sort(Comparator.comparing(Late::promised).thenComparing(Late::placedAt));

        // --- cancellations, returns, reviews
        List<Reason> reasons = jdbc.query("""
                select coalesce(nullif(trim(cancel_reason), ''), '—'), count(*) from orders
                where tenant_id = ? and status = 'CANCELED' and created_at >= ? and created_at < ?
                group by lower(coalesce(nullif(trim(cancel_reason), ''), '—')), 1 order by 2 desc, 1 limit 10
                """, (rs, i) -> new Reason(rs.getString(1), rs.getLong(2)), t, start, end);
        long[] ret = jdbc.queryForObject("""
                select count(*) filter (where kind = 'WITHDRAWAL'), count(*) filter (where kind = 'COMPLAINT'),
                       coalesce(avg(extract(epoch from (decided_at - created_at)) / 86400) filter (where decided_at is not null), -1) * 10
                from return_requests where tenant_id = ? and created_at >= ? and created_at < ?
                """, (rs, i) -> new long[] {rs.getLong(1), rs.getLong(2), Math.round(rs.getDouble(3))}, t, start, end);
        Map<String, Long> statuses = new LinkedHashMap<>();
        for (String s : List.of("REQUESTED", "ACCEPTED", "COMPLETED", "REJECTED")) statuses.put(s, 0L);
        jdbc.query("select status, count(*) from return_requests where tenant_id = ? and created_at >= ? and created_at < ? group by 1",
                rs -> {
                    statuses.put(rs.getString(1), rs.getLong(2));
                }, t, start, end);
        long[] stars = new long[5];
        jdbc.query("""
                select rating, count(*) from product_reviews where tenant_id = ? and status <> 'REJECTED' and created_at >= ? and created_at < ?
                group by 1""", rs -> {
                    stars[rs.getInt(1) - 1] = rs.getLong(2);
                }, t, start, end);
        Long pending = jdbc.queryForObject("select count(*) from product_reviews where tenant_id = ? and status = 'PENDING'", Long.class, t);
        long reviews = 0, ratingSum = 0;
        for (int i = 0; i < 5; i++) {
            reviews += stars[i];
            ratingSum += stars[i] * (i + 1);
        }

        long placed = orders.size() - canceled;
        Totals totals = new Totals(placed, hours.size(), median(hours), hours.isEmpty() ? null : round(hours.stream().mapToDouble(d -> d).average().orElse(0)),
                prefs.days(), prefs.cutoff(), judged, onTime, canceled, canceledMinor, orders.size(), ret[0], ret[1], ret[2] < 0 ? null : ret[2] / 10.0,
                reviews, reviews == 0 ? null : Math.round(ratingSum * 100.0 / reviews) / 100.0, pending == null ? 0 : pending, waiting, late.size(),
                awaitingPayment);
        List<Bucket> times = List.of(new Bucket("H24", buckets[0]), new Bucket("H48", buckets[1]), new Bucket("H72", buckets[2]),
                new Bucket("D5", buckets[3]), new Bucket("MORE", buckets[4]));
        List<Bucket> returnStatuses = statuses.entrySet().stream().map(e -> new Bucket(e.getKey(), e.getValue())).toList();
        List<Day> daily = days.entrySet().stream().map(e -> new Day(e.getKey(), e.getValue()[0], e.getValue()[1])).toList();
        return new Report(totals, times, daily, methods, reasons, returnStatuses, List.of(stars[0], stars[1], stars[2], stars[3], stars[4]),
                late.stream().limit(20).toList());
    }

    private static Order order(java.sql.ResultSet rs) throws java.sql.SQLException {
        Timestamp paid = rs.getTimestamp(4), shipped = rs.getTimestamp(7);
        return new Order(rs.getObject(1, UUID.class), rs.getLong(2), rs.getTimestamp(3).toInstant(), paid == null ? null : paid.toInstant(),
                rs.getString(5), rs.getString(6), shipped == null ? null : shipped.toInstant(), rs.getString(8), rs.getLong(9));
    }

    private static boolean needsPaymentFirst(Order o) {
        return "BANK_TRANSFER".equals(o.method()) || "ONLINE".equals(o.method());
    }

    /** When the ship clock starts: placing the order, or the payment for transfers and online payments. */
    private static Instant clockStart(Order o) {
        return needsPaymentFirst(o) && o.paid() != null && o.paid().isAfter(o.created()) ? o.paid() : o.created();
    }

    private static Double median(List<Double> v) {
        if (v == null || v.isEmpty()) return null;
        List<Double> s = v.stream().sorted().toList();
        int n = s.size();
        return round(n % 2 == 1 ? s.get(n / 2) : (s.get(n / 2 - 1) + s.get(n / 2)) / 2);
    }

    private static Double round(double d) {
        return Math.round(d * 10) / 10.0;
    }

    // ------------------------------------------------------------------- Polish working days (same rules as the storefront)

    /** The day an order whose clock starts at {@code at} should leave: {@code days} working days on, after the cut-off. */
    static LocalDate promisedDay(Instant at, int days, String cutoff) {
        ZonedDateTime local = at.atZone(WARSAW);
        LocalTime cut = cutoff != null && cutoff.matches("([01]\\d|2[0-3]):[0-5]\\d") ? LocalTime.parse(cutoff) : LocalTime.of(14, 0);
        LocalDate day = local.toLocalDate();
        if (!workingDay(day) || !local.toLocalTime().isBefore(cut)) {
            do day = day.plusDays(1); while (!workingDay(day));
        }
        for (int left = days; left > 0; left--) {
            do day = day.plusDays(1); while (!workingDay(day));
        }
        return day;
    }

    /** Working days after {@code from} up to and including {@code to}. */
    static long workingDaysBetween(LocalDate from, LocalDate to) {
        long n = 0;
        for (LocalDate d = from.plusDays(1); !d.isAfter(to); d = d.plusDays(1)) if (workingDay(d)) n++;
        return n;
    }

    private static final Set<MonthDay> FIXED = Set.of(MonthDay.of(1, 1), MonthDay.of(1, 6), MonthDay.of(5, 1), MonthDay.of(5, 3), MonthDay.of(8, 15),
            MonthDay.of(11, 1), MonthDay.of(11, 11), MonthDay.of(12, 25), MonthDay.of(12, 26));

    static boolean workingDay(LocalDate d) {
        return d.getDayOfWeek() != DayOfWeek.SATURDAY && d.getDayOfWeek() != DayOfWeek.SUNDAY && !holiday(d);
    }

    /** Polish public holidays: fixed days, Easter Monday, Corpus Christi, and Christmas Eve since 2025. */
    static boolean holiday(LocalDate d) {
        if (FIXED.contains(MonthDay.from(d)) || (d.getMonthValue() == 12 && d.getDayOfMonth() == 24 && d.getYear() >= 2025)) return true;
        LocalDate easter = easter(d.getYear());
        return d.equals(easter.plusDays(1)) || d.equals(easter.plusDays(60));
    }

    private static LocalDate easter(int y) {
        int a = y % 19, b = y / 100, c = y % 100, dd = b / 4, e = b % 4, f = (b + 8) / 25, g = (b - f + 1) / 3, h = (19 * a + b - dd - g + 15) % 30;
        int i = c / 4, k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = (a + 11 * h + 22 * l) / 451;
        return LocalDate.of(y, (h + l - 7 * m + 114) / 31, ((h + l - 7 * m + 114) % 31) + 1);
    }
}
