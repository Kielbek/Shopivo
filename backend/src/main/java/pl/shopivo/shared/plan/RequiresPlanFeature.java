package pl.shopivo.shared.plan;

import java.lang.annotation.Documented;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/**
 * Marks a tenant endpoint (method or whole controller under {@code /api/v1/tenants/{tenantId}}) as part of a plan
 * function. Changes (POST/PUT/PATCH) are refused with HTTP 402 when the plan lacks it; reads stay available so the panel
 * can show what is configured, and DELETE stays available so a merchant can always switch a function off or
 * disconnect an integration after a downgrade.
 */
@Documented
@Retention(RetentionPolicy.RUNTIME)
@Target({ElementType.TYPE, ElementType.METHOD})
public @interface RequiresPlanFeature {
    PlanFeature value();
}
