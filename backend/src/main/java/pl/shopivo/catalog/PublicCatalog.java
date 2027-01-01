package pl.shopivo.catalog;

import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pl.shopivo.media.Media;
import pl.shopivo.shared.error.NotFoundException;
import pl.shopivo.shared.tenancy.TenantContext;
import pl.shopivo.stores.Stores;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

/**
 * Read model of the catalogue for customers: only ACTIVE products and visible categories, gross prices, Omnibus
 * reference price, availability as flags (exact stock levels are not disclosed to the public).
 */
@Service
public class PublicCatalog {

    private final JdbcTemplate jdbc;
    private final Media media;
    private final Stores stores;
    private final PriceHistory prices;
    private final JsonMapper json;
    private final pl.shopivo.stores.StorePreferences preferences;

    private final Bundles bundles;

    PublicCatalog(JdbcTemplate jdbc, Media media, Stores stores, PriceHistory prices, JsonMapper json,
            pl.shopivo.stores.StorePreferences preferences, Bundles bundles) {
        this.preferences = preferences;
        this.bundles = bundles;
        this.jdbc = jdbc;
        this.media = media;
        this.stores = stores;
        this.prices = prices;
        this.json = json;
    }

    public record PublicCategory(UUID id, UUID parentId, String name, String slug, String description, int depth,
            String seoTitle, String seoDescription, Map<String, String> image, boolean hasProducts) {
    }

    public record Crumb(String name, String slug) {
    }

    public record ProductCard(UUID id, String slug, String name, String brand, long priceMinor, long maxPriceMinor,
            Long compareAtMinor, Long lowestPrice30dMinor, String currency, boolean available, String imageUrl, String imageAlt,
            String imageColor, String summary, Instant releaseAt, String hoverImageUrl, boolean isNew, Integer stockLeft, Double rating,
            Integer reviewCount) {

        /** Cards without review stars (rating, reviewCount: approved reviews, only when the store shows them on cards). */
        public ProductCard(UUID id, String slug, String name, String brand, long priceMinor, long maxPriceMinor, Long compareAtMinor,
                Long lowestPrice30dMinor, String currency, boolean available, String imageUrl, String imageAlt, String imageColor, String summary,
                Instant releaseAt, String hoverImageUrl, boolean isNew, Integer stockLeft) {
            this(id, slug, name, brand, priceMinor, maxPriceMinor, compareAtMinor, lowestPrice30dMinor, currency, available, imageUrl, imageAlt,
                    imageColor, summary, releaseAt, hoverImageUrl, isNew, stockLeft, null, null);
        }

        /** Cards without the store's labels ("Nowość", "Ostatnie sztuki"). */
        public ProductCard(UUID id, String slug, String name, String brand, long priceMinor, long maxPriceMinor, Long compareAtMinor,
                Long lowestPrice30dMinor, String currency, boolean available, String imageUrl, String imageAlt, String imageColor, String summary,
                Instant releaseAt, String hoverImageUrl) {
            this(id, slug, name, brand, priceMinor, maxPriceMinor, compareAtMinor, lowestPrice30dMinor, currency, available, imageUrl, imageAlt,
                    imageColor, summary, releaseAt, hoverImageUrl, false, null);
        }

        /** Cards without a second photo (templates swap to it on hover). */
        public ProductCard(UUID id, String slug, String name, String brand, long priceMinor, long maxPriceMinor, Long compareAtMinor,
                Long lowestPrice30dMinor, String currency, boolean available, String imageUrl, String imageAlt, String imageColor, String summary,
                Instant releaseAt) {
            this(id, slug, name, brand, priceMinor, maxPriceMinor, compareAtMinor, lowestPrice30dMinor, currency, available, imageUrl, imageAlt,
                    imageColor, summary, releaseAt, null);
        }

        /** Cards built elsewhere (no drop). */
        public ProductCard(UUID id, String slug, String name, String brand, long priceMinor, long maxPriceMinor, Long compareAtMinor,
                Long lowestPrice30dMinor, String currency, boolean available, String imageUrl, String imageAlt, String imageColor, String summary) {
            this(id, slug, name, brand, priceMinor, maxPriceMinor, compareAtMinor, lowestPrice30dMinor, currency, available, imageUrl, imageAlt,
                    imageColor, summary, null, null);
        }
    }

    /** Products not released yet are visible only as announcements (release_preview); hidden ones appear at their release. */
    static final String VISIBLE = "(p.release_at is null or p.release_at <= now() or p.release_preview)";

    public record PublicVariant(UUID id, Map<String, String> optionValues, String title, String sku, long priceMinor,
            Long compareAtMinor, Long lowestPrice30dMinor, boolean available, boolean lowStock, Integer stockLeft) {

        public PublicVariant(UUID id, Map<String, String> optionValues, String title, String sku, long priceMinor, Long compareAtMinor,
                Long lowestPrice30dMinor, boolean available, boolean lowStock) {
            this(id, optionValues, title, sku, priceMinor, compareAtMinor, lowestPrice30dMinor, available, lowStock, null);
        }
    }

