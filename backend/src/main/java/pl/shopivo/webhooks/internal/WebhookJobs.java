package pl.shopivo.webhooks.internal;

import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import pl.shopivo.webhooks.Webhooks;

@Component
class WebhookJobs {

    private final Webhooks webhooks;

    WebhookJobs(Webhooks webhooks) {
        this.webhooks = webhooks;
    }

    @Scheduled(fixedDelayString = "${shopivo.webhooks.delivery-delay:PT15S}", initialDelayString = "PT30S")
    @SchedulerLock(name = "webhooks.deliver", lockAtMostFor = "PT10M")
    void deliver() {
        // at most ~200 per run; the rest waits for the next run
        for (int i = 0; i < 4 && webhooks.deliverDue(50) == 50; i++) {
            // keep going while full batches come back
        }
    }

    @Scheduled(cron = "${shopivo.webhooks.purge-cron:0 40 3 * * *}", zone = "Europe/Warsaw")
    @SchedulerLock(name = "webhooks.purge", lockAtMostFor = "PT30M")
    void purge() {
        webhooks.purgeOld();
    }
}
