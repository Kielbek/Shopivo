package pl.shopivo.analytics;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import pl.shopivo.analytics.TrafficSource.Device;
import pl.shopivo.analytics.TrafficSource.Kind;
import pl.shopivo.analytics.TrafficSource.Source;

class TrafficSourceTest {

    @Test
    void classifiesTheUsualWaysIntoAStore() {
        assertThat(TrafficSource.classify("/", null, "sklep.pl")).isEqualTo(new Source(Kind.DIRECT, null, null));
        assertThat(TrafficSource.classify("/", "https://www.google.pl/", "sklep.pl")).isEqualTo(new Source(Kind.SEARCH, "Google", null));
        assertThat(TrafficSource.classify("/", "https://l.instagram.com/", "sklep.pl").name()).isEqualTo("Instagram");
        assertThat(TrafficSource.classify("/", "https://t.co/abc", "sklep.pl").name()).isEqualTo("X");
        assertThat(TrafficSource.classify("/", "https://www.netflix.com/", "sklep.pl")).isEqualTo(new Source(Kind.REFERRAL, "netflix.com", null));
        assertThat(TrafficSource.classify("/?gclid=abc", "https://www.google.com/", "sklep.pl")).isEqualTo(new Source(Kind.ADS, "Google Ads", null));
        assertThat(TrafficSource.classify("/?utm_source=facebook&utm_medium=cpc&utm_campaign=lato", null, "sklep.pl"))
                .isEqualTo(new Source(Kind.ADS, "facebook", "lato"));
        assertThat(TrafficSource.classify("/?utm_source=newsletter&utm_medium=email&utm_campaign=x", null, "sklep.pl").kind()).isEqualTo(Kind.EMAIL);
        // a page of the store itself (tab restored, another day) is not a referral
        assertThat(TrafficSource.classify("/koszyk", "https://sklep.pl/produkt/a", "sklep.pl").kind()).isEqualTo(Kind.DIRECT);
        assertThat(TrafficSource.classify("/", "not a url", "sklep.pl").kind()).isEqualTo(Kind.DIRECT);
    }

    @Test
    void tellsDevicesAndBotsApart() {
        assertThat(TrafficSource.device("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile/15E148")).isEqualTo(Device.MOBILE);
        assertThat(TrafficSource.device("Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X)")).isEqualTo(Device.TABLET);
        assertThat(TrafficSource.device("Mozilla/5.0 (Linux; Android 14; SM-X200) AppleWebKit/537.36 Safari/537.36")).isEqualTo(Device.TABLET);
        assertThat(TrafficSource.device("Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140.0")).isEqualTo(Device.DESKTOP);
        assertThat(TrafficSource.isBot("Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)")).isTrue();
        assertThat(TrafficSource.isBot("Mozilla/5.0 (X11; Linux x86_64) HeadlessChrome/140.0 Safari/537.36")).isTrue();
        assertThat(TrafficSource.isBot(null)).isTrue();
        assertThat(TrafficSource.isBot("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/140.0 Safari/537.36")).isFalse();
    }

    @Test
    void keepsOnlyThePathOfTheLandingPageAndNormalisesSearchTerms() {
        assertThat(Traffic.path("/produkt/a?utm_source=x#top")).isEqualTo("/produkt/a");
        assertThat(Traffic.path("https://sklep.pl/koszyk?t=1")).isEqualTo("/koszyk");
        assertThat(Traffic.term("  Różowy   KUBEK ")).isEqualTo("różowy kubek");
        assertThat(Traffic.term("   ")).isNull();
    }
}
