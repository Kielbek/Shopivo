package pl.shopivo.content;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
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

/** Read model of pages and posts for the storefront: published only (drafts only in a signed preview). */
@Service
public class PublicContent {

    private final JdbcTemplate jdbc;
    private final Media media;

    PublicContent(JdbcTemplate jdbc, Media media) {
        this.jdbc = jdbc;
        this.media = media;
    }

    /** A photo of a post: {@code urls} holds the variants (w400, w1200). */
    public record PublicImage(UUID id, String alt, int width, int height, Map<String, String> urls) {
    }

    public record PublicCategory(String name, String slug) {
    }

    /**
     * A page or post. Post-only: cover, the photos placed in the text, category, author, tags, related products, reading
     * time and up to three other posts to read next ({@code morePosts}).
     */
    public record PublicEntry(ContentKind kind, LegalKey systemKey, String slug, String title, String excerpt, String body,
            String seoTitle, String seoDescription, Instant publishedAt, Instant updatedAt, boolean draft, PublicImage cover,
            List<PublicImage> images, PublicCategory category, String authorName, List<String> tags, List<UUID> relatedProductIds,
            int readingMinutes, List<PostCard> morePosts) {
    }

    public record PostCard(String slug, String title, String excerpt, Instant publishedAt, PublicImage cover, PublicCategory category,
            String authorName, List<String> tags, int readingMinutes) {
    }

    /** {@code posts}: published posts in the category. */
    public record CategoryCount(String name, String slug, int posts) {
    }

    public record Link(String title, String path, LegalKey systemKey) {
    }

    public record SitemapEntry(String path, Instant lastModified) {
    }

    /** Live in the store: published, or scheduled and its time has come (the job marks it published within a minute). */
    static final String LIVE = "(e.status = 'PUBLISHED' or (e.status = 'SCHEDULED' and e.scheduled_at <= now()))";
    private static final String POST_SELECT = """
            select e.*, c.name as category_name, c.slug as category_slug, m.alt as cover_alt, m.width as cover_width,
                m.height as cover_height, m.variant_ext as cover_ext
            from shop_content_entries e
            left join shop_blog_categories c on c.id = e.category_id and c.tenant_id = e.tenant_id
            left join media_assets m on m.id = e.cover_image_id and m.tenant_id = e.tenant_id
            """;

    @Transactional(readOnly = true)
    public PublicEntry entry(ContentKind kind, String slug, boolean preview) {
        if (slug == null || slug.length() > 140) throw new NotFoundException();
        // A signed preview shows a draft even before the first post goes live; only the switch counts there
        if (kind == ContentKind.POST && !(preview ? BlogSettings.enabled(jdbc) : blogEnabled())) throw new NotFoundException("Nie znaleziono wpisu.");
        UUID tenant = TenantContext.requireTenantId();
        PublicEntry e = jdbc.query(POST_SELECT + " where e.tenant_id = ? and e.kind = ? and e.slug = ?" + (preview ? "" : " and " + LIVE),
                (rs, i) -> {
                    String key = rs.getString("system_key");
                    boolean post = kind == ContentKind.POST;
                    String body = rs.getString("body");
                    return new PublicEntry(kind, key == null ? null : LegalKey.valueOf(key), rs.getString("slug"), rs.getString("title"),
                            rs.getString("excerpt"), body, rs.getString("seo_title"), rs.getString("seo_description"),
                            publishedAt(rs), Content.instant(rs, "updated_at"), !isLive(rs), post ? cover(rs) : null, List.of(),
                            post ? category(rs) : null, post ? rs.getString("author_name") : null, post ? Content.strings(rs, "tags") : List.of(),
                            post ? Content.uuids(rs, "related_product_ids") : List.of(), post ? PostText.readingMinutes(body) : 0, List.of());
                }, tenant, kind.name(), slug).stream().findFirst()
                .orElseThrow(() -> new NotFoundException(kind == ContentKind.PAGE ? "Nie znaleziono strony." : "Nie znaleziono wpisu."));
        if (kind != ContentKind.POST) return e;
        UUID id = jdbc.queryForObject("select id from content_entries where tenant_id = ? and kind = 'POST' and slug = ?", UUID.class, tenant, slug);
        // Only the post's own photos that its text refers to (never another store's or another post's)
        java.util.Set<UUID> used = PostText.images(e.body());
        List<PublicImage> images = media.list(Media.POST_OWNER, List.of(id)).getOrDefault(id, List.of()).stream()
                .filter(img -> used.contains(img.id()))
                .map(img -> new PublicImage(img.id(), img.alt(), img.width(), img.height(), img.urls())).toList();
        return new PublicEntry(e.kind(), e.systemKey(), e.slug(), e.title(), e.excerpt(), e.body(), e.seoTitle(), e.seoDescription(),
                e.publishedAt(), e.updatedAt(), e.draft(), e.cover(), images, e.category(), e.authorName(), e.tags(), e.relatedProductIds(),
                e.readingMinutes(), morePosts(id, e.category()));
    }

