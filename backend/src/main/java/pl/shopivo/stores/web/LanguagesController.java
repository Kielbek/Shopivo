package pl.shopivo.stores.web;

import java.util.List;
import java.util.UUID;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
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

    record Update(List<String> languages) {
    }

    record Phrases(List<StoreLanguages.Phrase> phrases) {
    }

    @GetMapping
    @PreAuthorize("@tenantAccess.can('STORE_READ')")
    StoreLanguages.LanguageSettings get(@PathVariable UUID tenantId) {
        return languages.settings();
    }

    @PutMapping
    @PreAuthorize("@tenantAccess.can('STORE_SETTINGS_WRITE')")
    StoreLanguages.LanguageSettings put(@PathVariable UUID tenantId, @RequestBody Update body) {
        return languages.update(body.languages());
    }

    @GetMapping("/{language}/phrases")
    @PreAuthorize("@tenantAccess.can('STORE_READ')")
    Phrases phrases(@PathVariable UUID tenantId, @PathVariable String language) {
        return new Phrases(languages.phrases(language));
    }

    @PutMapping("/{language}/phrases")
    @PreAuthorize("@tenantAccess.can('CONTENT_WRITE')")
    Phrases savePhrases(@PathVariable UUID tenantId, @PathVariable String language, @RequestBody Phrases body) {
        return new Phrases(languages.savePhrases(language, body.phrases()));
    }
}
