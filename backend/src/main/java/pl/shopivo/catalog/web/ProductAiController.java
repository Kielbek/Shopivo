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

    /** Whether the platform has the AI assistant turned on (the panel hides the button otherwise). */
    @GetMapping("/api/v1/tenants/{tenantId}/ai/status")
    @PreAuthorize("@tenantAccess.can('PRODUCTS_READ')")
    Map<String, Boolean> status(@PathVariable UUID tenantId) {
        return Map.of("descriptions", descriptions.enabled());
    }

    @PostMapping("/api/v1/tenants/{tenantId}/products/description-draft")
    @PreAuthorize("@tenantAccess.can('PRODUCTS_WRITE')")
    ProductDescriptions.Draft draft(@PathVariable UUID tenantId, @RequestBody ProductDescriptions.Brief brief) {
        return descriptions.write(brief);
    }
}
