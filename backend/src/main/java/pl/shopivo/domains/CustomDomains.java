package pl.shopivo.domains;

import java.net.IDN;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import pl.shopivo.audit.AuditEntry;
import pl.shopivo.audit.AuditLog;
import pl.shopivo.domains.internal.CloudflareCustomHostnames;
import pl.shopivo.domains.internal.CloudflareCustomHostnames.CloudflareException;
import pl.shopivo.domains.internal.StoreDomainEntity;
import pl.shopivo.domains.internal.StoreDomainRepository;
import pl.shopivo.shared.config.ShopivoProperties;
import pl.shopivo.shared.error.BusinessRuleException;
import pl.shopivo.shared.error.ConflictException;
import pl.shopivo.shared.error.NotFoundException;
import pl.shopivo.shared.plan.PlanFeature;
import pl.shopivo.shared.plan.PlanFeatures;
import pl.shopivo.shared.tenancy.TenantContext;

/**
 * A store's own domains (ADR-007): the merchant adds e.g. {@code sklep.mojafirma.pl}, it is registered as a Cloudflare
 * for SaaS custom hostname, the merchant points a CNAME at {@link #cnameTarget()}, and once Cloudflare reports both the
 * hostname and its certificate active, the domain starts serving the store (and can become the primary address).
 * Status changes come from a background check and from the merchant's "check now". Without Cloudflare credentials the
 * feature is reported as unavailable. Every change requires the {@link PlanFeature#CUSTOM_DOMAINS} plan feature.
 *
 * <p>Calls to Cloudflare happen outside database transactions; the tenant comes from the verified request context.
 */
@Service
public class CustomDomains {

    private static final Logger log = LoggerFactory.getLogger(CustomDomains.class);
    public static final int MAX_CUSTOM_DOMAINS = 3;
    /** Repeated "check now" clicks within this gap get the stored state (package-visible for tests). */
    Duration manualCheckGap = Duration.ofSeconds(10);

    public record Overview(boolean available, String cnameTarget, int limit, List<StoreDomainView> domains) {
    }

    private final StoreDomainRepository domains;
    private final CloudflareCustomHostnames cloudflare;
    private final StoreDomains storeDomains;
    private final PlanFeatures plan;
    private final AuditLog auditLog;
    private final TransactionTemplate tx;
    private final String platformDomain;
    private final String cnameTarget;

    CustomDomains(StoreDomainRepository domains, CloudflareCustomHostnames cloudflare, StoreDomains storeDomains, PlanFeatures plan,
            AuditLog auditLog, PlatformTransactionManager transactions, ShopivoProperties properties,
            @Value("${shopivo.domains.cname-target:}") String cnameTarget) {
        this.domains = domains;
        this.cloudflare = cloudflare;
        this.storeDomains = storeDomains;
        this.plan = plan;
        this.auditLog = auditLog;
        this.tx = new TransactionTemplate(transactions);
        this.platformDomain = properties.platformDomain().toLowerCase(Locale.ROOT);
        this.cnameTarget = cnameTarget == null || cnameTarget.isBlank() ? "customers." + platformDomain : cnameTarget.trim();
    }

    public boolean available() {
        return cloudflare.configured();
    }

    public String cnameTarget() {
        return cnameTarget;
    }

    public Overview overview() {
        TenantContext.requireTenantId();
        List<StoreDomainView> all = tx.execute(s -> domains.findAllByOrderByCreatedAtAsc().stream().map(StoreDomainEntity::toView).toList());
        return new Overview(available(), cnameTarget, MAX_CUSTOM_DOMAINS, all);
    }

    /**
     * Normalises what the merchant typed ("https://Sklep.MojaFirma.pl/" → "sklep.mojafirma.pl", IDN to punycode) and
     * rejects addresses that cannot be a store's own domain.
     */
    public static String normalize(String input, String platformDomain) {
        if (input == null) throw invalid();
        String host = input.trim().toLowerCase(Locale.ROOT).replaceFirst("^[a-z]+://", "");
        int cut = indexOfAny(host, "/?#");
        if (cut >= 0) host = host.substring(0, cut);
        host = host.replaceFirst(":\\d{1,5}$", "").replaceAll("\\.$", "");
        try {
            host = IDN.toASCII(host, IDN.USE_STD3_ASCII_RULES).toLowerCase(Locale.ROOT);
        } catch (IllegalArgumentException e) {
            throw invalid();
        }
        Optional<String> valid = StoreDomains.normalizeHost(host);
        if (valid.isEmpty() || !host.contains(".")) throw invalid();
        if (host.equals(platformDomain) || host.endsWith("." + platformDomain)) {
            throw new BusinessRuleException("DOMAIN_IS_PLATFORM", "To jest adres platformy — podaj domenę, którą posiadasz, np. sklep.twojafirma.pl.");
        }
        return host;
    }

