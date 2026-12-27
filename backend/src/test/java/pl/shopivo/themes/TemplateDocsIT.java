package pl.shopivo.themes;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;

import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletResponse;
import pl.shopivo.support.ApiClient;
import pl.shopivo.support.IntegrationTest;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ObjectNode;

class TemplateDocsIT extends IntegrationTest {

    private static String base(String t) {
        return "/api/v1/tenants/" + t;
    }

    private MockHttpServletResponse sf(String host, String path, String preview) throws Exception {
        var b = get("/api/v1/storefront" + path).header("Host", host);
        if (preview != null) b.header("X-Store-Preview", preview);
        return mvc.perform(b).andReturn().getResponse();
    }

    private JsonNode body(MockHttpServletResponse r) throws Exception {
        return jsonMapper.readTree(r.getContentAsString());
    }

    /** The template's default home page, as the editor starts from it. */
    private ObjectNode defaultHome(JsonNode template) {
        return (ObjectNode) template.get("defaults").get("index").deepCopy();
    }

    @Test
    void draftIsValidatedPreviewedPublishedAndRestorable() throws Exception {
        ApiClient owner = registeredUser(uniqueEmail("szablon"));
        String slug = uniqueSlug("szablon");
        String host = slug + ".shopivo.test";
        String t = createStore(owner, "Szablon", slug);
        var theme = owner.get(base(t) + "/theme").json();
        owner.put(base(t) + "/theme", Map.of("code", "BAWILOO", "version", theme.get("state").get("version").asLong()));

        var template = owner.get(base(t) + "/template");
        assertThat(template.status()).as(template.body()).isEqualTo(200);
        JsonNode tpl = template.json();
        assertThat(tpl.get("code").asString()).isEqualTo("BAWILOO");
        assertThat(tpl.get("sections").has("hero")).isTrue();
        assertThat(tpl.get("sections").get("hero").get("settings").get(0).get("id").asString()).isEqualTo("heading");
        assertThat(tpl.get("defaults").get("index").get("order").size()).isEqualTo(7);
        assertThat(tpl.get("state").get("version").asLong()).isEqualTo(-1);

        // Edit the home page: new heading, "O nas" first, newsletter hidden, a fifth benefit
        ObjectNode home = defaultHome(tpl);
        ((ObjectNode) home.get("sections").get("hero").get("settings")).put("heading", "Nowy\nnapis");
        var order = (tools.jackson.databind.node.ArrayNode) home.get("order");
        order.remove(5);
        order.insert(0, "about");
        ((ObjectNode) home.get("sections").get("newsletter")).put("disabled", true);
        ObjectNode benefits = (ObjectNode) home.get("sections").get("benefits");
        ((ObjectNode) benefits.get("blocks")).putObject("benefit-5").put("type", "benefit").putObject("settings").put("title", "PREZENTY");
        ((tools.jackson.databind.node.ArrayNode) benefits.get("block_order")).add("benefit-5");
        var saved = owner.put(base(t) + "/template/draft", Map.of("doc", Map.of("pages", Map.of("index", home)), "version", -1));
        assertThat(saved.status()).as(saved.body()).isEqualTo(200);
        long v = saved.json().get("version").asLong();
        assertThat(saved.json().get("unpublishedChanges").asBoolean()).isTrue();

        // Visitors see nothing of the draft; the preview token shows it
        String token = owner.post(base(t) + "/store/preview-token", Map.of()).json().get("token").asString();
        assertThat(body(sf(host, "/template", null)).get("doc").size()).isZero();
        JsonNode preview = body(sf(host, "/template", token));
        assertThat(preview.get("code").asString()).isEqualTo("BAWILOO");
        assertThat(preview.get("doc").get("pages").get("index").get("order").get(0).asString()).isEqualTo("about");
        assertThat(sf(host, "/template", token).getHeader("Cache-Control")).contains("no-store");

        // Rejected: unknown sections, a page losing its own section, unsafe links, foreign images, malformed setting keys…
        // (a well-formed setting the template no longer has is dropped instead — see the banner below)
        for (Object bad : List.of(
                Map.of("design", Map.of("font", "custom")),
                Map.of("design", Map.of("radius", 33)),
                Map.of("design", Map.of("radius", -1)),
                Map.of("design", Map.of("radius", 1.25)),
                Map.of("design", Map.of("css", "body{}")),
                Map.of("pages", Map.of("index", Map.of("sections", Map.of("x", Map.of("type", "nie-ma")), "order", List.of("x")))),
                Map.of("pages", Map.of("product", Map.of("sections", Map.of(), "order", List.of()))),
                Map.of("pages", Map.of("index", Map.of("sections", Map.of("h", Map.of("type", "header")), "order", List.of("h")))),
                Map.of("pages", Map.of("index", Map.of("sections", Map.of("h", Map.of("type", "hero", "settings", Map.of("button_url", "javascript:alert(1)"))), "order", List.of("h")))),
                Map.of("pages", Map.of("index", Map.of("sections", Map.of("h", Map.of("type", "hero", "settings", Map.of("image", "8f6c3f0e-1111-4111-8111-111111111111"))), "order", List.of("h")))),
                Map.of("pages", Map.of("index", Map.of("sections", Map.of("h", Map.of("type", "hero", "settings", Map.of("<script>", "x"))), "order", List.of("h")))),
                Map.of("pages", Map.of("index", Map.of("sections", Map.of("h", Map.of("type", "hero")), "order", List.of()))),
                Map.of("pages", Map.of("index", Map.of("sections", Map.of("f", Map.of("type", "featured-products", "settings",
                        Map.of("products", Map.of("source", "category", "count", 6)))), "order", List.of("f")))),
                Map.of("groups", Map.of("header", Map.of("sections", Map.of(), "order", List.of()))),
                Map.of("pages", Map.of("nie-ma", Map.of("sections", Map.of(), "order", List.of()))))) {
            var r = owner.put(base(t) + "/template/draft", Map.of("doc", bad, "version", v));
            assertThat(r.code()).as(bad.toString()).isEqualTo("INVALID_TEMPLATE_DOC");
        }
        // An image from the store's library is accepted
        String imageId = owner.upload(base(t) + "/theme/images", pl.shopivo.storefront.StorefrontIT.png(800, 400), "baner.png", "image/png")
                .json().get("id").asString();
        ((ObjectNode) home.get("sections").get("hero").get("settings")).put("image", imageId);
        var withImage = owner.put(base(t) + "/template/draft", Map.of("doc", Map.of("pages", Map.of("index", home)), "version", v));
        assertThat(withImage.status()).as(withImage.body()).isEqualTo(200);
        v = withImage.json().get("version").asLong();
        // Stale version: conflict, nothing lost
        assertThat(owner.put(base(t) + "/template/draft", Map.of("doc", Map.of(), "version", v - 1)).code()).isEqualTo("VERSION_CONFLICT");

        // Publish → visitors see it, the version is kept
        var published = owner.post(base(t) + "/template/publish", Map.of());
        assertThat(published.status()).as(published.body()).isEqualTo(200);
        assertThat(published.json().get("unpublishedChanges").asBoolean()).isFalse();
        assertThat(body(sf(host, "/template", null)).get("doc").get("pages").get("index").get("sections").get("hero").get("settings")
                .get("heading").asString()).isEqualTo("Nowy\nnapis");
        v = published.json().get("version").asLong();

        // Another change and publication; then the first look comes back as the draft
        var changed = owner.put(base(t) + "/template/draft", Map.of("doc", Map.of(), "version", v));
        v = changed.json().get("version").asLong();
        owner.post(base(t) + "/template/publish", Map.of());
        var versions = owner.get(base(t) + "/template").json().get("versions");
        assertThat(versions.size()).isEqualTo(2);
        long current = owner.get(base(t) + "/template").json().get("state").get("version").asLong();
        var restored = owner.post(base(t) + "/template/versions/" + versions.get(1).get("id").asString() + "/restore", Map.of("version", current));
        assertThat(restored.status()).as(restored.body()).isEqualTo(200);
        assertThat(restored.json().get("draft").get("pages").get("index").get("order").get(0).asString()).isEqualTo("about");
        assertThat(restored.json().get("unpublishedChanges").asBoolean()).isTrue();

        // Another store sees none of it
        ApiClient other = registeredUser(uniqueEmail("obcy"));
        createStore(other, "Obcy", uniqueSlug("obcy"));
        assertThat(other.get(base(t) + "/template").status()).isEqualTo(404);
        assertThat(other.put(base(t) + "/template/draft", Map.of("doc", Map.of(), "version", 0)).status()).isEqualTo(404);
    }

