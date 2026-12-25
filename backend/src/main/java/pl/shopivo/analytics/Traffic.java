package pl.shopivo.analytics;

import com.github.benmanes.caffeine.cache.Cache;
import com.github.benmanes.caffeine.cache.Caffeine;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import java.util.regex.Pattern;
import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pl.shopivo.analytics.TrafficSource.Source;
import pl.shopivo.catalog.Products;
import pl.shopivo.media.Media;
import pl.shopivo.shared.error.BusinessRuleException;
import pl.shopivo.shared.tenancy.TenantContext;
import pl.shopivo.stores.Stores;

/**
 * Visit counting of the storefront and the „Ruch i konwersja” report. A visitor is the first 16 bytes of
 * SHA-256(daily salt, store, IP, browser); the salt of a day is random and deleted after two days, IP addresses and
 * browser strings are never written anywhere. Visitors are counted per day of the store's time zone.
 */
@Service
public class Traffic {

    /**
     * One beacon of the shop script: a page view ({@code event} "view"), an add to cart ("cart"), or a recommendation
     * shown ("rec_view") or clicked ("rec_click") — then {@code rec} is its kind.
     */
    public record Hit(String event, String type, String path, String referrer, UUID product, Long order, String term, Integer results,
                      String rec) {
    }

    private static final java.util.Set<String> REC_KINDS = java.util.Set.of("SIMILAR", "TOGETHER", "CART", "FOR_YOU", "RECENT");

    private static final Pattern TYPE = Pattern.compile("[a-z_]{1,20}");
    private static final SecureRandom RANDOM = new SecureRandom();
    /** Visit rows are anonymous (their salt is gone after two days); kept 25 months for year-over-year comparisons. */
    static final int KEEP_MONTHS = 25;

    private final JdbcTemplate jdbc;
    private final Stores stores;
    private final Media media;
    private final Cache<LocalDate, byte[]> salts = Caffeine.newBuilder().expireAfterWrite(Duration.ofHours(1)).maximumSize(8).build();

    Traffic(JdbcTemplate jdbc, Stores stores, Media media) {
        this.jdbc = jdbc;
        this.stores = stores;
        this.media = media;
    }

    // ------------------------------------------------------------------------------------------------ counting

    /** Records one beacon in the current tenant. Bots and malformed beacons are ignored. */
    @Transactional
    public void record(Hit hit, String ip, String userAgent, String host) {
        if (hit == null || TrafficSource.isBot(userAgent) || hit.type() == null || !TYPE.matcher(hit.type()).matches()) return;
        if ("rec_view".equals(hit.event()) || "rec_click".equals(hit.event())) {
            recommendation(hit.rec(), "rec_click".equals(hit.event()));
            return;
        }
        boolean view = "view".equals(hit.event());
        boolean cart = "cart".equals(hit.event());
        if (!view && !cart) return;
        UUID tenant = TenantContext.requireTenantId();
        LocalDate day = LocalDate.now(zone());
        byte[] visitor = visitor(day, tenant, ip, userAgent);
        String landing = path(hit.path());
        Source src = TrafficSource.classify(hit.path(), hit.referrer(), host);
        String device = TrafficSource.device(userAgent).name();
        String type = hit.type();
        jdbc.update("""
                insert into store_visitors (tenant_id, day, visitor, source, source_name, campaign, landing, device, pages,
                                            saw_product, added_cart, began_checkout)
                values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                on conflict (tenant_id, day, visitor) do update set
                    pages = store_visitors.pages + excluded.pages,
                    saw_product = store_visitors.saw_product or excluded.saw_product,
                    added_cart = store_visitors.added_cart or excluded.added_cart,
                    began_checkout = store_visitors.began_checkout or excluded.began_checkout,
                    last_at = now()
                """, tenant, day, visitor, src.kind().name(), src.name(), src.campaign(), landing, device, view ? 1 : 0,
                view && "product".equals(type), cart, view && "checkout".equals(type));
        if (hit.product() != null && ((view && "product".equals(type)) || cart)) {
            jdbc.update("""
                    insert into store_product_views (tenant_id, day, product_id, views, adds)
                    select ?, ?, ?, ?, ? where exists (select 1 from products where id = ? and tenant_id = ?)
                    on conflict (tenant_id, day, product_id) do update set
                        views = store_product_views.views + excluded.views, adds = store_product_views.adds + excluded.adds
                    """, tenant, day, hit.product(), view ? 1 : 0, cart ? 1 : 0, hit.product(), tenant);
        }
        String term = term(hit.term());
        if (view && "catalog".equals(type) && term != null) {
            jdbc.update("""
                    insert into store_searches (tenant_id, day, term, searches, zero_results) values (?, ?, ?, 1, ?)
                    on conflict (tenant_id, day, term) do update set
                        searches = store_searches.searches + 1, zero_results = store_searches.zero_results + excluded.zero_results
                    """, tenant, day, term, hit.results() != null && hit.results() == 0 ? 1 : 0);
        }
        if (view && "order".equals(type) && hit.order() != null) attribute(tenant, day, visitor, hit.order());
    }

