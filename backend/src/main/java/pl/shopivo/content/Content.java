package pl.shopivo.content;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.util.ArrayList;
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
import pl.shopivo.audit.AuditEntry;
import pl.shopivo.audit.AuditLog;
import pl.shopivo.content.internal.LegalTemplates;
import pl.shopivo.media.Media;
import pl.shopivo.shared.error.BusinessRuleException;
import pl.shopivo.shared.error.ConflictException;
import pl.shopivo.shared.error.NotFoundException;
import pl.shopivo.shared.persistence.UuidV7;
import pl.shopivo.shared.security.SecurityUtils;
import pl.shopivo.shared.tenancy.TenantContext;
import pl.shopivo.shared.web.Slugs;
import pl.shopivo.stores.StoreStatus;
import pl.shopivo.stores.Stores;

/** Pages and blog posts of the current store (merchant panel). */
@Service
public class Content {

    static final int MAX_ENTRIES = 1000;

    private final JdbcTemplate jdbc;
    private final Redirects redirects;
    private final Stores stores;
    private final LegalTemplates templates;
    private final AuditLog auditLog;
    private final Media media;
    private final org.springframework.transaction.support.TransactionTemplate tx;

    Content(JdbcTemplate jdbc, Redirects redirects, Stores stores, LegalTemplates templates, AuditLog auditLog, Media media,
            org.springframework.transaction.support.TransactionTemplate tx) {
        this.media = media;
        this.tx = tx;
        this.jdbc = jdbc;
        this.redirects = redirects;
        this.stores = stores;
        this.templates = templates;
        this.auditLog = auditLog;
    }

    /** SCHEDULED: a blog post that goes live by itself at {@code scheduledAt}. */
    public enum Status { DRAFT, SCHEDULED, PUBLISHED }

    static final int MAX_TAGS = 10;
    static final int MAX_RELATED = 8;
    /** A post scheduled less than this ahead is simply published. */
    static final java.time.Duration MIN_SCHEDULE_AHEAD = java.time.Duration.ofMinutes(1);

    /** Blog-only fields (cover, category, author, tags, related products, schedule) are ignored for pages. */
    public record EntryInput(ContentKind kind, String title, String slug, String excerpt, String body, Status status,
            Boolean showInFooter, String seoTitle, String seoDescription, long version, UUID coverImageId, UUID categoryId,
            String authorName, List<String> tags, List<UUID> relatedProductIds, Instant scheduledAt) {
    }

    /** {@code coverUrl}: small variant of the cover (list thumbnails). */
    public record EntrySummary(UUID id, ContentKind kind, LegalKey systemKey, String slug, String path, String title, Status status,
            boolean showInFooter, Instant publishedAt, Instant updatedAt, String excerpt, String coverUrl, String categoryName,
            String authorName, Instant scheduledAt) {
    }

    public record EntryView(UUID id, ContentKind kind, LegalKey systemKey, String slug, String path, String title, String excerpt,
            String body, Status status, boolean showInFooter, String seoTitle, String seoDescription, Instant publishedAt,
            int publishedRevision, Instant updatedAt, long version, UUID coverImageId, UUID categoryId, String authorName,
            List<String> tags, List<UUID> relatedProductIds, Instant scheduledAt, List<Media.ImageView> images) {
    }

    /** Number of posts per status (tabs of the blog list). */
    public record StatusCounts(long all, long draft, long scheduled, long published) {
    }

    static final String SUMMARY_SELECT = """
            select e.*, c.name as category_name, m.variant_ext as cover_ext from content_entries e
            left join blog_categories c on c.id = e.category_id and c.tenant_id = e.tenant_id
            left join media_assets m on m.id = e.cover_image_id and m.tenant_id = e.tenant_id
            """;

    @Transactional(readOnly = true)
    public Page<EntrySummary> list(ContentKind kind, String query, Pageable pageable) {
        return list(kind, query, null, null, pageable);
    }

