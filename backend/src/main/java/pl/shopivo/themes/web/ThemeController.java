package pl.shopivo.themes.web;

import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import pl.shopivo.themes.ThemeRegistry;
import pl.shopivo.themes.Themes;

@RestController
@RequestMapping("/api/v1/tenants/{tenantId}/theme")
@Tag(name = "Themes")
class ThemeController {

    private final Themes themes;
    private final pl.shopivo.themes.ThemeImages images;
    private final pl.shopivo.themes.ThemeSamples samples;
    private final pl.shopivo.themes.ThemeUsage usage;
    private final pl.shopivo.themes.StoreFavicon favicon;
    private final pl.shopivo.themes.TemplateAvailability availability;

    ThemeController(Themes themes, pl.shopivo.themes.ThemeImages images, pl.shopivo.themes.ThemeSamples samples, pl.shopivo.themes.ThemeUsage usage,
            pl.shopivo.themes.StoreFavicon favicon, pl.shopivo.themes.TemplateAvailability availability) {
        this.availability = availability;
        this.usage = usage;
        this.favicon = favicon;
        this.themes = themes;
        this.images = images;
        this.samples = samples;
    }

    record SamplesRequest(String code) {
    }

    record SamplesResponse(int created) {
    }

    /** Adds the template's example products to the store as ordinary products (skips names that already exist). */
    @PostMapping("/sample-products")
    @PreAuthorize("@tenantAccess.can('PRODUCTS_WRITE')")
    SamplesResponse importSamples(@PathVariable UUID tenantId, @RequestBody SamplesRequest request) {
        return new SamplesResponse(samples.importInto(request.code()));
    }

    record ThemeResponse(List<ThemeRegistry.Preset> presets, Themes.ThemeState state, List<pl.shopivo.themes.ThemeAssets.Asset> templateImages,
            Map<String, List<pl.shopivo.themes.ThemeSamples.SampleCard>> sampleProducts, Map<String, Long> usage) {
    }

    /** The template to switch to (its look is edited in the template editor). */
    record DraftRequest(String code, long version) {
    }

    @GetMapping
    @PreAuthorize("@tenantAccess.can('STORE_READ')")
    ThemeResponse get(@PathVariable UUID tenantId) {
        Themes.ThemeState state = themes.state();
        // Templates hidden by the platform drop out of the gallery, except the one this store already uses.
        var hidden = availability.hidden();
        List<ThemeRegistry.Preset> presets = ThemeRegistry.PRESETS.stream()
                .filter(p -> !hidden.contains(p.code()) || themes.inUse(state, p.code())).toList();
        return new ThemeResponse(presets, state,
                pl.shopivo.themes.ThemeAssets.ALL, pl.shopivo.themes.ThemeSamples.cards(), usage.counts());
    }

    @PutMapping
    @PreAuthorize("@tenantAccess.can('THEMES_WRITE')")
    Themes.ThemeState save(@PathVariable UUID tenantId, @RequestBody DraftRequest request) {
        var state = themes.saveDraft(request.code(), request.version());
        usage.refresh();
        return state;
    }

    @PostMapping("/publish")
    @PreAuthorize("@tenantAccess.can('THEMES_WRITE')")
    Themes.ThemeState publish(@PathVariable UUID tenantId) {
        var state = themes.publish();
        usage.refresh();
        return state;
    }

    @GetMapping("/images")
    @PreAuthorize("@tenantAccess.can('STORE_READ')")
    List<pl.shopivo.media.Media.ImageView> images(@PathVariable UUID tenantId) {
        return images.list();
    }

    @PostMapping(value = "/images", consumes = org.springframework.http.MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("@tenantAccess.can('THEMES_WRITE')")
    @org.springframework.web.bind.annotation.ResponseStatus(org.springframework.http.HttpStatus.CREATED)
    pl.shopivo.media.Media.ImageView upload(@PathVariable UUID tenantId, @org.springframework.web.bind.annotation.RequestParam("file") org.springframework.web.multipart.MultipartFile file,
            @org.springframework.web.bind.annotation.RequestParam(value = "alt", required = false) String alt) throws java.io.IOException {
        if (file.getSize() > pl.shopivo.media.ImageProcessor.MAX_BYTES) {
            throw new pl.shopivo.shared.error.BusinessRuleException("FILE_TOO_LARGE", "Zdjęcie może mieć najwyżej 10 MB.");
        }
        return images.upload(file.getBytes(), alt);
    }

    @org.springframework.web.bind.annotation.DeleteMapping("/images/{imageId}")
    @PreAuthorize("@tenantAccess.can('THEMES_WRITE')")
    @org.springframework.web.bind.annotation.ResponseStatus(org.springframework.http.HttpStatus.NO_CONTENT)
    void deleteImage(@PathVariable UUID tenantId, @PathVariable UUID imageId) {
        images.delete(imageId);
    }

    record FaviconResponse(pl.shopivo.themes.StoreFavicon.View favicon) {
    }

    record FaviconRequest(UUID imageId, @jakarta.validation.constraints.Size(max = pl.shopivo.themes.SvgIcon.MAX_INPUT) String svg) {
    }

    /** The store's browser icon (null inside when it has none). */
    @GetMapping("/favicon")
    @PreAuthorize("@tenantAccess.can('STORE_READ')")
    FaviconResponse favicon(@PathVariable UUID tenantId) {
        return new FaviconResponse(favicon.current());
    }

    /** Sets the store icon: an image of the store's library and/or SVG code (both null removes it). */
    @PutMapping("/favicon")
    @PreAuthorize("@tenantAccess.can('THEMES_WRITE')")
    FaviconResponse setFavicon(@PathVariable UUID tenantId, @RequestBody FaviconRequest request) {
        return new FaviconResponse(favicon.set(request.imageId(), request.svg()));
    }
}
