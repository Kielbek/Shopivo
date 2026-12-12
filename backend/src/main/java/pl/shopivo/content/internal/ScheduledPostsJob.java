package pl.shopivo.content.internal;

import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import pl.shopivo.content.Content;

/**
 * Publishes scheduled blog posts. The storefront already shows a post from its scheduled moment (to the second); this
 * job then marks it published, snapshots its revision and records the publication in the audit log.
 */
@Component
class ScheduledPostsJob {

    private final Content content;

    ScheduledPostsJob(Content content) {
        this.content = content;
    }

    @Scheduled(cron = "${shopivo.content.scheduled-posts-cron:15 * * * * *}")
    @SchedulerLock(name = "content.scheduled-posts", lockAtMostFor = "PT5M")
    void publishDue() {
        content.publishDue(200);
    }
}