    /** {@code status}, {@code categoryId}: optional filters (blog list tabs and category filter). */
    @Transactional(readOnly = true)
    public Page<EntrySummary> list(ContentKind kind, String query, Status status, UUID categoryId, Pageable pageable) {
        UUID tenant = TenantContext.requireTenantId();
        StringBuilder where = new StringBuilder(" where e.tenant_id = ? and e.kind = ?");
        List<Object> args = new ArrayList<>(List.of(tenant, kind.name()));
        if (status != null) {
            where.append(" and e.status = ?");
            args.add(status.name());
        }
        if (categoryId != null) {
            where.append(" and e.category_id = ?");
            args.add(categoryId);
        }
        if (query != null && !query.isBlank()) {
            String q = query.strip();
            if (q.length() > 100) q = q.substring(0, 100);
            where.append(" and lower(e.title) like ?");
            args.add("%" + q.toLowerCase(java.util.Locale.ROOT).replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%");
        }
        Long total = jdbc.queryForObject("select count(*) from content_entries e" + where, Long.class, args.toArray());
        List<Object> pageArgs = new ArrayList<>(args);
        pageArgs.add(pageable.getPageSize());
        pageArgs.add(pageable.getOffset());
        // Legal documents first; then scheduled posts (soonest on top), then the newest
        List<EntrySummary> items = jdbc.query(SUMMARY_SELECT + where
                + " order by (e.system_key is null), (e.status <> 'SCHEDULED'), case when e.status = 'SCHEDULED' then e.scheduled_at end,"
                + " coalesce(e.published_at, e.created_at) desc, e.id limit ? offset ?",
                (rs, i) -> summary(rs), pageArgs.toArray());
        return new PageImpl<>(items, pageable, total == null ? 0 : total);
    }

    @Transactional(readOnly = true)
    public StatusCounts counts(ContentKind kind) {
        return jdbc.queryForObject("""
                select count(*), count(*) filter (where status = 'DRAFT'), count(*) filter (where status = 'SCHEDULED'),
                    count(*) filter (where status = 'PUBLISHED')
                from content_entries where tenant_id = ? and kind = ?
                """, (rs, i) -> new StatusCounts(rs.getLong(1), rs.getLong(2), rs.getLong(3), rs.getLong(4)),
                TenantContext.requireTenantId(), kind.name());
    }

    @Transactional(readOnly = true)
    public EntryView get(UUID id) {
        return find(id).orElseThrow(() -> new NotFoundException("Nie znaleziono strony."));
    }

    @Transactional
    public EntryView create(EntryInput in) {
        UUID tenant = TenantContext.requireTenantId();
        if (in.kind() == null) throw new BusinessRuleException("INVALID_KIND", "Wybierz rodzaj: strona lub wpis.");
        Integer count = jdbc.queryForObject("select count(*) from content_entries where tenant_id = ?", Integer.class, tenant);
        if (count != null && count >= MAX_ENTRIES) {
            throw new BusinessRuleException("TOO_MANY_ENTRIES", "Sklep może mieć najwyżej " + MAX_ENTRIES + " stron i wpisów.");
        }
        Clean c = clean(in);
        Post post = post(in.kind(), in, null);
        Status target = target(in, null);
        String slug = uniqueSlug(in.kind(), in.slug() == null || in.slug().isBlank() ? c.title() : in.slug(), null,
                in.slug() != null && !in.slug().isBlank());
        UUID id = UuidV7.generate();
        jdbc.update("""
                insert into content_entries (id, tenant_id, kind, slug, title, excerpt, body, status, show_in_footer, seo_title, seo_description,
                    category_id, author_name, tags, related_product_ids)
                values (?, ?, ?, ?, ?, ?, ?, 'DRAFT', ?, ?, ?, ?, ?, ?, ?)
                """, id, tenant, in.kind().name(), slug, c.title(), c.excerpt(), c.body(), c.showInFooter(), c.seoTitle(), c.seoDescription(),
                post.categoryId(), post.authorName(), post.tags().toArray(String[]::new), post.related().toArray(UUID[]::new));
        if (target == Status.PUBLISHED) publish(id);
        else if (target == Status.SCHEDULED) schedule(id, in.scheduledAt());
        auditLog.record(AuditEntry.tenant("content.created", tenant, "content", id).with(Map.of("title", c.title())));
        return get(id);
    }

    @Transactional
    public EntryView update(UUID id, EntryInput in) {
        UUID tenant = TenantContext.requireTenantId();
        EntryView current = lock(id);
        if (current.version() != in.version()) {
            throw new ConflictException("VERSION_CONFLICT", "Strona została w międzyczasie zmieniona. Odśwież widok.");
        }
        Clean c = clean(in);
        Post post = post(current.kind(), in, id);
        String slug = in.slug() == null || in.slug().isBlank() ? current.slug() : uniqueSlug(current.kind(), in.slug(), id, true);
        Status status = target(in, current);
        if (status == Status.DRAFT && current.status() == Status.PUBLISHED) guardLegalStaysOnline(current);
        jdbc.update("""
                update content_entries set slug = ?, title = ?, excerpt = ?, body = ?, show_in_footer = ?, seo_title = ?, seo_description = ?,
                    cover_image_id = ?, category_id = ?, author_name = ?, tags = ?, related_product_ids = ?,
                    status = case when ? in ('DRAFT', 'PUBLISHED') and status = 'SCHEDULED' then 'DRAFT' when ? = 'DRAFT' then 'DRAFT' else status end,
                    scheduled_at = case when ? = 'SCHEDULED' then scheduled_at end, updated_at = now(), version = version + 1
                where id = ? and tenant_id = ?
                """, slug, c.title(), c.excerpt(), c.body(), c.showInFooter(), c.seoTitle(), c.seoDescription(),
                post.coverImageId(), post.categoryId(), post.authorName(), post.tags().toArray(String[]::new),
                post.related().toArray(UUID[]::new), status.name(), status.name(), status.name(), id, tenant);
        if (status == Status.PUBLISHED) publish(id);
        else if (status == Status.SCHEDULED) schedule(id, in.scheduledAt());
        if (current.kind() == ContentKind.POST) removeUnusedImages(id, c.body(), post.coverImageId());
        if (!slug.equals(current.slug()) && current.status() == Status.PUBLISHED) {
            redirects.pathChanged(current.kind().pathPrefix() + current.slug(), current.kind().pathPrefix() + slug);
        }
        auditLog.record(AuditEntry.tenant("content.updated", tenant, "content", id).with(Map.of("status", status.name())));
        return get(id);
    }

    @Transactional
    public void delete(UUID id) {
        UUID tenant = TenantContext.requireTenantId();
        EntryView current = lock(id);
        if (current.status() == Status.PUBLISHED) guardLegalStaysOnline(current);
        // Revisions stay: orders keep pointing at the terms the customer accepted.
        jdbc.update("delete from content_entries where id = ? and tenant_id = ?", id, tenant);
        if (current.kind() == ContentKind.POST) media.deleteOwner(Media.POST_OWNER, id);
        auditLog.record(AuditEntry.tenant("content.deleted", tenant, "content", id).with(Map.of("title", current.title())));
    }

    /** Creates a legal document from the template, filled with the store's data, as a draft to review. */
    @Transactional
    public EntryView createLegal(LegalKey key) {
        UUID tenant = TenantContext.requireTenantId();
        Boolean exists = jdbc.queryForObject("select exists(select 1 from content_entries where tenant_id = ? and system_key = ?)",
                Boolean.class, tenant, key.name());
        if (Boolean.TRUE.equals(exists)) {
            throw new ConflictException("LEGAL_PAGE_EXISTS", "Ta strona już istnieje — edytuj ją na liście stron.");
        }
        String slug = uniqueSlug(ContentKind.PAGE, key.slug(), null, false);
        UUID id = UuidV7.generate();
        jdbc.update("""
                insert into content_entries (id, tenant_id, kind, system_key, slug, title, body, status, show_in_footer)
                values (?, ?, 'PAGE', ?, ?, ?, ?, 'DRAFT', true)
                """, id, tenant, key.name(), slug, key.title(), templates.render(key));
        auditLog.record(AuditEntry.tenant("content.legal.created", tenant, "content", id).with(Map.of("key", key.name())));
        return get(id);
    }

    /** The template for a legal document filled with the current data (to compare with / replace the current text). */
    public String legalTemplate(LegalKey key) {
        return templates.render(key);
    }

    /** Missing-data markers left in each existing legal document. */
    @Transactional(readOnly = true)
    public Map<LegalKey, java.util.List<String>> legalMissing() {
        Map<LegalKey, java.util.List<String>> result = new java.util.EnumMap<>(LegalKey.class);
        jdbc.query("select system_key, body from content_entries where tenant_id = ? and system_key is not null",
                rs -> { result.put(LegalKey.valueOf(rs.getString(1)), LegalSettings.missing(rs.getString(2))); }, TenantContext.requireTenantId());
        return result;
    }

    /** Status of the legal documents (for the panel checklist). */
    @Transactional(readOnly = true)
    public Map<LegalKey, Optional<EntrySummary>> legalStatus() {
        Map<LegalKey, Optional<EntrySummary>> result = new java.util.EnumMap<>(LegalKey.class);
        for (LegalKey k : LegalKey.values()) result.put(k, Optional.empty());
        jdbc.query("select * from content_entries where tenant_id = ? and system_key is not null", rs -> {
            EntrySummary s = summary(rs);
            result.put(s.systemKey(), Optional.of(s));
        }, TenantContext.requireTenantId());
        return result;
    }

    // ------------------------------------------------------------------------------------------------ post photos

    /** Adds a photo to a post (cover or a photo in the text). Not transactional — see {@link Media#upload}. */
    public Media.ImageView addImage(UUID postId, byte[] data, String alt) {
        UUID tenant = TenantContext.requireTenantId();
        Media.ImageView image = media.upload(Media.POST_OWNER, postId, data, alt, () -> lockPost(postId));
        auditLog.record(AuditEntry.tenant("content.image.added", tenant, "content", postId));
        return image;
    }

    @Transactional
    public void deleteImage(UUID postId, UUID imageId) {
        lockPost(postId);
        UUID tenant = TenantContext.requireTenantId();
        media.delete(Media.POST_OWNER, postId, imageId);
        jdbc.update("update content_entries set cover_image_id = null where id = ? and tenant_id = ? and cover_image_id = ?", postId, tenant, imageId);
        auditLog.record(AuditEntry.tenant("content.image.deleted", tenant, "content", postId));
    }

    /** Changes a photo's description (alt text, read aloud by screen readers and used by Google Images). */
    @Transactional
    public Media.ImageView describeImage(UUID postId, UUID imageId, String alt) {
        lockPost(postId);
        Map<UUID, String> alts = new java.util.HashMap<>();
        alts.put(imageId, alt);
        media.update(Media.POST_OWNER, postId, null, alts);
        return images(postId).stream().filter(i -> i.id().equals(imageId)).findFirst()
                .orElseThrow(() -> new NotFoundException("Nie znaleziono zdjęcia."));
    }

    private List<Media.ImageView> images(UUID postId) {
        return media.list(Media.POST_OWNER, List.of(postId)).getOrDefault(postId, List.of());
    }

    private void lockPost(UUID postId) {
        List<UUID> found = jdbc.query("select id from content_entries where id = ? and tenant_id = ? and kind = 'POST' for update",
                (rs, i) -> rs.getObject(1, UUID.class), postId, TenantContext.requireTenantId());
        if (found.isEmpty()) throw new NotFoundException("Nie znaleziono wpisu.");
    }

    /** Photos neither used as the cover nor placed in the saved text were taken out in the editor: they are removed. */
    private void removeUnusedImages(UUID postId, String body, UUID coverImageId) {
        java.util.Set<UUID> used = PostText.images(body);
        if (coverImageId != null) used.add(coverImageId);
        for (Media.ImageView image : images(postId)) {
            if (!used.contains(image.id())) media.delete(Media.POST_OWNER, postId, image.id());
        }
    }

    // ------------------------------------------------------------------------------------------------ scheduling

    /** Publishes posts whose time has come, in all stores (the scheduler runs it every minute). Returns how many. */
    public int publishDue(int limit) {
        record Due(UUID tenant, UUID id) {
        }
        List<Due> due = TenantContext.callAsSystem(() -> tx.execute(s -> jdbc.query(
                "select tenant_id, id from content_entries where status = 'SCHEDULED' and scheduled_at <= now() order by scheduled_at limit ?",
                (rs, i) -> new Due(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class)), limit)));
        int done = 0;
        for (Due d : due == null ? List.<Due>of() : due) {
            try {
                if (Boolean.TRUE.equals(TenantContext.callInTenant(d.tenant(), () -> tx.execute(s -> publishScheduled(d.id()))))) done++;
            } catch (RuntimeException e) {
                org.slf4j.LoggerFactory.getLogger(Content.class).error("Scheduled publication of post {} failed", d.id(), e);
            }
        }
        return done;
    }