    /** Three other posts: the same category first, then the newest. */
    private List<PostCard> morePosts(UUID self, PublicCategory category) {
        return jdbc.query(POST_SELECT + " where e.tenant_id = ? and e.kind = 'POST' and e.id <> ? and " + LIVE
                        + " order by (c.slug is not distinct from ?) desc, coalesce(e.published_at, e.scheduled_at) desc, e.id limit 3",
                (rs, i) -> card(rs), TenantContext.requireTenantId(), self, category == null ? null : category.slug());
    }

    /** {@code category}: slug of a blog category; {@code tag}: one tag (case-insensitive). */
    @Transactional(readOnly = true)
    public Page<PostCard> posts(Pageable pageable, String category, String tag) {
        if (!blogEnabled()) throw new NotFoundException("Ten sklep nie prowadzi bloga.");
        UUID tenant = TenantContext.requireTenantId();
        StringBuilder where = new StringBuilder(" where e.tenant_id = ? and e.kind = 'POST' and " + LIVE);
        List<Object> args = new java.util.ArrayList<>(List.of(tenant));
        if (category != null && !category.isBlank() && category.length() <= 80) {
            where.append(" and c.slug = ?");
            args.add(category);
        }
        if (tag != null && !tag.isBlank() && tag.length() <= 30) {
            where.append(" and exists (select 1 from unnest(e.tags) t where lower(t) = lower(?))");
            args.add(tag.strip());
        }
        Long total = jdbc.queryForObject("select count(*) from content_entries e left join blog_categories c on c.id = e.category_id" + where,
                Long.class, args.toArray());
        List<Object> pageArgs = new java.util.ArrayList<>(args);
        pageArgs.add(pageable.getPageSize());
        pageArgs.add(pageable.getOffset());
        List<PostCard> items = jdbc.query(POST_SELECT + where + " order by coalesce(e.published_at, e.scheduled_at) desc, e.id limit ? offset ?",
                (rs, i) -> card(rs), pageArgs.toArray());
        return new PageImpl<>(items, pageable, total == null ? 0 : total);
    }

    public Page<PostCard> posts(Pageable pageable) {
        return posts(pageable, null, null);
    }

    /** Categories with at least one live post (filters above the store's blog). */
    @Transactional(readOnly = true)
    public List<CategoryCount> categories() {
        if (!blogEnabled()) return List.of();
        return jdbc.query("select c.name, c.slug, count(e.id) as posts from shop_blog_categories c"
                + " join content_entries e on e.category_id = c.id and e.tenant_id = c.tenant_id and e.kind = 'POST' and " + LIVE
                + " where c.tenant_id = ? group by c.id, c.name, c.slug, c.position order by c.position, c.name",
                (rs, i) -> new CategoryCount(rs.getString(1), rs.getString(2), rs.getInt(3)), TenantContext.requireTenantId());
    }

