package pl.shopivo.authentication.web;

import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.constraints.Size;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import pl.shopivo.authentication.internal.PlatformGoogleLogin;
import pl.shopivo.shared.security.SecurityUtils;
import pl.shopivo.shared.tenancy.TenantContext;

/** Platform administration of "Zaloguj się przez Google" for the merchant panel. Changes require PLATFORM_ADMIN. */
@RestController
@RequestMapping("/api/v1/admin/login-providers/google")
@Tag(name = "Platform administration")
@Validated
class AdminLoginProvidersController {

    private final PlatformGoogleLogin google;

    AdminLoginProvidersController(PlatformGoogleLogin google) {
        this.google = google;
    }

    record SaveRequest(boolean enabled, @Size(max = 200) String clientId, @Size(max = 300) String clientSecret) {
    }

    @GetMapping
    PlatformGoogleLogin.State state() {
        return google.state();
    }

    @PutMapping
    @PreAuthorize("hasRole('PLATFORM_ADMIN')")
    PlatformGoogleLogin.State save(@jakarta.validation.Valid @RequestBody SaveRequest request) {
        return TenantContext.callAsSystem(() -> google.save(request.enabled(), request.clientId(), request.clientSecret(),
                SecurityUtils.requireUser().id()));
    }
}
