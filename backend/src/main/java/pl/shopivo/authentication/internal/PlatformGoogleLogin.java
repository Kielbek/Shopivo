package pl.shopivo.authentication.internal;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.regex.Pattern;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.properties.bind.Binder;
import org.springframework.core.env.Environment;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.config.oauth2.client.CommonOAuth2Provider;
import org.springframework.security.oauth2.client.registration.ClientRegistration;
import org.springframework.security.oauth2.client.registration.ClientRegistrationRepository;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import pl.shopivo.audit.AuditEntry;
import pl.shopivo.audit.AuditLog;
import pl.shopivo.shared.config.ShopivoProperties;
import pl.shopivo.shared.crypto.SecretEncryptor;
import pl.shopivo.shared.error.BusinessRuleException;

/**
 * The platform's Google OAuth client for "Zaloguj się przez Google" in the merchant panel.
 *
 * <p>The platform administrator enters the client id and secret in the admin panel (stored here, secret encrypted and
 * never returned); the change applies to the next login without a restart. Without a saved configuration the client
 * from the environment (profile {@code google}: {@code GOOGLE_CLIENT_ID}, {@code GOOGLE_CLIENT_SECRET}) is used.
 * When neither exists, {@link #findByRegistrationId} returns null and the panel hides the button.
 */
@Component
public class PlatformGoogleLogin implements ClientRegistrationRepository {

    public static final String GOOGLE = "google";
    static final String CALLBACK_PATH = "/api/v1/auth/oauth2/callback/";
    private static final Pattern CLIENT_ID = Pattern.compile("^[0-9A-Za-z][0-9A-Za-z._-]{5,150}\\.apps\\.googleusercontent\\.com$");
    private static final Pattern SECRET = Pattern.compile("^[\\x21-\\x7e]{10,200}$");
    private static final String AAD = "platform-login-provider:" + GOOGLE;

    private final JdbcTemplate jdbc;
    private final SecretEncryptor encryptor;
    private final AuditLog auditLog;
    private final ShopivoProperties properties;
    private final String envClientId;
    private final String envClientSecret;
    private final String tokenUrl;
    private final String jwkSetUrl;
    private final String userInfoUrl;

    PlatformGoogleLogin(JdbcTemplate jdbc, SecretEncryptor encryptor, AuditLog auditLog, ShopivoProperties properties, Environment env,
            @Value("${shopivo.google.token-url:https://oauth2.googleapis.com/token}") String tokenUrl,
            @Value("${shopivo.google.jwk-set-url:https://www.googleapis.com/oauth2/v3/certs}") String jwkSetUrl,
            @Value("${shopivo.google.user-info-url:https://openidconnect.googleapis.com/v1/userinfo}") String userInfoUrl) {
        this.jdbc = jdbc;
        this.encryptor = encryptor;
        this.auditLog = auditLog;
        this.properties = properties;
        Binder binder = Binder.get(env);
        String prefix = "spring.security.oauth2.client.registration.google.";
        this.envClientId = binder.bind(prefix + "client-id", String.class).map(String::trim).orElse("");
        this.envClientSecret = binder.bind(prefix + "client-secret", String.class).map(String::trim).orElse("");
        this.tokenUrl = tokenUrl;
        this.jwkSetUrl = jwkSetUrl;
        this.userInfoUrl = userInfoUrl;
    }

    /** What the admin panel shows. The secret itself is never included. */
    public record State(String provider, boolean enabled, String clientId, boolean secretConfigured, String source,
            String redirectUri, String javascriptOrigin, Instant updatedAt) {
    }

    private record Row(boolean enabled, String clientId, String secretEncrypted, Instant updatedAt) {
    }

    private Optional<Row> row() {
        List<Row> rows = jdbc.query("select enabled, client_id, client_secret_encrypted, updated_at from platform_login_providers where provider = ?",
                (rs, i) -> new Row(rs.getBoolean(1), rs.getString(2), rs.getString(3), rs.getTimestamp(4).toInstant()), GOOGLE);
        return rows.stream().findFirst();
    }

