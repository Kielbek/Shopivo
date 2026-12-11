package pl.shopivo.shared.marketing;

import java.util.UUID;

/** Someone clicked "unsubscribe" in a store's marketing e-mail: every module drops its marketing consent for the address. */
public record MarketingOptOut(UUID tenantId, String email) {
}
