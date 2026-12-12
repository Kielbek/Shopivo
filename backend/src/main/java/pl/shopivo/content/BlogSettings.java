package pl.shopivo.content;

import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pl.shopivo.audit.AuditEntry;
import pl.shopivo.audit.AuditLog;
import pl.shopivo.shared.tenancy.TenantContext;

/**
 * Whether the store shows its blog. When it is off, posts stay in the panel but the store has no blog: the list, posts,
 * categories, sitemap entries and links to the blog are gone.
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
        jdbc.update("""
                insert into blog_settings (tenant_id, enabled) values (?, ?)
                on conflict (tenant_id) do update set enabled = excluded.enabled, updated_at = now()
                """, tenant, in.enabled());
        auditLog.record(AuditEntry.tenant("content.blog.settings.updated", tenant, "blog_settings", null)
                .with(Map.of("enabled", String.valueOf(in.enabled()))));
        return current();
    }

    /** No row means on. */
    static boolean enabled(JdbcTemplate jdbc) {
        return jdbc.query("select enabled from blog_settings where tenant_id = ?", (rs, i) -> rs.getBoolean(1), TenantContext.requireTenantId())
                .stream().findFirst().orElse(true);
    }
}
