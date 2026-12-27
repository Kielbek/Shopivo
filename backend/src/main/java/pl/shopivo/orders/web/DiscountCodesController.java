package pl.shopivo.orders.web;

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
import pl.shopivo.orders.DiscountCodes;
import pl.shopivo.orders.DiscountCodes.DiscountCodeInput;
import pl.shopivo.orders.DiscountCodes.DiscountCodeView;

/** Discount codes of a store (panel "Promocje → Kody rabatowe"). The tenant comes from the verified membership. */
@RestController
@RequestMapping("/api/v1/tenants/{tenantId}/discount-codes")
@Tag(name = "Orders")
@RequiresPlanFeature(PlanFeature.MARKETING_TOOLS)
class DiscountCodesController {

    private final DiscountCodes codes;

    DiscountCodesController(DiscountCodes codes) {
        this.codes = codes;
    }

    @GetMapping
    @PreAuthorize("@tenantAccess.can('PRODUCTS_READ')")
    List<DiscountCodeView> list(@PathVariable UUID tenantId) {
        return codes.list();
    }

    @GetMapping("/{id}")
    @PreAuthorize("@tenantAccess.can('PRODUCTS_READ')")
    DiscountCodeView get(@PathVariable UUID tenantId, @PathVariable UUID id) {
        return codes.get(id);
    }

    @PostMapping
    @PreAuthorize("@tenantAccess.can('PRODUCTS_WRITE')")
    @ResponseStatus(HttpStatus.CREATED)
    DiscountCodeView create(@PathVariable UUID tenantId, @RequestBody DiscountCodeInput input) {
        return codes.create(input);
    }

    @PutMapping("/{id}")
    @PreAuthorize("@tenantAccess.can('PRODUCTS_WRITE')")
    DiscountCodeView update(@PathVariable UUID tenantId, @PathVariable UUID id, @RequestBody DiscountCodeInput input) {
        return codes.update(id, input);
    }

    @GetMapping("/{id}/unique-codes")
    @PreAuthorize("@tenantAccess.can('PRODUCTS_READ')")
    DiscountCodes.UniqueCodes uniqueCodes(@PathVariable UUID tenantId, @PathVariable UUID id) {
        return codes.uniqueCodes(id);
    }

    /** New single-use codes and/or whether the discount's own code still works. */
    @PostMapping("/{id}/unique-codes")
    @PreAuthorize("@tenantAccess.can('PRODUCTS_WRITE')")
    DiscountCodes.UniqueCodes generateUnique(@PathVariable UUID tenantId, @PathVariable UUID id, @RequestBody DiscountCodes.GenerateUniqueInput input) {
        return codes.generateUnique(id, input);
    }

    @DeleteMapping("/{id}/unique-codes")
    @PreAuthorize("@tenantAccess.can('PRODUCTS_WRITE')")
    DiscountCodes.UniqueCodes deleteUnusedUnique(@PathVariable UUID tenantId, @PathVariable UUID id) {
        return codes.deleteUnusedUnique(id);
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("@tenantAccess.can('PRODUCTS_WRITE')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void delete(@PathVariable UUID tenantId, @PathVariable UUID id) {
        codes.delete(id);
    }
}