    public record PublicProduct(UUID id, String slug, String name, String description, String brand, ProductType type,
            int vatRateBps, String currency, List<CatalogViews.OptionView> options, List<PublicVariant> variants,
            List<Media.ImageView> images, List<Crumb> breadcrumbs, String seoTitle, String seoDescription, Instant updatedAt,
            Instant releaseAt, PublicPromotion promotion, Integer soldRecently, List<Bundles.PublicItem> bundle) {

        public PublicProduct(UUID id, String slug, String name, String description, String brand, ProductType type,
                int vatRateBps, String currency, List<CatalogViews.OptionView> options, List<PublicVariant> variants,
                List<Media.ImageView> images, List<Crumb> breadcrumbs, String seoTitle, String seoDescription, Instant updatedAt,
                Instant releaseAt, PublicPromotion promotion, Integer soldRecently) {
            this(id, slug, name, description, brand, type, vatRateBps, currency, options, variants, images, breadcrumbs, seoTitle,
                    seoDescription, updatedAt, releaseAt, promotion, soldRecently, List.of());
        }

        public PublicProduct(UUID id, String slug, String name, String description, String brand, ProductType type,
                int vatRateBps, String currency, List<CatalogViews.OptionView> options, List<PublicVariant> variants,
                List<Media.ImageView> images, List<Crumb> breadcrumbs, String seoTitle, String seoDescription, Instant updatedAt,
                Instant releaseAt, PublicPromotion promotion) {
            this(id, slug, name, description, brand, type, vatRateBps, currency, options, variants, images, breadcrumbs, seoTitle,
                    seoDescription, updatedAt, releaseAt, promotion, null, List.of());
        }
    }

    /** A timed promotion running now on (some variants of) the product: its name and end, shown next to the price. */
    public record PublicPromotion(String name, Instant endsAt) {
    }

    public record SitemapEntry(String path, Instant lastModified) {
    }

    /** DISCOUNT: the biggest discount first (percent off the "before discount" price), then the lowest price. */
    public enum Sort { NEWEST, BESTSELLERS, PRICE_ASC, PRICE_DESC, NAME, DISCOUNT }

    /**
     * Catalogue filters of the store's list pages: price range in minor units as the customer sees it (the lowest variant
     * price, gross when the store shows gross prices), only products that can be bought now, one brand (its slug).
     */
    public record Filters(Long minPriceMinor, Long maxPriceMinor, boolean availableOnly, String brand) {
        public static final Filters NONE = new Filters(null, null, false, null);
    }

    @Transactional(readOnly = true)
    /** A brand of the catalogue filter: one that has at least one product on sale now. */
    public record PublicBrand(String slug, String name) {}

    /** Brands with an active, visible product — the brand filter of product lists (others would give an empty list). */
    public List<PublicBrand> brands() {
        return jdbc.query("""
                select b.slug, b.name from brands b where b.tenant_id = ?
                  and exists (select 1 from shop_products p where p.tenant_id = b.tenant_id and p.brand_id = b.id and p.status = 'ACTIVE' and """ + VISIBLE + """
                )
                order by lower(b.name) limit 200
                """, (rs, i) -> new PublicBrand(rs.getString("slug"), rs.getString("name")), TenantContext.requireTenantId());
    }

    public List<PublicCategory> categories() {
        // A hidden category hides its whole subtree.
        List<PublicCategory> list = jdbc.query("""
                with populated as (
                    select distinct child.path
                    from shop_products p
                    join product_categories pc on pc.product_id = p.id
                    join categories child on child.id = pc.category_id and child.tenant_id = p.tenant_id
                    where p.tenant_id = ? and p.status = 'ACTIVE' and """ + VISIBLE + """
                      and not exists (select 1 from categories h where h.tenant_id = p.tenant_id
                                      and not h.visible and child.path like h.path || '%')
                )
                select c.*, exists (select 1 from populated d where d.path like c.path || '%') as has_products
                from shop_categories c where c.tenant_id = ?
                  and not exists (select 1 from categories h where h.tenant_id = c.tenant_id and not h.visible and c.path like h.path || '%')
                order by c.depth, c.position, lower(c.name)
                """, (rs, i) -> new PublicCategory(rs.getObject("id", UUID.class), rs.getObject("parent_id", UUID.class),
                rs.getString("name"), rs.getString("slug"), rs.getString("description"), rs.getInt("depth"), rs.getString("seo_title"),
                rs.getString("seo_description"), null, rs.getBoolean("has_products")), TenantContext.requireTenantId(), TenantContext.requireTenantId());
        Map<UUID, List<Media.ImageView>> images = media.list(Media.CATEGORY_OWNER, list.stream().map(PublicCategory::id).toList());
        return list.stream().map(c -> {
            List<Media.ImageView> img = images.get(c.id());
            return img == null || img.isEmpty() ? c : new PublicCategory(c.id(), c.parentId(), c.name(), c.slug(), c.description(), c.depth(),
                    c.seoTitle(), c.seoDescription(), img.getFirst().urls(), c.hasProducts());
        }).toList();
    }

