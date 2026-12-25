package pl.shopivo.stores.web;

import java.util.List;
import java.util.UUID;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import pl.shopivo.stores.ExchangeRates;
import pl.shopivo.stores.StoreCurrencies;

/** The store's extra currencies (Ustawienia → Waluty) with the newest NBP rate of each. */
@RestController
@RequestMapping("/api/v1/tenants/{tenantId}/currencies")
class CurrenciesController {

    private final StoreCurrencies currencies;
    private final ExchangeRates rates;

    CurrenciesController(StoreCurrencies currencies, ExchangeRates rates) {
        this.currencies = currencies;
        this.rates = rates;
    }

    record Update(List<String> currencies) {
    }

    record RateView(String currency, java.math.BigDecimal mid, java.time.LocalDate effectiveDate, String tableNo) {
    }

    record Settings(String main, List<String> extra, List<String> supported, List<RateView> rates) {
    }

    @GetMapping
    @PreAuthorize("@tenantAccess.can('STORE_READ')")
    Settings get(@PathVariable UUID tenantId) {
        return view(currencies.settings());
    }

    @PutMapping
    @PreAuthorize("@tenantAccess.can('STORE_SETTINGS_WRITE')")
    Settings put(@PathVariable UUID tenantId, @RequestBody Update body) {
        return view(currencies.update(body.currencies()));
    }

    private Settings view(StoreCurrencies.CurrencySettings s) {
        List<RateView> list = s.supported().stream().map(c -> rates.latest(c).filter(r -> !"-".equals(r.tableNo()))
                .map(r -> new RateView(c, r.mid(), r.effectiveDate(), r.tableNo())).orElse(null)).filter(java.util.Objects::nonNull).toList();
        return new Settings(s.main(), s.extra(), s.supported(), list);
    }
}
