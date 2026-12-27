package pl.shopivo.stores;

import jakarta.servlet.http.HttpServletRequest;
import java.time.Duration;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Component;
import pl.shopivo.domains.StoreDomains;
import pl.shopivo.shared.error.NotFoundException;
import pl.shopivo.shared.ratelimit.RateLimiter;
import pl.shopivo.shared.usage.UsageRecorder;
import pl.shopivo.tenants.TenantMemberships;

/**
 * Resolves the store of a public storefront request from the Host header (never from client-supplied ids), applies the
 * per-IP rate limit, the availability policies (e.g. expired subscription) and records usage.
 */
@Component
public class StorefrontTenants {

    private static final String RESOLVED = StorefrontTenants.class.getName() + ".tenant";
    private static final String MODE = StorefrontTenants.class.getName() + ".mode";

    private final StoreDomains domains;
    private final TenantMemberships tenants;
    private final RateLimiter rateLimiter;
    private final List<StorefrontAvailabilityPolicy> availability;
    private final List<UsageRecorder> usage;
    private final Stores stores;
    private final StorePreviewTokens previews;
    private final StoreCurrencies currencies;
    /** The customer's currency chosen in the storefront (sent by the SSR server and the store's script). */
    public static final String CURRENCY_HEADER = "X-Shop-Currency";
    public static final String LANGUAGE_HEADER = "X-Shop-Language";
    private final StoreLanguages languages;
    private final com.github.benmanes.caffeine.cache.Cache<UUID, StoreStatus> statuses =
            com.github.benmanes.caffeine.cache.Caffeine.newBuilder().expireAfterWrite(Duration.ofSeconds(30)).maximumSize(50_000).build();

    StorefrontTenants(StoreDomains domains, TenantMemberships tenants, RateLimiter rateLimiter,
            List<StorefrontAvailabilityPolicy> availability, List<UsageRecorder> usage, Stores stores, StorePreviewTokens previews,
            StoreCurrencies currencies, StoreLanguages languages) {
        this.languages = languages;
        this.currencies = currencies;
        this.stores = stores;
        this.previews = previews;
        this.domains = domains;
        this.tenants = tenants;
        this.rateLimiter = rateLimiter;
        this.availability = availability;
        this.usage = usage;
    }

    public UUID resolve(HttpServletRequest request) {
        UUID tenantId = resolveAny(request);
        if (mode(request) == StorefrontAvailabilityPolicy.Mode.CLOSED) throw new NotFoundException("Sklep jest nieczynny.");
        return tenantId;
    }

    /**
     * How much of the store is served for this request ({@link #resolve} first). After the subscription ended:
     * {@code AFTER_SALES} (no new orders), later {@code CLOSED}.
     */
    public StorefrontAvailabilityPolicy.Mode mode(HttpServletRequest request) {
        return request.getAttribute(MODE) instanceof StorefrontAvailabilityPolicy.Mode m ? m : StorefrontAvailabilityPolicy.Mode.OPEN;
    }

    /**
     * Like {@link #resolve} but also for a closed store: only the store info endpoint, so the storefront can show
     * the "store closed" page with the seller's contact details.
     */
    public UUID resolveAny(HttpServletRequest request) {
        // Resolved once per request: the response cache resolves first, the controller then gets the same store
        // without counting the request twice against the limit and the usage.
        if (request.getAttribute(RESOLVED) instanceof UUID resolved) return resolved;
        // Keyed by client IP only: the host is attacker-controlled and would allow bypassing the limit.
        rateLimiter.consume("storefront:" + request.getRemoteAddr(), 600, Duration.ofMinutes(1));
        UUID tenantId = domains.resolveTenant(request.getServerName()).filter(tenants::isTenantActive)
                .orElseThrow(NotFoundException::new);
        // The most restrictive policy wins
        StorefrontAvailabilityPolicy.Mode mode = availability.stream().map(p -> p.mode(tenantId))
                .max(java.util.Comparator.naturalOrder()).orElse(StorefrontAvailabilityPolicy.Mode.OPEN);
        request.setAttribute(MODE, mode);
        usage.forEach(u -> u.record(tenantId, "storefront.requests", 1));
        currencies.bindRequested(tenantId, request.getHeader(CURRENCY_HEADER));
        languages.bindRequested(tenantId, request.getHeader(LANGUAGE_HEADER), isPreview(request, tenantId));
        request.setAttribute(RESOLVED, tenantId);
        return tenantId;
    }

    /**
     * Like {@link #resolve} but only for a published store — or for someone holding a valid preview token
     * ({@code X-Store-Preview}). Catalogue, cart and checkout use this; the store info endpoint does not.
     */
    public UUID resolvePublished(HttpServletRequest request) {
        UUID tenantId = resolve(request);
        if (pl.shopivo.shared.cache.Caches.get(statuses, tenantId, id -> pl.shopivo.shared.tenancy.TenantContext.callInTenant(id, () -> stores.current().status()))
                != StoreStatus.PUBLISHED && !isPreview(request, tenantId)) {
            throw new pl.shopivo.shared.error.ApiException(org.springframework.http.HttpStatus.NOT_FOUND, "STORE_NOT_PUBLISHED",
                    "Sklep jest w przygotowaniu.");
        }
        return tenantId;
    }

    /**
     * Like {@link #resolvePublished} for what sells: catalogue, cart, checkout, marketing sign-ups. After the
     * subscription ended these are refused while customers of past orders are still served (account, order status,
     * payment of an order already placed, returns, downloads, contact, legal pages).
     */
    public UUID resolveForSale(HttpServletRequest request) {
        UUID tenantId = resolvePublished(request);
        if (mode(request) != StorefrontAvailabilityPolicy.Mode.OPEN && !isPreview(request, tenantId)) {
            throw new pl.shopivo.shared.error.ApiException(org.springframework.http.HttpStatus.CONFLICT, "STORE_SALES_PAUSED",
                    "Sklep nie przyjmuje teraz zamówień.");
        }
        return tenantId;
    }

    public boolean isPreview(HttpServletRequest request, UUID tenantId) {
        return previews.isValid(request.getHeader("X-Store-Preview"), tenantId);
    }

    /** Called after publish/unpublish on this node (other nodes follow within 30 s). */
    public void evict(UUID tenantId) {
        statuses.invalidate(tenantId);
    }
}
