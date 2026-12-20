package pl.shopivo.recommendations.web;

import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.UUID;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import pl.shopivo.recommendations.RecommendationControls;

/** Per-product recommendation settings in the merchant panel. The tenant comes from the verified membership. */
@RestController
@RequestMapping("/api/v1/tenants/{tenantId}/products/{productId}/recommendations")
@Tag(name = "Catalogue")
class RecommendationControlsController {

    private final RecommendationControls controls;

    RecommendationControlsController(RecommendationControls controls) {
        this.controls = controls;
    }

    record UpdateRequest(Boolean excluded, @Size(max = 20) List<UUID> relatedIds) {
    }

    @GetMapping
    @PreAuthorize("@tenantAccess.can('PRODUCTS_READ')")
    RecommendationControls.Settings get(@PathVariable UUID tenantId, @PathVariable UUID productId) {
        return controls.get(productId);
    }

    @PutMapping
    @PreAuthorize("@tenantAccess.can('PRODUCTS_WRITE')")
    RecommendationControls.Settings update(@PathVariable UUID tenantId, @PathVariable UUID productId, @Valid @RequestBody UpdateRequest body) {
        return controls.update(productId, Boolean.TRUE.equals(body.excluded()), body.relatedIds());
    }
}
