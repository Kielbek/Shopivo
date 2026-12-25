package pl.shopivo.catalog.web;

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
import pl.shopivo.catalog.CatalogTranslations;

/** Translations of products (product editor) and categories (Ustawienia → Języki). */
@RestController
@RequestMapping("/api/v1/tenants/{tenantId}")
class TranslationsController {

    private final CatalogTranslations translations;

    TranslationsController(CatalogTranslations translations) {
        this.translations = translations;
    }

    record Categories(List<CatalogTranslations.CategoryUpdate> categories) {
    }

    @GetMapping("/products/{productId}/translations")
    @PreAuthorize("@tenantAccess.can('PRODUCTS_READ')")
    Map<String, CatalogTranslations.ProductText> product(@PathVariable UUID tenantId, @PathVariable UUID productId) {
        return translations.product(productId);
    }

    @PutMapping("/products/{productId}/translations")
    @PreAuthorize("@tenantAccess.can('PRODUCTS_WRITE')")
    Map<String, CatalogTranslations.ProductText> saveProduct(@PathVariable UUID tenantId, @PathVariable UUID productId,
            @RequestBody Map<String, CatalogTranslations.ProductText> body) {
        return translations.saveProduct(productId, body);
    }

    @GetMapping("/languages/{language}/categories")
    @PreAuthorize("@tenantAccess.can('PRODUCTS_READ')")
    List<CatalogTranslations.CategoryText> categories(@PathVariable UUID tenantId, @PathVariable String language) {
        return translations.categories(language);
    }

    @PutMapping("/languages/{language}/categories")
    @PreAuthorize("@tenantAccess.can('PRODUCTS_WRITE')")
    List<CatalogTranslations.CategoryText> saveCategories(@PathVariable UUID tenantId, @PathVariable String language, @RequestBody Categories body) {
        return translations.saveCategories(language, body.categories());
    }
}
