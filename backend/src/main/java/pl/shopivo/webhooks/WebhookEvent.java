package pl.shopivo.webhooks;

import java.util.Arrays;
import java.util.Optional;

/** What a webhook can be about. The body carries ids only; details come from the API with a key. */
public enum WebhookEvent {
    ORDER_CREATED("order.created", "Nowe zamówienie"),
    ORDER_PAID("order.paid", "Zamówienie opłacone"),
    ORDER_SHIPPED("order.shipped", "Zamówienie wysłane"),
    ORDER_COMPLETED("order.completed", "Zamówienie zrealizowane"),
    ORDER_CANCELED("order.canceled", "Zamówienie anulowane"),
    ORDER_EDITED("order.edited", "Zamówienie zmienione");

    private final String type;
    private final String label;

    WebhookEvent(String type, String label) {
        this.type = type;
        this.label = label;
    }

    public String type() {
        return type;
    }

    public String label() {
        return label;
    }

    public static Optional<WebhookEvent> ofType(String type) {
        return Arrays.stream(values()).filter(e -> e.type.equals(type)).findFirst();
    }
}
