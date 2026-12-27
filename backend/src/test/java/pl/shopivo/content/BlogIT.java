package pl.shopivo.content;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpServletResponse;
import pl.shopivo.shared.tenancy.TenantContext;
import pl.shopivo.storefront.StorefrontIT;
import pl.shopivo.support.ApiClient;
import pl.shopivo.support.IntegrationTest;
import tools.jackson.databind.JsonNode;

/** The store blog: categories, cover and photos in the text, author, tags, related products and scheduled publication. */
class BlogIT extends IntegrationTest {

    @Autowired
    private JdbcTemplate jdbc;
    @Autowired
    private Content content;

    private static String base(String t) {
        return "/api/v1/tenants/" + t;
    }

    private MockHttpServletResponse sf(String host, String path) throws Exception {
        return mvc.perform(get("/api/v1/storefront" + path).header("Host", host)).andReturn().getResponse();
    }

    private JsonNode json(MockHttpServletResponse r) throws Exception {
        return jsonMapper.readTree(r.getContentAsString(java.nio.charset.StandardCharsets.UTF_8));
    }

    private static Map<String, Object> post(String title, String body, String status, long version) {
        Map<String, Object> m = new HashMap<>();
        m.put("kind", "POST");
        m.put("title", title);
        m.put("body", body);
        m.put("status", status);
        m.put("version", version);
        return m;
    }

    private String sellableStore(ApiClient owner, String name, String slug) {
        String t = createStore(owner, name, slug);
        Map<String, Object> v = new HashMap<>(Map.of("optionValues", Map.of(), "sku", "W-1", "priceMinor", 12900, "trackInventory", false,
                "allowBackorder", false, "initialStock", 0));
        owner.post(base(t) + "/products", Map.of("name", "Wazon toczony", "status", "ACTIVE", "variants", List.of(v), "version", 0));
        owner.post(base(t) + "/shipping-methods", Map.of("name", "Kurier", "type", "COURIER", "priceMinor", 1500, "active", true, "version", 0));
        owner.put(base(t) + "/payment-settings", Map.of("bankTransferEnabled", false, "codEnabled", true, "codFeeMinor", 0,
                "unpaidCancelDays", 7, "version", -1));
        publishStore(owner, t);
        return t;
    }

