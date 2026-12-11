package pl.shopivo.marketplaces.web;

import pl.shopivo.shared.plan.PlanFeature;
import pl.shopivo.shared.plan.RequiresPlanFeature;

import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import pl.shopivo.marketplaces.Allegro;
import pl.shopivo.shared.ratelimit.RateLimiter;

/** Allegro: sign-in with Allegro, offers from products, synchronisation. */
@RestController
@Tag(name = "Marketplaces")
@RequiresPlanFeature(PlanFeature.EXTERNAL_INTEGRATIONS)
class AllegroController {

    private final Allegro allegro;
    private final RateLimiter rateLimiter;

    AllegroController(Allegro allegro, RateLimiter rateLimiter) {
        this.allegro = allegro;
        this.rateLimiter = rateLimiter;
    }

    record EnabledRequest(boolean enabled, long version) {
    }

    @GetMapping("/api/v1/tenants/{tenantId}/integrations/allegro")
    @PreAuthorize("@tenantAccess.can('STORE_READ')")
    Allegro.Settings get(@PathVariable UUID tenantId) {
        return allegro.settings();
    }

    /** The Allegro sign-in address for this store. */
    @PostMapping("/api/v1/tenants/{tenantId}/integrations/allegro/connect")
    @PreAuthorize("@tenantAccess.can('STORE_SETTINGS_WRITE')")
    Map<String, String> connect(@PathVariable UUID tenantId) {
        return Map.of("url", allegro.connectUrl());
    }

    @PutMapping("/api/v1/tenants/{tenantId}/integrations/allegro/settings")
    @PreAuthorize("@tenantAccess.can('STORE_SETTINGS_WRITE')")
    Allegro.Settings settings(@PathVariable UUID tenantId, @RequestBody EnabledRequest r) {
        return allegro.setEnabled(r.enabled(), r.version());
    }

    @PostMapping("/api/v1/tenants/{tenantId}/integrations/allegro/sync")
    @PreAuthorize("@tenantAccess.can('STORE_SETTINGS_WRITE')")
    Allegro.SyncResult sync(@PathVariable UUID tenantId) {
        return allegro.sync();
    }

    @DeleteMapping("/api/v1/tenants/{tenantId}/integrations/allegro")
    @PreAuthorize("@tenantAccess.can('STORE_SETTINGS_WRITE')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void disconnect(@PathVariable UUID tenantId) {
        allegro.disconnect();
    }

    @GetMapping("/api/v1/tenants/{tenantId}/products/{productId}/allegro")
    @PreAuthorize("@tenantAccess.can('PRODUCTS_READ')")
    List<Allegro.OfferView> offers(@PathVariable UUID tenantId, @PathVariable UUID productId) {
        return allegro.offers(productId);
    }

    /** "Wystaw na Allegro": an offer for each variant with an EAN that has none yet. */
    @PostMapping("/api/v1/tenants/{tenantId}/products/{productId}/allegro")
    @PreAuthorize("@tenantAccess.can('PRODUCTS_WRITE')")
    List<Allegro.OfferView> list(@PathVariable UUID tenantId, @PathVariable UUID productId) {
        return allegro.list(productId);
    }

    /** Allegro's redirect after the seller signs in (public; the one-use state ties it to the store). */
    @GetMapping("/api/v1/oauth/allegro/callback")
    ResponseEntity<Void> callback(@RequestParam(required = false) String state, @RequestParam(required = false) String code,
            @RequestParam(required = false) String error, HttpServletRequest request) {
        rateLimiter.consume("allegro-oauth:" + request.getRemoteAddr(), 30, Duration.ofMinutes(1));
        return ResponseEntity.status(302).header(HttpHeaders.LOCATION, allegro.callback(state, code, error)).build();
    }
}
