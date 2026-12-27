package pl.shopivo.webhooks;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.net.InetAddress;
import org.junit.jupiter.api.Test;
import pl.shopivo.shared.error.BusinessRuleException;

class WebhookTargetsTest {

    private final WebhookTargets production = new WebhookTargets(false);

    @Test
    void onlyPublicHttpsAddresses() {
        assertThatThrownBy(() -> production.validate("http://93.184.215.14/hook")).isInstanceOf(BusinessRuleException.class).hasMessageContaining("https://");
        assertThatThrownBy(() -> production.validate("ftp://example.com")).isInstanceOf(BusinessRuleException.class);
        assertThatThrownBy(() -> production.validate("https://user:pass@93.184.215.14/hook")).isInstanceOf(BusinessRuleException.class);
        assertThatThrownBy(() -> production.validate("nie adres")).isInstanceOf(BusinessRuleException.class);
        for (String internal : new String[] {"https://127.0.0.1/x", "https://10.1.2.3/x", "https://192.168.1.10/x", "https://172.16.5.5/x",
                "https://169.254.169.254/latest/meta-data", "https://100.64.0.1/x", "https://0.0.0.0/x", "https://[::1]/x", "https://[fd00::1]/x"}) {
            assertThatThrownBy(() -> production.validate(internal)).as(internal).isInstanceOf(BusinessRuleException.class)
                    .hasMessageContaining("sieci wewnętrznej");
        }
        assertThat(production.validate("https://93.184.215.14/hooks/shopivo?x=1").toString()).isEqualTo("https://93.184.215.14/hooks/shopivo?x=1");
    }

    @Test
    void signatureIsHmacOfTimestampAndBody() throws Exception {
        assertThat(WebhookSender.signature("whsec_test", 1700000000L, "{\"a\":1}"))
                .isEqualTo("t=1700000000,v1=" + hmac("whsec_test", "1700000000.{\"a\":1}"));
        assertThat(WebhookTargets.internal(InetAddress.getByName("8.8.8.8"))).isFalse();
    }

    private static String hmac(String key, String data) throws Exception {
        javax.crypto.Mac mac = javax.crypto.Mac.getInstance("HmacSHA256");
        mac.init(new javax.crypto.spec.SecretKeySpec(key.getBytes(), "HmacSHA256"));
        return java.util.HexFormat.of().formatHex(mac.doFinal(data.getBytes(java.nio.charset.StandardCharsets.UTF_8)));
    }
}
