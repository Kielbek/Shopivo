package pl.shopivo.orders.web;

import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.UUID;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import pl.shopivo.orders.OrderNumbering;

/** Ustawienia → Sklep i zakupy → Koszyk i zamówienie: the number of the next order. */
@RestController
@RequestMapping("/api/v1/tenants/{tenantId}/order-numbering")
@Tag(name = "Orders")
class OrderNumberingController {

    record NextNumber(long nextNumber) {
    }

    private final OrderNumbering numbering;

    OrderNumberingController(OrderNumbering numbering) {
        this.numbering = numbering;
    }

    @GetMapping
    @PreAuthorize("@tenantAccess.can('STORE_READ')")
    OrderNumbering.View get(@PathVariable UUID tenantId) {
        return numbering.current();
    }

    @PutMapping
    @PreAuthorize("@tenantAccess.can('STORE_SETTINGS_WRITE')")
    OrderNumbering.View set(@PathVariable UUID tenantId, @RequestBody NextNumber body) {
        return numbering.setNext(body.nextNumber());
    }
}
