package pl.shopivo.stores;

import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Pattern;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pl.shopivo.audit.AuditEntry;
import pl.shopivo.audit.AuditLog;
import pl.shopivo.shared.error.BusinessRuleException;
import pl.shopivo.shared.tenancy.TenantContext;

/**
 * Analytics and advertising tags of a store: Google Analytics 4, Google Tag Manager, Meta Pixel. Only their public
 * identifiers are kept; the storefront shows a consent banner and loads a tag only after the visitor agrees.
 */
@Service
public class StoreTracking {

    public record Tracking(String ga4Id, String gtmId, String metaPixelId) {
        public boolean any() {
            return ga4Id != null || gtmId != null || metaPixelId != null;
        }
    }

    static final Pattern GA4 = Pattern.compile("^G-[A-Z0-9]{4,16}$");
    static final Pattern GTM = Pattern.compile("^GTM-[A-Z0-9]{4,12}$");
    static final Pattern PIXEL = Pattern.compile("^[0-9]{8,20}$");
    private static final Tracking NONE = new Tracking(null, null, null);

    private final JdbcTemplate jdbc;
    private final AuditLog auditLog;

    StoreTracking(JdbcTemplate jdbc, AuditLog auditLog) {
        this.jdbc = jdbc;
        this.auditLog = auditLog;
    }

    @Transactional(readOnly = true)
    public Tracking current() {
        UUID tenant = TenantContext.requireTenantId();
        return jdbc.query("select ga4_id, gtm_id, meta_pixel_id from store_tracking where tenant_id = ?",
                (rs, i) -> new Tracking(rs.getString(1), rs.getString(2), rs.getString(3)), tenant).stream().findFirst().orElse(NONE);
    }

    @Transactional
    public Tracking update(Tracking in) {
        UUID tenant = TenantContext.requireTenantId();
        Tracking t = new Tracking(clean(in.ga4Id(), GA4, "Identyfikator pomiaru GA4 ma postać G-XXXXXXXXXX."),
                clean(in.gtmId(), GTM, "Identyfikator kontenera Google Tag Manager ma postać GTM-XXXXXXX."),
                clean(in.metaPixelId(), PIXEL, "Identyfikator Piksela Meta to sam numer (8–20 cyfr)."));
        jdbc.update("""
                insert into store_tracking (tenant_id, ga4_id, gtm_id, meta_pixel_id) values (?, ?, ?, ?)
                on conflict (tenant_id) do update set ga4_id = excluded.ga4_id, gtm_id = excluded.gtm_id,
                    meta_pixel_id = excluded.meta_pixel_id, updated_at = now()
                """, tenant, t.ga4Id(), t.gtmId(), t.metaPixelId());
        auditLog.record(AuditEntry.tenant("store.tracking.updated", tenant, "store", tenant)
                .with(Map.of("ga4", t.ga4Id() != null, "gtm", t.gtmId() != null, "metaPixel", t.metaPixelId() != null)));
        return t;
    }

    static String clean(String raw, Pattern pattern, String message) {
        if (raw == null || raw.isBlank()) return null;
        String v = raw.strip().toUpperCase(Locale.ROOT);
        if (!pattern.matcher(v).matches()) throw new BusinessRuleException("INVALID_TRACKING_ID", message);
        return v;
    }
}
