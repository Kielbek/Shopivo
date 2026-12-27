package pl.shopivo.maintenance;

import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;
import pl.shopivo.shared.security.SecurityUtils;

@RestController
@Tag(name = "Platform administration")
class MaintenanceController {

    private final Maintenance maintenance;

    MaintenanceController(Maintenance maintenance) {
        this.maintenance = maintenance;
    }

    /** Public: what the panel and the stores show. Only the notice — no one who changed it. */
    record Notice(boolean enabled, String message, Instant until) {
    }

    @GetMapping("/api/v1/maintenance")
    ResponseEntity<Notice> notice() {
        Maintenance.State s = maintenance.state();
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(new Notice(s.enabled(), s.enabled() ? s.message() : null, s.enabled() ? s.until() : null));
    }

    @GetMapping("/api/v1/admin/maintenance")
    Maintenance.State state() {
        return maintenance.state();
    }

    record SaveRequest(boolean enabled, @Size(max = 300) String message, Instant until) {
    }

    @PutMapping("/api/v1/admin/maintenance")
    @PreAuthorize("hasRole('PLATFORM_ADMIN')")
    Maintenance.State save(@Valid @RequestBody SaveRequest request) {
        return maintenance.save(request.enabled(), request.message(), request.until(), SecurityUtils.requireUser().id());
    }
}
