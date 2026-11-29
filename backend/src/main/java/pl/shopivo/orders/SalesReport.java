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
import pl.shopivo.shared.tenancy.TenantContext;

/** Sales figures for the store overview beyond the daily totals: the best-selling products of a period. */
@Service
public class SalesReport {

    private static final ZoneId ZONE = ZoneId.of("Europe/Warsaw");

    /**
     * A product sold in the period: units, revenue after discounts (gross) and its main photo. {@code productId} is null
     * when the product was deleted since (the name stays as sold).
     */
    public record TopProduct(UUID productId, String name, long quantity, long revenueMinor, String thumbnailUrl) {
    }

    private final JdbcTemplate jdbc;
    private final Media media;

    SalesReport(JdbcTemplate jdbc, Media media) {
        this.jdbc = jdbc;
        this.media = media;
    }

    /** Best sellers of the last {@code days} days (Polish calendar days, today included), by revenue; canceled orders excluded. */
    @Transactional(readOnly = true)
    public List<TopProduct> topProducts(int days, int limit) {
        Timestamp from = Timestamp.from(LocalDate.now(ZONE).minusDays(days - 1L).atStartOfDay(ZONE).toInstant());
        List<TopProduct> rows = new ArrayList<>(jdbc.query("""
                select i.product_id, coalesce(min(p.name), min(i.name)) as name, sum(i.quantity) as qty,
                       sum(i.line_total_minor - i.discount_minor) as revenue
                from order_items i join orders o on o.id = i.order_id
                left join products p on p.id = i.product_id
                where o.tenant_id = ? and o.status <> 'CANCELED' and o.created_at >= ?
                group by i.product_id, case when i.product_id is null then i.name end
                order by revenue desc, qty desc, name
                limit ?
                """, (rs, i) -> new TopProduct(rs.getObject(1, UUID.class), rs.getString(2), rs.getLong(3), rs.getLong(4), null),
                TenantContext.requireTenantId(), from, limit));
        var images = media.list(Products.IMAGE_OWNER, rows.stream().map(TopProduct::productId).filter(java.util.Objects::nonNull).distinct().toList());
        return rows.stream().map(r -> {
            var list = r.productId() == null ? null : images.get(r.productId());
            return list == null || list.isEmpty() ? r : new TopProduct(r.productId(), r.name(), r.quantity(), r.revenueMinor(), list.getFirst().urls().get("w400"));
        }).toList();
    }
}
