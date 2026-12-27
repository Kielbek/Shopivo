package pl.shopivo.tenants.web;

import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import pl.shopivo.shared.security.SecurityUtils;
import pl.shopivo.tenants.ApiKeys;
import pl.shopivo.tenants.TenantAccess;

/** API keys of a store — managed only from the panel session (a key cannot reach these addresses). */
@RestController
@RequestMapping("/api/v1/tenants/{tenantId}/api-keys")
@Tag(name = "API keys")
class ApiKeysController {

    private final ApiKeys keys;

    ApiKeysController(ApiKeys keys) {
        this.keys = keys;
    }

    record CreateRequest(String name, List<String> scopes) {
    }

    record Grantable(List<String> scopes) {
    }

    @GetMapping
    @PreAuthorize("@tenantAccess.can('INTEGRATIONS_MANAGE')")
    List<ApiKeys.ApiKey> list(@PathVariable UUID tenantId) {
        return keys.list();
    }

    @GetMapping("/scopes")
    @PreAuthorize("@tenantAccess.can('INTEGRATIONS_MANAGE')")
    Grantable scopes(@PathVariable UUID tenantId) {
        return new Grantable(ApiKeys.GRANTABLE.stream().sorted().map(Enum::name).toList());
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@tenantAccess.can('INTEGRATIONS_MANAGE')")
    ApiKeys.CreatedKey create(@PathVariable UUID tenantId, @RequestBody CreateRequest body) {
        return keys.create(body.name(), body.scopes(), TenantAccess.requireMembership());
    }

    @DeleteMapping("/{keyId}")
    @PreAuthorize("@tenantAccess.can('INTEGRATIONS_MANAGE')")
    ApiKeys.ApiKey revoke(@PathVariable UUID tenantId, @PathVariable UUID keyId) {
        return keys.revoke(keyId, SecurityUtils.requireUser().id());
    }
}
