package pl.shopivo.admin;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Duration;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.env.Environment;
import pl.shopivo.support.ApiClient;
import pl.shopivo.support.IntegrationTest;
import tools.jackson.databind.JsonNode;

/** Staff see how the platform is configured; secrets are reported only as set or not set. */
class PlatformSettingsIT extends IntegrationTest {

    @Autowired
    Environment environment;

    @Test
    void staffSeeConfigurationWithoutSecrets() {
        ApiClient admin = login("admin@shopivo.test", "Platforma!Testowa-2026");
        ApiClient owner = registeredUser(uniqueEmail("ustawienia"));
        assertThat(owner.get("/api/v1/admin/settings").status()).isEqualTo(403);

        var res = admin.get("/api/v1/admin/settings");
        assertThat(res.status()).as(res.body()).isEqualTo(200);
        JsonNode billing = null;
        for (JsonNode s : res.json()) if (s.get("key").asString().equals("billing")) billing = s;
        assertThat(billing).isNotNull();
        boolean afterSales = false;
        for (JsonNode r : billing.get("settings"))
            if (r.get("label").asString().startsWith("Obsługa posprzedażowa")) afterSales = r.get("value").asString().equals("60 dni");
        assertThat(afterSales).isTrue();

        String keys = environment.getProperty("shopivo.security.encryption.keys");
        if (keys != null && !keys.isBlank()) assertThat(res.body()).doesNotContain(keys);
        assertThat(res.body()).contains("Klucze szyfrowania danych sklepów");
    }

    @Test
    void humanDurations() {
        assertThat(PlatformSettings.human(Duration.ofDays(1))).isEqualTo("1 dzień");
        assertThat(PlatformSettings.human(Duration.ofDays(60))).isEqualTo("60 dni");
        assertThat(PlatformSettings.human(Duration.ofHours(12))).isEqualTo("12 godzin");
        assertThat(PlatformSettings.human(Duration.ofMinutes(15))).isEqualTo("15 minut");
        assertThat(PlatformSettings.human(Duration.ofMinutes(2))).isEqualTo("2 minuty");
        assertThat(PlatformSettings.percent(2300)).isEqualTo("23%");
        assertThat(PlatformSettings.percent(850)).isEqualTo("8,5%");
    }
}
