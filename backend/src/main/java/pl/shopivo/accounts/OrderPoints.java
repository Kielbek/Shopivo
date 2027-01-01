package pl.shopivo.accounts;

import java.util.UUID;

/** Optional loyalty integration for an authenticated customer's order. */
public interface OrderPoints {
    Integer orderPoints(UUID accountId, UUID orderId);
}
