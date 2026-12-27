package pl.shopivo.recommendations;

import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pl.shopivo.audit.AuditEntry;
import pl.shopivo.audit.AuditLog;
import pl.shopivo.shared.error.BusinessRuleException;
import pl.shopivo.shared.error.NotFoundException;
import pl.shopivo.shared.tenancy.TenantContext;

/**
 * The merchant's say in recommendations, per product: hand-picked related products (shown first under "Może Ci się
 * spodobać" and in cart suggestions) and "never recommend this product". "Bought together" stays order data only,
 * so its label remains true.
 */
@Service
public class RecommendationControls {

    public static final int MAX_RELATED = 8;

    public record RelatedProduct(UUID id, String name, String status) {
    }

    public record Settings(UUID productId, boolean excluded, List<RelatedProduct> related) {
    }

    private final JdbcTemplate jdbc;
    private final AuditLog audit;
    private final Recommendations recommendations;

    RecommendationControls(JdbcTemplate jdbc, AuditLog audit, Recommendations recommendations) {
        this.jdbc = jdbc;
        this.audit = audit;
        this.recommendations = recommendations;
    }

    @Transactional(readOnly = true)
    public Settings get(UUID productId) {
        UUID tenant = TenantContext.requireTenantId();
        requireProduct(tenant, productId);
        boolean excluded = Boolean.TRUE.equals(jdbc.queryForObject(
                "select exists (select 1 from recommendation_exclusions where tenant_id = ? and product_id = ?)", Boolean.class, tenant, productId));
        List<RelatedProduct> related = jdbc.query("""
                select p.id, p.name, p.status from product_related r join products p on p.id = r.related_id
                where r.tenant_id = ? and r.product_id = ? order by r.position
                """, (rs, i) -> new RelatedProduct(rs.getObject(1, UUID.class), rs.getString(2), rs.getString(3)), tenant, productId);
        return new Settings(productId, excluded, related);
    }

    @Transactional
    public Settings update(UUID productId, boolean excluded, List<UUID> relatedIds) {
        UUID tenant = TenantContext.requireTenantId();
        requireProduct(tenant, productId);
        List<UUID> ids = new ArrayList<>(new LinkedHashSet<>(relatedIds == null ? List.of() : relatedIds));
        ids.remove(productId);
        if (ids.size() > MAX_RELATED) {
            throw new BusinessRuleException("TOO_MANY_RELATED", "Możesz wybrać najwyżej " + MAX_RELATED + " powiązanych produktów.");
        }
        if (!ids.isEmpty()) {
            Integer known = jdbc.queryForObject("select count(*) from products where tenant_id = ? and id = any(?)", Integer.class,
                    tenant, ids.toArray(UUID[]::new));
            // ids of another store's products are simply not found here (tenant filter + RLS)
            if (known == null || known != ids.size()) throw new NotFoundException("Nie znaleziono wybranego produktu.");
        }
        jdbc.update("delete from product_related where tenant_id = ? and product_id = ?", tenant, productId);
        for (int i = 0; i < ids.size(); i++) {
            jdbc.update("insert into product_related (tenant_id, product_id, related_id, position) values (?, ?, ?, ?)", tenant, productId, ids.get(i), i);
        }
        if (excluded) {
            jdbc.update("insert into recommendation_exclusions (tenant_id, product_id) values (?, ?) on conflict (product_id) do nothing", tenant, productId);
        } else {
            jdbc.update("delete from recommendation_exclusions where tenant_id = ? and product_id = ?", tenant, productId);
        }
        audit.record(new AuditEntry("product.recommendations.updated", tenant, "product", productId.toString(),
                java.util.Map.of("excluded", excluded, "related", ids.size())));
        recommendations.forgetStore(tenant);
        return get(productId);
    }

    private void requireProduct(UUID tenant, UUID productId) {
        Integer n = jdbc.queryForObject("select count(*) from products where tenant_id = ? and id = ?", Integer.class, tenant, productId);
        if (n == null || n == 0) throw new NotFoundException("Nie znaleziono produktu.");
    }
}
