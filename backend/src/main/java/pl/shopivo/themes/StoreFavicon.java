package pl.shopivo.themes;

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
import pl.shopivo.shared.tenancy.TenantContext;

/**
 * The store's browser icon (Ustawienia → Ogólne → Ikona sklepu): one image from the store's own image library. The
 * storefront puts it in every page's head, whichever template the store uses.
 */
@Service
public class StoreFavicon {

    /** The chosen image with its URLs; null when the store has none (or its image was deleted from the library). */
    public record View(UUID imageId, Map<String, String> urls, int width, int height) {
    }

    private final JdbcTemplate jdbc;
    private final ThemeImages images;
    private final AuditLog auditLog;

    StoreFavicon(JdbcTemplate jdbc, ThemeImages images, AuditLog auditLog) {
        this.jdbc = jdbc;
        this.images = images;
        this.auditLog = auditLog;
    }

    @Transactional(readOnly = true)
    public View current() {
        UUID tenant = TenantContext.requireTenantId();
        List<UUID> ids = jdbc.queryForList("select image_id from store_favicons where tenant_id = ?", UUID.class, tenant);
        if (ids.isEmpty()) return null;
        return images.list().stream().filter(i -> i.id().equals(ids.get(0))).findFirst()
                .map(i -> new View(i.id(), i.urls(), i.width(), i.height())).orElse(null);
    }

    /** Sets the icon to an image of the store's library; null removes it. */
    @Transactional
    public View set(UUID imageId) {
        UUID tenant = TenantContext.requireTenantId();
        if (imageId == null) {
            jdbc.update("delete from store_favicons where tenant_id = ?", tenant);
        } else {
            if (images.list().stream().noneMatch(i -> i.id().equals(imageId))) {
                throw new BusinessRuleException("IMAGE_NOT_FOUND", "Nie ma takiego obrazu w bibliotece sklepu.");
            }
            jdbc.update("""
                    insert into store_favicons (tenant_id, image_id) values (?, ?)
                    on conflict (tenant_id) do update set image_id = excluded.image_id, updated_at = now()""", tenant, imageId);
        }
        auditLog.record(AuditEntry.tenant(imageId == null ? "store.favicon.removed" : "store.favicon.changed", tenant, "store", null));
        return current();
    }
}
