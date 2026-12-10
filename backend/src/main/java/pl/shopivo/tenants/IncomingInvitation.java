package pl.shopivo.tenants;

import java.time.Instant;
import java.util.UUID;

/** A pending invitation addressed to the logged-in user (shown as an in-app notification). */
public record IncomingInvitation(UUID id, UUID tenantId, String storeName, StoreRole role, String roleLabel,
        String invitedByName, Instant createdAt, Instant expiresAt) {
}
