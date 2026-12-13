package pl.shopivo.storepayments.web;

import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.constraints.Size;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import pl.shopivo.shared.security.SecurityUtils;
import pl.shopivo.storepayments.StripePlatformSettings;

/** Stripe Connect of the platform in the admin panel (key, webhook, platform fee). Secrets are write-only. */
@RestController
@RequestMapping("/api/v1/admin/stripe-connect")
@Tag(name = "Platform administration")
@Validated
class AdminStripeController {

    private final StripePlatformSettings settings;

    AdminStripeController(StripePlatformSettings settings) {
        this.settings = settings;
    }

    record SaveRequest(@Size(max = 300) String secretKey, int applicationFeeBps, boolean confirmAccountChange) {
    }

    @GetMapping
    StripePlatformSettings.State state() {
        return settings.state();
    }

    @PutMapping
    @PreAuthorize("hasRole('PLATFORM_ADMIN')")
    StripePlatformSettings.State save(@jakarta.validation.Valid @RequestBody SaveRequest request) {
        return settings.save(request.secretKey(), request.applicationFeeBps(), request.confirmAccountChange(), SecurityUtils.requireUser().id());
    }

    @PostMapping("/webhook")
    @PreAuthorize("hasRole('PLATFORM_ADMIN')")
    StripePlatformSettings.State webhook() {
        return settings.registerWebhook(SecurityUtils.requireUser().id());
    }

    @DeleteMapping
    @PreAuthorize("hasRole('PLATFORM_ADMIN')")
    StripePlatformSettings.State remove() {
        return settings.remove(SecurityUtils.requireUser().id());
    }
}