    @Test
    void postsHaveCoverPhotosCategoriesTagsAndRelatedProducts() throws Exception {
        ApiClient owner = registeredUser(uniqueEmail("blog-pro"));
        String slug = uniqueSlug("blog-pro");
        String host = slug + ".shopivo.test";
        String t = sellableStore(owner, "Pracownia Glina", slug);
        String productId = owner.get(base(t) + "/products").json().get("items").get(0).get("id").asString();

        // No post yet: the store has no blog, and it cannot be switched on
        assertThat(json(sf(host, "/store")).get("blogEnabled").asBoolean()).isFalse();
        assertThat(sf(host, "/posts").getStatus()).isEqualTo(404);
        assertThat(owner.put(base(t) + "/blog-settings", Map.of("enabled", true)).code()).isEqualTo("BLOG_EMPTY");

        // Categories: unique names, the address stays after a rename
        var tips = owner.post(base(t) + "/blog-categories", Map.of("name", "Porady"));
        assertThat(tips.status()).as(tips.body()).isEqualTo(201);
        assertThat(tips.json().get("slug").asString()).isEqualTo("porady");
        assertThat(owner.post(base(t) + "/blog-categories", Map.of("name", " porady ")).code()).isEqualTo("CATEGORY_EXISTS");
        String news = owner.post(base(t) + "/blog-categories", Map.of("name", "Nowości")).json().get("id").asString();
        var renamed = owner.put(base(t) + "/blog-categories/" + tips.json().get("id").asString(), Map.of("name", "Porady i inspiracje"));
        assertThat(renamed.json().get("slug").asString()).isEqualTo("porady");
        String tipsId = tips.json().get("id").asString();

        // A draft first, then its photos (cover + one in the text)
        var draft = owner.post(base(t) + "/content", post("Jak dbać o ceramikę", "Wstęp.", "DRAFT", 0));
        assertThat(draft.status()).as(draft.body()).isEqualTo(201);
        String id = draft.json().get("id").asString();
        var cover = owner.upload(base(t) + "/content/" + id + "/images", StorefrontIT.png(1600, 900), "okladka.png", "image/png");
        assertThat(cover.status()).as(cover.body()).isEqualTo(201);
        String coverId = cover.json().get("id").asString();
        String photoId = owner.upload(base(t) + "/content/" + id + "/images", StorefrontIT.png(1200, 800), "wazon.png", "image/png")
                .json().get("id").asString();
        String spareId = owner.upload(base(t) + "/content/" + id + "/images", StorefrontIT.png(800, 800), "zapas.png", "image/png")
                .json().get("id").asString();
        assertThat(owner.put(base(t) + "/content/" + id + "/images/" + photoId, Map.of("alt", "Wazon na półce")).json().get("alt").asString())
                .isEqualTo("Wazon na półce");

        String body = "Wstęp.\n\n![Wazon na półce](image:" + photoId + " \"Szkliwo matowe\"){szeroko}\n\n> Glina lubi cierpliwość.\n\n"
                + "[[produkt:" + productId + "]]\n\n## Mycie\n\nTylko ręcznie.";
        Map<String, Object> in = post("Jak dbać o ceramikę", body, "PUBLISHED", draft.json().get("version").asLong());
        in.put("coverImageId", coverId);
        in.put("categoryId", tipsId);
        in.put("authorName", "Anna z pracowni");
        in.put("tags", List.of("ceramika", "#Pielęgnacja", "ceramika", " "));
        in.put("relatedProductIds", List.of(productId));
        var saved = owner.put(base(t) + "/content/" + id, in);
        assertThat(saved.status()).as(saved.body()).isEqualTo(200);
        assertThat(saved.json().get("tags").toString()).isEqualTo("[\"ceramika\",\"Pielęgnacja\"]");
        assertThat(saved.json().get("authorName").asString()).isEqualTo("Anna z pracowni");
        // The spare photo was neither the cover nor in the text: removed on save
        assertThat(saved.json().get("images").findValuesAsString("id")).containsExactlyInAnyOrder(coverId, photoId);
        assertThat(spareId).isNotIn(saved.json().get("images").findValuesAsString("id"));

        // Panel list shows the cover thumbnail and category
        JsonNode row = owner.get(base(t) + "/content?kind=POST").json().get("items").get(0);
        assertThat(row.get("coverUrl").asString()).contains(coverId).endsWith("/w400.png");
        assertThat(row.get("categoryName").asString()).isEqualTo("Porady i inspiracje");

        // Storefront: card with cover, category, reading time; article with its photos and related products
        JsonNode card = json(sf(host, "/posts")).get("items").get(0);
        assertThat(card.get("cover").get("urls").get("w1200").asString()).contains(coverId);
        assertThat(card.get("category").get("slug").asString()).isEqualTo("porady");
        assertThat(card.get("readingMinutes").asInt()).isEqualTo(1);
        assertThat(card.get("excerpt").asString()).isEqualTo("Wstęp. Glina lubi cierpliwość. Mycie Tylko ręcznie.");
        JsonNode article = json(sf(host, "/posts/jak-dbac-o-ceramike"));
        assertThat(article.get("images").findValuesAsString("id")).containsExactly(photoId);
        assertThat(article.get("images").get(0).get("alt").asString()).isEqualTo("Wazon na półce");
        assertThat(article.get("relatedProductIds").get(0).asString()).isEqualTo(productId);
        assertThat(article.get("authorName").asString()).isEqualTo("Anna z pracowni");

        // Filters: by category and tag; categories list only those with live posts
        assertThat(json(sf(host, "/posts?category=porady")).get("totalItems").asInt()).isEqualTo(1);
        assertThat(json(sf(host, "/posts?category=nowosci")).get("totalItems").asInt()).isZero();
        assertThat(json(sf(host, "/posts?tag=PIELĘGNACJA")).get("totalItems").asInt()).isEqualTo(1);
        JsonNode cats = json(sf(host, "/blog-categories"));
        assertThat(cats.size()).isEqualTo(1);
        assertThat(cats.get(0).get("posts").asInt()).isEqualTo(1);

        // The merchant switches the blog off: posts stay in the panel, the store has no blog at all
        assertThat(owner.get(base(t) + "/blog-settings").json().get("enabled").asBoolean()).isTrue();
        assertThat(owner.put(base(t) + "/blog-settings", Map.of("enabled", false)).json().get("enabled").asBoolean()).isFalse();
        assertThat(sf(host, "/posts").getStatus()).isEqualTo(404);
        assertThat(sf(host, "/posts/jak-dbac-o-ceramike").getStatus()).isEqualTo(404);
        assertThat(json(sf(host, "/blog-categories")).size()).isZero();
        JsonNode store = json(sf(host, "/store"));
        assertThat(store.get("blog").asBoolean()).isFalse();
        assertThat(store.get("blogEnabled").asBoolean()).isFalse();
        String sitemap = sf(host, "/sitemap.xml").getContentAsString(java.nio.charset.StandardCharsets.UTF_8);
        assertThat(sitemap).doesNotContain(".test/blog");
        assertThat(owner.get(base(t) + "/content?kind=POST").json().get("totalItems").asInt()).isEqualTo(1);
        // Another store can't switch it back for this one
        ApiClient other = registeredUser(uniqueEmail("blog-pro-c"));
        assertThat(other.put(base(t) + "/blog-settings", Map.of("enabled", true)).status()).isIn(403, 404);
        owner.put(base(t) + "/blog-settings", Map.of("enabled", true));
        assertThat(sf(host, "/posts/jak-dbac-o-ceramike").getStatus()).isEqualTo(200);
        assertThat(json(sf(host, "/store")).get("blogEnabled").asBoolean()).isTrue();

        // Validation: a photo of another post can't be the cover; unknown products and categories are refused
        String otherId = owner.post(base(t) + "/content", post("Inny wpis", "x", "DRAFT", 0)).json().get("id").asString();
        Map<String, Object> bad = post("Inny wpis", "x", "DRAFT", 0);
        bad.put("coverImageId", coverId);
        assertThat(owner.put(base(t) + "/content/" + otherId, bad).code()).isEqualTo("INVALID_COVER");
        bad.remove("coverImageId");
        bad.put("relatedProductIds", List.of(UUID.randomUUID().toString()));
        assertThat(owner.put(base(t) + "/content/" + otherId, bad).code()).isEqualTo("INVALID_PRODUCT");
        bad.remove("relatedProductIds");
        bad.put("categoryId", UUID.randomUUID().toString());
        assertThat(owner.put(base(t) + "/content/" + otherId, bad).code()).isEqualTo("INVALID_CATEGORY");
        bad.remove("categoryId");
        bad.put("tags", List.of("1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11"));
        assertThat(owner.put(base(t) + "/content/" + otherId, bad).code()).isEqualTo("TOO_MANY_TAGS");

        // Another store can't touch these photos or categories
        ApiClient stranger = registeredUser(uniqueEmail("blog-pro-b"));
        String tb = createStore(stranger, "Obcy", uniqueSlug("blog-pro-b"));
        assertThat(stranger.delete(base(tb) + "/content/" + id + "/images/" + photoId).status()).isEqualTo(404);
        assertThat(stranger.delete(base(tb) + "/blog-categories/" + news).status()).isEqualTo(404);

        // Deleting a category keeps its posts (without a category)
        assertThat(owner.delete(base(t) + "/blog-categories/" + tipsId).status()).isEqualTo(204);
        assertThat(owner.get(base(t) + "/content/" + id).json().get("categoryId").isNull()).isTrue();
    }

