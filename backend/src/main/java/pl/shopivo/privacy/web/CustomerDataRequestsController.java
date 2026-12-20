package pl.shopivo.privacy.web;

import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import pl.shopivo.privacy.CustomerDataRequests;

/** A store answering its customer's GDPR request: a copy of the data, or erasure. Personal data: write permission, audited. */
@RestController
@RequestMapping("/api/v1/tenants/{tenantId}/customers/{customerId}/privacy")
@Tag(name = "Customers")
class CustomerDataRequestsController {

    private final CustomerDataRequests requests;

    CustomerDataRequestsController(CustomerDataRequests requests) {
        this.requests = requests;
    }

    record EraseRequest(@Size(max = 320) String email) {
    }

    @GetMapping("/export")
    @PreAuthorize("@tenantAccess.can('CUSTOMERS_WRITE')")
    ResponseEntity<Map<String, Object>> export(@PathVariable UUID tenantId, @PathVariable UUID customerId) {
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION,
                        ContentDisposition.attachment().filename("dane-klienta-" + LocalDate.now() + ".json").build().toString())
                .contentType(MediaType.APPLICATION_JSON)
                .body(requests.export(customerId));
    }

    @PostMapping("/erase")
    @PreAuthorize("@tenantAccess.can('CUSTOMERS_WRITE')")
    CustomerDataRequests.Erasure erase(@PathVariable UUID tenantId, @PathVariable UUID customerId, @RequestBody EraseRequest request) {
        return requests.erase(customerId, request.email());
    }
}
