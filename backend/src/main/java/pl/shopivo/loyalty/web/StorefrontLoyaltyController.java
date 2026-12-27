package pl.shopivo.loyalty.web;

import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import java.time.Duration;
import java.util.UUID;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import pl.shopivo.accounts.CustomerAccounts;
import pl.shopivo.loyalty.Loyalty;
import pl.shopivo.shared.error.ApiException;
import pl.shopivo.shared.ratelimit.RateLimiter;
import pl.shopivo.shared.tenancy.TenantContext;
import pl.shopivo.stores.StorefrontTenants;

/** Points of the signed-in customer and exchanging them for a discount code. */
@RestController
@RequestMapping("/api/v1/storefront/account/loyalty")
@Tag(name = "Storefront")
class StorefrontLoyaltyController {

    private static final String COOKIE = "shopivo_customer";

    private final Loyalty loyalty;
    private final CustomerAccounts accounts;
    private final StorefrontTenants storefront;
    private final RateLimiter rateLimiter;

    StorefrontLoyaltyController(Loyalty loyalty, CustomerAccounts accounts, StorefrontTenants storefront, RateLimiter rateLimiter) {
        this.loyalty = loyalty;
        this.accounts = accounts;
        this.storefront = storefront;
        this.rateLimiter = rateLimiter;
    }

    record RedeemRequest(int units) {
    }

    @GetMapping
    ResponseEntity<Loyalty.AccountView> view(HttpServletRequest request) {
        UUID tenant = guard(request);
        UUID id = signedIn(tenant, request);
        return noStore(TenantContext.callInTenant(tenant, () -> loyalty.account(id)));
    }

    @PostMapping("/redeem")
    ResponseEntity<Loyalty.RewardCode> redeem(HttpServletRequest request, @RequestBody RedeemRequest body) {
        UUID tenant = guard(request);
        UUID id = signedIn(tenant, request);
        rateLimiter.consume("loyalty-redeem:" + tenant + ":" + id, 10, Duration.ofHours(1));
        return noStore(TenantContext.callInTenant(tenant, () -> loyalty.redeem(id, body.units())));
    }

    private UUID guard(HttpServletRequest request) {
        if (!"shopivo".equals(request.getHeader("X-Requested-With"))) {
            throw new ApiException(HttpStatus.FORBIDDEN, "MISSING_HEADER", "Brak wymaganego nagłówka żądania.");
        }
        return storefront.resolvePublished(request);
    }

    private UUID signedIn(UUID tenant, HttpServletRequest request) {
        String token = null;
        if (request.getCookies() != null) {
            for (Cookie c : request.getCookies()) if (COOKIE.equals(c.getName())) token = c.getValue();
        }
        String t = token;
        return TenantContext.callInTenant(tenant, () -> accounts.session(t)).map(CustomerAccounts.Account::id)
                .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "NOT_SIGNED_IN", "Zaloguj się, aby kontynuować."));
    }

    private static <T> ResponseEntity<T> noStore(T body) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore().cachePrivate()).body(body);
    }
}