    @Transactional(readOnly = true)
    public Page<ProductCard> products(String categorySlug, String query, Sort sort, Pageable pageable) {
        return products(categorySlug, query, sort, false, pageable);
    }

    /** {@code onSale}: only products with a variant priced below its "before discount" price. */
    @Transactional(readOnly = true)
    public Page<ProductCard> products(String categorySlug, String query, Sort sort, boolean onSale, Pageable pageable) {
        return products(categorySlug, query, sort, onSale, null, null, false, Filters.NONE, pageable);
    }

    /** {@code promotion}: only products a running timed promotion covers (a campaign banner linked to it). */
    @Transactional(readOnly = true)
    public Page<ProductCard> products(String categorySlug, String query, Sort sort, boolean onSale, UUID promotion, Pageable pageable) {
        return products(categorySlug, query, sort, onSale, null, promotion, false, Filters.NONE, pageable);
    }

    /**
     * {@code upcoming}: only products announced for a later release (drops), the nearest release first — the store's
     * "Premiery" page. Every listing follows the store's choice for sold-out products ({@link pl.shopivo.stores.StorePreferences}).
     */
    @Transactional(readOnly = true)
    public Page<ProductCard> products(String categorySlug, String query, Sort sort, boolean onSale, UUID promotion, boolean upcoming,
            Pageable pageable) {
        return products(categorySlug, query, sort, onSale, null, promotion, upcoming, Filters.NONE, pageable);
    }

    @Transactional(readOnly = true)
    public Page<ProductCard> products(String categorySlug, String query, Sort sort, boolean onSale, UUID promotion, boolean upcoming,
            Filters filters, Pageable pageable) {
        return products(categorySlug, query, sort, onSale, null, promotion, upcoming, filters == null ? Filters.NONE : filters, pageable);
    }

    /**
     * A promotion as the store shows it (campaign banner): name, discount, window and whether it runs now.
     * {@code valueMax}: the largest discount it gives ("do −30%" when chosen products have their own).
     */
    public record PromotionInfo(UUID id, String name, Promotions.DiscountType type, long value, Instant startsAt, Instant endsAt,
            Promotions.Status status, long valueMax, String occasion) {
    }

    @Transactional(readOnly = true)
    public PromotionInfo promotion(UUID id) {
        return jdbc.query("""
                select id, name, discount_type, discount_value, starts_at, ends_at, occasion,
                       case when starts_at > now() then 'SCHEDULED' when ends_at > now() then 'ACTIVE' else 'ENDED' end as status,
                       coalesce(case when scope = 'PRODUCTS' then (select max(coalesce(pp.discount_value, promotions.discount_value))
                                                                    from promotion_products pp where pp.promotion_id = promotions.id) end,
                                discount_value) as value_max
                from promotions where tenant_id = ? and id = ?
                """, (rs, i) -> new PromotionInfo(rs.getObject("id", UUID.class), rs.getString("name"),
                Promotions.DiscountType.valueOf(rs.getString("discount_type")), rs.getLong("discount_value"),
                rs.getTimestamp("starts_at").toInstant(), rs.getTimestamp("ends_at").toInstant(), Promotions.Status.valueOf(rs.getString("status")),
                rs.getLong("value_max"), rs.getString("occasion")),
                TenantContext.requireTenantId(), id).stream().findFirst().orElseThrow(() -> new NotFoundException("Nie znaleziono promocji."));
    }

    /** Cards of these products (active ones only), in the order given — favourites, recently viewed. */
    @Transactional(readOnly = true)
    public List<ProductCard> cards(List<UUID> ids) {
        if (ids == null || ids.isEmpty()) return List.of();
        List<UUID> wanted = ids.stream().distinct().limit(60).toList();
        Map<UUID, ProductCard> found = new HashMap<>();
        products(null, null, Sort.NEWEST, false, wanted, null, false, Filters.NONE, org.springframework.data.domain.PageRequest.of(0, wanted.size()))
                .forEach(c -> found.put(c.id(), c));
        return wanted.stream().map(found::get).filter(java.util.Objects::nonNull).toList();
    }

