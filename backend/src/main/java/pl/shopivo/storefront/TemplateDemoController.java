package pl.shopivo.storefront;

import io.swagger.v3.oas.annotations.tags.Tag;
import java.nio.charset.StandardCharsets;
import java.text.Normalizer;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import pl.shopivo.catalog.CatalogViews;
import pl.shopivo.catalog.PublicCatalog;
import pl.shopivo.catalog.ProductType;
import pl.shopivo.media.Media;
import pl.shopivo.reviews.Reviews;
import pl.shopivo.shared.error.NotFoundException;
import pl.shopivo.shared.web.PageResponse;
import pl.shopivo.stores.StoreStatus;
import pl.shopivo.themes.ThemeAssets;
import pl.shopivo.themes.ThemeRegistry;
import pl.shopivo.themes.ThemeSamples;
import pl.shopivo.themes.Themes;

/**
 * Template demo: the same read API as a store, served from the template's example catalogue only — no store, tenant
 * or customer data is involved, and buying is switched off (the storefront shows a "template preview" banner).
 * Several templates can share one catalogue ({@link ThemeSamples#CATALOG_OF}).
 */
@RestController
@RequestMapping("/api/v1/storefront/demo/{code}")
@Tag(name = "Storefront")
class TemplateDemoController {

    private static final String DEMO_TEXT = """
            Przykładowy produkt w podglądzie szablonu. W Twoim sklepie w tym miejscu pojawi się opis Twojego produktu: \
            materiały, wymiary, wskazówki i wszystko, co pomaga klientom w decyzji.""";

    record Demo(Themes.ThemeConfig theme, String storeName, List<PublicCatalog.PublicCategory> categories,
            List<PublicCatalog.PublicProduct> products, Map<UUID, String> categoryOf) {
    }

    private final Map<String, Demo> demos = new ConcurrentHashMap<>();

    private Demo demo(String code) {
        ThemeRegistry.Preset preset = ThemeRegistry.preset(code).orElseThrow(() -> new NotFoundException("Nieznany szablon."));
        return demos.computeIfAbsent(preset.code(), k -> build(preset));
    }

    private static UUID id(String... parts) {
        return UUID.nameUUIDFromBytes(String.join("|", parts).getBytes(StandardCharsets.UTF_8));
    }