    /** Saving a new theme's draft must not change the live document or expose its old JSON to the new theme. */
    @Test
    void switchingDraftKeepsPublishedTemplateUntilPublication() throws Exception {
        ApiClient owner = registeredUser(uniqueEmail("zmiana-szablonu"));
        String slug = uniqueSlug("zmiana-szablonu");
        String host = slug + ".shopivo.test";
        String t = createStore(owner, "Zmiana szablonu", slug);
        var theme = owner.get(base(t) + "/theme").json();
        assertThat(owner.put(base(t) + "/theme", Map.of("code", "BAWILOO", "version", theme.get("state").get("version").asLong())).status()).isEqualTo(200);
        var old = owner.put(base(t) + "/template/draft", Map.of("doc", Map.of("colors", Map.of("primary", "#112233")), "version", -1));
        assertThat(old.status()).as(old.body()).isEqualTo(200);
        assertThat(owner.post(base(t) + "/template/publish", Map.of()).status()).isEqualTo(200);
        JsonNode liveBefore = body(sf(host, "/template", null));
        assertThat(liveBefore.get("code").asString()).isEqualTo("BAWILOO");
        assertThat(liveBefore.get("doc").get("colors").get("primary").asString()).isEqualTo("#112233");

        long themeVersion = owner.get(base(t) + "/theme").json().get("state").get("version").asLong();
        assertThat(owner.put(base(t) + "/theme", Map.of("code", "NORDIVO", "version", themeVersion)).status()).isEqualTo(200);
        long version = owner.get(base(t) + "/template").json().get("state").get("version").asLong();
        // Nordivo has its own palette; a color from Bawiloo must not be stored in its draft.
        var invalid = owner.put(base(t) + "/template/draft", Map.of("doc", Map.of("colors", Map.of("primary", "#445566")), "version", version));
        assertThat(invalid.status()).as(invalid.body()).isEqualTo(422);
        assertThat(invalid.code()).isEqualTo("INVALID_TEMPLATE_DOC");
        var saved = owner.put(base(t) + "/template/draft", Map.of("doc", Map.of("colors", Map.of("accent", "#445566"), "design", Map.of("font", "serif", "radius", 0)), "version", version));
        assertThat(saved.status()).as(saved.body()).isEqualTo(200);
        assertThat(saved.json().path("published").isObject()).isFalse();
        assertThat(body(sf(host, "/template", null))).isEqualTo(liveBefore);
        String token = owner.post(base(t) + "/store/preview-token", Map.of()).json().get("token").asString();
        JsonNode draft = body(sf(host, "/template", token));
        assertThat(draft.get("code").asString()).isEqualTo("NORDIVO");
        assertThat(draft.get("doc").get("colors").get("accent").asString()).isEqualTo("#445566");
        assertThat(draft.get("doc").get("design").get("font").asString()).isEqualTo("serif");
        assertThat(draft.get("doc").get("design").get("radius").asInt()).isZero();

        // A quick change on the unpublished theme also leaves the old live customization untouched.
        var quick = owner.post(base(t) + "/template/quick-sections", Map.of("kind", "FREE_SHIPPING", "show", true));
        assertThat(quick.status()).as(quick.body()).isEqualTo(200);
        assertThat(quick.json().get("live").asBoolean()).isFalse();
        assertThat(body(sf(host, "/template", null))).isEqualTo(liveBefore);

        assertThat(owner.post(base(t) + "/template/publish", Map.of()).status()).isEqualTo(200);
        JsonNode liveAfter = body(sf(host, "/template", null));
        assertThat(liveAfter.get("code").asString()).isEqualTo("NORDIVO");
        assertThat(liveAfter.get("doc").get("colors").get("accent").asString()).isEqualTo("#445566");
        assertThat(liveAfter.get("doc").get("design").get("font").asString()).isEqualTo("serif");
        assertThat(liveAfter.get("doc").get("design").get("radius").asInt()).isZero();
    }