    /** Publishes one due post; its publication date is the scheduled moment, not when the job ran. */
    private boolean publishScheduled(UUID id) {
        UUID tenant = TenantContext.requireTenantId();
        List<Instant> at = jdbc.query("select scheduled_at from content_entries where id = ? and tenant_id = ? and status = 'SCHEDULED' "
                + "and scheduled_at <= now() for update", (rs, i) -> instant(rs, "scheduled_at"), id, tenant);
        if (at.isEmpty()) return false;
        jdbc.update("update content_entries set published_at = coalesce(published_at, ?) where id = ? and tenant_id = ?",
                java.sql.Timestamp.from(at.getFirst()), id, tenant);
        publish(id);
        jdbc.update("update content_entries set scheduled_at = null where id = ? and tenant_id = ?", id, tenant);
        auditLog.record(AuditEntry.tenant("content.published.scheduled", tenant, "content", id));
        return true;
    }

    private void schedule(UUID id, Instant at) {
        jdbc.update("update content_entries set status = 'SCHEDULED', scheduled_at = ? where id = ? and tenant_id = ?",
                java.sql.Timestamp.from(at), id, TenantContext.requireTenantId());
    }

    /** What a save does. A schedule less than a minute ahead (or in the past) simply publishes. */
    private static Status target(EntryInput in, EntryView current) {
        Status status = in.status() == null ? (current == null ? Status.DRAFT : current.status()) : in.status();
        if (status != Status.SCHEDULED) return status;
        ContentKind kind = current == null ? in.kind() : current.kind();
        if (kind != ContentKind.POST) throw new BusinessRuleException("SCHEDULE_POSTS_ONLY", "Publikację można zaplanować tylko dla wpisów na blogu.");
        if (current != null && current.status() == Status.PUBLISHED) {
            throw new BusinessRuleException("ALREADY_PUBLISHED", "Wpis jest już opublikowany. Aby zaplanować go ponownie, najpierw wycofaj publikację.");
        }
        if (in.scheduledAt() == null) throw new BusinessRuleException("SCHEDULE_REQUIRED", "Wybierz datę i godzinę publikacji.");
        if (in.scheduledAt().isAfter(Instant.now().plus(java.time.Duration.ofDays(731)))) {
            throw new BusinessRuleException("SCHEDULE_TOO_FAR", "Publikację można zaplanować najwyżej na 2 lata naprzód.");
        }
        return in.scheduledAt().isBefore(Instant.now().plus(MIN_SCHEDULE_AHEAD)) ? Status.PUBLISHED : Status.SCHEDULED;
    }

