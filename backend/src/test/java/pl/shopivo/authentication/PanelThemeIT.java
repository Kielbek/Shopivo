package pl.shopivo.authentication;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.Map;
import org.junit.jupiter.api.Test;
import pl.shopivo.support.ApiClient;
import pl.shopivo.support.IntegrationTest;

class PanelThemeIT extends IntegrationTest {

    @Test
    void themeIsKeptOnTheAccountAcrossDevices() {
        String email = uniqueEmail("theme");
        ApiClient laptop = registeredUser(email);
        assertThat(laptop.get("/api/v1/auth/me").json().get("panelTheme").isNull()).isTrue();

        assertThat(laptop.put("/api/v1/account/theme", Map.of("theme", "DARK")).status()).isEqualTo(204);

        ApiClient phone = client();
        assertThat(phone.post("/api/v1/auth/login", Map.of("email", email, "password", PASSWORD, "rememberMe", false)).status()).isEqualTo(200);
        assertThat(phone.get("/api/v1/auth/me").json().get("panelTheme").asString()).isEqualTo("DARK");

        assertThat(phone.put("/api/v1/account/theme", Map.of("theme", "PURPLE")).status()).isEqualTo(400);
        assertThat(phone.put("/api/v1/account/theme", Map.of()).status()).isEqualTo(400);
        assertThat(phone.put("/api/v1/account/theme", Map.of("theme", "LIGHT")).status()).isEqualTo(204);
        assertThat(laptop.get("/api/v1/auth/me").json().get("panelTheme").asString()).isEqualTo("LIGHT");

        assertThat(client().put("/api/v1/account/theme", Map.of("theme", "DARK")).status()).isIn(401, 403);
    }
}
