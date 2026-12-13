package pl.shopivo.storepayments;

import java.net.URI;
import java.time.Instant;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.regex.Pattern;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;
import pl.shopivo.audit.AuditEntry;
import pl.shopivo.audit.AuditLog;
import pl.shopivo.payments.GatewayException;
import pl.shopivo.payments.StripeConnect;
import pl.shopivo.shared.config.ShopivoProperties;
import pl.shopivo.shared.crypto.SecretEncryptor;
import pl.shopivo.shared.error.BusinessRuleException;
import pl.shopivo.shared.error.ConflictException;
import pl.shopivo.shared.error.NotFoundException;
import pl.shopivo.shared.tenancy.TenantContext;

/**
 * Stripe Connect of the platform, set by the platform admin in the panel: the secret key is checked with Stripe before it
 * is saved (encrypted), and the Connect webhook endpoint is registered through Stripe's API — its signing secret is stored
 * without anyone copying it. When the API address is not reachable from the internet (local development) no webhook is
 * registered and payments are confirmed by asking Stripe. Saved keys replace the server configuration.
 */
@Service
public class StripePlatformSettings implements StripeConnect.KeySource {

    private static final Logger log = LoggerFactory.getLogger(StripePlatformSettings.class);
    static final String WEBHOOK_PATH = "/api/v1/webhooks/stripe-connect";
    private static final String KEY_AAD = "platform-stripe:secret-key";
    private static final String WEBHOOK_AAD = "platform-stripe:webhook-secret";
    private static final Pattern KEY = Pattern.compile("^(sk|rk)_(test|live)_[A-Za-z0-9_]{10,250}$");
    /** Saved keys are read for every Stripe call: kept for a few seconds (cleared on save). */
    private static final long CACHE_MILLIS = 10_000;

    private final JdbcTemplate jdbc;
    private final TransactionTemplate tx;
    private final SecretEncryptor encryptor;
    private final StripeConnect stripe;
    private final AuditLog auditLog;
    private final ShopivoProperties properties;
    private volatile Cached cached;

    private record Cached(Optional<StripeConnect.Keys> keys, long at) {
    }

    StripePlatformSettings(JdbcTemplate jdbc, TransactionTemplate tx, SecretEncryptor encryptor, StripeConnect stripe, AuditLog auditLog,
            ShopivoProperties properties) {
        this.jdbc = jdbc;
        this.tx = tx;
        this.encryptor = encryptor;
        this.stripe = stripe;
        this.auditLog = auditLog;
        this.properties = properties;
    }

    private record Row(String secretKeyEncrypted, String keyHint, boolean testMode, String accountId, String accountName, int feeBps,
            String webhookEndpointId, String webhookUrl, String webhookSecretEncrypted, Instant updatedAt) {
    }

    private Optional<Row> row() {
        // a platform table without row-level security: readable in any context (also inside a store's transaction)
        return Optional.ofNullable(jdbc.query("select * from platform_stripe_settings where id = 1",
                (rs, i) -> new Row(rs.getString("secret_key_encrypted"), rs.getString("key_hint"), rs.getBoolean("test_mode"),
                        rs.getString("account_id"), rs.getString("account_name"), rs.getInt("application_fee_bps"),
                        rs.getString("webhook_endpoint_id"), rs.getString("webhook_url"), rs.getString("webhook_secret_encrypted"),
                        rs.getTimestamp("updated_at").toInstant())).stream().findFirst().orElse(null));
    }

    @Override
    public Optional<StripeConnect.Keys> savedKeys() {
        Cached c = cached;
        if (c != null && System.currentTimeMillis() - c.at() < CACHE_MILLIS) return c.keys();
        Optional<StripeConnect.Keys> keys = row().map(r -> new StripeConnect.Keys(encryptor.decrypt(r.secretKeyEncrypted(), KEY_AAD),
                r.webhookSecretEncrypted() == null ? "" : encryptor.decrypt(r.webhookSecretEncrypted(), WEBHOOK_AAD), r.feeBps()));
        cached = new Cached(keys, System.currentTimeMillis());
        return keys;
    }

    private void forget() {
        cached = null;
    }

    // ---- state ------------------------------------------------------------------------------------------------------

    /**
     * What the admin panel shows (never a secret). {@code source}: panel / environment / none. {@code webhook}: AUTO (registered
     * by us), ENVIRONMENT (secret from the server configuration), NONE (payments confirmed by asking Stripe).
     */
    public record State(String source, boolean configured, boolean testMode, String keyHint, String accountId, String accountName,
            int applicationFeeBps, String webhook, String webhookUrl, String expectedWebhookUrl, boolean apiPublic, int connectedStores,
            Instant updatedAt) {
    }

