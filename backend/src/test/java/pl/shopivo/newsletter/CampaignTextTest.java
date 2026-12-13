package pl.shopivo.newsletter;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import org.junit.jupiter.api.Test;

/** Text of campaign e-mails: bold and links in the body, UTM tags on store links, links grouped without them. */
class CampaignTextTest {

    @Test
    void boldAndLinksBecomeSegmentsAndBadLinksStayText() {
        List<Campaigns.Segment> s = Campaigns.segments("A **B** [C](/x) [D](javascript:y) E", url -> "T" + url);
        assertThat(s).containsExactly(new Campaigns.Segment("A ", false, null), new Campaigns.Segment("B", true, null),
                new Campaigns.Segment(" ", false, null), new Campaigns.Segment("C", false, "T/x"), new Campaigns.Segment(" ", false, null),
                new Campaigns.Segment("[D](javascript:y)", false, null), new Campaigns.Segment(" E", false, null));
        assertThat(Campaigns.validLink("//evil.example")).isFalse();
        assertThat(Campaigns.validLink("https://example.com")).isTrue();
    }

    @Test
    void utmIsAddedBeforeTheFragmentAndRemovedForGrouping() {
        Campaigns.Campaign c = new Campaigns.Campaign(null, "Łódzkie nowości!", null, null, "x", null, null, null, List.of(), null,
                Campaigns.Audience.ALL, null, Campaigns.Status.DRAFT, 0, 0, 0, null, null, null, null, null, 0);
        assertThat(Campaigns.utm("/produkty?promocje=tak#top", c))
                .isEqualTo("/produkty?promocje=tak&utm_source=newsletter&utm_medium=email&utm_campaign=lodzkie-nowosci#top");
        assertThat(Campaigns.withoutUtm("https://s.pl/produkty?promocje=tak&utm_source=newsletter&utm_medium=email&utm_campaign=x#top"))
                .isEqualTo("https://s.pl/produkty?promocje=tak#top");
        assertThat(Campaigns.withoutUtm("https://s.pl/?utm_source=newsletter&utm_medium=email&utm_campaign=x")).isEqualTo("https://s.pl/");
    }
}
