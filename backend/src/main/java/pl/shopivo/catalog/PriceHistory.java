package pl.shopivo.catalog;

import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import pl.shopivo.shared.persistence.UuidV7;
import pl.shopivo.shared.tenancy.TenantContext;

/**
 * Price history of variants for the Omnibus directive (art. 6a ustawy o informowaniu o cenach): when a price is
 * reduced the store must show the lowest price applied during the 30 days before the reduction.
 */
@Component
public class PriceHistory {

    static final Duration WINDOW = Duration.ofDays(30);

    private final JdbcTemplate jdbc;

    PriceHistory(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** Records a new price (closes the previous period). No-op when the price did not change. Main currency. */
    @Transactional
    public void record(UUID variantId, long priceMinor, Instant at) {
        record(variantId, null, priceMinor, at);
    }

    /** Same for a price in an extra currency ({@code currency} null = the main one); each currency has its own history. */
    @Transactional
    public void record(UUID variantId, String currency, long priceMinor, Instant at) {
        UUID tenant = TenantContext.requireTenantId();
        Long current = jdbc.query("select price_minor from variant_price_history where tenant_id = ? and variant_id = ? "
                        + "and currency is not distinct from ? and valid_to is null",
                (rs, i) -> rs.getLong(1), tenant, variantId, currency).stream().findFirst().orElse(null);
        if (current != null && current == priceMinor) return;
        Timestamp ts = Timestamp.from(at);
        jdbc.update("update variant_price_history set valid_to = ? where tenant_id = ? and variant_id = ? and currency is not distinct from ? "
                + "and valid_to is null", ts, tenant, variantId, currency);
        jdbc.update("insert into variant_price_history (id, tenant_id, variant_id, currency, price_minor, valid_from) values (?, ?, ?, ?, ?, ?)",
                UuidV7.generate(), tenant, variantId, currency, priceMinor, ts);
    }

    /** Ends the history of an extra-currency price the merchant removed (the variant is no longer sold in it). */
    @Transactional
    public void close(UUID variantId, String currency, Instant at) {
        jdbc.update("update variant_price_history set valid_to = ? where tenant_id = ? and variant_id = ? and currency = ? and valid_to is null",
                Timestamp.from(at), TenantContext.requireTenantId(), variantId, currency);
    }

    /**
     * Lowest price during the 30 days before the current price took effect (the "previous price" Omnibus refers to).
     * The current price is the variant's own price or, during a timed promotion, the promotional one (then the reduction
     * started with the promotion). Prices of other promotions that applied in those 30 days count too. If the variant
     * had no other price in that window, its base price is returned.
     */
    @Transactional(readOnly = true)
    public Map<UUID, Long> lowestBeforeCurrent(List<UUID> variantIds) {
        Map<UUID, Long> result = new HashMap<>();
        if (variantIds.isEmpty()) return result;
        jdbc.query("""
                with cur as (
                    select vp.variant_id, vp.product_id, vp.tenant_id, vp.promotion_id, h.price_minor as base, h.currency as hcur,
                           (vp.currency <> pv.currency) as foreign_currency,
                           coalesce(vp.promotion_starts_at, h.valid_from) as since,
                           coalesce(vp.promotion_starts_at, h.valid_from) - make_interval(days => ?) as window_from
                    from variant_prices vp
                    join product_variants pv on pv.id = vp.variant_id
                    join variant_price_history h on h.tenant_id = vp.tenant_id and h.variant_id = vp.variant_id and h.valid_to is null
                         and h.currency is not distinct from (case when vp.currency = pv.currency then null else vp.currency end)
                    where vp.tenant_id = ? and vp.variant_id = any(?))
                select cur.variant_id, coalesce(least(
                    (select min(h.price_minor) from variant_price_history h
                       where h.tenant_id = cur.tenant_id and h.variant_id = cur.variant_id and h.currency is not distinct from cur.hcur
                         and h.valid_from < cur.since and coalesce(h.valid_to, 'infinity') > cur.window_from),
                    (select min(promotion_price(q.discount_type, promotion_value(q.id, q.scope, q.discount_value, cur.product_id), h.price_minor))
                       from promotions q
                       join variant_price_history h on h.tenant_id = q.tenant_id and h.variant_id = cur.variant_id
                            and h.currency is not distinct from cur.hcur
                       where q.tenant_id = cur.tenant_id and q.id is distinct from cur.promotion_id
                         and (not cur.foreign_currency or q.discount_type = 'PERCENT')
                         and q.starts_at < cur.since and q.ends_at > cur.window_from and q.starts_at <= now()
                         and h.valid_from < least(q.ends_at, cur.since) and coalesce(h.valid_to, 'infinity') > greatest(q.starts_at, cur.window_from)
                         and promotion_covers(q.id, q.scope, cur.product_id))), cur.base) as lowest
                from cur
                """, rs -> {
                    result.put(rs.getObject(1, UUID.class), rs.getLong(2));
                }, (int) WINDOW.toDays(), TenantContext.requireTenantId(), variantIds.toArray(UUID[]::new));
        return result;
    }
}