    public State state() {
        Optional<Row> saved = row();
        int stores = connectedStores();
        String expected = webhookUrl();
        boolean apiPublic = isPublic(expected);
        if (saved.isPresent()) {
            Row r = saved.get();
            return new State("panel", true, r.testMode(), r.keyHint(), r.accountId(), r.accountName(), r.feeBps(),
                    r.webhookSecretEncrypted() != null ? "AUTO" : "NONE", r.webhookUrl(), expected, apiPublic, stores, r.updatedAt());
        }
        if (stripe.environmentConfigured()) {
            StripeConnect.Keys k = stripe.keys();
            return new State("environment", true, StripeConnect.isTestKey(k.secretKey()), hint(k.secretKey()), null, null, k.applicationFeeBps(),
                    k.webhookSecret().isEmpty() ? "NONE" : "ENVIRONMENT", null, expected, apiPublic, stores, null);
        }
        return new State("none", false, false, null, null, null, 0, "NONE", null, expected, apiPublic, stores, null);
    }

    // ---- changes ----------------------------------------------------------------------------------------------------

    /**
     * Saves the key (checked with Stripe) and the platform fee. A blank key keeps the saved one. Another Stripe account than
     * the saved one disconnects the stores connected to the previous account — only with {@code confirmAccountChange}.
     */
    public State save(String secretKey, int applicationFeeBps, boolean confirmAccountChange, UUID actor) {
        if (applicationFeeBps < 0 || applicationFeeBps > 2000) {
            throw new BusinessRuleException("INVALID_FEE", "Prowizja platformy: od 0 do 20%.");
        }
        String key = secretKey == null ? "" : secretKey.strip();
        Optional<Row> saved = row();
        if (key.isEmpty()) {
            if (saved.isEmpty()) throw new BusinessRuleException("STRIPE_KEY_REQUIRED", "Wklej klucz tajny (Secret key) ze Stripe.");
            TenantContext.runAsSystem(() -> tx.executeWithoutResult(s -> {
                jdbc.update("update platform_stripe_settings set application_fee_bps = ?, updated_by = ?, updated_at = now() where id = 1",
                        applicationFeeBps, actor);
                auditLog.record(AuditEntry.platform("platform.stripe.updated", "stripe", "connect").with(Map.of("applicationFeeBps", applicationFeeBps)));
            }));
            forget();
            return state();
        }
        if (!KEY.matcher(key).matches()) {
            throw new BusinessRuleException("INVALID_STRIPE_KEY",
                    "To nie jest klucz tajny Stripe. Skopiuj „Secret key” (sk_test_… albo sk_live_…) z Developers → API keys.");
        }
        StripeConnect.PlatformAccount account;
        try {
            account = stripe.platformAccount(key);
        } catch (GatewayException e) {
            throw new BusinessRuleException("STRIPE_KEY_REJECTED", "Stripe nie przyjął klucza: " + e.getMessage());
        }
        boolean otherAccount = saved.isPresent() && (!saved.get().accountId().equals(account.id()) || saved.get().testMode() != StripeConnect.isTestKey(key));
        int stores = connectedStores();
        if (otherAccount && stores > 0 && !confirmAccountChange) {
            throw new ConflictException("STRIPE_ACCOUNT_CHANGE", "Ten klucz należy do innego konta Stripe (albo innego trybu). Sklepy połączone z obecnym kontem ("
                    + stores + ") trzeba będzie połączyć ponownie.");
        }

        // Webhook: a new endpoint for the new key (the previous one is removed), when Stripe can reach the API.
        String url = webhookUrl();
        StripeConnect.WebhookEndpoint endpoint = null;
        String webhookNote = null;
        if (isPublic(url)) {
            try {
                endpoint = stripe.createConnectWebhook(key, url);
            } catch (GatewayException e) {
                webhookNote = e.getMessage();
                log.warn("Registering the Stripe Connect webhook failed: {}", e.getMessage());
            }
        }
        if (saved.isPresent() && saved.get().webhookEndpointId() != null) {
            String previousKey = encryptor.decrypt(saved.get().secretKeyEncrypted(), KEY_AAD);
            stripe.deleteWebhook(previousKey, saved.get().webhookEndpointId());
        }
        StripeConnect.WebhookEndpoint w = endpoint;
        TenantContext.runAsSystem(() -> tx.executeWithoutResult(s -> {
            jdbc.update("""
                    insert into platform_stripe_settings (id, secret_key_encrypted, key_hint, test_mode, account_id, account_name, application_fee_bps,
                      webhook_endpoint_id, webhook_url, webhook_secret_encrypted, updated_by, updated_at)
                    values (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, now())
                    on conflict (id) do update set secret_key_encrypted = excluded.secret_key_encrypted, key_hint = excluded.key_hint,
                      test_mode = excluded.test_mode, account_id = excluded.account_id, account_name = excluded.account_name,
                      application_fee_bps = excluded.application_fee_bps, webhook_endpoint_id = excluded.webhook_endpoint_id,
                      webhook_url = excluded.webhook_url, webhook_secret_encrypted = excluded.webhook_secret_encrypted,
                      updated_by = excluded.updated_by, updated_at = now()
                    """, encryptor.encrypt(key, KEY_AAD), hint(key), StripeConnect.isTestKey(key), account.id(), cut(account.name(), 200),
                    applicationFeeBps, w == null ? null : w.id(), w == null ? null : url,
                    w == null || w.secret().isBlank() ? null : encryptor.encrypt(w.secret(), WEBHOOK_AAD), actor);
            if (otherAccount) {
                int removed = jdbc.update("delete from store_payment_providers where provider_id = 'stripe'");
                auditLog.record(AuditEntry.platform("platform.stripe.stores_disconnected", "stripe", "connect").with(Map.of("stores", removed)));
            }
            auditLog.record(AuditEntry.platform("platform.stripe.updated", "stripe", "connect")
                    .with(Map.of("testMode", StripeConnect.isTestKey(key), "keyChanged", true, "webhook", w != null)));
        }));
        forget();
        if (webhookNote != null) {
            throw new BusinessRuleException("STRIPE_WEBHOOK_FAILED", "Klucz zapisany, ale nie udało się założyć webhooka w Stripe: " + webhookNote
                    + " Spróbuj „Załóż webhook ponownie”.");
        }
        return state();
    }

