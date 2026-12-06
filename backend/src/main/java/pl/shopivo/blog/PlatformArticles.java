package pl.shopivo.blog;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pl.shopivo.shared.error.BusinessRuleException;
import pl.shopivo.shared.error.NotFoundException;
import pl.shopivo.shared.persistence.UuidV7;

/** Articles of Sklepo's blog. Only published ones are public; staff see and edit all. */
@Service
public class PlatformArticles {

    public enum Category { START, MARKETING, MANAGEMENT, INDUSTRIES }

    public enum Status { DRAFT, PUBLISHED }

    /** Cover illustrations bundled with the website ({@code /_sklepo/blog/<name>.webp}). */
    public static final Set<String> COVERS = Set.of("start", "analityka", "design", "moda", "kosmetyki", "produkty", "wysylka", "elektronika",
            "zakladanie-sklepu", "koszty", "platformy", "co-sprzedawac", "bez-kodu", "odziez", "butik",
            "kosmetyki-sprzedaz", "bizuteria", "pomysly", "bez-dzialalnosci", "bez-magazynu", "wybor-platformy", "pierwszy-klient",
            "rekodzielo", "swiece", "migracja", "seo", "instagram", "dostawcy",
            "otwarcie-sklepu", "tani-start", "ukryte-koszty", "abonament", "gotowe-szablony");

    public record Input(String title, String slug, String excerpt, Category category, String cover, String body, String seoTitle,
            String seoDescription, Status status, Boolean featured) {
    }

    public record Article(UUID id, String slug, String title, String excerpt, Category category, String cover, String body, String seoTitle,
            String seoDescription, Status status, boolean featured, Instant publishedAt, Instant createdAt, Instant updatedAt) {
    }

    /** List entry without the body; {@code words} lets the page show the reading time. */
    public record Summary(UUID id, String slug, String title, String excerpt, Category category, String cover, Status status, boolean featured,
            Instant publishedAt, Instant updatedAt, int words) {
    }

    private static final String SUMMARY_COLUMNS = """
            id, slug, title, excerpt, category, cover, status, featured, published_at, updated_at,
            coalesce(array_length(regexp_split_to_array(trim(body), '\\s+'), 1), 0) as words
            """;

    private final JdbcTemplate jdbc;

