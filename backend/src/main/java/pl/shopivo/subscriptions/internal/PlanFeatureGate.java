package pl.shopivo.subscriptions.internal;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.util.UUID;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.method.HandlerMethod;
import org.springframework.web.servlet.HandlerInterceptor;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;
import pl.shopivo.shared.plan.PlanFeature;
import pl.shopivo.shared.plan.PlanFeatures;
import pl.shopivo.shared.plan.RequiresPlanFeature;
import pl.shopivo.shared.tenancy.TenantContext;
import pl.shopivo.subscriptions.EntitlementKey;
import pl.shopivo.subscriptions.Entitlements;

/**
 * Plan functions: the {@link PlanFeatures} port for business modules and the MVC interceptor behind
 * {@link RequiresPlanFeature}. The tenant comes from the tenant filter (membership already verified).
 */
@Configuration
class PlanFeatureGate implements PlanFeatures, WebMvcConfigurer {

    private final Entitlements entitlements;

    PlanFeatureGate(Entitlements entitlements) {
        this.entitlements = entitlements;
    }

    /**
     * Marketing (abandoned cart and welcome e-mails, campaigns, loyalty, discount codes) invites customers to buy:
     * off once the subscription ended and the store takes no new orders.
     */
    @Override
    public boolean enabled(UUID tenantId, PlanFeature feature) {
        if (feature == PlanFeature.MARKETING_TOOLS && !entitlements.hasFullAccess(tenantId)) return false;
        return entitlements.feature(tenantId, key(feature));
    }

    @Override
    public void require(UUID tenantId, PlanFeature feature) {
        if (feature == PlanFeature.MARKETING_TOOLS && !entitlements.hasFullAccess(tenantId)) {
            throw new pl.shopivo.shared.error.ApiException(org.springframework.http.HttpStatus.PAYMENT_REQUIRED, "SUBSCRIPTION_INACTIVE",
                    "Subskrypcja sklepu wygasła. Opłać ją, aby korzystać z narzędzi marketingu.");
        }
        entitlements.requireFeature(tenantId, key(feature));
    }

    private static EntitlementKey key(PlanFeature feature) {
        return EntitlementKey.of(feature.key()).orElseThrow(() -> new IllegalStateException("Unknown plan feature " + feature));
    }

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(new HandlerInterceptor() {
            @Override
            public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
                if (!(handler instanceof HandlerMethod method) || !changes(request.getMethod())) {
                    return true;
                }
                RequiresPlanFeature gate = method.getMethodAnnotation(RequiresPlanFeature.class);
                if (gate == null) {
                    gate = method.getBeanType().getAnnotation(RequiresPlanFeature.class);
                }
                UUID tenantId = TenantContext.tenantId().orElse(null);
                if (gate != null && tenantId != null) {
                    require(tenantId, gate.value());
                }
                return true;
            }
        }).addPathPatterns("/api/v1/tenants/**");
    }

    private static boolean changes(String httpMethod) {
        return "POST".equals(httpMethod) || "PUT".equals(httpMethod) || "PATCH".equals(httpMethod);
    }
}
