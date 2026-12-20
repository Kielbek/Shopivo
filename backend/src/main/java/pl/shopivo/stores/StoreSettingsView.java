package pl.shopivo.stores;

import java.time.Instant;

/**
 * The seller's data (Ustawienia → Dane firmy). {@code legalCompanyName} is the company name, or the first and last name
 * of a private seller. {@code taxCheck} is the last check of the saved tax number in a public register (null when the
 * number was not checked, or the check was about another number); it is never taken from a request.
 */
public record StoreSettingsView(
        SellerType sellerType,
        String legalCompanyName,
        String taxId,
        String addressLine1,
        String addressLine2,
        String postalCode,
        String city,
        String countryCode,
        String phone,
        String orderEmail,
        boolean pricesIncludeTax,
        TaxCheck taxCheck,
        long version) {

    /** A register's answer: MF "Biała lista" (Polish VAT payers) or EU VIES. */
    public record TaxCheck(String source, boolean found, String name, String address, String status, Instant checkedAt) {
    }

    public StoreSettingsView withTaxCheck(TaxCheck check) {
        return new StoreSettingsView(sellerType, legalCompanyName, taxId, addressLine1, addressLine2, postalCode, city,
                countryCode, phone, orderEmail, pricesIncludeTax, check, version);
    }

    public boolean isPrivate() {
        return sellerType == SellerType.PRIVATE;
    }
}
