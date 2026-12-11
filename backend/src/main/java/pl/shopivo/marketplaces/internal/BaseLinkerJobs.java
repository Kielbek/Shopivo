package pl.shopivo.marketplaces.internal;

import java.util.UUID;
import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import pl.shopivo.marketplaces.BaseLinker;
import pl.shopivo.shared.plan.PlanFeature;
import pl.shopivo.shared.plan.PlanFeatures;
import pl.shopivo.shared.tenancy.TenantContext;

/** Every store with the BaseLinker synchronisation on: marketplace sales, products, prices and stock (each store alone). */
@Component
class BaseLinkerJobs {

    private static final Logger log = LoggerFactory.getLogger(BaseLinkerJobs.class);
    private final BaseLinker baseLinker;
    private final PlanFeatures plan;

    BaseLinkerJobs(BaseLinker baseLinker, PlanFeatures plan) {
        this.baseLinker = baseLinker;
        this.plan = plan;
    }

    @Scheduled(cron = "${shopivo.baselinker.sync-cron:0 */15 * * * *}")
    @SchedulerLock(name = "baselinker.sync", lockAtMostFor = "PT14M")
    void syncAll() {
        for (UUID tenant : baseLinker.enabledStores()) {
            if (!plan.enabled(tenant, PlanFeature.EXTERNAL_INTEGRATIONS)) continue;
            try {
                TenantContext.runInTenant(tenant, baseLinker::sync);
            } catch (RuntimeException e) {
                // one store's problem does not stop the others; the store sees its own status in the panel
                log.warn("BaseLinker: synchronizacja sklepu {} nieudana: {}", tenant, e.getClass().getSimpleName());
            }
        }
    }
}
