package pl.shopivo.themes;

import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import pl.shopivo.audit.AuditEntry;
import pl.shopivo.audit.AuditLog;
import pl.shopivo.media.Media;
import pl.shopivo.shared.error.BusinessRuleException;
import pl.shopivo.shared.tenancy.TenantContext;

/**
 * The store's icon (Ustawienia → Ogólne → Ikona sklepu): SVG code (cleaned by {@link SvgIcon}) and/or one image from the
 * store's image library (PNG/JPEG; for an SVG icon the panel adds a PNG made from it, for phones and older browsers).
 * The storefront puts it in every page's head whichever template the store uses; the panel shows it in the store list
 * and the store switcher.
 */
@Service
public class StoreFavicon implements pl.shopivo.stores.StoreIcons {

    /**
     * The icon. {@code urls}: image variants (null for an SVG-only icon); {@code svg}: the cleaned SVG code or null;
     * {@code src}: what to show — the SVG as a data URI when there is one, otherwise the w400 image.
     */
    public record View(UUID imageId, Map<String, String> urls, int width, int height, String svg, String src) {
    }

    private final JdbcTemplate jdbc;
    private final ThemeImages images;
    private final AuditLog auditLog;

    StoreFavicon(JdbcTemplate jdbc, ThemeImages images, AuditLog auditLog) {
        this.jdbc = jdbc;
        this.images = images;
        this.auditLog = auditLog;
    }

    /** Null when the store has no icon (or only an image that was since deleted from the library). */
    @Transactional(readOnly = true)
    public View current() {
        UUID tenant = TenantContext.requireTenantId();
        List<Map<String, Object>> rows = jdbc.queryForList("select image_id, svg from store_favicons where tenant_id = ?", tenant);
        if (rows.isEmpty()) return null;
        UUID imageId = (UUID) rows.get(0).get("image_id");
        String svg = (String) rows.get(0).get("svg");
        Media.ImageView image = imageId == null ? null : images.list().stream().filter(i -> i.id().equals(imageId)).findFirst().orElse(null);
        if (image == null && svg == null) return null;
        String src = svg != null ? SvgIcon.dataUri(svg) : image.urls().get("w400");
        return image == null ? new View(null, null, 0, 0, svg, src)
                : new View(image.id(), image.urls(), image.width(), image.height(), svg, src);
    }

    /**
     * Sets the icon: an image of the store's library and/or SVG code (cleaned here; refused with {@code INVALID_SVG} when
     * it is not a usable picture). Both null removes the icon.
     */
    @Transactional
    public View set(UUID imageId, String svgCode) {
        UUID tenant = TenantContext.requireTenantId();
        String svg = svgCode == null || svgCode.isBlank() ? null : SvgIcon.clean(svgCode);
        if (imageId == null && svg == null) {
            jdbc.update("delete from store_favicons where tenant_id = ?", tenant);
        } else {
            if (imageId != null && images.list().stream().noneMatch(i -> i.id().equals(imageId))) {
                throw new BusinessRuleException("IMAGE_NOT_FOUND", "Nie ma takiego obrazu w bibliotece sklepu.");
            }
            jdbc.update("""
                    insert into store_favicons (tenant_id, image_id, svg) values (?, ?, ?)
                    on conflict (tenant_id) do update set image_id = excluded.image_id, svg = excluded.svg, updated_at = now()""",
                    tenant, imageId, svg);
        }
        auditLog.record(AuditEntry.tenant(imageId == null && svg == null ? "store.favicon.removed" : "store.favicon.changed", tenant, "store", null)
                .with(Map.of("format", svg != null ? "SVG" : imageId != null ? "IMAGE" : "NONE")));
        return current();
    }

    /** What to show as each store's icon (data URI or image URL) — for the user's store list. Runs as system: the caller lists only the user's own stores. */
    @Override
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    public Map<UUID, String> iconsOf(Collection<UUID> tenantIds) {
        Map<UUID, String> icons = new HashMap<>();
        if (tenantIds.isEmpty()) return icons;
        TenantContext.callAsSystem(() -> {
            jdbc.query("""
                    select f.tenant_id, f.svg, f.image_id, m.variant_ext from store_favicons f
                    left join media_assets m on m.id = f.image_id and m.tenant_id = f.tenant_id
                    where f.tenant_id = any(?)""", rs -> {
                UUID tenant = rs.getObject("tenant_id", UUID.class);
                String svg = rs.getString("svg");
                UUID image = rs.getObject("image_id", UUID.class);
                if (svg != null) {
                    icons.put(tenant, SvgIcon.dataUri(svg));
                } else if (image != null && rs.getString("variant_ext") != null) {
                    icons.put(tenant, Media.urls(tenant, image, rs.getString("variant_ext")).get("w400"));
                }
            }, (Object) tenantIds.toArray(UUID[]::new));
            return null;
        });
        return icons;
    }

    @Override
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    public String emailIconOf(UUID tenantId) {
        return TenantContext.callAsSystem(() -> jdbc.query("""
                select f.image_id, m.variant_ext from store_favicons f
                join media_assets m on m.id = f.image_id and m.tenant_id = f.tenant_id
                where f.tenant_id = ?""", rs -> rs.next() && rs.getString("variant_ext") != null
                ? Media.urls(tenantId, rs.getObject("image_id", UUID.class), rs.getString("variant_ext")).get("w400") : null, tenantId));
    }
}