    private static int indexOfAny(String s, String chars) {
        int best = -1;
        for (char c : chars.toCharArray()) {
            int i = s.indexOf(c);
            if (i >= 0 && (best < 0 || i < best)) best = i;
        }
        return best;
    }

    private static BusinessRuleException invalid() {
        return new BusinessRuleException("INVALID_DOMAIN", "Podaj poprawną nazwę domeny, np. sklep.twojafirma.pl.");
    }

    public StoreDomainView add(String input) {
        UUID tenantId = TenantContext.requireTenantId();
        plan.require(tenantId, PlanFeature.CUSTOM_DOMAINS);
        if (!available()) {
            throw new ConflictException("DOMAINS_UNAVAILABLE", "Domeny własne nie są jeszcze dostępne na tej platformie.");
        }
        String host = normalize(input, platformDomain);
        long count = tx.execute(s -> (long) domains.findAllByType(DomainType.CUSTOM).size());
        if (count >= MAX_CUSTOM_DOMAINS) {
            throw new BusinessRuleException("DOMAIN_LIMIT", "Sklep może mieć najwyżej " + MAX_CUSTOM_DOMAINS + " domeny własne.");
        }
        // Another store (or this one) may already use the address; the lookup crosses tenants, so it runs as the system.
        if (TenantContext.callAsSystem(() -> tx.execute(s -> domains.existsByHostname(host)))) {
            throw new ConflictException("DOMAIN_TAKEN", "Ta domena jest już podłączona do sklepu na platformie.");
        }
        CloudflareCustomHostnames.Hostname registered;
        try {
            registered = cloudflare.create(host);
        } catch (CloudflareException e) {
            throw e.conflict() ? new ConflictException("DOMAIN_TAKEN", e.getMessage())
                    : new ConflictException("DOMAIN_PROVIDER_ERROR", e.getMessage());
        }
        try {
            StoreDomainView view = tx.execute(s -> {
                StoreDomainEntity entity = StoreDomainEntity.custom(host);
                entity.applyProviderState(registered.id(), registered.status(), registered.sslStatus(), registered.txtName(),
                        registered.txtValue(), registered.error());
                return domains.saveAndFlush(entity).toView();
            });
            auditLog.record(AuditEntry.tenant("store.domain.added", tenantId, "store_domain", view.id()).with(Map.of("hostname", host)));
            if (view.status() == DomainStatus.ACTIVE) storeDomains.evictCache();
            return view;
        } catch (DataIntegrityViolationException e) {
            safeDelete(registered.id());
            throw new ConflictException("DOMAIN_TAKEN", "Ta domena jest już podłączona do sklepu na platformie.");
        }
    }

    /** Asks Cloudflare for the current state right away ("Sprawdź teraz"). */
    public StoreDomainView check(UUID id) {
        TenantContext.requireTenantId();
        StoreDomainEntity entity = loadCustom(id);
        // Repeated clicks within a few seconds get the state just read instead of another call to Cloudflare.
        if (entity.getLastCheckedAt() != null && entity.getLastCheckedAt().isAfter(Instant.now().minus(manualCheckGap))) {
            return entity.toView();
        }
        return refresh(entity);
    }

    /** Makes an active custom domain (or the platform subdomain) the store's main address. */
    public StoreDomainView makePrimary(UUID id) {
        UUID tenantId = TenantContext.requireTenantId();
        StoreDomainView view = tx.execute(s -> {
            StoreDomainEntity target = domains.findById(id).orElseThrow(NotFoundException::new);
            if (target.getType() == DomainType.CUSTOM) {
                plan.require(tenantId, PlanFeature.CUSTOM_DOMAINS);
                if (target.getStatus() != DomainStatus.ACTIVE) {
                    throw new BusinessRuleException("DOMAIN_NOT_ACTIVE", "Domena musi być aktywna, zanim stanie się adresem głównym.");
                }
            }
            if (target.isPrimary()) return target.toView();
            domains.findPrimary().ifPresent(current -> {
                current.setPrimary(false);
                domains.saveAndFlush(current);
            });
            target.setPrimary(true);
            return domains.saveAndFlush(target).toView();
        });
        auditLog.record(AuditEntry.tenant("store.domain.primary", tenantId, "store_domain", id).with(Map.of("hostname", view.hostname())));
        storeDomains.evictCache();
        return view;
    }

