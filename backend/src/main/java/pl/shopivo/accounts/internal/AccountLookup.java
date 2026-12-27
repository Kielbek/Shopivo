package pl.shopivo.accounts.internal;

import java.time.Instant;
import java.util.Collection;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import pl.shopivo.accounts.CustomerAccounts;
import pl.shopivo.customers.CustomerAccountLookup;
import pl.shopivo.shared.tenancy.TenantContext;

@Component
class AccountLookup implements CustomerAccountLookup {

    private final JdbcTemplate jdbc;
    private final CustomerAccounts accounts;

    AccountLookup(JdbcTemplate jdbc, @org.springframework.context.annotation.Lazy CustomerAccounts accounts) {
        this.jdbc = jdbc;
        this.accounts = accounts;
    }

    @Override
    public Optional<String> signedInEmail(String sessionToken) {
        return accounts.session(sessionToken).map(a -> a.email().toLowerCase(Locale.ROOT));
    }

    @Override
    public Map<String, Instant> verifiedAccountsCreatedAt(Collection<String> emails) {
        Map<String, Instant> result = new HashMap<>();
        if (emails.isEmpty()) return result;
        jdbc.query("select email, created_at from customer_accounts where tenant_id = ? and email = any(?) and email_verified_at is not null",
                rs -> {
                    result.put(rs.getString(1), rs.getTimestamp(2).toInstant());
                }, TenantContext.requireTenantId(), emails.toArray(String[]::new));
        return result;
    }
}
