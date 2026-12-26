package pl.shopivo.catalog;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pl.shopivo.audit.AuditEntry;
import pl.shopivo.audit.AuditLog;
import pl.shopivo.media.Media;
import pl.shopivo.shared.error.BusinessRuleException;
import pl.shopivo.shared.error.NotFoundException;
import pl.shopivo.shared.tenancy.TenantContext;
import pl.shopivo.stores.StoreLanguages;

/**
 * The merchant's translations of products and categories into the store's extra languages. An empty field falls back
 * to the Polish text in the store (shop_products, shop_categories).
 */
@Service
public class CatalogTranslations {

    public record ProductText(String name, String description, String seoTitle, String seoDescription) {
    }

    public record CategoryText(UUID id, String polishName, int depth, String name, String description) {
    }

    public record CategoryUpdate(UUID id, String name, String description) {
    }

    /** How much of the catalogue has a translation: a product counts once it has a translated name. */
    public record Progress(String language, int products, int productsTranslated, int categories, int categoriesTranslated, int phrases) {
    }

    /** A product on the translations list; translatedName null = not translated yet. */
    public record ProductRow(UUID id, String name, String status, String translatedName, boolean translatedDescription, String thumbnailUrl) {
    }

    public record ProductPage(List<ProductRow> items, int page, int totalPages, long total) {
    }

    static final int PAGE_SIZE = 25;

    private final JdbcTemplate jdbc;
    private final AuditLog auditLog;

    private final Media media;

    CatalogTranslations(JdbcTemplate jdbc, AuditLog auditLog, Media media) {
        this.media = media;
        this.jdbc = jdbc;
        this.auditLog = auditLog;
    }

    /** Translations of a product: language → texts, for every supported language (empty texts when none yet). */
    public Map<String, ProductText> product(UUID productId) {
        UUID tenant = TenantContext.requireTenantId();
        requireProduct(tenant, productId);
        Map<String, ProductText> out = new LinkedHashMap<>();
        StoreLanguages.SUPPORTED.forEach(l -> out.put(l, new ProductText(null, null, null, null)));
        jdbc.query("select language, name, description, seo_title, seo_description from product_translations where tenant_id = ? and product_id = ?",
                rs -> {
                    if (out.containsKey(rs.getString(1))) {
                        out.put(rs.getString(1), new ProductText(rs.getString(2), rs.getString(3), rs.getString(4), rs.getString(5)));
                    }
                }, tenant, productId);
        return out;
    }

    @Transactional
    public Map<String, ProductText> saveProduct(UUID productId, Map<String, ProductText> body) {
        UUID tenant = TenantContext.requireTenantId();
        requireProduct(tenant, productId);
        for (var e : (body == null ? Map.<String, ProductText>of() : body).entrySet()) {
            String language = e.getKey();
            if (!StoreLanguages.SUPPORTED.contains(language)) throw new BusinessRuleException("LANGUAGE_NOT_SUPPORTED", "Ten język nie jest jeszcze dostępny.");
            ProductText t = e.getValue() == null ? new ProductText(null, null, null, null) : e.getValue();
            String name = clean(t.name(), 200, "Nazwa");
            String description = clean(t.description(), 50_000, "Opis");
            String seoTitle = clean(t.seoTitle(), 200, "Tytuł SEO");
            String seoDescription = clean(t.seoDescription(), 500, "Opis SEO");
            if (name == null && description == null && seoTitle == null && seoDescription == null) {
                jdbc.update("delete from product_translations where tenant_id = ? and product_id = ? and language = ?", tenant, productId, language);
            } else {
                jdbc.update("""
                        insert into product_translations (product_id, tenant_id, language, name, description, seo_title, seo_description)
                        values (?, ?, ?, ?, ?, ?, ?)
                        on conflict (product_id, language) do update set name = excluded.name, description = excluded.description,
                            seo_title = excluded.seo_title, seo_description = excluded.seo_description, updated_at = now()""",
                        productId, tenant, language, name, description, seoTitle, seoDescription);
            }
        }
        auditLog.record(AuditEntry.tenant("product.translations_updated", tenant, "product", productId));
        return product(productId);
    }

    /** All categories (tree order) with their translation into a language. */
    public List<CategoryText> categories(String language) {
        requireLanguage(language);
        return jdbc.query("""
                select c.id, c.name, c.depth, t.name as t_name, t.description as t_description
                from categories c left join category_translations t on t.category_id = c.id and t.language = ?
                where c.tenant_id = ? order by c.path""",
                (rs, i) -> new CategoryText(rs.getObject("id", UUID.class), rs.getString("name"), rs.getInt("depth"),
                        rs.getString("t_name"), rs.getString("t_description")), language, TenantContext.requireTenantId());
    }

