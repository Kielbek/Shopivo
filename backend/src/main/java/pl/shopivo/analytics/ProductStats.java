package pl.shopivo.analytics;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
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
 * Statystyki → Produkty: per product of the period — sales, profit from the purchase cost set on its variants, returns,
 * views, and how long the stock lasts at the period's pace; plus the products that run out soon and those that do not sell.
 * <p>
 * The cost is the variant's purchase cost saved on the order item at the time of sale (items from before V80 got the
 * cost the variant had when the migration ran). Profit is counted
 * only for the units whose variant has a cost, the same way as in the product editor: revenue after discounts − cost.
 */
@Service
public class ProductStats {

    private final JdbcTemplate jdbc;
    private final Media media;
    private final Stores stores;

    ProductStats(JdbcTemplate jdbc, Media media, Stores stores) {
        this.jdbc = jdbc;
        this.media = media;
        this.stores = stores;
    }

    /**
     * One product. {@code revenueWithCostMinor}/{@code costMinor}: revenue and cost of the units that have a purchase cost
     * (profit = their difference). {@code available}: units in stock minus reservations of variants that track stock
     * (null when no variant tracks it). {@code daysOfStock}: how many days {@code available} lasts at the period's daily
     * sales (null without sales or without tracked stock).
     */
    public record Row(UUID productId, String name, String status, String thumbnailUrl, long orders, long units, long revenueMinor,
            long revenueWithCostMinor, long costMinor, long returnedUnits, long views, Long available, Long daysOfStock,
            long stockCostMinor, long stockValueMinor) {
    }

    /**
     * Totals: revenue and profit of the units with a cost; the stock (units, value at purchase cost and at price) of all
     * products; products with stock and no sales in the period.
     */
    public record Totals(long units, long revenueMinor, long revenueWithCostMinor, long costMinor, long returnedUnits,
            long productsSold, long productsActive, long productsNotSelling, long stockUnits, long stockCostMinor, long stockValueMinor,
            long unitsWithoutCost) {
    }

    public record Report(Totals totals, List<Row> products, List<Row> runningOut, List<Row> notSelling, List<Row> returns, int days,
            Recommended recommended) {
    }

    /**
     * „Sprzedaż z poleceń”: order lines the customer added from a recommendation (source SIMILAR — „Podobne produkty”,
     * TOGETHER — „Często kupowane razem”, CART — „Pasuje do Twojego koszyka”, FOR_YOU — „Dla Ciebie”, RECENT —
     * „Ostatnio oglądane”); revenue after line discounts, like the rest.
     * {@code views} — how many times such a block was shown to a visitor, {@code clicks} — clicks on a product in it.
     */
    public record Recommended(long orders, long units, long revenueMinor, long views, long clicks, List<RecommendedSource> bySource) {
    }

    public record RecommendedSource(String source, long orders, long units, long revenueMinor, long views, long clicks) {
    }

    static final int MAX_DAYS = 731;
    /** Products that run out within this many days at the current pace are listed as "running out". */
    static final int RUNNING_OUT_DAYS = 14;

    public ZoneId zone() {
        return ZoneId.of(stores.current().timezone());
    }

