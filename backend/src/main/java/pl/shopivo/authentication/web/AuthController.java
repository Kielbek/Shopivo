package pl.shopivo.authentication.web;

import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import pl.shopivo.users.UserAvatars;
import pl.shopivo.authentication.internal.PlatformGoogleLogin;
import pl.shopivo.shared.config.ShopivoProperties;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import pl.shopivo.authentication.internal.AuthenticationService;
import pl.shopivo.authentication.internal.CsrfTokenRotation;
import pl.shopivo.authentication.internal.MfaService;
import pl.shopivo.authentication.internal.SessionCookies;
import pl.shopivo.authentication.internal.SessionService;
import pl.shopivo.shared.security.CurrentUser;
import pl.shopivo.shared.security.SecurityUtils;
import pl.shopivo.shared.web.ClientInfo;
import pl.shopivo.users.PanelTheme;
import pl.shopivo.users.PlatformRole;
import pl.shopivo.users.UserAccounts;
import pl.shopivo.users.UserView;

@RestController
@RequestMapping("/api/v1/auth")
@Tag(name = "Authentication")
class AuthController {

    private final AuthenticationService auth;
    private final MfaService mfa;
    private final SessionCookies cookies;
    private final UserAccounts users;
    private final PlatformGoogleLogin googleLogin;
    private final ShopivoProperties properties;
    private final CsrfTokenRotation csrf;
    private final UserAvatars avatars;

    AuthController(AuthenticationService auth, MfaService mfa, SessionCookies cookies, UserAccounts users,
            PlatformGoogleLogin googleLogin, ShopivoProperties properties, CsrfTokenRotation csrf, UserAvatars avatars) {
        this.avatars = avatars;
        this.csrf = csrf;
        this.auth = auth;
        this.mfa = mfa;
        this.cookies = cookies;
        this.users = users;
        this.googleLogin = googleLogin;
        this.properties = properties;
    }

    record RegisterRequest(
            @NotBlank @Email @Size(max = 320) String email,
            @NotBlank @Size(max = 128) String password,
            @NotBlank @Size(max = 100) String firstName,
            @NotBlank @Size(max = 100) String lastName,
            @AssertTrue(message = "Akceptacja regulaminu jest wymagana") boolean acceptTerms) {
    }

    record EmailRequest(@NotBlank @Email @Size(max = 320) String email) {
    }

    record TokenRequest(@NotBlank @Size(max = 100) String token) {
    }

    record LoginRequest(@NotBlank @Size(max = 320) String email, @NotBlank @Size(max = 128) String password,
            boolean rememberMe) {
    }

    record LoginResponse(boolean mfaRequired) {
    }

    record MfaRequest(@NotBlank @Size(max = 20) String code) {
    }

    record ResetPasswordRequest(@NotBlank @Size(max = 100) String token, @NotBlank @Size(max = 128) String newPassword) {
    }

    /** {@code avatarVersion}: when the profile photo last changed (epoch ms, for {@code /account/avatar?v=}), null without one. */
    record MeResponse(UUID id, String email, String firstName, String lastName, String locale,
            PlatformRole platformRole, boolean mfaEnabled, boolean mfaPending, Long avatarVersion,
            /** UPLOAD or GOOGLE; null without a photo. */ String avatarSource, PanelTheme panelTheme) {
    }

    record CsrfResponse(String headerName, String token) {
    }

    @GetMapping("/csrf")
    CsrfResponse csrf(CsrfToken token) {
        // Accessing the token makes Spring Security write the XSRF-TOKEN cookie.
        return new CsrfResponse(token.getHeaderName(), token.getToken());
    }

    @GetMapping("/providers")
    List<String> providers() {
        return googleLogin.available();
    }

    /**
     * Reached only when the OAuth filter did not handle the request, i.e. the provider is not configured (e.g. it was
     * switched off after the login page loaded): back to the login page with a message instead of an error page.
     */
    @GetMapping("/oauth2/authorization/{provider}")
    void oauthNotConfigured(@PathVariable String provider, HttpServletResponse response) throws java.io.IOException {
        response.sendRedirect(properties.appUrl() + "/logowanie?blad=oauth-wylaczone");
    }

    @PostMapping("/register")
    @ResponseStatus(HttpStatus.ACCEPTED)
    void register(@Valid @RequestBody RegisterRequest request, HttpServletRequest http) {
        auth.register(request.email(), request.password(), request.firstName(), request.lastName(), ClientInfo.from(http));
    }

    @PostMapping("/verify-email")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void verifyEmail(@Valid @RequestBody TokenRequest request) {
        auth.verifyEmail(request.token());
    }

    @PostMapping("/verify-email/resend")
    @ResponseStatus(HttpStatus.ACCEPTED)
    void resendVerification(@Valid @RequestBody EmailRequest request, HttpServletRequest http) {
        auth.resendVerification(request.email(), ClientInfo.from(http));
    }

    @PostMapping("/login")
    LoginResponse login(@Valid @RequestBody LoginRequest request, HttpServletRequest http, HttpServletResponse response) {
        AuthenticationService.LoginResult result = auth.login(request.email(), request.password(), request.rememberMe(),
                ClientInfo.from(http));
        cookies.write(response, result.session());
        csrf.rotate(http, response);
        return new LoginResponse(result.mfaRequired());
    }

    @PostMapping("/login/mfa")
    LoginResponse loginMfa(@Valid @RequestBody MfaRequest request, HttpServletRequest http, HttpServletResponse response) {
        CurrentUser user = SecurityUtils.requireUser();
        SessionService.IssuedSession session = mfa.completeLogin(user.id(), user.sessionId(), request.code());
        cookies.write(response, session);
        csrf.rotate(http, response);
        return new LoginResponse(false);
    }

    @PostMapping("/logout")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void logout(HttpServletRequest http, HttpServletResponse response) {
        auth.logout(SecurityUtils.requireUser().sessionId());
        cookies.clear(response);
        csrf.rotate(http, response);
    }

    @PostMapping("/password/forgot")
    @ResponseStatus(HttpStatus.ACCEPTED)
    void forgotPassword(@Valid @RequestBody EmailRequest request, HttpServletRequest http) {
        auth.requestPasswordReset(request.email(), ClientInfo.from(http));
    }

    @PostMapping("/password/reset")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void resetPassword(@Valid @RequestBody ResetPasswordRequest request) {
        auth.resetPassword(request.token(), request.newPassword());
    }

    @GetMapping("/me")
    MeResponse me() {
        CurrentUser current = SecurityUtils.requireUser();
        UserView user = users.getById(current.id());
        var photo = avatars.info(user.id());
        return new MeResponse(user.id(), user.email(), user.firstName(), user.lastName(), user.locale(),
                current.platformRole() == null ? null : PlatformRole.valueOf(current.platformRole()),
                user.mfaEnabled(), current.mfaPending(), photo.map(p -> p.version().toEpochMilli()).orElse(null),
                photo.map(UserAvatars.Info::source).orElse(null), user.panelTheme());
    }
}
