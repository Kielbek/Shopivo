package pl.shopivo.analytics.web;

import io.swagger.v3.oas.annotations.tags.Tag;
import java.time.Duration;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import java.util.function.Supplier;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import tools.jackson.core.type.TypeReference;
import pl.shopivo.analytics.CustomerStats;
import pl.shopivo.analytics.FulfillmentStats;
import pl.shopivo.analytics.MarketingStats;
import pl.shopivo.analytics.ProductStats;
import pl.shopivo.analytics.Sales;
import pl.shopivo.analytics.Traffic;
import pl.shopivo.shared.cache.TenantReports;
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
    private final TenantReports reports;

    AnalyticsController(Traffic traffic, Sales sales, ProductStats products, CustomerStats customers, MarketingStats marketing,
            FulfillmentStats fulfillment, PlanFeatures plan, TenantReports reports) {
        this.reports = reports;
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
        return cached("traffic", from, to, new TypeReference<>() {}, () -> traffic.report(from, to));
    }

    /** Totals only — the period before, for the comparison. */
    @GetMapping("/traffic/totals")
    @PreAuthorize("@tenantAccess.can('ORDERS_READ')")
    Traffic.Totals totals(@PathVariable UUID tenantId, @RequestParam LocalDate from, @RequestParam LocalDate to) {
        checkHistory(tenantId, from);
        return cached("traffic-totals", from, to, new TypeReference<>() {}, () -> traffic.totals(from, to));
    }

    @GetMapping("/sales")
    @PreAuthorize("@tenantAccess.can('ORDERS_READ')")
    Sales.Report sales(@PathVariable UUID tenantId, @RequestParam LocalDate from, @RequestParam LocalDate to) {
        checkHistory(tenantId, from);
        return cached("sales", from, to, new TypeReference<>() {}, () -> sales.report(from, to));
    }

    @GetMapping("/sales/totals")
    @PreAuthorize("@tenantAccess.can('ORDERS_READ')")
    Sales.Totals salesTotals(@PathVariable UUID tenantId, @RequestParam LocalDate from, @RequestParam LocalDate to) {
        checkHistory(tenantId, from);
        return cached("sales-totals", from, to, new TypeReference<>() {}, () -> sales.totals(from, to));
    }

    @GetMapping("/products")
    @PreAuthorize("@tenantAccess.can('ORDERS_READ') and @tenantAccess.can('PRODUCTS_READ')")
    ProductStats.Report products(@PathVariable UUID tenantId, @RequestParam LocalDate from, @RequestParam LocalDate to) {
        checkHistory(tenantId, from);
        return cached("products", from, to, new TypeReference<>() {}, () -> products.report(from, to));
    }

    /** Customers of a period; the monthly cohorts (a year back) only with advanced analytics. */
    @GetMapping("/customers")
    @PreAuthorize("@tenantAccess.can('ORDERS_READ') and @tenantAccess.can('CUSTOMERS_READ')")
    CustomerStats.Report customers(@PathVariable UUID tenantId, @RequestParam LocalDate from, @RequestParam LocalDate to) {
        checkHistory(tenantId, from);
        boolean advanced = plan.enabled(tenantId, PlanFeature.ADVANCED_ANALYTICS);
        return reports.get("customers", List.of(from, to, advanced), ttl(to), new TypeReference<>() {}, () -> customers.report(from, to, advanced));
    }

    @GetMapping("/customers/totals")
    @PreAuthorize("@tenantAccess.can('ORDERS_READ') and @tenantAccess.can('CUSTOMERS_READ')")
    CustomerStats.Totals customerTotals(@PathVariable UUID tenantId, @RequestParam LocalDate from, @RequestParam LocalDate to) {
        checkHistory(tenantId, from);
        return cached("customer-totals", from, to, new TypeReference<>() {}, () -> customers.totals(from, to));
    }

    /** Discount codes, promotions, newsletter and cart reminders of a period (marketing tools are managed with MARKETING_WRITE). */
    @GetMapping("/marketing")
    @PreAuthorize("@tenantAccess.can('ORDERS_READ') and @tenantAccess.can('MARKETING_WRITE')")
    MarketingStats.Report marketing(@PathVariable UUID tenantId, @RequestParam LocalDate from, @RequestParam LocalDate to) {
        checkHistory(tenantId, from);
        return cached("marketing", from, to, new TypeReference<>() {}, () -> marketing.report(from, to));
    }

    @GetMapping("/marketing/totals")
    @PreAuthorize("@tenantAccess.can('ORDERS_READ') and @tenantAccess.can('MARKETING_WRITE')")
    MarketingStats.Totals marketingTotals(@PathVariable UUID tenantId, @RequestParam LocalDate from, @RequestParam LocalDate to) {
        checkHistory(tenantId, from);
        return cached("marketing-totals", from, to, new TypeReference<>() {}, () -> marketing.totals(from, to));
    }

    /** Shipping times and promises, cancellations, returns and reviews of a period, and the orders waiting now. */
    @GetMapping("/fulfillment")
    @PreAuthorize("@tenantAccess.can('ORDERS_READ')")
    FulfillmentStats.Report fulfillment(@PathVariable UUID tenantId, @RequestParam LocalDate from, @RequestParam LocalDate to) {
        checkHistory(tenantId, from);
        // also the orders waiting now and how long they have waited: never older than a minute
        return reports.get("fulfillment", List.of(from, to), OPEN_PERIOD, new TypeReference<>() {}, () -> fulfillment.report(from, to));
    }

    /**
     * Cached figures (Redis, under the store's version and sales version: a new or changed order, product or review
     * shows at once). Visits, newsletter and customer accounts have no version: a period that reaches today is computed
     * again after a minute, a closed one after ten.
     */
    private static final Duration OPEN_PERIOD = Duration.ofMinutes(1);
    private static final Duration CLOSED_PERIOD = Duration.ofMinutes(10);

    private Duration ttl(LocalDate to) {
        return to.isBefore(LocalDate.now(traffic.storeZone())) ? CLOSED_PERIOD : OPEN_PERIOD;
    }

    private <T> T cached(String name, LocalDate from, LocalDate to, TypeReference<T> type, Supplier<T> load) {
        return reports.get(name, List.of(from, to), ttl(to), type, load);
    }

    private void checkHistory(UUID tenantId, LocalDate from) {
        if (from != null && from.isBefore(LocalDate.now(traffic.storeZone()).minusDays(BASIC_HISTORY_DAYS - 1L))) {
            plan.require(tenantId, PlanFeature.ADVANCED_ANALYTICS);
        }
    }
}
