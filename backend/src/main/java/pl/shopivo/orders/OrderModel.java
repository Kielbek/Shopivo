package pl.shopivo.orders;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** Enums and read models of the orders module. Amounts in minor units, gross. */
public final class OrderModel {

    private OrderModel() {
    }

    public enum OrderStatus { NEW, PROCESSING, SHIPPED, COMPLETED, CANCELED }

    public enum PaymentStatus { UNPAID, PAID, REFUNDED }

    /** {@code GIFT_CARD}: the whole order paid with a gift card (set by the server, never chosen from the list). */
    public enum PaymentMethod { BANK_TRANSFER, COD, MANUAL, ONLINE, GIFT_CARD }

    public enum ShippingType { COURIER, PARCEL_LOCKER, POST, PICKUP, DIGITAL }

    public enum Source { STOREFRONT, PANEL }

    public record Address(String name, String company, String line1, String line2, String postalCode, String city,
            String countryCode, String phone) {
    }

    /** Invoice data (company purchase). {@code address} null = same as shipping. */
    public record Billing(boolean invoice, String companyName, String taxId, Address address) {
    }

    /** {@code countries}: where the method delivers (ISO codes, Poland by default). */
    public record ShippingMethodView(UUID id, String name, String description, ShippingType type, long priceMinor,
            Long freeFromMinor, boolean active, int position, long version, String carrier, String brand, List<String> countries) {

        public ShippingMethodView(UUID id, String name, String description, ShippingType type, long priceMinor, Long freeFromMinor,
                boolean active, int position, long version, String carrier, List<String> countries) {
            this(id, name, description, type, priceMinor, freeFromMinor, active, position, version, carrier, null, countries);
        }

        /** The same method with the logo brand of its courier (checkout). */
        public ShippingMethodView withBrand(String brand) {
            return new ShippingMethodView(id, name, description, type, priceMinor, freeFromMinor, active, position, version, carrier, brand, countries);
        }

        public boolean deliversTo(String country) {
            return countries == null || countries.isEmpty() ? "PL".equals(country) : countries.contains(country);
        }

        /** Linked to a carrier's parcel lockers: the customer picks a point at checkout. */
        @com.fasterxml.jackson.annotation.JsonProperty("requiresPickupPoint")
        public boolean requiresPickupPoint() {
            return carrier != null && type == ShippingType.PARCEL_LOCKER;
        }
    }

    /** Parcel locker / pickup point chosen at checkout. */
    public record PickupPoint(String carrier, String code, String name, String address) {
    }

    public record PaymentSettingsView(boolean bankTransferEnabled, String bankAccountHolder, String bankAccountNumber,
            String bankName, boolean codEnabled, long codFeeMinor, int unpaidCancelDays, long version) {
    }

    /** {@code productSlug}, {@code imageUrl}, {@code imageColor}: for showing the line (null when the product is no longer listed). */
    public record CartLine(UUID variantId, UUID productId, String name, String variantTitle, String sku, int quantity,
            long unitPriceMinor, Long compareAtMinor, long lineTotalMinor, boolean available, Integer availableQuantity,
            String productSlug, String imageUrl, String imageColor) {
    }

    /**
     * {@code minimumMissingMinor}: how much is missing to the store's minimum order value (null when there is no minimum or it
     * is reached); {@code maxQuantity}: the store's limit of pieces of one product (null = no limit).
     */
    /**
     * {@code giftCard}: the card typed at checkout (its balance is taken from the amount to pay); {@code giftCards}: the store
     * has cards that can be spent, so the checkout's code field also says "karta podarunkowa".
     */
    public record CartView(String currency, List<CartLine> lines, int itemCount, long subtotalMinor, boolean checkoutReady,
            CartDiscount discount, Long minimumMissingMinor, Integer maxQuantity, CartGiftCard giftCard, boolean giftCards,
            boolean requiresShipping, List<UUID> excludedVariantIds) {

        public CartView(String currency, List<CartLine> lines, int itemCount, long subtotalMinor, boolean checkoutReady,
                CartDiscount discount, Long minimumMissingMinor, Integer maxQuantity, CartGiftCard giftCard, boolean giftCards,
                boolean requiresShipping) {
            this(currency, lines, itemCount, subtotalMinor, checkoutReady, discount, minimumMissingMinor, maxQuantity,
                    giftCard, giftCards, requiresShipping, List.of());
        }

        public CartView(String currency, List<CartLine> lines, int itemCount, long subtotalMinor, boolean checkoutReady,
                CartDiscount discount, Long minimumMissingMinor, Integer maxQuantity, CartGiftCard giftCard, boolean giftCards) {
            this(currency, lines, itemCount, subtotalMinor, checkoutReady, discount, minimumMissingMinor, maxQuantity, giftCard, giftCards, !lines.isEmpty());
        }

        public CartView(String currency, List<CartLine> lines, int itemCount, long subtotalMinor, boolean checkoutReady,
                CartDiscount discount, Long minimumMissingMinor, Integer maxQuantity) {
            this(currency, lines, itemCount, subtotalMinor, checkoutReady, discount, minimumMissingMinor, maxQuantity, null, false);
        }

        public CartView(String currency, List<CartLine> lines, int itemCount, long subtotalMinor, boolean checkoutReady, CartDiscount discount) {
            this(currency, lines, itemCount, subtotalMinor, checkoutReady, discount, null, null);
        }

        public CartView(String currency, List<CartLine> lines, int itemCount, long subtotalMinor, boolean checkoutReady) {
            this(currency, lines, itemCount, subtotalMinor, checkoutReady, null);
        }
    }

