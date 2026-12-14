package pl.shopivo.catalog;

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
 * How the store lists its products. Sold-out products (nothing in stock, no backorders) can be shown as usual, after the
 * available ones, or left out of lists (category, search, home page sections). The product page itself always opens.
 */
@Service
public class CatalogDisplay {

    public enum SoldOut { SHOW, LAST, HIDE }

    public record View(SoldOut soldOut) {
    }

    private final JdbcTemplate jdbc;
    private final AuditLog auditLog;

    CatalogDisplay(JdbcTemplate jdbc, AuditLog auditLog) {
        this.jdbc = jdbc;
        this.auditLog = auditLog;
    }

    @Transactional(readOnly = true)
    public View current() {
        return new View(soldOut(jdbc));
    }

    @Transactional
    public View save(View in) {
        if (in == null || in.soldOut() == null) throw new BusinessRuleException("INVALID_SOLD_OUT", "Wybierz, jak pokazywać wyprzedane produkty.");
        UUID tenant = TenantContext.requireTenantId();
        jdbc.update("""
                insert into catalog_display_settings (tenant_id, sold_out) values (?, ?)
                on conflict (tenant_id) do update set sold_out = excluded.sold_out, updated_at = now()
                """, tenant, in.soldOut().name());
        auditLog.record(AuditEntry.tenant("catalog.display.updated", tenant, "catalog_display_settings", null)
                .with(Map.of("soldOut", in.soldOut().name())));
        return current();
    }

    /** No row means SHOW. */
    static SoldOut soldOut(JdbcTemplate jdbc) {
        return jdbc.query("select sold_out from catalog_display_settings where tenant_id = ?", (rs, i) -> SoldOut.valueOf(rs.getString(1)),
                TenantContext.requireTenantId()).stream().findFirst().orElse(SoldOut.SHOW);
    }
}