    /** Fixed pages ignore stale schedules so a checkout cannot disappear. */
    @Test
    void fixedPageSectionCannotBeScheduledAway() throws Exception {
        ApiClient owner = registeredUser(uniqueEmail("staly-widok"));
        String t = createStore(owner, "Staly widok", uniqueSlug("staly-widok"));
        var tpl = owner.get(base(t) + "/template").json();
        ObjectNode checkout = (ObjectNode) tpl.get("defaults").get("checkout").deepCopy();
        String id = checkout.get("order").get(0).asString();
        ((ObjectNode) checkout.get("sections").get(id)).putObject("schedule").put("to", "2000-01-01T00:00");
        var saved = owner.put(base(t) + "/template/draft", Map.of("doc", Map.of("pages", Map.of("checkout", checkout)),
                "version", tpl.get("state").get("version").asLong()));
        assertThat(saved.status()).as(saved.body()).isEqualTo(200);
        assertThat(saved.json().get("draft").get("pages").get("checkout").get("sections").get(id).has("schedule")).isFalse();
    }

    /** Prices on the Nordivo photo: points in percent, rounded to 0.1; an optional phone point may be null. */
    @Test
    void pointsOnAPictureAreValidatedAndRounded() throws Exception {
        ApiClient owner = registeredUser(uniqueEmail("nordivo"));
        String t = createStore(owner, "Nordivo", uniqueSlug("nordivo"));
        var theme = owner.get(base(t) + "/theme").json();
        owner.put(base(t) + "/theme", Map.of("code", "NORDIVO", "version", theme.get("state").get("version").asLong()));
        java.util.function.Function<Object, Map<String, Object>> home = (mobile) -> {
            Map<String, Object> settings = new java.util.HashMap<>(Map.of("product", "komoda-rustic", "position", Map.of("x", 33.333, "y", 12)));
            settings.put("position_mobile", mobile);
            return Map.of("pages", Map.of("index", Map.of("order", List.of("hero"), "sections", Map.of("hero", Map.of("type", "hero", "settings", Map.of(),
                    "blocks", Map.of("hotspot-1", Map.of("type", "hotspot", "settings", settings)), "block_order", List.of("hotspot-1"))))));
        };
        var saved = owner.put(base(t) + "/template/draft", Map.of("doc", home.apply(null), "version", -1));
        assertThat(saved.status()).isEqualTo(200);
        var s = saved.json().get("draft").get("pages").get("index").get("sections").get("hero").get("blocks").get("hotspot-1").get("settings");
        assertThat(s.get("position").get("x").asDouble()).isEqualTo(33.3);
        assertThat(s.get("position_mobile").isNull()).isTrue();
        long v = saved.json().get("version").asLong();
        assertThat(owner.put(base(t) + "/template/draft", Map.of("doc", home.apply(Map.of("x", 120, "y", 5)), "version", v)).code())
                .isEqualTo("INVALID_TEMPLATE_DOC");
        assertThat(owner.put(base(t) + "/template/draft", Map.of("doc", home.apply("środek"), "version", v)).code())
                .isEqualTo("INVALID_TEMPLATE_DOC");
    }

