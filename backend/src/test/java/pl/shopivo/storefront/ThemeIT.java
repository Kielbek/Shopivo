package pl.shopivo.storefront;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import pl.shopivo.support.ApiClient;
import pl.shopivo.support.IntegrationTest;

/** The store's template choice, the store image library, category images, template images and example products. */
class ThemeIT extends IntegrationTest {

    private static String base(String t) {
        return "/api/v1/tenants/" + t;
    }

    @Test
    void theStoreChoosesOneOfTheTemplatesAndKeepsItsImagesToItself() throws Exception {
        ApiClient owner = registeredUser(uniqueEmail("motyw"));
        String t = createStore(owner, "Motyw", uniqueSlug("motyw"));
        var theme = owner.get(base(t) + "/theme").json();
        List<String> codes = new java.util.ArrayList<>();
        theme.get("presets").forEach(p -> codes.add(p.get("code").asString()));
        assertThat(codes).containsExactly("BAWILOO", "VELMIRA", "LULLORA", "NORDIVO", "DISTRICTSTUDIO", "LUNEA", "MAISON", "VERRA", "RYTM", "BABEL", "FALA", "VOLTO", "AUTOMOTO");
        // The old engine's colours, fonts and sections are gone from the API
        assertThat(theme.has("fields")).isFalse();
        assertThat(theme.has("sectionTypes")).isFalse();
        assertThat(theme.get("state").get("draft").get("code").asString()).isEqualTo("VELMIRA");
        assertThat(theme.get("state").get("draft").has("settings")).isFalse();

        var saved = owner.put(base(t) + "/theme", Map.of("code", "NORDIVO", "version", -1));
        assertThat(saved.status()).as(saved.body()).isEqualTo(200);
        assertThat(saved.json().get("draft").get("code").asString()).isEqualTo("NORDIVO");
        long v = saved.json().get("version").asLong();
        // Retired templates (Véra included) and unknown codes cannot be chosen; a stale version is a conflict
        for (String bad : List.of("VERA", "FASHION", "nordivo", "")) {
            assertThat(owner.put(base(t) + "/theme", Map.of("code", bad, "version", v)).code()).as(bad).isEqualTo("INVALID_THEME");
        }
        assertThat(owner.put(base(t) + "/theme", Map.of("code", "BAWILOO", "version", v - 1)).code()).isEqualTo("VERSION_CONFLICT");
        assertThat(owner.post(base(t) + "/theme/publish", Map.of()).json().get("published").get("code").asString()).isEqualTo("NORDIVO");

        var image = owner.upload(base(t) + "/theme/images", StorefrontIT.png(1600, 800), "baner.png", "image/png");
        assertThat(image.status()).as(image.body()).isEqualTo(201);
        String imageId = image.json().get("id").asString();
        assertThat(owner.get(base(t) + "/theme/images").json().size()).isEqualTo(1);

        String category = owner.post(base(t) + "/categories", Map.of("name", "Kubki", "visible", true, "version", 0)).json().get("id").asString();
        var withImage = owner.upload(base(t) + "/categories/" + category + "/image", StorefrontIT.png(800, 800), "k.png", "image/png");
        assertThat(withImage.status()).as(withImage.body()).isEqualTo(200);
        assertThat(withImage.json().get("image").get("w400").asString()).contains(t);

        ApiClient other = registeredUser(uniqueEmail("obcy"));
        String to = createStore(other, "Obcy", uniqueSlug("obcy"));
        assertThat(other.get(base(t) + "/theme/images").status()).isEqualTo(404);
        assertThat(other.delete(base(to) + "/theme/images/" + imageId).status()).isEqualTo(404);
        assertThat(other.upload(base(to) + "/categories/" + category + "/image", StorefrontIT.png(10, 10), "a.png", "image/png").status()).isEqualTo(404);
        assertThat(owner.get(base(t) + "/theme/images").json().size()).isEqualTo(1);

        assertThat(owner.delete(base(t) + "/theme/images/" + imageId).status()).isEqualTo(204);
        assertThat(owner.delete(base(t) + "/categories/" + category + "/image").status()).isEqualTo(204);
        assertThat(owner.get(base(t) + "/categories").json().get(0).get("image").isNull()).isTrue();
    }

