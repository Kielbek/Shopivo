package pl.shopivo.catalog.web;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.UUID;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;
import pl.shopivo.catalog.BulkEdits;
import pl.shopivo.shared.security.SecurityUtils;

/** Prices and stock of the selected products: {@code apply=false} returns the preview, {@code true} saves it. */
@RestController
class BulkEditController {

    private final BulkEdits edits;

    BulkEditController(BulkEdits edits) {
        this.edits = edits;
    }

    record PriceRequest(@NotNull @Size(min = 1, max = BulkEdits.MAX_PRODUCTS) List<UUID> ids, @Size(max = 1000) List<UUID> variantIds,
            @NotNull BulkEdits.PriceChange change, boolean apply) {
    }

    record StockRequest(@NotNull @Size(min = 1, max = BulkEdits.MAX_PRODUCTS) List<UUID> ids, @NotNull BulkEdits.StockChange change,
            boolean apply) {
    }

    @PostMapping("/api/v1/tenants/{tenantId}/products/bulk/prices")
    @PreAuthorize("@tenantAccess.can('PRODUCTS_WRITE')")
    BulkEdits.Result<BulkEdits.PriceRow> prices(@PathVariable UUID tenantId, @Valid @RequestBody PriceRequest request) {
        return edits.prices(request.ids(), request.variantIds(), request.change(), request.apply());
    }

    @org.springframework.web.bind.annotation.GetMapping("/api/v1/tenants/{tenantId}/products/{productId}/markdown")
    @PreAuthorize("@tenantAccess.can('PRODUCTS_READ')")
    List<BulkEdits.MarkdownEnd> markdown(@PathVariable UUID tenantId, @PathVariable UUID productId) {
        return edits.markdownEnds(productId);
    }

    record Ended(int variants) {
    }

    @org.springframework.web.bind.annotation.DeleteMapping("/api/v1/tenants/{tenantId}/products/{productId}/markdown")
    @PreAuthorize("@tenantAccess.can('PRODUCTS_WRITE')")
    Ended endMarkdown(@PathVariable UUID tenantId, @PathVariable UUID productId) {
        return new Ended(edits.endMarkdown(productId));
    }

    @PostMapping("/api/v1/tenants/{tenantId}/products/bulk/stock")
    @PreAuthorize("@tenantAccess.can('PRODUCTS_WRITE')")
    BulkEdits.Result<BulkEdits.StockRow> stock(@PathVariable UUID tenantId, @Valid @RequestBody StockRequest request) {
        return edits.stock(request.ids(), request.change(), request.apply(), SecurityUtils.requireUser().id());
    }
}
