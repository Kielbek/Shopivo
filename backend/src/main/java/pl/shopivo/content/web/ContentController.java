package pl.shopivo.content.web;

import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import pl.shopivo.content.BlogCategories;
import pl.shopivo.content.Content;
import pl.shopivo.content.ContentKind;
import pl.shopivo.content.LegalKey;
import pl.shopivo.content.Redirects;
import pl.shopivo.shared.web.PageResponse;

@RestController
@RequestMapping("/api/v1/tenants/{tenantId}")
@Tag(name = "Content")
class ContentController {

    private final Content content;
    private final Redirects redirects;
    private final pl.shopivo.content.PublicContent publicContent;
    private final pl.shopivo.content.Navigation navigation;
    private final pl.shopivo.content.LegalSettings legalSettings;
    private final BlogCategories blogCategories;
    private final pl.shopivo.content.BlogSettings blogSettings;
    private final pl.shopivo.content.Faq faq;
    private final pl.shopivo.content.SeoSettings seoSettings;
    private final pl.shopivo.content.ContactPage contactPage;

    ContentController(Content content, Redirects redirects, pl.shopivo.content.PublicContent publicContent,
            pl.shopivo.content.Navigation navigation, pl.shopivo.content.LegalSettings legalSettings, BlogCategories blogCategories,
            pl.shopivo.content.BlogSettings blogSettings, pl.shopivo.content.Faq faq, pl.shopivo.content.SeoSettings seoSettings,
            pl.shopivo.content.ContactPage contactPage) {
        this.contactPage = contactPage;
        this.faq = faq;
        this.seoSettings = seoSettings;
        this.blogSettings = blogSettings;
        this.blogCategories = blogCategories;
        this.legalSettings = legalSettings;
        this.navigation = navigation;
        this.publicContent = publicContent;
        this.content = content;
        this.redirects = redirects;
    }