    /** Removes a custom domain (from Cloudflare first); a primary one hands the role back to the platform subdomain. */
    public void remove(UUID id) {
        UUID tenantId = TenantContext.requireTenantId();
        StoreDomainEntity entity = loadCustom(id);
        if (entity.getProviderHostnameId() != null && available()) {
            try {
                cloudflare.delete(entity.getProviderHostnameId());
            } catch (CloudflareException e) {
                throw new ConflictException("DOMAIN_PROVIDER_ERROR", e.getMessage());
            }
        }
        tx.executeWithoutResult(s -> {
            StoreDomainEntity current = domains.findById(id).orElseThrow(NotFoundException::new);
            boolean wasPrimary = current.isPrimary();
            domains.delete(current);
            domains.flush();
            if (wasPrimary) {
                domains.findFirstByType(DomainType.PLATFORM_SUBDOMAIN).ifPresent(platform -> {
                    platform.setPrimary(true);
                    domains.saveAndFlush(platform);
                });
            }
        });
        auditLog.record(AuditEntry.tenant("store.domain.removed", tenantId, "store_domain", id).with(Map.of("hostname", entity.getHostname())));
        storeDomains.evictCache();
    }

    /** Background check of domains that are not live yet (and, rarely, of live ones). Runs as the system. */
    public int checkDue(int batch) {
        if (!available()) return 0;
        List<StoreDomainEntity> due = TenantContext.callAsSystem(() -> tx.execute(s ->
                domains.findCustomDueForCheck(Instant.now().minus(Duration.ofHours(6)), PageRequest.of(0, batch))));
        int checked = 0;
        for (StoreDomainEntity d : due) {
            try {
                TenantContext.runInTenant(d.getTenantId(), () -> refresh(d));
                checked++;
            } catch (RuntimeException e) {
                log.warn("Custom domain check failed for {}: {}", d.getId(), e.getClass().getSimpleName());
            }
        }
        return checked;
    }

    private StoreDomainView refresh(StoreDomainEntity snapshot) {
        CloudflareCustomHostnames.Hostname state;
        try {
            state = cloudflare.get(snapshot.getProviderHostnameId());
        } catch (CloudflareException e) {
            String message = e.notFound() ? "Cloudflare nie zna już tej domeny — usuń ją i dodaj ponownie." : e.getMessage();
            return tx.execute(s -> {
                StoreDomainEntity entity = domains.findById(snapshot.getId()).orElseThrow(NotFoundException::new);
                if (e.notFound()) {
                    entity.applyProviderState(entity.getProviderHostnameId(), "deleted", null, null, null, message);
                } else {
                    entity.markCheckFailed(message);
                }
                return domains.saveAndFlush(entity).toView();
            });
        }
        boolean[] changed = {false};
        StoreDomainView view = tx.execute(s -> {
            StoreDomainEntity entity = domains.findById(snapshot.getId()).orElseThrow(NotFoundException::new);
            boolean wasPrimary = entity.isPrimary();
            changed[0] = entity.applyProviderState(state.id(), state.status(), state.sslStatus(), state.txtName(), state.txtValue(), state.error());
            domains.saveAndFlush(entity);
            if (wasPrimary && !entity.isPrimary()) {
                domains.findFirstByType(DomainType.PLATFORM_SUBDOMAIN).ifPresent(platform -> {
                    platform.setPrimary(true);
                    domains.saveAndFlush(platform);
                });
            }
            return entity.toView();
        });
        if (changed[0]) {
            storeDomains.evictCache();
            auditLog.record(AuditEntry.tenant(view.status() == DomainStatus.ACTIVE ? "store.domain.activated" : "store.domain.deactivated",
                    snapshot.getTenantId(), "store_domain", view.id()).with(Map.of("hostname", view.hostname())));
        }
        return view;
    }

    private StoreDomainEntity loadCustom(UUID id) {
        return tx.execute(s -> domains.findById(id).filter(d -> d.getType() == DomainType.CUSTOM).orElseThrow(NotFoundException::new));
    }

    private void safeDelete(String providerId) {
        try {
            cloudflare.delete(providerId);
        } catch (CloudflareException e) {
            log.warn("Could not roll back Cloudflare custom hostname {}", providerId);
        }
    }
}
