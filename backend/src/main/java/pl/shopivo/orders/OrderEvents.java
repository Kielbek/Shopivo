package pl.shopivo.orders;

import java.util.UUID;

/** Published inside the transaction; e-mails are sent after commit. */
public final class OrderEvents {

    private OrderEvents() {
    }

    public record OrderPlaced(UUID tenantId, UUID orderId) {
    }

    public record OrderShipped(UUID tenantId, UUID orderId) {
    }

    /** The order's payment arrived (online notification or marked by the merchant). */
    public record OrderPaid(UUID tenantId, UUID orderId) {
    }

    /** The order was delivered/fulfilled (e.g. time to ask for a review). */
    public record OrderCompleted(UUID tenantId, UUID orderId) {
    }

    public record OrderCanceled(UUID tenantId, UUID orderId, boolean notifyCustomer) {
    }

    /** The merchant changed the order's products after it was placed (the customer is e-mailed when asked to). */
    public record OrderEdited(UUID tenantId, UUID orderId, long previousTotalMinor, boolean notifyCustomer) {
    }
}