    @Transactional
    public List<CategoryText> saveCategories(String language, List<CategoryUpdate> updates) {
        requireLanguage(language);
        UUID tenant = TenantContext.requireTenantId();
        for (CategoryUpdate u : updates == null ? List.<CategoryUpdate>of() : updates) {
            if (u == null || u.id() == null) continue;
            Integer found = jdbc.queryForObject("select count(*) from categories where tenant_id = ? and id = ?", Integer.class, tenant, u.id());
            if (found == null || found == 0) throw new NotFoundException("Nie znaleziono kategorii.");
            String name = clean(u.name(), 200, "Nazwa");
            String description = clean(u.description(), 20_000, "Opis");
            if (name == null && description == null) {
                jdbc.update("delete from category_translations where tenant_id = ? and category_id = ? and language = ?", tenant, u.id(), language);
            } else {
                jdbc.update("""
                        insert into category_translations (category_id, tenant_id, language, name, description) values (?, ?, ?, ?, ?)
                        on conflict (category_id, language) do update set name = excluded.name, description = excluded.description, updated_at = now()""",
                        u.id(), tenant, language, name, description);
            }
        }
        auditLog.record(AuditEntry.tenant("category.translations_updated", tenant, "store", tenant).with(Map.of("language", language)));
        return categories(language);
    }

    public Progress progress(String language) {
        requireLanguage(language);
        UUID tenant = TenantContext.requireTenantId();
        return jdbc.queryForObject("""
                select (select count(*) from products p where p.tenant_id = ? and p.status <> 'ARCHIVED'),
                       (select count(*) from products p join product_translations t on t.product_id = p.id and t.language = ?
                         where p.tenant_id = ? and p.status <> 'ARCHIVED' and t.name is not null),
                       (select count(*) from categories c where c.tenant_id = ?),
                       (select count(*) from category_translations t join categories c on c.id = t.category_id
                         where c.tenant_id = ? and t.language = ? and t.name is not null),
                       (select count(*) from store_text_translations s where s.tenant_id = ? and s.language = ?)""",
                (rs, i) -> new Progress(language, rs.getInt(1), rs.getInt(2), rs.getInt(3), rs.getInt(4), rs.getInt(5)),
                tenant, language, tenant, tenant, tenant, language, tenant, language);
    }

    /** Products (not archived) with their translation in a language, untranslated first when asked to. */
    public ProductPage products(String language, String query, boolean missingOnly, int page) {
        requireLanguage(language);
        UUID tenant = TenantContext.requireTenantId();
        StringBuilder where = new StringBuilder(" from products p left join product_translations t on t.product_id = p.id and t.language = ?"
                + " where p.tenant_id = ? and p.status <> 'ARCHIVED'");
        List<Object> args = new java.util.ArrayList<>(List.of(language, tenant));
        if (query != null && !query.isBlank()) {
            String like = "%" + query.strip().toLowerCase(java.util.Locale.ROOT).replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%";
            where.append(" and (lower(p.name) like ? or lower(coalesce(t.name, '')) like ?)");
            args.add(like);
            args.add(like);
        }
        if (missingOnly) where.append(" and t.name is null");
        Long total = jdbc.queryForObject("select count(*)" + where, Long.class, args.toArray());
        long count = total == null ? 0 : total;
        int pages = (int) Math.max(1, (count + PAGE_SIZE - 1) / PAGE_SIZE);
        int current = Math.min(Math.max(page, 1), pages);
        List<Object> pageArgs = new java.util.ArrayList<>(args);
        pageArgs.add(PAGE_SIZE);
        pageArgs.add((current - 1) * PAGE_SIZE);
        List<ProductRow> items = jdbc.query("select p.id, p.name, p.status, t.name as t_name, t.description is not null as t_desc" + where
                        + " order by (t.name is null) desc, lower(p.name), p.id limit ? offset ?",
                (rs, i) -> new ProductRow(rs.getObject("id", UUID.class), rs.getString("name"), rs.getString("status"),
                        rs.getString("t_name"), rs.getBoolean("t_desc"), null), pageArgs.toArray());
        var images = media.list(Products.IMAGE_OWNER, items.stream().map(ProductRow::id).toList());
        items = items.stream().map(row -> {
            var photos = images.get(row.id());
            if (photos == null || photos.isEmpty()) return row;
            return new ProductRow(row.id(), row.name(), row.status(), row.translatedName(), row.translatedDescription(),
                    photos.getFirst().urls().get("w400"));
        }).toList();
        return new ProductPage(items, current, pages, count);
    }

    private void requireProduct(UUID tenant, UUID productId) {
        // Under RLS: a product of another store is not found (the foreign key alone would not stop it)
        Integer found = jdbc.queryForObject("select count(*) from products where tenant_id = ? and id = ?", Integer.class, tenant, productId);
        if (found == null || found == 0) throw new NotFoundException("Nie znaleziono produktu.");
    }

    private static void requireLanguage(String language) {
        if (!StoreLanguages.SUPPORTED.contains(language)) throw new BusinessRuleException("LANGUAGE_NOT_SUPPORTED", "Ten język nie jest jeszcze dostępny.");
    }

    private static String clean(String value, int max, String what) {
        if (value == null || value.isBlank()) return null;
        String v = value.strip();
        if (v.length() > max) throw new BusinessRuleException("TRANSLATION_TOO_LONG", what + " może mieć najwyżej " + max + " znaków.");
        return v;
    }
}
