package pl.shopivo.storepayments;

import java.text.NumberFormat;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;
import pl.shopivo.orders.Orders;
import pl.shopivo.payments.GatewayException;
import pl.shopivo.payments.PaymentGatewayModels.RefundRequest;
import pl.shopivo.payments.PaymentGatewayModels.RefundResult;
import pl.shopivo.shared.error.BusinessRuleException;
import pl.shopivo.shared.persistence.UuidV7;
import pl.shopivo.shared.tenancy.TenantContext;

/**
 * Refunds of online payments from the panel, sent through the store's payment operator (where its adapter supports
 * it — today Stripe). Partial refunds add up; the amount is reserved before the operator is called, so concurrent
 * requests cannot refund more than was paid, and the refund id is the operator idempotency key.
 */
@Service
public class StoreRefunds {

    private static final Logger log = LoggerFactory.getLogger(StoreRefunds.class);

    public record RefundView(UUID id, long amountMinor, String currency, String status, String error, Instant createdAt) {
    }

    /** What the panel shows on an order: whether the operator can refund it, how much is left, past refunds. */
    public record Overview(boolean refundable, String providerName, String unavailableReason, long paidMinor, long refundedMinor, long pendingMinor,
            String currency, List<RefundView> refunds) {
    }

    private record Payment(UUID id, String providerId, long amountMinor, String currency, String providerPaymentId) {
    }

    private final StorePaymentProviders providers;
    private final Orders orders;
    private final JdbcTemplate jdbc;
    private final TransactionTemplate tx;

    StoreRefunds(StorePaymentProviders providers, Orders orders, JdbcTemplate jdbc, TransactionTemplate tx) {
        this.providers = providers;
        this.orders = orders;
        this.jdbc = jdbc;
        this.tx = tx;
    }

    public Overview overview(UUID orderId) {
        return tx.execute(s -> {
            var order = orders.get(orderId); // 404 for an order of another store
            Payment p = paid(orderId, false);
            List<RefundView> refunds = jdbc.query("""
                    select id, amount_minor, currency, status, error, created_at from order_refunds where tenant_id = ? and order_id = ?
                    order by created_at desc
                    """, (rs, i) -> new RefundView(rs.getObject(1, UUID.class), rs.getLong(2), rs.getString(3), rs.getString(4), rs.getString(5),
                    rs.getTimestamp(6).toInstant()), TenantContext.requireTenantId(), orderId);
            if (p == null) return new Overview(false, null, "Zamówienie nie ma opłaconej płatności online.", 0, 0, 0, null, refunds);
            long refunded = amount(p.id(), true);
            long pending = Math.max(0, reserved(p.id()) - refunded);
            var active = providers.active();
            String reason = order.paymentStatus() == pl.shopivo.orders.OrderModel.PaymentStatus.REFUNDED
                    ? "Płatność oznaczono jako zwróconą."
                    : active.isEmpty() || !active.get().gateway().id().equals(p.providerId())
                    ? "Płatność przyjął inny operator niż obecnie podłączony — zwróć ją w panelu tamtego operatora."
                    : !active.get().gateway().supportsRefunds() ? "Ten operator nie obsługuje zwrotów przez Sklepoo — zwróć pieniądze w jego panelu, a potem oznacz zwrot."
                    : refunded >= p.amountMinor() ? "Cała płatność została już zwrócona."
                    : refunded + pending >= p.amountMinor() ? "Czekamy na potwierdzenie operatora." : null;
            String name = active.map(a -> a.gateway().descriptor().name()).orElse(p.providerId());
            return new Overview(reason == null, name, reason, p.amountMinor(), refunded, pending, p.currency(), refunds);
        });
    }