    record Post(UUID coverImageId, UUID categoryId, String authorName, List<String> tags, List<UUID> related) {
    }

    private static final Post NO_POST = new Post(null, null, null, List.of(), List.of());

    /** Validated blog fields (none for pages). The cover must be one of the post's own photos. */
    private Post post(ContentKind kind, EntryInput in, UUID self) {
        if (kind != ContentKind.POST) return NO_POST;
        UUID tenant = TenantContext.requireTenantId();
        UUID cover = in.coverImageId();
        if (cover != null && (self == null || !Boolean.TRUE.equals(jdbc.queryForObject(
                "select exists(select 1 from media_assets where id = ? and tenant_id = ? and owner_type = 'POST' and owner_id = ?)",
                Boolean.class, cover, tenant, self)))) {
            throw new BusinessRuleException("INVALID_COVER", "Okładka musi być zdjęciem dodanym do tego wpisu.");
        }
        if (in.categoryId() != null && !Boolean.TRUE.equals(jdbc.queryForObject(
                "select exists(select 1 from blog_categories where id = ? and tenant_id = ?)", Boolean.class, in.categoryId(), tenant))) {
            throw new BusinessRuleException("INVALID_CATEGORY", "Wybrana kategoria już nie istnieje.");
        }
        java.util.LinkedHashMap<String, String> tags = new java.util.LinkedHashMap<>();
        for (String raw : in.tags() == null ? List.<String>of() : in.tags()) {
            String t = raw == null ? "" : raw.strip().replaceAll("\\s+", " ").replaceFirst("^#", "").strip();
            if (t.isEmpty()) continue;
            if (t.length() > 30) throw new BusinessRuleException("TAG_TOO_LONG", "Tag może mieć najwyżej 30 znaków.");
            if (t.chars().anyMatch(ch -> ch < 0x20 || ch == ',')) throw new BusinessRuleException("INVALID_CHARACTERS", "Tag zawiera niedozwolone znaki.");
            tags.putIfAbsent(t.toLowerCase(java.util.Locale.ROOT), t);
        }
        if (tags.size() > MAX_TAGS) throw new BusinessRuleException("TOO_MANY_TAGS", "Wpis może mieć najwyżej " + MAX_TAGS + " tagów.");
        List<UUID> related = in.relatedProductIds() == null ? List.of()
                : in.relatedProductIds().stream().filter(java.util.Objects::nonNull).distinct().toList();
        if (related.size() > MAX_RELATED) throw new BusinessRuleException("TOO_MANY_PRODUCTS", "Można polecić najwyżej " + MAX_RELATED + " produktów.");
        if (!related.isEmpty()) {
            // Read-only check against the catalogue's table (the catalogue module depends on this one, not the other way round)
            Integer found = jdbc.queryForObject("select count(*) from products where tenant_id = ? and id = any(?)", Integer.class,
                    tenant, related.toArray(UUID[]::new));
            if (found == null || found != related.size()) {
                throw new BusinessRuleException("INVALID_PRODUCT", "Któryś z poleconych produktów już nie istnieje.");
            }
        }
        return new Post(cover, in.categoryId(), line(in.authorName(), 80, "Autor"), List.copyOf(tags.values()), related);
    }

