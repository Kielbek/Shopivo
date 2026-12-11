package pl.shopivo.shared.plan;

import java.util.UUID;

/**
 * Whether a tenant's plan includes a function. Implemented by the subscriptions module (plan entitlements with
 * per-tenant overrides; a tenant without a subscription record — e.g. created before billing — has everything).
 */
public interface PlanFeatures {

    boolean enabled(UUID tenantId, PlanFeature feature);

    /** Throws HTTP 402 {@code FEATURE_NOT_IN_PLAN} when the plan lacks the function. */
    void require(UUID tenantId, PlanFeature feature);
}
