package pl.shopivo.domains;

import java.time.Instant;
import java.util.UUID;

/**
 * A store's address. For a custom domain also what Cloudflare reported: the certificate status, the TXT record that
 * proves ownership before traffic is switched (optional when the CNAME is already in place), the last problem seen.
 */
public record StoreDomainView(UUID id, String hostname, DomainType type, DomainStatus status, boolean primary, Instant createdAt,
        String sslStatus, String ownershipTxtName, String ownershipTxtValue, String lastError, Instant lastCheckedAt) {
}
