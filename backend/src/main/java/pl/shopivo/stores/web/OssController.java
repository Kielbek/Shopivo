package pl.shopivo.stores.web;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import pl.shopivo.stores.OssReport;
import pl.shopivo.stores.OssVat;

/** VAT OSS (Ustawienia → VAT OSS): the switch, the EU rates, the 42 000 zł threshold counter and the quarterly report. */
@RestController
@RequestMapping("/api/v1/tenants/{tenantId}/oss")
class OssController {

    private final OssVat oss;
    private final OssReport report;

    OssController(OssVat oss, OssReport report) {
        this.oss = oss;
        this.report = report;
    }

    record Update(boolean enabled, List<OssVat.RateUpdate> rates) {
    }

    record View(boolean enabled, List<OssVat.CountryRate> rates, OssReport.Threshold threshold) {
    }

    @GetMapping
    @PreAuthorize("@tenantAccess.can('STORE_READ')")
    View get(@PathVariable UUID tenantId) {
        return new View(oss.settings().enabled(), oss.settings().rates(), report.threshold());
    }

    @PutMapping
    @PreAuthorize("@tenantAccess.can('STORE_SETTINGS_WRITE')")
    View put(@PathVariable UUID tenantId, @RequestBody Update body) {
        OssVat.OssSettings s = oss.update(body.enabled(), body.rates());
        return new View(s.enabled(), s.rates(), report.threshold());
    }

    @GetMapping("/report")
    @PreAuthorize("@tenantAccess.can('ANALYTICS_READ')")
    OssReport.Report report(@PathVariable UUID tenantId, @RequestParam int year, @RequestParam int quarter,
            @RequestParam(required = false) BigDecimal ecbRate) {
        return report.quarter(year, quarter, ecbRate);
    }
}
