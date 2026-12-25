package pl.shopivo.orders.web;

import java.util.UUID;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import pl.shopivo.orders.DigitalDelivery;
import pl.shopivo.shared.security.SecurityUtils;

@RestController
@RequestMapping("/api/v1/tenants/{tenantId}")
class DigitalController {
    private final DigitalDelivery delivery;

    DigitalController(DigitalDelivery delivery) {this.delivery=delivery;}

    @GetMapping("/products/{id}/delivery-pdf")
    @PreAuthorize("@tenantAccess.can('PRODUCTS_WRITE')")
    boolean enabled(@PathVariable UUID tenantId,@PathVariable UUID id) {return delivery.enabled(id);}

    @PutMapping(value="/products/{id}/delivery-pdf",consumes="application/pdf")
    @PreAuthorize("@tenantAccess.can('PRODUCTS_WRITE')")
    void save(@PathVariable UUID tenantId,@PathVariable UUID id,@RequestBody byte[] file) {delivery.configure(id,file);}

    @DeleteMapping("/products/{id}/delivery-pdf")
    @PreAuthorize("@tenantAccess.can('PRODUCTS_WRITE')")
    void remove(@PathVariable UUID tenantId,@PathVariable UUID id) {delivery.configure(id,null);}

    @PostMapping("/orders/{id}/retry-files")
    @PreAuthorize("@tenantAccess.can('ORDERS_WRITE')")
    void retry(@PathVariable UUID tenantId,@PathVariable UUID id) {delivery.retry(id, SecurityUtils.requireUser().id());}
}
