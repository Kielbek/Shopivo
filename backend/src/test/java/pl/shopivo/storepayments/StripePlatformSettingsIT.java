package pl.shopivo.storepayments;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.HashMap;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import pl.shopivo.payments.StripeConnect;
import pl.shopivo.support.ApiClient;
import pl.shopivo.support.FakeStripe;
import pl.shopivo.support.IntegrationTest;

/**
 * The platform admin pastes the Stripe secret key in the admin panel: it is checked with Stripe, stored encrypted, never
 * shown back, and used instead of the environment keys. Changing to another Stripe account disconnects stores only when
 * confirmed.
 */
class StripePlatformSettingsIT extends IntegrationTest {

    private static final String ENDPOINT = "/api/v1/admin/stripe-connect";

    @Autowired
    StripeConnect stripe;

    @Autowired
    StripePlatformSettings settings;

    private static Map<String, Object> save(String key, int fee, boolean confirm) {
        Map<String, Object> m = new HashMap<>();
        m.put("secretKey", key);
        m.put("applicationFeeBps", fee);
        m.put("confirmAccountChange", confirm);
        return m;
    }

    @Test
    void adminSavesVerifiedKeyAndAccountChangeNeedsConfirmation() throws Exception {
        ApiClient admin = login("admin@shopivo.test", "Platforma!Testowa-2026");
        try {
            var initial = admin.get(ENDPOINT).json();
            assertThat(initial.get("source").asString()).isEqualTo("environment");
            assertThat(initial.get("configured").asBoolean()).isTrue();

            // Only the platform admin may change it
            assertThat(registeredUser(uniqueEmail("not-admin")).put(ENDPOINT, save(FakeStripe.SECRET_KEY, 100, false)).status()).isEqualTo(403);

            // Format check, rejected by Stripe, fee range, fee-only without a saved key
            assertThat(admin.put(ENDPOINT, save("pk_test_publiczny123456", 100, false)).code()).isEqualTo("INVALID_STRIPE_KEY");
            assertThat(admin.put(ENDPOINT, save("sk_test_nieznanyKlucz0000", 100, false)).code()).isEqualTo("STRIPE_KEY_REJECTED");
            assertThat(admin.put(ENDPOINT, save(FakeStripe.SECRET_KEY, 5000, false)).code()).isEqualTo("INVALID_FEE");
            assertThat(admin.put(ENDPOINT, save("", 100, false)).code()).isEqualTo("STRIPE_KEY_REQUIRED");

            // Saved: verified account, hint only, no webhook because the test API address is not reachable from the internet
            var saved = admin.put(ENDPOINT, save(FakeStripe.SECRET_KEY, 150, false));
            assertThat(saved.status()).as(saved.body()).isEqualTo(200);
            var s = saved.json();
            assertThat(s.get("source").asString()).isEqualTo("panel");
            assertThat(s.get("testMode").asBoolean()).isTrue();
            assertThat(s.get("accountId").asString()).isEqualTo("acct_platform_main");
            assertThat(s.get("keyHint").asString()).startsWith("sk_test_…");
            assertThat(s.get("webhook").asString()).isEqualTo("NONE");
            assertThat(s.get("apiPublic").asBoolean()).isFalse();
            assertThat(admin.get(ENDPOINT).body()).doesNotContain(FakeStripe.SECRET_KEY);
            assertThat(stripe.keys().applicationFeeBps()).isEqualTo(150);
            assertThat(stripe.keys().secretKey()).isEqualTo(FakeStripe.SECRET_KEY);
            assertThat(admin.post(ENDPOINT + "/webhook", Map.of()).code()).isEqualTo("API_NOT_PUBLIC");

            // Fee change alone keeps the key
            assertThat(admin.put(ENDPOINT, save("", 200, false)).json().get("applicationFeeBps").asInt()).isEqualTo(200);
            assertThat(stripe.keys().secretKey()).isEqualTo(FakeStripe.SECRET_KEY);

            // A store connects with the current account
            ApiClient owner = registeredUser(uniqueEmail("stripe-admin"));
            String t = createStore(owner, "Sklep Stripe admin", uniqueSlug("stripe-admin"));
            assertThat(owner.post("/api/v1/tenants/" + t + "/online-payments/stripe/connect", Map.of()).status()).isEqualTo(200);
            assertThat(admin.get(ENDPOINT).json().get("connectedStores").asInt()).isGreaterThanOrEqualTo(1);

            // Another Stripe account: refused until confirmed, then stores are disconnected
            assertThat(admin.put(ENDPOINT, save(FakeStripe.OTHER_KEY, 200, false)).code()).isEqualTo("STRIPE_ACCOUNT_CHANGE");
            assertThat(stripe.keys().secretKey()).isEqualTo(FakeStripe.SECRET_KEY);
            var changed = admin.put(ENDPOINT, save(FakeStripe.OTHER_KEY, 200, true));
            assertThat(changed.status()).as(changed.body()).isEqualTo(200);
            assertThat(changed.json().get("accountId").asString()).isEqualTo("acct_platform_other");
            assertThat(changed.json().get("connectedStores").asInt()).isZero();
            assertThat(owner.get("/api/v1/tenants/" + t + "/online-payments").body()).doesNotContain("acct_test");
        } finally {
            admin.delete(ENDPOINT);
        }
        // Back to the environment keys
        assertThat(admin.get(ENDPOINT).json().get("source").asString()).isEqualTo("environment");
        assertThat(stripe.keys().secretKey()).isEqualTo(FakeStripe.SECRET_KEY);
    }

    @Test
    void connectWebhookIsRegisteredWithConnectEvents() {
        var hook = stripe.createConnectWebhook(FakeStripe.SECRET_KEY, "https://api.example.com/api/v1/webhooks/stripe-connect");
        assertThat(hook.id()).startsWith("we_");
        assertThat(hook.secret()).startsWith("whsec_");
        var call = STRIPE.calls("/v1/webhook_endpoints").getLast();
        assertThat(call.form()).containsEntry("connect", "true").containsEntry("url", "https://api.example.com/api/v1/webhooks/stripe-connect");
        assertThat(call.form().values()).containsAll(StripeConnect.CONNECT_EVENTS);
        stripe.deleteWebhook(FakeStripe.SECRET_KEY, hook.id());
        stripe.deleteWebhook(FakeStripe.SECRET_KEY, hook.id()); // already gone: ignored

        assertThat(StripePlatformSettings.isPublic("https://api.sklepo.pl")).isTrue();
        assertThat(StripePlatformSettings.isPublic("http://api.sklepo.pl")).isFalse();
        assertThat(StripePlatformSettings.isPublic("https://localhost:8080")).isFalse();
        assertThat(StripePlatformSettings.isPublic("https://192.168.1.10")).isFalse();
        assertThat(StripePlatformSettings.isPublic("https://api.shopivo.test")).isFalse();
    }
}