    private static PostCard card(ResultSet rs) throws SQLException {
        String excerpt = rs.getString("excerpt");
        String body = rs.getString("body");
        return new PostCard(rs.getString("slug"), rs.getString("title"), excerpt != null ? excerpt : PostText.plain(body, 220), publishedAt(rs),
                cover(rs), category(rs), rs.getString("author_name"), Content.strings(rs, "tags"), PostText.readingMinutes(body));
    }

    private static boolean isLive(ResultSet rs) throws SQLException {
        String status = rs.getString("status");
        Instant at = Content.instant(rs, "scheduled_at");
        return "PUBLISHED".equals(status) || ("SCHEDULED".equals(status) && at != null && !at.isAfter(Instant.now()));
    }

    private static Instant publishedAt(ResultSet rs) throws SQLException {
        Instant p = Content.instant(rs, "published_at");
        return p != null ? p : Content.instant(rs, "scheduled_at");
    }

    private static PublicImage cover(ResultSet rs) throws SQLException {
        UUID id = rs.getObject("cover_image_id", UUID.class);
        String ext = rs.getString("cover_ext");
        if (id == null || ext == null) return null;
        return new PublicImage(id, rs.getString("cover_alt"), rs.getInt("cover_width"), rs.getInt("cover_height"),
                Media.urls(rs.getObject("tenant_id", UUID.class), id, ext));
    }

    private static PublicCategory category(ResultSet rs) throws SQLException {
        String slug = rs.getString("category_slug");
        return slug == null ? null : new PublicCategory(rs.getString("category_name"), slug);
    }

    /** Footer links: legal documents first (fixed order), then pages marked for the footer. */
    @Transactional(readOnly = true)
    public List<Link> footerLinks() {
        return jdbc.query("""
                select title, slug, system_key from shop_content_entries
                where tenant_id = ? and kind = 'PAGE' and status = 'PUBLISHED' and (show_in_footer or system_key is not null)
                order by case system_key when 'TERMS' then 0 when 'PRIVACY' then 1 when 'RETURNS' then 2 when 'SHIPPING' then 3 else 4 end, title
                limit 30
                """, (rs, i) -> new Link(rs.getString(1), ContentKind.PAGE.pathPrefix() + rs.getString(2),
                rs.getString(3) == null ? null : LegalKey.valueOf(rs.getString(3))), TenantContext.requireTenantId());
    }

    /** The store has a blog: the merchant's switch is on and at least one post is live (posts stay in the panel either way). */
    @Transactional(readOnly = true)
    public boolean blogEnabled() {
        return hasPosts();
    }

    @Transactional(readOnly = true)
    public boolean hasPosts() {
        return BlogSettings.enabled(jdbc) && Boolean.TRUE.equals(jdbc.queryForObject(
                "select exists(select 1 from content_entries e where e.tenant_id = ? and e.kind = 'POST' and " + LIVE + ")", Boolean.class,
                TenantContext.requireTenantId()));
    }

    @Transactional(readOnly = true)
    public List<SitemapEntry> sitemap() {
        return jdbc.query("select kind, slug, updated_at from content_entries e where tenant_id = ? and " + LIVE
                        + (blogEnabled() ? "" : " and kind <> 'POST'") + " order by updated_at desc limit 5000",
                (rs, i) -> new SitemapEntry(ContentKind.valueOf(rs.getString(1)).pathPrefix() + rs.getString(2), Content.instant(rs, "updated_at")),
                TenantContext.requireTenantId());
    }

    /** The text of a published revision (e.g. the terms accepted with an order). */
    @Transactional(readOnly = true)
    public Optional<PublicEntry> revision(UUID revisionId) {
        return jdbc.query("select title, body, published_at from content_revisions where id = ? and tenant_id = ?",
                (rs, i) -> new PublicEntry(ContentKind.PAGE, null, null, rs.getString(1), null, rs.getString(2), null, null,
                        Content.instant(rs, "published_at"), Content.instant(rs, "published_at"), false, null, List.of(), null, null,
                        List.of(), List.of(), 0, List.of()),
                revisionId, TenantContext.requireTenantId()).stream().findFirst();
    }
}
