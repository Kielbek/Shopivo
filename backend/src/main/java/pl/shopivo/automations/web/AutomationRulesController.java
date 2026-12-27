package pl.shopivo.automations.web;

import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import pl.shopivo.automations.AutomationRules;

/** Automation rules of a store: read by whoever sees orders, changed by those who manage the store's settings. */
@RestController
@RequestMapping("/api/v1/tenants/{tenantId}/automations")
@Tag(name = "Automations")
class AutomationRulesController {

    private final AutomationRules rules;

    AutomationRulesController(AutomationRules rules) {
        this.rules = rules;
    }

    record EnabledRequest(boolean enabled) {
    }

    @GetMapping
    @PreAuthorize("@tenantAccess.can('ORDERS_READ')")
    List<AutomationRules.Rule> list(@PathVariable UUID tenantId) {
        return rules.list();
    }

    @GetMapping("/{id}/runs")
    @PreAuthorize("@tenantAccess.can('ORDERS_READ')")
    List<AutomationRules.Run> runs(@PathVariable UUID tenantId, @PathVariable UUID id) {
        return rules.runs(id);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@tenantAccess.can('STORE_SETTINGS_WRITE')")
    AutomationRules.Rule create(@PathVariable UUID tenantId, @RequestBody AutomationRules.RuleInput input) {
        return rules.create(input);
    }

    @PutMapping("/{id}")
    @PreAuthorize("@tenantAccess.can('STORE_SETTINGS_WRITE')")
    AutomationRules.Rule update(@PathVariable UUID tenantId, @PathVariable UUID id, @RequestBody AutomationRules.RuleInput input) {
        return rules.update(id, input);
    }

    @PutMapping("/{id}/enabled")
    @PreAuthorize("@tenantAccess.can('STORE_SETTINGS_WRITE')")
    AutomationRules.Rule enabled(@PathVariable UUID tenantId, @PathVariable UUID id, @RequestBody EnabledRequest request) {
        return rules.setEnabled(id, request.enabled());
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("@tenantAccess.can('STORE_SETTINGS_WRITE')")
    void delete(@PathVariable UUID tenantId, @PathVariable UUID id) {
        rules.delete(id);
    }
}
