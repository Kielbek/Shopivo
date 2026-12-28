package pl.shopivo.admin;

import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.time.temporal.ChronoUnit;
import java.util.Map;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.transaction.support.TransactionTemplate;
import pl.shopivo.audit.AuditEntry;
import pl.shopivo.audit.AuditLog;
import pl.shopivo.audit.AuditLogView;
import pl.shopivo.audit.AuditRetention;
import pl.shopivo.shared.error.BusinessRuleException;
import pl.shopivo.shared.security.SecurityUtils;
import pl.shopivo.shared.tenancy.TenantContext;
import pl.shopivo.shared.web.PageResponse;
import pl.shopivo.stores.StoreEmailBranding;
import pl.shopivo.stores.StoreView;
import pl.shopivo.stores.Stores;
import pl.shopivo.tenants.TenantAdministration;
import pl.shopivo.tenants.TenantStatus;
import pl.shopivo.tenants.TenantView;
import pl.shopivo.users.PlatformRole;
import pl.shopivo.users.UserAccounts;
import pl.shopivo.users.UserStatus;
import pl.shopivo.users.UserView;

/**
 * Super-admin API. Read endpoints are available to PLATFORM_ADMIN and PLATFORM_SUPPORT (path rule in the security
 * configuration); mutations require PLATFORM_ADMIN.
 */
@RestController
@RequestMapping("/api/v1/admin")
@Tag(name = "Platform administration")
class AdminController {

    private final TenantAdministration tenants;
    private final Stores stores;
    private final UserAccounts users;
    private final AuditLog auditLog;
    private final TransactionTemplate tx;
    private final AuditRetention retention;
    private final TenantFacts facts;
    private final StoreEmailBranding storeUrls;

    AdminController(TenantAdministration tenants, Stores stores, UserAccounts users, AuditLog auditLog,
            TransactionTemplate tx, AuditRetention retention, TenantFacts facts, StoreEmailBranding storeUrls) {
        this.retention = retention;
        this.facts = facts;
        this.storeUrls = storeUrls;
        this.tenants = tenants;
        this.stores = stores;
        this.users = users;
        this.auditLog = auditLog;
        this.tx = tx;
    }

    record Overview(long users, long usersInPeriod, long stores, long activeStores, long suspendedStores,
            long storesInPeriod) {
    }

    record TenantRow(TenantView tenant, StoreView store, UserView owner) {
    }

    record SuspendRequest(@NotBlank @Size(max = 500) String reason) {
    }

    record Growth(List<LocalDate> days, List<Long> users, List<Long> stores) {
    }

    @GetMapping("/overview")
    Overview overview(@RequestParam(defaultValue = "30") int days) {
        Instant since = Instant.now().minus(Math.clamp(days, 1, 365), ChronoUnit.DAYS);
        return TenantContext.callAsSystem(() -> {
            TenantAdministration.TenantStats stats = tenants.stats(since);
            return new Overview(users.count(), users.countCreatedSince(since), stats.total(), stats.active(),
                    stats.suspended(), stats.createdSince());
        });
    }

    /** Daily registrations and new stores for the last {@code days} days (Europe/Warsaw calendar days, zero-filled). */
    @GetMapping("/stats/growth")
    Growth growth(@RequestParam(defaultValue = "30") int days) {
        int range = Math.clamp(days, 1, 365);
        ZoneId zone = ZoneId.of("Europe/Warsaw");
        LocalDate first = LocalDate.now(zone).minusDays(range - 1L);
        Instant since = first.atStartOfDay(zone).toInstant();
        return TenantContext.callAsSystem(() -> {
            Map<LocalDate, Long> users = this.users.registrationsPerDay(since);
            Map<LocalDate, Long> stores = tenants.creationsPerDay(since);
            List<LocalDate> labels = first.datesUntil(first.plusDays(range)).toList();
            return new Growth(labels, labels.stream().map(d -> users.getOrDefault(d, 0L)).toList(),
                    labels.stream().map(d -> stores.getOrDefault(d, 0L)).toList());
        });
    }

