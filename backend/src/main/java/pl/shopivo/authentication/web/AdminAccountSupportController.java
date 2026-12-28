package pl.shopivo.authentication.web;

import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import pl.shopivo.authentication.internal.AuthenticationService;
import pl.shopivo.authentication.internal.MfaService;
import pl.shopivo.shared.error.BusinessRuleException;
import pl.shopivo.shared.security.SecurityUtils;

/**
 * Account help from platform staff. Support may send a password reset link (it goes to the account's own mailbox);
 * turning two-step verification off is for administrators only.
 */
@RestController
@RequestMapping("/api/v1/admin/users/{userId}")
@Tag(name = "Platform administration")
class AdminAccountSupportController {

    private final AuthenticationService auth;
    private final MfaService mfa;

    AdminAccountSupportController(AuthenticationService auth, MfaService mfa) {
        this.auth = auth;
        this.mfa = mfa;
    }

    @PostMapping("/password-reset")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void sendPasswordReset(@PathVariable UUID userId) {
        auth.sendPasswordResetByStaff(userId);
    }

    @PostMapping("/mfa-reset")
    @PreAuthorize("hasRole('PLATFORM_ADMIN')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void resetMfa(@PathVariable UUID userId) {
        if (userId.equals(SecurityUtils.requireUser().id())) {
            throw new BusinessRuleException("CANNOT_RESET_OWN_MFA", "Własną weryfikację dwuetapową wyłączysz w ustawieniach konta.");
        }
        mfa.resetByStaff(userId);
    }
}