    /** Registers the Connect webhook again (e.g. after the API address changed or the endpoint was removed in Stripe). */
    public State registerWebhook(UUID actor) {
        Row r = row().orElseThrow(() -> new NotFoundException("Najpierw zapisz klucz Stripe."));
        String url = webhookUrl();
        if (!isPublic(url)) {
            throw new BusinessRuleException("API_NOT_PUBLIC", "Adres API (" + properties.publicApiUrl() + ") nie jest dostępny z internetu, więc Stripe nie "
                    + "dostarczy tam powiadomień. Płatności są wtedy potwierdzane sprawdzaniem statusu w Stripe.");
        }
        String key = encryptor.decrypt(r.secretKeyEncrypted(), KEY_AAD);
        StripeConnect.WebhookEndpoint w;
        try {
            w = stripe.createConnectWebhook(key, url);
        } catch (GatewayException e) {
            throw new BusinessRuleException("STRIPE_WEBHOOK_FAILED", "Stripe nie założył webhooka: " + e.getMessage());
        }
        stripe.deleteWebhook(key, r.webhookEndpointId());
        TenantContext.runAsSystem(() -> tx.executeWithoutResult(s -> {
            jdbc.update("""
                    update platform_stripe_settings set webhook_endpoint_id = ?, webhook_url = ?, webhook_secret_encrypted = ?, updated_by = ?,
                      updated_at = now() where id = 1
                    """, w.id(), url, w.secret().isBlank() ? null : encryptor.encrypt(w.secret(), WEBHOOK_AAD), actor);
            auditLog.record(AuditEntry.platform("platform.stripe.webhook", "stripe", "connect"));
        }));
        forget();
        return state();
    }

    /** Removes the saved keys (and the webhook registered with them); the server configuration applies again, if any. */
    public State remove(UUID actor) {
        Row r = row().orElseThrow(() -> new NotFoundException("W panelu nie ma zapisanych kluczy Stripe."));
        stripe.deleteWebhook(encryptor.decrypt(r.secretKeyEncrypted(), KEY_AAD), r.webhookEndpointId());
        TenantContext.runAsSystem(() -> tx.executeWithoutResult(s -> {
            jdbc.update("delete from platform_stripe_settings where id = 1");
            auditLog.record(AuditEntry.platform("platform.stripe.removed", "stripe", "connect"));
        }));
        forget();
        return state();
    }

    // ---- helpers ----------------------------------------------------------------------------------------------------

    private int connectedStores() {
        Integer n = TenantContext.callAsSystem(() -> tx.execute(s -> jdbc.queryForObject(
                "select count(*) from store_payment_providers where provider_id = 'stripe' and external_account_id is not null", Integer.class)));
        return n == null ? 0 : n;
    }

    String webhookUrl() {
        String base = properties.publicApiUrl();
        while (base.endsWith("/")) base = base.substring(0, base.length() - 1);
        return base + WEBHOOK_PATH;
    }

    /** Stripe delivers webhooks only to public HTTPS addresses. */
    static boolean isPublic(String url) {
        try {
            URI u = URI.create(url);
            String host = u.getHost() == null ? "" : u.getHost().toLowerCase(Locale.ROOT);
            if (!"https".equals(u.getScheme()) || host.isEmpty()) return false;
            if (host.equals("localhost") || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".test")
                    || host.endsWith(".internal")) return false;
            return !host.matches("(127|10|0)\\..*|192\\.168\\..*|172\\.(1[6-9]|2\\d|3[01])\\..*|169\\.254\\..*|\\[.*\\]|::1");
        } catch (IllegalArgumentException e) {
            return false;
        }
    }

    /** "sk_test_…AbCd": the mode and the last characters, enough to recognise a key. */
    static String hint(String key) {
        if (key == null || key.length() < 12) return null;
        int prefix = key.indexOf('_', 3);
        return key.substring(0, prefix + 1) + "…" + key.substring(key.length() - 4);
    }

    private static String cut(String s, int max) {
        return s == null ? null : s.length() > max ? s.substring(0, max) : s;
    }
}