    // ------------------------------------------------------------------------------------------------ internals

    private static final java.util.regex.Pattern PLACEHOLDER = java.util.regex.Pattern.compile("\\[uzupełnij:?\\s*([^\\]]*)\\]",
            java.util.regex.Pattern.CASE_INSENSITIVE | java.util.regex.Pattern.UNICODE_CASE);

    /** What the "[Uzupełnij: …]" markers of a page template still ask for, in order and without repeats. */
    static List<String> placeholders(String text) {
        var out = new java.util.LinkedHashSet<String>();
        var m = PLACEHOLDER.matcher(text == null ? "" : text);
        while (m.find()) out.add(m.group(1).isBlank() ? "uzupełnij" : m.group(1).strip());
        return List.copyOf(out);
    }

    /** Marks the entry published; snapshots a new revision when the published text changed (or on first publication). */
    private void publish(UUID id) {
        UUID tenant = TenantContext.requireTenantId();
        record Snapshot(String title, String body, int revision, String status) {
        }
        Snapshot s = jdbc.queryForObject("select title, body, published_revision, status from content_entries where id = ? and tenant_id = ?",
                (rs, i) -> new Snapshot(rs.getString(1), rs.getString(2), rs.getInt(3), rs.getString(4)), id, tenant);
        List<String> left = placeholders(s.title() + "\n" + s.body());
        if (!left.isEmpty()) {
            throw new BusinessRuleException("PLACEHOLDERS_LEFT", "Przed publikacją uzupełnij " + (left.size() == 1 ? "fragment" : left.size() + " fragmenty")
                    + " oznaczone [Uzupełnij…]: " + String.join(" · ", left.stream().limit(5).toList()) + (left.size() > 5 ? " …" : "")
                    + ". Możesz zapisać stronę jako szkic.");
        }
        boolean changed = s.revision() == 0 || !"PUBLISHED".equals(s.status()) || jdbc.queryForObject("""
                select not exists(select 1 from content_revisions where entry_id = ? and tenant_id = ? and revision = ? and title = ? and body = ?)
                """, Boolean.class, id, tenant, s.revision(), s.title(), s.body());
        if (changed) {
            int next = s.revision() + 1;
            jdbc.update("insert into content_revisions (id, tenant_id, entry_id, revision, title, body, published_by) values (?, ?, ?, ?, ?, ?, ?)",
                    UuidV7.generate(), tenant, id, next, s.title(), s.body(),
                    SecurityUtils.currentUser().map(u -> u.id()).orElse(null));
            jdbc.update("update content_entries set published_revision = ? where id = ? and tenant_id = ?", next, id, tenant);
        }
        jdbc.update("update content_entries set status = 'PUBLISHED', published_at = coalesce(published_at, now()) where id = ? and tenant_id = ?",
                id, tenant);
    }

