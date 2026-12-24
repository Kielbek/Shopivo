package pl.shopivo.orders.web;

import java.util.Map;
import java.util.UUID;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import pl.shopivo.orders.Fulfilment;
import pl.shopivo.shared.security.SecurityUtils;

@RestController
@RequestMapping("/api/v1/tenants/{tenantId}")
class FulfilmentController {
    private final Fulfilment service;

    FulfilmentController(Fulfilment service) { this.service=service; }

    @GetMapping("/order-rules")
    @PreAuthorize("@tenantAccess.can('STORE_SETTINGS_WRITE')")
    Fulfilment.Rules rules(@PathVariable UUID tenantId) { return service.rules(); }

    @PutMapping("/order-rules")
    @PreAuthorize("@tenantAccess.can('STORE_SETTINGS_WRITE')")
    Fulfilment.Rules save(@PathVariable UUID tenantId,@RequestBody Fulfilment.Rules rules) { return service.save(rules); }

    @GetMapping("/orders/{id}/packing")
    @PreAuthorize("@tenantAccess.can('ORDERS_READ')")
    Fulfilment.Plan plan(@PathVariable UUID tenantId,@PathVariable UUID id) { return service.plan(id); }

    record Packed(long version, int parcels, Map<UUID,Integer> counts) {}
    record Tag(String tag) {}

    @PostMapping("/orders/{id}/packing")
    @PreAuthorize("@tenantAccess.can('ORDERS_WRITE')")
    Fulfilment.Plan pack(@PathVariable UUID tenantId,@PathVariable UUID id,@RequestBody Packed p) {
        return service.pack(id,p.version(),p.parcels(),p.counts(),SecurityUtils.requireUser().id());
    }

    @PutMapping("/orders/{id}/tag")
    @PreAuthorize("@tenantAccess.can('ORDERS_WRITE')")
    Fulfilment.Plan tag(@PathVariable UUID tenantId,@PathVariable UUID id,@RequestBody Tag t) {
        return service.tag(id,t.tag(),SecurityUtils.requireUser().id());
    }
}
