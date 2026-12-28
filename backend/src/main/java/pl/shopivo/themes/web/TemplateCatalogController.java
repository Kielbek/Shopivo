package pl.shopivo.themes.web;

import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.List;
import java.util.Set;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;
import pl.shopivo.shared.security.SecurityUtils;
import pl.shopivo.themes.TemplateAvailability;
import pl.shopivo.themes.TemplatePackages;
import pl.shopivo.themes.ThemeRegistry;
import pl.shopivo.themes.ThemeUsage;

/**
 * The platform's store templates: "Motywy" in the admin panel (what each template is, how many stores use it, whether
 * new stores may choose it) and the list of hidden ones for the new-store wizard.
 */
@RestController
@Tag(name = "Themes")
class TemplateCatalogController {

    private final TemplatePackages packages;
    private final ThemeUsage usage;
    private final TemplateAvailability availability;

    TemplateCatalogController(TemplatePackages packages, ThemeUsage usage, TemplateAvailability availability) {
        this.packages = packages;
        this.usage = usage;
        this.availability = availability;
    }

    /** {@code stores}: active stores using the template (published, or draft if never published). */
    record AdminTemplate(String code, String name, String description, List<String> colors, String version, int sections,
            long stores, boolean available, boolean isDefault) {
    }

    record AvailabilityRequest(boolean available) {
    }

    record Hidden(Set<String> hidden) {
    }

    @GetMapping("/api/v1/admin/templates")
    List<AdminTemplate> list() {
        var counts = usage.counts();
        var hidden = availability.hidden();
        return ThemeRegistry.PRESETS.stream().map(p -> {
            var pkg = packages.get(p.code());
            return new AdminTemplate(p.code(), p.name(), p.description(), p.colors(), pkg.map(TemplatePackages.Package::version).orElse(null),
                    pkg.map(x -> (int) x.sections().values().stream().filter(s -> !s.main()).count()).orElse(0),
                    counts.getOrDefault(p.code(), 0L), !hidden.contains(p.code()), ThemeRegistry.DEFAULT_CODE.equals(p.code()));
        }).toList();
    }

    @PutMapping("/api/v1/admin/templates/{code}/availability")
    @PreAuthorize("hasRole('PLATFORM_ADMIN')")
    List<AdminTemplate> setAvailability(@PathVariable String code, @RequestBody AvailabilityRequest request) {
        availability.set(code, request.available(), SecurityUtils.requireUser().id());
        return list();
    }

    /** For the new-store wizard: templates it should not offer. */
    @GetMapping("/api/v1/template-availability")
    Hidden hidden() {
        return new Hidden(availability.hidden());
    }
}
