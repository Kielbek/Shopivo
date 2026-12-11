package pl.shopivo.domains.internal;

import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import pl.shopivo.domains.CustomDomains;

/** Asks Cloudflare about custom domains that are waiting for DNS or a certificate (and, every few hours, live ones). */
@Component
class DomainJobs {

    private final CustomDomains customDomains;

    DomainJobs(CustomDomains customDomains) {
        this.customDomains = customDomains;
    }

    @Scheduled(cron = "${shopivo.domains.check-cron:0 */2 * * * *}")
    @SchedulerLock(name = "domains.check", lockAtMostFor = "PT5M")
    void checkCustomDomains() {
        customDomains.checkDue(100);
    }
}