    private Page<ProductCard> products(String categorySlug, String query, Sort sort, boolean onSale, List<UUID> ids, UUID promotion,
            boolean upcoming, Filters filters, Pageable pageable) {
        UUID tenant = TenantContext.requireTenantId();
        boolean gross = stores.currentSettings().pricesIncludeTax();
        StringBuilder where = new StringBuilder(" where p.tenant_id = ? and p.status = 'ACTIVE' and " + VISIBLE);
        List<Object> args = new ArrayList<>(List.of(tenant));
        if (ids != null) {
            where.append(" and p.id = any(?)");
            args.add(ids.toArray(UUID[]::new));
        }
        if (upcoming) where.append(" and p.release_at > now()");
        if (onSale) {
            where.append(" and exists (select 1 from variant_prices sv where sv.product_id = p.id and sv.compare_at_minor is not null and sv.compare_at_minor > sv.price_minor)");
        }
        if (promotion != null) {
            where.append(" and exists (select 1 from promotions q where q.tenant_id = p.tenant_id and q.id = ? and q.starts_at <= now()"
                    + " and q.ends_at > now() and promotion_covers(q.id, q.scope, p.id))");
            args.add(promotion);
        }
        if (categorySlug != null && !categorySlug.isBlank()) {
            String path = categories().stream().filter(c -> c.slug().equals(categorySlug)).findFirst()
                    .map(c -> jdbc.queryForObject("select path from categories where tenant_id = ? and id = ?", String.class, tenant, c.id()))
                    .orElseThrow(() -> new NotFoundException("Nie znaleziono kategorii."));
            where.append(" and exists (select 1 from product_categories pc join categories c on c.id = pc.category_id where pc.product_id = p.id and c.path like ? || '%')");
            args.add(path);
        }
        if (query != null && !query.isBlank()) {
            String q = query.strip();
            if (q.length() > 100) q = q.substring(0, 100);
            String like = "%" + q.toLowerCase(java.util.Locale.ROOT).replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%";
            // name, description, brand and SKU of any variant
            where.append(" and (lower(p.name) like ? or lower(coalesce(p.description, '')) like ? or lower(coalesce(b.name, '')) like ?"
                    + " or exists (select 1 from product_variants qv where qv.product_id = p.id and lower(coalesce(qv.sku, '')) like ?))");
            for (int i = 0; i < 4; i++) args.add(like);
        }
        // the price the customer sees on the card (gross when the store shows gross prices)
        String shown = gross ? "a.min_price" : "round(a.min_price * (10000 + p.vat_rate_bps) / 10000.0)";
        // Which per-product aggregates the filters use: the price only, or stock too (then everything is computed)
        boolean priceFilter = filters.minPriceMinor() != null || filters.maxPriceMinor() != null;
        boolean stockFilter = false;
        if (filters.minPriceMinor() != null) {
            where.append(" and ").append(shown).append(" >= ?");
            args.add(filters.minPriceMinor());
        }
        if (filters.maxPriceMinor() != null) {
            where.append(" and ").append(shown).append(" <= ?");
            args.add(filters.maxPriceMinor());
        }
        if (filters.brand() != null && !filters.brand().isBlank()) {
            where.append(" and b.slug = ?");
            args.add(filters.brand().strip());
        }
        String aggregates = """
                 join lateral (select min(vp.price_minor) as min_price, max(vp.price_minor) as max_price, min(vp.currency) as currency,
                        (array_agg(v.id order by vp.price_minor, v.position))[1] as cheapest,
                        bool_or(not v.track_inventory or v.allow_backorder or coalesce(i.on_hand - i.reserved, 0) > 0) as available,
                        bool_or(not v.track_inventory or v.allow_backorder) as unlimited,
                        sum(greatest(coalesce(i.on_hand - i.reserved, 0), 0)) as left_qty,
                        max(case when vp.compare_at_minor > vp.price_minor
                                 then (vp.compare_at_minor - vp.price_minor)::float8 / vp.compare_at_minor end) as best_off
                        from product_variants v join variant_prices vp on vp.variant_id = v.id
                        left join inventory_items i on i.variant_id = v.id where v.product_id = p.id) a on true
                """;
        String from = " from shop_products p\n" + aggregates + " left join brands b on b.id = p.brand_id\n";
        var prefs = preferences.current().catalog();
        // Sold-out products in lists (cards asked for by id — favourites, recently viewed — always come back)
        var soldOut = ids == null ? prefs.soldOut() : pl.shopivo.stores.StorePreferences.SoldOut.SHOW;
        if (soldOut == pl.shopivo.stores.StorePreferences.SoldOut.HIDE || filters.availableOnly()) {
            where.append(" and a.available");
            stockFilter = true;
        }
        // No sort asked for: the store's own default (Ustawienia → Sklep i zakupy → Katalog)
        Sort effective = sort != null ? sort : Sort.valueOf(prefs.defaultSort().name());
        // Units sold in the last 90 days of every product in one grouped pass over the period's orders, not one lookup per
        // product (5,000 products: 30 ms instead of 100 ms). The store id is written into the SQL (a UUID, so nothing else
        // can get in) to leave the parameter positions of the rest of the query unchanged.
        String sold = effective == Sort.BESTSELLERS && !upcoming
                ? " left join (select oi.product_id, sum(oi.quantity) as sold from order_items oi"
                        + " join orders o on o.id = oi.order_id and o.tenant_id = oi.tenant_id"
                        + " where oi.tenant_id = '" + tenant + "'::uuid and o.tenant_id = '" + tenant + "'::uuid"
                        + " and o.status <> 'CANCELED' and o.created_at > now() - interval '90 days'"
                        + " group by oi.product_id) bs on bs.product_id = p.id"
                : "";
        // The lowest price of every product of the store in one grouped pass — much cheaper than the per-product subquery
        // (5,000 products: 14 ms instead of 55 ms). Same value as a.min_price of the full aggregates.
        String priceFrom = " from shop_products p join (select vp.product_id, min(vp.price_minor) as min_price from variant_prices vp"
                + " where vp.tenant_id = ? group by vp.product_id) a on a.product_id = p.id left join brands b on b.id = p.brand_id\n";
        String plainFrom = " from shop_products p left join brands b on b.id = p.brand_id\n";
        // The aggregate subquery always yields one row per product, so the count needs it only for what the filters use
        // (5,000 products: 40 ms → a few ms).
        List<Object> priceArgs = new ArrayList<>(args.size() + 1);
        priceArgs.add(tenant);
        priceArgs.addAll(args);
        Long total = stockFilter ? jdbc.queryForObject("select count(*)" + from + where, Long.class, args.toArray())
                : priceFilter ? jdbc.queryForObject("select count(*)" + priceFrom + where, Long.class, priceArgs.toArray())
                : jdbc.queryForObject("select count(*)" + plainFrom + where, Long.class, args.toArray());
        String order = upcoming ? "p.release_at asc" : switch (effective) {
            case NEWEST -> "coalesce(p.published_at, p.created_at) desc";
            case BESTSELLERS -> "coalesce(bs.sold, 0) desc, coalesce(p.published_at, p.created_at) desc";
            case PRICE_ASC -> "a.min_price asc";
            case PRICE_DESC -> "a.min_price desc";
            case NAME -> "lower(p.name) asc";
            case DISCOUNT -> "coalesce(a.best_off, 0) desc, a.min_price asc";
        };
        if (soldOut == pl.shopivo.stores.StorePreferences.SoldOut.LAST) order = "a.available desc, " + order;
        record Raw(UUID id, String slug, String name, String brand, long min, long max, String currency, UUID cheapest, boolean available, int vat,
                String summary, Instant releaseAt, Instant since, Integer left) {
        }
        // Unless the filters or the order use stock (or the discount), the page is chosen first — by the grouped price when
        // they use the price — and prices and stock are computed only for its products (24 instead of every product).
        boolean full = stockFilter || java.util.regex.Pattern.compile("\\ba\\.(available|best_off)").matcher(order).find();
        boolean byPrice = priceFilter || java.util.regex.Pattern.compile("\\ba\\.min_price").matcher(order).find();
        List<Object> pageArgs = new ArrayList<>(!full && byPrice ? priceArgs : args);
        pageArgs.add(pageable.getPageSize());
        pageArgs.add(pageable.getOffset());
        String columns = "select p.id, p.slug, p.name, p.vat_rate_bps, b.name as brand, "
                + "left(split_part(coalesce(p.description, ''), E'\\n', 1), 120) as summary, "
                + "case when p.release_at > now() then p.release_at end as upcoming, coalesce(p.published_at, p.created_at) as since, "
                + "case when a.unlimited then null else a.left_qty end as left_n, a.*";
        String sql = full
                ? columns + from + sold + where + " order by " + order + ", p.id limit ? offset ?"
                : columns + " from (select p.id, row_number() over (order by " + order + ", p.id) as rn"
                        + (byPrice ? priceFrom : plainFrom) + sold + where
                        + " order by " + order + ", p.id limit ? offset ?) pg join shop_products p on p.id = pg.id\n"
                        + aggregates + " left join brands b on b.id = p.brand_id order by pg.rn";
        // summary: the first line of the description (templates show it under the name, e.g. "Lekka konsystencja · 30 ml")
        List<Raw> raws = jdbc.query(sql, (rs, i) -> new Raw(rs.getObject("id", UUID.class), rs.getString("slug"),
                rs.getString("name"), rs.getString("brand"), rs.getLong("min_price"), rs.getLong("max_price"), rs.getString("currency"),
                rs.getObject("cheapest", UUID.class), rs.getBoolean("available"), rs.getInt("vat_rate_bps"), rs.getString("summary"),
                rs.getTimestamp("upcoming") == null ? null : rs.getTimestamp("upcoming").toInstant(), rs.getTimestamp("since").toInstant(),
                rs.getObject("left_n") == null ? null : rs.getInt("left_n")), pageArgs.toArray());
        Instant newSince = prefs.newBadgeDays() > 0 ? Instant.now().minus(java.time.Duration.ofDays(prefs.newBadgeDays())) : null;
        Map<UUID, List<Media.ImageView>> images = media.list(Products.IMAGE_OWNER, raws.stream().map(Raw::id).toList());
        Map<UUID, Long> compareAt = new HashMap<>();
        List<UUID> cheapest = raws.stream().map(Raw::cheapest).toList();
        if (!cheapest.isEmpty()) {
            jdbc.query("select variant_id, compare_at_minor from variant_prices where tenant_id = ? and variant_id = any(?) and compare_at_minor is not null",
                    rs -> {
                        compareAt.put(rs.getObject(1, UUID.class), rs.getLong(2));
                    }, tenant, cheapest.toArray(UUID[]::new));
        }
        Map<UUID, Long> lowest = prices.lowestBeforeCurrent(cheapest);
        Map<UUID, double[]> ratings = ratings(raws.stream().map(Raw::id).toList());
        List<ProductCard> cards = raws.stream().map(r -> {
            double[] rating = ratings.get(r.id());
            var img = images.getOrDefault(r.id(), List.of());
            Long cmp = compareAt.get(r.cheapest());
            return new ProductCard(r.id(), r.slug(), r.name(), r.brand(), gross(r.min(), r.vat(), gross), gross(r.max(), r.vat(), gross),
                    cmp == null ? null : gross(cmp, r.vat(), gross), cmp == null || lowest.get(r.cheapest()) == null ? null : gross(lowest.get(r.cheapest()), r.vat(), gross),
                    r.currency(), r.available(), img.isEmpty() ? null : img.getFirst().urls().get("w400"),
                    img.isEmpty() ? null : img.getFirst().alt(), img.isEmpty() ? null : img.getFirst().color(),
                    r.summary() == null || r.summary().isBlank() ? null : r.summary().strip(), r.releaseAt(),
                    img.size() > 1 ? img.get(1).urls().get("w400") : null,
                    newSince != null && r.releaseAt() == null && r.since().isAfter(newSince),
                    // "Ostatnie sztuki": only a small number is ever disclosed, and only when the store turned the label on
                    r.left() != null && r.available() && prefs.lowStockBadge() > 0 && r.left() <= prefs.lowStockBadge() ? r.left() : null,
                    rating == null ? null : rating[0], rating == null ? null : (int) rating[1]);
        }).toList();
        return new PageImpl<>(cards, pageable, total == null ? 0 : total);
    }