    @GetMapping("/content")
    @PreAuthorize("@tenantAccess.can('STORE_READ')")
    PageResponse<Content.EntrySummary> list(@PathVariable UUID tenantId, @RequestParam ContentKind kind,
            @RequestParam(required = false) String q, @RequestParam(required = false) Content.Status status,
            @RequestParam(required = false) UUID categoryId, @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "25") int size) {
        return PageResponse.of(content.list(kind, q, status, categoryId, PageRequest.of(Math.clamp(page, 0, 1000), Math.clamp(size, 1, 100))), e -> e);
    }

    @GetMapping("/content/counts")
    @PreAuthorize("@tenantAccess.can('STORE_READ')")
    Content.StatusCounts counts(@PathVariable UUID tenantId, @RequestParam ContentKind kind) {
        return content.counts(kind);
    }

    // ------------------------------------------------------------------------------------------------ post photos

    @PostMapping(path = "/content/{id}/images", consumes = org.springframework.http.MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("@tenantAccess.can('CONTENT_WRITE')")
    @ResponseStatus(HttpStatus.CREATED)
    pl.shopivo.media.Media.ImageView uploadImage(@PathVariable UUID tenantId, @PathVariable UUID id,
            @RequestParam("file") org.springframework.web.multipart.MultipartFile file,
            @RequestParam(value = "alt", required = false) String alt) throws java.io.IOException {
        if (file.getSize() > pl.shopivo.media.ImageProcessor.MAX_BYTES) {
            throw new pl.shopivo.shared.error.BusinessRuleException("FILE_TOO_LARGE", "Zdjęcie może mieć najwyżej 10 MB.");
        }
        return content.addImage(id, file.getBytes(), alt);
    }

    record ImageAlt(String alt) {
    }

    @PutMapping("/content/{id}/images/{imageId}")
    @PreAuthorize("@tenantAccess.can('CONTENT_WRITE')")
    pl.shopivo.media.Media.ImageView describeImage(@PathVariable UUID tenantId, @PathVariable UUID id, @PathVariable UUID imageId,
            @RequestBody ImageAlt request) {
        return content.describeImage(id, imageId, request.alt());
    }

    @DeleteMapping("/content/{id}/images/{imageId}")
    @PreAuthorize("@tenantAccess.can('CONTENT_WRITE')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void deleteImage(@PathVariable UUID tenantId, @PathVariable UUID id, @PathVariable UUID imageId) {
        content.deleteImage(id, imageId);
    }

    // ------------------------------------------------------------------------------------------------ FAQ

    @GetMapping("/faq-settings")
    @PreAuthorize("@tenantAccess.can('STORE_READ')")
    pl.shopivo.content.Faq.Settings faqSettings(@PathVariable UUID tenantId) {
        return faq.settings();
    }

    @PutMapping("/faq-settings")
    @PreAuthorize("@tenantAccess.can('CONTENT_WRITE')")
    pl.shopivo.content.Faq.Settings saveFaqSettings(@PathVariable UUID tenantId, @RequestBody pl.shopivo.content.Faq.Settings input) {
        return faq.saveSettings(input);
    }

    @GetMapping("/faq")
    @PreAuthorize("@tenantAccess.can('STORE_READ')")
    List<pl.shopivo.content.Faq.Item> faqItems(@PathVariable UUID tenantId) {
        return faq.list();
    }

    @GetMapping("/faq/suggestions")
    @PreAuthorize("@tenantAccess.can('STORE_READ')")
    List<pl.shopivo.content.Faq.Suggestion> faqSuggestions(@PathVariable UUID tenantId) {
        return pl.shopivo.content.Faq.suggestions();
    }

    record SuggestionPick(List<Integer> indexes) {
    }

    @PostMapping("/faq/suggestions")
    @PreAuthorize("@tenantAccess.can('CONTENT_WRITE')")
    List<pl.shopivo.content.Faq.Item> addFaqSuggestions(@PathVariable UUID tenantId, @RequestBody SuggestionPick request) {
        return faq.addSuggestions(request.indexes());
    }

    @PostMapping("/faq")
    @PreAuthorize("@tenantAccess.can('CONTENT_WRITE')")
    @ResponseStatus(HttpStatus.CREATED)
    pl.shopivo.content.Faq.Item createFaqItem(@PathVariable UUID tenantId, @RequestBody pl.shopivo.content.Faq.ItemInput input) {
        return faq.create(input);
    }

    record FaqOrder(List<UUID> order) {
    }

    @PutMapping("/faq/order")
    @PreAuthorize("@tenantAccess.can('CONTENT_WRITE')")
    List<pl.shopivo.content.Faq.Item> reorderFaq(@PathVariable UUID tenantId, @RequestBody FaqOrder request) {
        return faq.reorder(request.order());
    }

    @PutMapping("/faq/{id}")
    @PreAuthorize("@tenantAccess.can('CONTENT_WRITE')")
    pl.shopivo.content.Faq.Item updateFaqItem(@PathVariable UUID tenantId, @PathVariable UUID id, @RequestBody pl.shopivo.content.Faq.ItemInput input) {
        return faq.update(id, input);
    }

    @DeleteMapping("/faq/{id}")
    @PreAuthorize("@tenantAccess.can('CONTENT_WRITE')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void deleteFaqItem(@PathVariable UUID tenantId, @PathVariable UUID id) {
        faq.delete(id);
    }

    // ------------------------------------------------------------------------------------------------ contact page

    @GetMapping("/contact-settings")
    @PreAuthorize("@tenantAccess.can('STORE_READ')")
    pl.shopivo.content.ContactPage.View contactSettings(@PathVariable UUID tenantId) {
        return contactPage.current();
    }

    @PutMapping("/contact-settings")
    @PreAuthorize("@tenantAccess.can('CONTENT_WRITE')")
    pl.shopivo.content.ContactPage.View saveContactSettings(@PathVariable UUID tenantId, @RequestBody pl.shopivo.content.ContactPage.Input input) {
        return contactPage.save(input);
    }

    // ------------------------------------------------------------------------------------------------ SEO and search engines

    @GetMapping("/seo-settings")
    @PreAuthorize("@tenantAccess.can('STORE_READ')")
    pl.shopivo.content.SeoSettings.View seoSettings(@PathVariable UUID tenantId) {
        return seoSettings.current();
    }

    @PutMapping("/seo-settings")
    @PreAuthorize("@tenantAccess.can('SEO_WRITE')")
    pl.shopivo.content.SeoSettings.View saveSeoSettings(@PathVariable UUID tenantId, @RequestBody pl.shopivo.content.SeoSettings.View input) {
        return seoSettings.save(input);
    }

    // ------------------------------------------------------------------------------------------------ blog categories

    @GetMapping("/blog-settings")
    @PreAuthorize("@tenantAccess.can('STORE_READ')")
    pl.shopivo.content.BlogSettings.View blogSettings(@PathVariable UUID tenantId) {
        return blogSettings.current();
    }

    @PutMapping("/blog-settings")
    @PreAuthorize("@tenantAccess.can('CONTENT_WRITE')")
    pl.shopivo.content.BlogSettings.View saveBlogSettings(@PathVariable UUID tenantId, @RequestBody pl.shopivo.content.BlogSettings.View input) {
        return blogSettings.save(input);
    }

    @GetMapping("/blog-categories")
    @PreAuthorize("@tenantAccess.can('STORE_READ')")
    List<BlogCategories.CategoryView> blogCategories(@PathVariable UUID tenantId) {
        return blogCategories.list();
    }

    @PostMapping("/blog-categories")
    @PreAuthorize("@tenantAccess.can('CONTENT_WRITE')")
    @ResponseStatus(HttpStatus.CREATED)
    BlogCategories.CategoryView createBlogCategory(@PathVariable UUID tenantId, @RequestBody BlogCategories.CategoryInput input) {
        return blogCategories.create(input);
    }

    @PutMapping("/blog-categories/{id}")
    @PreAuthorize("@tenantAccess.can('CONTENT_WRITE')")
    BlogCategories.CategoryView renameBlogCategory(@PathVariable UUID tenantId, @PathVariable UUID id, @RequestBody BlogCategories.CategoryInput input) {
        return blogCategories.rename(id, input);
    }

    record CategoryOrder(List<UUID> order) {
    }

    @PutMapping("/blog-categories")
    @PreAuthorize("@tenantAccess.can('CONTENT_WRITE')")
    List<BlogCategories.CategoryView> reorderBlogCategories(@PathVariable UUID tenantId, @RequestBody CategoryOrder request) {
        return blogCategories.reorder(request.order());
    }

    @DeleteMapping("/blog-categories/{id}")
    @PreAuthorize("@tenantAccess.can('CONTENT_WRITE')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void deleteBlogCategory(@PathVariable UUID tenantId, @PathVariable UUID id) {
        blogCategories.delete(id);
    }

    record LegalStatus(LegalKey key, String title, boolean requiredForPublish, Content.EntrySummary entry, List<String> missing) {
    }

    record LegalTemplate(LegalKey key, String body, List<String> missing) {
    }

    @GetMapping("/content/legal")
    @PreAuthorize("@tenantAccess.can('STORE_READ')")
    List<LegalStatus> legal(@PathVariable UUID tenantId) {
        Map<LegalKey, java.util.Optional<Content.EntrySummary>> status = content.legalStatus();
        Map<LegalKey, List<String>> missing = content.legalMissing();
        return java.util.Arrays.stream(LegalKey.values())
                .map(k -> new LegalStatus(k, k.title(), k.requiredForPublish(), status.get(k).orElse(null), missing.getOrDefault(k, List.of()))).toList();
    }

    @GetMapping("/content/legal/settings")
    @PreAuthorize("@tenantAccess.can('STORE_READ')")
    pl.shopivo.content.LegalSettings.View legalSettings(@PathVariable UUID tenantId) {
        return legalSettings.current();
    }

    @PutMapping("/content/legal/settings")
    @PreAuthorize("@tenantAccess.can('CONTENT_WRITE')")
    pl.shopivo.content.LegalSettings.View saveLegalSettings(@PathVariable UUID tenantId, @RequestBody pl.shopivo.content.LegalSettings.View input) {
        return legalSettings.save(input);
    }

    @GetMapping("/content/legal/{key}/template")
    @PreAuthorize("@tenantAccess.can('STORE_READ')")
    LegalTemplate legalTemplate(@PathVariable UUID tenantId, @PathVariable LegalKey key) {
        String body = content.legalTemplate(key);
        return new LegalTemplate(key, body, pl.shopivo.content.LegalSettings.missing(body));
    }

    @PostMapping("/content/legal/{key}")
    @PreAuthorize("@tenantAccess.can('CONTENT_WRITE')")
    @ResponseStatus(HttpStatus.CREATED)
    Content.EntryView createLegal(@PathVariable UUID tenantId, @PathVariable LegalKey key) {
        return content.createLegal(key);
    }

    @GetMapping("/content/{id}")
    @PreAuthorize("@tenantAccess.can('STORE_READ')")
    Content.EntryView get(@PathVariable UUID tenantId, @PathVariable UUID id) {
        return content.get(id);
    }

    @PostMapping("/content")
    @PreAuthorize("@tenantAccess.can('CONTENT_WRITE')")
    @ResponseStatus(HttpStatus.CREATED)
    Content.EntryView create(@PathVariable UUID tenantId, @RequestBody Content.EntryInput input) {
        return content.create(input);
    }

    @PutMapping("/content/{id}")
    @PreAuthorize("@tenantAccess.can('CONTENT_WRITE')")
    Content.EntryView update(@PathVariable UUID tenantId, @PathVariable UUID id, @RequestBody Content.EntryInput input) {
        return content.update(id, input);
    }

    @DeleteMapping("/content/{id}")
    @PreAuthorize("@tenantAccess.can('CONTENT_WRITE')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void delete(@PathVariable UUID tenantId, @PathVariable UUID id) {
        content.delete(id);
    }

    /** Exact text of a published revision — e.g. the terms a customer accepted with an order. */
    @GetMapping("/content/revisions/{revisionId}")
    @PreAuthorize("@tenantAccess.can('ORDERS_READ') or @tenantAccess.can('CONTENT_WRITE')")
    pl.shopivo.content.PublicContent.PublicEntry revision(@PathVariable UUID tenantId, @PathVariable UUID revisionId) {
        return publicContent.revision(revisionId).orElseThrow(() -> new pl.shopivo.shared.error.NotFoundException("Nie znaleziono wersji."));
    }

    // ------------------------------------------------------------------------------------------------ navigation

    @GetMapping("/navigation")
    @PreAuthorize("@tenantAccess.can('STORE_READ')")
    pl.shopivo.content.Navigation.Menu navigation(@PathVariable UUID tenantId) {
        return navigation.state();
    }

    record NavigationRequest(List<pl.shopivo.content.Navigation.Item> items, long version) {
    }

    @PutMapping("/navigation")
    @PreAuthorize("@tenantAccess.can('CONTENT_WRITE')")
    pl.shopivo.content.Navigation.Menu saveNavigation(@PathVariable UUID tenantId, @RequestBody NavigationRequest request) {
        return navigation.save(request.items(), request.version());
    }

    // ------------------------------------------------------------------------------------------------ redirects

    @GetMapping("/redirects")
    @PreAuthorize("@tenantAccess.can('STORE_READ')")
    List<Redirects.RedirectView> redirects(@PathVariable UUID tenantId) {
        return redirects.list();
    }

    record RedirectRequest(String fromPath, String toPath) {
    }

    @PostMapping("/redirects")
    @PreAuthorize("@tenantAccess.can('SEO_WRITE')")
    @ResponseStatus(HttpStatus.CREATED)
    Redirects.RedirectView addRedirect(@PathVariable UUID tenantId, @RequestBody RedirectRequest request) {
        return redirects.add(request.fromPath(), request.toPath());
    }

    @DeleteMapping("/redirects/{id}")
    @PreAuthorize("@tenantAccess.can('SEO_WRITE')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void deleteRedirect(@PathVariable UUID tenantId, @PathVariable UUID id) {
        redirects.delete(id);
    }
}
