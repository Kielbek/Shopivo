package pl.shopivo.storefront;

import pl.shopivo.shared.plan.PlanFeature;
import pl.shopivo.shared.plan.PlanFeatures;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import java.time.Duration;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Supplier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.util.HtmlUtils;
import pl.shopivo.catalog.PublicCatalog;
import pl.shopivo.content.ContentKind;
import pl.shopivo.content.PublicContent;
import pl.shopivo.content.Redirects;
import pl.shopivo.content.Navigation;
import pl.shopivo.reviews.Reviews;
import pl.shopivo.shared.ratelimit.RateLimiter;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import pl.shopivo.shared.error.NotFoundException;
import pl.shopivo.shared.tenancy.TenantContext;
import pl.shopivo.shared.web.PageResponse;
import pl.shopivo.stores.StoreSettingsView;
import pl.shopivo.stores.StoreStatus;
import pl.shopivo.stores.StoreTracking;
import pl.shopivo.stores.StoreView;
import pl.shopivo.stores.StorefrontTenants;
import pl.shopivo.stores.Stores;
import pl.shopivo.themes.Themes;

@RestController
@RequestMapping("/api/v1/storefront")
@Tag(name = "Storefront")
class StorefrontController {

    private final StorefrontTenants storefront;
    private final Stores stores;
    private final Themes themes;
    private final PublicCatalog catalog;
    private final PublicContent content;
    private final Redirects redirects;
    private final Navigation navigation;
    private final Reviews reviews;
    private final RateLimiter rateLimiter;
    private final pl.shopivo.shared.captcha.Captcha captcha;
    private final TransactionTemplate tx;
    private final String urlTemplate;

    private final pl.shopivo.themes.ThemeImages themeImages;
    private final pl.shopivo.themes.TemplateDocs templateDocs;
    private final String panelOrigin;

    private final pl.shopivo.accounts.GoogleSignIn googleSignIn;
    private final pl.shopivo.orders.ShippingMethods shippingMethods;
    private final PlanFeatures planFeatures;
    private final StoreTracking tracking;
    private final pl.shopivo.content.Faq faq;
    private final pl.shopivo.content.ContactPage contactPage;
    private final pl.shopivo.content.SeoSettings seoSettings;
    private final pl.shopivo.stores.StorePreferences preferences;
    private final pl.shopivo.themes.StoreFavicon storeFavicon;
    private final pl.shopivo.stores.StoreCurrencies storeCurrencies;
    private final pl.shopivo.stores.StoreLanguages storeLanguages;

    StorefrontController(StorefrontTenants storefront, Stores stores, Themes themes, PublicCatalog catalog, PublicContent content, Redirects redirects, Navigation navigation, Reviews reviews,
            RateLimiter rateLimiter, pl.shopivo.shared.captcha.Captcha captcha, TransactionTemplate tx,
            @Value("${shopivo.storefront-url-template:https://{host}}") String urlTemplate, pl.shopivo.themes.ThemeImages themeImages,
            pl.shopivo.themes.TemplateDocs templateDocs,
            pl.shopivo.shared.config.ShopivoProperties properties, pl.shopivo.accounts.GoogleSignIn googleSignIn,
            pl.shopivo.orders.ShippingMethods shippingMethods, PlanFeatures planFeatures, StoreTracking tracking,
            pl.shopivo.content.Faq faq, pl.shopivo.content.SeoSettings seoSettings,
            pl.shopivo.content.ContactPage contactPage, pl.shopivo.stores.StorePreferences preferences,
            pl.shopivo.themes.StoreFavicon storeFavicon, pl.shopivo.stores.StoreCurrencies storeCurrencies,
            pl.shopivo.stores.StoreLanguages storeLanguages) {
        this.storeLanguages = storeLanguages;
        this.storeCurrencies = storeCurrencies;
        this.preferences = preferences;
        this.storeFavicon = storeFavicon;
        this.contactPage = contactPage;
        this.faq = faq;
        this.seoSettings = seoSettings;
        this.tracking = tracking;
        this.planFeatures = planFeatures;
        this.googleSignIn = googleSignIn;
        this.shippingMethods = shippingMethods;
        this.themeImages = themeImages;
        this.templateDocs = templateDocs;
        this.panelOrigin = originOf(properties.appUrl());
        this.storefront = storefront;
        this.stores = stores;
        this.themes = themes;
        this.catalog = catalog;
        this.content = content;
        this.redirects = redirects;
        this.navigation = navigation;
        this.reviews = reviews;
        this.rateLimiter = rateLimiter;
        this.captcha = captcha;
        this.tx = tx;
        this.urlTemplate = urlTemplate;
    }

