package pl.shopivo.accounts.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import org.junit.jupiter.api.Test;
import pl.shopivo.orders.OrderModel.*;

class CustomerOrderTest {
    @Test
    void keepsPickupAndDiscountSeparateFromGiftCardPayment() {
        var order = mock(OrderView.class);
        var point = new PickupPoint("fake", "KRA01M", "Punkt", "ul. Testowa 1");
        when(order.status()).thenReturn(OrderStatus.COMPLETED);
        when(order.paymentMethod()).thenReturn(PaymentMethod.ONLINE);
        when(order.paymentStatus()).thenReturn(PaymentStatus.PAID);
        when(order.pickupPoint()).thenReturn(point);
        when(order.discountCode()).thenReturn("START");
        when(order.discountMinor()).thenReturn(980L);
        when(order.giftCardMinor()).thenReturn(2000L);

        var detail = StorefrontAccountController.CustomerOrder.of(order);
        assertThat(detail.pickupPoint()).isEqualTo(point);
        assertThat(detail.discountCode()).isEqualTo("START");
        assertThat(detail.discountMinor()).isEqualTo(980);
        assertThat(detail.giftCardMinor()).isEqualTo(2000);
    }
}