    @GetMapping("/tenants")
    PageResponse<TenantRow> tenants(@RequestParam(required = false) String q,
            @RequestParam(required = false) TenantStatus status,
            @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "25") int size) {
        return TenantContext.callAsSystem(() -> {
            Page<TenantView> result = tenants.search(q, status, PageRequest.of(Math.max(page, 0), Math.clamp(size, 1, 100)));
            Map<UUID, StoreView> storesByTenant = stores.byTenantIds(result.map(TenantView::id).getContent());
            return PageResponse.of(result, t -> new TenantRow(t, storesByTenant.get(t.id()),
                    users.findById(t.createdBy()).orElse(null)));
        });
    }

    @GetMapping("/tenants/{tenantId}")
    TenantRow tenant(@PathVariable UUID tenantId) {
        return TenantContext.callAsSystem(() -> {
            TenantView t = tenants.get(tenantId);
            return new TenantRow(t, stores.byTenantIds(java.util.List.of(tenantId)).get(tenantId),
                    users.findById(t.createdBy()).orElse(null));
        });
    }

    /** {@code storeUrl}: the storefront's address (null before the store has one). */
    record TenantDetails(TenantRow row, String storeUrl, TenantFacts.Facts facts) {
    }

    /** The store's card: the row from the list plus counts, team and domains. */
    @GetMapping("/tenants/{tenantId}/details")
    TenantDetails tenantDetails(@PathVariable UUID tenantId) {
        TenantRow row = tenant(tenantId);
        String currency = row.store() == null || row.store().defaultCurrency() == null ? "PLN" : row.store().defaultCurrency();
        return new TenantDetails(row, row.store() == null ? null : storeUrls.storeUrl(row.store()), facts.of(tenantId, currency));
    }

    @PostMapping("/tenants/{tenantId}/suspend")
    @PreAuthorize("hasRole('PLATFORM_ADMIN')")
    TenantView suspendTenant(@PathVariable UUID tenantId, @Valid @RequestBody SuspendRequest request) {
        return TenantContext.callAsSystem(() -> tenants.suspend(tenantId, request.reason().trim()));
    }

    @PostMapping("/tenants/{tenantId}/reactivate")
    @PreAuthorize("hasRole('PLATFORM_ADMIN')")
    TenantView reactivateTenant(@PathVariable UUID tenantId) {
        return TenantContext.callAsSystem(() -> tenants.reactivate(tenantId));
    }

    @GetMapping("/users")
    PageResponse<UserView> users(@RequestParam(required = false) String q,
            @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "25") int size) {
        return PageResponse.of(users.search(q, PageRequest.of(Math.max(page, 0), Math.clamp(size, 1, 100))), u -> u);
    }

    record UserDetails(UserView user, List<TenantFacts.Membership> stores) {
    }

    @GetMapping("/users/{userId}")
    UserDetails user(@PathVariable UUID userId) {
        return new UserDetails(users.getById(userId), facts.membershipsOf(userId));
    }

    @PostMapping("/users/{userId}/suspend")
    @PreAuthorize("hasRole('PLATFORM_ADMIN')")
    UserView suspendUser(@PathVariable UUID userId) {
        if (userId.equals(SecurityUtils.requireUser().id())) {
            throw new BusinessRuleException("CANNOT_SUSPEND_SELF", "Nie możesz zablokować własnego konta.");
        }
        UserView user = users.getById(userId);
        if (user.platformRole() != null) {
            throw new BusinessRuleException("CANNOT_SUSPEND_STAFF", "Nie można zablokować konta administratora platformy.");
        }
        return tx.execute(s -> {
            UserView result = users.changeStatus(userId, UserStatus.SUSPENDED);
            auditLog.record(AuditEntry.platform("admin.user.suspended", "user", userId));
            return result;
        });
    }

    @PostMapping("/users/{userId}/reactivate")
    @PreAuthorize("hasRole('PLATFORM_ADMIN')")
    UserView reactivateUser(@PathVariable UUID userId) {
        UserView user = users.getById(userId);
        if (user.status() != UserStatus.SUSPENDED) {
            throw new BusinessRuleException("INVALID_STATUS", "Można odblokować tylko zablokowane konto.");
        }
        return tx.execute(s -> {
            UserView result = users.changeStatus(userId,
                    user.emailVerified() ? UserStatus.ACTIVE : UserStatus.PENDING_VERIFICATION);
            auditLog.record(AuditEntry.platform("admin.user.reactivated", "user", userId));
            return result;
        });
    }

    record StaffRequest(@NotBlank @Size(max = 320) String email, @jakarta.validation.constraints.NotNull PlatformRole role) {
    }

    record RoleRequest(@jakarta.validation.constraints.NotNull PlatformRole role) {
    }

    /** Platform staff: administrators and support (the role takes effect on the next request; no new sign-in needed). */
    @GetMapping("/staff")
    List<UserView> staff() {
        return users.platformStaff();
    }

    /** Gives an existing, confirmed account a platform role (people first create an ordinary account themselves). */
    @PostMapping("/staff")
    @PreAuthorize("hasRole('PLATFORM_ADMIN')")
    UserView addStaff(@Valid @RequestBody StaffRequest request) {
        UserView user = users.findByEmail(request.email().trim())
                .orElseThrow(() -> new BusinessRuleException("STAFF_ACCOUNT_NOT_FOUND",
                        "Nie ma konta z tym adresem. Poproś tę osobę o założenie konta w Sklepoo i potwierdzenie adresu e-mail."));
        if (user.status() != UserStatus.ACTIVE || !user.emailVerified()) {
            throw new BusinessRuleException("STAFF_ACCOUNT_INACTIVE", "To konto nie jest aktywne albo nie ma potwierdzonego adresu e-mail.");
        }
        if (user.platformRole() != null) {
            throw new BusinessRuleException("ALREADY_STAFF", "Ta osoba jest już w zespole platformy.");
        }
        return setRole(user.id(), request.role(), "admin.staff.added");
    }

    @PutMapping("/staff/{userId}")
    @PreAuthorize("hasRole('PLATFORM_ADMIN')")
    UserView changeStaffRole(@PathVariable UUID userId, @Valid @RequestBody RoleRequest request) {
        UserView user = staffMember(userId);
        if (user.platformRole() == request.role()) return user;
        return setRole(userId, request.role(), "admin.staff.role_changed");
    }

    @org.springframework.web.bind.annotation.DeleteMapping("/staff/{userId}")
    @PreAuthorize("hasRole('PLATFORM_ADMIN')")
    UserView removeStaff(@PathVariable UUID userId) {
        staffMember(userId);
        return setRole(userId, null, "admin.staff.removed");
    }

    private UserView staffMember(UUID userId) {
        if (userId.equals(SecurityUtils.requireUser().id())) {
            throw new BusinessRuleException("CANNOT_CHANGE_OWN_ROLE", "Nie możesz zmienić własnej roli ani odebrać sobie dostępu.");
        }
        UserView user = users.getById(userId);
        if (user.platformRole() == null) {
            throw new BusinessRuleException("NOT_STAFF", "Ta osoba nie jest w zespole platformy.");
        }
        return user;
    }

    private UserView setRole(UUID userId, PlatformRole role, String action) {
        return tx.execute(s -> {
            UserView before = users.getById(userId);
            users.grantPlatformRole(userId, role);
            // Another admin may have been demoted at the same moment; never leave the platform without an active admin.
            if (before.platformRole() == PlatformRole.PLATFORM_ADMIN && role != PlatformRole.PLATFORM_ADMIN && users.activePlatformAdmins() < 1) {
                throw new BusinessRuleException("LAST_PLATFORM_ADMIN", "Na platformie musi zostać co najmniej jeden aktywny administrator.");
            }
            auditLog.record(AuditEntry.platform(action, "user", userId)
                    .with(Map.of("role", role == null ? "" : role.name(), "previous", before.platformRole() == null ? "" : before.platformRole().name())));
            return users.getById(userId);
        });
    }

    @GetMapping("/audit-logs")
    PageResponse<AuditLogView> auditLogs(@RequestParam(required = false) UUID tenantId,
            @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "50") int size) {
        return TenantContext.callAsSystem(() -> PageResponse.of(
                auditLog.allEntries(tenantId, PageRequest.of(Math.max(page, 0), Math.clamp(size, 1, 100))), v -> v));
    }

    record RetentionRequest(Integer months) {
    }

    /** How long the audit log is kept (null = without limit) and what the next nightly run would remove. */
    @GetMapping("/audit-retention")
    AuditRetention.State auditRetention() {
        return retention.state();
    }

    @PutMapping("/audit-retention")
    @PreAuthorize("hasRole('PLATFORM_ADMIN')")
    AuditRetention.State saveAuditRetention(@RequestBody RetentionRequest request) {
        return retention.save(request.months(), SecurityUtils.requireUser().id());
    }
}
