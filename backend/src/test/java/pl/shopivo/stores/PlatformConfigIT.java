package pl.shopivo.stores;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import pl.shopivo.domains.StoreDomains;
import pl.shopivo.support.IntegrationTest;

/** The platform's public addresses: visitors of /szablony build the template demo host (demo.<domain>) from them. */
class PlatformConfigIT extends IntegrationTest {

    @Test
    void platformConfigIsPublicAndTheDemoLabelIsReserved() {
        var config = client().get("/api/v1/stores/config");
        assertThat(config.status()).isEqualTo(200);
        assertThat(config.json().get("platformDomain").asString()).isNotBlank();
        assertThat(config.json().get("storefrontUrlTemplate").asString()).contains("{host}");
        // No store can take the demo host
        assertThat(StoreDomains.RESERVED_LABELS).contains("demo");
        // Only reads are public
        assertThat(client().post("/api/v1/stores/config", java.util.Map.of()).status()).isIn(401, 403, 405);
    }
}
