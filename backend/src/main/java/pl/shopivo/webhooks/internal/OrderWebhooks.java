package pl.shopivo.webhooks.internal;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;
import pl.shopivo.orders.OrderEvents;
import pl.shopivo.shared.tenancy.TenantContext;
import pl.shopivo.webhooks.WebhookEvent;
import pl.shopivo.webhooks.Webhooks;

/** Order events → webhook deliveries (after the order's transaction commits). The body names the order only. */
@Component
class OrderWebhooks {

    private static final Logger log = LoggerFactory.getLogger(OrderWebhooks.class);
    private final Webhooks webhooks;
    private final JdbcTemplate jdbc;

    OrderWebhooks(Webhooks webhooks, JdbcTemplate jdbc) {
        this.webhooks = webhooks;
        this.jdbc = jdbc;
    }

    @Async
    @TransactionalEventListener
    void onPlaced(OrderEvents.OrderPlaced e) {
        enqueue(e.tenantId(), e.orderId(), WebhookEvent.ORDER_CREATED);
    }

    @Async
    @TransactionalEventListener
    void onPaid(OrderEvents.OrderPaid e) {
        enqueue(e.tenantId(), e.orderId(), WebhookEvent.ORDER_PAID);
    }

    @Async
    @TransactionalEventListener
    void onShipped(OrderEvents.OrderShipped e) {
        enqueue(e.tenantId(), e.orderId(), WebhookEvent.ORDER_SHIPPED);
    }

    @Async
    @TransactionalEventListener
    void onCompleted(OrderEvents.OrderCompleted e) {
        enqueue(e.tenantId(), e.orderId(), WebhookEvent.ORDER_COMPLETED);
    }

    @Async
    @TransactionalEventListener
    void onCanceled(OrderEvents.OrderCanceled e) {
        enqueue(e.tenantId(), e.orderId(), WebhookEvent.ORDER_CANCELED);
    }

    @Async
    @TransactionalEventListener
    void onEdited(OrderEvents.OrderEdited e) {
        enqueue(e.tenantId(), e.orderId(), WebhookEvent.ORDER_EDITED);
    }

    private void enqueue(UUID tenant, UUID order, WebhookEvent event) {
        try {
            TenantContext.runInTenant(tenant, () -> {
                Long number = jdbc.queryForList("select number from orders where id = ? and tenant_id = ?", Long.class, order, tenant)
                        .stream().findFirst().orElse(null);
                Map<String, Object> data = new LinkedHashMap<>();
                data.put("orderId", order.toString());
                data.put("number", number);
                webhooks.enqueue(event, data);
            });
        } catch (RuntimeException ex) {
            log.warn("Webhook deliveries not queued for {}: {}", event.type(), ex.getClass().getSimpleName());
        }
    }
}
