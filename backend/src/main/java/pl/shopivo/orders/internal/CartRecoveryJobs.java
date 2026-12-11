package pl.shopivo.orders.internal;

import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import pl.shopivo.orders.CartRecovery;

/** Abandoned cart reminders of every store that has them switched on. */
@Component
class CartRecoveryJobs {

    private final CartRecovery recovery;

    CartRecoveryJobs(CartRecovery recovery) {
        this.recovery = recovery;
    }

    @Scheduled(cron = "${shopivo.cart-recovery.cron:0 */10 * * * *}")
    @SchedulerLock(name = "cart.recovery", lockAtMostFor = "PT9M")
    void remind() {
        recovery.remindDue(300);
    }
}