    /**
     * Average (one decimal) and number of approved reviews per product, for the stars on cards; empty when the store collects
     * no reviews or switched the stars off (Sklep i zakupy → Katalog).
     */
    private Map<UUID, double[]> ratings(List<UUID> productIds) {
        var all = preferences.current();
        if (productIds.isEmpty() || !all.catalog().ratingsOnCards() || !all.aftersale().reviewsEnabled()) return Map.of();
        Map<UUID, double[]> result = new HashMap<>();
        jdbc.query("""
                select product_id, round(avg(rating)::numeric, 1), count(*) from product_reviews
                where tenant_id = ? and product_id = any(?) group by product_id -- every rating counts; moderation hides only texts
                """, rs -> {
                    result.put(rs.getObject(1, UUID.class), new double[] {rs.getDouble(2), rs.getLong(3)});
                }, TenantContext.requireTenantId(), productIds.toArray(UUID[]::new));
        return result;
    }

    @Transactional(readOnly = true)
    public PublicProduct product(String slug) {
        UUID tenant = TenantContext.requireTenantId();
        record Head(UUID id, String slug, String name, String description, String brand, ProductType type, int vat, String options,
                String seoTitle, String seoDescription, Instant updatedAt, Instant releaseAt) {
        }
        Head h = jdbc.query("""
                select p.*, b.name as brand, case when p.release_at > now() then p.release_at end as upcoming
                from shop_products p left join brands b on b.id = p.brand_id
                where p.tenant_id = ? and p.slug = ? and p.status = 'ACTIVE' and """ + VISIBLE, (rs, i) -> new Head(rs.getObject("id", UUID.class), rs.getString("slug"), rs.getString("name"),
                rs.getString("description"), rs.getString("brand"), ProductType.valueOf(rs.getString("type")), rs.getInt("vat_rate_bps"),
                rs.getString("options_json"), rs.getString("seo_title"), rs.getString("seo_description"),
                rs.getTimestamp("updated_at").toInstant(),
                rs.getTimestamp("upcoming") == null ? null : rs.getTimestamp("upcoming").toInstant()), tenant, slug).stream().findFirst()
                .orElseThrow(() -> new NotFoundException("Nie znaleziono produktu."));
        boolean gross = stores.currentSettings().pricesIncludeTax();
        record V(UUID id, String values, String sku, long price, Long compareAt, boolean track, boolean backorder, Integer available, String currency,
                String promotion, Instant promotionEndsAt) {
        }
        List<V> vs = jdbc.query("""
                select v.*, vp.price_minor as sell_price, vp.compare_at_minor as sell_compare_at, vp.currency as sell_currency, vp.promotion_name, vp.promotion_ends_at,
                       i.on_hand - i.reserved as avail
                from product_variants v join variant_prices vp on vp.variant_id = v.id left join inventory_items i on i.variant_id = v.id
                where v.tenant_id = ? and v.product_id = ? order by v.position
                """, (rs, i) -> new V(rs.getObject("id", UUID.class), rs.getString("option_values_json"), rs.getString("sku"),
                rs.getLong("sell_price"), rs.getObject("sell_compare_at") == null ? null : rs.getLong("sell_compare_at"),
                rs.getBoolean("track_inventory"), rs.getBoolean("allow_backorder"),
                rs.getObject("avail") == null ? null : rs.getInt("avail"), rs.getString("sell_currency"), rs.getString("promotion_name"),
                rs.getTimestamp("promotion_ends_at") == null ? null : rs.getTimestamp("promotion_ends_at").toInstant()), tenant, h.id());
        Map<UUID, Long> lowest = prices.lowestBeforeCurrent(vs.stream().map(V::id).toList());
        var catalogPrefs = preferences.current().catalog();
        int threshold = catalogPrefs.lowStockBadge();
        boolean showCount = catalogPrefs.showStockCount();
        List<PublicVariant> variants = vs.stream().map(v -> {
            Map<String, String> values = json.readValue(v.values(), new TypeReference<LinkedHashMap<String, String>>() { });
            boolean available = !v.track() || v.backorder() || (v.available() != null && v.available() > 0);
            boolean low = threshold > 0 && v.track() && !v.backorder() && v.available() != null && v.available() > 0 && v.available() <= threshold;
            return new PublicVariant(v.id(), values, String.join(" / ", values.values()), v.sku(), gross(v.price(), h.vat(), gross),
                    v.compareAt() == null ? null : gross(v.compareAt(), h.vat(), gross),
                    v.compareAt() == null || lowest.get(v.id()) == null ? null : gross(lowest.get(v.id()), h.vat(), gross), available, low,
                    low && showCount ? v.available() : null);
        }).toList();
        List<Crumb> crumbs = breadcrumbs(h.id());
        // „Zamówiono N razy w ostatnich 30 dniach”: orders (not canceled) with the product, only from the store's threshold
        Integer soldRecently = null;
        if (catalogPrefs.soldCountFrom() > 0 && h.releaseAt() == null) {
            Integer orders = jdbc.queryForObject("""
                    select count(distinct oi.order_id)::int from order_items oi join orders o on o.id = oi.order_id
                    where oi.tenant_id = ? and oi.product_id = ? and o.status <> 'CANCELED' and o.created_at > now() - interval '30 days'
                    """, Integer.class, tenant, h.id());
            if (orders != null && orders >= catalogPrefs.soldCountFrom()) soldRecently = orders;
        }
        return new PublicProduct(h.id(), h.slug(), h.name(), h.description(), h.brand(), h.type(), h.vat(),
                vs.isEmpty() ? pl.shopivo.shared.tenancy.CurrencyContext.current().orElseGet(() -> stores.current().defaultCurrency()) : vs.getFirst().currency(),
                json.readValue(h.options(), new TypeReference<List<CatalogViews.OptionView>>() { }), variants,
                media.list(Products.IMAGE_OWNER, List.of(h.id())).getOrDefault(h.id(), List.of()), crumbs, h.seoTitle(),
                h.seoDescription(), h.updatedAt(), h.releaseAt(),
                vs.stream().filter(v -> v.promotion() != null).findFirst().map(v -> new PublicPromotion(v.promotion(), v.promotionEndsAt())).orElse(null),
                soldRecently, bundles.publicItems(h.id()));
    }

