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
import pl.shopivo.stores.StorePreferences;

/** Ustawienia → Sklep i zakupy: each settings page saves only its own group. */
@RestController
@RequestMapping("/api/v1/tenants/{tenantId}/preferences")
@Tag(name = "Stores")
class PreferencesController {

    private final StorePreferences preferences;

    PreferencesController(StorePreferences preferences) {
        this.preferences = preferences;
    }

    @GetMapping
    @PreAuthorize("@tenantAccess.can('STORE_READ')")
    StorePreferences.View get(@PathVariable UUID tenantId) {
        return preferences.current();
    }

    @PutMapping("/catalog")
    @PreAuthorize("@tenantAccess.can('STORE_SETTINGS_WRITE')")
    StorePreferences.View catalog(@PathVariable UUID tenantId, @RequestBody StorePreferences.Catalog body) {
        return preferences.saveCatalog(body);
    }

    @PutMapping("/checkout")
    @PreAuthorize("@tenantAccess.can('STORE_SETTINGS_WRITE')")
    StorePreferences.View checkout(@PathVariable UUID tenantId, @RequestBody StorePreferences.Checkout body) {
        return preferences.saveCheckout(body);
    }

    @PutMapping("/aftersale")
    @PreAuthorize("@tenantAccess.can('STORE_SETTINGS_WRITE')")
    StorePreferences.View aftersale(@PathVariable UUID tenantId, @RequestBody StorePreferences.Aftersale body) {
        return preferences.saveAftersale(body);
    }
}