    static String slug(String name) {
        String s = Normalizer.normalize(name.replace("ł", "l").replace("Ł", "L"), Normalizer.Form.NFD).replaceAll("\\p{M}", "");
        return s.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]+", "-").replaceAll("(^-|-$)", "");
    }

    private static Demo build(ThemeRegistry.Preset preset) {
        String code = preset.code();
        Map<String, PublicCatalog.PublicCategory> cats = new LinkedHashMap<>();
        var samples = ThemeSamples.productsFor(code);
        var populated = samples.stream().map(ThemeSamples.Sample::category).collect(java.util.stream.Collectors.toSet());
        for (ThemeSamples.SampleCategory c : ThemeSamples.categoriesFor(code)) {
            cats.put(c.name(), new PublicCatalog.PublicCategory(id(code, "cat", c.name()), null, c.name(), slug(c.name()), null, 0, null, null,
                    ThemeAssets.find(c.image()).map(ThemeAssets.Asset::urls).orElse(null), populated.contains(c.name())));
        }
        List<PublicCatalog.PublicProduct> products = new ArrayList<>();
        Map<UUID, String> categoryOf = new LinkedHashMap<>();
        for (ThemeSamples.Sample s : samples) {
            cats.computeIfAbsent(s.category(), n -> new PublicCatalog.PublicCategory(id(code, "cat", n), null, n, slug(n), null, 0, null, null, null, true));
            UUID pid = id(code, "product", s.name());
            List<PublicCatalog.PublicVariant> variants = new ArrayList<>();
            List<String> sizes = s.sizes().isEmpty() ? List.of("") : s.sizes();
            for (String size : sizes) {
                variants.add(new PublicCatalog.PublicVariant(id(code, "variant", s.name(), size), size.isEmpty() ? Map.of() : Map.of("Rozmiar", size),
                        size.isEmpty() ? s.name() : size, null, s.priceMinor(), s.compareAtMinor(), null, true, false));
            }
            List<Media.ImageView> photos = new ArrayList<>();
            for (String ref : s.gallery()) {
                var urls = ThemeAssets.find(ref).map(ThemeAssets.Asset::urls).orElse(Map.of());
                if (urls.isEmpty()) continue;
                UUID photoId = photos.isEmpty() ? id(code, "image", s.name()) : id(code, "image", s.name(), ref);
                photos.add(new Media.ImageView(photoId, s.name(), "LUNEA".equals(code) ? 960 : 1200, 1200,
                        photos.size(), urls, null));
            }
            var cat = cats.get(s.category());
            int nl = s.description().indexOf('\n');
            String text = nl > 0 ? s.description().substring(0, nl + 1) + DEMO_TEXT : DEMO_TEXT;
            products.add(new PublicCatalog.PublicProduct(pid, slug(s.name()), s.name(), text, null, ProductType.PHYSICAL, 2300, "PLN",
                    s.sizes().isEmpty() ? List.of() : List.of(new CatalogViews.OptionView("Rozmiar", s.sizes())), variants,
                    List.copyOf(photos), List.of(new PublicCatalog.Crumb(cat.name(), cat.slug())), null, null, Instant.EPOCH, null, null));
            categoryOf.put(pid, s.category());
        }
        return new Demo(new Themes.ThemeConfig(code), preset.name(), List.copyOf(cats.values()), List.copyOf(products),
                Map.copyOf(categoryOf));
    }

    private static PublicCatalog.ProductCard card(PublicCatalog.PublicProduct p) {
        var v = p.variants().getFirst();
        return new PublicCatalog.ProductCard(p.id(), p.slug(), p.name(), null, v.priceMinor(), v.priceMinor(), v.compareAtMinor(),
                v.lowestPrice30dMinor(), "PLN", true, p.images().isEmpty() ? null : p.images().getFirst().urls().get("w400"), p.name(), null, summary(p.description()));
    }

    /** First line of the description, as the public catalogue gives it. */
    private static String summary(String description) {
        String first = description.split("\n", 2)[0];
        return first.length() > 120 ? first.substring(0, 120) : first;
    }

    private static <T> ResponseEntity<T> ok(T body) {
        return ResponseEntity.ok().cacheControl(CacheControl.maxAge(Duration.ofMinutes(5)).cachePublic()).body(body);
    }

    private List<PublicCatalog.PublicProduct> inCategory(Demo d, String kategoria) {
        if (kategoria == null || kategoria.isBlank()) return d.products();
        var cat = d.categories().stream().filter(c -> c.slug().equals(kategoria)).findFirst().orElseThrow(() -> new NotFoundException("Nie znaleziono kategorii."));
        return d.products().stream().filter(p -> cat.name().equals(d.categoryOf().get(p.id()))).toList();
    }

    // ------------------------------------------------------------------------------------------------ store & catalogue

    @GetMapping("/store")
    ResponseEntity<StorefrontController.PublicStore> store(@PathVariable String code,
            @org.springframework.web.bind.annotation.RequestHeader(value = "X-Shop-Language", required = false) String language) {
        Demo d = demo(code);
        // A template's demo in another language (/en/?szablon=…): its texts translated, the example catalogue as it is
        String lang = language != null && pl.shopivo.stores.StoreLanguages.SUPPORTED.contains(language) ? language : "pl";
        return ResponseEntity.ok().cacheControl(CacheControl.maxAge(Duration.ofMinutes(5)).cachePublic()).varyBy("X-Shop-Language")
                .body(new StorefrontController.PublicStore(d.storeName(), StoreStatus.PUBLISHED, true, false, "pl-PL", "PLN", null, d.theme(), null,
                d.categories(), List.of(), false, true, List.of(), null, ThemeAssets.urls(), null, false, 19_900L, null, true, null,
                pl.shopivo.stores.StorePreferences.DEFAULTS, null, List.of("PLN"), lang,
                "pl".equals(lang) ? List.of("pl") : List.of("pl", lang), java.util.Map.of(), "OPEN"));
    }

    @GetMapping("/categories")
    ResponseEntity<List<PublicCatalog.PublicCategory>> categories(@PathVariable String code) {
        return ok(demo(code).categories());
    }

    /** Example products have no brands: the brand filter stays hidden in a template preview. */
    @GetMapping("/brands")
    ResponseEntity<List<PublicCatalog.PublicBrand>> brands(@PathVariable String code) {
        demo(code);
        return ok(List.of());
    }

    @GetMapping("/products")
    ResponseEntity<PageResponse<PublicCatalog.ProductCard>> products(@PathVariable String code, @RequestParam(required = false) String kategoria,
            @RequestParam(required = false) String q, @RequestParam(required = false) PublicCatalog.Sort sort,
            @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "24") int size, @RequestParam(defaultValue = "false") boolean promocje,
            @RequestParam(defaultValue = "false") boolean premiery,
            @RequestParam(name = "cena_od", required = false) Long cenaOd, @RequestParam(name = "cena_do", required = false) Long cenaDo,
            @RequestParam(defaultValue = "false") boolean dostepne) {
        Demo d = demo(code);
        String query = q == null ? "" : q.strip().toLowerCase(Locale.ROOT);
        List<PublicCatalog.ProductCard> all = inCategory(d, kategoria).stream().map(TemplateDemoController::card)
                .filter(c -> !premiery) // example products are on sale already: no announced drops
                .filter(c -> !promocje || (c.compareAtMinor() != null && c.compareAtMinor() > c.priceMinor()))
                .filter(c -> query.isEmpty() || c.name().toLowerCase(Locale.ROOT).contains(query))
                .filter(c -> (cenaOd == null || c.priceMinor() >= cenaOd) && (cenaDo == null || c.priceMinor() <= cenaDo))
                .filter(c -> !dostepne || c.available())
                .sorted(switch (sort == null ? PublicCatalog.Sort.NEWEST : sort) {
                    case NEWEST, BESTSELLERS -> Comparator.comparingInt(c -> 0);
                    case PRICE_ASC -> Comparator.comparingLong(PublicCatalog.ProductCard::priceMinor);
                    case PRICE_DESC -> Comparator.comparingLong(PublicCatalog.ProductCard::priceMinor).reversed();
                    case NAME -> Comparator.comparing(c -> c.name().toLowerCase(Locale.ROOT));
                    case DISCOUNT -> Comparator.comparingDouble(c -> c.compareAtMinor() == null || c.compareAtMinor() == 0 ? 1.0
                            : (double) c.priceMinor() / c.compareAtMinor());
                }).toList();
        int n = Math.clamp(size, 1, 48);
        int from = Math.min(Math.clamp(page, 0, 500) * n, all.size());
        var p = new PageImpl<>(all.subList(from, Math.min(from + n, all.size())), PageRequest.of(Math.clamp(page, 0, 500), n), all.size());
        return ok(PageResponse.of(p, c -> c));
    }

    @GetMapping("/product-cards")
    ResponseEntity<List<PublicCatalog.ProductCard>> cards(@PathVariable String code, @RequestParam List<UUID> ids) {
        Demo d = demo(code);
        return ok(ids.stream().limit(60).flatMap(i -> d.products().stream().filter(p -> p.id().equals(i))).map(TemplateDemoController::card).toList());
    }

    @GetMapping("/products/{slug}")
    ResponseEntity<PublicCatalog.PublicProduct> product(@PathVariable String code, @PathVariable String slug) {
        return ok(find(demo(code), slug));
    }

    private static PublicCatalog.PublicProduct find(Demo d, String slug) {
        return d.products().stream().filter(p -> p.slug().equals(slug)).findFirst().orElseThrow(() -> new NotFoundException("Nie znaleziono produktu."));
    }

    @GetMapping("/products/{slug}/reviews")
    ResponseEntity<StorefrontController.ProductReviews> reviews(@PathVariable String code, @PathVariable String slug) {
        find(demo(code), slug);
        return ok(new StorefrontController.ProductReviews(new Reviews.Summary(0, 0, new long[5]),
                PageResponse.of(new PageImpl<Reviews.PublicReview>(List.of(), PageRequest.of(0, 10), 0), r -> r)));
    }

    @GetMapping("/reviews/latest")
    ResponseEntity<List<Reviews.FeaturedReview>> latestReviews(@PathVariable String code) {
        demo(code);
        return ok(List.of());
    }

    @GetMapping("/posts")
    ResponseEntity<PageResponse<Object>> posts(@PathVariable String code) {
        demo(code);
        return ok(PageResponse.of(new PageImpl<>(List.of(), PageRequest.of(0, 12), 0), c -> c));
    }

    @GetMapping("/blog-categories")
    ResponseEntity<List<Object>> blogCategories(@PathVariable String code) {
        demo(code);
        return ok(List.of());
    }

    /** The preview's contact page: a sample address and weekday hours. */
    @GetMapping("/contact")
    ResponseEntity<pl.shopivo.content.ContactPage.PublicView> contact(@PathVariable String code) {
        demo(code);
        return ok(pl.shopivo.content.ContactPage.demo());
    }

    /** The preview's FAQ: the ready questions a merchant can add in the panel. */
    @GetMapping("/faq")
    ResponseEntity<pl.shopivo.content.Faq.PublicFaq> faq(@PathVariable String code) {
        demo(code);
        return ok(pl.shopivo.content.Faq.demo());
    }

    // ------------------------------------------------------------------------------------------------ recommendations

    /** In the demo the lists follow the catalogue's order (there are no sales to rank by). */
    @GetMapping("/collections/{source}")
    ResponseEntity<List<PublicCatalog.ProductCard>> collection(@PathVariable String code, @PathVariable String source,
            @RequestParam(required = false) String kategoria, @RequestParam(defaultValue = "8") int limit) {
        var cards = inCategory(demo(code), kategoria).stream().map(TemplateDemoController::card);
        if (source.equals("promocje")) cards = cards.filter(c -> c.compareAtMinor() != null)
                .sorted(Comparator.comparingDouble(c -> (double) c.priceMinor() / c.compareAtMinor()));
        else if (!List.of("bestsellery", "nowosci", "najlepiej-oceniane").contains(source)) cards = java.util.stream.Stream.empty();
        return ok(cards.limit(Math.clamp(limit, 1, 24)).toList());
    }

    @GetMapping({"/products/{slug}/bought-together", "/products/{slug}/similar"})
    ResponseEntity<List<PublicCatalog.ProductCard>> related(@PathVariable String code, @PathVariable String slug, @RequestParam(defaultValue = "4") int limit) {
        Demo d = demo(code);
        var me = find(d, slug);
        String cat = d.categoryOf().get(me.id());
        return ok(d.products().stream().filter(p -> !p.id().equals(me.id())).sorted(Comparator.comparing(p -> !cat.equals(d.categoryOf().get(p.id()))))
                .map(TemplateDemoController::card).limit(Math.clamp(limit, 1, 12)).toList());
    }

    /** „Dla Ciebie” in the demo: the catalogue's order (there is no visitor to go by). */
    @GetMapping("/recommendations/for-you")
    ResponseEntity<List<PublicCatalog.ProductCard>> forYou(@PathVariable String code, @RequestParam(defaultValue = "8") int limit) {
        return ok(demo(code).products().stream().map(TemplateDemoController::card).limit(Math.clamp(limit, 1, 24)).toList());
    }

    @GetMapping("/recommendations/cart")
    ResponseEntity<List<PublicCatalog.ProductCard>> cart(@PathVariable String code) {
        demo(code);
        return ok(List.of());
    }

    // ------------------------------------------------------------------------------------------------ everything else

    /** Pages, carts, checkout, accounts, newsletter… are not part of a template preview. */
    @org.springframework.web.bind.annotation.RequestMapping("/**")
    ResponseEntity<ProblemDetail> other(@PathVariable String code) {
        demo(code);
        ProblemDetail p = ProblemDetail.forStatusAndDetail(HttpStatus.CONFLICT,
                "To podgląd szablonu z przykładowymi produktami — koszyk, zamówienia i konta działają w Twoim sklepie.");
        p.setProperty("code", "TEMPLATE_DEMO");
        return ResponseEntity.status(HttpStatus.CONFLICT).body(p);
    }
}
