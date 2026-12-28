package pl.shopivo.admin;

import java.time.Duration;
import java.util.Arrays;
import java.util.List;
import org.springframework.boot.context.properties.bind.Binder;
import org.springframework.boot.convert.DurationStyle;
import org.springframework.core.env.Environment;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * "Ustawienia" for platform staff: how this installation is configured (addresses, mail, operator data, subscription
 * lifecycle, security, services). Read-only — these come from environment variables and change with a deploy, so
 * each row names its variable. Secrets (keys, tokens, passwords) are reported only as set or not set, never their value.
 */
@RestController
class PlatformSettings {

    /** {@code value}: what is in effect (null when not set); {@code env}: the variable that changes it, if any. */
    record Setting(String label, String value, boolean set, String env, String hint) {
    }

    record Section(String key, String title, String description, List<Setting> settings) {
    }

    private final Environment env;
    private final Binder binder;

    PlatformSettings(Environment env) {
        this.env = env;
        this.binder = Binder.get(env);
    }

    @GetMapping("/api/v1/admin/settings")
    List<Section> settings() {
        return List.of(
                new Section("addresses", "Adresy", "Domena sklepów i adresy aplikacji.", List.of(
                        text("Domena platformy", "shopivo.platform-domain", "SHOPIVO_PLATFORM_DOMAIN",
                                "Sklepy dostają adresy w tej domenie, np. nazwa-sklepu.domena."),
                        text("Panel sprzedawcy", "shopivo.app-url", "SHOPIVO_APP_URL", null),
                        text("Panel administracyjny", "shopivo.admin-url", "SHOPIVO_ADMIN_URL", null),
                        new Setting("Publiczny adres API", firstSet("shopivo.public-api-url", "shopivo.app-url"), true,
                                "SHOPIVO_PUBLIC_API_URL", "Pod ten adres operatorzy płatności wysyłają powiadomienia. Domyślnie adres panelu sprzedawcy."),
                        text("Adres CNAME dla domen sklepów", "shopivo.domains.cname-target", "SHOPIVO_DOMAINS_CNAME_TARGET",
                                "Na ten adres sprzedawcy kierują własne domeny."),
                        secret("Cloudflare (certyfikaty domen sklepów)", "shopivo.domains.cloudflare.api-token", "CLOUDFLARE_API_TOKEN"))),
                new Section("mail", "Poczta", "Nadawca wiadomości platformy i odbiorca formularza kontaktowego.", List.of(
                        text("Nadawca e-maili", "shopivo.mail.from", "SHOPIVO_MAIL_FROM", null),
                        text("Odbiorca formularza kontaktowego", "shopivo.contact.recipient", "SHOPIVO_CONTACT_EMAIL",
                                "Bez adresu wiadomości są tylko w zakładce Wiadomości."),
                        text("Serwer SMTP", "spring.mail.host", "SPRING_MAIL_HOST", null))),
                new Section("operator", "Dane operatora",
                        "Dane firmy prowadzącej Sklepoo, pokazywane na stronie kontaktowej i w dokumentach prawnych.", List.of(
                        text("Nazwa", "shopivo.operator.name", "SHOPIVO_OPERATOR_NAME", null),
                        text("Adres", "shopivo.operator.address", "SHOPIVO_OPERATOR_ADDRESS", null),
                        text("NIP", "shopivo.operator.tax-id", "SHOPIVO_OPERATOR_TAX_ID", null),
                        text("Rejestr", "shopivo.operator.registry", "SHOPIVO_OPERATOR_REGISTRY", null),
                        text("E-mail", "shopivo.operator.email", "SHOPIVO_OPERATOR_EMAIL", null),
                        text("Dostawca hostingu", "shopivo.operator.hosting-provider", "SHOPIVO_OPERATOR_HOSTING_PROVIDER", null),
                        text("Dostawca poczty", "shopivo.operator.mail-provider", "SHOPIVO_OPERATOR_MAIL_PROVIDER", null))),
                new Section("billing", "Subskrypcje", "Okres próbny, płatności i to, co dzieje się z nieopłaconym sklepem.", List.of(
                        text("Plan w okresie próbnym", "shopivo.billing.trial-plan-code", "SHOPIVO_TRIAL_PLAN", null, "BUSINESS"),
                        duration("Przypomnienie o końcu okresu próbnego", "shopivo.billing.trial-ending-notice", "3d", null, "przed końcem"),
                        duration("Wystawienie płatności za kolejny okres", "shopivo.billing.renewal-lead", "7d", null, "przed końcem okresu"),
                        duration("Pełny dostęp po terminie płatności", "shopivo.billing.grace-period", "7d", null, null),
                        duration("Obsługa posprzedażowa po wstrzymaniu sprzedaży", "shopivo.billing.after-sales-period", "60d", null,
                                null),
                        new Setting("Przypomnienia o płatności",
                                intValue("shopivo.billing.max-reminders", 3) + ", co " + human(dur("shopivo.billing.reminder-interval", "3d")),
                                true, null, null),
                        new Setting("Stawka VAT", percent(intValue("shopivo.billing.vat-rate-bps", 2300)), true, null,
                                "Ceny planów są cenami netto."),
                        text("Waluta", "shopivo.billing.currency", null, null, "PLN"),
                        new Setting("Faktury za subskrypcje (Fakturownia)",
                                isSet("shopivo.billing.invoices.fakturownia-domain") && isSet("shopivo.billing.invoices.fakturownia-token")
                                        ? "Włączone" : "Wyłączone",
                                isSet("shopivo.billing.invoices.fakturownia-domain") && isSet("shopivo.billing.invoices.fakturownia-token"),
                                "BILLING_FAKTUROWNIA_DOMAIN, BILLING_FAKTUROWNIA_TOKEN", null))),
                new Section("security", "Bezpieczeństwo", "Logowanie, sesje i szyfrowanie danych.", List.of(
                        flag("Weryfikacja dwuetapowa dla zespołu platformy", "shopivo.security.require-platform-staff-mfa", true,
                                "SHOPIVO_REQUIRE_STAFF_MFA", "Wymagana", "Niewymagana"),
                        flag("Ciasteczka tylko przez HTTPS", "shopivo.security.cookie-secure", true, "SHOPIVO_COOKIE_SECURE",
                                "Tak", "Nie"),
                        duration("Wylogowanie po bezczynności", "shopivo.security.session.idle-timeout", "12h", null, null),
                        duration("Wylogowanie po bezczynności z „Zapamiętaj mnie”", "shopivo.security.session.remember-me-idle-timeout",
                                "7d", null, null),
                        duration("Maksymalny czas sesji", "shopivo.security.session.absolute-timeout", "30d", null, null),
                        new Setting("Blokada logowania",
                                "po " + intValue("shopivo.security.login.max-failed-attempts", 10) + " nieudanych próbach na "
                                        + human(dur("shopivo.security.login.lock-duration", "15m")), true, null, null),
                        secret("Klucze szyfrowania danych sklepów", "shopivo.security.encryption.keys", "SHOPIVO_ENCRYPTION_KEYS"),
                        new Setting("Limit sklepów na użytkownika", String.valueOf(intValue("shopivo.tenancy.max-stores-per-user", 10)),
                                true, null, null))),
                new Section("services", "Usługi", "Pliki, ochrona formularzy i dodatkowe funkcje.", List.of(
                        new Setting("Przechowywanie plików", storage(), true, "SHOPIVO_STORAGE_TYPE", null),
                        new Setting("Ochrona formularzy (CAPTCHA)", captcha(), !"none".equals(str("shopivo.captcha.provider", "none")),
                                "SHOPIVO_CAPTCHA_PROVIDER", null),
                        new Setting("Powiadomienia push w panelu", isSet("shopivo.push.vapid-private-key") ? "Włączone" : "Wyłączone",
                                isSet("shopivo.push.vapid-private-key"), "SHOPIVO_PUSH_VAPID_PUBLIC_KEY, SHOPIVO_PUSH_VAPID_PRIVATE_KEY", null),
                        new Setting("Opisy produktów z AI",
                                isSet("shopivo.ai.anthropic-api-key") ? "Włączone (" + str("shopivo.ai.model", "") + ")" : "Wyłączone",
                                isSet("shopivo.ai.anthropic-api-key"), "ANTHROPIC_API_KEY", null),
                        flag("Pamięć podręczna witryn sklepów", "shopivo.storefront-cache.enabled", true,
                                "SHOPIVO_STOREFRONT_CACHE_ENABLED", "Włączona", "Wyłączona"))),
                new Section("environment", "Środowisko", "Profil uruchomienia i narzędzia deweloperskie.", List.of(
                        new Setting("Profil", env.getActiveProfiles().length == 0 ? "domyślny"
                                : String.join(", ", Arrays.asList(env.getActiveProfiles())), true, "SPRING_PROFILES_ACTIVE", null),
                        flag("Symulator płatności", "shopivo.payments.fake-gateway.enabled", false, null, "Włączony", "Wyłączony"),
                        flag("Symulator przewoźnika", "shopivo.shipping.fake-carrier.enabled", false, null, "Włączony", "Wyłączony"))));
    }

