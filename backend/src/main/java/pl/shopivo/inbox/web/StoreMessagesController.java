package pl.shopivo.inbox.web;

import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import java.time.Duration;
import java.util.Locale;
import java.util.UUID;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.CacheControl;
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
import pl.shopivo.inbox.StoreMessages;
import pl.shopivo.shared.captcha.Captcha;
import pl.shopivo.shared.crypto.Tokens;
import pl.shopivo.shared.error.ApiException;
import pl.shopivo.shared.ratelimit.RateLimiter;
import pl.shopivo.shared.security.SecurityUtils;
import pl.shopivo.shared.tenancy.TenantContext;
import pl.shopivo.shared.web.PageResponse;
import pl.shopivo.stores.StorefrontTenants;

@RestController
@Tag(name = "Store messages")
class StoreMessagesController {

    private final StoreMessages messages;
    private final StorefrontTenants storefront;
    private final RateLimiter rateLimiter;
    private final Captcha captcha;

    StoreMessagesController(StoreMessages messages, StorefrontTenants storefront, RateLimiter rateLimiter, Captcha captcha) {
        this.messages = messages;
        this.storefront = storefront;
        this.rateLimiter = rateLimiter;
        this.captcha = captcha;
    }

    // ------------------------------------------------------------------------------------------------ storefront

    /** {@code website} is a honeypot: hidden from people, filled in by bots. */
    record ContactRequest(String name, String email, String phone, String orderNumber, String subject, String message, String website) {
    }

    @PostMapping("/api/v1/storefront/contact")
    ResponseEntity<Void> send(HttpServletRequest request, @RequestBody ContactRequest body) {
        if (!"shopivo".equals(request.getHeader("X-Requested-With"))) {
            throw new ApiException(HttpStatus.FORBIDDEN, "MISSING_HEADER", "Brak wymaganego nagłówka żądania.");
        }
        UUID tenant = storefront.resolvePublished(request);
        rateLimiter.consume("store-contact-ip:" + request.getRemoteAddr(), 5, Duration.ofMinutes(30));
        captcha.verify(request.getHeader("X-Captcha-Token"), request.getRemoteAddr());
        if (body.website() != null && !body.website().isBlank()) {
            // A bot: answered like a success, nothing stored or sent.
            return ResponseEntity.accepted().cacheControl(CacheControl.noStore()).build();
        }
        String email = body.email() == null ? "" : body.email().strip().toLowerCase(Locale.ROOT);
        rateLimiter.consume("store-contact-email:" + tenant + ":" + Tokens.sha256(email), 3, Duration.ofHours(1));
        TenantContext.runInTenant(tenant, () -> messages.submit(new StoreMessages.NewMessage(body.name(), body.email(), body.phone(),
                body.orderNumber(), body.subject(), body.message())));
        return ResponseEntity.accepted().cacheControl(CacheControl.noStore()).build();
    }

    // ------------------------------------------------------------------------------------------------ panel

    record ReplyRequest(String body) {
    }

    record FlagRequest(boolean value) {
    }

    @GetMapping("/api/v1/tenants/{tenantId}/messages")
    @PreAuthorize("@tenantAccess.can('CUSTOMERS_READ')")
    PageResponse<StoreMessages.Summary> list(@PathVariable UUID tenantId, @RequestParam(required = false) StoreMessages.Filter filter,
            @RequestParam(required = false) String q, @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "25") int size) {
        return PageResponse.of(messages.list(filter, q, PageRequest.of(Math.max(page, 0), Math.clamp(size, 1, 100))), m -> m);
    }

    @GetMapping("/api/v1/tenants/{tenantId}/messages/summary")
    @PreAuthorize("@tenantAccess.can('CUSTOMERS_READ')")
    StoreMessages.Counts summary(@PathVariable UUID tenantId) {
        return messages.counts();
    }

    /** Opening a message marks it read. */
    @GetMapping("/api/v1/tenants/{tenantId}/messages/{id}")
    @PreAuthorize("@tenantAccess.can('CUSTOMERS_READ')")
    StoreMessages.Message get(@PathVariable UUID tenantId, @PathVariable UUID id) {
        return messages.open(id);
    }

    @PostMapping("/api/v1/tenants/{tenantId}/messages/{id}/replies")
    @PreAuthorize("@tenantAccess.can('CUSTOMERS_WRITE')")
    StoreMessages.Message reply(@PathVariable UUID tenantId, @PathVariable UUID id, @RequestBody ReplyRequest body) {
        return messages.reply(id, body.body(), SecurityUtils.requireUser().id());
    }

    @PutMapping("/api/v1/tenants/{tenantId}/messages/{id}/read")
    @PreAuthorize("@tenantAccess.can('CUSTOMERS_READ')")
    StoreMessages.Message read(@PathVariable UUID tenantId, @PathVariable UUID id, @RequestBody FlagRequest body) {
        return messages.setRead(id, body.value());
    }

    @PutMapping("/api/v1/tenants/{tenantId}/messages/{id}/archived")
    @PreAuthorize("@tenantAccess.can('CUSTOMERS_WRITE')")
    StoreMessages.Message archive(@PathVariable UUID tenantId, @PathVariable UUID id, @RequestBody FlagRequest body) {
        return messages.setArchived(id, body.value());
    }

    @DeleteMapping("/api/v1/tenants/{tenantId}/messages/{id}")
    @PreAuthorize("@tenantAccess.can('CUSTOMERS_WRITE')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void delete(@PathVariable UUID tenantId, @PathVariable UUID id) {
        messages.delete(id);
    }
}
