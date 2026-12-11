package pl.shopivo.marketplaces.internal;

import java.util.UUID;
import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import pl.shopivo.marketplaces.Allegro;
import pl.shopivo.shared.plan.PlanFeature;
import pl.shopivo.shared.plan.PlanFeatures;
import pl.shopivo.shared.tenancy.TenantContext;

/** Every store connected to Allegro with the synchronisation on: sales off the stock, prices and stock to the offers. */
@Component
class AllegroJobs {

    private static final Logger log = LoggerFactory.getLogger(AllegroJobs.class);
    private final Allegro allegro;
    private final AllegroClient api;
    private final PlanFeatures plan;

    AllegroJobs(Allegro allegro, AllegroClient api, PlanFeatures plan) {
        this.allegro = allegro;
        this.api = api;
        this.plan = plan;
    }

    @Scheduled(cron = "${shopivo.allegro.sync-cron:0 */15 * * * *}")
    @SchedulerLock(name = "allegro.sync", lockAtMostFor = "PT14M")
    void syncAll() {
        if (!api.configured()) return;
        for (UUID tenant : allegro.enabledStores()) {
            if (!plan.enabled(tenant, PlanFeature.EXTERNAL_INTEGRATIONS)) continue;
            try {
                TenantContext.runInTenant(tenant, allegro::sync);
            } catch (RuntimeException e) {
                log.warn("Allegro: synchronizacja sklepu {} nieudana: {}", tenant, e.getClass().getSimpleName());
            }
        }
    }
}
