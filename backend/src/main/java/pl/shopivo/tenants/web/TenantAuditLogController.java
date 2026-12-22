package pl.shopivo.tenants.web;

import io.swagger.v3.oas.annotations.tags.Tag;
import java.time.Instant;
import java.util.HashMap;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import org.springframework.data.domain.PageRequest;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import pl.shopivo.audit.AuditLog;
import pl.shopivo.audit.AuditLogView;
import pl.shopivo.shared.web.PageResponse;
import pl.shopivo.tenants.TeamMemberView;
import pl.shopivo.tenants.TenantMemberships;
import pl.shopivo.users.UserAccounts;
import pl.shopivo.users.UserView;

/**
 * The store's audit log, with who did each thing: the person's name (also of people since removed from the team) and,
 * for current team members, their profile photo version. Platform staff acting on a store are not named — the panel
 * shows them as Sklepo support.
 */
@RestController
@RequestMapping("/api/v1/tenants/{tenantId}/audit-logs")
@Tag(name = "Audit")
class TenantAuditLogController {

    record Entry(UUID id, UUID tenantId, UUID actorUserId, String actorType, String action, String targetType,
            String targetId, String ipAddress, String metadata, Instant createdAt, String actorName, Long actorAvatarVersion) {
    }

    private final AuditLog auditLog;
    private final TenantMemberships memberships;
    private final UserAccounts users;

    TenantAuditLogController(AuditLog auditLog, TenantMemberships memberships, UserAccounts users) {
        this.auditLog = auditLog;
        this.memberships = memberships;
        this.users = users;
    }

    @GetMapping
    @PreAuthorize("@tenantAccess.can('AUDIT_READ')")
    PageResponse<Entry> list(@PathVariable UUID tenantId,
            @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "50") int size) {
        var result = auditLog.tenantEntries(PageRequest.of(Math.max(page, 0), Math.clamp(size, 1, 100)));
        Map<UUID, TeamMemberView> team = new HashMap<>();
        memberships.team().forEach(m -> team.put(m.userId(), m));
        Map<UUID, String> others = new HashMap<>();
        return PageResponse.of(result, v -> entry(v, team, others));
    }

    private Entry entry(AuditLogView v, Map<UUID, TeamMemberView> team, Map<UUID, String> others) {
        String name = null;
        Long photo = null;
        if (v.actorUserId() != null && "USER".equals(v.actorType())) {
            TeamMemberView member = team.get(v.actorUserId());
            if (member != null) {
                name = member.fullName();
                photo = member.avatarVersion();
            } else {
                name = others.computeIfAbsent(v.actorUserId(),
                        id -> users.findById(id).map(UserView::fullName).filter(Objects::nonNull).orElse(""));
            }
            if (name != null && name.isBlank()) name = null;
        }
        return new Entry(v.id(), v.tenantId(), v.actorUserId(), v.actorType(), v.action(), v.targetType(), v.targetId(),
                v.ipAddress(), v.metadata(), v.createdAt(), name, photo);
    }
}