    /** Path of the product's deepest visible category (for breadcrumbs and BreadcrumbList structured data). */
    private List<Crumb> breadcrumbs(UUID productId) {
        Map<UUID, PublicCategory> visible = new HashMap<>();
        categories().forEach(c -> visible.put(c.id(), c));
        List<String> paths = jdbc.query("""
                select c.path from product_categories pc join categories c on c.id = pc.category_id
                where pc.tenant_id = ? and pc.product_id = ? order by c.depth desc, c.path limit 5
                """, (rs, i) -> rs.getString(1), TenantContext.requireTenantId(), productId);
        for (String path : paths) {
            List<Crumb> crumbs = new ArrayList<>();
            boolean ok = true;
            for (String id : path.split("/")) {
                if (id.isEmpty()) continue;
                PublicCategory c = visible.get(UUID.fromString(id));
                if (c == null) {
                    ok = false;
                    break;
                }
                crumbs.add(new Crumb(c.name(), c.slug()));
            }
            if (ok) return crumbs;
        }
        return List.of();
    }

    @Transactional(readOnly = true)
    public List<SitemapEntry> sitemap() {
        List<SitemapEntry> entries = new ArrayList<>();
        categories().forEach(c -> entries.add(new SitemapEntry("/kategoria/" + c.slug(), null)));
        jdbc.query("select slug, updated_at from shop_products p where tenant_id = ? and status = 'ACTIVE' and " + VISIBLE + " order by updated_at desc limit 20000",
                rs -> {
                    entries.add(new SitemapEntry("/produkt/" + rs.getString(1), rs.getTimestamp(2).toInstant()));
                }, TenantContext.requireTenantId());
        return entries;
    }

