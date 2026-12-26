package pl.shopivo.stores.web;

import java.util.List;
import java.util.UUID;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import pl.shopivo.stores.StoreLanguages;

/** The store's extra languages and the merchant's phrase translations (Ustawienia → Języki). */
@RestController
@RequestMapping("/api/v1/tenants/{tenantId}/languages")
class LanguagesController {

    private final StoreLanguages languages;

    LanguagesController(StoreLanguages languages) {
        this.languages = languages;
    }

    record Add(String language) {
    }

    record Publish(boolean published) {
    }

    record ReplacePhrases(List<StoreLanguages.Phrase> phrases, List<StoreLanguages.Phrase> original) {
    }

    record Phrases(List<StoreLanguages.Phrase> phrases) {
    }

    @GetMapping
    @PreAuthorize("@tenantAccess.can('STORE_READ')")
    StoreLanguages.LanguageSettings get(@PathVariable UUID tenantId) {
        return languages.settings();
    }

    @PostMapping
    @PreAuthorize("@tenantAccess.can('STORE_SETTINGS_WRITE')")
    StoreLanguages.LanguageSettings add(@PathVariable UUID tenantId, @RequestBody Add body) {
        return languages.add(body.language());
    }

    @PutMapping("/{language}/published")
    @PreAuthorize("@tenantAccess.can('STORE_SETTINGS_WRITE')")
    StoreLanguages.LanguageSettings publish(@PathVariable UUID tenantId, @PathVariable String language, @RequestBody Publish body) {
        return languages.publish(language, body.published());
    }

    @DeleteMapping("/{language}")
    @PreAuthorize("@tenantAccess.can('STORE_SETTINGS_WRITE')")
    StoreLanguages.LanguageSettings remove(@PathVariable UUID tenantId, @PathVariable String language) {
        return languages.remove(language);
    }

    @GetMapping("/{language}/phrases")
    @PreAuthorize("@tenantAccess.can('STORE_READ')")
    Phrases phrases(@PathVariable UUID tenantId, @PathVariable String language) {
        return new Phrases(languages.phrases(language));
    }

    @PutMapping("/{language}/phrases")
    @PreAuthorize("@tenantAccess.can('CONTENT_WRITE')")
    Phrases savePhrases(@PathVariable UUID tenantId, @PathVariable String language, @RequestBody ReplacePhrases body) {
        return new Phrases(languages.savePhrases(language, body.phrases(), body.original()));
    }
}
