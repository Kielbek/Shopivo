package pl.shopivo.catalog;

import java.util.UUID;

/** Extension point: monthly AI credits of a store's plan (implemented by the subscriptions module). */
public interface AiCreditPolicy {

    /** Credits per calendar month; {@code -1} for no limit, {@code 0} when the plan has no AI. */
    long monthlyCredits(UUID tenantId);
}
