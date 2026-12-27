package pl.shopivo.catalog;

import java.util.List;
import java.util.Map;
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
 * A digital product sold as a gift card: each piece paid for becomes a card worth the variant's price, e-mailed to the
 * buyer (orders module). Variants are the denominations. Discount codes and gift cards do not apply to such products.
 */
@Service
public class GiftCardProducts {

    /** Same limits as a card issued in the panel (GiftCards.MIN_MINOR / MAX_MINOR). */
    static final long MIN_MINOR = 100;
    static final long MAX_MINOR = 2_000_000;

    public record GiftCardSetting(boolean giftCard) {
    }

    private final JdbcTemplate jdbc;
    private final AuditLog auditLog;

    GiftCardProducts(JdbcTemplate jdbc, AuditLog auditLog) {
        this.jdbc = jdbc;
        this.auditLog = auditLog;
    }

    @Transactional(readOnly = true)
    public GiftCardSetting get(UUID productId) {
        List<Boolean> flag = jdbc.queryForList("select gift_card from products where id = ? and tenant_id = ?", Boolean.class,
                productId, TenantContext.requireTenantId());
        if (flag.isEmpty()) throw new NotFoundException("Nie znaleziono produktu.");
        return new GiftCardSetting(flag.getFirst());
    }

    @Transactional
    public GiftCardSetting set(UUID productId, boolean giftCard) {
        UUID tenant = TenantContext.requireTenantId();
        List<Map<String, Object>> rows = jdbc.queryForList("select type from products where id = ? and tenant_id = ? for update", productId, tenant);
        if (rows.isEmpty()) throw new NotFoundException("Nie znaleziono produktu.");
        if (giftCard) {
            if (!"DIGITAL".equals(rows.getFirst().get("type"))) {
                throw new BusinessRuleException("GIFT_CARD_DIGITAL", "Kartą podarunkową może być tylko produkt cyfrowy.");
            }
            Long outside = jdbc.queryForObject("""
                    select count(*) from product_variants v join variant_prices vp on vp.variant_id = v.id
                    where v.tenant_id = ? and v.product_id = ? and (vp.price_minor < ? or vp.price_minor > ?)
                    """, Long.class, tenant, productId, MIN_MINOR, MAX_MINOR);
            if (outside != null && outside > 0) {
                throw new BusinessRuleException("GIFT_CARD_PRICE", "Cena każdego wariantu karty musi wynosić od 1 zł do 20 000 zł.");
            }
        }
        jdbc.update("update products set gift_card = ?, updated_at = now() where id = ? and tenant_id = ?", giftCard, productId, tenant);
        auditLog.record(AuditEntry.tenant("product.gift_card.changed", tenant, "product", productId).with(Map.of("giftCard", giftCard)));
        return new GiftCardSetting(giftCard);
    }
}
