package pl.shopivo.domains.web;

import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import pl.shopivo.domains.CustomDomains;
import pl.shopivo.domains.StoreDomainView;

/**
 * The store's addresses: the platform subdomain and custom domains. Adding a domain and making a custom domain primary
 * require the plan feature (checked in {@link CustomDomains}); checking, removing and going back to the platform
 * subdomain stay possible after a downgrade.
 */
@RestController
@RequestMapping("/api/v1/tenants/{tenantId}/domains")
@Tag(name = "Domains")
class DomainsController {

    private final CustomDomains customDomains;

    DomainsController(CustomDomains customDomains) {
        this.customDomains = customDomains;
    }

    record AddRequest(String hostname) {
    }

    @GetMapping
    @PreAuthorize("@tenantAccess.can('STORE_READ')")
    CustomDomains.Overview list(@PathVariable UUID tenantId) {
        return customDomains.overview();
    }

    @PostMapping
    @PreAuthorize("@tenantAccess.can('DOMAINS_MANAGE')")
    @ResponseStatus(HttpStatus.CREATED)
    StoreDomainView add(@PathVariable UUID tenantId, @RequestBody AddRequest request) {
        return customDomains.add(request.hostname());
    }

    @PostMapping("/{domainId}/check")
    @PreAuthorize("@tenantAccess.can('DOMAINS_MANAGE')")
    StoreDomainView check(@PathVariable UUID tenantId, @PathVariable UUID domainId) {
        return customDomains.check(domainId);
    }

    @PostMapping("/{domainId}/primary")
    @PreAuthorize("@tenantAccess.can('DOMAINS_MANAGE')")
    StoreDomainView primary(@PathVariable UUID tenantId, @PathVariable UUID domainId) {
        return customDomains.makePrimary(domainId);
    }

    @DeleteMapping("/{domainId}")
    @PreAuthorize("@tenantAccess.can('DOMAINS_MANAGE')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void remove(@PathVariable UUID tenantId, @PathVariable UUID domainId) {
        customDomains.remove(domainId);
    }
}
