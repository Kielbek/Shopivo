package pl.shopivo.contact.web;

import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import java.time.Duration;
import java.util.Locale;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import pl.shopivo.contact.ContactMessages;
import pl.shopivo.shared.captcha.Captcha;
import pl.shopivo.shared.crypto.Tokens;
import pl.shopivo.shared.error.ApiException;
import pl.shopivo.shared.ratelimit.RateLimiter;
import pl.shopivo.shared.security.SecurityUtils;
import pl.shopivo.shared.web.PageResponse;

@RestController
@Tag(name = "Contact")
class ContactController {

    private final ContactMessages messages;
    private final RateLimiter rateLimiter;
    private final Captcha captcha;

    private final Operator operator;

    ContactController(ContactMessages messages, RateLimiter rateLimiter, Captcha captcha,
            @Value("${shopivo.operator.name:}") String name, @Value("${shopivo.operator.address:}") String address,
            @Value("${shopivo.operator.tax-id:}") String taxId, @Value("${shopivo.operator.registry:}") String registry,
            @Value("${shopivo.operator.email:}") String email, @Value("${shopivo.operator.hosting-provider:}") String hostingProvider,
            @Value("${shopivo.operator.mail-provider:}") String mailProvider) {
        this.messages = messages;
        this.rateLimiter = rateLimiter;
        this.captcha = captcha;
        this.operator = new Operator(blank(name), blank(address), blank(taxId), blank(registry), blank(email),
                blank(hostingProvider), blank(mailProvider));
    }

    private static String blank(String v) {
        return v == null || v.isBlank() ? null : v.strip();
    }

    /**
     * Who runs the platform and the providers it entrusts data to (hosting, e-mail delivery), for its terms, privacy and
     * cookie policies and the data processing agreement. Comes from
     * configuration only ({@code shopivo.operator.*}); a missing value is {@code null} and the pages show it as missing.
     */
    record Operator(String name, String address, String taxId, String registry, String email, String hostingProvider,
            String mailProvider) {
    }

    @GetMapping("/api/v1/legal/operator")
    ResponseEntity<Operator> operator() {
        return ResponseEntity.ok().cacheControl(CacheControl.maxAge(Duration.ofMinutes(5))).body(operator);
    }

    /** {@code website} is a honeypot: hidden from people, filled in by bots. */
    record ContactRequest(String name, String email, ContactMessages.Topic topic, String message, String website) {
    }

    record FormConfig(String captchaSiteKey) {
    }

    @GetMapping("/api/v1/contact")
    ResponseEntity<FormConfig> config() {
        return ResponseEntity.ok().cacheControl(CacheControl.maxAge(Duration.ofMinutes(5))).body(new FormConfig(captcha.siteKey()));
    }

    @PostMapping("/api/v1/contact")
    ResponseEntity<Void> send(HttpServletRequest request, @RequestBody ContactRequest body) {
        if (!"shopivo".equals(request.getHeader("X-Requested-With"))) {
            throw new ApiException(HttpStatus.FORBIDDEN, "MISSING_HEADER", "Brak wymaganego nagłówka żądania.");
        }
        rateLimiter.consume("contact-ip:" + request.getRemoteAddr(), 5, Duration.ofMinutes(30));
        captcha.verify(request.getHeader("X-Captcha-Token"), request.getRemoteAddr());
        if (body.website() != null && !body.website().isBlank()) {
            // A bot: answered like a success, nothing stored or sent.
            return ResponseEntity.accepted().cacheControl(CacheControl.noStore()).build();
        }
        String email = body.email() == null ? "" : body.email().strip().toLowerCase(Locale.ROOT);
        rateLimiter.consume("contact-email:" + Tokens.sha256(email), 3, Duration.ofHours(1));
        messages.submit(new ContactMessages.NewMessage(body.name(), body.email(), body.topic(), body.message()));
        return ResponseEntity.accepted().cacheControl(CacheControl.noStore()).build();
    }

    // ------------------------------------------------------------------------------------------------ platform staff

    record Overview(long unhandled) {
    }

    record HandledRequest(boolean handled) {
    }

    @GetMapping("/api/v1/admin/contact-messages")
    PageResponse<ContactMessages.Message> list(@RequestParam(required = false) Boolean handled,
            @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "25") int size) {
        return PageResponse.of(messages.list(handled, PageRequest.of(Math.max(page, 0), Math.clamp(size, 1, 100))), m -> m);
    }

    @GetMapping("/api/v1/admin/contact-messages/summary")
    Overview summary() {
        return new Overview(messages.unhandled());
    }

    @PutMapping("/api/v1/admin/contact-messages/{id}/handled")
    @PreAuthorize("hasAnyRole('PLATFORM_ADMIN', 'PLATFORM_SUPPORT')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void handled(@PathVariable UUID id, @RequestBody HandledRequest body) {
        messages.setHandled(id, body.handled(), SecurityUtils.requireUser().id());
    }
}