    PlatformArticles(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    // ------------------------------------------------------------------------------------------------ public

    @Transactional(readOnly = true)
    public List<Summary> published() {
        return jdbc.query("select " + SUMMARY_COLUMNS + " from platform_articles where status = 'PUBLISHED' order by featured desc, published_at desc",
                PlatformArticles::summary);
    }

    @Transactional(readOnly = true)
    public Article publishedBySlug(String slug) {
        return jdbc.query("select * from platform_articles where slug = ? and status = 'PUBLISHED'", PlatformArticles::article, slug)
                .stream().findFirst().orElseThrow(() -> new NotFoundException("Nie znaleziono artykułu."));
    }

    // ------------------------------------------------------------------------------------------------ staff

    @Transactional(readOnly = true)
    public List<Summary> all() {
        return jdbc.query("select " + SUMMARY_COLUMNS + " from platform_articles order by coalesce(published_at, updated_at) desc", PlatformArticles::summary);
    }

    @Transactional(readOnly = true)
    public Article get(UUID id) {
        return jdbc.query("select * from platform_articles where id = ?", PlatformArticles::article, id)
                .stream().findFirst().orElseThrow(() -> new NotFoundException("Nie znaleziono artykułu."));
    }

    @Transactional
    public Article create(Input in, UUID by) {
        Clean c = clean(in);
        UUID id = UuidV7.generate();
        try {
            jdbc.update("""
                    insert into platform_articles (id, slug, title, excerpt, category, cover, body, seo_title, seo_description, status, featured,
                        published_at, updated_by)
                    values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, case when ? = 'PUBLISHED' then now() end, ?)
                    """, id, c.slug, c.title, c.excerpt, c.category.name(), c.cover, c.body, c.seoTitle, c.seoDescription, c.status.name(),
                    c.featured, c.status.name(), by);
        } catch (DuplicateKeyException e) {
            throw slugTaken();
        }
        if (c.featured) unfeatureOthers(id);
        return get(id);
    }

    @Transactional
    public Article update(UUID id, Input in, UUID by) {
        Clean c = clean(in);
        try {
            int n = jdbc.update("""
                    update platform_articles set slug = ?, title = ?, excerpt = ?, category = ?, cover = ?, body = ?, seo_title = ?,
                        seo_description = ?, status = ?, featured = ?, updated_at = now(), updated_by = ?,
                        published_at = case when ? = 'PUBLISHED' then coalesce(published_at, now()) else published_at end
                    where id = ?
                    """, c.slug, c.title, c.excerpt, c.category.name(), c.cover, c.body, c.seoTitle, c.seoDescription, c.status.name(), c.featured,
                    by, c.status.name(), id);
            if (n == 0) throw new NotFoundException("Nie znaleziono artykułu.");
        } catch (DuplicateKeyException e) {
            throw slugTaken();
        }
        if (c.featured) unfeatureOthers(id);
        return get(id);
    }

    @Transactional
    public void delete(UUID id) {
        if (jdbc.update("delete from platform_articles where id = ?", id) == 0) throw new NotFoundException("Nie znaleziono artykułu.");
    }

    /** One featured article at a time (the large card at the top of /blog). */
    private void unfeatureOthers(UUID id) {
        jdbc.update("update platform_articles set featured = false where featured and id <> ?", id);
    }

    private static BusinessRuleException slugTaken() {
        return new BusinessRuleException("SLUG_TAKEN", "Artykuł o tym adresie już istnieje — zmień adres.");
    }

    // ------------------------------------------------------------------------------------------------ validation

    record Clean(String slug, String title, String excerpt, Category category, String cover, String body, String seoTitle, String seoDescription,
            Status status, boolean featured) {
    }

    static Clean clean(Input in) {
        String title = line(in.title(), 200, "Tytuł");
        if (title == null) throw new BusinessRuleException("TITLE_REQUIRED", "Podaj tytuł artykułu.");
        String slug = in.slug() == null || in.slug().isBlank() ? slugify(title) : in.slug().strip().toLowerCase(Locale.ROOT);
        if (slug.length() > 120 || !slug.matches("^[a-z0-9]+(-[a-z0-9]+)*$")) {
            throw new BusinessRuleException("INVALID_SLUG", "Adres może zawierać tylko małe litery bez polskich znaków, cyfry i myślniki.");
        }
        if (in.category() == null) throw new BusinessRuleException("CATEGORY_REQUIRED", "Wybierz kategorię artykułu.");
        String cover = in.cover() == null || in.cover().isBlank() ? null : in.cover().strip();
        if (cover != null && !COVERS.contains(cover)) throw new BusinessRuleException("INVALID_COVER", "Wybierz okładkę z listy.");
        String body = in.body() == null ? "" : in.body().replace("\r\n", "\n").replace('\r', '\n');
        if (body.length() > 100_000) throw new BusinessRuleException("BODY_TOO_LONG", "Treść może mieć najwyżej 100 000 znaków.");
        if (body.chars().anyMatch(ch -> ch < 0x20 && ch != '\n' && ch != '\t')) {
            throw new BusinessRuleException("INVALID_BODY", "Treść zawiera niedozwolone znaki sterujące.");
        }
        Status status = in.status() == null ? Status.DRAFT : in.status();
        String excerpt = line(in.excerpt(), 400, "Zajawka");
        if (status == Status.PUBLISHED && (body.isBlank() || excerpt == null)) {
            throw new BusinessRuleException("INCOMPLETE_ARTICLE", "Przed publikacją uzupełnij zajawkę i treść artykułu.");
        }
        return new Clean(slug, title, excerpt == null ? "" : excerpt, in.category(), cover, body, line(in.seoTitle(), 200, "Tytuł SEO"),
                line(in.seoDescription(), 320, "Opis SEO"), status, Boolean.TRUE.equals(in.featured()));
    }

    private static String line(String s, int max, String field) {
        if (s == null || s.isBlank()) return null;
        String v = s.replaceAll("[\\p{Cntrl}]+", " ").strip();
        if (v.length() > max) throw new BusinessRuleException("TOO_LONG", field + " może mieć najwyżej " + max + " znaków.");
        return v;
    }

    static String slugify(String title) {
        String s = java.text.Normalizer.normalize(title.toLowerCase(Locale.ROOT).replace('ł', 'l'), java.text.Normalizer.Form.NFD)
                .replaceAll("\\p{M}+", "").replaceAll("[^a-z0-9]+", "-").replaceAll("(^-+|-+$)", "");
        if (s.length() > 120) s = s.substring(0, 120).replaceAll("-+$", "");
        return s.isEmpty() ? "artykul" : s;
    }

    private static Summary summary(ResultSet rs, int i) throws SQLException {
        return new Summary(rs.getObject("id", UUID.class), rs.getString("slug"), rs.getString("title"), rs.getString("excerpt"),
                Category.valueOf(rs.getString("category")), rs.getString("cover"), Status.valueOf(rs.getString("status")), rs.getBoolean("featured"),
                instant(rs, "published_at"), instant(rs, "updated_at"), rs.getInt("words"));
    }

    private static Article article(ResultSet rs, int i) throws SQLException {
        return new Article(rs.getObject("id", UUID.class), rs.getString("slug"), rs.getString("title"), rs.getString("excerpt"),
                Category.valueOf(rs.getString("category")), rs.getString("cover"), rs.getString("body"), rs.getString("seo_title"),
                rs.getString("seo_description"), Status.valueOf(rs.getString("status")), rs.getBoolean("featured"), instant(rs, "published_at"),
                instant(rs, "created_at"), instant(rs, "updated_at"));
    }

    private static Instant instant(ResultSet rs, String col) throws SQLException {
        var t = rs.getTimestamp(col);
        return t == null ? null : t.toInstant();
    }
}
