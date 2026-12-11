package pl.shopivo.marketplaces.web;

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
import pl.shopivo.marketplaces.BaseLinker;
import pl.shopivo.shared.security.SecurityUtils;

/** BaseLinker on the merchant's own account: connect with an API token, choose where to write, synchronise. */
@RestController
@RequestMapping("/api/v1/tenants/{tenantId}/integrations/baselinker")
@Tag(name = "Marketplaces")
@RequiresPlanFeature(PlanFeature.EXTERNAL_INTEGRATIONS)
class BaseLinkerController {

    private final BaseLinker baseLinker;

    BaseLinkerController(BaseLinker baseLinker) {
        this.baseLinker = baseLinker;
    }

    record TokenRequest(String token) {
    }

    record SettingsRequest(long inventoryId, long priceGroupId, String warehouseId, boolean enabled, long version) {
    }

    @GetMapping
    @PreAuthorize("@tenantAccess.can('STORE_READ')")
    BaseLinker.Settings get(@PathVariable UUID tenantId) {
        return baseLinker.settings();
    }

    @GetMapping("/catalogues")
    @PreAuthorize("@tenantAccess.can('STORE_SETTINGS_WRITE')")
    List<BaseLinker.Catalogue> catalogues(@PathVariable UUID tenantId) {
        return baseLinker.catalogues();
    }

    /** Saves the token (checked against BaseLinker first); answers with the account's catalogues to choose from. */
    @PutMapping("/token")
    @PreAuthorize("@tenantAccess.can('STORE_SETTINGS_WRITE')")
    List<BaseLinker.Catalogue> connect(@PathVariable UUID tenantId, @RequestBody TokenRequest request) {
        return baseLinker.connect(request.token(), SecurityUtils.requireUser().id());
    }

    @PutMapping("/settings")
    @PreAuthorize("@tenantAccess.can('STORE_SETTINGS_WRITE')")
    BaseLinker.Settings configure(@PathVariable UUID tenantId, @RequestBody SettingsRequest r) {
        return baseLinker.configure(r.inventoryId(), r.priceGroupId(), r.warehouseId(), r.enabled(), r.version(), SecurityUtils.requireUser().id());
    }

    @PostMapping("/sync")
    @PreAuthorize("@tenantAccess.can('STORE_SETTINGS_WRITE')")
    BaseLinker.SyncResult sync(@PathVariable UUID tenantId) {
        return baseLinker.sync();
    }

    @DeleteMapping
    @PreAuthorize("@tenantAccess.can('STORE_SETTINGS_WRITE')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void disconnect(@PathVariable UUID tenantId) {
        baseLinker.disconnect(SecurityUtils.requireUser().id());
    }
}
