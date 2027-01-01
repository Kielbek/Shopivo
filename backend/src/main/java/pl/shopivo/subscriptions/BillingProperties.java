package pl.shopivo.subscriptions;

import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

/**
 * Subscription billing settings ({@code shopivo.billing.*}). Plans, prices and limits are data (admin panel); only
 * the lifecycle timing, tax and the cost model used for profitability estimates are configuration.
 */
@ConfigurationProperties(prefix = "shopivo.billing")
public record BillingProperties(
        /** Plan assigned to new stores for the trial period. */
        @DefaultValue("BUSINESS") String trialPlanCode,
        /** Renewal charge is issued this long before the period ends. */
        @DefaultValue("7d") Duration renewalLead,
        /** After an unpaid period end the store keeps full access for this long (PAST_DUE). */
        @DefaultValue("7d") Duration gracePeriod,
        /**
         * After full access ended the storefront takes no new orders but still serves customers of past orders
         * (account, order status, payment of an order already placed, returns, downloads, contact, legal pages) for
         * this long. Then only a "store closed" page with the seller's contact details remains.
         */
        @DefaultValue("60d") Duration afterSalesPeriod,
        /** "Trial ends soon" notice is sent this long before the trial ends. */
        @DefaultValue("3d") Duration trialEndingNotice,
        /** Minimum time between payment reminders for the same charge. */
        @DefaultValue("3d") Duration reminderInterval,
        @DefaultValue("3") int maxReminders,
        /** VAT rate applied to subscription charges, in basis points (2300 = 23%). Plan prices are net. */
        @DefaultValue("2300") int vatRateBps,
        @DefaultValue("PLN") String currency,
        @DefaultValue CostModel costModel,
        @DefaultValue Invoices invoices) {

    /**
     * Platform VAT invoices for paid charges, issued from the operator's own Fakturownia account (its seller data and
     * KSeF settings are used). Off while the domain or token is empty.
     */
    public record Invoices(@DefaultValue("") String fakturowniaDomain, @DefaultValue("") String fakturowniaToken) {
        public boolean enabled() {
            return !fakturowniaDomain.isBlank() && !fakturowniaToken.isBlank();
        }
    }

    /**
     * Estimated infrastructure cost per tenant (grosze), used only for the profitability report. Calibrate with real
     * cloud invoices — the defaults are rough placeholders.
     */
    public record CostModel(
            @DefaultValue("300") long baseMonthlyMinor,
            @DefaultValue("200") long perMillionStorefrontRequestsMinor,
            @DefaultValue("2") long perOrderMinor,
            @DefaultValue("10") long perGbStorageMinor,
            @DefaultValue("1600") long aiPerMillionInputTokensMinor,
            @DefaultValue("8000") long aiPerMillionOutputTokensMinor) {
    }
}
