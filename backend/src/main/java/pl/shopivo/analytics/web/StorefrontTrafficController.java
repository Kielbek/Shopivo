package pl.shopivo.analytics.web;

import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import java.time.Duration;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import pl.shopivo.analytics.Traffic;
import pl.shopivo.shared.error.RateLimitedException;
import pl.shopivo.shared.ratelimit.RateLimiter;
import pl.shopivo.shared.tenancy.TenantContext;
import pl.shopivo.stores.StorefrontTenants;

/**
 * The shop script's visit beacon (page views, adds to cart). Always answers 204: nothing is returned, a refused or
 * ignored beacon (bot, merchant's own preview, too many from one address) changes nothing for the visitor.
 */
@RestController
@RequestMapping("/api/v1/storefront")
@Tag(name = "Storefront")
class StorefrontTrafficController {

    private final StorefrontTenants storefront;
    private final Traffic traffic;
    private final RateLimiter rateLimiter;
    private final TransactionTemplate tx;

    StorefrontTrafficController(StorefrontTenants storefront, Traffic traffic, RateLimiter rateLimiter, TransactionTemplate tx) {
        this.storefront = storefront;
        this.traffic = traffic;
        this.rateLimiter = rateLimiter;
        this.tx = tx;
    }

    @PostMapping("/visits")
    ResponseEntity<Void> visit(HttpServletRequest request, @RequestBody(required = false) Traffic.Hit hit) {
        UUID tenant = storefront.resolvePublished(request);
        if (hit == null || storefront.isPreview(request, tenant)) return ResponseEntity.noContent().build();
        try {
            rateLimiter.consume("visits:" + request.getRemoteAddr(), 120, Duration.ofMinutes(1));
        } catch (RateLimitedException e) {
            return ResponseEntity.noContent().build();
        }
        String ua = request.getHeader("User-Agent");
        TenantContext.runInTenant(tenant, () -> tx.executeWithoutResult(s ->
                traffic.record(hit, request.getRemoteAddr(), ua, request.getServerName())));
        return ResponseEntity.noContent().build();
    }
}
