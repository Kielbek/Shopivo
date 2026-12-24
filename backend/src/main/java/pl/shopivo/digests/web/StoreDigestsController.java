package pl.shopivo.digests.web;

import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import pl.shopivo.digests.StoreDigests;
import pl.shopivo.digests.StoreDigests.Frequency;
import pl.shopivo.shared.security.SecurityUtils;

/** The signed-in member's own digest setting for this store (nobody sets it for someone else). */
@RestController
@RequestMapping("/api/v1/tenants/{tenantId}/digest")
@Tag(name = "Notifications")
class StoreDigestsController {

    private final StoreDigests digests;

    StoreDigestsController(StoreDigests digests) {
        this.digests = digests;
    }

    record FrequencyRequest(Frequency frequency) {
    }

    @GetMapping
    @PreAuthorize("@tenantAccess.can('STORE_READ')")
    StoreDigests.Setting get(@PathVariable UUID tenantId) {
        return digests.get(SecurityUtils.requireUser().id());
    }

    @PutMapping
    @PreAuthorize("@tenantAccess.can('STORE_READ')")
    StoreDigests.Setting set(@PathVariable UUID tenantId, @RequestBody FrequencyRequest request) {
        return digests.set(SecurityUtils.requireUser().id(), request.frequency());
    }

    @PostMapping("/test")
    @PreAuthorize("@tenantAccess.can('STORE_READ')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void test(@PathVariable UUID tenantId, @RequestBody FrequencyRequest request) {
        digests.sendTest(SecurityUtils.requireUser().id(), request.frequency());
    }
}
