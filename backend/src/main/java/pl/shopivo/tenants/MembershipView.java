package pl.shopivo.tenants;

import java.time.Instant;
import java.util.Set;
import java.util.UUID;

/**
 * A member's access to a store. {@code apiScopes} is set when the request comes with an API key: the key narrows
 * the role to these permissions (never widens it); {@code null} for the panel session.
 */
public record MembershipView(UUID id, UUID tenantId, UUID userId, StoreRole role, MembershipStatus status, Instant createdAt,
        Set<StorePermission> apiScopes) {

    public MembershipView(UUID id, UUID tenantId, UUID userId, StoreRole role, MembershipStatus status, Instant createdAt) {
        this(id, tenantId, userId, role, status, createdAt, null);
    }

    public boolean has(StorePermission permission) {
        return role.has(permission) && (apiScopes == null || apiScopes.contains(permission));
    }

    public boolean viaApiKey() {
        return apiScopes != null;
    }

    MembershipView withApiScopes(Set<StorePermission> scopes) {
        return new MembershipView(id, tenantId, userId, role, status, createdAt, Set.copyOf(scopes));
    }
}
