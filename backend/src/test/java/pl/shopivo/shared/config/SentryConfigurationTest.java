package pl.shopivo.shared.config;

import static org.assertj.core.api.Assertions.assertThat;

import io.sentry.Breadcrumb;
import io.sentry.Hint;
import io.sentry.SentryEvent;
import io.sentry.protocol.Request;
import io.sentry.protocol.User;
import java.util.Map;
import org.junit.jupiter.api.Test;

class SentryConfigurationTest {

    private final SentryConfiguration config = new SentryConfiguration();

    @Test
    void errorReportsCarryNoPersonalOrSecretData() {
        SentryEvent event = new SentryEvent();
        Request request = new Request();
        request.setMethod("POST");
        request.setUrl("https://api.sklepo.pl/api/v1/storefront/cart/recover?token=sekret");
        request.setQueryString("token=sekret");
        request.setCookies("SESSION=abc");
        request.setHeaders(Map.of("Authorization", "Bearer x"));
        request.setData("{\"email\":\"jan@example.com\"}");
        event.setRequest(request);
        User user = new User();
        user.setEmail("jan@example.com");
        user.setIpAddress("203.0.113.7");
        event.setUser(user);
        event.setServerName("host-1");

        SentryEvent out = config.shopivoSentryScrubber().execute(event, new Hint());

        assertThat(out.getRequest().getMethod()).isEqualTo("POST");
        assertThat(out.getRequest().getUrl()).isEqualTo("https://api.sklepo.pl/api/v1/storefront/cart/recover");
        assertThat(out.getRequest().getQueryString()).isNull();
        assertThat(out.getRequest().getCookies()).isNull();
        assertThat(out.getRequest().getHeaders()).isNull();
        assertThat(out.getRequest().getData()).isNull();
        assertThat(out.getUser()).isNull();
        assertThat(out.getServerName()).isNull();
    }

    @Test
    void breadcrumbUrlsLoseTheirQueryString() {
        Breadcrumb b = Breadcrumb.http("https://api.stripe.com/v1/refunds?x=1", "POST");
        Breadcrumb out = config.shopivoSentryBreadcrumbs().execute(b, new Hint());
        assertThat(out.getData("url")).isEqualTo("https://api.stripe.com/v1/refunds");
    }
}
