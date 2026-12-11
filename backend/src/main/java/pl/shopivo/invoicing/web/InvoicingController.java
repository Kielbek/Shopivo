package pl.shopivo.invoicing.web;

import pl.shopivo.shared.plan.PlanFeature;
import pl.shopivo.shared.plan.RequiresPlanFeature;

import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import pl.shopivo.invoicing.Invoicing;
import pl.shopivo.shared.security.SecurityUtils;

/** Invoicing account (Fakturownia) and the invoice of an order. */
@RestController
@Tag(name = "Invoicing")
@RequiresPlanFeature(PlanFeature.EXTERNAL_INTEGRATIONS)
class InvoicingController {

    private final Invoicing invoicing;

    InvoicingController(Invoicing invoicing) {
        this.invoicing = invoicing;
    }

    /** An empty token keeps the saved one. */
    record SettingsRequest(String domain, String token, Invoicing.Mode mode, Invoicing.Scope scope, boolean sendEmail, long version) {
    }

    @GetMapping("/api/v1/tenants/{tenantId}/integrations/invoicing")
    @PreAuthorize("@tenantAccess.can('STORE_READ')")
    Invoicing.Settings get(@PathVariable UUID tenantId) {
        return invoicing.settings();
    }

    @PutMapping("/api/v1/tenants/{tenantId}/integrations/invoicing")
    @PreAuthorize("@tenantAccess.can('STORE_SETTINGS_WRITE')")
    Invoicing.Settings save(@PathVariable UUID tenantId, @RequestBody SettingsRequest r) {
        return invoicing.save(r.domain(), r.token(), r.mode() == null ? Invoicing.Mode.AUTO : r.mode(), r.scope() == null ? Invoicing.Scope.ALL : r.scope(),
                r.sendEmail(), r.version(), SecurityUtils.requireUser().id());
    }

    @DeleteMapping("/api/v1/tenants/{tenantId}/integrations/invoicing")
    @PreAuthorize("@tenantAccess.can('STORE_SETTINGS_WRITE')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void disconnect(@PathVariable UUID tenantId) {
        invoicing.disconnect(SecurityUtils.requireUser().id());
    }

    /** The order's invoice, or 204 when there is none. */
    @GetMapping("/api/v1/tenants/{tenantId}/orders/{orderId}/invoice")
    @PreAuthorize("@tenantAccess.can('ORDERS_READ')")
    ResponseEntity<Invoicing.InvoiceView> invoice(@PathVariable UUID tenantId, @PathVariable UUID orderId) {
        var v = invoicing.invoiceForOrder(orderId);
        return v == null ? ResponseEntity.noContent().build() : ResponseEntity.ok(v);
    }

    @PostMapping("/api/v1/tenants/{tenantId}/orders/{orderId}/invoice")
    @PreAuthorize("@tenantAccess.can('ORDERS_WRITE')")
    Invoicing.InvoiceView issue(@PathVariable UUID tenantId, @PathVariable UUID orderId) {
        return invoicing.issue(orderId, SecurityUtils.requireUser().id());
    }
}
