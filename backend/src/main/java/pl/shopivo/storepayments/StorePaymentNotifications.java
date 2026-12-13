package pl.shopivo.storepayments;

import java.util.List;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;
import pl.shopivo.orders.Orders;
import pl.shopivo.payments.PaymentGatewayModels.InboundNotification;
import pl.shopivo.payments.PaymentGatewayModels.NotificationAck;
import pl.shopivo.payments.PaymentGatewayModels.PaymentNotification;
import pl.shopivo.payments.PaymentGatewayModels.PaymentStatus;
import pl.shopivo.shared.error.NotFoundException;
import pl.shopivo.shared.persistence.UuidV7;
import pl.shopivo.shared.tenancy.TenantContext;

/**
 * Operator notifications for store payments. The store id in the URL only selects whose credentials verify the
 * signature — a notification is trusted solely because that store's operator secret signs it. Then: amount and
 * currency must match the attempt, each event is applied once, and a payment for a canceled order is flagged for refund.
 */
@Service
public class StorePaymentNotifications {

    private static final Logger log = LoggerFactory.getLogger(StorePaymentNotifications.class);

    private final StorePaymentProviders providers;
    private final Orders orders;
    private final JdbcTemplate jdbc;
    private final TransactionTemplate tx;

    StorePaymentNotifications(StorePaymentProviders providers, Orders orders, JdbcTemplate jdbc, TransactionTemplate tx) {
        this.providers = providers;
        this.orders = orders;
        this.jdbc = jdbc;
        this.tx = tx;
    }

    record Attempt(UUID id, UUID orderId, long amount, String currency, String status) {
    }

    public NotificationAck receive(UUID tenantId, String providerId, InboundNotification inbound) {
        return TenantContext.callInTenant(tenantId, () -> {
            var active = tx.execute(s -> providers.active()).filter(a -> a.gateway().id().equals(providerId))
                    .orElseThrow(NotFoundException::new);
            // Signature check (and, for some operators, confirmation call) — outside the database transaction.
            PaymentNotification n = active.gateway().handleNotification(active.context(), inbound);
            tx.executeWithoutResult(s -> apply(tenantId, providerId, active.gateway().descriptor().name(), n));
            return active.gateway().acknowledgement();
        });
    }

    record Pending(UUID id, String providerId, String providerPaymentId) {
    }

    /** Shortest time between two checks of the same order with the operator. */
    static final java.time.Duration CHECK_EVERY = java.time.Duration.ofSeconds(4);
    private final java.util.Map<UUID, java.time.Instant> lastChecks = new java.util.concurrent.ConcurrentHashMap<>();

    /**
     * Asks the operator about the order's unfinished online payments (current store). Used when the customer comes back
     * from the operator and by the periodic check: without it an order stays unpaid whenever the operator's notification
     * cannot reach us (local or sandbox environment, a lost webhook). The answer goes through the same checks as a
     * notification (amount, currency, once per event). Never throws: a failed check leaves the order as it was.
     */
    public void reconcile(UUID orderId) {
        UUID tenant = TenantContext.requireTenantId();
        // At most one check of an order every few seconds (pages that refresh, several tabs). Only a check that runs
        // moves the window: a page polling every 2.5 s must not keep postponing the next check forever.
        java.time.Instant now = java.time.Instant.now();
        boolean[] due = {false};
        lastChecks.compute(orderId, (k, last) -> {
            if (last != null && last.isAfter(now.minus(CHECK_EVERY))) return last;
            due[0] = true;
            return now;
        });
        if (!due[0]) return;
        if (lastChecks.size() > 10_000) lastChecks.clear();
        List<Pending> pending = tx.execute(s -> jdbc.query("""
                select id, provider_id, provider_payment_id from order_payments
                where tenant_id = ? and order_id = ? and status = 'PENDING' and created_at > now() - interval '3 days'
                order by created_at desc limit 3
                """, (rs, i) -> new Pending(rs.getObject(1, UUID.class), rs.getString(2), rs.getString(3)), tenant, orderId));
        if (pending == null || pending.isEmpty()) return;
        var active = tx.execute(s -> providers.active()).orElse(null);
        if (active == null) return;
        for (Pending p : pending) {
            if (!p.providerId().equals(active.gateway().id())) continue;
            try {
                // The operator call stays outside the database transaction.
                var n = active.gateway().checkPayment(active.context(), p.id().toString(), p.providerPaymentId());
                if (n.isPresent() && n.get().status() != PaymentStatus.PENDING) {
                    tx.executeWithoutResult(s -> apply(tenant, p.providerId(), active.gateway().descriptor().name(), n.get()));
                }
            } catch (RuntimeException e) {
                log.warn("Checking payment {} with {} failed: {}", p.id(), p.providerId(), e.getMessage());
            }
        }
    }