    @Test
    void templateImagesArePublicFilesOfRegisteredNamesOnly() throws Exception {
        ApiClient owner = registeredUser(uniqueEmail("grafiki"));
        String t = createStore(owner, "Grafiki", uniqueSlug("grafiki"));
        var assets = owner.get(base(t) + "/theme").json().get("templateImages");
        assertThat(assets.toString()).doesNotContain("tpl:vera/");
        assertThat(assets.get(0).get("urls").get("w1200").asString()).startsWith("/api/v1/theme-assets/bawiloo/");

        var anon = client();
        var file = mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get("/api/v1/theme-assets/nordivo/p-fotel-chester-w400.jpg"))
                .andReturn().getResponse();
        assertThat(file.getStatus()).isEqualTo(200);
        assertThat(file.getContentType()).isEqualTo("image/jpeg");
        assertThat(file.getHeader("Cache-Control")).contains("max-age");
        assertThat(file.getContentAsByteArray().length).isGreaterThan(2_000);
        assertThat(anon.get("/api/v1/theme-assets/vera/hero-w400.jpg").status()).as("Véra is gone").isEqualTo(404);
        assertThat(anon.get("/api/v1/theme-assets/nordivo/p-fotel-chester-w400.webp").status()).as("only the registered format").isEqualTo(404);
        assertThat(anon.get("/api/v1/theme-assets/nordivo/secret-w400.jpg").status()).isEqualTo(404);
        assertThat(anon.get("/api/v1/theme-assets/nordivo/..%2F..%2Fapplication.yml").status()).isIn(400, 404);
    }

    @Test
    void theStoreSetsItsBrowserIconFromItsOwnImages() throws Exception {
        ApiClient owner = registeredUser(uniqueEmail("ikona"));
        String slug = uniqueSlug("ikona");
        String t = createStore(owner, "Ikona", slug);
        assertThat(owner.get(base(t) + "/theme/favicon").json().get("favicon").isNull()).isTrue();

        String imageId = owner.upload(base(t) + "/theme/images", StorefrontIT.png(512, 512), "ikona.png", "image/png").json().get("id").asString();
        var set = owner.put(base(t) + "/theme/favicon", Map.of("imageId", imageId));
        assertThat(set.status()).as(set.body()).isEqualTo(200);
        assertThat(set.json().get("favicon").get("urls").get("w400").asString()).contains(t).contains(imageId);
        // the storefront gets its URLs (the engine links them in every template's head)
        var store = jsonMapper.readTree(mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get("/api/v1/storefront/store")
                .header("Host", slug + ".shopivo.test")).andReturn().getResponse().getContentAsString(java.nio.charset.StandardCharsets.UTF_8));
        assertThat(store.get("favicon").get("w400").asString()).contains(imageId);

        // Only an image of the store's own library; another store cannot touch it
        ApiClient other = registeredUser(uniqueEmail("ikona-obcy"));
        String to = createStore(other, "Obcy", uniqueSlug("ikona-obcy"));
        assertThat(other.put(base(to) + "/theme/favicon", Map.of("imageId", imageId)).code()).isEqualTo("IMAGE_NOT_FOUND");
        assertThat(other.put(base(t) + "/theme/favicon", java.util.Collections.singletonMap("imageId", null)).status()).isEqualTo(404);

        // Deleting the image leaves no broken icon behind; removing the icon works too
        assertThat(owner.delete(base(t) + "/theme/images/" + imageId).status()).isEqualTo(204);
        assertThat(owner.get(base(t) + "/theme/favicon").json().get("favicon").isNull()).isTrue();
        assertThat(owner.put(base(t) + "/theme/favicon", java.util.Collections.singletonMap("imageId", null)).json().get("favicon").isNull()).isTrue();
    }

    @Test
    void theStoreIconCanBeSvgCodeAndShowsInTheStoreList() throws Exception {
        ApiClient owner = registeredUser(uniqueEmail("ikona-svg"));
        String slug = uniqueSlug("ikona-svg");
        String t = createStore(owner, "Ikona SVG", slug);
        String code = "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' onload='alert(1)'><script>alert(1)</script>"
                + "<rect width='24' height='24' rx='5' fill='#1f6feb'/></svg>";

        var bad = owner.put(base(t) + "/theme/favicon", Map.of("svg", "<html>nie svg</html>"));
        assertThat(bad.code()).isEqualTo("INVALID_SVG");

        // SVG alone, cleaned on the way in
        var set = owner.put(base(t) + "/theme/favicon", Map.of("svg", code));
        assertThat(set.status()).as(set.body()).isEqualTo(200);
        var icon = set.json().get("favicon");
        assertThat(icon.get("svg").asString()).contains("<rect").doesNotContain("script").doesNotContain("onload");
        assertThat(icon.get("src").asString()).startsWith("data:image/svg+xml;base64,");
        assertThat(icon.get("urls").isNull()).isTrue();

        // with the PNG made from it in the panel (phones, older browsers)
        String imageId = owner.upload(base(t) + "/theme/images", StorefrontIT.png(512, 512), "ikona.png", "image/png").json().get("id").asString();
        var both = owner.put(base(t) + "/theme/favicon", Map.of("svg", code, "imageId", imageId)).json().get("favicon");
        assertThat(both.get("urls").get("w400").asString()).contains(imageId);
        assertThat(both.get("src").asString()).startsWith("data:image/svg+xml");

        var store = jsonMapper.readTree(mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get("/api/v1/storefront/store")
                .header("Host", slug + ".shopivo.test")).andReturn().getResponse().getContentAsString(java.nio.charset.StandardCharsets.UTF_8));
        assertThat(store.get("favicon").get("svg").asString()).startsWith("data:image/svg+xml;base64,");
        assertThat(store.get("favicon").get("w400").asString()).contains(imageId);

        // the panel's store list (picker, switcher) shows it
        var mine = owner.get("/api/v1/stores").json();
        assertThat(mine.get(0).get("icon").asString()).startsWith("data:image/svg+xml;base64,");
        owner.put(base(t) + "/theme/favicon", Map.of("imageId", imageId));
        assertThat(owner.get("/api/v1/stores").json().get(0).get("icon").asString()).contains(imageId).endsWith(".png");
        owner.put(base(t) + "/theme/favicon", java.util.Collections.singletonMap("imageId", null));
        assertThat(owner.get("/api/v1/stores").json().get(0).get("icon").isNull()).isTrue();
    }

    @Test
    void templateSampleProductsArePreviewOnlyUntilTheMerchantAddsThem() throws Exception {
        ApiClient owner = registeredUser(uniqueEmail("probki"));
        String slug = uniqueSlug("probki");
        String t = createStore(owner, "Próbki", slug);
        var store = jsonMapper.readTree(mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get("/api/v1/storefront/store")
                .header("Host", slug + ".shopivo.test")).andReturn().getResponse().getContentAsString(java.nio.charset.StandardCharsets.UTF_8));
        assertThat(store.has("sampleProducts")).as("the store shows only its own products").isFalse();

        // Template demo: the template's example catalogue, no store involved; buying is switched off
        var demo = jsonMapper.readTree(mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get("/api/v1/storefront/demo/BAWILOO/store"))
                .andReturn().getResponse().getContentAsString(java.nio.charset.StandardCharsets.UTF_8));
        assertThat(demo.get("theme").get("code").asString()).isEqualTo("BAWILOO");
        assertThat(demo.get("categories").size()).isEqualTo(6);
        var demoProducts = jsonMapper.readTree(mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get("/api/v1/storefront/demo/BAWILOO/products?size=48"))
                .andReturn().getResponse().getContentAsString(java.nio.charset.StandardCharsets.UTF_8));
        assertThat(demoProducts.get("totalItems").asInt()).isEqualTo(16);
        var pingwin = jsonMapper.readTree(mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get("/api/v1/storefront/demo/BAWILOO/products/pingwin-lotek"))
                .andReturn().getResponse().getContentAsString(java.nio.charset.StandardCharsets.UTF_8));
        assertThat(pingwin.get("images").get(0).get("urls").get("w1200").asString()).startsWith("/api/v1/theme-assets/bawiloo/");
        assertThat(mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post("/api/v1/storefront/demo/BAWILOO/cart"))
                .andReturn().getResponse().getStatus()).isEqualTo(409);
        for (String gone : List.of("NOPE", "VERA")) {
            assertThat(mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get("/api/v1/storefront/demo/" + gone + "/store"))
                    .andReturn().getResponse().getStatus()).as(gone).isEqualTo(404);
        }
        var theme = owner.get(base(t) + "/theme").json();
        assertThat(theme.get("sampleProducts").has("VERA")).isFalse();
        assertThat(theme.get("sampleProducts").get("BAWILOO").size()).isEqualTo(16);
        assertThat(theme.get("sampleProducts").get("VELMIRA").size()).isEqualTo(9);
        assertThat(theme.get("sampleProducts").get("LULLORA").size()).isEqualTo(9);
        assertThat(theme.get("sampleProducts").get("NORDIVO").size()).isEqualTo(10);

        var first = owner.post(base(t) + "/theme/sample-products", Map.of("code", "NORDIVO"));
        assertThat(first.status()).as(first.body()).isEqualTo(200);
        assertThat(first.json().get("created").asInt()).isEqualTo(10);
        assertThat(owner.post(base(t) + "/theme/sample-products", Map.of("code", "NORDIVO")).json().get("created").asInt()).as("repeatable").isZero();
        for (String none : List.of("VERA", "VOLT")) {
            assertThat(owner.post(base(t) + "/theme/sample-products", Map.of("code", none)).code()).as(none).isEqualTo("NO_SAMPLES");
        }
        var products = owner.get(base(t) + "/products?size=50").json();
        assertThat(products.get("totalItems").asInt()).isEqualTo(10);
        String id = products.get("items").get(0).get("id").asString();
        var p = owner.get(base(t) + "/products/" + id).json();
        assertThat(p.get("status").asString()).isEqualTo("ACTIVE");
        assertThat(p.get("images").size()).isEqualTo(1);
        assertThat(p.get("images").get(0).get("urls").get("w400").asString()).contains(t);

        // The gallery counts stores per template (an aggregate only)
        long v = theme.get("state").get("version").asLong();
        assertThat(owner.put(base(t) + "/theme", Map.of("code", "BAWILOO", "version", v)).status()).isEqualTo(200);
        assertThat(owner.get(base(t) + "/theme").json().get("usage").get("BAWILOO").asLong()).isPositive();

        ApiClient other = registeredUser(uniqueEmail("obcy2"));
        assertThat(other.post(base(t) + "/theme/sample-products", Map.of("code", "NORDIVO")).status()).isEqualTo(404);
    }
}
