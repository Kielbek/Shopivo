package pl.shopivo.newsletter.internal;

import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import pl.shopivo.newsletter.Campaigns;

/**
 * Works through queued newsletter e-mails: a batch every 30 s (by default 200 → up to ~24 000 per hour), which keeps
 * the platform within the sending limits of the SMTP provider.
 */
@Component
class CampaignJobs {

    private final Campaigns campaigns;
    private final int batch;

    CampaignJobs(Campaigns campaigns, @Value("${shopivo.newsletter.batch-size:200}") int batch) {
        this.campaigns = campaigns;
        this.batch = batch;
    }

    @Scheduled(fixedDelayString = "${shopivo.newsletter.send-interval:PT30S}", initialDelayString = "PT20S")
    @SchedulerLock(name = "newsletter.send", lockAtMostFor = "PT10M")
    void send() {
        campaigns.startScheduled();
        campaigns.sendDue(batch);
    }
}
