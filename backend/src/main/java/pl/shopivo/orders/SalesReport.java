package pl.shopivo.orders;

import java.sql.Timestamp;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pl.shopivo.catalog.Products;
import pl.shopivo.media.Media;
import pl.shopivo.shared.error.BusinessRuleException;
import pl.shopivo.shared.tenancy.TenantContext;

/** Sales figures for the store overview beyond the daily totals: the best-selling products of a period. */
@Service
public class SalesReport {

    private final pl.shopivo.stores.Stores stores;
    public ZoneId zone() { return ZoneId.of(stores.current().timezone()); }

    /**
     * A product sold in the period: units, revenue after discounts (gross) and its main photo. {@code productId} is null
     * when the product was deleted since (the name stays as sold).
     */
    public record TopProduct(UUID productId, String name, long quantity, long revenueMinor, String thumbnailUrl) {
    }

    private final JdbcTemplate jdbc;
    private final Media media;

    SalesReport(JdbcTemplate jdbc, Media media, pl.shopivo.stores.Stores stores) {
        this.stores = stores;
        this.jdbc = jdbc;
        this.media = media;
    }

    /** Best sellers of the last {@code days} days (Polish calendar days, today included), by revenue; canceled orders excluded. */
    @Transactional(readOnly = true)
    public List<TopProduct> topProducts(int days, int limit) {
        LocalDate today = LocalDate.now(zone());
        return topProducts(today.minusDays(days - 1L), today, limit);
    }

    /** Best sellers of the Polish calendar days {@code from}–{@code to} (both included). */
    @Transactional(readOnly = true)
    public List<TopProduct> topProducts(LocalDate fromDay, LocalDate toDay, int limit) {
        Range period = range(fromDay, toDay);
        Timestamp from = period.start();
        List<TopProduct> rows = new ArrayList<>(jdbc.query("""
                select i.product_id, coalesce(min(p.name), min(i.name)) as name, sum(i.quantity) as qty,
                       sum(round((i.line_total_minor - i.discount_minor) * coalesce(o.main_rate, 0))) as revenue
                from order_items i join orders o on o.id = i.order_id
                left join products p on p.id = i.product_id
                where o.tenant_id = ? and o.status <> 'CANCELED' and o.created_at >= ? and o.created_at < ?
                group by i.product_id, case when i.product_id is null then i.name end
                order by revenue desc, qty desc, name
                limit ?
                """, (rs, i) -> new TopProduct(rs.getObject(1, UUID.class), rs.getString(2), rs.getLong(3), rs.getLong(4), null),
                TenantContext.requireTenantId(), from, period.end(), limit));
        var images = media.list(Products.IMAGE_OWNER, rows.stream().map(TopProduct::productId).filter(java.util.Objects::nonNull).distinct().toList());
        return rows.stream().map(r -> {
            var list = r.productId() == null ? null : images.get(r.productId());
            return list == null || list.isEmpty() ? r : new TopProduct(r.productId(), r.name(), r.quantity(), r.revenueMinor(), list.getFirst().urls().get("w400"));
        }).toList();
    }

    // ---------------------------------------------------------------------------------------------- any period

    /** The longest period one request may cover (two years, so a year can be compared with the one before). */
    static final int MAX_DAYS = 731;

    private record Range(Timestamp start, Timestamp end, LocalDate from, LocalDate to) {
    }

    private Range range(LocalDate from, LocalDate to) {
        if (from == null || to == null || to.isBefore(from)) {
            throw new BusinessRuleException("INVALID_PERIOD", "Wybierz poprawny okres (początek przed końcem).");
        }
        if (java.time.temporal.ChronoUnit.DAYS.between(from, to) + 1 > MAX_DAYS) {
            throw new BusinessRuleException("PERIOD_TOO_LONG", "Okres może mieć najwyżej dwa lata.");
        }
        ZoneId zone = zone();
        return new Range(Timestamp.from(from.atStartOfDay(zone).toInstant()), Timestamp.from(to.plusDays(1).atStartOfDay(zone).toInstant()), from, to);
    }

    public record Day(LocalDate day, long orders, long revenueMinor) {
    }

    /** Orders and gross revenue of every day of the period (days without sales included as zeros); canceled orders excluded. */
    @Transactional(readOnly = true)
    public List<Day> daily(LocalDate fromDay, LocalDate toDay) {
        Range r = range(fromDay, toDay);
        java.util.Map<LocalDate, long[]> days = new java.util.TreeMap<>();
        for (LocalDate d = r.from(); !d.isAfter(r.to()); d = d.plusDays(1)) days.put(d, new long[] {0, 0});
        jdbc.query("""
                select (created_at at time zone cast(? as text))::date, count(*), sum(round((total_minor) * coalesce(main_rate, 0)))
                from orders where tenant_id = ? and status <> 'CANCELED' and created_at >= ? and created_at < ? group by 1
                """, rs -> {
                    long[] v = days.get(rs.getDate(1).toLocalDate());
                    if (v != null) {
                        v[0] = rs.getLong(2);
                        v[1] = rs.getLong(3);
                    }
                }, zone().getId(), TenantContext.requireTenantId(), r.start(), r.end());
        return days.entrySet().stream().map(e -> new Day(e.getKey(), e.getValue()[0], e.getValue()[1])).toList();
    }

    public record Split(String key, long orders, long revenueMinor) {
    }