    private static final tools.jackson.databind.json.JsonMapper MAPPER = tools.jackson.databind.json.JsonMapper.builder().build();

    /** Shared sections (countdown, campaign banner) in every template, also in the header; "show from–to" per section. */
    @Test
    void sharedSectionsAndSchedules() throws Exception {
        ApiClient owner = registeredUser(uniqueEmail("kampania"));
        String t = createStore(owner, "Kampania", uniqueSlug("kampania"));
        var theme = owner.get(base(t) + "/theme").json();
        owner.put(base(t) + "/theme", Map.of("code", "VELMIRA", "version", theme.get("state").get("version").asLong()));
        var tpl = owner.get(base(t) + "/template").json();
        assertThat(tpl.get("sections").get("countdown").get("shared").asBoolean()).isTrue();
        assertThat(tpl.get("sections").get("campaign-banner").get("shared").asBoolean()).isTrue();
        assertThat(tpl.get("sections").get("hero-slider").get("shared").asBoolean()).isFalse();
        // Sections driven by panel data say what they need (the editor explains where to set it up)
        assertThat(tpl.get("sections").get("campaign-banner").get("requires").asString()).isEqualTo("promotion");
        assertThat(tpl.get("sections").get("countdown").get("requires").asString()).isEqualTo("release");
        assertThat(tpl.get("sections").get("free-shipping-bar").get("requires").asString()).isEqualTo("free_shipping");
        assertThat(tpl.get("sections").get("hero-slider").path("requires").asString("")).isEmpty();

        var header = tpl.get("defaults").get("header");
        java.util.function.BiFunction<Object, Object, Map<String, Object>> doc = (schedule, target) -> {
            Map<String, Object> strip = new java.util.HashMap<>(Map.of("type", "campaign-banner", "settings", Map.of("layout", "strip", "label", target, "ends", "2026-12-01T23:59")));
            if (schedule != null) strip.put("schedule", schedule);
            Map<String, Object> sections = new java.util.LinkedHashMap<>();
            header.get("sections").properties().forEach(e -> sections.put(e.getKey(), MAPPER.convertValue(e.getValue(), Map.class)));
            sections.put("bw", strip);
            List<String> order = new java.util.ArrayList<>(List.of("bw"));
            header.get("order").forEach(n -> order.add(n.asString()));
            return Map.of("groups", Map.of("header", Map.of("sections", sections, "order", order)));
        };
        var saved = owner.put(base(t) + "/template/draft", Map.of("doc", doc.apply(Map.of("from", "2026-11-27T00:00", "to", "2026-12-01T23:59"), "2026-12-01T23:59"), "version", -1));
        assertThat(saved.status()).isEqualTo(200);
        var bw = saved.json().get("draft").get("groups").get("header").get("sections").get("bw");
        assertThat(bw.get("schedule").get("from").asString()).isEqualTo("2026-11-27T00:00");
        assertThat(bw.get("settings").get("label").asString()).isEqualTo("2026-12-01T23:59");
        // The end date comes from the promotion now: an old manual "ends" is dropped, not refused
        assertThat(bw.get("settings").has("ends")).isFalse();
        long v = saved.json().get("version").asLong();
        for (Object bad : List.of(Map.of("from", "2026-12-02T00:00", "to", "2026-12-01T00:00"), Map.of("from", "jutro"), Map.of("od", "2026-12-01T00:00"))) {
            assertThat(owner.put(base(t) + "/template/draft", Map.of("doc", doc.apply(bad, ""), "version", v)).code()).as(bad.toString()).isEqualTo("INVALID_TEMPLATE_DOC");
        }
        // Colours: the template's roles for the whole store and for one section; empty = the template's own
        JsonNode roles = owner.get(base(t) + "/template").json().get("colors");
        assertThat(roles.size()).isGreaterThan(3);
        assertThat(roles.toString()).contains("\"id\":\"primary\"", "\"defaultValue\":\"#28372b\"");
        Map<String, Object> colored = new java.util.HashMap<>(doc.apply(null, ""));
        colored.put("colors", Map.of("primary", "#8A2BE2", "text", "", "surface", "#ffeedd"));
        @SuppressWarnings("unchecked")
        var groups = (Map<String, Object>) colored.get("groups");
        @SuppressWarnings("unchecked")
        var hdr = (Map<String, Object>) groups.get("header");
        @SuppressWarnings("unchecked")
        var secs = (Map<String, Object>) hdr.get("sections");
        @SuppressWarnings("unchecked")
        var strip = new java.util.HashMap<>((Map<String, Object>) secs.get("bw"));
        strip.put("colors", Map.of("page", "#101010"));
        // "style" was removed from the banner in a template update: a store that still has it can save, the value is dropped
        strip.put("settings", Map.of("layout", "strip", "color_button", "#ff0000", "color_bg", "", "style", "black_week"));
        secs.put("bw", strip);
        var withColors = owner.put(base(t) + "/template/draft", Map.of("doc", colored, "version", v));
        assertThat(withColors.status()).as(withColors.body()).isEqualTo(200);
        JsonNode palette = withColors.json().get("draft").get("colors");
        assertThat(palette.size()).isEqualTo(2);
        assertThat(palette.get("primary").asString()).isEqualTo("#8a2be2");
        assertThat(palette.get("surface").asString()).isEqualTo("#ffeedd");
        var bwColors = withColors.json().get("draft").get("groups").get("header").get("sections").get("bw");
        assertThat(bwColors.get("colors").get("page").asString()).isEqualTo("#101010");
        assertThat(bwColors.get("settings").get("color_button").asString()).isEqualTo("#ff0000");
        assertThat(bwColors.get("settings").get("color_bg").asString()).isEmpty();
        assertThat(bwColors.get("settings").has("style")).isFalse();
        long v2 = withColors.json().get("version").asLong();
        for (Object bad : List.of(Map.of("nieznany", "#000000"), Map.of("primary", "red"), Map.of("primary", "#12345"))) {
            Map<String, Object> d = new java.util.HashMap<>(doc.apply(null, ""));
            d.put("colors", bad);
            assertThat(owner.put(base(t) + "/template/draft", Map.of("doc", d, "version", v2)).code()).as(bad.toString()).isEqualTo("INVALID_TEMPLATE_DOC");
        }
    }