    // --- rows

    private Setting text(String label, String key, String envVar, String hint) {
        return text(label, key, envVar, hint, null);
    }

    private Setting text(String label, String key, String envVar, String hint, String fallback) {
        String v = str(key, fallback);
        return new Setting(label, v, v != null, envVar, hint);
    }

    /** Only whether a secret is configured — its value never leaves the server. */
    private Setting secret(String label, String key, String envVar) {
        boolean set = isSet(key);
        return new Setting(label, set ? "Ustawione" : "Nie ustawione", set, envVar, null);
    }

    private Setting flag(String label, String key, boolean fallback, String envVar, String on, String off) {
        boolean v = binder.bind(key, Boolean.class).orElse(fallback);
        return new Setting(label, v ? on : off, true, envVar, null);
    }

    private Setting duration(String label, String key, String fallback, String envVar, String suffix) {
        String v = human(dur(key, fallback));
        return new Setting(label, suffix == null ? v : v + " " + suffix, true, envVar, null);
    }

    private String storage() {
        if (!"s3".equalsIgnoreCase(str("shopivo.storage.type", "local"))) return "Dysk serwera (" + str("shopivo.storage.local-dir", "") + ")";
        String bucket = str("shopivo.storage.bucket", null);
        return "S3" + (bucket == null ? "" : ", bucket " + bucket);
    }