    /** One recommendation block shown (once per kind and page) or one click on a product in it. */
    private void recommendation(String kind, boolean click) {
        if (kind == null || !REC_KINDS.contains(kind)) return;
        jdbc.update("""
                insert into store_rec_stats (tenant_id, day, source, views, clicks) values (?, ?, ?, ?, ?)
                on conflict (tenant_id, day, source) do update set
                    views = store_rec_stats.views + excluded.views, clicks = store_rec_stats.clicks + excluded.clicks
                """, TenantContext.requireTenantId(), LocalDate.now(zone()), kind, click ? 0 : 1, click ? 1 : 0);
    }

    /** The order just placed (shown on its confirmation page) gets the source of this visit; once per order. */
    private void attribute(UUID tenant, LocalDate day, byte[] visitor, long number) {
        List<UUID> ids = jdbc.queryForList("""
                select id from orders where tenant_id = ? and number = ? and source = 'STOREFRONT' and created_at > now() - interval '3 hours'
                """, UUID.class, tenant, number);
        if (ids.isEmpty()) return;
        int added = jdbc.update("""
                insert into store_visit_orders (order_id, tenant_id, day, source, source_name, campaign, device)
                select ?, tenant_id, day, source, source_name, campaign, device from store_visitors
                where tenant_id = ? and day = ? and visitor = ?
                on conflict (order_id) do nothing
                """, ids.getFirst(), tenant, day, visitor);
        if (added > 0) {
            jdbc.update("update store_visitors set ordered = true where tenant_id = ? and day = ? and visitor = ?", tenant, day, visitor);
        }
    }