    /** Periodic check of recent unfinished payments of all stores (a few minutes after the customer left for the operator). */
    @org.springframework.scheduling.annotation.Scheduled(cron = "${shopivo.store-payments.check-cron:30 */2 * * * *}")
    @net.javacrumbs.shedlock.spring.annotation.SchedulerLock(name = "storePayments.check", lockAtMostFor = "PT5M")
    public void reconcileRecent() {
        record Due(UUID tenantId, UUID orderId) {
        }
        List<Due> due = TenantContext.callAsSystem(() -> tx.execute(s -> jdbc.query("""
                select distinct p.tenant_id, p.order_id from order_payments p join orders o on o.id = p.order_id and o.tenant_id = p.tenant_id
                where p.status = 'PENDING' and p.provider_payment_id is not null and o.payment_status = 'UNPAID'
                  and p.created_at between now() - interval '6 hours' and now() - interval '1 minute'
                limit 200
                """, (rs, i) -> new Due(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class)))));
        if (due == null) return;
        for (Due d : due) {
            try {
                TenantContext.runInTenant(d.tenantId(), () -> reconcile(d.orderId()));
            } catch (RuntimeException e) {
                log.warn("Periodic payment check of order {} failed: {}", d.orderId(), e.getMessage());
            }
        }
    }

    private void apply(UUID tenant, String providerId, String operatorName, PaymentNotification n) {
        UUID paymentId = parse(n.externalId());
        Attempt attempt = paymentId == null ? null : jdbc.query("""
                select id, order_id, amount_minor, currency, status from order_payments where id = ? and tenant_id = ? and provider_id = ? for update
                """, (rs, i) -> new Attempt(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class), rs.getLong(3), rs.getString(4), rs.getString(5)),
                paymentId, tenant, providerId).stream().findFirst().orElse(null);
        String outcome;
        if (attempt == null) {
            outcome = "UNKNOWN_PAYMENT";
            log.warn("Store payment notification for unknown payment {} (store {}, {})", n.externalId(), tenant, providerId);
        } else if (n.status() == PaymentStatus.PAID && (attempt.amount() != n.amountMinor() || !attempt.currency().equalsIgnoreCase(n.currency()))) {
            outcome = "AMOUNT_MISMATCH";
            log.error("Store payment {}: amount mismatch (expected {} {}, notified {} {}) — not marked paid", attempt.id(), attempt.amount(),
                    attempt.currency(), n.amountMinor(), n.currency());
        } else {
            outcome = n.status().name();
        }
        int recorded = jdbc.update("""
                insert into store_payment_events (id, tenant_id, provider_id, event_key, payment_id, outcome) values (?, ?, ?, ?, ?, ?)
                on conflict (tenant_id, provider_id, event_key) do nothing
                """, UuidV7.generate(), tenant, providerId, truncate(n.eventKey(), 300), attempt == null ? null : attempt.id(), outcome);
        if (recorded == 0 || attempt == null || "AMOUNT_MISMATCH".equals(outcome)) return; // duplicate or not applicable
        switch (n.status()) {
            case PAID -> {
                if (!"PAID".equals(attempt.status())) {
                    jdbc.update("update order_payments set status = 'PAID', paid_at = now(), provider_payment_id = coalesce(provider_payment_id, ?) where id = ?",
                            truncate(n.providerPaymentId(), 200), attempt.id());
                }
                var result = orders.markPaidOnline(attempt.orderId(), operatorName, n.providerPaymentId());
                if (result == Orders.OnlinePaymentOutcome.ORDER_CANCELED) {
                    log.warn("Payment {} received for canceled order {} — the store must refund it", attempt.id(), attempt.orderId());
                }
            }
            case FAILED -> {
                if ("PENDING".equals(attempt.status())) jdbc.update("update order_payments set status = 'FAILED' where id = ?", attempt.id());
            }
            case PENDING -> {
            }
        }
    }

    private static UUID parse(String id) {
        try {
            return id == null ? null : UUID.fromString(id);
        } catch (IllegalArgumentException e) {
            return null;
        }
    }

    private static String truncate(String s, int max) {
        return s == null || s.length() <= max ? s : s.substring(0, max);
    }

}
