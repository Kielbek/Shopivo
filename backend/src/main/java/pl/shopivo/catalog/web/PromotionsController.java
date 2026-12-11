package pl.shopivo.catalog.web;

import pl.shopivo.shared.plan.PlanFeature;
import pl.shopivo.shared.plan.RequiresPlanFeature;

import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import pl.shopivo.catalog.Promotions;
import pl.shopivo.catalog.Promotions.PromotionInput;
import pl.shopivo.catalog.Promotions.PromotionView;

/** Timed promotions. The tenant comes from the verified membership (TenantAccessFilter), never from the body. */
@RestController
@RequestMapping("/api/v1/tenants/{tenantId}/promotions")
@Tag(name = "Catalogue")
@RequiresPlanFeature(PlanFeature.MARKETING_TOOLS)
class PromotionsController {

    private final Promotions promotions;

    PromotionsController(Promotions promotions) {
        this.promotions = promotions;
    }

    @GetMapping
    @PreAuthorize("@tenantAccess.can('PRODUCTS_READ')")
    List<PromotionView> list(@PathVariable UUID tenantId) {
        return promotions.list();
    }

    @GetMapping("/{id}")
    @PreAuthorize("@tenantAccess.can('PRODUCTS_READ')")
    PromotionView get(@PathVariable UUID tenantId, @PathVariable UUID id) {
        return promotions.get(id);
    }

    @PostMapping
    @PreAuthorize("@tenantAccess.can('PRODUCTS_WRITE')")
    @ResponseStatus(HttpStatus.CREATED)
    PromotionView create(@PathVariable UUID tenantId, @RequestBody PromotionInput input) {
        return promotions.create(input);
    }

    @PutMapping("/{id}")
    @PreAuthorize("@tenantAccess.can('PRODUCTS_WRITE')")
    PromotionView update(@PathVariable UUID tenantId, @PathVariable UUID id, @RequestBody PromotionInput input) {
        return promotions.update(id, input);
    }

    @PostMapping("/{id}/end")
    @PreAuthorize("@tenantAccess.can('PRODUCTS_WRITE')")
    PromotionView end(@PathVariable UUID tenantId, @PathVariable UUID id) {
        return promotions.end(id);
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("@tenantAccess.can('PRODUCTS_WRITE')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void delete(@PathVariable UUID tenantId, @PathVariable UUID id) {
        promotions.delete(id);
    }
}
