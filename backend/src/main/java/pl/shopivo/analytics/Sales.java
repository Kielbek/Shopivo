package pl.shopivo.analytics;

import java.sql.Timestamp;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pl.shopivo.catalog.Products;
import pl.shopivo.media.Media;
import pl.shopivo.shared.error.BusinessRuleException;
import pl.shopivo.shared.tenancy.TenantContext;
import pl.shopivo.stores.Stores;

/**
 * Statystyki → Sprzedaż: what the orders of a period are made of (products, discounts, shipping, fees, VAT, refunds), when
 * customers buy, and the sales by category, brand, payment, delivery, source and product. Orders count by the day they
 * were placed (store time zone); canceled orders are left out of the sales and counted separately.
 */
@Service
public class Sales {

    private final JdbcTemplate jdbc;
    private final Media media;
    private final Stores stores;

    Sales(JdbcTemplate jdbc, Media media, Stores stores) {
        this.jdbc = jdbc;
        this.media = media;
        this.stores = stores;
    }

    /**
     * Money of the period. {@code productsMinor} is the value of the products before discounts, {@code totalMinor} what
     * customers pay (products − discounts + shipping + fees); {@code taxMinor} the VAT inside it. {@code refundsMinor}:
     * money given back in the period (confirmed operator refunds and returns settled outside the operator).
     */
    public record Totals(long orders, long units, long productsMinor, long discountsMinor, long shippingMinor, long feesMinor,
            long totalMinor, long taxMinor, long refundsMinor, long canceled, long canceledMinor, long customers) {
    }

    public record Day(LocalDate day, long orders, long units, long revenueMinor) {
    }

    /** A breakdown row: orders (or units for products, categories and brands) and revenue. */
    public record Row(String key, String name, long orders, long units, long revenueMinor) {
    }

    public record ProductRow(UUID productId, String name, String thumbnailUrl, long orders, long units, long revenueMinor) {
    }

    /** Orders placed on a weekday (1 = Monday) at an hour (0–23, store time). */
    public record Cell(int weekday, int hour, long orders, long revenueMinor) {
    }

    /** Orders placed on a calendar day at an hour (0–23, store time); only for periods of up to {@link #HOURLY_DAYS} days. */
    public record DayHour(LocalDate day, int hour, long orders, long revenueMinor) {
    }

    public record Report(Totals totals, List<Day> daily, List<Cell> heatmap, List<DayHour> hourly, List<Row> categories, List<Row> brands,
            List<Row> payments, List<Row> shipping, List<Row> sources, List<Row> statuses, List<ProductRow> products) {
    }

    static final int MAX_DAYS = 731;
    /** Up to this many days the "when customers buy" grid goes by the hour; longer periods use the daily figures. */
    static final int HOURLY_DAYS = 7;

