package pl.shopivo.themes;

import com.github.benmanes.caffeine.cache.Cache;
import com.github.benmanes.caffeine.cache.Caffeine;
import java.time.Duration;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pl.shopivo.audit.AuditEntry;
import pl.shopivo.audit.AuditLog;
import pl.shopivo.shared.error.BusinessRuleException;
import pl.shopivo.shared.error.NotFoundException;

/**
 * Which templates stores may choose. Platform staff can hide a template (e.g. one being reworked) from the gallery and
 * the new-store wizard; a store that already uses it keeps it. The default template of new stores cannot be hidden.
 */
@Service
public class TemplateAvailability {

    private final JdbcTemplate jdbc;
    private final AuditLog auditLog;
    private final Cache<String, Set<String>> cache = Caffeine.newBuilder().expireAfterWrite(Duration.ofMinutes(1)).maximumSize(1).build();

    TemplateAvailability(JdbcTemplate jdbc, AuditLog auditLog) {
        this.jdbc = jdbc;
        this.auditLog = auditLog;
    }

    /** Codes of hidden templates (a platform table without tenant data, so no system context is needed). */
    public Set<String> hidden() {
        return pl.shopivo.shared.cache.Caches.get(cache, "hidden",
                k -> Set.copyOf(jdbc.queryForList("select code from platform_template_settings where not available", String.class)));
    }

    public boolean available(String code) {
        return !hidden().contains(code);
    }

    /** Staff action; audited. Unknown codes are 404, the default template cannot be hidden. */
    @Transactional
    public void set(String code, boolean available, UUID staffId) {
        if (code == null || ThemeRegistry.preset(code).isEmpty()) throw new NotFoundException("Nieznany szablon.");
        if (!available && ThemeRegistry.DEFAULT_CODE.equals(code)) {
            throw new BusinessRuleException("TEMPLATE_DEFAULT", "Domyślnego szablonu nowych sklepów nie można ukryć.");
        }
        jdbc.update("""
                insert into platform_template_settings (code, available, updated_by) values (?, ?, ?)
                on conflict (code) do update set available = excluded.available, updated_at = now(), updated_by = excluded.updated_by
                """, code, available, staffId);
        cache.invalidateAll();
        auditLog.record(AuditEntry.platform(available ? "admin.template.shown" : "admin.template.hidden", "template", code)
                .with(Map.of("code", code)));
    }
}