    /**
     * One purchasable variant for product feeds (Google Merchant Center, Meta catalogue, Ceneo). Prices are what the
     * customer pays (promotions included, gross); {@code regularPrice} is set only while the variant is reduced.
     */
    public record FeedItem(UUID productId, UUID variantId, String slug, String name, String variantTitle, Map<String, String> options,
            String description, String brand, String sku, String ean, long price, Long regularPrice, String currency, boolean available,
            Integer stock, Integer weightGrams, List<String> images, List<String> categoryPath, boolean physical) {
    }

    static final int FEED_LIMIT = 20_000;

    /** Every variant a customer can buy now (active, visible, released), at most {@value #FEED_LIMIT}. */
    @Transactional(readOnly = true)
    public List<FeedItem> feed() {
        UUID tenant = TenantContext.requireTenantId();
        boolean gross = stores.currentSettings().pricesIncludeTax();
        record Row(UUID productId, UUID variantId, String slug, String name, String values, String description, String brand, String sku,
                String ean, long price, Long compareAt, String currency, boolean track, boolean backorder, Integer stock, Integer weight,
                int vat, boolean physical) {
        }
        List<Row> rows = jdbc.query("""
                select p.id as product_id, v.id as variant_id, p.slug, p.name, v.option_values_json, p.description, b.name as brand,
                       v.sku, v.ean, vp.price_minor as sell_price, vp.compare_at_minor as sell_compare_at, vp.currency, v.track_inventory,
                       v.allow_backorder, i.on_hand - i.reserved as avail, v.weight_grams, p.vat_rate_bps, p.type
                from shop_products p
                join product_variants v on v.product_id = p.id
                join variant_prices vp on vp.variant_id = v.id
                left join inventory_items i on i.variant_id = v.id
                left join brands b on b.id = p.brand_id
                where p.tenant_id = ? and p.status = 'ACTIVE' and (p.release_at is null or p.release_at <= now())
                order by p.updated_at desc, p.id, v.position
                limit ?
                """, (rs, i) -> new Row(rs.getObject("product_id", UUID.class), rs.getObject("variant_id", UUID.class), rs.getString("slug"),
                rs.getString("name"), rs.getString("option_values_json"), rs.getString("description"), rs.getString("brand"), rs.getString("sku"),
                rs.getString("ean"), rs.getLong("sell_price"), rs.getObject("sell_compare_at") == null ? null : rs.getLong("sell_compare_at"),
                rs.getString("currency"), rs.getBoolean("track_inventory"), rs.getBoolean("allow_backorder"),
                rs.getObject("avail") == null ? null : rs.getInt("avail"), rs.getObject("weight_grams") == null ? null : rs.getInt("weight_grams"),
                rs.getInt("vat_rate_bps"), "PHYSICAL".equals(rs.getString("type"))), tenant, FEED_LIMIT);
        List<UUID> productIds = rows.stream().map(Row::productId).distinct().toList();
        Map<UUID, List<Media.ImageView>> images = productIds.isEmpty() ? Map.of() : media.list(Products.IMAGE_OWNER, productIds);
        Map<UUID, List<String>> categoryPaths = categoryPaths();
        return rows.stream().map(r -> {
            Map<String, String> values = json.readValue(r.values(), new TypeReference<LinkedHashMap<String, String>>() { });
            boolean available = !r.track() || r.backorder() || (r.stock() != null && r.stock() > 0);
            long price = gross(r.price(), r.vat(), gross);
            Long regular = r.compareAt() != null && r.compareAt() > r.price() ? gross(r.compareAt(), r.vat(), gross) : null;
            List<String> urls = images.getOrDefault(r.productId(), List.of()).stream().map(im -> im.urls().get("w1200"))
                    .filter(u -> u != null).limit(10).toList();
            return new FeedItem(r.productId(), r.variantId(), r.slug(), r.name(), String.join(" / ", values.values()), values,
                    r.description(), r.brand(), r.sku(), r.ean(), price, regular, r.currency(), available,
                    r.track() ? r.stock() : null, r.weight(), urls, categoryPaths.getOrDefault(r.productId(), List.of()), r.physical());
        }).toList();
    }

