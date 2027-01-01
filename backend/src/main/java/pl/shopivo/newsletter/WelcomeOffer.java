package pl.shopivo.newsletter;

import java.time.Instant;
import java.util.Optional;

/**
 * A discount for the welcome e-mail sent after a newsletter subscription is confirmed. Implemented by the module of
 * automatic marketing e-mails (the newsletter does not know discount codes); called in the store's tenant context.
 */
public interface WelcomeOffer {

    /** {@code code} as the customer types it, {@code percent} off the first purchase, valid until {@code endsAt}. */
    record Offer(String code, int percent, Instant endsAt) {
    }

    /** The offer for a newly confirmed address, or empty (switched off, or the address already bought or had one). */
    Optional<Offer> issue(String email);
}
