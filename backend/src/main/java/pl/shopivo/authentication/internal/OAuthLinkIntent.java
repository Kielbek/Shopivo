package pl.shopivo.authentication.internal;

import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.time.Duration;
import java.util.Optional;
import java.util.UUID;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseCookie;
import org.springframework.stereotype.Component;
import pl.shopivo.shared.config.ShopivoProperties;

/**
 * "Połącz z Google" while signed in: a short-lived, HTTP-only cookie holding the current session's id. It is set only
 * by an authenticated, CSRF-protected request; the Google callback links the account to that session's user only when
 * the same session cookie comes back with it, so the cookie alone grants nothing.
 */
@Component
public class OAuthLinkIntent {

    private static final Duration TTL = Duration.ofMinutes(10);
    private static final String PATH = "/api/v1/auth/oauth2";

    private final boolean secure;
    private final String name;

    OAuthLinkIntent(ShopivoProperties properties) {
        this.secure = properties.security().cookieSecure();
        this.name = secure ? "__Secure-shopivo_oauth_link" : "shopivo_oauth_link";
    }

    public void start(HttpServletResponse response, UUID sessionId) {
        write(response, sessionId.toString(), TTL);
    }

    Optional<String> read(HttpServletRequest request) {
        Cookie[] cookies = request.getCookies();
        if (cookies == null) {
            return Optional.empty();
        }
        for (Cookie c : cookies) {
            if (name.equals(c.getName()) && c.getValue() != null && !c.getValue().isBlank()) {
                return Optional.of(c.getValue());
            }
        }
        return Optional.empty();
    }

    void clear(HttpServletResponse response) {
        write(response, "", Duration.ZERO);
    }

    private void write(HttpServletResponse response, String value, Duration maxAge) {
        response.addHeader(HttpHeaders.SET_COOKIE, ResponseCookie.from(name, value)
                .httpOnly(true).secure(secure).sameSite("Lax").path(PATH).maxAge(maxAge).build().toString());
    }
}
