package pl.shopivo.content.web;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import pl.shopivo.content.ContentTranslations;

/** Translations of pages and posts (their editors), the FAQ and blog categories (Ustawienia → Języki → language). */
@RestController
@RequestMapping("/api/v1/tenants/{tenantId}")
class ContentTranslationsController {

    private final ContentTranslations translations;

    ContentTranslationsController(ContentTranslations translations) {
        this.translations = translations;
    }

    record FaqItems(List<ContentTranslations.FaqUpdate> items) {
    }

    record BlogCategories(List<ContentTranslations.BlogCategoryUpdate> categories) {
    }

    record Suggestions(List<String> texts) {
    }

    @GetMapping("/content/{entryId}/translations")
    @PreAuthorize("@tenantAccess.can('STORE_READ')")
    Map<String, ContentTranslations.EntryText> entry(@PathVariable UUID tenantId, @PathVariable UUID entryId) {
        return translations.entry(entryId);
    }

    @PutMapping("/content/{entryId}/translations")
    @PreAuthorize("@tenantAccess.can('CONTENT_WRITE')")
    Map<String, ContentTranslations.EntryText> saveEntry(@PathVariable UUID tenantId, @PathVariable UUID entryId,
            @RequestBody Map<String, ContentTranslations.EntryText> body) {
        return translations.saveEntry(entryId, body);
    }

    @GetMapping("/languages/{language}/content")
    @PreAuthorize("@tenantAccess.can('STORE_READ')")
    List<ContentTranslations.EntryRow> entries(@PathVariable UUID tenantId, @PathVariable String language) {
        return translations.entries(language);
    }

    @GetMapping("/languages/{language}/content-progress")
    @PreAuthorize("@tenantAccess.can('STORE_READ')")
    ContentTranslations.Progress progress(@PathVariable UUID tenantId, @PathVariable String language) {
        return translations.progress(language);
    }

    @GetMapping("/languages/{language}/faq")
    @PreAuthorize("@tenantAccess.can('STORE_READ')")
    List<ContentTranslations.FaqText> faq(@PathVariable UUID tenantId, @PathVariable String language) {
        return translations.faq(language);
    }

    @PutMapping("/languages/{language}/faq")
    @PreAuthorize("@tenantAccess.can('CONTENT_WRITE')")
    List<ContentTranslations.FaqText> saveFaq(@PathVariable UUID tenantId, @PathVariable String language, @RequestBody FaqItems body) {
        return translations.saveFaq(language, body.items());
    }

    @GetMapping("/languages/{language}/blog-categories")
    @PreAuthorize("@tenantAccess.can('STORE_READ')")
    List<ContentTranslations.BlogCategoryText> blogCategories(@PathVariable UUID tenantId, @PathVariable String language) {
        return translations.blogCategories(language);
    }

    @PutMapping("/languages/{language}/blog-categories")
    @PreAuthorize("@tenantAccess.can('CONTENT_WRITE')")
    List<ContentTranslations.BlogCategoryText> saveBlogCategories(@PathVariable UUID tenantId, @PathVariable String language,
            @RequestBody BlogCategories body) {
        return translations.saveBlogCategories(language, body.categories());
    }

    @GetMapping("/languages/{language}/phrase-suggestions")
    @PreAuthorize("@tenantAccess.can('STORE_READ')")
    Suggestions phraseSuggestions(@PathVariable UUID tenantId, @PathVariable String language) {
        return new Suggestions(translations.phraseSuggestions(language));
    }
}
