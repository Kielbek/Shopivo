package pl.shopivo.customers;

import java.time.Instant;
import java.util.Collection;
import java.util.Map;
import java.util.Optional;

/** SPI (implemented by the accounts module): which customers have an active store account, by lower-case e-mail. */
public interface CustomerAccountLookup {

    Map<String, Instant> verifiedAccountsCreatedAt(Collection<String> emails);

    /** Lower-case e-mail of the customer signed in with this storefront session token (current store), if any. */
    Optional<String> signedInEmail(String sessionToken);
}
