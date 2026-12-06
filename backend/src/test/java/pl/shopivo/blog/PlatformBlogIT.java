package pl.shopivo.blog;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.HashMap;
import java.util.Map;
import org.junit.jupiter.api.Test;
import pl.shopivo.support.ApiClient;
import pl.shopivo.support.IntegrationTest;

/** Sklepo's blog: staff write articles, only published ones are public, merchants cannot write. */
class PlatformBlogIT extends IntegrationTest {

    private static Map<String, Object> article(String title, String status) {
        Map<String, Object> m = new HashMap<>(Map.of("title", title, "category", "START", "cover", "start", "status", status,
                "excerpt", "Krótko o tym, od czego zacząć.", "body", "## Pierwszy krok\n\nTreść artykułu z **pogrubieniem**.\n\n- punkt"));
        return m;
    }

    @Test
    void theFirstGuidesArePublishedByTheMigration() {
        var guide = client().get("/api/v1/blog/seo-sklepu-internetowego");
        assertThat(guide.status()).isEqualTo(200);
        assertThat(guide.json().get("category").asString()).isEqualTo("MARKETING");
        assertThat(guide.json().get("cover").asString()).isEqualTo("seo");
        assertThat(guide.json().get("body").asString()).contains("## 1. Słowa kluczowe").contains("](/blog/");
        // V42 expanded the guides: practical sections and more official sources.
        assertThat(guide.json().get("body").asString()).contains("## Audyt SEO sklepu w godzinę", "developers.google.com/search/docs/fundamentals/creating-helpful-content").hasSizeGreaterThan(12_000);
        assertThat(client().get("/api/v1/blog").body()).contains("jak-zalozyc-sklep-internetowy", "jak-znalezc-dostawcow-do-sklepu");
        // V40 and V41 give all 20 guides a photo cover
        assertThat(client().get("/api/v1/blog/jak-zalozyc-sklep-internetowy").json().get("cover").asString()).isEqualTo("zakladanie-sklepu");
        for (String slug : java.util.List.of("jak-sprzedawac-rekodzielo", "jak-sprzedawac-swiece-sojowe", "jak-przeniesc-sklep-internetowy",
                "jak-sprzedawac-na-instagramie", "jak-znalezc-dostawcow-do-sklepu")) {
            assertThat(client().get("/api/v1/blog/" + slug).json().get("cover").isNull()).as(slug).isFalse();
        }
        // V43 adds guides 21-30; V44 gives 21-25 a photo cover, the rest show a text card
        assertThat(client().get("/api/v1/blog/sklep-internetowy-na-abonament").json().get("cover").asString()).isEqualTo("abonament");
        var naming = client().get("/api/v1/blog/jak-nazwac-sklep-internetowy");
        assertThat(naming.status()).isEqualTo(200);
        assertThat(naming.json().get("category").asString()).isEqualTo("MARKETING");
        assertThat(naming.json().get("cover").isNull()).isTrue();
        assertThat(naming.json().get("body").asString()).contains("## Test nazwy w pięciu krokach", "uprp.gov.pl", "## Źródła");
        assertThat(client().get("/api/v1/blog").body()).contains("jak-otworzyc-sklep-internetowy", "wlasny-sklep-czy-allegro", "darmowy-sklep-internetowy");
        // V45: the first 20 (most popular) guides stay on top, guides 21-30 follow them
        String list = client().get("/api/v1/blog").body();
        assertThat(list.indexOf("\"jak-otworzyc-sklep-internetowy\"")).isGreaterThan(list.indexOf("\"jak-znalezc-dostawcow-do-sklepu\""));
        assertThat(list.indexOf("\"jak-nazwac-sklep-internetowy\"")).isGreaterThan(list.indexOf("\"jak-otworzyc-sklep-internetowy\""));
    }

    @Test
    void staffPublishAndVisitorsReadOnlyPublished() {
        ApiClient admin = login("admin@shopivo.test", "Platforma!Testowa-2026");
        String suffix = String.valueOf(System.nanoTime());
        var draft = admin.post("/api/v1/admin/blog", article("Jak założyć sklep internetowy " + suffix, "DRAFT"));
        assertThat(draft.status()).isEqualTo(201);
        String slug = draft.json().get("slug").asString();
        assertThat(slug).isEqualTo("jak-zalozyc-sklep-internetowy-" + suffix);
        String id = draft.json().get("id").asString();

        ApiClient visitor = client();
        assertThat(visitor.get("/api/v1/blog").body()).doesNotContain(slug);
        assertThat(visitor.get("/api/v1/blog/" + slug).status()).isEqualTo(404);

        var published = admin.put("/api/v1/admin/blog/" + id, article("Jak założyć sklep internetowy " + suffix, "PUBLISHED"));
        assertThat(published.status()).isEqualTo(200);
        assertThat(published.json().get("publishedAt").isNull()).isFalse();
        var list = visitor.get("/api/v1/blog");
        assertThat(list.status()).isEqualTo(200);
        assertThat(list.body()).contains(slug).doesNotContain("Treść artykułu"); // the list carries no body
        var one = visitor.get("/api/v1/blog/" + slug);
        assertThat(one.json().get("body").asString()).contains("## Pierwszy krok");

        // Validation: unknown cover, bad slug, duplicate slug, publishing without content
        Map<String, Object> bad = article("Inny", "DRAFT");
        bad.put("cover", "../../etc/passwd");
        assertThat(admin.post("/api/v1/admin/blog", bad).code()).isEqualTo("INVALID_COVER");
        bad = article("Inny", "DRAFT");
        bad.put("slug", "Zły Adres");
        assertThat(admin.post("/api/v1/admin/blog", bad).code()).isEqualTo("INVALID_SLUG");
        bad = article("Inny", "DRAFT");
        bad.put("slug", slug);
        assertThat(admin.post("/api/v1/admin/blog", bad).code()).isEqualTo("SLUG_TAKEN");
        bad = article("Pusty " + suffix, "PUBLISHED");
        bad.put("body", "  ");
        assertThat(admin.post("/api/v1/admin/blog", bad).code()).isEqualTo("INCOMPLETE_ARTICLE");

        // Merchants cannot write or read drafts; visitors cannot use the staff API
        ApiClient merchant = registeredUser(uniqueEmail("blog"));
        assertThat(merchant.post("/api/v1/admin/blog", article("Obcy", "PUBLISHED")).status()).isEqualTo(403);
        assertThat(merchant.get("/api/v1/admin/blog").status()).isEqualTo(403);
        assertThat(visitor.get("/api/v1/admin/blog").status()).isEqualTo(401);

        assertThat(admin.delete("/api/v1/admin/blog/" + id).status()).isEqualTo(204);
        assertThat(visitor.get("/api/v1/blog/" + slug).status()).isEqualTo(404);
    }
}
