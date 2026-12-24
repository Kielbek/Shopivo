package pl.shopivo.digests.internal;

import java.time.Instant;
import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import pl.shopivo.digests.StoreDigests;

/** Every hour: digests whose morning (7:00 in the store's time zone) has come. */
@Component
class DigestJobs {

    private final StoreDigests digests;

    DigestJobs(StoreDigests digests) {
        this.digests = digests;
    }

    @Scheduled(cron = "${shopivo.digests.cron:0 5 * * * *}")
    @SchedulerLock(name = "store.digests", lockAtMostFor = "PT50M")
    void send() {
        digests.sendDue(Instant.now());
    }
}