    /** A gift card in the cart: last 4 characters and the balance it can pay with now, or why it cannot ({@code problem}). */
    public record CartGiftCard(String last4, long balanceMinor, String problem) {
    }

    /**
     * The discount code applied to a cart: what it gives now ({@code amountMinor} off the products, or free delivery), or
     * why it does not apply ({@code problem}; the code stays in the cart until removed or until it applies again).
     */
    public record CartDiscount(String code, String label, long amountMinor, boolean freeShipping, String problem, boolean automatic,
            String name, Long freeShippingMaxMinor) {
    }

    /** {@code imageUrl}: the product's current main photo (null when it has none or was deleted). */
    /**
     * {@code parts}: for a bundle, what one set contains (the packer multiplies by {@code quantity}); empty otherwise.
     * The bundle's current composition: it cannot change while the order still holds a reservation.
     */
    public record OrderItemView(UUID id, UUID productId, UUID variantId, String name, String variantTitle, String sku,
            int quantity, long unitPriceMinor, int vatRateBps, long lineTotalMinor, String imageUrl, List<pl.shopivo.catalog.Bundles.PackPart> parts) {
        public OrderItemView(UUID id, UUID productId, UUID variantId, String name, String variantTitle, String sku,
                int quantity, long unitPriceMinor, int vatRateBps, long lineTotalMinor, String imageUrl) {
            this(id, productId, variantId, name, variantTitle, sku, quantity, unitPriceMinor, vatRateBps, lineTotalMinor, imageUrl, List.of());
        }
    }

    public record OrderEventView(String type, String message, boolean internal, String actorName, Instant createdAt) {
    }

    public record OrderView(UUID id, long number, Source source, OrderStatus status, PaymentStatus paymentStatus,
            PaymentMethod paymentMethod, UUID customerId, String email, String phone, String firstName, String lastName,
            Address shippingAddress, Billing billing, String shippingMethodName, long shippingMinor, long paymentFeeMinor,
            long subtotalMinor, long discountMinor, long totalMinor, long taxMinor, String currency, String customerNote,
            String trackingNumber, List<OrderItemView> items, List<OrderEventView> events, Instant paidAt, Instant shippedAt,
            Instant completedAt, Instant canceledAt, String cancelReason, Instant termsAcceptedAt, UUID termsRevisionId,
            Instant createdAt, long version, PickupPoint pickupPoint, String shippingCarrier, String discountCode, String giftMessage,
            long giftFeeMinor, boolean giftWrap, long giftWrapFeeMinor, UUID giftCardId, long giftCardMinor) {

        /** What the customer pays by the order's payment method: the total less what a gift card paid. */
        public long amountDueMinor() {
            return totalMinor - giftCardMinor;
        }
    }

    public record OrderRow(UUID id, long number, OrderStatus status, PaymentStatus paymentStatus, PaymentMethod paymentMethod,
            String customerName, String email, int itemCount, long totalMinor, String currency, Instant createdAt) {
    }

    public record OrderStats(long newOrders, long processing, long unpaid, long ordersToday, long revenueTodayMinor,
            long revenue30dMinor, long orders30d, String currency, long refundDue) {
    }

    /** Public confirmation for the customer (no internal notes). */
    public record OrderConfirmation(long number, OrderStatus status, PaymentStatus paymentStatus, PaymentMethod paymentMethod,
            List<OrderItemView> items, long subtotalMinor, long shippingMinor, long paymentFeeMinor, long totalMinor,
            String currency, String shippingMethodName, PaymentSettingsView bankTransfer, Instant createdAt, PickupPoint pickupPoint,
            long discountMinor, String discountCode, long giftFeeMinor, boolean giftWrap, long giftWrapFeeMinor, long giftCardMinor) {
    }
}