    /** Full order values by current payment status. Partial refunds do not reduce these totals. */
    public record PaymentTotals(long paidMinor, long unpaidMinor, long refundedMinor,
            long paidOrders, long unpaidOrders, long refundedOrders) {
    }

    /**
     * Figures of a period: sales (gross, canceled orders excluded), units, discounts and shipping charged; customers
     * (new = first order ever in this period, by e-mail); payment methods and sources; returns; carts that reached an
     * order and carts left with products (open, untouched for an hour).
     */
    public record Summary(long revenueMinor, long orders, long units, long discountsMinor, long shippingMinor, long canceled,
            long customers, long newCustomers, long returningCustomers, List<Split> byPayment, List<Split> bySource, long returns,
            long cartsConverted, long cartsAbandoned, PaymentTotals paymentTotals) {
    }

    @Transactional(readOnly = true)
    public Summary summary(LocalDate fromDay, LocalDate toDay) {
        Range r = range(fromDay, toDay);
        UUID tenant = TenantContext.requireTenantId();
        long[] head = jdbc.queryForObject("""
                select coalesce(sum(round((total_minor) * coalesce(main_rate, 0))) filter (where status <> 'CANCELED'), 0), count(*) filter (where status <> 'CANCELED'),
                       coalesce(sum(round((discount_minor) * coalesce(main_rate, 0))) filter (where status <> 'CANCELED'), 0),
                       coalesce(sum(round((shipping_minor) * coalesce(main_rate, 0))) filter (where status <> 'CANCELED'), 0), count(*) filter (where status = 'CANCELED'),
                       coalesce(sum(round((total_minor) * coalesce(main_rate, 0))) filter (where status <> 'CANCELED' and payment_status = 'PAID'), 0),
                       coalesce(sum(round((total_minor) * coalesce(main_rate, 0))) filter (where status <> 'CANCELED' and payment_status = 'UNPAID'), 0),
                       coalesce(sum(round((total_minor) * coalesce(main_rate, 0))) filter (where status <> 'CANCELED' and payment_status = 'REFUNDED'), 0),
                       count(*) filter (where status <> 'CANCELED' and payment_status = 'PAID'),
                       count(*) filter (where status <> 'CANCELED' and payment_status = 'UNPAID'),
                       count(*) filter (where status <> 'CANCELED' and payment_status = 'REFUNDED')
                from orders where tenant_id = ? and created_at >= ? and created_at < ?
                """, (rs, i) -> new long[] {rs.getLong(1), rs.getLong(2), rs.getLong(3), rs.getLong(4), rs.getLong(5),
                        rs.getLong(6), rs.getLong(7), rs.getLong(8), rs.getLong(9), rs.getLong(10), rs.getLong(11)}, tenant, r.start(), r.end());
        Long units = jdbc.queryForObject("""
                select coalesce(sum(i.quantity), 0) from order_items i join orders o on o.id = i.order_id
                where o.tenant_id = ? and o.status <> 'CANCELED' and o.created_at >= ? and o.created_at < ?
                """, Long.class, tenant, r.start(), r.end());
        long[] people = jdbc.queryForObject("""
                with buyers as (select distinct lower(email) as e from orders
                                where tenant_id = ? and status <> 'CANCELED' and created_at >= ? and created_at < ?),
                     firsts as (select lower(email) as e, min(created_at) as first from orders
                                where tenant_id = ? and status <> 'CANCELED' and lower(email) in (select e from buyers) group by 1)
                select count(*), count(*) filter (where first >= ?) from firsts
                """, (rs, i) -> new long[] {rs.getLong(1), rs.getLong(2)}, tenant, r.start(), r.end(), tenant, r.start());
        List<Split> byPayment = splits("payment_method", tenant, r);
        List<Split> bySource = splits("source", tenant, r);
        Long returns = jdbc.queryForObject("select count(*) from return_requests where tenant_id = ? and created_at >= ? and created_at < ?",
                Long.class, tenant, r.start(), r.end());
        long[] carts = jdbc.queryForObject("""
                select count(*) filter (where c.status = 'CONVERTED'),
                       count(*) filter (where c.status = 'OPEN' and c.updated_at < now() - interval '1 hour'
                                        and exists (select 1 from cart_items i where i.cart_id = c.id))
                from carts c where c.tenant_id = ? and c.created_at >= ? and c.created_at < ?
                """, (rs, i) -> new long[] {rs.getLong(1), rs.getLong(2)}, tenant, r.start(), r.end());
        return new Summary(head[0], head[1], units == null ? 0 : units, head[2], head[3], head[4], people[0], people[1], people[0] - people[1],
                byPayment, bySource, returns == null ? 0 : returns, carts[0], carts[1],
                new PaymentTotals(head[5], head[6], head[7], head[8], head[9], head[10]));
    }

    /** Orders and revenue of the period grouped by a fixed column (payment_method, source — never user input). */
    private List<Split> splits(String column, UUID tenant, Range r) {
        return jdbc.query("select " + column + ", count(*), sum(round((total_minor) * coalesce(main_rate, 0))) from orders where tenant_id = ? and status <> 'CANCELED' "
                + "and created_at >= ? and created_at < ? group by 1 order by 3 desc",
                (rs, i) -> new Split(rs.getString(1), rs.getLong(2), rs.getLong(3)), tenant, r.start(), r.end());
    }
}
