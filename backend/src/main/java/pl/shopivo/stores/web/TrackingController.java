package pl.shopivo.stores.web;

import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.UUID;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import pl.shopivo.stores.StoreTracking;

/** Analytics and advertising tags of the store (panel: Integracje → Google Analytics, Tag Manager, Piksel Meta). */
@RestController
@RequestMapping("/api/v1/tenants/{tenantId}/tracking")
@Tag(name = "Stores")
class TrackingController {

    private final StoreTracking tracking;

    TrackingController(StoreTracking tracking) {
        this.tracking = tracking;
    }

    @GetMapping
    @PreAuthorize("@tenantAccess.can('STORE_READ')")
    StoreTracking.Tracking get(@PathVariable UUID tenantId) {
        return tracking.current();
    }

    @PutMapping
    @PreAuthorize("@tenantAccess.can('MARKETING_WRITE')")
    StoreTracking.Tracking update(@PathVariable UUID tenantId, @RequestBody StoreTracking.Tracking body) {
        return tracking.update(body);
    }
}