    @Transactional(readOnly = true)
    public Report report(LocalDate from, LocalDate to) {
        if (from == null || to == null || to.isBefore(from)) {
            throw new BusinessRuleException("INVALID_PERIOD", "Wybierz poprawny okres (początek przed końcem).");
        }
        int days = (int) ChronoUnit.DAYS.between(from, to) + 1;
        if (days > MAX_DAYS) throw new BusinessRuleException("PERIOD_TOO_LONG", "Okres może mieć najwyżej dwa lata.");
        ZoneId zone = zone();
        UUID t = TenantContext.requireTenantId();
        Timestamp start = Timestamp.from(from.atStartOfDay(zone).toInstant());
        Timestamp end = Timestamp.from(to.plusDays(1).atStartOfDay(zone).toInstant());
        // The pace counts only days that have passed (a period reaching into the future would understate it).
        LocalDate today = LocalDate.now(zone);
        int paceDays = (int) Math.max(1, ChronoUnit.DAYS.between(from, to.isAfter(today) ? today : to) + 1);

        List<Row> all = jdbc.query("""
                with sold as (
                  select i.product_id, count(distinct o.id) as orders, sum(i.quantity) as units,
                         sum(round((i.line_total_minor - i.discount_minor) * coalesce(o.main_rate, 0))) as revenue,
                         sum(case when i.unit_cost_minor is not null then round((i.line_total_minor - i.discount_minor) * coalesce(o.main_rate, 0)) else 0 end) as revenue_cost,
                         sum(case when i.unit_cost_minor is not null then i.quantity * i.unit_cost_minor else 0 end) as cost
                  from order_items i join orders o on o.id = i.order_id
                  where o.tenant_id = ? and o.status <> 'CANCELED' and o.created_at >= ? and o.created_at < ? and i.product_id is not null
                  group by i.product_id),
                ret as (
                  select oi.product_id, sum(ri.quantity) as units
                  from return_request_items ri join return_requests r on r.id = ri.return_id join order_items oi on oi.id = ri.order_item_id
                  where r.tenant_id = ? and r.status <> 'REJECTED' and r.created_at >= ? and r.created_at < ? and oi.product_id is not null
                  group by oi.product_id),
                stock as (
                  select v.product_id, sum(greatest(coalesce(ii.on_hand, 0) - coalesce(ii.reserved, 0), 0)) as available,
                         sum(case when ii.derived then 0 else greatest(coalesce(ii.on_hand, 0), 0) * coalesce(v.cost_minor, 0) end) as stock_cost,
                         sum(case when ii.derived then 0 else greatest(coalesce(ii.on_hand, 0), 0) * v.price_minor end) as stock_value
                  from product_variants v left join inventory_items ii on ii.variant_id = v.id
                  where v.tenant_id = ? and v.track_inventory group by v.product_id),
                seen as (
                  select product_id, sum(views) as views from store_product_views where tenant_id = ? and day between ? and ? group by product_id)
                select p.id, p.name, p.status, coalesce(s.orders, 0), coalesce(s.units, 0), coalesce(s.revenue, 0), coalesce(s.revenue_cost, 0),
                       coalesce(s.cost, 0), coalesce(r.units, 0), coalesce(w.views, 0), st.available, coalesce(st.stock_cost, 0), coalesce(st.stock_value, 0)
                from products p left join sold s on s.product_id = p.id left join ret r on r.product_id = p.id
                left join stock st on st.product_id = p.id left join seen w on w.product_id = p.id
                where p.tenant_id = ? and (p.status = 'ACTIVE' or s.units > 0)
                """, (rs, i) -> row(rs, paceDays), t, start, end, t, start, end, t, t, from, to, t);

        Long unitsWithoutCost = jdbc.queryForObject("""
                select coalesce(sum(i.quantity), 0) from order_items i join orders o on o.id = i.order_id
                where o.tenant_id = ? and o.status <> 'CANCELED' and o.created_at >= ? and o.created_at < ? and i.unit_cost_minor is null
                """, Long.class, t, start, end);

        List<Row> sold = all.stream().filter(r -> r.units() > 0)
                .sorted(Comparator.comparingLong(Row::revenueMinor).reversed().thenComparing(Row::name)).toList();
        List<Row> runningOut = sold.stream().filter(r -> r.daysOfStock() != null && r.daysOfStock() <= RUNNING_OUT_DAYS)
                .sorted(Comparator.comparingLong(Row::daysOfStock).thenComparing(Row::name)).limit(20).toList();
        List<Row> notSelling = all.stream().filter(r -> r.units() == 0 && "ACTIVE".equals(r.status()) && r.available() != null && r.available() > 0)
                .sorted(Comparator.comparingLong(Row::stockCostMinor).reversed().thenComparing(Comparator.comparingLong(Row::stockValueMinor).reversed())
                        .thenComparing(Row::name)).toList();
        List<Row> returns = sold.stream().filter(r -> r.returnedUnits() > 0)
                .sorted(Comparator.comparingLong(Row::returnedUnits).reversed().thenComparing(Row::name)).limit(15).toList();

        long stockUnits = 0, stockCost = 0, stockValue = 0;
        for (Row r : all) {
            if (r.available() != null) stockUnits += r.available();
            stockCost += r.stockCostMinor();
            stockValue += r.stockValueMinor();
        }
        Totals totals = new Totals(sold.stream().mapToLong(Row::units).sum(), sold.stream().mapToLong(Row::revenueMinor).sum(),
                sold.stream().mapToLong(Row::revenueWithCostMinor).sum(), sold.stream().mapToLong(Row::costMinor).sum(),
                all.stream().mapToLong(Row::returnedUnits).sum(), sold.size(), all.stream().filter(r -> "ACTIVE".equals(r.status())).count(),
                notSelling.size(), stockUnits, stockCost, stockValue, unitsWithoutCost == null ? 0 : unitsWithoutCost);
        return new Report(totals, withImages(sold.stream().limit(100).toList()), withImages(runningOut), withImages(notSelling.stream().limit(30).toList()),
                withImages(returns), days, recommended(t, start, end, from, to));
    }

