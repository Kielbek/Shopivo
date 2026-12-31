package pl.shopivo.orders;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.time.Duration;
import java.time.Instant;
import org.junit.jupiter.api.Test;
import pl.shopivo.orders.OrderModel.OrderStatus;
import pl.shopivo.orders.OrderModel.OrderView;
import pl.shopivo.orders.OrderModel.PaymentMethod;
import pl.shopivo.orders.OrderModel.PaymentStatus;
import pl.shopivo.reviews.Reviews;

class CustomerHistoryTest {
    @Test
    void olderOrdersKeepSeparateWithdrawalAndComplaintDeadlines() {
        var order = mock(OrderView.class);
        var returns = mock(Returns.class);
        when(returns.allowedKinds(order)).thenCallRealMethod();
        when(returns.withdrawalPeriod()).thenReturn(Duration.ofDays(14));
        when(order.status()).thenReturn(OrderStatus.COMPLETED);
        when(order.completedAt()).thenReturn(Instant.now().minus(Duration.ofDays(20)));
        when(order.shippedAt()).thenReturn(Instant.now().minus(Duration.ofDays(22)));
        assertThat(returns.allowedKinds(order)).containsExactly(Returns.Kind.COMPLAINT);

        when(returns.withdrawalPeriod()).thenReturn(Duration.ofDays(30));
        assertThat(returns.allowedKinds(order)).containsExactly(Returns.Kind.WITHDRAWAL, Returns.Kind.COMPLAINT);

        when(order.completedAt()).thenReturn(Instant.now().minus(Duration.ofDays(735)));
        when(order.shippedAt()).thenReturn(Instant.now().minus(Duration.ofDays(737)));
        assertThat(returns.allowedKinds(order)).isEmpty();
    }

    @Test
    void completedPurchasesRemainReviewableUnlessRefundedOrUnpaidOutsideCod() {
        var order = mock(OrderView.class);
        when(order.status()).thenReturn(OrderStatus.COMPLETED);
        when(order.paymentMethod()).thenReturn(PaymentMethod.ONLINE);
        when(order.paymentStatus()).thenReturn(PaymentStatus.PAID);
        assertThat(Reviews.isVerifiedPurchase(order)).isTrue();
        when(order.paymentStatus()).thenReturn(PaymentStatus.UNPAID);
        assertThat(Reviews.isVerifiedPurchase(order)).isFalse();
        when(order.paymentMethod()).thenReturn(PaymentMethod.COD);
        assertThat(Reviews.isVerifiedPurchase(order)).isTrue();
        when(order.paymentStatus()).thenReturn(PaymentStatus.REFUNDED);
        assertThat(Reviews.isVerifiedPurchase(order)).isFalse();
        when(order.status()).thenReturn(OrderStatus.CANCELED);
        when(order.paymentStatus()).thenReturn(PaymentStatus.PAID);
        assertThat(Reviews.isVerifiedPurchase(order)).isFalse();
    }
}