    @Test
    void scheduledPostsGoLiveByThemselves() throws Exception {
        ApiClient owner = registeredUser(uniqueEmail("blog-plan"));
        String slug = uniqueSlug("blog-plan");
        String host = slug + ".shopivo.test";
        String t = sellableStore(owner, "Planowanie", slug);

        Instant tomorrow = Instant.now().plus(1, ChronoUnit.DAYS).truncatedTo(ChronoUnit.MINUTES);
        Map<String, Object> in = post("Nowa kolekcja", "Już jutro!", "SCHEDULED", 0);
        in.put("scheduledAt", tomorrow.toString());
        var created = owner.post(base(t) + "/content", in);
        assertThat(created.status()).as(created.body()).isEqualTo(201);
        assertThat(created.json().get("status").asString()).isEqualTo("SCHEDULED");
        assertThat(Instant.parse(created.json().get("scheduledAt").asString())).isEqualTo(tomorrow);
        String id = created.json().get("id").asString();
        assertThat(owner.get(base(t) + "/content/counts?kind=POST").json().get("scheduled").asInt()).isEqualTo(1);

        // Not visible before its time: with no live post the store has no blog yet
        assertThat(sf(host, "/posts/nowa-kolekcja").getStatus()).isEqualTo(404);
        assertThat(sf(host, "/posts").getStatus()).isEqualTo(404);

        // Validation
        Map<String, Object> noDate = post("Bez daty", "x", "SCHEDULED", 0);
        assertThat(owner.post(base(t) + "/content", noDate).code()).isEqualTo("SCHEDULE_REQUIRED");
        Map<String, Object> page = post("Strona", "x", "SCHEDULED", 0);
        page.put("kind", "PAGE");
        page.put("scheduledAt", tomorrow.toString());
        assertThat(owner.post(base(t) + "/content", page).code()).isEqualTo("SCHEDULE_POSTS_ONLY");
        // A time in the past simply publishes
        Map<String, Object> past = post("Od razu", "x", "SCHEDULED", 0);
        past.put("scheduledAt", Instant.now().minus(1, ChronoUnit.HOURS).toString());
        assertThat(owner.post(base(t) + "/content", past).json().get("status").asString()).isEqualTo("PUBLISHED");

        // The time comes (moved to the past here): the store shows it at once, dated with the scheduled moment
        Instant due = Instant.now().minus(5, ChronoUnit.MINUTES).truncatedTo(ChronoUnit.SECONDS);
        TenantContext.runInTenant(UUID.fromString(t), () -> jdbc.update("update content_entries set scheduled_at = ? where id = ?",
                java.sql.Timestamp.from(due), UUID.fromString(id)));
        JsonNode live = json(sf(host, "/posts/nowa-kolekcja"));
        assertThat(live.get("title").asString()).isEqualTo("Nowa kolekcja");
        assertThat(Instant.parse(live.get("publishedAt").asString())).isEqualTo(due);

        // …and the job marks it published (with a revision), keeping that date
        assertThat(content.publishDue(50)).isGreaterThanOrEqualTo(1);
        JsonNode view = owner.get(base(t) + "/content/" + id).json();
        assertThat(view.get("status").asString()).isEqualTo("PUBLISHED");
        assertThat(view.get("scheduledAt").isNull()).isTrue();
        assertThat(view.get("publishedRevision").asInt()).isEqualTo(1);
        assertThat(Instant.parse(view.get("publishedAt").asString())).isEqualTo(due);

        // A published post can't be scheduled again without withdrawing it
        Map<String, Object> again = post("Nowa kolekcja", "Już jutro!", "SCHEDULED", view.get("version").asLong());
        again.put("scheduledAt", tomorrow.toString());
        assertThat(owner.put(base(t) + "/content/" + id, again).code()).isEqualTo("ALREADY_PUBLISHED");

        // Withdrawing a scheduled post makes it a draft and forgets the date
        Map<String, Object> second = post("Zapowiedź", "x", "SCHEDULED", 0);
        second.put("scheduledAt", tomorrow.toString());
        var sec = owner.post(base(t) + "/content", second).json();
        var drafted = owner.put(base(t) + "/content/" + sec.get("id").asString(), post("Zapowiedź", "x", "DRAFT", sec.get("version").asLong())).json();
        assertThat(drafted.get("status").asString()).isEqualTo("DRAFT");
        assertThat(drafted.get("scheduledAt").isNull()).isTrue();
    }
}
