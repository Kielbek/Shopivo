package pl.shopivo.analytics;

import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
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
 * Statystyki → Marketing: what the store's own marketing brought in a period — discount codes, timed promotions,
 * newsletter (sign-ups and campaigns) and reminders of abandoned carts. Canceled orders are left out everywhere.
 * <ul>
 * <li>Codes: orders placed in the period with the code, their value and the discount they got.</li>
 * <li>Promotions: sales of the products a promotion covers, while it ran (within the period). Orders do not record the
 * promotion itself, so this is the sale of the covered products in its window, not proof that the promotion caused it.</li>
 * <li>Campaigns: campaigns sent in the period; orders by a clicking address within {@link #ATTRIBUTION_DAYS} days of the
 * first click (the same rule as in Marketing → Newsletter).</li>
 * <li>Carts: reminders sent in the period, and orders placed in the period from a cart restored by the reminder link.</li>
 * </ul>
 */
@Service
public class MarketingStats {

    static final int ATTRIBUTION_DAYS = 7;
    static final int MAX_DAYS = 731;

    private final JdbcTemplate jdbc;
    private final Stores stores;

    MarketingStats(JdbcTemplate jdbc, Stores stores) {
        this.jdbc = jdbc;
        this.stores = stores;
    }

    /**
     * Totals of the period. {@code orders}/{@code revenueMinor}: all orders (for shares). Codes: {@code codeOrders},
     * {@code codeRevenueMinor}, {@code discountsMinor} (all discounts of the period's orders: codes and cart discounts).
     * Newsletter: {@code subscribers} confirmed right now, {@code subscribed}/{@code unsubscribed} in the period,
     * {@code campaigns} sent, {@code emailsSent}, {@code clickers}, {@code campaignOrders}/{@code campaignRevenueMinor}.
     * Carts: {@code remindersSent}, {@code recoveredOrders}/{@code recoveredRevenueMinor}; {@code cartRecoveryOn}: the
     * reminders are switched on now.
     */
    public record Totals(long orders, long revenueMinor, long codeOrders, long codeRevenueMinor, long discountsMinor, long subscribers,
            long subscribed, long unsubscribed, long campaigns, long emailsSent, long clickers, long campaignOrders, long campaignRevenueMinor,
            long remindersSent, long recoveredOrders, long recoveredRevenueMinor, boolean cartRecoveryOn) {
    }

    /** A discount code used in the period. {@code newCustomers}: orders that were the customer's first in the store. */
    public record Code(UUID id, String code, String kind, boolean active, long orders, long revenueMinor, long discountMinor, long newCustomers) {
    }

    /** A promotion that ran during the period, with the sale of its products while it ran. */
    public record Promotion(UUID id, String name, String discountType, long discountValue, Instant startsAt, Instant endsAt, long orders,
            long units, long revenueMinor) {
    }

    public record Campaign(UUID id, String subject, Instant sentAt, long sent, long clickers, long orders, long revenueMinor) {
    }

    public record Day(LocalDate day, long subscribed, long unsubscribed) {
    }

    public record Report(Totals totals, List<Code> codes, List<Promotion> promotions, List<Campaign> campaigns, List<Day> newsletter) {
    }

    private record Range(UUID tenant, Timestamp start, Timestamp end, LocalDate from, LocalDate to, String zone) {
    }

    public ZoneId zone() {
        return ZoneId.of(stores.current().timezone());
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

    @Transactional(readOnly = true)
    public Totals totals(LocalDate from, LocalDate to) {
        return totals(range(from, to), campaigns(range(from, to)));
    }

    @Transactional(readOnly = true)
    public Report report(LocalDate from, LocalDate to) {
        Range r = range(from, to);
        List<Campaign> campaigns = campaigns(r);
        return new Report(totals(r, campaigns), codes(r), promotions(r), campaigns, newsletter(r));
    }

    private Totals totals(Range r, List<Campaign> campaigns) {
        long[] o = jdbc.queryForObject("""
                select count(*), coalesce(sum(round((total_minor) * coalesce(main_rate, 0))), 0), count(*) filter (where discount_code_id is not null or discount_code is not null),
                       coalesce(sum(round((total_minor) * coalesce(main_rate, 0))) filter (where discount_code_id is not null or discount_code is not null), 0), coalesce(sum(round((discount_minor) * coalesce(main_rate, 0))), 0)
                from orders where tenant_id = ? and status <> 'CANCELED' and created_at >= ? and created_at < ?
                """, (rs, i) -> new long[] {rs.getLong(1), rs.getLong(2), rs.getLong(3), rs.getLong(4), rs.getLong(5)}, r.tenant(), r.start(), r.end());
        long[] n = jdbc.queryForObject("""
                select count(*) filter (where status = 'CONFIRMED'),
                       count(*) filter (where confirmed_at >= ? and confirmed_at < ?),
                       count(*) filter (where status = 'UNSUBSCRIBED' and unsubscribed_at >= ? and unsubscribed_at < ?)
                from newsletter_subscribers where tenant_id = ?
                """, (rs, i) -> new long[] {rs.getLong(1), rs.getLong(2), rs.getLong(3)}, r.start(), r.end(), r.start(), r.end(), r.tenant());
        long[] c = jdbc.queryForObject("""
                select (select count(*) from carts where tenant_id = ? and reminder_sent_at >= ? and reminder_sent_at < ? and recovery_token_hash is not null),
                       count(distinct o.id), coalesce(sum(round((o.total_minor) * coalesce(o.main_rate, 0))), 0)
                from carts k join orders o on o.id = k.order_id
                where k.tenant_id = ? and k.recovered_from is not null and k.status = 'CONVERTED' and o.status <> 'CANCELED'
                  and o.created_at >= ? and o.created_at < ?
                """, (rs, i) -> new long[] {rs.getLong(1), rs.getLong(2), rs.getLong(3)}, r.tenant(), r.start(), r.end(), r.tenant(), r.start(), r.end());
        Boolean on = jdbc.query("select enabled from cart_recovery_settings where tenant_id = ?", (rs, i) -> rs.getBoolean(1), r.tenant())
                .stream().findFirst().orElse(false);
        long sent = 0, clickers = 0, orders = 0, revenue = 0;
        for (Campaign x : campaigns) {
            sent += x.sent();
            clickers += x.clickers();
            orders += x.orders();
            revenue += x.revenueMinor();
        }
        return new Totals(o[0], o[1], o[2], o[3], o[4], n[0], n[1], n[2], campaigns.size(), sent, clickers, orders, revenue, c[0], c[1], c[2], on);
    }

    private List<Code> codes(Range r) {
        return jdbc.query("""
                with firsts as (select lower(email) as k, min(created_at) as first_at from orders
                                where tenant_id = ? and status <> 'CANCELED' and created_at < ? group by 1)
                , u as (select o.total_minor, o.discount_minor, o.main_rate, o.created_at = f.first_at as first_order, d.kind,
                               -- personal codes of the automatic e-mails count as one row per automation
                               case when d.issued_by is null then d.id end as id,
                               case d.issued_by when 'WELCOME' then 'Kody powitalne (automatyczne)' when 'WINBACK' then 'Kody powrotne (automatyczne)'
                                    else coalesce(d.code, upper(o.discount_code)) end as code,
                               coalesce(d.active, false) or d.issued_by is not null as active
                        from orders o left join discount_codes d on d.id = o.discount_code_id join firsts f on f.k = lower(o.email)
                        where o.tenant_id = ? and o.status <> 'CANCELED' and o.created_at >= ? and o.created_at < ?
                          and (o.discount_code_id is not null or o.discount_code is not null))
                select id, code, kind, bool_or(active), count(*), sum(round((total_minor) * coalesce(main_rate, 0))), sum(round((discount_minor) * coalesce(main_rate, 0))), count(*) filter (where first_order)
                from u group by id, code, kind
                order by 6 desc, 5 desc, 2 limit 30
                """, (rs, i) -> new Code(rs.getObject(1, UUID.class), rs.getString(2), rs.getString(3), rs.getBoolean(4), rs.getLong(5), rs.getLong(6),
                rs.getLong(7), rs.getLong(8)), r.tenant(), r.end(), r.tenant(), r.start(), r.end());
    }

    private List<Promotion> promotions(Range r) {
        return jdbc.query("""
                select q.id, q.name, q.discount_type, q.discount_value, q.starts_at, q.ends_at,
                       count(distinct i.order_id), coalesce(sum(i.quantity), 0), coalesce(sum(round((i.line_total_minor - i.discount_minor) * coalesce(o.main_rate, 0))), 0)
                from promotions q
                left join orders o on o.tenant_id = q.tenant_id and o.status <> 'CANCELED'
                     and o.created_at >= greatest(q.starts_at, ?) and o.created_at < least(q.ends_at, ?)
                left join order_items i on i.order_id = o.id and i.product_id is not null and promotion_covers(q.id, q.scope, i.product_id)
                where q.tenant_id = ? and q.starts_at < ? and q.ends_at > ?
                group by q.id order by 9 desc, q.starts_at desc limit 30
                """, (rs, i) -> new Promotion(rs.getObject(1, UUID.class), rs.getString(2), rs.getString(3), rs.getLong(4),
                rs.getTimestamp(5).toInstant(), rs.getTimestamp(6).toInstant(), rs.getLong(7), rs.getLong(8), rs.getLong(9)),
                r.start(), r.end(), r.tenant(), r.end(), r.start());
    }

    private List<Campaign> campaigns(Range r) {
        return jdbc.query("""
                with c as (select id, subject, sent_at, sent_count from newsletter_campaigns
                           where tenant_id = ? and status = 'SENT' and sent_at >= ? and sent_at < ?),
                firsts as (select k.campaign_id, lower(d.email) as email, min(k.first_at) as at from newsletter_clicks k
                           join newsletter_deliveries d on d.campaign_id = k.campaign_id and d.subscriber_id = k.subscriber_id
                           where k.tenant_id = ? and k.campaign_id in (select id from c) group by 1, 2),
                att as (select f.campaign_id, count(distinct o.id) as orders, coalesce(sum(round((o.total_minor) * coalesce(o.main_rate, 0))), 0) as revenue from firsts f
                        join orders o on o.tenant_id = ? and lower(o.email) = f.email and o.status <> 'CANCELED'
                             and o.created_at >= f.at and o.created_at < f.at + make_interval(days => ?)
                        group by 1)
                select c.id, c.subject, c.sent_at, c.sent_count, (select count(*) from firsts f where f.campaign_id = c.id),
                       coalesce(a.orders, 0), coalesce(a.revenue, 0)
                from c left join att a on a.campaign_id = c.id order by c.sent_at desc
                """, (rs, i) -> new Campaign(rs.getObject(1, UUID.class), rs.getString(2), rs.getTimestamp(3).toInstant(), rs.getLong(4), rs.getLong(5),
                rs.getLong(6), rs.getLong(7)), r.tenant(), r.start(), r.end(), r.tenant(), r.tenant(), ATTRIBUTION_DAYS);
    }

    private List<Day> newsletter(Range r) {
        Map<LocalDate, long[]> days = new TreeMap<>();
        for (LocalDate d = r.from(); !d.isAfter(r.to()); d = d.plusDays(1)) days.put(d, new long[2]);
        jdbc.query("""
                select (confirmed_at at time zone cast(? as text))::date, 0 from newsletter_subscribers
                where tenant_id = ? and confirmed_at >= ? and confirmed_at < ?
                union all
                select (unsubscribed_at at time zone cast(? as text))::date, 1 from newsletter_subscribers
                where tenant_id = ? and status = 'UNSUBSCRIBED' and unsubscribed_at >= ? and unsubscribed_at < ?
                """, rs -> {
                    long[] v = days.get(rs.getObject(1, LocalDate.class));
                    if (v != null) v[rs.getInt(2)]++;
                }, r.zone(), r.tenant(), r.start(), r.end(), r.zone(), r.tenant(), r.start(), r.end());
        return days.entrySet().stream().map(e -> new Day(e.getKey(), e.getValue()[0], e.getValue()[1])).toList();
    }
}
