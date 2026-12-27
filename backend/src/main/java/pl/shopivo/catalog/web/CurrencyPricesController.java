package pl.shopivo.catalog.web;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import pl.shopivo.catalog.CurrencyPrices;

/** Prices of products in the store's extra currencies. */
@RestController
@RequestMapping("/api/v1/tenants/{tenantId}")
class CurrencyPricesController {

    private final CurrencyPrices prices;

    CurrencyPricesController(CurrencyPrices prices) {
        this.prices = prices;
    }

    record FillRequest(String currency, CurrencyPrices.Rounding rounding, boolean overwrite) {
    }

    record FillResult(int variants) {
    }

    @GetMapping("/products/{id}/currency-prices")
    @PreAuthorize("@tenantAccess.can('PRODUCTS_READ')")
    CurrencyPrices.ProductPrices get(@PathVariable UUID tenantId, @PathVariable UUID id) {
        return prices.product(id);
    }

    @PutMapping("/products/{id}/currency-prices")
    @PreAuthorize("@tenantAccess.can('PRODUCTS_WRITE')")
    CurrencyPrices.ProductPrices put(@PathVariable UUID tenantId, @PathVariable UUID id,
            @RequestBody Map<UUID, Map<String, CurrencyPrices.Price>> body) {
        return prices.update(id, body);
    }

    @GetMapping("/currency-prices/coverage")
    @PreAuthorize("@tenantAccess.can('PRODUCTS_READ')")
    List<CurrencyPrices.Coverage> coverage(@PathVariable UUID tenantId) {
        return prices.coverage();
    }

    @PostMapping("/currency-prices/fill")
    @PreAuthorize("@tenantAccess.can('PRODUCTS_WRITE')")
    FillResult fill(@PathVariable UUID tenantId, @RequestBody FillRequest body) {
        return new FillResult(prices.fill(body.currency(), body.rounding() == null ? CurrencyPrices.Rounding.NONE : body.rounding(), body.overwrite()));
    }
}