    public Overview refund(UUID orderId, long amountMinor, UUID actor) {
        UUID tenant = TenantContext.requireTenantId();
        record Reserved(UUID refundId, Payment payment, StorePaymentProviders.Active active) {
        }
        Reserved r = tx.execute(s -> {
            jdbc.queryForList("select id from orders where id = ? and tenant_id = ? for update", UUID.class, orderId, tenant);
            var order = orders.get(orderId);
            Payment p = paid(orderId, true);
            if (order.paymentStatus() == pl.shopivo.orders.OrderModel.PaymentStatus.REFUNDED)
                throw new BusinessRuleException("ALREADY_REFUNDED", "Płatność jest już oznaczona jako zwrócona.");
            if (p == null) throw new BusinessRuleException("NO_ONLINE_PAYMENT", "Zamówienie nie ma opłaconej płatności online.");
            var active = providers.active().filter(a -> a.gateway().id().equals(p.providerId()))
                    .orElseThrow(() -> new BusinessRuleException("REFUND_UNAVAILABLE", "Płatność przyjął inny operator — zwróć ją w jego panelu."));
            if (!active.gateway().supportsRefunds()) {
                throw new BusinessRuleException("REFUND_UNAVAILABLE", "Ten operator nie obsługuje zwrotów przez Sklepoo — zwróć pieniądze w jego panelu.");
            }
            long left = p.amountMinor() - reserved(p.id());
            if (left <= 0) throw new BusinessRuleException("ALREADY_REFUNDED", "Cała kwota jest już zwrócona lub w realizacji.");
            if (amountMinor <= 0 || amountMinor > left) {
                throw new BusinessRuleException("INVALID_REFUND_AMOUNT", "Kwota zwrotu musi być większa od zera i nie większa niż " + money(left, p.currency()) + ".");
            }
            UUID id = UuidV7.generate();
            jdbc.update("""
                    insert into order_refunds (id, tenant_id, order_id, payment_id, provider_id, amount_minor, currency, created_by)
                    values (?, ?, ?, ?, ?, ?, ?, ?)
                    """, id, tenant, orderId, p.id(), p.providerId(), amountMinor, p.currency(), actor);
            return new Reserved(id, p, active);
        });
        RefundResult result;
        try {
            result = r.active().gateway().refund(r.active().context(),
                    new RefundRequest(r.payment().providerPaymentId(), amountMinor, r.payment().currency(), "shopivo-refund-" + r.refundId()));
        } catch (GatewayException | IllegalStateException e) {
            log.warn("Refund {} of order {} with {} failed: {}", r.refundId(), orderId, r.payment().providerId(), e.getMessage());
            String message = e.getMessage() == null ? "Operator odrzucił zwrot." : e.getMessage();
            tx.executeWithoutResult(s -> jdbc.update("update order_refunds set status = 'FAILED', error = ?, updated_at = now() where id = ? and tenant_id = ?",
                    message.length() > 300 ? message.substring(0, 300) : message, r.refundId(), tenant));
            throw new BusinessRuleException("REFUND_FAILED", "Zwrot się nie udał: " + message);
        }
        tx.executeWithoutResult(s -> {
            lockPayment(orderId, r.payment().id());
            jdbc.update("update order_refunds set status = ?, provider_refund_id = ?, updated_at = now() where id = ? and tenant_id = ?",
                    result.completed() ? "SUCCEEDED" : "PROCESSING", result.providerRefundId(), r.refundId(), tenant);
            if (result.completed()) recordConfirmed(orderId, r.payment(), amountMinor, actor);
        });
        return overview(orderId);
    }

    private void lockPayment(UUID orderId, UUID paymentId) {
        jdbc.queryForObject("select id from orders where id = ? and tenant_id = ? for update",
                UUID.class, orderId, TenantContext.requireTenantId());
        jdbc.queryForObject("select id from order_payments where tenant_id = ? and id = ? for update",
                UUID.class, TenantContext.requireTenantId(), paymentId);
    }

