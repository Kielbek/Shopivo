package pl.shopivo.stores;

import java.util.UUID;

/** Extension point: how much of the public storefront of a tenant is served (less after the subscription expired). */
public interface StorefrontAvailabilityPolicy {

    enum Mode {
        /** Everything, including new orders. */
        OPEN,
        /**
         * No new orders (catalogue, cart, checkout, marketing sign-ups), but customers of past orders are still served:
         * their account, order status and payment of an order already placed, returns, downloads, contact, legal pages.
         */
        AFTER_SALES,
        /** Only a "store closed" page with the seller's contact details. */
        CLOSED
    }

    Mode mode(UUID tenantId);
}
