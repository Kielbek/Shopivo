package pl.shopivo.themes;

import java.time.Instant;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pl.shopivo.audit.AuditEntry;
import pl.shopivo.audit.AuditLog;
import pl.shopivo.shared.error.BusinessRuleException;
import pl.shopivo.shared.error.ConflictException;
import pl.shopivo.shared.tenancy.TenantContext;
import tools.jackson.databind.json.JsonMapper;

/** The template chosen by the current store (draft and published); its look is the template document. */
@Service
public class Themes {

    private final JdbcTemplate jdbc;
    private final JsonMapper json;
    private final AuditLog auditLog;
    private final TemplateAvailability availability;

    Themes(JdbcTemplate jdbc, JsonMapper json, AuditLog auditLog, TemplateAvailability availability) {
        this.jdbc = jdbc;
        this.json = json;
        this.auditLog = auditLog;
        this.availability = availability;
    }

    /** Whether the store uses this template now (draft or published): such a store keeps it even when it is hidden. */
    public boolean inUse(ThemeState state, String code) {
        return code.equals(state.draft().code()) || (state.published() != null && code.equals(state.published().code()));
    }

    public record ThemeConfig(String code) {
    }

    public record ThemeState(ThemeConfig draft, ThemeConfig published, Instant publishedAt, boolean unpublishedChanges, long version) {
    }

    record Row(String draft, String published, Instant publishedAt, long version) {
    }

    @Transactional(readOnly = true)
    public ThemeState state() {
        Row r = row();
        if (r == null) {
            ThemeConfig d = defaults();
            return new ThemeState(d, null, null, true, -1);
        }
        ThemeConfig draft = parse(r.draft());
        ThemeConfig published = r.published() == null ? null : parse(r.published());
        return new ThemeState(draft, published, r.publishedAt(), published == null || !published.equals(draft), r.version());
    }

    @Transactional
    public ThemeState saveDraft(String code, long version) {
        if (code == null || ThemeRegistry.preset(code).isEmpty()) throw new BusinessRuleException("INVALID_THEME", "Nieznany szablon.");
        if (!availability.available(code) && !inUse(state(), code)) {
            throw new BusinessRuleException("THEME_UNAVAILABLE", "Ten szablon nie jest już dostępny do wyboru.");
        }
        String draft = json.writeValueAsString(new ThemeConfig(code));
        UUID tenant = TenantContext.requireTenantId();
        // Compare-and-set in one statement: two editors saving the same version cannot both win.
        int changed = version < 0
                ? jdbc.update("insert into store_themes (tenant_id, draft_json) values (?, ?) on conflict (tenant_id) do nothing", tenant, draft)
                : jdbc.update("update store_themes set draft_json = ?, updated_at = now(), version = version + 1 where tenant_id = ? and version = ?",
                        draft, tenant, version);
        if (changed == 0) {
            throw new ConflictException("VERSION_CONFLICT", "Wygląd sklepu został w międzyczasie zmieniony. Odśwież stronę.");
        }
        return state();
    }

    @Transactional
    public ThemeState publish() {
        if (row() == null) saveDraft(defaults().code(), -1);
        jdbc.update("update store_themes set published_json = draft_json, published_at = now(), version = version + 1 where tenant_id = ?",
                TenantContext.requireTenantId());
        auditLog.record(AuditEntry.tenant("theme.published", TenantContext.requireTenantId(), "theme", null));
        return state();
    }

    /** What the storefront renders: draft in preview, otherwise the published configuration (or the default). */
    @Transactional(readOnly = true)
    public ThemeConfig storefront(boolean preview) {
        Row r = row();
        if (r == null) return defaults();
        if (preview) return parse(r.draft());
        return r.published() == null ? defaults() : parse(r.published());
    }

    static ThemeConfig defaults() {
        return new ThemeConfig(ThemeRegistry.DEFAULT_CODE);
    }

    private Row row() {
        return jdbc.query("select draft_json, published_json, published_at, version from store_themes where tenant_id = ?",
                (rs, i) -> new Row(rs.getString(1), rs.getString(2), rs.getTimestamp(3) == null ? null : rs.getTimestamp(3).toInstant(),
                        rs.getLong(4)), TenantContext.requireTenantId()).stream().findFirst().orElse(null);
    }

    private ThemeConfig parse(String value) {
        String code = json.readTree(value).path("code").asString(null);
        return new ThemeConfig(ThemeRegistry.current(code));
    }
}