    /** Seller identification shown in the footer (required for distance selling in Poland). */
    record Seller(String companyName, String taxId, String address, String email, String phone) {
    }

    record PublicStore(String name, StoreStatus status, boolean open, boolean preview, String locale, String currency,
            String hostname, Themes.ThemeConfig theme, Seller seller, List<PublicCatalog.PublicCategory> categories,
            List<PublicContent.Link> footerLinks, boolean blog, boolean blogEnabled, List<Navigation.Item> menu, String captchaSiteKey,
            Map<String, Map<String, String>> themeImages, String panelOrigin, boolean googleSignIn, Long freeShippingFromMinor,
            StoreTracking.Tracking tracking, boolean faq, pl.shopivo.content.SeoSettings.Verification verification,
            pl.shopivo.stores.StorePreferences.View preferences, Map<String, String> favicon, List<String> currencies,
            String language, List<String> languages, Map<String, String> phrases,
            /** OPEN; AFTER_SALES: no new orders, customers of past orders still served; CLOSED: only the seller's contact. */
            String sales) {
    }

    /**
     * The store's customisation of its template package (engine v2): the draft for a valid preview token, otherwise the
     * published document. An empty document means "template defaults".
     */
    @GetMapping("/template")
    ResponseEntity<pl.shopivo.themes.TemplateDocs.Storefront> template(HttpServletRequest request) {
        UUID tenant = storefront.resolve(request);
        boolean preview = storefront.isPreview(request, tenant);
        return cached(inTenant(tenant, () -> templateDocs.storefront(preview)), preview);
    }

    @GetMapping("/store")
    ResponseEntity<PublicStore> store(HttpServletRequest request) {
        UUID tenant = storefront.resolveAny(request);
        boolean preview = storefront.isPreview(request, tenant);
        String sales = preview ? "OPEN" : storefront.mode(request).name();
        PublicStore body = inTenant(tenant, () -> {
            StoreView s = stores.current();
            if (s.status() == StoreStatus.SUSPENDED) throw new NotFoundException();
            boolean open = s.status() == StoreStatus.PUBLISHED || preview;
            StoreSettingsView st = stores.currentSettings();
            String address = st.addressLine1() == null ? null : String.join(", ", java.util.stream.Stream.of(st.addressLine1(),
                    st.addressLine2(), (st.postalCode() == null ? "" : st.postalCode() + " ") + (st.city() == null ? "" : st.city()))
                    .filter(x -> x != null && !x.isBlank()).toList());
            // Seller data (often a sole trader's home address and phone) becomes public only once the merchant publishes.
            Seller seller = !open ? null : new Seller(st.legalCompanyName(), st.taxId(), address,
                    st.orderEmail() != null ? st.orderEmail() : s.contactEmail(), st.phone());
            return new PublicStore(s.name(), s.status(), open, preview, s.defaultLocale(), storeCurrencies.current(), s.primaryHostname(),
                    themes.storefront(preview), seller, open ? catalog.categories() : List.of(),
                    open ? content.footerLinks() : List.of(), open && content.hasPosts(), open && content.blogEnabled(), open ? navigation.menu() : List.of(),
                    captcha.siteKey(), themeImages.urls(), preview ? panelOrigin : null, open && googleSignIn.enabled(),
                    open ? shippingMethods.freeShippingFrom() : null,
                    // Tags only on the live store: never in previews, where the merchant's own visits would be counted
                    open && !preview && tracking.current().any() ? tracking.current() : null,
                    open && faq.published().isPresent(),
                    // Ownership proof for Google / Bing only on the live store; previews are not indexed
                    open && !preview && seoSettings.verification().any() ? seoSettings.verification() : null,
                    // How the store sells (lists, checkout fields, returns, reviews): templates and the engine follow it
                    preferences.current(),
                    // The browser icon (Ustawienia → Ogólne): image variant URLs (w400…) and/or "svg" (data URI), null when none
                    faviconLinks(storeFavicon.current()),
                    // Currencies the customer can switch to (main first); "currency" above is the one of this request
                    open ? storeCurrencies.offered() : List.of(s.defaultCurrency()),
                    // The customer's language (/en/…) and the store's languages; the merchant's phrase translations of it
                    storeLanguages.current(), open ? storeLanguages.offered(preview) : List.of("pl"), open ? storeLanguages.currentPhrases() : Map.of(),
                    sales);
        });
        return cached(body, preview);
    }

