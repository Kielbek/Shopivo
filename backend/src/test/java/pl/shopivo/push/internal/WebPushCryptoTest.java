package pl.shopivo.push.internal;

import static org.assertj.core.api.Assertions.assertThat;

import java.nio.charset.StandardCharsets;
import java.security.Signature;
import java.time.Instant;
import java.util.Base64;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

class WebPushCryptoTest {

    /**
     * Expected bytes from the reference implementation of RFC 8188/8291 (python http_ece 1.x, by the RFC authors):
     * http_ece.encrypt(text, salt=salt, private_key=server, dh=uaPublic, auth_secret=auth, version="aes128gcm").
     */
    @Test
    void encryptsExactlyLikeTheReferenceImplementation() throws Exception {
        WebPushCrypto.Keys server = WebPushCrypto.Keys.parse(
                "BH2hBtym49cv0lVil-fRoC_21bbQo4h_VEQvDlf92KevHkRfkmW_Yr5N9dc9lD8Hh26QngNaG0YJfNEnRin-1Lk",
                "KjtMXW5_gJGis8TV5vcIGSo7TF1uf4CRorPE1eb3CBk");
        byte[] body = WebPushCrypto.encrypt("Nowe zamówienie nr 1001 · 123,00 zł".getBytes(StandardCharsets.UTF_8),
                WebPushCrypto.unb64("BFxgJSe4HpqDexUmTDg4UfXlrs3PQ1DToEgV9V_Itt0BMyeN4IxUZMDvhQbKKv9xCmDX-fSxoO2CplN8speSiL4"),
                WebPushCrypto.unb64("AQIDBAUGBwgJCgsMDQ4PEA"), server.publicKey(), server.privateKey(),
                WebPushCrypto.unb64("ZGVmZ2hpamtsbW5vcHFycw"));

        assertThat(WebPushCrypto.b64(body)).isEqualTo("ZGVmZ2hpamtsbW5vcHFycwAAEABBBH2hBtym49cv0lVil-fRoC_21bbQo4h_VEQvDlf92KevHk"
                + "RfkmW_Yr5N9dc9lD8Hh26QngNaG0YJfNEnRin-1Ll8vgzByHgrsMk6yGxKzfoCIMY-TbQAsgTXKvUCoWCDpd5sYXUAn-ozN9ByrGllrWipEq06aRV6");
    }

    @Test
    void vapidTokenIsAnEs256JwtForThePushServiceOrigin() throws Exception {
        WebPushCrypto.Keys keys = WebPushCrypto.Keys.generate();
        long exp = Instant.now().plusSeconds(3600).getEpochSecond();
        String auth = WebPushCrypto.vapidAuthorization(keys, "https://fcm.googleapis.com", "https://panel.example", exp);

        assertThat(auth).startsWith("vapid t=").endsWith(", k=" + keys.publicKeyBase64());
        String jwt = auth.substring("vapid t=".length(), auth.indexOf(", k="));
        String[] parts = jwt.split("\\.");
        JsonNode claims = JsonMapper.builder().build().readTree(Base64.getUrlDecoder().decode(parts[1]));
        assertThat(claims.get("aud").asString()).isEqualTo("https://fcm.googleapis.com");
        assertThat(claims.get("exp").asLong()).isEqualTo(exp);
        assertThat(claims.get("sub").asString()).isEqualTo("https://panel.example");

        Signature verify = Signature.getInstance("SHA256withECDSAinP1363Format");
        verify.initVerify(keys.publicKey());
        verify.update((parts[0] + "." + parts[1]).getBytes(StandardCharsets.US_ASCII));
        assertThat(verify.verify(Base64.getUrlDecoder().decode(parts[2]))).isTrue();
    }

    @Test
    void rejectsKeysThatAreNotFromABrowser() {
        assertThat(WebPushCrypto.validKeys("BFxgJSe4HpqDexUmTDg4UfXlrs3PQ1DToEgV9V_Itt0BMyeN4IxUZMDvhQbKKv9xCmDX-fSxoO2CplN8speSiL4",
                "AQIDBAUGBwgJCgsMDQ4PEA")).isTrue();
        assertThat(WebPushCrypto.validKeys("AAAA", "AQIDBAUGBwgJCgsMDQ4PEA")).isFalse();
        assertThat(WebPushCrypto.validKeys("BFxgJSe4HpqDexUmTDg4UfXlrs3PQ1DToEgV9V_Itt0BMyeN4IxUZMDvhQbKKv9xCmDX-fSxoO2CplN8speSiL4", "AQID"))
                .isFalse();
    }
}
