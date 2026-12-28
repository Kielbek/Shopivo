package pl.shopivo.helpdesk.web;

import io.swagger.v3.oas.annotations.tags.Tag;
import java.time.Duration;
import java.util.Map;
import java.util.UUID;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import pl.shopivo.shared.ratelimit.RateLimiter;
import pl.shopivo.shared.security.SecurityUtils;
import pl.shopivo.shared.web.PageResponse;
import pl.shopivo.helpdesk.SupportTickets;
import pl.shopivo.helpdesk.SupportTickets.Status;
import pl.shopivo.helpdesk.SupportTickets.Summary;
import pl.shopivo.helpdesk.SupportTickets.Ticket;

@RestController
@Tag(name = "Support")
class SupportController {

    private final SupportTickets tickets;
    private final RateLimiter rateLimiter;

    SupportController(SupportTickets tickets, RateLimiter rateLimiter) {
        this.tickets = tickets;
        this.rateLimiter = rateLimiter;
    }

    record MessageRequest(String body) {
    }

    record ClosedRequest(boolean closed) {
    }

    // ------------------------------------------------------------------------------------------------ merchant panel

    @GetMapping("/api/v1/tenants/{tenantId}/support-tickets")
    @PreAuthorize("@tenantAccess.can('STORE_READ')")
    PageResponse<Summary> list(@PathVariable UUID tenantId, @RequestParam(required = false) Status status,
            @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "25") int size) {
        return PageResponse.of(tickets.listForStore(status, Math.max(page, 0), Math.clamp(size, 1, 100)), t -> t);
    }

    @PostMapping("/api/v1/tenants/{tenantId}/support-tickets")
    @PreAuthorize("@tenantAccess.can('STORE_READ')")
    Ticket create(@PathVariable UUID tenantId, @RequestBody SupportTickets.NewTicket body) {
        UUID user = SecurityUtils.requireUser().id();
        rateLimiter.consume("support-ticket:" + user, 10, Duration.ofHours(1));
        return tickets.create(body, user);
    }

    @GetMapping("/api/v1/tenants/{tenantId}/support-tickets/{id}")
    @PreAuthorize("@tenantAccess.can('STORE_READ')")
    Ticket get(@PathVariable UUID tenantId, @PathVariable UUID id) {
        return tickets.getForStore(id);
    }

    @PostMapping("/api/v1/tenants/{tenantId}/support-tickets/{id}/messages")
    @PreAuthorize("@tenantAccess.can('STORE_READ')")
    Ticket reply(@PathVariable UUID tenantId, @PathVariable UUID id, @RequestBody MessageRequest body) {
        UUID user = SecurityUtils.requireUser().id();
        rateLimiter.consume("support-reply:" + user, 60, Duration.ofHours(1));
        return tickets.replyFromStore(id, body.body(), user);
    }

    @PostMapping("/api/v1/tenants/{tenantId}/support-tickets/{id}/close")
    @PreAuthorize("@tenantAccess.can('STORE_READ')")
    Ticket close(@PathVariable UUID tenantId, @PathVariable UUID id) {
        return tickets.closeByStore(id);
    }

    // ------------------------------------------------------------------------------------------------ platform staff

    record AdminList(Map<Status, Long> counts, PageResponse<Summary> page) {
    }

    @GetMapping("/api/v1/admin/support-tickets")
    AdminList adminList(@RequestParam(required = false) Status status, @RequestParam(required = false) String q,
            @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "25") int size) {
        return new AdminList(tickets.adminCounts(),
                PageResponse.of(tickets.adminList(status, q, Math.max(page, 0), Math.clamp(size, 1, 100)), t -> t));
    }

    record AdminSummary(long open) {
    }

    /** For the admin navigation badge: tickets waiting for staff. */
    @GetMapping("/api/v1/admin/support-tickets/summary")
    AdminSummary adminSummary() {
        return new AdminSummary(tickets.adminCounts().get(Status.OPEN));
    }

    @GetMapping("/api/v1/admin/support-tickets/{id}")
    Ticket adminGet(@PathVariable UUID id) {
        return tickets.adminGet(id);
    }

    @PostMapping("/api/v1/admin/support-tickets/{id}/messages")
    @PreAuthorize("hasAnyRole('PLATFORM_ADMIN', 'PLATFORM_SUPPORT')")
    Ticket staffReply(@PathVariable UUID id, @RequestBody MessageRequest body) {
        return tickets.staffReply(id, body.body(), SecurityUtils.requireUser().id());
    }

    @PutMapping("/api/v1/admin/support-tickets/{id}/closed")
    @PreAuthorize("hasAnyRole('PLATFORM_ADMIN', 'PLATFORM_SUPPORT')")
    Ticket staffClose(@PathVariable UUID id, @RequestBody ClosedRequest body) {
        return tickets.staffSetClosed(id, body.closed());
    }
}
