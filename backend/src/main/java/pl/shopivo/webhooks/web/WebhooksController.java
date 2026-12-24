package pl.shopivo.webhooks.web;

import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.List;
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
import pl.shopivo.shared.security.SecurityUtils;
import pl.shopivo.webhooks.Webhooks;

/** Webhook settings of a store — panel only (an API key cannot reach these addresses). */
@RestController
@RequestMapping("/api/v1/tenants/{tenantId}/webhooks")
@Tag(name = "Webhooks")
class WebhooksController {

    private final Webhooks webhooks;

    WebhooksController(Webhooks webhooks) {
        this.webhooks = webhooks;
    }

    record EndpointRequest(String url, String description, List<String> events, Boolean enabled) {
    }

    @GetMapping
    @PreAuthorize("@tenantAccess.can('INTEGRATIONS_MANAGE')")
    List<Webhooks.Endpoint> list(@PathVariable UUID tenantId) {
        return webhooks.list();
    }

    @GetMapping("/events")
    @PreAuthorize("@tenantAccess.can('INTEGRATIONS_MANAGE')")
    List<Webhooks.EventType> events(@PathVariable UUID tenantId) {
        return webhooks.eventTypes();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@tenantAccess.can('INTEGRATIONS_MANAGE')")
    Webhooks.EndpointWithSecret create(@PathVariable UUID tenantId, @RequestBody EndpointRequest body) {
        return webhooks.create(body.url(), body.description(), body.events(), SecurityUtils.requireUser().id());
    }

    @PutMapping("/{id}")
    @PreAuthorize("@tenantAccess.can('INTEGRATIONS_MANAGE')")
    Webhooks.Endpoint update(@PathVariable UUID tenantId, @PathVariable UUID id, @RequestBody EndpointRequest body) {
        return webhooks.update(id, body.url(), body.description(), body.events(), body.enabled() == null || body.enabled());
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("@tenantAccess.can('INTEGRATIONS_MANAGE')")
    void delete(@PathVariable UUID tenantId, @PathVariable UUID id) {
        webhooks.delete(id);
    }

    @PostMapping("/{id}/rotate-secret")
    @PreAuthorize("@tenantAccess.can('INTEGRATIONS_MANAGE')")
    Webhooks.EndpointWithSecret rotate(@PathVariable UUID tenantId, @PathVariable UUID id) {
        return webhooks.rotateSecret(id);
    }

    @PostMapping("/{id}/test")
    @PreAuthorize("@tenantAccess.can('INTEGRATIONS_MANAGE')")
    Webhooks.Delivery test(@PathVariable UUID tenantId, @PathVariable UUID id) {
        return webhooks.ping(id);
    }

    @GetMapping("/{id}/deliveries")
    @PreAuthorize("@tenantAccess.can('INTEGRATIONS_MANAGE')")
    List<Webhooks.Delivery> deliveries(@PathVariable UUID tenantId, @PathVariable UUID id) {
        return webhooks.deliveries(id);
    }

    @PostMapping("/deliveries/{deliveryId}/retry")
    @PreAuthorize("@tenantAccess.can('INTEGRATIONS_MANAGE')")
    Webhooks.Delivery retry(@PathVariable UUID tenantId, @PathVariable UUID deliveryId) {
        return webhooks.retry(deliveryId);
    }
}
