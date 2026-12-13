package pl.shopivo.shipping.web;

import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import pl.shopivo.shared.ratelimit.RateLimiter;
import pl.shopivo.shared.security.SecurityUtils;
import pl.shopivo.shared.tenancy.TenantContext;
import pl.shopivo.shipping.FurgonetkaOrderFeed;

/**
 * Furgonetka.pl "Własne": the panel generates the token; Furgonetka calls {@code …/webhooks/furgonetka/{tenantId}/orders}
 * (no session or CSRF — authenticity is the store's token in the Authorization header).
 */
@RestController
@Tag(name = "Shipping")
class FurgonetkaFeedController {

    private final FurgonetkaOrderFeed feed;
    private final RateLimiter rateLimiter;

    FurgonetkaFeedController(FurgonetkaOrderFeed feed, RateLimiter rateLimiter) {
        this.feed = feed;
        this.rateLimiter = rateLimiter;
    }

    // ---- panel ------------------------------------------------------------------------------------------------------

    @GetMapping("/api/v1/tenants/{tenantId}/furgonetka-feed")
    @PreAuthorize("@tenantAccess.can('STORE_SETTINGS_WRITE')")
    FurgonetkaOrderFeed.Settings settings(@PathVariable UUID tenantId) {
        return feed.settings();
    }

    @PostMapping("/api/v1/tenants/{tenantId}/furgonetka-feed/token")
    @PreAuthorize("@tenantAccess.can('STORE_SETTINGS_WRITE')")
    FurgonetkaOrderFeed.Settings token(@PathVariable UUID tenantId) {
        return feed.generateToken(SecurityUtils.requireUser().id());
    }

    @DeleteMapping("/api/v1/tenants/{tenantId}/furgonetka-feed")
    @PreAuthorize("@tenantAccess.can('STORE_SETTINGS_WRITE')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void disable(@PathVariable UUID tenantId) {
        feed.disable(SecurityUtils.requireUser().id());
    }

    // ---- Furgonetka -------------------------------------------------------------------------------------------------

    @GetMapping(value = "/api/v1/webhooks/furgonetka/{tenantId}/orders", produces = MediaType.APPLICATION_JSON_VALUE)
    List<Map<String, Object>> orders(@PathVariable UUID tenantId, @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization,
            @RequestParam(required = false) String datetime, @RequestParam(required = false) Integer limit, HttpServletRequest request) {
        rateLimiter.consume("furgonetka-feed:" + request.getRemoteAddr(), 120, Duration.ofMinutes(1));
        return TenantContext.callInTenant(tenantId, () -> feed.orders(authorization, datetime, limit));
    }

    record TrackingBody(Tracking tracking) {
        record Tracking(String number, String courierService) {
        }
    }

    @PostMapping("/api/v1/webhooks/furgonetka/{tenantId}/orders/{sourceOrderId}/tracking_number")
    ResponseEntity<Map<String, Object>> tracking(@PathVariable UUID tenantId, @PathVariable String sourceOrderId,
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization, @RequestBody(required = false) TrackingBody body,
            HttpServletRequest request) {
        rateLimiter.consume("furgonetka-feed:" + request.getRemoteAddr(), 120, Duration.ofMinutes(1));
        TrackingBody.Tracking t = body == null || body.tracking() == null ? new TrackingBody.Tracking(null, null) : body.tracking();
        TenantContext.runInTenant(tenantId, () -> feed.trackingNumber(authorization, sourceOrderId, t.number(), t.courierService()));
        return ResponseEntity.ok(Map.of());
    }

    @ExceptionHandler(FurgonetkaOrderFeed.Unauthorized.class)
    ResponseEntity<Map<String, Object>> unauthorized() {
        return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Unauthorized"));
    }
}
