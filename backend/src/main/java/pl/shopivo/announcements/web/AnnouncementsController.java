package pl.shopivo.announcements.web;

import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import pl.shopivo.announcements.Announcements;
import pl.shopivo.announcements.Announcements.Announcement;
import pl.shopivo.announcements.Announcements.Notice;
import pl.shopivo.shared.security.SecurityUtils;

@RestController
@Tag(name = "Announcements")
class AnnouncementsController {

    private final Announcements announcements;

    AnnouncementsController(Announcements announcements) {
        this.announcements = announcements;
    }

    // ------------------------------------------------------------------------------------------------ merchant panel

    @GetMapping("/api/v1/tenants/{tenantId}/announcements")
    @PreAuthorize("@tenantAccess.can('STORE_READ')")
    List<Notice> forStore(@PathVariable UUID tenantId) {
        return announcements.forStore(SecurityUtils.requireUser().id());
    }

    @PostMapping("/api/v1/tenants/{tenantId}/announcements/{id}/dismiss")
    @PreAuthorize("@tenantAccess.can('STORE_READ')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void dismiss(@PathVariable UUID tenantId, @PathVariable UUID id) {
        announcements.dismiss(id, SecurityUtils.requireUser().id());
    }

    // ------------------------------------------------------------------------------------------------ platform staff
    // Reads: PLATFORM_ADMIN and PLATFORM_SUPPORT (path rule for /api/v1/admin/**); changes: PLATFORM_ADMIN only.

    @GetMapping("/api/v1/admin/announcements")
    List<Announcement> list() {
        return announcements.adminList();
    }

    @GetMapping("/api/v1/admin/announcements/{id}")
    Announcement get(@PathVariable UUID id) {
        return announcements.adminGet(id);
    }

    @PostMapping("/api/v1/admin/announcements")
    @PreAuthorize("hasRole('PLATFORM_ADMIN')")
    @ResponseStatus(HttpStatus.CREATED)
    Announcement create(@RequestBody Announcements.Input body) {
        return announcements.create(body, SecurityUtils.requireUser().id());
    }

    @PutMapping("/api/v1/admin/announcements/{id}")
    @PreAuthorize("hasRole('PLATFORM_ADMIN')")
    Announcement update(@PathVariable UUID id, @RequestBody Announcements.Input body) {
        return announcements.update(id, body);
    }

    @PostMapping("/api/v1/admin/announcements/{id}/end")
    @PreAuthorize("hasRole('PLATFORM_ADMIN')")
    Announcement end(@PathVariable UUID id) {
        return announcements.end(id);
    }

    @DeleteMapping("/api/v1/admin/announcements/{id}")
    @PreAuthorize("hasRole('PLATFORM_ADMIN')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void delete(@PathVariable UUID id) {
        announcements.delete(id);
    }
}