    /** Each product's deepest visible category, as names from the top ("Zabawki", "Pluszaki"). */
    private Map<UUID, List<String>> categoryPaths() {
        Map<UUID, PublicCategory> visible = new HashMap<>();
        categories().forEach(c -> visible.put(c.id(), c));
        Map<UUID, List<String>> out = new HashMap<>();
        jdbc.query("""
                select pc.product_id, c.path from product_categories pc join categories c on c.id = pc.category_id
                where pc.tenant_id = ? order by pc.product_id, c.depth desc, c.path
                """, rs -> {
            UUID product = rs.getObject(1, UUID.class);
            if (out.containsKey(product)) return;
            List<String> names = new ArrayList<>();
            for (String id : rs.getString(2).split("/")) {
                if (id.isEmpty()) continue;
                PublicCategory c = visible.get(UUID.fromString(id));
                if (c == null) return; // a hidden category on the way: try the product's next one
                names.add(c.name());
            }
            if (!names.isEmpty()) out.put(product, names);
        }, TenantContext.requireTenantId());
        return out;
    }

    static long gross(Long amount, int vatBps, boolean pricesIncludeTax) {
        if (amount == null) return 0;
        return pricesIncludeTax ? amount : Math.round(amount * (10_000 + vatBps) / 10_000.0);
    }
}
