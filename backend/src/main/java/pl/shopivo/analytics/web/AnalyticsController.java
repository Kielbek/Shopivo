package pl.shopivo.analytics.web;

import io.swagger.v3.oas.annotations.tags.Tag;
import java.time.LocalDate;
import java.util.UUID;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import pl.shopivo.analytics.CustomerStats;
import pl.shopivo.analytics.FulfillmentStats;
import pl.shopivo.analytics.MarketingStats;
import pl.shopivo.analytics.ProductStats;
import pl.shopivo.analytics.Sales;
import pl.shopivo.analytics.Traffic;
import pl.shopivo.shared.plan.PlanFeature;
import pl.shopivo.shared.plan.PlanFeatures;

/** Statystyki: Sprzedaż, Produkty, Klienci, Marketing, Realizacja, Ruch i konwersja (calendar days of the store, both included). */
@RestController
@RequestMapping("/api/v1/tenants/{tenantId}/analytics")
@Tag(name = "Analytics")
class AnalyticsController {

    /** Without "advanced analytics" reports reach this many days back, like the sales reports. */
    static final int BASIC_HISTORY_DAYS = 62;

    private final Traffic traffic;
    private final Sales sales;
    private final ProductStats products;
    private final CustomerStats customers;
    private final MarketingStats marketing;
    private final FulfillmentStats fulfillment;
    private final PlanFeatures plan;

    AnalyticsController(Traffic traffic, Sales sales, ProductStats products, CustomerStats customers, MarketingStats marketing,
            FulfillmentStats fulfillment, PlanFeatures plan) {
        this.fulfillment = fulfillment;
        this.marketing = marketing;
        this.products = products;
        this.customers = customers;
        this.traffic = traffic;
        this.sales = sales;
        this.plan = plan;
    }

    @GetMapping("/traffic")
    @PreAuthorize("@tenantAccess.can('ORDERS_READ')")
    Traffic.Report report(@PathVariable UUID tenantId, @RequestParam LocalDate from, @RequestParam LocalDate to) {
        checkHistory(tenantId, from);
        return traffic.report(from, to);
    }

    /** Totals only — the period before, for the comparison. */
    @GetMapping("/traffic/totals")
    @PreAuthorize("@tenantAccess.can('ORDERS_READ')")
    Traffic.Totals totals(@PathVariable UUID tenantId, @RequestParam LocalDate from, @RequestParam LocalDate to) {
        checkHistory(tenantId, from);
        return traffic.totals(from, to);
    }

    @GetMapping("/sales")
    @PreAuthorize("@tenantAccess.can('ORDERS_READ')")
    Sales.Report sales(@PathVariable UUID tenantId, @RequestParam LocalDate from, @RequestParam LocalDate to) {
        checkHistory(tenantId, from);
        return sales.report(from, to);
    }

    @GetMapping("/sales/totals")
    @PreAuthorize("@tenantAccess.can('ORDERS_READ')")
    Sales.Totals salesTotals(@PathVariable UUID tenantId, @RequestParam LocalDate from, @RequestParam LocalDate to) {
        checkHistory(tenantId, from);
        return sales.totals(from, to);
    }

    @GetMapping("/products")
    @PreAuthorize("@tenantAccess.can('ORDERS_READ') and @tenantAccess.can('PRODUCTS_READ')")
    ProductStats.Report products(@PathVariable UUID tenantId, @RequestParam LocalDate from, @RequestParam LocalDate to) {
        checkHistory(tenantId, from);
        return products.report(from, to);
    }

    /** Customers of a period; the monthly cohorts (a year back) only with advanced analytics. */
    @GetMapping("/customers")
    @PreAuthorize("@tenantAccess.can('ORDERS_READ') and @tenantAccess.can('CUSTOMERS_READ')")
    CustomerStats.Report customers(@PathVariable UUID tenantId, @RequestParam LocalDate from, @RequestParam LocalDate to) {
        checkHistory(tenantId, from);
        return customers.report(from, to, plan.enabled(tenantId, PlanFeature.ADVANCED_ANALYTICS));
    }

    @GetMapping("/customers/totals")
    @PreAuthorize("@tenantAccess.can('ORDERS_READ') and @tenantAccess.can('CUSTOMERS_READ')")
    CustomerStats.Totals customerTotals(@PathVariable UUID tenantId, @RequestParam LocalDate from, @RequestParam LocalDate to) {
        checkHistory(tenantId, from);
        return customers.totals(from, to);
    }

    /** Discount codes, promotions, newsletter and cart reminders of a period (marketing tools are managed with MARKETING_WRITE). */
    @GetMapping("/marketing")
    @PreAuthorize("@tenantAccess.can('ORDERS_READ') and @tenantAccess.can('MARKETING_WRITE')")
    MarketingStats.Report marketing(@PathVariable UUID tenantId, @RequestParam LocalDate from, @RequestParam LocalDate to) {
        checkHistory(tenantId, from);
        return marketing.report(from, to);
    }

    @GetMapping("/marketing/totals")
    @PreAuthorize("@tenantAccess.can('ORDERS_READ') and @tenantAccess.can('MARKETING_WRITE')")
    MarketingStats.Totals marketingTotals(@PathVariable UUID tenantId, @RequestParam LocalDate from, @RequestParam LocalDate to) {
        checkHistory(tenantId, from);
        return marketing.totals(from, to);
    }

    /** Shipping times and promises, cancellations, returns and reviews of a period, and the orders waiting now. */
    @GetMapping("/fulfillment")
    @PreAuthorize("@tenantAccess.can('ORDERS_READ')")
    FulfillmentStats.Report fulfillment(@PathVariable UUID tenantId, @RequestParam LocalDate from, @RequestParam LocalDate to) {
        checkHistory(tenantId, from);
        return fulfillment.report(from, to);
    }

    private void checkHistory(UUID tenantId, LocalDate from) {
        if (from != null && from.isBefore(LocalDate.now(traffic.storeZone()).minusDays(BASIC_HISTORY_DAYS - 1L))) {
            plan.require(tenantId, PlanFeature.ADVANCED_ANALYTICS);
        }
    }
}
