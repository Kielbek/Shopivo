package pl.shopivo.newsletter.web;

import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import pl.shopivo.newsletter.Campaigns;
import pl.shopivo.shared.plan.PlanFeature;
import pl.shopivo.shared.plan.RequiresPlanFeature;
import pl.shopivo.shared.security.SecurityUtils;

/** Newsletter campaigns of the store: drafts, a test to oneself, sending to confirmed subscribers, stopping. */
@RestController
@RequestMapping("/api/v1/tenants/{tenantId}/newsletter/campaigns")
@Tag(name = "Newsletter")
@RequiresPlanFeature(PlanFeature.MARKETING_TOOLS)
class CampaignsController {

    private final Campaigns campaigns;

    CampaignsController(Campaigns campaigns) {
        this.campaigns = campaigns;
    }

    record Overview(long audience, List<Campaigns.Campaign> campaigns, Map<String, Long> counts) {
    }

    record SendRequest(long version) {
    }

    record ScheduleRequest(java.time.Instant at, long version) {
    }

    record ImageAlt(String alt) {
    }

    record TestRequest(List<String> to) {
    }

    @GetMapping
    @PreAuthorize("@tenantAccess.can('MARKETING_WRITE')")
    Overview list(@PathVariable UUID tenantId,
            @org.springframework.web.bind.annotation.RequestParam(defaultValue = "all") String tab,
            @org.springframework.web.bind.annotation.RequestParam(defaultValue = "0") int page) {
        return new Overview(campaigns.audience(), campaigns.list(tab, page), campaigns.counts());
    }

    @GetMapping("/{id}")
    @PreAuthorize("@tenantAccess.can('MARKETING_WRITE')")
    Campaigns.Campaign get(@PathVariable UUID tenantId, @PathVariable UUID id) {
        return campaigns.details(id);
    }

    /** How many confirmed subscribers the chosen group has now. */
    @GetMapping("/audience")
    @PreAuthorize("@tenantAccess.can('MARKETING_WRITE')")
    Map<String, Long> audience(@PathVariable UUID tenantId, @org.springframework.web.bind.annotation.RequestParam(defaultValue = "ALL") Campaigns.Audience type,
            @org.springframework.web.bind.annotation.RequestParam(required = false) UUID categoryId) {
        if (type == Campaigns.Audience.CATEGORY_BUYERS && categoryId == null) return Map.of("count", 0L);
        return Map.of("count", campaigns.audience(type, categoryId));
    }

    @PostMapping("/{id}/duplicate")
    @PreAuthorize("@tenantAccess.can('MARKETING_WRITE')")
    @ResponseStatus(HttpStatus.CREATED)
    Campaigns.Campaign duplicate(@PathVariable UUID tenantId, @PathVariable UUID id) {
        return campaigns.duplicate(id, SecurityUtils.requireUser().id());
    }

    @PostMapping
    @PreAuthorize("@tenantAccess.can('MARKETING_WRITE')")
    @ResponseStatus(HttpStatus.CREATED)
    Campaigns.Campaign create(@PathVariable UUID tenantId, @RequestBody Campaigns.CampaignInput in) {
        return campaigns.create(in, SecurityUtils.requireUser().id());
    }

    @PutMapping("/{id}")
    @PreAuthorize("@tenantAccess.can('MARKETING_WRITE')")
    Campaigns.Campaign update(@PathVariable UUID tenantId, @PathVariable UUID id, @RequestBody Campaigns.CampaignInput in) {
        return campaigns.update(id, in);
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("@tenantAccess.can('MARKETING_WRITE')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void delete(@PathVariable UUID tenantId, @PathVariable UUID id) {
        campaigns.delete(id);
    }

    /** Sends a test to the given addresses (up to 3), or to the signed-in merchant's own address when none are given. */
    @PostMapping("/{id}/test")
    @PreAuthorize("@tenantAccess.can('MARKETING_WRITE')")
    Map<String, String> test(@PathVariable UUID tenantId, @PathVariable UUID id,
            @RequestBody(required = false) TestRequest request) {
        List<String> to = request == null || request.to() == null || request.to().isEmpty()
                ? List.of(SecurityUtils.requireUser().email()) : request.to();
        return Map.of("sentTo", String.join(", ", campaigns.sendTest(id, to)));
    }

    @PostMapping("/{id}/send")
    @PreAuthorize("@tenantAccess.can('MARKETING_WRITE')")
    Campaigns.Campaign send(@PathVariable UUID tenantId, @PathVariable UUID id, @RequestBody SendRequest request) {
        return campaigns.send(id, request.version());
    }

    @PostMapping("/{id}/schedule")
    @PreAuthorize("@tenantAccess.can('MARKETING_WRITE')")
    Campaigns.Campaign schedule(@PathVariable UUID tenantId, @PathVariable UUID id, @RequestBody ScheduleRequest request) {
        return campaigns.schedule(id, request.at(), request.version());
    }

    @PostMapping("/{id}/unschedule")
    @PreAuthorize("@tenantAccess.can('MARKETING_WRITE')")
    Campaigns.Campaign unschedule(@PathVariable UUID tenantId, @PathVariable UUID id) {
        return campaigns.unschedule(id);
    }

    @PostMapping(path = "/{id}/image", consumes = org.springframework.http.MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("@tenantAccess.can('MARKETING_WRITE')")
    Campaigns.Campaign uploadImage(@PathVariable UUID tenantId, @PathVariable UUID id,
            @org.springframework.web.bind.annotation.RequestParam("file") org.springframework.web.multipart.MultipartFile file,
            @org.springframework.web.bind.annotation.RequestParam(value = "alt", required = false) String alt) throws java.io.IOException {
        if (file.getSize() > pl.shopivo.media.ImageProcessor.MAX_BYTES) {
            throw new pl.shopivo.shared.error.BusinessRuleException("FILE_TOO_LARGE", "Zdjęcie może mieć najwyżej 10 MB.");
        }
        return campaigns.setImage(id, file.getBytes(), alt);
    }

    @PutMapping("/{id}/image")
    @PreAuthorize("@tenantAccess.can('MARKETING_WRITE')")
    Campaigns.Campaign describeImage(@PathVariable UUID tenantId, @PathVariable UUID id, @RequestBody ImageAlt request) {
        return campaigns.describeImage(id, request.alt());
    }

    @DeleteMapping("/{id}/image")
    @PreAuthorize("@tenantAccess.can('MARKETING_WRITE')")
    Campaigns.Campaign removeImage(@PathVariable UUID tenantId, @PathVariable UUID id) {
        return campaigns.removeImage(id);
    }

    @PostMapping("/{id}/cancel")
    @PreAuthorize("@tenantAccess.can('MARKETING_WRITE')")
    Campaigns.Campaign cancel(@PathVariable UUID tenantId, @PathVariable UUID id) {
        return campaigns.cancel(id);
    }
}