    private record Range(UUID tenant, Timestamp start, Timestamp end, LocalDate from, LocalDate to, ZoneId zone) {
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
                Timestamp.from(to.plusDays(1).atStartOfDay(zone).toInstant()), from, to, zone);
    }

    public ZoneId zone() {
        return ZoneId.of(stores.current().timezone());
    }

    @Transactional(readOnly = true)
    public Totals totals(LocalDate from, LocalDate to) {
        return totals(range(from, to));
    }

    private Totals totals(Range r) {
        long[] o = jdbc.queryForObject("""
                select count(*) filter (where status <> 'CANCELED'),
                       coalesce(sum(round((subtotal_minor) * coalesce(main_rate, 0))) filter (where status <> 'CANCELED'), 0),
                       coalesce(sum(round((discount_minor) * coalesce(main_rate, 0))) filter (where status <> 'CANCELED'), 0),
                       coalesce(sum(round((shipping_minor) * coalesce(main_rate, 0))) filter (where status <> 'CANCELED'), 0),
                       coalesce(sum(round((payment_fee_minor + gift_fee_minor + gift_wrap_fee_minor) * coalesce(main_rate, 0))) filter (where status <> 'CANCELED'), 0),
                       coalesce(sum(round((total_minor) * coalesce(main_rate, 0))) filter (where status <> 'CANCELED'), 0),
                       coalesce(sum(round((tax_minor) * coalesce(main_rate, 0))) filter (where status <> 'CANCELED'), 0),
                       count(*) filter (where status = 'CANCELED'),
                       coalesce(sum(round((total_minor) * coalesce(main_rate, 0))) filter (where status = 'CANCELED'), 0),
                       count(distinct lower(email)) filter (where status <> 'CANCELED')
                from orders where tenant_id = ? and created_at >= ? and created_at < ?
                """, (rs, i) -> new long[] {rs.getLong(1), rs.getLong(2), rs.getLong(3), rs.getLong(4), rs.getLong(5), rs.getLong(6),
                        rs.getLong(7), rs.getLong(8), rs.getLong(9), rs.getLong(10)}, r.tenant(), r.start(), r.end());
        Long units = jdbc.queryForObject("""
                select coalesce(sum(i.quantity), 0) from order_items i join orders o on o.id = i.order_id
                where o.tenant_id = ? and o.status <> 'CANCELED' and o.created_at >= ? and o.created_at < ?
                """, Long.class, r.tenant(), r.start(), r.end());
        Long refunds = jdbc.queryForObject("""
                select (select coalesce(sum(amount_minor), 0) from order_refunds
                        where tenant_id = ? and status = 'SUCCEEDED' and updated_at >= ? and updated_at < ?)
                     + (select coalesce(sum(settled_value_minor), 0) from return_requests
                        where tenant_id = ? and resolution = 'EXTERNAL' and completed_at >= ? and completed_at < ?)
                """, Long.class, r.tenant(), r.start(), r.end(), r.tenant(), r.start(), r.end());
        return new Totals(o[0], units == null ? 0 : units, o[1], o[2], o[3], o[4], o[5], o[6], refunds == null ? 0 : refunds, o[7], o[8], o[9]);
    }

    @Transactional(readOnly = true)
    public Report report(LocalDate from, LocalDate to) {
        Range r = range(from, to);
        String zone = r.zone().getId();
        Map<LocalDate, long[]> days = new TreeMap<>();
        for (LocalDate d = r.from(); !d.isAfter(r.to()); d = d.plusDays(1)) days.put(d, new long[3]);
        jdbc.query("""
                select (o.created_at at time zone cast(? as text))::date, count(*), sum(round((o.total_minor) * coalesce(o.main_rate, 0))),
                       sum((select coalesce(sum(i.quantity), 0) from order_items i where i.tenant_id = o.tenant_id and i.order_id = o.id))
                from orders o where o.tenant_id = ? and o.status <> 'CANCELED' and o.created_at >= ? and o.created_at < ? group by 1
                """, rs -> {
                    long[] v = days.get(rs.getObject(1, LocalDate.class));
                    if (v != null) {
                        v[0] = rs.getLong(2);
                        v[1] = rs.getLong(4);
                        v[2] = rs.getLong(3);
                    }
                }, zone, r.tenant(), r.start(), r.end());
        List<Day> daily = days.entrySet().stream().map(e -> new Day(e.getKey(), e.getValue()[0], e.getValue()[1], e.getValue()[2])).toList();
        List<Cell> heatmap = jdbc.query("""
                select extract(isodow from created_at at time zone cast(? as text))::int, extract(hour from created_at at time zone cast(? as text))::int,
                       count(*), sum(round((total_minor) * coalesce(main_rate, 0)))
                from orders where tenant_id = ? and status <> 'CANCELED' and created_at >= ? and created_at < ? group by 1, 2 order by 1, 2
                """, (rs, i) -> new Cell(rs.getInt(1), rs.getInt(2), rs.getLong(3), rs.getLong(4)), zone, zone, r.tenant(), r.start(), r.end());
        List<DayHour> hourly = ChronoUnit.DAYS.between(r.from(), r.to()) + 1 > HOURLY_DAYS ? List.of() : jdbc.query("""
                select (created_at at time zone cast(? as text))::date, extract(hour from created_at at time zone cast(? as text))::int,
                       count(*), sum(round((total_minor) * coalesce(main_rate, 0)))
                from orders where tenant_id = ? and status <> 'CANCELED' and created_at >= ? and created_at < ? group by 1, 2 order by 1, 2
                """, (rs, i) -> new DayHour(rs.getObject(1, LocalDate.class), rs.getInt(2), rs.getLong(3), rs.getLong(4)),
                zone, zone, r.tenant(), r.start(), r.end());
        return new Report(totals(r), daily, heatmap, hourly, itemsBy("""
                        join product_categories pc on pc.product_id = i.product_id join categories c on c.id = pc.category_id
                        """, "c.id::text", "c.name", r),
                itemsBy("join products p on p.id = i.product_id join brands b on b.id = p.brand_id", "b.id::text", "b.name", r),
                ordersBy("payment_method", r), ordersBy("coalesce(shipping_method_name, '')", r), ordersBy("source", r),
                statuses(r), products(r));
    }

    /** Orders of the period by a fixed expression on {@code orders} (never user input). */
    private List<Row> ordersBy(String expr, Range r) {
        return jdbc.query("select " + expr + ", count(*), sum(round((total_minor) * coalesce(main_rate, 0))) from orders where tenant_id = ? and status <> 'CANCELED' "
                + "and created_at >= ? and created_at < ? group by 1 order by 3 desc, 2 desc limit 12",
                (rs, i) -> new Row(rs.getString(1), null, rs.getLong(2), 0, rs.getLong(3)), r.tenant(), r.start(), r.end());
    }

    private List<Row> statuses(Range r) {
        return jdbc.query("select status, count(*), sum(round((total_minor) * coalesce(main_rate, 0))) from orders where tenant_id = ? and created_at >= ? and created_at < ? "
                + "group by 1 order by 2 desc", (rs, i) -> new Row(rs.getString(1), null, rs.getLong(2), 0, rs.getLong(3)),
                r.tenant(), r.start(), r.end());
    }

    /** Sold lines grouped through a fixed join (categories, brands): orders, units and revenue after line discounts. */
    private List<Row> itemsBy(String join, String key, String name, Range r) {
        return jdbc.query("""
                select %s, %s, count(distinct o.id), sum(i.quantity), sum(round((i.line_total_minor - i.discount_minor) * coalesce(o.main_rate, 0)))
                from order_items i join orders o on o.id = i.order_id %s
                where o.tenant_id = ? and o.status <> 'CANCELED' and o.created_at >= ? and o.created_at < ?
                group by 1, 2 order by 5 desc, 2 limit 15
                """.formatted(key, name, join), (rs, i) -> new Row(rs.getString(1), rs.getString(2), rs.getLong(3), rs.getLong(4), rs.getLong(5)),
                r.tenant(), r.start(), r.end());
    }

    private List<ProductRow> products(Range r) {
        List<ProductRow> rows = jdbc.query("""
                select i.product_id, coalesce(min(p.name), min(i.name)), count(distinct o.id), sum(i.quantity), sum(round((i.line_total_minor - i.discount_minor) * coalesce(o.main_rate, 0)))
                from order_items i join orders o on o.id = i.order_id left join products p on p.id = i.product_id
                where o.tenant_id = ? and o.status <> 'CANCELED' and o.created_at >= ? and o.created_at < ?
                group by i.product_id, case when i.product_id is null then i.name end
                order by 5 desc, 4 desc, 2 limit 25
                """, (rs, i) -> new ProductRow(rs.getObject(1, UUID.class), rs.getString(2), null, rs.getLong(3), rs.getLong(4), rs.getLong(5)),
                r.tenant(), r.start(), r.end());
        var ids = rows.stream().map(ProductRow::productId).filter(java.util.Objects::nonNull).distinct().toList();
        if (ids.isEmpty()) return rows;
        var images = media.list(Products.IMAGE_OWNER, ids);
        List<ProductRow> out = new ArrayList<>(rows.size());
        for (ProductRow p : rows) {
            var list = p.productId() == null ? null : images.get(p.productId());
            out.add(list == null || list.isEmpty() ? p
                    : new ProductRow(p.productId(), p.name(), list.getFirst().urls().get("w400"), p.orders(), p.units(), p.revenueMinor()));
        }
        return out;
    }
}
