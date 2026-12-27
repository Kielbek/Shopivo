package pl.shopivo.savedviews.web;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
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
import pl.shopivo.savedviews.SavedViews;
import pl.shopivo.savedviews.SavedViews.ListKind;
import pl.shopivo.savedviews.SavedViews.View;
import pl.shopivo.shared.security.SecurityUtils;

/** Saved views of the orders list (orders permissions) and of the products list (products permissions). */
@RestController
@RequestMapping("/api/v1/tenants/{tenantId}")
class SavedViewsController {

    private final SavedViews views;

    SavedViewsController(SavedViews views) {
        this.views = views;
    }

    record ViewRequest(String name, @NotNull Map<String, String> filters) {
    }

    @GetMapping("/orders/views")
    @PreAuthorize("@tenantAccess.can('ORDERS_READ')")
    List<View> orderViews(@PathVariable UUID tenantId) {
        return views.list(ListKind.ORDERS);
    }

    @PostMapping("/orders/views")
    @PreAuthorize("@tenantAccess.can('ORDERS_READ')")
    @ResponseStatus(HttpStatus.CREATED)
    View createOrderView(@PathVariable UUID tenantId, @Valid @RequestBody ViewRequest r) {
        return views.create(ListKind.ORDERS, r.name(), r.filters(), SecurityUtils.requireUser().id());
    }

    @PutMapping("/orders/views/{id}")
    @PreAuthorize("@tenantAccess.can('ORDERS_READ')")
    View updateOrderView(@PathVariable UUID tenantId, @PathVariable UUID id, @Valid @RequestBody ViewRequest r) {
        return views.update(ListKind.ORDERS, id, r.name(), r.filters());
    }

    @DeleteMapping("/orders/views/{id}")
    @PreAuthorize("@tenantAccess.can('ORDERS_READ')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void deleteOrderView(@PathVariable UUID tenantId, @PathVariable UUID id) {
        views.delete(ListKind.ORDERS, id);
    }

    @GetMapping("/products/views")
    @PreAuthorize("@tenantAccess.can('PRODUCTS_READ')")
    List<View> productViews(@PathVariable UUID tenantId) {
        return views.list(ListKind.PRODUCTS);
    }

    @PostMapping("/products/views")
    @PreAuthorize("@tenantAccess.can('PRODUCTS_READ')")
    @ResponseStatus(HttpStatus.CREATED)
    View createProductView(@PathVariable UUID tenantId, @Valid @RequestBody ViewRequest r) {
        return views.create(ListKind.PRODUCTS, r.name(), r.filters(), SecurityUtils.requireUser().id());
    }

    @PutMapping("/products/views/{id}")
    @PreAuthorize("@tenantAccess.can('PRODUCTS_READ')")
    View updateProductView(@PathVariable UUID tenantId, @PathVariable UUID id, @Valid @RequestBody ViewRequest r) {
        return views.update(ListKind.PRODUCTS, id, r.name(), r.filters());
    }

    @DeleteMapping("/products/views/{id}")
    @PreAuthorize("@tenantAccess.can('PRODUCTS_READ')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void deleteProductView(@PathVariable UUID tenantId, @PathVariable UUID id) {
        views.delete(ListKind.PRODUCTS, id);
    }
}