    private void guardLegalStaysOnline(EntryView e) {
        if (e.systemKey() != null && e.systemKey().requiredForPublish() && stores.current().status() == StoreStatus.PUBLISHED) {
            throw new BusinessRuleException("LEGAL_PAGE_REQUIRED",
                    "„" + e.systemKey().title() + "” musi być dostępny, dopóki sklep jest opublikowany. Możesz go edytować.");
        }
    }

    private EntryView lock(UUID id) {
        jdbc.query("select id from content_entries where id = ? and tenant_id = ? for update", rs -> { }, id, TenantContext.requireTenantId());
        return get(id);
    }

    private Optional<EntryView> find(UUID id) {
        return jdbc.query("select * from content_entries where id = ? and tenant_id = ?", (rs, i) -> view(rs), id,
                TenantContext.requireTenantId()).stream().findFirst()
                .map(v -> v.kind() == ContentKind.POST ? withImages(v, images(v.id())) : v);
    }

    private static EntryView withImages(EntryView v, List<Media.ImageView> images) {
        return new EntryView(v.id(), v.kind(), v.systemKey(), v.slug(), v.path(), v.title(), v.excerpt(), v.body(), v.status(), v.showInFooter(),
                v.seoTitle(), v.seoDescription(), v.publishedAt(), v.publishedRevision(), v.updatedAt(), v.version(), v.coverImageId(),
                v.categoryId(), v.authorName(), v.tags(), v.relatedProductIds(), v.scheduledAt(), images);
    }

