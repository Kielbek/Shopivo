package pl.shopivo.orders.web;

import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import java.time.Duration;
import java.util.UUID;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RestController;
import pl.shopivo.orders.CartRecovery;
import pl.shopivo.orders.Carts;
import pl.shopivo.shared.ratelimit.RateLimiter;
import pl.shopivo.shared.tenancy.TenantContext;
import pl.shopivo.stores.StorefrontTenants;

/** Abandoned cart reminders: the checkout's contact on the cart, the restore link, the store's settings. */
@RestController
@Tag(name = "Storefront")
class CartRecoveryController {

    private final CartRecovery recovery;
    private final StorefrontTenants storefront;
    private final RateLimiter rateLimiter;

    CartRecoveryController(CartRecovery recovery, StorefrontTenants storefront, RateLimiter rateLimiter) {
        this.recovery = recovery;
        this.storefront = storefront;
        this.rateLimiter = rateLimiter;
    }

    record ContactRequest(String email, boolean marketingConsent) {
    }

    record TokenRequest(String token) {
    }

    record SettingsRequest(boolean enabled, int delayHours) {
    }

    @PutMapping("/api/v1/storefront/cart/contact")
    ResponseEntity<Void> contact(HttpServletRequest request, @RequestHeader("X-Cart-Token") String token, @RequestBody ContactRequest body) {
        UUID tenant = storefront.resolvePublished(request);
        rateLimiter.consume("cart-contact:" + request.getRemoteAddr(), 30, Duration.ofMinutes(10));
        TenantContext.runInTenant(tenant, () -> recovery.contact(token, body.email(), body.marketingConsent()));
        return ResponseEntity.noContent().cacheControl(CacheControl.noStore()).build();
    }

    @PostMapping("/api/v1/storefront/cart/recover")
    Carts.NewCart recover(HttpServletRequest request, @RequestBody TokenRequest body) {
        UUID tenant = storefront.resolvePublished(request);
        rateLimiter.consume("cart-recover:" + request.getRemoteAddr(), 20, Duration.ofMinutes(10));
        return TenantContext.callInTenant(tenant, () -> recovery.recover(body.token()));
    }

    @GetMapping("/api/v1/tenants/{tenantId}/marketing/cart-recovery")
    @PreAuthorize("@tenantAccess.can('MARKETING_WRITE')")
    CartRecovery.Settings settings(@PathVariable UUID tenantId) {
        return recovery.settings();
    }

    @PutMapping("/api/v1/tenants/{tenantId}/marketing/cart-recovery")
    @PreAuthorize("@tenantAccess.can('MARKETING_WRITE')")
    CartRecovery.Settings configure(@PathVariable UUID tenantId, @RequestBody SettingsRequest body) {
        return recovery.configure(body.enabled(), body.delayHours());
    }
}