    @Test
    void aNewStoreStartsOnTheDefaultTemplateWithItsDocument() throws Exception {
        ApiClient owner = registeredUser(uniqueEmail("nowy"));
        String t = createStore(owner, "Nowy", uniqueSlug("nowy"));
        var tpl = owner.get(base(t) + "/template");
        assertThat(tpl.status()).as(tpl.body()).isEqualTo(200);
        assertThat(tpl.json().get("code").asString()).isEqualTo(pl.shopivo.themes.ThemeRegistry.DEFAULT_CODE);
    }

    /** "Pokazać w sklepie?" after setting up a promotion, free shipping or a drop: one click, live at once, draft kept. */
    @Test
    void sectionsShownFromOtherScreensGoLiveWithoutPublishingTheDraft() throws Exception {
        ApiClient owner = registeredUser(uniqueEmail("szybkie"));
        String t = createStore(owner, "Szybkie", uniqueSlug("szybkie"));
        String q = base(t) + "/template/quick-sections";
        var before = owner.get(q + "?kind=FREE_SHIPPING").json();
        assertThat(before.get("shown").asBoolean()).isFalse();
        assertThat(before.get("live").asBoolean()).isTrue();

        // An unpublished change of the merchant in the editor
        var tpl = owner.get(base(t) + "/template").json();
        var header = tpl.get("defaults").get("header");
        long v = owner.put(base(t) + "/template/draft", Map.of("doc", Map.of("colors", Map.of("primary", "#8A2BE2")), "version", -1)).json().get("version").asLong();
        assertThat(v).isGreaterThanOrEqualTo(0);

        var shown = owner.post(q, Map.of("kind", "FREE_SHIPPING", "show", true));
        assertThat(shown.status()).as(shown.body()).isEqualTo(200);
        assertThat(shown.json().get("shown").asBoolean()).isTrue();
        String promo = "0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b";
        assertThat(owner.post(q, Map.of("kind", "PROMOTION", "ref", promo, "show", true)).status()).isEqualTo(200);
        assertThat(owner.post(q, Map.of("kind", "DROP", "ref", "bluza-drop", "show", true)).status()).isEqualTo(200);
        assertThat(owner.post(q, Map.of("kind", "FREE_SHIPPING", "show", true)).status()).as("idempotent").isEqualTo(200);

        var state = owner.get(base(t) + "/template").json().get("state");
        JsonNode published = state.get("published");
        JsonNode liveHeader = published.get("groups").get("header");
        assertThat(liveHeader.get("order").get(0).asString()).isEqualTo("promo-" + promo.replace("-", "").substring(20));
        assertThat(liveHeader.get("order").get(1).asString()).isEqualTo("free-shipping");
        assertThat(liveHeader.get("order").size()).isEqualTo(header.get("order").size() + 2);
        assertThat(liveHeader.get("sections").get("promo-" + promo.replace("-", "").substring(20)).get("settings").get("promotion").asString()).isEqualTo(promo);
        JsonNode home = published.get("pages").get("index");
        assertThat(home.get("order").get(1).asString()).startsWith("drop-");
        assertThat(published.has("colors")).as("the merchant's unpublished change stays unpublished").isFalse();
        assertThat(state.get("draft").get("colors").get("primary").asString()).isEqualToIgnoringCase("#8A2BE2");
        assertThat(state.get("draft").get("groups").get("header").get("sections").has("free-shipping")).isTrue();
        assertThat(state.get("version").asLong()).as("an open editor reloads instead of overwriting").isGreaterThan(v);

        // Hidden again: gone from both
        assertThat(owner.post(q, Map.of("kind", "FREE_SHIPPING", "show", false)).json().get("shown").asBoolean()).isFalse();
        var after = owner.get(base(t) + "/template").json().get("state");
        assertThat(after.get("published").get("groups").get("header").get("sections").has("free-shipping")).isFalse();
        assertThat(after.get("draft").get("groups").get("header").get("sections").has("free-shipping")).isFalse();
        assertThat(owner.get(q + "?kind=PROMOTION&ref=" + promo).json().get("shown").asBoolean()).isTrue();

        for (Map<String, Object> bad : List.<Map<String, Object>>of(Map.of("kind", "PROMOTION", "ref", "nie-uuid", "show", true),
                Map.of("kind", "DROP", "ref", "../x", "show", true), Map.of("kind", "DROP", "show", true))) {
            assertThat(owner.post(q, bad).code()).as(bad.toString()).isEqualTo("INVALID_REFERENCE");
        }
        ApiClient other = registeredUser(uniqueEmail("obcy-szybkie"));
        assertThat(other.post(q, Map.of("kind", "FREE_SHIPPING", "show", true)).status()).isEqualTo(404);
    }
}
