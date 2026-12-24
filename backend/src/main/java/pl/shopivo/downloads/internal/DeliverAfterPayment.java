package pl.shopivo.downloads.internal;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;
import pl.shopivo.downloads.DigitalFiles;
import pl.shopivo.orders.OrderEvents;
import pl.shopivo.shared.tenancy.TenantContext;

/** Sends the download links once the order's payment has been recorded (after its transaction commits). */
@Component
class DeliverAfterPayment {

    private static final Logger log = LoggerFactory.getLogger(DeliverAfterPayment.class);
    private final DigitalFiles files;

    DeliverAfterPayment(DigitalFiles files) {
        this.files = files;
    }

    /** A digital product added to an already paid order: its link goes out like after payment (once per order). */
    @Async
    @TransactionalEventListener
    void onEdited(OrderEvents.OrderEdited e) {
        try {
            TenantContext.runInTenant(e.tenantId(), () -> files.deliverAfterPayment(e.orderId()));
        } catch (RuntimeException ex) {
            log.warn("Download links not sent for an edited order: {}", ex.getClass().getSimpleName());
        }
    }

    @Async
    @TransactionalEventListener
    void onPaid(OrderEvents.OrderPaid e) {
        try {
            TenantContext.runInTenant(e.tenantId(), () -> files.deliverAfterPayment(e.orderId()));
        } catch (RuntimeException ex) {
            // the merchant can send the link from the order; no customer data in the log
            log.warn("Download links not sent for an order: {}", ex.getClass().getSimpleName());
        }
    }
}
