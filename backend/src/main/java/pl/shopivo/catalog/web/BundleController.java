package pl.shopivo.catalog.web;

import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.List;
import java.util.UUID;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import pl.shopivo.catalog.Bundles;

/** The composition of a product bundle (empty for a normal product). */
@RestController
@RequestMapping("/api/v1/tenants/{tenantId}/products/{id}/bundle")
@Tag(name = "Catalogue")
class BundleController {

    private final Bundles bundles;

    BundleController(Bundles bundles) {
        this.bundles = bundles;
    }

    record BundleRequest(List<Bundles.ComponentInput> components) {
    }

    @GetMapping
    @PreAuthorize("@tenantAccess.can('PRODUCTS_READ')")
    Bundles.BundleView get(@PathVariable UUID tenantId, @PathVariable UUID id) {
        return bundles.get(id);
    }

    @PutMapping
    @PreAuthorize("@tenantAccess.can('PRODUCTS_WRITE')")
    Bundles.BundleView set(@PathVariable UUID tenantId, @PathVariable UUID id, @RequestBody BundleRequest body) {
        return bundles.set(id, body.components());
    }
}
