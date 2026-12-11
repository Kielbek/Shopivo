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

    record Overview(long audience, List<Campaigns.Campaign> campaigns) {
    }

    record SendRequest(long version) {
    }

    @GetMapping
    @PreAuthorize("@tenantAccess.can('MARKETING_WRITE')")
    Overview list(@PathVariable UUID tenantId) {
        return new Overview(campaigns.audience(), campaigns.list());
    }

    @GetMapping("/{id}")
    @PreAuthorize("@tenantAccess.can('MARKETING_WRITE')")
    Campaigns.Campaign get(@PathVariable UUID tenantId, @PathVariable UUID id) {
        return campaigns.get(id);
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

    /** Sends the campaign to the signed-in merchant's own address. */
    @PostMapping("/{id}/test")
    @PreAuthorize("@tenantAccess.can('MARKETING_WRITE')")
    Map<String, String> test(@PathVariable UUID tenantId, @PathVariable UUID id) {
        String to = SecurityUtils.requireUser().email();
        campaigns.sendTest(id, to);
        return Map.of("sentTo", to);
    }

    @PostMapping("/{id}/send")
    @PreAuthorize("@tenantAccess.can('MARKETING_WRITE')")
    Campaigns.Campaign send(@PathVariable UUID tenantId, @PathVariable UUID id, @RequestBody SendRequest request) {
        return campaigns.send(id, request.version());
    }

    @PostMapping("/{id}/cancel")
    @PreAuthorize("@tenantAccess.can('MARKETING_WRITE')")
    Campaigns.Campaign cancel(@PathVariable UUID tenantId, @PathVariable UUID id) {
        return campaigns.cancel(id);
    }
}
