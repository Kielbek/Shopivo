package pl.shopivo.stockalerts.internal;

import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import pl.shopivo.stockalerts.StockAlerts;

/** Back-in-stock e-mails every few minutes, and the daily clean-up of old requests. */
@Component
class StockAlertJobs {

    private final StockAlerts alerts;

    StockAlertJobs(StockAlerts alerts) {
        this.alerts = alerts;
    }

    @Scheduled(cron = "${shopivo.stock-alerts.cron:30 */5 * * * *}")
    @SchedulerLock(name = "stock.alerts", lockAtMostFor = "PT4M")
    void send() {
        alerts.notifyDue(500);
    }

    @Scheduled(cron = "${shopivo.stock-alerts.purge-cron:0 40 3 * * *}")
    @SchedulerLock(name = "stock.alerts.purge", lockAtMostFor = "PT20M")
    void purge() {
        alerts.purge();
    }
}
