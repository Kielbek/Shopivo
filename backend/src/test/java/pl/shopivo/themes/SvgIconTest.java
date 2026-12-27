package pl.shopivo.themes;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.api.Test;
import pl.shopivo.shared.error.BusinessRuleException;

class SvgIconTest {

    @Test
    void keepsTheDrawingAndRemovesEverythingActive() {
        String out = SvgIcon.clean("""
                <?xml version="1.0"?>
                <!-- exported -->
                <svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" xmlns:inkscape="x" viewBox="0 0 32 32" onload="alert(1)" inkscape:version="1">
                  <script>alert(1)</script>
                  <foreignObject><div>hi</div></foreignObject>
                  <defs><linearGradient id="g"><stop offset="0" stop-color="#f00"/></linearGradient></defs>
                  <style>.a{fill:url(#g)}</style>
                  <style>@import url(https://evil.example/x.css);</style>
                  <a href="javascript:alert(1)"><circle r="3"/></a>
                  <rect class="a" width="32" height="32" rx="6" onclick="x()" fill="url(https://evil.example/p)"/>
                  <path d="M4 4h24v24H4z" style="fill:url(#g)"/>
                  <use xlink:href="https://evil.example/s.svg#a"/>
                  <use href="#g"/>
                  <image href="https://evil.example/t.png"/>
                </svg>""");
        assertThat(out).startsWith("<svg").contains("xmlns=\"http://www.w3.org/2000/svg\"", "viewBox=\"0 0 32 32\"",
                "<linearGradient id=\"g\">", ".a{fill:url(#g)}", "<rect class=\"a\"", "style=\"fill:url(#g)\"", "<use href=\"#g\"/>");
        assertThat(out.toLowerCase()).doesNotContain("script", "onload", "onclick", "foreignobject", "evil", "@import", "<a ", "<image",
                "inkscape", "<?xml", "<!--");
    }

    @Test
    void addsViewBoxFromSizeAndNamespaceWhenMissing() {
        String out = SvgIcon.clean("<svg width=\"48px\" height=\"48\"><circle cx=\"24\" cy=\"24\" r=\"20\" fill=\"#123456\"/></svg>");
        assertThat(out).contains("viewBox=\"0 0 48 48\"", "xmlns=\"http://www.w3.org/2000/svg\"");
        assertThat(SvgIcon.dataUri(out)).startsWith("data:image/svg+xml;base64,");
    }

    @Test
    void refusesWhatIsNotAnSvgImage() {
        for (String bad : new String[] {"", "<html><body/></html>", "<svg viewBox='0 0 1 1'>", "<svg viewBox='0 0 1 1'><script/></svg>",
                "<svg><rect width='1' height='1'/></svg>",
                "<!DOCTYPE svg [<!ENTITY x SYSTEM \"file:///etc/passwd\">]><svg viewBox='0 0 1 1'><text>&x;</text></svg>"}) {
            assertThatThrownBy(() -> SvgIcon.clean(bad)).as(bad).isInstanceOf(BusinessRuleException.class);
        }
    }
}
