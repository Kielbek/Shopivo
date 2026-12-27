package pl.shopivo.stockalerts.web;

import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import java.time.Duration;
import java.util.Locale;
import java.util.UUID;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import pl.shopivo.shared.captcha.Captcha;
import pl.shopivo.shared.crypto.Tokens;
import pl.shopivo.shared.error.ApiException;
import pl.shopivo.shared.ratelimit.RateLimiter;
import pl.shopivo.shared.tenancy.TenantContext;
import pl.shopivo.stockalerts.StockAlerts;
import pl.shopivo.stores.StorefrontTenants;

@RestController
@Tag(name = "Back in stock")
class StockAlertsController {

    private final StockAlerts alerts;
    private final StorefrontTenants storefront;
    private final RateLimiter rateLimiter;
    private final Captcha captcha;

    StockAlertsController(StockAlerts alerts, StorefrontTenants storefront, RateLimiter rateLimiter, Captcha captcha) {
        this.alerts = alerts;
        this.storefront = storefront;
        this.rateLimiter = rateLimiter;
        this.captcha = captcha;
    }

    /** {@code website} is a honeypot: hidden from people, filled in by bots. */
    record AlertRequest(UUID variantId, String email, String website) {
    }

    /** The store comes from the Host header, never from the request body. */
    @PostMapping("/api/v1/storefront/stock-alerts")
    ResponseEntity<Void> subscribe(HttpServletRequest request, @RequestBody AlertRequest body) {
        if (!"shopivo".equals(request.getHeader("X-Requested-With"))) {
            throw new ApiException(HttpStatus.FORBIDDEN, "MISSING_HEADER", "Brak wymaganego nagłówka żądania.");
        }
        UUID tenant = storefront.resolvePublished(request);
        rateLimiter.consume("stock-alert-ip:" + request.getRemoteAddr(), 10, Duration.ofMinutes(10));
        captcha.verify(request.getHeader("X-Captcha-Token"), request.getRemoteAddr());
        if (body.website() != null && !body.website().isBlank()) {
            return ResponseEntity.accepted().cacheControl(CacheControl.noStore()).build();
        }
        String email = body.email() == null ? "" : body.email().strip().toLowerCase(Locale.ROOT);
        rateLimiter.consume("stock-alert-email:" + tenant + ":" + Tokens.sha256(email), 10, Duration.ofHours(1));
        TenantContext.runInTenant(tenant, () -> alerts.subscribe(body.variantId(), body.email()));
        return ResponseEntity.accepted().cacheControl(CacheControl.noStore()).build();
    }

    @GetMapping("/api/v1/tenants/{tenantId}/stock-alerts")
    @PreAuthorize("@tenantAccess.can('PRODUCTS_READ')")
    StockAlerts.Overview overview(@PathVariable UUID tenantId, @RequestParam(required = false) UUID productId,
            @RequestParam(defaultValue = "50") int limit) {
        return alerts.overview(productId, limit);
    }
}