    private String captcha() {
        String p = str("shopivo.captcha.provider", "none");
        return switch (p.toLowerCase()) {
            case "none" -> "Wyłączona";
            case "turnstile" -> "Cloudflare Turnstile";
            default -> p;
        };
    }

    // --- values

    private String str(String key, String fallback) {
        String v = env.getProperty(key);
        return v == null || v.isBlank() ? fallback : v.trim();
    }

    private String firstSet(String... keys) {
        for (String k : keys) {
            String v = str(k, null);
            if (v != null) return v;
        }
        return null;
    }

    private boolean isSet(String key) {
        return str(key, null) != null;
    }

    private int intValue(String key, int fallback) {
        return binder.bind(key, Integer.class).orElse(fallback);
    }

    private Duration dur(String key, String fallback) {
        return binder.bind(key, Duration.class).orElseGet(() -> DurationStyle.detectAndParse(fallback));
    }

    static String percent(int bps) {
        return (bps % 100 == 0 ? String.valueOf(bps / 100) : String.valueOf(bps / 100.0).replace('.', ',')) + "%";
    }

    /** "7 dni", "12 godzin", "15 minut" — the largest whole unit. */
    static String human(Duration d) {
        long s = d.toSeconds();
        if (s > 0 && s % 86400 == 0) return plural(s / 86400, "dzień", "dni", "dni");
        if (s > 0 && s % 3600 == 0) return plural(s / 3600, "godzina", "godziny", "godzin");
        if (s > 0 && s % 60 == 0) return plural(s / 60, "minuta", "minuty", "minut");
        return plural(s, "sekunda", "sekundy", "sekund");
    }

    private static String plural(long n, String one, String few, String many) {
        String w = n == 1 ? one : (n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14)) ? few : many;
        return n + " " + w;
    }
}