    private void recordConfirmed(UUID orderId, Payment payment, long value, UUID actor) {
        orders.recordOperatorRefund(orderId, money(value, payment.currency()), amount(payment.id(), true) >= payment.amountMinor(), actor);
    }

    /** Read the existing refund at the provider. Never send another payment instruction on refresh. */
    public Overview refresh(UUID orderId, UUID refundId, UUID actor) {
        UUID tenant = TenantContext.requireTenantId();
        record Check(Payment payment, StorePaymentProviders.Active active, String reference, long value) {}
        Check check = tx.execute(s -> {
            orders.get(orderId);
            Payment p = paid(orderId, false);
            if (p == null) return null;
            var active = providers.active().filter(a -> a.gateway().id().equals(p.providerId()))
                    .orElseThrow(() -> new BusinessRuleException("REFUND_UNAVAILABLE", "Sprawdź zwrot u poprzedniego operatora."));
            return jdbc.query("""
                    select provider_refund_id, amount_minor from order_refunds
                    where tenant_id = ? and payment_id = ? and order_id = ? and id = ?
                      and status = 'PROCESSING' and provider_refund_id is not null
                    """, (rs, i) -> new Check(p, active, rs.getString(1), rs.getLong(2)),
                    tenant, p.id(), orderId, refundId).stream().findFirst().orElse(null);
        });
        if (check == null) return overview(orderId);
        pl.shopivo.payments.PaymentGateway.RefundState state;
        try {
            state = check.active().gateway().refundState(check.active().context(), check.reference());
        } catch (GatewayException | IllegalStateException e) {
            throw new BusinessRuleException("REFUND_CHECK_FAILED", "Nie udało się potwierdzić zwrotu. Sprawdź ponownie później.");
        }
        if (state != pl.shopivo.payments.PaymentGateway.RefundState.PROCESSING) {
            tx.executeWithoutResult(s -> {
                lockPayment(orderId, check.payment().id());
                boolean success = state == pl.shopivo.payments.PaymentGateway.RefundState.SUCCEEDED;
                int changed = jdbc.update("""
                        update order_refunds set status = ?, error = ?, updated_at = now()
                        where id = ? and tenant_id = ? and status = 'PROCESSING'
                        """, state.name(), success ? null : "Operator nie zrealizował zwrotu.", refundId, tenant);
                if (success && changed == 1) recordConfirmed(orderId, check.payment(), check.value(), actor);
            });
        }
        return overview(orderId);
    }

    private Payment paid(UUID orderId, boolean lock) {
        return jdbc.query("""
                select id, provider_id, amount_minor, currency, provider_payment_id from order_payments
                where tenant_id = ? and order_id = ? and status = 'PAID' order by paid_at desc limit 1
                """ + (lock ? " for update" : ""), (rs, i) -> new Payment(rs.getObject(1, UUID.class), rs.getString(2), rs.getLong(3), rs.getString(4),
                rs.getString(5)), TenantContext.requireTenantId(), orderId).stream().findFirst().orElse(null);
    }

    /** Refunded or being refunded (failed attempts do not count). */
    private long reserved(UUID paymentId) {
        return amount(paymentId, false);
    }

    private long amount(UUID paymentId, boolean confirmedOnly) {
        String condition = confirmedOnly ? "status = 'SUCCEEDED'" : "status <> 'FAILED'";
        Long sum = jdbc.queryForObject("select coalesce(sum(amount_minor), 0) from order_refunds where tenant_id = ? and payment_id = ? and " + condition,
                Long.class, TenantContext.requireTenantId(), paymentId);
        return sum == null ? 0 : sum;
    }

    static String money(long minor, String currency) {
        NumberFormat f = NumberFormat.getNumberInstance(Locale.forLanguageTag("pl-PL"));
        f.setMinimumFractionDigits(2);
        f.setMaximumFractionDigits(2);
        return f.format(minor / 100.0) + ("PLN".equals(currency) ? " zł" : " " + currency);
    }
}
