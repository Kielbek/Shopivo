package pl.shopivo.shipping;

import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;
import org.springframework.transaction.support.TransactionTemplate;
import pl.shopivo.orders.OrderEvents;
import pl.shopivo.orders.OrderModel.OrderView;
import pl.shopivo.orders.OrderModel.PaymentMethod;
import pl.shopivo.orders.Orders;
import pl.shopivo.shared.tenancy.TenantContext;

/**
 * Automatic shipments (Settings → Shipping → default parcel, "create the shipment by itself"): once an order is paid, or
 * as soon as it is placed when paid on delivery, the shipment is created at the order's carrier with the default parcel,
 * so the label is waiting when the merchant opens the order. Runs after the order's transaction commits, outside the
 * request. A carrier's refusal is kept on the order as a failed shipment (with the carrier's message) for the merchant to
 * fix and retry by hand; orders that cannot have a shipment (no carrier, carrier switched off, one already there) are left
 * alone.
 */
@Component
class AutoShipments {

    private static final Logger log = LoggerFactory.getLogger(AutoShipments.class);
    private final Shipments shipments;
    private final ShippingDefaults defaults;
    private final CarrierAccounts accounts;
    private final Orders orders;
    private final TransactionTemplate tx;

    AutoShipments(Shipments shipments, ShippingDefaults defaults, CarrierAccounts accounts, Orders orders, TransactionTemplate tx) {
        this.shipments = shipments;
        this.defaults = defaults;
        this.accounts = accounts;
        this.orders = orders;
        this.tx = tx;
    }

    @Async
    @TransactionalEventListener
    void onPaid(OrderEvents.OrderPaid e) {
        run(e.tenantId(), e.orderId(), false);
    }

    @Async
    @TransactionalEventListener
    void onPlaced(OrderEvents.OrderPlaced e) {
        run(e.tenantId(), e.orderId(), true);
    }

    void run(UUID tenant, UUID orderId, boolean placed) {
        try {
            TenantContext.runInTenant(tenant, () -> {
                ShippingDefaults.View parcel = tx.execute(s -> defaults.get());
                if (parcel == null || !parcel.autoCreate()) return;
                OrderView order = tx.execute(s -> orders.get(orderId));
                // placed: only cash on delivery is ready to ship before it is paid
                if (placed && order.paymentMethod() != PaymentMethod.COD) return;
                if (shipments.skipReason(order) != null) return;
                if (tx.execute(s -> accounts.active(order.shippingCarrier())).isEmpty()) return;
                shipments.create(orderId, parcel.input(order.pickupPoint() != null), null);
            });
        } catch (RuntimeException ex) {
            // the carrier's message is already on the order (failed shipment); no personal data in the log
            log.warn("Przesyłka do zamówienia {} nie została utworzona automatycznie: {}", orderId, ex.getClass().getSimpleName());
        }
    }
}
