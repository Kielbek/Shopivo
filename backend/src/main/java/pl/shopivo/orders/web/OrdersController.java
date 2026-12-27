package pl.shopivo.orders.web;

import pl.shopivo.shared.plan.PlanFeature;
import pl.shopivo.shared.plan.PlanFeatures;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Duration;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import pl.shopivo.orders.OrderModel.OrderRow;
import pl.shopivo.orders.OrderModel.OrderStats;
import pl.shopivo.orders.OrderModel.OrderStatus;
import pl.shopivo.orders.OrderModel.OrderView;
import pl.shopivo.orders.OrderModel.PaymentMethod;
import pl.shopivo.orders.OrderModel.PaymentSettingsView;
import pl.shopivo.orders.OrderModel.PaymentStatus;
import pl.shopivo.orders.OrderModel.ShippingMethodView;
import pl.shopivo.orders.OrderPlacement;
import pl.shopivo.orders.Orders;
import pl.shopivo.orders.SalesReport;
import pl.shopivo.orders.PaymentSettings;
import pl.shopivo.orders.ShippingMethods;
import pl.shopivo.shared.cache.TenantReports;
import pl.shopivo.shared.security.SecurityUtils;
import tools.jackson.core.type.TypeReference;
import pl.shopivo.shared.web.PageResponse;

@RestController
@RequestMapping("/api/v1/tenants/{tenantId}")
@Tag(name = "Orders")
class OrdersController {

    private final Orders orders;
    private final OrderPlacement placement;
    private final ShippingMethods shipping;
    private final PaymentSettings payments;
    private final SalesReport sales;

    /** Without "advanced analytics" reports reach this many days back (a 30-day period and the 30 days before it). */
    static final int BASIC_HISTORY_DAYS = 62;
    private final PlanFeatures plan;
    private final TenantReports reports;

    OrdersController(Orders orders, OrderPlacement placement, ShippingMethods shipping, PaymentSettings payments, SalesReport sales,
            PlanFeatures plan, TenantReports reports) {
        this.plan = plan;
        this.reports = reports;
        this.orders = orders;
        this.sales = sales;
        this.placement = placement;
        this.shipping = shipping;
        this.payments = payments;
    }

    /**
     * Cached figures (Redis, under the store's sales version: a new or changed order shows at once). A period that
     * reaches today also counts carts and the time since they were touched, which no version follows: a minute at most.
     */
    private static final Duration OPEN_PERIOD = Duration.ofMinutes(1);
    private static final Duration CLOSED_PERIOD = Duration.ofHours(1);

    private Duration ttl(LocalDate to) {
        return to.isBefore(LocalDate.now(sales.zone())) ? CLOSED_PERIOD : OPEN_PERIOD;
    }

    record StatusRequest(@NotNull OrderStatus status, @Size(max = 80) String trackingNumber, @Size(max = 300) String reason, long version) {
    }

    record VersionRequest(long version) {
    }

    record NoteRequest(@Size(max = 1000) String message) {
    }

    record ManualOrderRequest(@NotNull @Size(min = 1, max = 100) List<OrderPlacement.LineInput> lines,
            @NotNull OrderPlacement.CustomerInput customer) {
    }

    record DailyPoint(LocalDate day, long orders, long revenueMinor) {
    }

