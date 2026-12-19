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
import pl.shopivo.analytics.Traffic;
import pl.shopivo.shared.plan.PlanFeature;
import pl.shopivo.shared.plan.PlanFeatures;

/** Statystyki → Ruch i konwersja (Polish calendar days of the store, both included). */
@RestController
@RequestMapping("/api/v1/tenants/{tenantId}/analytics")
@Tag(name = "Analytics")
class TrafficController {

    /** Without "advanced analytics" reports reach this many days back, like the sales reports. */
    static final int BASIC_HISTORY_DAYS = 62;

    private final Traffic traffic;
    private final PlanFeatures plan;

    TrafficController(Traffic traffic, PlanFeatures plan) {
        this.traffic = traffic;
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

    private void checkHistory(UUID tenantId, LocalDate from) {
        if (from != null && from.isBefore(LocalDate.now(traffic.storeZone()).minusDays(BASIC_HISTORY_DAYS - 1L))) {
            plan.require(tenantId, PlanFeature.ADVANCED_ANALYTICS);
        }
    }
}