    /** Addresses of the built-in pages (/kontakt, /faq, /blog): an information page cannot take them. */
    static final java.util.Set<String> BUILT_IN_SLUGS = java.util.Set.of("kontakt", "faq", "blog");

    private String uniqueSlug(ContentKind kind, String raw, UUID self, boolean explicit) {
        String base = Slugs.slugify(raw);
        if (base.isEmpty()) base = kind == ContentKind.PAGE ? "strona" : "wpis";
        if (base.length() > 120) base = base.substring(0, 120).replaceAll("-+$", "");
        if (kind == ContentKind.PAGE && BUILT_IN_SLUGS.contains(base)) {
            if (explicit) {
                throw new BusinessRuleException("SLUG_BUILT_IN", "Ten adres ma strona wbudowana (Kontakt, FAQ albo Blog) — edytujesz ją w osobnej zakładce. Wybierz inny adres.");
            }
            base = base + "-informacje";
        }
        UUID tenant = TenantContext.requireTenantId();
        String candidate = base;
        for (int i = 2; ; i++) {
            Boolean taken = jdbc.queryForObject("select exists(select 1 from content_entries where tenant_id = ? and kind = ? and slug = ? and id is distinct from ?)",
                    Boolean.class, tenant, kind.name(), candidate, self);
            if (!Boolean.TRUE.equals(taken)) return candidate;
            if (explicit) throw new ConflictException("SLUG_TAKEN", "Ten adres jest już zajęty.");
            candidate = base + "-" + i;
        }
    }

    record Clean(String title, String excerpt, String body, boolean showInFooter, String seoTitle, String seoDescription) {
    }

