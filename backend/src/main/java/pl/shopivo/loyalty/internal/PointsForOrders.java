package pl.shopivo.loyalty.internal;

import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;
import pl.shopivo.loyalty.Loyalty;
import pl.shopivo.orders.OrderEvents;
import pl.shopivo.shared.tenancy.TenantContext;

/** Points follow the order: earned when it is paid, corrected when it is edited, taken back when it is canceled. */
@Component
class PointsForOrders {

    private static final Logger log = LoggerFactory.getLogger(PointsForOrders.class);
    private final Loyalty loyalty;

    PointsForOrders(Loyalty loyalty) {
        this.loyalty = loyalty;
    }

    @Async
    @TransactionalEventListener
    void onPaid(OrderEvents.OrderPaid e) {
        sync(e.tenantId(), e.orderId());
    }

    @Async
    @TransactionalEventListener
    void onEdited(OrderEvents.OrderEdited e) {
        sync(e.tenantId(), e.orderId());
    }

    @Async
    @TransactionalEventListener
    void onCanceled(OrderEvents.OrderCanceled e) {
        sync(e.tenantId(), e.orderId());
    }

    private void sync(UUID tenant, UUID order) {
        try {
            TenantContext.runInTenant(tenant, () -> loyalty.syncOrder(order));
        } catch (RuntimeException ex) {
            // no customer data in the log; the next event of the order (or a merchant's correction) fixes the points
            log.warn("Loyalty points not synced for an order: {}", ex.getClass().getSimpleName());
        }
    }
}
