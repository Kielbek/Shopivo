package pl.shopivo.content;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pl.shopivo.audit.AuditEntry;
import pl.shopivo.audit.AuditLog;
import pl.shopivo.shared.error.BusinessRuleException;
import pl.shopivo.shared.error.ConflictException;
import pl.shopivo.shared.error.NotFoundException;
import pl.shopivo.shared.persistence.UuidV7;
import pl.shopivo.shared.tenancy.TenantContext;
import pl.shopivo.shared.web.Slugs;

/** Categories of the store's blog (flat list chosen by the merchant: "Porady", "Nowości"…), shown as filters in the store. */
@Service
public class BlogCategories {

    static final int MAX = 30;

    private final JdbcTemplate jdbc;
    private final AuditLog auditLog;

    BlogCategories(JdbcTemplate jdbc, AuditLog auditLog) {
        this.jdbc = jdbc;
        this.auditLog = auditLog;
    }

    /** {@code posts}: number of posts in the category (any status). */
    public record CategoryView(UUID id, String name, String slug, int position, int posts) {
    }

    public record CategoryInput(String name) {
    }

    @Transactional(readOnly = true)
    public List<CategoryView> list() {
        return jdbc.query("""
                select c.id, c.name, c.slug, c.position,
                    (select count(*) from content_entries e where e.tenant_id = c.tenant_id and e.category_id = c.id) as posts
                from blog_categories c where c.tenant_id = ? order by c.position, c.name
                """, (rs, i) -> new CategoryView(rs.getObject("id", UUID.class), rs.getString("name"), rs.getString("slug"),
                rs.getInt("position"), rs.getInt("posts")), TenantContext.requireTenantId());
    }

    @Transactional
    public CategoryView create(CategoryInput in) {
        UUID tenant = TenantContext.requireTenantId();
        String name = name(in);
        Integer count = jdbc.queryForObject("select count(*) from blog_categories where tenant_id = ?", Integer.class, tenant);
        if (count != null && count >= MAX) throw new BusinessRuleException("TOO_MANY_CATEGORIES", "Blog może mieć najwyżej " + MAX + " kategorii.");
        if (exists(name, null)) throw new ConflictException("CATEGORY_EXISTS", "Kategoria „" + name + "” już istnieje.");
        UUID id = UuidV7.generate();
        jdbc.update("insert into blog_categories (id, tenant_id, name, slug, position) values (?, ?, ?, ?, ?)",
                id, tenant, name, uniqueSlug(name, null), count == null ? 0 : count);
        auditLog.record(AuditEntry.tenant("blog.category.created", tenant, "blog_category", id).with(Map.of("name", name)));
        return get(id);
    }

    @Transactional
    public CategoryView rename(UUID id, CategoryInput in) {
        UUID tenant = TenantContext.requireTenantId();
        get(id);
        String name = name(in);
        if (exists(name, id)) throw new ConflictException("CATEGORY_EXISTS", "Kategoria „" + name + "” już istnieje.");
        // The address stays: links to /blog?kategoria=… keep working after a rename.
        jdbc.update("update blog_categories set name = ? where id = ? and tenant_id = ?", name, id, tenant);
        auditLog.record(AuditEntry.tenant("blog.category.renamed", tenant, "blog_category", id).with(Map.of("name", name)));
        return get(id);
    }

    /** Posts of a removed category stay, without a category. */
    @Transactional
    public void delete(UUID id) {
        UUID tenant = TenantContext.requireTenantId();
        CategoryView c = get(id);
        jdbc.update("delete from blog_categories where id = ? and tenant_id = ?", id, tenant);
        auditLog.record(AuditEntry.tenant("blog.category.deleted", tenant, "blog_category", id).with(Map.of("name", c.name())));
    }

    @Transactional
    public List<CategoryView> reorder(List<UUID> order) {
        UUID tenant = TenantContext.requireTenantId();
        List<CategoryView> current = list();
        if (order == null || order.size() != current.size() || !order.containsAll(current.stream().map(CategoryView::id).toList())) {
            throw new BusinessRuleException("INVALID_ORDER", "Kolejność musi zawierać wszystkie kategorie.");
        }
        for (int i = 0; i < order.size(); i++) jdbc.update("update blog_categories set position = ? where id = ? and tenant_id = ?", i, order.get(i), tenant);
        return list();
    }

    CategoryView get(UUID id) {
        return list().stream().filter(c -> c.id().equals(id)).findFirst().orElseThrow(() -> new NotFoundException("Nie znaleziono kategorii."));
    }

    private boolean exists(String name, UUID self) {
        return Boolean.TRUE.equals(jdbc.queryForObject("select exists(select 1 from blog_categories where tenant_id = ? and lower(name) = lower(?) and id is distinct from ?)",
                Boolean.class, TenantContext.requireTenantId(), name, self));
    }

    private String uniqueSlug(String name, UUID self) {
        String base = Slugs.slugify(name);
        if (base.isEmpty()) base = "kategoria";
        if (base.length() > 70) base = base.substring(0, 70).replaceAll("-+$", "");
        String candidate = base;
        for (int i = 2; ; i++) {
            Boolean taken = jdbc.queryForObject("select exists(select 1 from blog_categories where tenant_id = ? and slug = ? and id is distinct from ?)",
                    Boolean.class, TenantContext.requireTenantId(), candidate, self);
            if (!Boolean.TRUE.equals(taken)) return candidate;
            candidate = base + "-" + i;
        }
    }

    private static String name(CategoryInput in) {
        String n = in == null || in.name() == null ? "" : in.name().strip().replaceAll("\\s+", " ");
        if (n.isEmpty()) throw new BusinessRuleException("NAME_REQUIRED", "Podaj nazwę kategorii.");
        if (n.length() > 60) throw new BusinessRuleException("TOO_LONG", "Nazwa kategorii: najwyżej 60 znaków.");
        return n;
    }
}
