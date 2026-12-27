package pl.shopivo.stores.internal;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import pl.shopivo.shared.tenancy.TenantContext;
import pl.shopivo.stores.CurrencyChangeGuard;

/** The main currency cannot change while the store sells in extra currencies (their prices relate to it). */
@Component
class ExtraCurrenciesGuard implements CurrencyChangeGuard {

    private final JdbcTemplate jdbc;

    ExtraCurrenciesGuard(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public String blockingReason() {
        Integer n = jdbc.queryForObject("select count(*) from store_currencies where tenant_id = ?", Integer.class, TenantContext.requireTenantId());
        return n != null && n > 0 ? "sklep sprzedaje w dodatkowych walutach; najpierw je usuń" : null;
    }
}
