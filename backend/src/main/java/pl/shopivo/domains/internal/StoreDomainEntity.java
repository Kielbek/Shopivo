package pl.shopivo.domains.internal;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.time.Instant;
import java.util.UUID;
import org.hibernate.annotations.TenantId;
import pl.shopivo.domains.DomainStatus;
import pl.shopivo.domains.DomainType;
import pl.shopivo.domains.StoreDomainView;
import pl.shopivo.shared.persistence.BaseEntity;

@Entity
@Table(name = "store_domains")
public class StoreDomainEntity extends BaseEntity {

    @TenantId
    @Column(name = "tenant_id", nullable = false, updatable = false)
    private UUID tenantId;
    @Column(nullable = false, updatable = false)
    private String hostname;
    @Enumerated(EnumType.STRING)
    @Column(nullable = false, updatable = false)
    private DomainType type;
    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private DomainStatus status;
    @Column(name = "is_primary", nullable = false)
    private boolean primary;
    @Column(name = "verification_token")
    private String ownershipTxtValue;
    @Column(name = "ownership_txt_name")
    private String ownershipTxtName;
    @Column(name = "provider_hostname_id")
    private String providerHostnameId;
    @Column(name = "provider_status")
    private String providerStatus;
    @Column(name = "ssl_status")
    private String sslStatus;
    @Column(name = "last_error")
    private String lastError;
    @Column(name = "last_checked_at")
    private Instant lastCheckedAt;
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;
    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;
    @Version
    private long version;

    protected StoreDomainEntity() {
    }

    public static StoreDomainEntity platformSubdomain(String hostname) {
        StoreDomainEntity e = new StoreDomainEntity();
        e.hostname = hostname;
        e.type = DomainType.PLATFORM_SUBDOMAIN;
        e.status = DomainStatus.ACTIVE;
        e.primary = true;
        e.createdAt = Instant.now();
        e.updatedAt = e.createdAt;
        return e;
    }

    public static StoreDomainEntity custom(String hostname) {
        StoreDomainEntity e = new StoreDomainEntity();
        e.hostname = hostname;
        e.type = DomainType.CUSTOM;
        e.status = DomainStatus.PENDING_VERIFICATION;
        e.primary = false;
        e.createdAt = Instant.now();
        e.updatedAt = e.createdAt;
        return e;
    }

    /** Applies what the provider reported about the hostname; answers whether the domain just went live or stopped. */
    public boolean applyProviderState(String hostnameId, String providerStatus, String sslStatus, String txtName, String txtValue,
            String error) {
        DomainStatus before = status;
        this.providerHostnameId = hostnameId;
        this.providerStatus = providerStatus;
        this.sslStatus = sslStatus;
        if (txtName != null) {
            this.ownershipTxtName = txtName;
            this.ownershipTxtValue = txtValue;
        }
        this.lastError = error == null ? null : error.substring(0, Math.min(error.length(), 300));
        this.lastCheckedAt = Instant.now();
        boolean hostnameActive = "active".equals(providerStatus);
        boolean sslActive = "active".equals(sslStatus);
        if (hostnameActive && sslActive) {
            status = DomainStatus.ACTIVE;
        } else if (hostnameActive) {
            status = DomainStatus.VERIFIED;
        } else if (providerStatus != null && java.util.Set.of("blocked", "moved", "deleted").contains(providerStatus)) {
            status = DomainStatus.FAILED;
        } else {
            status = DomainStatus.PENDING_VERIFICATION;
        }
        if (status != DomainStatus.ACTIVE && primary) {
            // A primary custom domain that stopped working must not keep the store's links pointing at it.
            primary = false;
        }
        return (before == DomainStatus.ACTIVE) != (status == DomainStatus.ACTIVE);
    }

    public void markCheckFailed(String error) {
        this.lastError = error;
        this.lastCheckedAt = Instant.now();
    }

    public void setPrimary(boolean primary) {
        this.primary = primary;
    }

    public boolean isPrimary() {
        return primary;
    }

    public DomainType getType() {
        return type;
    }

    public DomainStatus getStatus() {
        return status;
    }

    public String getProviderHostnameId() {
        return providerHostnameId;
    }

    public Instant getLastCheckedAt() {
        return lastCheckedAt;
    }

    @PreUpdate
    void touch() {
        updatedAt = Instant.now();
    }

    public UUID getTenantId() {
        return tenantId;
    }

    public String getHostname() {
        return hostname;
    }

    public StoreDomainView toView() {
        return new StoreDomainView(getId(), hostname, type, status, primary, createdAt, sslStatus, ownershipTxtName, ownershipTxtValue,
                lastError, lastCheckedAt);
    }
}