    private static Clean clean(EntryInput in) {
        String title = line(in.title(), 200, "Tytuł");
        if (title == null) throw new BusinessRuleException("TITLE_REQUIRED", "Podaj tytuł.");
        String body = in.body() == null ? "" : in.body().replace("\r\n", "\n").replace('\r', '\n');
        if (body.length() > 100_000) throw new BusinessRuleException("BODY_TOO_LONG", "Treść może mieć najwyżej 100 000 znaków.");
        if (body.chars().anyMatch(ch -> ch < 0x20 && ch != '\n' && ch != '\t')) {
            throw new BusinessRuleException("INVALID_CHARACTERS", "Treść zawiera niedozwolone znaki.");
        }
        return new Clean(title, line(in.excerpt(), 300, "Zajawka"), body, Boolean.TRUE.equals(in.showInFooter()),
                line(in.seoTitle(), 200, "Tytuł SEO"), line(in.seoDescription(), 320, "Opis SEO"));
    }

    private static String line(String v, int max, String label) {
        if (v == null || v.isBlank()) return null;
        String s = v.strip().replaceAll("\\s+", " ");
        if (s.length() > max) throw new BusinessRuleException("TOO_LONG", label + ": najwyżej " + max + " znaków.");
        return s;
    }

    static EntrySummary summary(ResultSet rs) throws SQLException {
        ContentKind kind = ContentKind.valueOf(rs.getString("kind"));
        String key = rs.getString("system_key");
        return new EntrySummary(rs.getObject("id", UUID.class), kind, key == null ? null : LegalKey.valueOf(key), rs.getString("slug"),
                kind.pathPrefix() + rs.getString("slug"), rs.getString("title"), Status.valueOf(rs.getString("status")),
                rs.getBoolean("show_in_footer"), instant(rs, "published_at"), instant(rs, "updated_at"), rs.getString("excerpt"),
                coverUrl(rs), column(rs, "category_name"), rs.getString("author_name"), instant(rs, "scheduled_at"));
    }

    private static String coverUrl(ResultSet rs) throws SQLException {
        UUID cover = rs.getObject("cover_image_id", UUID.class);
        String ext = column(rs, "cover_ext");
        return cover == null || ext == null ? null : Media.urls(rs.getObject("tenant_id", UUID.class), cover, ext).get("w400");
    }

    /** A joined column, or null when the query did not select it. */
    private static String column(ResultSet rs, String name) throws SQLException {
        try {
            rs.findColumn(name);
        } catch (SQLException e) {
            return null;
        }
        return rs.getString(name);
    }

    static List<String> strings(ResultSet rs, String column) throws SQLException {
        java.sql.Array a = rs.getArray(column);
        return a == null ? List.of() : List.of((String[]) a.getArray());
    }

    static List<UUID> uuids(ResultSet rs, String column) throws SQLException {
        java.sql.Array a = rs.getArray(column);
        return a == null ? List.of() : List.of((UUID[]) a.getArray());
    }

    private static EntryView view(ResultSet rs) throws SQLException {
        ContentKind kind = ContentKind.valueOf(rs.getString("kind"));
        String key = rs.getString("system_key");
        return new EntryView(rs.getObject("id", UUID.class), kind, key == null ? null : LegalKey.valueOf(key), rs.getString("slug"),
                kind.pathPrefix() + rs.getString("slug"), rs.getString("title"), rs.getString("excerpt"), rs.getString("body"),
                Status.valueOf(rs.getString("status")), rs.getBoolean("show_in_footer"), rs.getString("seo_title"),
                rs.getString("seo_description"), instant(rs, "published_at"), rs.getInt("published_revision"), instant(rs, "updated_at"),
                rs.getLong("version"), rs.getObject("cover_image_id", UUID.class), rs.getObject("category_id", UUID.class),
                rs.getString("author_name"), strings(rs, "tags"), uuids(rs, "related_product_ids"), instant(rs, "scheduled_at"), List.of());
    }

    static Instant instant(ResultSet rs, String column) throws SQLException {
        var ts = rs.getTimestamp(column);
        return ts == null ? null : ts.toInstant();
    }
}
