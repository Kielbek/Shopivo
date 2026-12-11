package pl.shopivo.shared.plan;

/**
 * On/off functions of subscription plans (keys of {@code plan_entitlements}). Business modules gate on these without
 * depending on the subscriptions module.
 */
public enum PlanFeature {
    CUSTOM_DOMAINS("domains.custom", "Własna domena"),
    MARKETING_TOOLS("marketing.tools", "Narzędzia marketingowe"),
    EXTERNAL_INTEGRATIONS("integrations.external", "Integracje zewnętrzne"),
    ADVANCED_ANALYTICS("analytics.advanced", "Zaawansowane statystyki"),
    PRIORITY_SUPPORT("support.priority", "Priorytetowe wsparcie");

    private final String key;
    private final String label;

    PlanFeature(String key, String label) {
        this.key = key;
        this.label = label;
    }

    public String key() {
        return key;
    }

    public String label() {
        return label;
    }
}