    private byte[] visitor(LocalDate day, UUID tenant, String ip, String userAgent) {
        try {
            MessageDigest sha = MessageDigest.getInstance("SHA-256");
            sha.update(salt(day));
            sha.update(tenant.toString().getBytes(StandardCharsets.UTF_8));
            sha.update((Objects.toString(ip, "") + "\n" + Objects.toString(userAgent, "")).getBytes(StandardCharsets.UTF_8));
            return Arrays.copyOf(sha.digest(), 16);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    private byte[] salt(LocalDate day) {
        return salts.get(day, d -> {
            byte[] fresh = new byte[32];
            RANDOM.nextBytes(fresh);
            jdbc.update("insert into visit_salts (day, salt) values (?, ?) on conflict (day) do nothing", d, fresh);
            return jdbc.queryForObject("select salt from visit_salts where day = ?", byte[].class, d);
        });
    }

    /** Deletes the salts of past days (visits can no longer be linked to anyone) and visit data older than 25 months. */
    @Scheduled(cron = "${shopivo.analytics.cleanup-cron:0 17 3 * * *}")
    @SchedulerLock(name = "analytics.cleanup", lockAtMostFor = "PT20M")
    public void cleanup() {
        TenantContext.runAsSystem(() -> {
            jdbc.update("delete from visit_salts where day < current_date - 1");
            LocalDate before = LocalDate.now().minusMonths(KEEP_MONTHS);
            jdbc.update("delete from store_visitors where day < ?", before);
            jdbc.update("delete from store_product_views where day < ?", before);
            jdbc.update("delete from store_searches where day < ?", before);
            jdbc.update("delete from store_rec_stats where day < ?", before);
        });
        salts.invalidateAll();
    }

    static String path(String url) {
        if (url == null || url.isBlank()) return "/";
        String p = url.trim();
        int cut = p.indexOf('?');
        if (cut >= 0) p = p.substring(0, cut);
        cut = p.indexOf('#');
        if (cut >= 0) p = p.substring(0, cut);
        if (!p.startsWith("/")) {
            String h = TrafficSource.host(p);
            if (h == null) return "/";
            int slash = p.indexOf('/', p.indexOf("//") + 2);
            p = slash < 0 ? "/" : p.substring(slash);
        }
        p = p.replaceAll("[\\p{Cntrl}]", "");
        return p.length() > 300 ? p.substring(0, 300) : p;
    }

    static String term(String raw) {
        if (raw == null) return null;
        String t = raw.replaceAll("[\\p{Cntrl}]", " ").trim().replaceAll("\\s+", " ").toLowerCase(Locale.forLanguageTag("pl"));
        if (t.isEmpty()) return null;
        return t.length() > 100 ? t.substring(0, 100) : t;
    }

    private ZoneId zone() {
        return ZoneId.of(stores.current().timezone());
    }

    // ------------------------------------------------------------------------------------------------ report

    public record Totals(long visitors, long pageViews, long productViewers, long cartAdders, long checkouts, long buyers, long orders,
            long revenueMinor) {
    }

    public record Day(LocalDate day, long visitors, long pageViews, long orders) {
    }

    /** One row of a breakdown: visitors and what they ordered (orders and revenue without canceled orders). */
    public record Row(String key, String name, long visitors, long buyers, long orders, long revenueMinor) {
    }

    public record ProductRow(UUID productId, String name, String thumbnailUrl, long views, long adds, long unitsSold) {
    }

    public record Search(String term, long searches, long zeroResults) {
    }

    public record Report(Totals totals, List<Day> daily, List<Row> sources, List<Row> sourceNames, List<Row> campaigns, List<Row> devices,
            List<Row> landings, List<ProductRow> products, List<Search> searches, List<Search> missing, LocalDate firstDay) {
    }

    /** The longest period one request may cover (two years, like the sales reports). */
    static final int MAX_DAYS = 731;

    @Transactional(readOnly = true)
    public Totals totals(LocalDate from, LocalDate to) {
        check(from, to);
        UUID t = TenantContext.requireTenantId();
        Totals visits = jdbc.queryForObject("""
                select count(*), coalesce(sum(pages), 0), count(*) filter (where saw_product), count(*) filter (where added_cart),
                       count(*) filter (where began_checkout), count(*) filter (where ordered)
                from store_visitors where tenant_id = ? and day between ? and ?
                """, (rs, i) -> new Totals(rs.getLong(1), rs.getLong(2), rs.getLong(3), rs.getLong(4), rs.getLong(5), rs.getLong(6), 0, 0),
                t, from, to);
        long[] orders = jdbc.queryForObject("""
                select count(*), coalesce(sum(round((o.total_minor) * coalesce(o.main_rate, 0))), 0) from store_visit_orders v join orders o on o.id = v.order_id
                where v.tenant_id = ? and v.day between ? and ? and o.status <> 'CANCELED'
                """, (rs, i) -> new long[] {rs.getLong(1), rs.getLong(2)}, t, from, to);
        return new Totals(visits.visitors(), visits.pageViews(), visits.productViewers(), visits.cartAdders(), visits.checkouts(),
                visits.buyers(), orders[0], orders[1]);
    }

    @Transactional(readOnly = true)
    public Report report(LocalDate from, LocalDate to) {
        Totals totals = totals(from, to);
        UUID t = TenantContext.requireTenantId();
        Map<LocalDate, long[]> days = new java.util.TreeMap<>();
        for (LocalDate d = from; !d.isAfter(to); d = d.plusDays(1)) days.put(d, new long[3]);
        jdbc.query("select day, count(*), coalesce(sum(pages), 0) from store_visitors where tenant_id = ? and day between ? and ? group by day",
                rs -> { long[] a = days.get(rs.getObject(1, LocalDate.class)); if (a != null) { a[0] = rs.getLong(2); a[1] = rs.getLong(3); } }, t, from, to);
        jdbc.query("""
                select v.day, count(*) from store_visit_orders v join orders o on o.id = v.order_id
                where v.tenant_id = ? and v.day between ? and ? and o.status <> 'CANCELED' group by v.day
                """, rs -> { long[] a = days.get(rs.getObject(1, LocalDate.class)); if (a != null) a[2] = rs.getLong(2); }, t, from, to);
        List<Day> daily = days.entrySet().stream().map(e -> new Day(e.getKey(), e.getValue()[0], e.getValue()[1], e.getValue()[2])).toList();
        LocalDate first = jdbc.queryForObject("select min(day) from store_visitors where tenant_id = ?", LocalDate.class, t);
        return new Report(totals, daily, breakdown("source", "null", from, to, 10), breakdown("source", "source_name", from, to, 12),
                breakdown("campaign", "null", from, to, 10), breakdown("device", "null", from, to, 3), breakdown("landing", "null", from, to, 10),
                products(from, to), searches(from, to, false), searches(from, to, true), first);
    }

    /** Visitors grouped by one column (and an optional second one shown as the name), with the orders they placed. */
    private List<Row> breakdown(String key, String name, LocalDate from, LocalDate to, int limit) {
        UUID t = TenantContext.requireTenantId();
        String notNull = key.equals("campaign") ? " and campaign is not null" : name.equals("source_name") ? " and source_name is not null" : "";
        String orderJoinKey = key.equals("landing") ? null : key;
        String visits = """
                select %1$s as k, %2$s as n, count(*) as visitors, count(*) filter (where ordered) as buyers
                from store_visitors where tenant_id = ? and day between ? and ?%3$s group by 1, 2
                """.formatted(key, name, notNull);
        String sql;
        Object[] args;
        if (orderJoinKey == null) {
            sql = "select k, n, visitors, buyers, 0, 0 from (" + visits + ") s order by visitors desc, k limit ?";
            args = new Object[] {t, from, to, limit};
        } else {
            sql = """
                    select s.k, s.n, s.visitors, s.buyers, coalesce(o.orders, 0), coalesce(o.revenue, 0) from (%s) s
                    left join (select v.%s as k, %s as n, count(*) as orders, sum(round((o.total_minor) * coalesce(o.main_rate, 0))) as revenue
                               from store_visit_orders v join orders o on o.id = v.order_id
                               where v.tenant_id = ? and v.day between ? and ? and o.status <> 'CANCELED' group by 1, 2) o
                      on o.k = s.k and o.n is not distinct from s.n
                    order by s.visitors desc, coalesce(o.revenue, 0) desc, s.k limit ?
                    """.formatted(visits, orderJoinKey, name.equals("null") ? "null" : "v." + name);
            args = new Object[] {t, from, to, t, from, to, limit};
        }
        return jdbc.query(sql, (rs, i) -> new Row(rs.getString(1), rs.getString(2), rs.getLong(3), rs.getLong(4), rs.getLong(5), rs.getLong(6)), args);
    }

    private List<ProductRow> products(LocalDate from, LocalDate to) {
        UUID t = TenantContext.requireTenantId();
        ZoneId zone = zone();
        Timestamp start = Timestamp.from(from.atStartOfDay(zone).toInstant());
        Timestamp end = Timestamp.from(to.plusDays(1).atStartOfDay(zone).toInstant());
        List<ProductRow> rows = jdbc.query("""
                select v.product_id, p.name, sum(v.views), sum(v.adds),
                       coalesce((select sum(i.quantity) from order_items i join orders o on o.id = i.order_id
                                 where i.product_id = v.product_id and o.tenant_id = ? and o.status <> 'CANCELED'
                                   and o.created_at >= ? and o.created_at < ?), 0)
                from store_product_views v join products p on p.id = v.product_id
                where v.tenant_id = ? and v.day between ? and ?
                group by v.product_id, p.name order by sum(v.views) desc, sum(v.adds) desc, p.name limit 20
                """, (rs, i) -> new ProductRow(rs.getObject(1, UUID.class), rs.getString(2), null, rs.getLong(3), rs.getLong(4), rs.getLong(5)),
                t, start, end, t, from, to);
        if (rows.isEmpty()) return rows;
        var images = media.list(Products.IMAGE_OWNER, rows.stream().map(ProductRow::productId).toList());
        List<ProductRow> out = new ArrayList<>(rows.size());
        for (ProductRow r : rows) {
            var list = images.get(r.productId());
            out.add(list == null || list.isEmpty() ? r : new ProductRow(r.productId(), r.name(), list.getFirst().urls().get("w400"), r.views(), r.adds(), r.unitsSold()));
        }
        return out;
    }

    private List<Search> searches(LocalDate from, LocalDate to, boolean missingOnly) {
        return jdbc.query("""
                select term, sum(searches), sum(zero_results) from store_searches where tenant_id = ? and day between ? and ?
                group by term %s order by %s desc, term limit 15
                """.formatted(missingOnly ? "having sum(zero_results) > 0" : "", missingOnly ? "sum(zero_results)" : "sum(searches)"),
                (rs, i) -> new Search(rs.getString(1), rs.getLong(2), rs.getLong(3)), TenantContext.requireTenantId(), from, to);
    }

    private static void check(LocalDate from, LocalDate to) {
        if (from == null || to == null || to.isBefore(from)) {
            throw new BusinessRuleException("INVALID_PERIOD", "Wybierz poprawny okres (początek przed końcem).");
        }
        if (ChronoUnit.DAYS.between(from, to) + 1 > MAX_DAYS) {
            throw new BusinessRuleException("PERIOD_TOO_LONG", "Okres może mieć najwyżej dwa lata.");
        }
    }

    public ZoneId storeZone() {
        return zone();
    }
}
