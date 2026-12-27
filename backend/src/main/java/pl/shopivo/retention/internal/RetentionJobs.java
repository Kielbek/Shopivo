package pl.shopivo.retention.internal;

import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import pl.shopivo.retention.RetentionEmails;

/** Welcome code reminders (hourly) and "we miss you" e-mails (daily, in the morning) of every store that has them on. */
@Component
class RetentionJobs {

    private final RetentionEmails emails;

    RetentionJobs(RetentionEmails emails) {
        this.emails = emails;
    }

    @Scheduled(cron = "${shopivo.retention.reminder-cron:0 15 * * * *}")
    @SchedulerLock(name = "retention.reminders", lockAtMostFor = "PT50M")
    void remind() {
        emails.remindDue(500);
    }

    @Scheduled(cron = "${shopivo.retention.winback-cron:0 30 9 * * *}", zone = "Europe/Warsaw")
    @SchedulerLock(name = "retention.winback", lockAtMostFor = "PT2H")
    void winBack() {
        emails.winBackDue(300);
    }
}
