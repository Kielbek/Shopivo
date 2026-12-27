package pl.shopivo.orders.internal;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;
import pl.shopivo.orders.GiftCards;
import pl.shopivo.orders.OrderEvents;
import pl.shopivo.shared.tenancy.TenantContext;

/** Gift cards bought in the store are issued and e-mailed once the order's payment has been recorded (after it commits). */
@Component
class IssueGiftCardsAfterPayment {

    private static final Logger log = LoggerFactory.getLogger(IssueGiftCardsAfterPayment.class);
    private final GiftCards giftCards;

    IssueGiftCardsAfterPayment(GiftCards giftCards) {
        this.giftCards = giftCards;
    }

    @Async
    @TransactionalEventListener
    void onPaid(OrderEvents.OrderPaid e) {
        try {
            TenantContext.runInTenant(e.tenantId(), () -> giftCards.issueForPaidOrder(e.orderId()));
        } catch (RuntimeException ex) {
            // no customer data in the log; the order has no "cards issued" entry, so the merchant sees it
            log.warn("Gift cards not issued for a paid order: {}", ex.getClass().getSimpleName());
        }
    }
}
