package pl.shopivo.orders.web;

import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.UUID;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import pl.shopivo.orders.OrderEdits;
import pl.shopivo.orders.OrderEdits.EditLine;
import pl.shopivo.orders.OrderModel.Address;
import pl.shopivo.orders.OrderModel.OrderView;
import pl.shopivo.shared.security.SecurityUtils;

/** Changing an order after it was placed: products, delivery address, the payment difference. */
@RestController
@RequestMapping("/api/v1/tenants/{tenantId}/orders/{id}")
@Tag(name = "Orders")
class OrderEditsController {

    private final OrderEdits edits;

    OrderEditsController(OrderEdits edits) {
        this.edits = edits;
    }

    record LinesRequest(@NotNull @Size(max = 100) List<EditLine> lines) {
    }

    record EditRequest(@NotNull @Size(max = 100) List<EditLine> lines, long version, boolean notifyCustomer) {
    }

    record AddressRequest(@NotNull Address address, long version) {
    }

    record VersionRequest(long version) {
    }

    @GetMapping("/edit")
    @PreAuthorize("@tenantAccess.can('ORDERS_READ')")
    OrderEdits.EditState state(@PathVariable UUID tenantId, @PathVariable UUID id) {
        return edits.state(id);
    }

    @PostMapping("/edit/preview")
    @PreAuthorize("@tenantAccess.can('ORDERS_WRITE')")
    OrderEdits.Preview preview(@PathVariable UUID tenantId, @PathVariable UUID id, @Valid @RequestBody LinesRequest request) {
        return edits.preview(id, request.lines());
    }

    @PostMapping("/edit")
    @PreAuthorize("@tenantAccess.can('ORDERS_WRITE')")
    OrderView apply(@PathVariable UUID tenantId, @PathVariable UUID id, @Valid @RequestBody EditRequest request) {
        return edits.apply(id, request.lines(), request.version(), request.notifyCustomer(), SecurityUtils.requireUser().id());
    }

    @PutMapping("/shipping-address")
    @PreAuthorize("@tenantAccess.can('ORDERS_WRITE')")
    OrderView address(@PathVariable UUID tenantId, @PathVariable UUID id, @Valid @RequestBody AddressRequest request) {
        return edits.changeAddress(id, request.address(), request.version(), SecurityUtils.requireUser().id());
    }

    @PostMapping("/balance/settled")
    @PreAuthorize("@tenantAccess.can('ORDERS_WRITE')")
    OrderView settle(@PathVariable UUID tenantId, @PathVariable UUID id, @RequestBody VersionRequest request) {
        return edits.settle(id, request.version(), SecurityUtils.requireUser().id());
    }
}
