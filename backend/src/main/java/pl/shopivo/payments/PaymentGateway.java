package pl.shopivo.payments;

import pl.shopivo.payments.PaymentGatewayModels.GatewayContext;
import pl.shopivo.payments.PaymentGatewayModels.GatewayDescriptor;
import pl.shopivo.payments.PaymentGatewayModels.InboundNotification;
import pl.shopivo.payments.PaymentGatewayModels.NotificationAck;
import pl.shopivo.payments.PaymentGatewayModels.PaymentLink;
import pl.shopivo.payments.PaymentGatewayModels.PaymentNotification;
import pl.shopivo.payments.PaymentGatewayModels.PaymentRequest;
import pl.shopivo.payments.PaymentGatewayModels.RefundRequest;
import pl.shopivo.payments.PaymentGatewayModels.RefundResult;

/**
 * Adapter for one payment operator. Stateless: credentials come with every call ({@link GatewayContext}), so the
 * same adapter serves the platform account and every merchant account.
 */
public interface PaymentGateway {

    GatewayDescriptor descriptor();

    default String id() {
        return descriptor().id();
    }

    /**
     * Whether payments in this currency can be registered. PLN only unless the operator's integration here passes the
     * currency through and settles it (a merchant's account with an operator may still need the currency enabled).
     */
    default boolean supportsCurrency(String currency) {
        return "PLN".equals(currency);
    }

    /** Registers a payment and returns the operator page the payer is redirected to. */
    PaymentLink createPayment(GatewayContext context, PaymentRequest request);

    /**
     * Verifies authenticity (signature) of a notification and — where the operator requires it — confirms the
     * transaction with the operator. Throws {@link InvalidNotificationException} for forged/invalid notifications.
     */
    PaymentNotification handleNotification(GatewayContext context, InboundNotification notification);

    NotificationAck acknowledgement();

    /**
     * Asks the operator for the current state of a payment (when its notification did not arrive: a local or sandbox
     * environment the operator cannot reach, a lost webhook). Empty when the operator has no such query here. Operators
     * that require it (Przelewy24) are confirmed here too, exactly like on a notification. Throws {@link GatewayException}.
     */
    default java.util.Optional<PaymentNotification> checkPayment(GatewayContext context, String externalId, String providerPaymentId) {
        return java.util.Optional.empty();
    }

    /** Checks credentials against the operator API. Throws {@link GatewayException} with a readable reason. */
    void testConnection(GatewayContext context);

    enum RefundState { PROCESSING, SUCCEEDED, FAILED }

    default RefundState refundState(GatewayContext context, String refundId) {
        throw new GatewayException("Sprawdź zwrot w panelu operatora.");
    }

    /** Whether refunds can be sent through this adapter (otherwise the merchant refunds in the operator's panel). */
    default boolean supportsRefunds() {
        return false;
    }

    /** Refunds (part of) a paid payment. Throws {@link GatewayException} with a readable reason. */
    default RefundResult refund(GatewayContext context, RefundRequest request) {
        throw new GatewayException("Ten operator nie obsługuje zwrotów przez Sklepoo — zwróć pieniądze w jego panelu.");
    }
}
