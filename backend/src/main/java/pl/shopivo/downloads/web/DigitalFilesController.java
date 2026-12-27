package pl.shopivo.downloads.web;

import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import java.io.IOException;
import java.io.InputStream;
import java.util.List;
import java.util.UUID;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import pl.shopivo.downloads.DigitalFiles;
import pl.shopivo.shared.tenancy.TenantContext;

/** Panel: files of a digital product and the delivery of an order's files. */
@RestController
@Tag(name = "Digital files")
class DigitalFilesController {

    private final DigitalFiles files;

    DigitalFilesController(DigitalFiles files) {
        this.files = files;
    }

    @GetMapping("/api/v1/tenants/{tenantId}/products/{productId}/files")
    @PreAuthorize("@tenantAccess.can('PRODUCTS_READ')")
    List<DigitalFiles.FileView> list(@PathVariable UUID tenantId, @PathVariable UUID productId) {
        return files.list(productId);
    }

    /** The file is the raw request body (no multipart, so large files are not limited to the image upload size). */
    @PostMapping(value = "/api/v1/tenants/{tenantId}/products/{productId}/files", consumes = "application/octet-stream")
    @PreAuthorize("@tenantAccess.can('PRODUCTS_WRITE')")
    DigitalFiles.FileView upload(@PathVariable UUID tenantId, @PathVariable UUID productId, @RequestParam String name,
            @RequestParam(required = false) String type, HttpServletRequest request) throws IOException {
        try (InputStream body = request.getInputStream()) {
            return files.upload(productId, name, type, body);
        }
    }

    @DeleteMapping("/api/v1/tenants/{tenantId}/products/{productId}/files/{fileId}")
    @PreAuthorize("@tenantAccess.can('PRODUCTS_WRITE')")
    ResponseEntity<Void> delete(@PathVariable UUID tenantId, @PathVariable UUID productId, @PathVariable UUID fileId) {
        files.delete(productId, fileId);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/api/v1/tenants/{tenantId}/orders/{orderId}/downloads")
    @PreAuthorize("@tenantAccess.can('ORDERS_READ')")
    ResponseEntity<DigitalFiles.Delivery> delivery(@PathVariable UUID tenantId, @PathVariable UUID orderId) {
        DigitalFiles.Delivery d = files.delivery(orderId);
        return d == null ? ResponseEntity.noContent().cacheControl(CacheControl.noStore()).build()
                : ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(d);
    }

    @PostMapping("/api/v1/tenants/{tenantId}/orders/{orderId}/downloads/resend")
    @PreAuthorize("@tenantAccess.can('ORDERS_WRITE')")
    DigitalFiles.Delivery resend(@PathVariable UUID tenantId, @PathVariable UUID orderId) {
        return files.resend(orderId, TenantContext.userId().orElse(null));
    }
}
