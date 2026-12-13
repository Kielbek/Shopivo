package pl.shopivo.activity.web;

import java.util.List;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import io.swagger.v3.oas.annotations.tags.Tag;
import pl.shopivo.activity.StoreActivity;
import pl.shopivo.tenants.TenantAccess;

@RestController
@Tag(name = "Store activity")
class StoreActivityController {

    private final StoreActivity activity;
    private final TenantAccess access;

    StoreActivityController(StoreActivity activity, TenantAccess access) {
        this.activity = activity;
        this.access = access;
    }

    /** The bell's feed: only kinds the member's role may see. */
    @GetMapping("/api/v1/tenants/{tenantId}/activity")
    @PreAuthorize("@tenantAccess.can('STORE_READ')")
    List<StoreActivity.Item> recent() {
        return activity.recent(new StoreActivity.Access(access.can("ORDERS_READ"), access.can("CUSTOMERS_READ"), access.can("PRODUCTS_READ")));
    }
}