    @GetMapping("/orders")
    @PreAuthorize("@tenantAccess.can('ORDERS_READ')")
    PageResponse<OrderRow> list(@PathVariable UUID tenantId, @RequestParam(required = false) String q,
            @RequestParam(required = false) OrderStatus status, @RequestParam(required = false) PaymentStatus paymentStatus,
            @RequestParam(required = false) String queue, @RequestParam(required = false) PaymentMethod paymentMethod,
            @RequestParam(required = false) UUID customerId, @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "25") int size) {
        return PageResponse.of(orders.search(q, status, paymentStatus, paymentMethod, customerId,
                PageRequest.of(Math.max(page, 0), Math.clamp(size, 1, 100)), queue), r -> r);
    }

    @GetMapping("/orders/stats")
    @PreAuthorize("@tenantAccess.can('ORDERS_READ')")
    OrderStats stats(@PathVariable UUID tenantId) {
        return reports.get("order-stats", List.of(LocalDate.now(sales.zone())), OPEN_PERIOD, new TypeReference<>() {}, orders::stats);
    }

    @GetMapping("/orders/daily")
    @PreAuthorize("@tenantAccess.can('ORDERS_READ')")
    List<DailyPoint> daily(@PathVariable UUID tenantId, @RequestParam(defaultValue = "30") int days) {
        checkHistory(tenantId, LocalDate.now(sales.zone()).minusDays(Math.clamp(days, 1, 366) - 1L));
        return orders.daily(Math.clamp(days, 1, 366)).entrySet().stream()
                .map(e -> new DailyPoint(e.getKey(), e.getValue()[0], e.getValue()[1])).toList();
    }

    /** Figures of any period (Polish calendar days, both included): sales, customers, payments, sources, carts. */
    @GetMapping("/reports/summary")
    @PreAuthorize("@tenantAccess.can('ORDERS_READ')")
    SalesReport.Summary summary(@PathVariable UUID tenantId, @RequestParam LocalDate from, @RequestParam LocalDate to) {
        checkHistory(tenantId, from);
        return reports.get("summary", List.of(from, to), ttl(to), new TypeReference<>() {}, () -> sales.summary(from, to));
    }

    @GetMapping("/reports/daily")
    @PreAuthorize("@tenantAccess.can('ORDERS_READ')")
    List<SalesReport.Day> reportDaily(@PathVariable UUID tenantId, @RequestParam LocalDate from, @RequestParam LocalDate to) {
        checkHistory(tenantId, from);
        return reports.get("daily", List.of(from, to), ttl(to), new TypeReference<>() {}, () -> sales.daily(from, to));
    }

    @GetMapping("/reports/top-products")
    @PreAuthorize("@tenantAccess.can('ORDERS_READ')")
    List<SalesReport.TopProduct> reportTop(@PathVariable UUID tenantId, @RequestParam LocalDate from, @RequestParam LocalDate to,
            @RequestParam(defaultValue = "5") int limit) {
        checkHistory(tenantId, from);
        int top = Math.clamp(limit, 1, 20);
        return reports.get("top-products", List.of(from, to, top), ttl(to), new TypeReference<>() {}, () -> sales.topProducts(from, to, top));
    }

    /** Best-selling products of the last {@code days} days (overview). */
    @GetMapping("/orders/top-products")
    @PreAuthorize("@tenantAccess.can('ORDERS_READ')")
    List<SalesReport.TopProduct> topProducts(@PathVariable UUID tenantId, @RequestParam(defaultValue = "30") int days,
            @RequestParam(defaultValue = "5") int limit) {
        return sales.topProducts(Math.clamp(days, 1, 366), Math.clamp(limit, 1, 20));
    }

    @GetMapping("/orders/{id}")
    @PreAuthorize("@tenantAccess.can('ORDERS_READ')")
    OrderView get(@PathVariable UUID tenantId, @PathVariable UUID id) {
        return orders.get(id);
    }

    @PostMapping("/orders")
    @PreAuthorize("@tenantAccess.can('ORDERS_WRITE')")
    @ResponseStatus(HttpStatus.CREATED)
    OrderView create(@PathVariable UUID tenantId, @Valid @RequestBody ManualOrderRequest request) {
        var placed = placement.manual(request.lines(), request.customer(), SecurityUtils.requireUser().id());
        return orders.get(placed.orderId());
    }

    @PostMapping("/orders/{id}/status")
    @PreAuthorize("@tenantAccess.can('ORDERS_WRITE')")
    OrderView status(@PathVariable UUID tenantId, @PathVariable UUID id, @Valid @RequestBody StatusRequest request) {
        return orders.changeStatus(id, request.status(), request.trackingNumber(), request.reason(), request.version(),
                SecurityUtils.requireUser().id());
    }

    @PostMapping("/orders/{id}/paid")
    @PreAuthorize("@tenantAccess.can('ORDERS_WRITE')")
    OrderView paid(@PathVariable UUID tenantId, @PathVariable UUID id, @RequestBody VersionRequest request) {
        return orders.markPaid(id, request.version(), SecurityUtils.requireUser().id());
    }

    @PostMapping("/orders/{id}/refunded")
    @PreAuthorize("@tenantAccess.can('ORDERS_WRITE')")
    OrderView refunded(@PathVariable UUID tenantId, @PathVariable UUID id, @RequestBody VersionRequest request) {
        return orders.markRefunded(id, request.version(), SecurityUtils.requireUser().id());
    }

    @PostMapping("/orders/{id}/notes")
    @PreAuthorize("@tenantAccess.can('ORDERS_WRITE')")
    OrderView note(@PathVariable UUID tenantId, @PathVariable UUID id, @Valid @RequestBody NoteRequest request) {
        return orders.addNote(id, request.message(), SecurityUtils.requireUser().id());
    }

    // ---------------------------------------------------------------- shipping & payment configuration

    @GetMapping("/shipping-methods")
    @PreAuthorize("@tenantAccess.can('ORDERS_READ')")
    List<ShippingMethodView> shippingMethods(@PathVariable UUID tenantId) {
        return shipping.list(false);
    }

    record ShippingCountry(String code, String name) {
    }

    /** Where a method can deliver: Poland and the other EU countries. */
    @GetMapping("/shipping-countries")
    @PreAuthorize("@tenantAccess.can('ORDERS_READ')")
    List<ShippingCountry> shippingCountries(@PathVariable UUID tenantId) {
        return pl.shopivo.orders.ShippingCountries.CODES.stream()
                .map(c -> new ShippingCountry(c, pl.shopivo.orders.ShippingCountries.name(c))).toList();
    }

    @PostMapping("/shipping-methods")
    @PreAuthorize("@tenantAccess.can('STORE_SETTINGS_WRITE')")
    @ResponseStatus(HttpStatus.CREATED)
    ShippingMethodView createShipping(@PathVariable UUID tenantId, @RequestBody ShippingMethods.ShippingInput input) {
        return shipping.create(input);
    }

    @GetMapping("/shipping-methods/free-shipping")
    @PreAuthorize("@tenantAccess.can('ORDERS_READ')")
    ShippingMethods.FreeShipping freeShipping(@PathVariable UUID tenantId) {
        return shipping.freeShipping();
    }

    @PutMapping("/shipping-methods/free-shipping")
    @PreAuthorize("@tenantAccess.can('STORE_SETTINGS_WRITE')")
    ShippingMethods.FreeShipping setFreeShipping(@PathVariable UUID tenantId, @RequestBody ShippingMethods.FreeShipping input) {
        return shipping.setFreeShipping(input);
    }

    @PutMapping("/shipping-methods/{id}")
    @PreAuthorize("@tenantAccess.can('STORE_SETTINGS_WRITE')")
    ShippingMethodView updateShipping(@PathVariable UUID tenantId, @PathVariable UUID id, @RequestBody ShippingMethods.ShippingInput input) {
        return shipping.update(id, input);
    }

    @GetMapping("/shipping-methods/{id}/currency-prices")
    @PreAuthorize("@tenantAccess.can('ORDERS_READ')")
    java.util.Map<String, Long> shippingCurrencyPrices(@PathVariable UUID tenantId, @PathVariable UUID id) {
        return shipping.currencyPrices(id);
    }

    @PutMapping("/shipping-methods/{id}/currency-prices")
    @PreAuthorize("@tenantAccess.can('STORE_SETTINGS_WRITE')")
    java.util.Map<String, Long> setShippingCurrencyPrices(@PathVariable UUID tenantId, @PathVariable UUID id,
            @RequestBody java.util.Map<String, Long> body) {
        return shipping.setCurrencyPrices(id, body);
    }

    @DeleteMapping("/shipping-methods/{id}")
    @PreAuthorize("@tenantAccess.can('STORE_SETTINGS_WRITE')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void deleteShipping(@PathVariable UUID tenantId, @PathVariable UUID id) {
        shipping.delete(id);
    }

    @GetMapping("/payment-settings")
    @PreAuthorize("@tenantAccess.can('STORE_READ')")
    PaymentSettingsView paymentSettings(@PathVariable UUID tenantId) {
        return payments.current();
    }

    @PutMapping("/payment-settings")
    @PreAuthorize("@tenantAccess.can('STORE_SETTINGS_WRITE')")
    PaymentSettingsView updatePayments(@PathVariable UUID tenantId, @RequestBody PaymentSettingsView input) {
        return payments.update(input);
    }

    

    /** Older figures (any period, the full history) are part of the plan's advanced analytics. */
    private void checkHistory(UUID tenantId, LocalDate from) {
        if (from.isBefore(LocalDate.now(sales.zone()).minusDays(BASIC_HISTORY_DAYS - 1L))) {
            plan.require(tenantId, PlanFeature.ADVANCED_ANALYTICS);
        }
    }
}