    private static Map<String, String> faviconLinks(pl.shopivo.themes.StoreFavicon.View icon) {
        if (icon == null) return null;
        Map<String, String> links = new java.util.LinkedHashMap<>();
        if (icon.urls() != null) links.putAll(icon.urls());
        if (icon.svg() != null) links.put("svg", pl.shopivo.themes.SvgIcon.dataUri(icon.svg()));
        return links;
    }

    @GetMapping("/categories")
    ResponseEntity<List<PublicCatalog.PublicCategory>> categories(HttpServletRequest request) {
        UUID tenant = storefront.resolveForSale(request);
        return cached(inTenant(tenant, catalog::categories), storefront.isPreview(request, tenant));
    }

    /** Brands for the filter of product lists (only those with products on sale). */
    @GetMapping("/brands")
    ResponseEntity<List<PublicCatalog.PublicBrand>> brands(HttpServletRequest request) {
        UUID tenant = storefront.resolveForSale(request);
        return cached(inTenant(tenant, catalog::brands), storefront.isPreview(request, tenant));
    }

    @GetMapping("/products")
    ResponseEntity<PageResponse<PublicCatalog.ProductCard>> products(HttpServletRequest request,
            @RequestParam(required = false) String kategoria, @RequestParam(required = false) String q,
            @RequestParam(required = false) PublicCatalog.Sort sort, @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "24") int size, @RequestParam(defaultValue = "false") boolean promocje,
            @RequestParam(required = false) UUID promocja, @RequestParam(defaultValue = "false") boolean premiery,
            @RequestParam(name = "cena_od", required = false) Long cenaOd, @RequestParam(name = "cena_do", required = false) Long cenaDo,
            @RequestParam(defaultValue = "false") boolean dostepne, @RequestParam(required = false) String marka) {
        UUID tenant = storefront.resolveForSale(request);
        if ((cenaOd != null && (cenaOd < 0 || cenaOd > 100_000_000_00L)) || (cenaDo != null && (cenaDo < 0 || cenaDo > 100_000_000_00L))) {
            throw new pl.shopivo.shared.error.BusinessRuleException("INVALID_PRICE", "Nieprawidłowy zakres cen.");
        }
        if (marka != null && marka.length() > 140) throw new pl.shopivo.shared.error.BusinessRuleException("INVALID_BRAND", "Nieprawidłowa marka.");
        var filters = new PublicCatalog.Filters(cenaOd, cenaDo, dostepne, marka);
        var result = inTenant(tenant, () -> PageResponse.of(catalog.products(kategoria, q, sort, promocje, promocja, premiery, filters,
                PageRequest.of(Math.clamp(page, 0, 500), Math.clamp(size, 1, 48))), c -> c));
        return cached(result, storefront.isPreview(request, tenant));
    }

    /** Cards of the given products (`ids=a,b,…`, max 60; unknown or inactive ids are skipped) — favourites, recently viewed. */
    @GetMapping("/product-cards")
    ResponseEntity<List<PublicCatalog.ProductCard>> cards(HttpServletRequest request, @RequestParam List<UUID> ids) {
        UUID tenant = storefront.resolveForSale(request);
        if (ids.size() > 60) throw new pl.shopivo.shared.error.BusinessRuleException("TOO_MANY_IDS", "Za dużo produktów naraz.");
        return cached(inTenant(tenant, () -> catalog.cards(ids)), storefront.isPreview(request, tenant));
    }

    @GetMapping("/reviews/latest")
    ResponseEntity<List<pl.shopivo.reviews.Reviews.FeaturedReview>> latestReviews(HttpServletRequest request) {
        UUID tenant = storefront.resolveForSale(request);
        return cached(inTenant(tenant, () -> reviews.latest(6)), storefront.isPreview(request, tenant));
    }

    /** A timed promotion for a campaign banner linked to it (name, discount, window); 404 when it does not exist. */
    @GetMapping("/promotions/{id}")
    ResponseEntity<PublicCatalog.PromotionInfo> promotion(HttpServletRequest request, @PathVariable UUID id) {
        UUID tenant = storefront.resolveForSale(request);
        return cached(inTenant(tenant, () -> catalog.promotion(id)), storefront.isPreview(request, tenant));
    }

    @GetMapping("/products/{slug}")
    ResponseEntity<PublicCatalog.PublicProduct> product(HttpServletRequest request, @PathVariable String slug) {
        UUID tenant = storefront.resolveForSale(request);
        if (slug.length() > 220) throw new NotFoundException();
        return cached(inTenant(tenant, () -> catalog.product(slug)), storefront.isPreview(request, tenant));
    }

    record ProductReviews(Reviews.Summary summary, PageResponse<Reviews.PublicReview> reviews) {
    }

    /** Approved reviews of a product (verified buyers only) with the rating summary. */
    @GetMapping("/products/{slug}/reviews")
    ResponseEntity<ProductReviews> productReviews(HttpServletRequest request, @PathVariable String slug,
            @RequestParam(defaultValue = "0") int page) {
        UUID tenant = storefront.resolveForSale(request);
        if (slug.length() > 220) throw new NotFoundException();
        return cached(inTenant(tenant, () -> {
            UUID productId = catalog.product(slug).id();
            return new ProductReviews(reviews.summary(productId),
                    PageResponse.of(reviews.approved(productId, PageRequest.of(Math.clamp(page, 0, 500), 10)), r -> r));
        }), storefront.isPreview(request, tenant));
    }

    /** Products of the order behind a review invitation link (X-Review-Token). */
    @GetMapping("/review-invitation")
    ResponseEntity<Reviews.Invitation> reviewInvitation(HttpServletRequest request) {
        UUID tenant = storefront.resolvePublished(request);
        rateLimiter.consume("review-link:" + request.getRemoteAddr(), 60, Duration.ofMinutes(10));
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(inTenant(tenant, () -> reviews.invitation(request.getHeader("X-Review-Token"))));
    }

    @PostMapping("/reviews")
    ResponseEntity<Void> submitReview(HttpServletRequest request, @RequestBody Reviews.ReviewInput input) {
        UUID tenant = storefront.resolvePublished(request);
        rateLimiter.consume("review-submit:" + request.getRemoteAddr(), 20, Duration.ofMinutes(10));
        inTenant(tenant, () -> {
            reviews.submit(request.getHeader("X-Review-Token"), input);
            return null;
        });
        return ResponseEntity.status(org.springframework.http.HttpStatus.CREATED).cacheControl(CacheControl.noStore()).build();
    }

    @GetMapping("/pages/{slug}")
    ResponseEntity<PublicContent.PublicEntry> page(HttpServletRequest request, @PathVariable String slug) {
        UUID tenant = storefront.resolvePublished(request);
        boolean preview = storefront.isPreview(request, tenant);
        return cached(inTenant(tenant, () -> content.entry(ContentKind.PAGE, slug, preview)), preview);
    }

    @GetMapping("/posts")
    ResponseEntity<PageResponse<PublicContent.PostCard>> posts(HttpServletRequest request, @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "12") int size, @RequestParam(required = false) String category,
            @RequestParam(required = false) String tag) {
        UUID tenant = storefront.resolveForSale(request);
        var result = inTenant(tenant, () -> PageResponse.of(content.posts(PageRequest.of(Math.clamp(page, 0, 500), Math.clamp(size, 1, 48)),
                category, tag), c -> c));
        return cached(result, storefront.isPreview(request, tenant));
    }

    @GetMapping("/blog-categories")
    ResponseEntity<List<PublicContent.CategoryCount>> blogCategories(HttpServletRequest request) {
        UUID tenant = storefront.resolveForSale(request);
        return cached(inTenant(tenant, content::categories), storefront.isPreview(request, tenant));
    }

    @GetMapping("/posts/{slug}")
    ResponseEntity<PublicContent.PublicEntry> post(HttpServletRequest request, @PathVariable String slug) {
        UUID tenant = storefront.resolveForSale(request);
        boolean preview = storefront.isPreview(request, tenant);
        return cached(inTenant(tenant, () -> content.entry(ContentKind.POST, slug, preview)), preview);
    }

    record RedirectTarget(String location) {
    }

    /** 301 target for a path the storefront could not find (asked by the SSR server only after a 404). */
    @GetMapping("/redirect")
    ResponseEntity<RedirectTarget> redirect(HttpServletRequest request, @RequestParam String path) {
        UUID tenant = storefront.resolvePublished(request);
        return inTenant(tenant, () -> redirects.resolve(path)).map(to -> cached(new RedirectTarget(to), false))
                .orElseThrow(NotFoundException::new);
    }

    @GetMapping(value = "/sitemap.xml", produces = MediaType.APPLICATION_XML_VALUE)
    ResponseEntity<String> sitemap(HttpServletRequest request) {
        UUID tenant = storefront.resolveForSale(request);
        String base = base(request);
        StringBuilder xml = new StringBuilder("<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<urlset xmlns=\"http://www.sitemaps.org/schemas/sitemap/0.9\">\n");
        xml.append("  <url><loc>").append(HtmlUtils.htmlEscape(base + "/")).append("</loc></url>\n");
        record Entry(String path, java.time.Instant lastModified) {
        }
        List<Entry> entries = new java.util.ArrayList<>();
        inTenant(tenant, () -> {
            catalog.sitemap().forEach(e -> entries.add(new Entry(e.path(), e.lastModified())));
            content.sitemap().forEach(e -> entries.add(new Entry(e.path(), e.lastModified())));
            if (content.hasPosts()) entries.add(new Entry("/blog", null));
            faq.published().ifPresent(f -> entries.add(new Entry("/faq", f.updatedAt())));
            return null;
        });
        for (var e : entries) {
            xml.append("  <url><loc>").append(HtmlUtils.htmlEscape(base + e.path())).append("</loc>");
            if (e.lastModified() != null) xml.append("<lastmod>").append(DateTimeFormatter.ISO_INSTANT.format(e.lastModified())).append("</lastmod>");
            xml.append("</url>\n");
        }
        xml.append("</urlset>\n");
        return ResponseEntity.ok().cacheControl(CacheControl.maxAge(Duration.ofHours(1)).cachePublic()).body(xml.toString());
    }

    /**
     * Product feeds for Google Merchant Center / Meta catalogue (google.xml) and Ceneo (ceneo.xml): what customers can
     * buy now, at today's prices. Only published stores; refreshed by the services a few times a day, cached for 30 min.
     */
    @GetMapping(value = "/feeds/{name}.xml", produces = MediaType.APPLICATION_XML_VALUE)
    ResponseEntity<String> feed(HttpServletRequest request, @PathVariable String name) {
        if (!name.equals("google") && !name.equals("ceneo")) throw new NotFoundException();
        UUID tenant = storefront.resolveForSale(request);
        if (storefront.isPreview(request, tenant)) throw new NotFoundException();
        // Product feeds belong to the external integrations of the plan.
        if (!planFeatures.enabled(tenant, PlanFeature.EXTERNAL_INTEGRATIONS)) throw new NotFoundException();
        String base = base(request);
        String body = inTenant(tenant, () -> {
            var items = catalog.feed();
            return name.equals("google") ? ProductFeeds.google(stores.current().name(), base, items) : ProductFeeds.ceneo(base, items);
        });
        return ResponseEntity.ok().cacheControl(CacheControl.maxAge(Duration.ofMinutes(30)).cachePublic()).body(body);
    }

    /** The store's FAQ (404 when it is switched off or empty). */
    @GetMapping("/faq")
    ResponseEntity<pl.shopivo.content.Faq.PublicFaq> faq(HttpServletRequest request) {
        UUID tenant = storefront.resolvePublished(request);
        return cached(inTenant(tenant, () -> faq.published().orElseThrow(NotFoundException::new)), storefront.isPreview(request, tenant));
    }

    /** The contact page (/kontakt): ways to reach customer service, its hours and whether the form is on. */
    @GetMapping("/contact")
    ResponseEntity<pl.shopivo.content.ContactPage.PublicView> contact(HttpServletRequest request) {
        UUID tenant = storefront.resolvePublished(request);
        return cached(inTenant(tenant, contactPage::published), storefront.isPreview(request, tenant));
    }

    /**
     * Google Search Console's HTML verification file (`/googleXXXX.html` on the store, proxied here by the SSR server).
     * Only the file the merchant registered exists; its content is the line Google expects.
     */
    @GetMapping(value = "/verification/{file:google[a-f0-9]{8,32}\\.html}", produces = MediaType.TEXT_HTML_VALUE)
    ResponseEntity<String> googleFile(HttpServletRequest request, @PathVariable String file) {
        UUID tenant = storefront.resolvePublished(request);
        if (!inTenant(tenant, () -> seoSettings.isGoogleFile(file))) throw new NotFoundException();
        return ResponseEntity.ok().cacheControl(CacheControl.maxAge(Duration.ofMinutes(10)).cachePublic())
                .body("google-site-verification: " + file);
    }

    /** Unpublished stores ask crawlers to stay away. */
    @GetMapping(value = "/robots.txt", produces = MediaType.TEXT_PLAIN_VALUE)
    ResponseEntity<String> robots(HttpServletRequest request) {
        UUID tenant = storefront.resolve(request);
        boolean open = inTenant(tenant, () -> stores.current().status() == StoreStatus.PUBLISHED);
        String body = open
                ? "User-agent: *\nAllow: /\nDisallow: /koszyk\nDisallow: /zamowienie\nDisallow: /szukaj\nDisallow: /konto\nDisallow: /ulubione\n\nSitemap: " + base(request) + "/sitemap.xml\n"
                : "User-agent: *\nDisallow: /\n";
        return ResponseEntity.ok().cacheControl(CacheControl.maxAge(Duration.ofHours(1)).cachePublic()).body(body);
    }

    /**
     * Public origin of the store. Built from the configured template (https in production) and the host the tenant was
     * resolved from, never from the request scheme/port, which reflect the internal hop behind the SSR server or proxy.
     */
    private String base(HttpServletRequest request) {
        return urlTemplate.replace("{host}", request.getServerName().toLowerCase(java.util.Locale.ROOT));
    }

    /** Short public caching for shared CDNs; previews (draft data) are never cached. */
    private static <T> ResponseEntity<T> cached(T body, boolean preview) {
        return ResponseEntity.ok()
                .cacheControl(preview ? CacheControl.noStore() : CacheControl.maxAge(Duration.ofSeconds(30)).cachePublic())
                .header(HttpHeaders.VARY, "X-Store-Preview")
                .body(body);
    }

    private <T> T inTenant(UUID tenant, Supplier<T> action) {
        return TenantContext.callInTenant(tenant, () -> tx.execute(s -> action.get()));
    }

    /** The merchant panel's origin: in preview the storefront accepts live theme edits only from it (postMessage). */
    private static String originOf(String url) {
        try {
            java.net.URI u = java.net.URI.create(url);
            return u.getScheme() + "://" + u.getHost() + (u.getPort() > 0 ? ":" + u.getPort() : "");
        } catch (RuntimeException e) {
            return null;
        }
    }
}