    private Recommended recommended(UUID t, Timestamp start, Timestamp end, LocalDate from, LocalDate to) {
        String scope = """
                from order_items i join orders o on o.id = i.order_id
                where o.tenant_id = ? and o.status <> 'CANCELED' and o.created_at >= ? and o.created_at < ? and i.source is not null
                """;
        java.util.Map<String, long[]> shown = new java.util.HashMap<>();
        jdbc.query("select source, sum(views), sum(clicks) from store_rec_stats where tenant_id = ? and day between ? and ? group by source",
                rs -> { shown.put(rs.getString(1), new long[] {rs.getLong(2), rs.getLong(3)}); }, t, from, to);
        java.util.Map<String, long[]> sold = new java.util.HashMap<>();
        jdbc.query("select i.source, count(distinct o.id), sum(i.quantity), sum(round((i.line_total_minor - i.discount_minor) * coalesce(o.main_rate, 0))) " + scope + " group by i.source",
                rs -> { sold.put(rs.getString(1), new long[] {rs.getLong(2), rs.getLong(3), rs.getLong(4)}); }, t, start, end);
        java.util.Set<String> kinds = new java.util.HashSet<>(shown.keySet());
        kinds.addAll(sold.keySet());
        List<RecommendedSource> bySource = kinds.stream().map(k -> {
            long[] s = sold.getOrDefault(k, new long[3]);
            long[] v = shown.getOrDefault(k, new long[2]);
            return new RecommendedSource(k, s[0], s[1], s[2], v[0], v[1]);
        }).sorted(Comparator.comparingLong(RecommendedSource::revenueMinor).reversed()
                .thenComparing(Comparator.comparingLong(RecommendedSource::views).reversed()).thenComparing(RecommendedSource::source)).toList();
        Long orders = jdbc.queryForObject("select count(distinct o.id) " + scope, Long.class, t, start, end);
        return new Recommended(orders == null ? 0 : orders, bySource.stream().mapToLong(RecommendedSource::units).sum(),
                bySource.stream().mapToLong(RecommendedSource::revenueMinor).sum(), bySource.stream().mapToLong(RecommendedSource::views).sum(),
                bySource.stream().mapToLong(RecommendedSource::clicks).sum(), bySource);
    }

    private static Row row(ResultSet rs, int paceDays) throws SQLException {
        long units = rs.getLong(5);
        Long available = rs.getObject(11, Long.class);
        Long daysOfStock = available == null || units == 0 ? null : (long) Math.floor(available * (double) paceDays / units);
        return new Row(rs.getObject(1, UUID.class), rs.getString(2), rs.getString(3), null, rs.getLong(4), units, rs.getLong(6), rs.getLong(7),
                rs.getLong(8), rs.getLong(9), rs.getLong(10), available, daysOfStock, rs.getLong(12), rs.getLong(13));
    }

    private List<Row> withImages(List<Row> rows) {
        if (rows.isEmpty()) return rows;
        var images = media.list(Products.IMAGE_OWNER, rows.stream().map(Row::productId).distinct().toList());
        List<Row> out = new ArrayList<>(rows.size());
        for (Row r : rows) {
            var list = images.get(r.productId());
            out.add(list == null || list.isEmpty() ? r : new Row(r.productId(), r.name(), r.status(), list.getFirst().urls().get("w400"), r.orders(),
                    r.units(), r.revenueMinor(), r.revenueWithCostMinor(), r.costMinor(), r.returnedUnits(), r.views(), r.available(),
                    r.daysOfStock(), r.stockCostMinor(), r.stockValueMinor()));
        }
        return out;
    }
}
