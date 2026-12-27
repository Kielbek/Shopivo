package pl.shopivo.authentication.web;

import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.UUID;
import java.io.IOException;
import java.time.Duration;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import pl.shopivo.authentication.internal.AuthenticationService;
import pl.shopivo.authentication.internal.MfaService;
import pl.shopivo.authentication.internal.SessionService;
import pl.shopivo.authentication.internal.OAuthLinkIntent;
import pl.shopivo.authentication.internal.SignInMethods;
import pl.shopivo.users.UserAvatars;
import pl.shopivo.shared.error.BusinessRuleException;
import pl.shopivo.shared.security.CurrentUser;
import pl.shopivo.shared.security.SecurityUtils;
import pl.shopivo.users.PanelTheme;
import pl.shopivo.users.UserAccounts;
import pl.shopivo.users.UserView;

@RestController
@RequestMapping("/api/v1/account")
@Tag(name = "Account")
class AccountController {

    private final UserAccounts users;
    private final AuthenticationService auth;
    private final SessionService sessions;
    private final MfaService mfa;
    private final UserAvatars avatars;
    private final SignInMethods signInMethods;
    private final OAuthLinkIntent linkIntent;

    AccountController(UserAccounts users, AuthenticationService auth, SessionService sessions, MfaService mfa, UserAvatars avatars,
            SignInMethods signInMethods, OAuthLinkIntent linkIntent) {
        this.linkIntent = linkIntent;
        this.signInMethods = signInMethods;
        this.avatars = avatars;
        this.users = users;
        this.auth = auth;
        this.sessions = sessions;
        this.mfa = mfa;
    }

    record ProfileRequest(@NotBlank @Size(max = 100) String firstName, @NotBlank @Size(max = 100) String lastName,
            @Pattern(regexp = "pl-PL|en-US") String locale) {
    }

    record ThemeRequest(@NotNull PanelTheme theme) {
    }

    record ChangePasswordRequest(@NotBlank @Size(max = 128) String currentPassword,
            @NotBlank @Size(max = 128) String newPassword) {
    }

    record CodeRequest(@NotBlank @Size(max = 20) String code) {
    }

    record DisableMfaRequest(@NotBlank @Size(max = 128) String password, @NotBlank @Size(max = 20) String code) {
    }

    record RecoveryCodesResponse(List<String> recoveryCodes) {
    }

    record MfaStatusResponse(boolean enabled, long remainingRecoveryCodes) {
    }

    record AvatarResponse(long avatarVersion) {
    }

    /** The signed-in user's photo; the URL carries its version (?v=), so it may be cached for long. */
    @GetMapping("/avatar")
    ResponseEntity<byte[]> avatar() {
        return avatars.find(SecurityUtils.requireUser().id())
                .map(a -> ResponseEntity.ok().contentType(MediaType.IMAGE_JPEG)
                        .cacheControl(CacheControl.maxAge(Duration.ofDays(365)).cachePrivate())
                        .header("X-Content-Type-Options", "nosniff").body(a.image()))
                .orElseGet(() -> ResponseEntity.notFound().build());
    }

    @PostMapping(value = "/avatar", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    AvatarResponse uploadAvatar(@RequestParam("file") MultipartFile file) throws IOException {
        return new AvatarResponse(avatars.upload(SecurityUtils.requireUser().id(), file.getBytes()).toEpochMilli());
    }

    @DeleteMapping("/avatar")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void removeAvatar() {
        avatars.remove(SecurityUtils.requireUser().id());
    }

    @PatchMapping("/profile")
    UserView updateProfile(@Valid @RequestBody ProfileRequest request) {
        return users.updateProfile(SecurityUtils.requireUser().id(), request.firstName(), request.lastName(), request.locale());
    }

    /** The panel's light/dark choice, saved on the account so every device opens it the same way. */
    @PutMapping("/theme")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void setTheme(@Valid @RequestBody ThemeRequest request) {
        users.setPanelTheme(SecurityUtils.requireUser().id(), request.theme());
    }

    @PostMapping("/password")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void changePassword(@Valid @RequestBody ChangePasswordRequest request) {
        CurrentUser user = SecurityUtils.requireUser();
        if (request.currentPassword().equals(request.newPassword())) {
            throw new BusinessRuleException("PASSWORD_UNCHANGED", "Nowe hasło musi różnić się od obecnego.");
        }
        auth.changePassword(user.id(), user.sessionId(), request.currentPassword(), request.newPassword());
    }

    /** Password set or not, and the linked Google account, for the Bezpieczeństwo page. */
    @GetMapping("/sign-in-methods")
    SignInMethods.View signInMethods() {
        return signInMethods.of(SecurityUtils.requireUser().id());
    }

    /**
     * Starts "Połącz z Google": marks this session as linking, then the browser goes through the usual Google sign-in
     * and comes back to the account page.
     */
    @PostMapping("/sign-in-methods/google")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void startGoogleLink(jakarta.servlet.http.HttpServletResponse response) {
        linkIntent.start(response, SecurityUtils.requireUser().sessionId());
    }

    @DeleteMapping("/sign-in-methods/google")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void unlinkGoogle() {
        signInMethods.unlink(SecurityUtils.requireUser().id(), "GOOGLE");
    }

    @GetMapping("/sessions")
    List<SessionService.SessionInfo> sessions() {
        CurrentUser user = SecurityUtils.requireUser();
        return sessions.active(user.id(), user.sessionId());
    }

    @DeleteMapping("/sessions/{sessionId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void revokeSession(@PathVariable UUID sessionId) {
        sessions.revokeOwnSession(SecurityUtils.requireUser().id(), sessionId);
    }

    @DeleteMapping("/sessions")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void revokeOtherSessions() {
        CurrentUser user = SecurityUtils.requireUser();
        sessions.revokeAll(user.id(), user.sessionId(), "USER_REVOKED_OTHERS");
    }

    @GetMapping("/mfa")
    MfaStatusResponse mfaStatus() {
        UUID userId = SecurityUtils.requireUser().id();
        UserView user = users.getById(userId);
        return new MfaStatusResponse(user.mfaEnabled(), user.mfaEnabled() ? mfa.remainingRecoveryCodes(userId) : 0);
    }

    @PostMapping("/mfa/totp/setup")
    MfaService.TotpSetup startTotpSetup() {
        return mfa.startSetup(SecurityUtils.requireUser().id());
    }

    @PostMapping("/mfa/totp/confirm")
    RecoveryCodesResponse confirmTotp(@Valid @RequestBody CodeRequest request) {
        CurrentUser user = SecurityUtils.requireUser();
        return new RecoveryCodesResponse(mfa.confirmSetup(user.id(), user.sessionId(), request.code()));
    }

    @PostMapping("/mfa/disable")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void disableMfa(@Valid @RequestBody DisableMfaRequest request) {
        mfa.disable(SecurityUtils.requireUser().id(), request.password(), request.code());
    }
}
