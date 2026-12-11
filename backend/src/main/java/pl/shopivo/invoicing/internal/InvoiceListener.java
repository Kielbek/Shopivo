package pl.shopivo.invoicing.internal;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;
import org.springframework.transaction.support.TransactionTemplate;
import pl.shopivo.invoicing.Invoicing;
import pl.shopivo.orders.OrderEvents;
import pl.shopivo.shared.plan.PlanFeature;
import pl.shopivo.shared.plan.PlanFeatures;
import pl.shopivo.shared.tenancy.TenantContext;

/**
 * Automatic invoices: after an order's payment is recorded, and when a cash-on-delivery order is completed. Runs after
 * the order's transaction commits, outside the request (Fakturownia may take a moment); a failure stays on the order.
 */
@Component
class InvoiceListener {

    private static final Logger log = LoggerFactory.getLogger(InvoiceListener.class);
    private final Invoicing invoicing;
    private final TransactionTemplate tx;
    private final PlanFeatures plan;

    InvoiceListener(Invoicing invoicing, TransactionTemplate tx, PlanFeatures plan) {
        this.invoicing = invoicing;
        this.tx = tx;
        this.plan = plan;
    }

    @Async
    @TransactionalEventListener
    void onPaid(OrderEvents.OrderPaid e) {
        run(e.tenantId(), e.orderId());
    }

    @Async
    @TransactionalEventListener
    void onCompleted(OrderEvents.OrderCompleted e) {
        run(e.tenantId(), e.orderId());
    }

    private void run(java.util.UUID tenant, java.util.UUID order) {
        if (!plan.enabled(tenant, PlanFeature.EXTERNAL_INTEGRATIONS)) return;
        try {
            TenantContext.runInTenant(tenant, () -> tx.executeWithoutResult(s -> invoicing.issueAutomatically(order)));
        } catch (RuntimeException ex) {
            log.warn("Faktura do zamówienia {} nie została wystawiona automatycznie: {}", order, ex.getClass().getSimpleName());
        }
    }
}
