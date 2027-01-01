package pl.shopivo.catalog.web;

import java.util.Map;
import java.util.UUID;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;
import pl.shopivo.catalog.ProductDescriptions;

@RestController
class ProductAiController {

    private final ProductDescriptions descriptions;

    ProductAiController(ProductDescriptions descriptions) {
        this.descriptions = descriptions;
    }

    /** Whether the platform has the AI assistant turned on (the panel hides the button otherwise) and the store's credits. */
    @GetMapping("/api/v1/tenants/{tenantId}/ai/status")
    @PreAuthorize("@tenantAccess.can('PRODUCTS_READ')")
    Map<String, Object> status(@PathVariable UUID tenantId) {
        if (!descriptions.enabled()) return Map.of("descriptions", false);
        var c = descriptions.credits(tenantId);
        return Map.of("descriptions", true, "credits", Map.of("limit", c.limit(), "used", c.used(), "remaining", c.remaining(),
                "resetsAt", c.resetsAt()));
    }

    @PostMapping("/api/v1/tenants/{tenantId}/products/description-draft")
    @PreAuthorize("@tenantAccess.can('PRODUCTS_WRITE')")
    ProductDescriptions.Draft draft(@PathVariable UUID tenantId, @RequestBody ProductDescriptions.Brief brief) {
        return descriptions.write(brief);
    }
}
