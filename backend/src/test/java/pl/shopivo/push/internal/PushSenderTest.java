package pl.shopivo.push.internal;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

/** Which subscription addresses the server is willing to send to (the guard against using push as a request proxy). */
class PushSenderTest {

    private final PushSender sender = new PushSender("", "", true, "mailto:push@example.com",
            "fcm.googleapis.com,updates.push.services.mozilla.com,web.push.apple.com,*.notify.windows.com", false, null);

    @Test
    void sendsOnlyToKnownPushServicesOverHttps() {
        assertThat(sender.acceptsEndpoint("https://fcm.googleapis.com/fcm/send/abc")).isTrue();
        assertThat(sender.acceptsEndpoint("https://fcm.googleapis.com:443/fcm/send/abc")).isTrue();
        assertThat(sender.acceptsEndpoint("https://wns2-db5p.notify.windows.com/w/?token=x")).isTrue();
        assertThat(sender.acceptsEndpoint("https://web.push.apple.com/QGx")).isTrue();

        assertThat(sender.acceptsEndpoint("http://fcm.googleapis.com/fcm/send/abc")).isFalse();
        assertThat(sender.acceptsEndpoint("https://fcm.googleapis.com:22/fcm/send/abc")).isFalse();
        assertThat(sender.acceptsEndpoint("https://user@fcm.googleapis.com/fcm/send/abc")).isFalse();
        assertThat(sender.acceptsEndpoint("https://fcm.googleapis.com.evil.example/x")).isFalse();
        assertThat(sender.acceptsEndpoint("https://evilnotify.windows.com/x")).isFalse();
        assertThat(sender.acceptsEndpoint("https://169.254.169.254/latest/meta-data")).isFalse();
        assertThat(sender.acceptsEndpoint("not a url")).isFalse();
    }
}
