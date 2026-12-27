package pl.shopivo.catalog.web;

import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.UUID;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import pl.shopivo.catalog.GiftCardProducts;
import pl.shopivo.catalog.GiftCardProducts.GiftCardSetting;
import pl.shopivo.shared.plan.PlanFeature;
import pl.shopivo.shared.plan.RequiresPlanFeature;

/** Whether a digital product is sold as a gift card. */
@RestController
@RequestMapping("/api/v1/tenants/{tenantId}/products/{id}/gift-card")
@Tag(name = "Catalogue")
class GiftCardProductController {

    private final GiftCardProducts products;

    GiftCardProductController(GiftCardProducts products) {
        this.products = products;
    }

    @GetMapping
    @PreAuthorize("@tenantAccess.can('PRODUCTS_READ')")
    GiftCardSetting get(@PathVariable UUID tenantId, @PathVariable UUID id) {
        return products.get(id);
    }

    @PutMapping
    @PreAuthorize("@tenantAccess.can('PRODUCTS_WRITE')")
    @RequiresPlanFeature(PlanFeature.MARKETING_TOOLS)
    GiftCardSetting set(@PathVariable UUID tenantId, @PathVariable UUID id, @RequestBody GiftCardSetting body) {
        return products.set(id, body.giftCard());
    }
}
