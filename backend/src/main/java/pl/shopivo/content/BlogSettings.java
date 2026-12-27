package pl.shopivo.content;

import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pl.shopivo.audit.AuditEntry;
import pl.shopivo.audit.AuditLog;
import pl.shopivo.shared.error.BusinessRuleException;
import pl.shopivo.shared.tenancy.TenantContext;

/**
 * Whether the store shows its blog. When it is off, posts stay in the panel but the store has no blog: the list, posts,
 * categories, sitemap entries and links to the blog are gone. The same holds while it has no live post, and it cannot be
 * switched on before the first post is published or scheduled.
 */
@Service
public class BlogSettings {

    public record View(boolean enabled) {
    }

    private final JdbcTemplate jdbc;
    private final AuditLog auditLog;

    BlogSettings(JdbcTemplate jdbc, AuditLog auditLog) {
        this.jdbc = jdbc;
        this.auditLog = auditLog;
    }

    @Transactional(readOnly = true)
    public View current() {
        return new View(enabled(jdbc));
    }

    @Transactional
    public View save(View in) {
        UUID tenant = TenantContext.requireTenantId();
        if (in.enabled() && !hasPosts(jdbc, tenant))
            throw new BusinessRuleException("BLOG_EMPTY", "Opublikuj albo zaplanuj pierwszy wpis, zanim włączysz blog.");
        jdbc.update("""
                insert into blog_settings (tenant_id, enabled) values (?, ?)
                on conflict (tenant_id) do update set enabled = excluded.enabled, updated_at = now()
                """, tenant, in.enabled());
        auditLog.record(AuditEntry.tenant("content.blog.settings.updated", tenant, "blog_settings", null)
                .with(Map.of("enabled", String.valueOf(in.enabled()))));
        return current();
    }

    /** Whether the store has a published or scheduled post: an empty blog cannot be switched on. */
    static boolean hasPosts(JdbcTemplate jdbc, UUID tenant) {
        return Boolean.TRUE.equals(jdbc.queryForObject(
                "select exists(select 1 from content_entries where tenant_id = ? and kind = 'POST' and status in ('PUBLISHED', 'SCHEDULED'))",
                Boolean.class, tenant));
    }

    /** The merchant's switch; no row means on. The store shows the blog only with this on and a live post. */
    static boolean enabled(JdbcTemplate jdbc) {
        return jdbc.query("select enabled from blog_settings where tenant_id = ?", (rs, i) -> rs.getBoolean(1), TenantContext.requireTenantId())
                .stream().findFirst().orElse(true);
    }
}