    private boolean envConfigured() {
        return !envClientId.isEmpty() && !envClientSecret.isEmpty();
    }

    @Override
    public ClientRegistration findByRegistrationId(String registrationId) {
        if (!GOOGLE.equals(registrationId)) return null;
        Optional<Row> saved = row();
        String clientId;
        String secret;
        if (saved.isPresent()) {
            Row r = saved.get();
            if (!r.enabled() || r.clientId() == null || r.secretEncrypted() == null) return null;
            clientId = r.clientId();
            secret = encryptor.decrypt(r.secretEncrypted(), AAD);
        } else if (envConfigured()) {
            clientId = envClientId;
            secret = envClientSecret;
        } else {
            return null;
        }
        return CommonOAuth2Provider.GOOGLE.getBuilder(GOOGLE)
                .clientId(clientId)
                .clientSecret(secret)
                .scope("openid", "email", "profile")
                .redirectUri("{baseUrl}" + CALLBACK_PATH + "{registrationId}")
                .tokenUri(tokenUrl)
                .jwkSetUri(jwkSetUrl)
                .userInfoUri(userInfoUrl)
                .build();
    }

    /** Login providers the panel should offer (["google"] or []). */
    public List<String> available() {
        return findByRegistrationId(GOOGLE) == null ? List.of() : List.of(GOOGLE);
    }

    public State state() {
        String redirect = properties.appUrl() + CALLBACK_PATH + GOOGLE;
        Optional<Row> saved = row();
        if (saved.isPresent()) {
            Row r = saved.get();
            return new State(GOOGLE, r.enabled(), r.clientId(), r.secretEncrypted() != null, "panel", redirect, properties.appUrl(), r.updatedAt());
        }
        if (envConfigured()) {
            return new State(GOOGLE, true, envClientId, true, "environment", redirect, properties.appUrl(), null);
        }
        return new State(GOOGLE, false, null, false, "none", redirect, properties.appUrl(), null);
    }

    /** Saves the client. A blank secret keeps the saved one; enabling requires both the id and a secret. */
    @Transactional
    public State save(boolean enabled, String clientId, String clientSecret, UUID actor) {
        String id = clientId == null ? "" : clientId.trim();
        String secret = clientSecret == null ? "" : clientSecret.trim();
        if (!id.isEmpty() && !CLIENT_ID.matcher(id).matches()) {
            throw new BusinessRuleException("INVALID_CLIENT_ID", "Identyfikator klienta Google kończy się na .apps.googleusercontent.com.");
        }
        if (!secret.isEmpty() && !SECRET.matcher(secret).matches()) {
            throw new BusinessRuleException("INVALID_CLIENT_SECRET", "Sekret klienta ma nieprawidłowy format. Skopiuj go z Google Cloud Console.");
        }
        Optional<Row> saved = row();
        String encrypted = !secret.isEmpty() ? encryptor.encrypt(secret, AAD) : saved.map(Row::secretEncrypted).orElse(null);
        // A different client id needs its own secret: the saved one belongs to the previous client.
        if (secret.isEmpty() && saved.isPresent() && !id.equals(saved.get().clientId())) encrypted = null;
        if (enabled && (id.isEmpty() || encrypted == null)) {
            throw new BusinessRuleException("GOOGLE_LOGIN_INCOMPLETE", "Aby włączyć logowanie przez Google, podaj identyfikator i sekret klienta.");
        }
        jdbc.update("""
                insert into platform_login_providers (provider, enabled, client_id, client_secret_encrypted, updated_by, updated_at)
                values (?, ?, ?, ?, ?, now())
                on conflict (provider) do update set enabled = excluded.enabled, client_id = excluded.client_id,
                    client_secret_encrypted = excluded.client_secret_encrypted, updated_by = excluded.updated_by, updated_at = now()
                """, GOOGLE, enabled, id.isEmpty() ? null : id, encrypted, actor);
        auditLog.record(AuditEntry.platform("platform.login_provider.updated", "login_provider", GOOGLE)
                .with(Map.of("enabled", enabled, "secretChanged", !secret.isEmpty())));
        return state();
    }
}
