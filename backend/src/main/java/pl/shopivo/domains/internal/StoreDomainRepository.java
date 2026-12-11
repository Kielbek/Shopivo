package pl.shopivo.domains.internal;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface StoreDomainRepository extends JpaRepository<StoreDomainEntity, UUID> {

    List<StoreDomainEntity> findAllByOrderByCreatedAtAsc();

    @Query("select d from StoreDomainEntity d where d.primary = true and d.tenantId in :ids")
    List<StoreDomainEntity> findPrimaryByTenantIds(@Param("ids") java.util.Collection<UUID> tenantIds);

    @Query("select d from StoreDomainEntity d where d.hostname = :host and d.status = pl.shopivo.domains.DomainStatus.ACTIVE")
    Optional<StoreDomainEntity> findActiveByHostname(@Param("host") String hostname);

    List<StoreDomainEntity> findAllByType(pl.shopivo.domains.DomainType type);

    Optional<StoreDomainEntity> findFirstByType(pl.shopivo.domains.DomainType type);

    boolean existsByHostname(String hostname);

    @Query("select d from StoreDomainEntity d where d.primary = true")
    Optional<StoreDomainEntity> findPrimary();

    /** Custom domains due for a check (system context): not live yet, or live but not looked at for a while. */
    @Query("""
            select d from StoreDomainEntity d where d.type = pl.shopivo.domains.DomainType.CUSTOM and d.providerHostnameId is not null
              and (d.status <> pl.shopivo.domains.DomainStatus.ACTIVE or d.lastCheckedAt is null or d.lastCheckedAt < :staleBefore)
            order by d.lastCheckedAt asc nulls first""")
    List<StoreDomainEntity> findCustomDueForCheck(@Param("staleBefore") java.time.Instant staleBefore,
            org.springframework.data.domain.Pageable page);

    @Query("select d from StoreDomainEntity d where d.tenantId in :ids and d.status = pl.shopivo.domains.DomainStatus.ACTIVE")
    List<StoreDomainEntity> findActiveByTenantIds(@Param("ids") java.util.Collection<UUID> tenantIds);
}
