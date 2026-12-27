package pl.shopivo.stores;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.HashMap;
import java.util.Map;
import org.junit.jupiter.api.Test;
import pl.shopivo.support.ApiClient;
import pl.shopivo.support.FakeTaxRegistry;
import pl.shopivo.support.IntegrationTest;

/** Who sells (private person, Polish business, foreign business) shapes the required data; tax numbers are checked in public registers. */
class SellerTypeIT extends IntegrationTest {

    private static String base(String t) {
        return "/api/v1/tenants/" + t;
    }

    private static ApiClient.Response save(ApiClient owner, String t, Map<String, Object> fields) {
        long version = owner.get(base(t) + "/store/settings").json().get("version").asLong();
        Map<String, Object> body = new HashMap<>(Map.of("addressLine1", "ul. Długa 5", "postalCode", "31-001", "city", "Kraków",
                "orderEmail", "sklep@example.com", "pricesIncludeTax", true, "version", version));
        body.putAll(fields);
        return owner.put(base(t) + "/store/settings", body);
    }

    @Test
    void privateSellerNeedsNoTaxIdAndLegalTextsOmitIt() {
        ApiClient owner = registeredUser(uniqueEmail("prywatny"));
        String t = createStore(owner, "Rękodzieło", uniqueSlug("prywatny"));
        assertThat(owner.get(base(t) + "/store/settings").json().get("sellerType").asString()).isEqualTo("BUSINESS_PL");

        var saved = save(owner, t, Map.of("sellerType", "PRIVATE", "legalCompanyName", "Anna Nowak", "taxId", "5260250274", "countryCode", "DE"));
        assertThat(saved.status()).as(saved.body()).isEqualTo(200);
        assertThat(saved.json().get("sellerType").asString()).isEqualTo("PRIVATE");
        assertThat(saved.json().get("taxId").isNull()).as("a private seller has no NIP").isTrue();
        assertThat(saved.json().get("countryCode").asString()).isEqualTo("PL");

        assertThat(owner.get(base(t) + "/store/publish-readiness").json().get("missing").toString()).doesNotContain("dane");
        var terms = owner.get(base(t) + "/content/legal/TERMS/template").json().get("body").asString();
        assertThat(terms).contains("prowadzi Anna Nowak, ul. Długa 5, 31-001 Kraków").doesNotContain("NIP");
        assertThat(owner.get(base(t) + "/content/legal/PRIVACY/template").json().get("body").asString()).doesNotContain("NIP");
        // Private sellers have nothing to check in a VAT register
        assertThat(owner.get(base(t) + "/store/settings").json().get("taxCheck").isNull()).isTrue();
    }

    @Test
    void polishBusinessNipIsCheckedInTheMfRegister() {
        ApiClient owner = registeredUser(uniqueEmail("firma-pl"));
        String t = createStore(owner, "Hurtownia", uniqueSlug("firma-pl"));

        // Readiness asks for the NIP of a Polish business
        var noNip = save(owner, t, Map.of("sellerType", "BUSINESS_PL", "legalCompanyName", "Hurtownia Sp. z o.o.", "countryCode", "PL"));
        assertThat(noNip.status()).as(noNip.body()).isEqualTo(200);
        assertThat(owner.get(base(t) + "/store/publish-readiness").json().get("missing").toString()).contains("NIP");

        var bad = owner.post(base(t) + "/store/settings/tax-check", Map.of("countryCode", "PL", "taxNumber", "1234567890"));
        assertThat(bad.code()).isEqualTo("INVALID_TAX_ID");

        var found = owner.post(base(t) + "/store/settings/tax-check", Map.of("countryCode", "PL", "taxNumber", "526-025-02-74"));
        assertThat(found.status()).as(found.body()).isEqualTo(200);
        assertThat(found.json().get("taxNumber").asString()).isEqualTo(FakeTaxRegistry.NIP_FOUND);
        assertThat(found.json().get("check").get("found").asBoolean()).isTrue();
        assertThat(found.json().get("check").get("source").asString()).isEqualTo("MF");
        assertThat(found.json().get("check").get("status").asString()).isEqualTo("Czynny");
        assertThat(found.json().get("addressLine1").asString()).isEqualTo("ul. Świętokrzyska 12/4");
        assertThat(found.json().get("postalCode").asString()).isEqualTo("00-916");
        assertThat(found.json().get("city").asString()).isEqualTo("Warszawa");
        assertThat(TAX_REGISTRY.calls).anyMatch(c -> c.startsWith("/mf/api/search/nip/" + FakeTaxRegistry.NIP_FOUND + "?date="));

        // The saved settings carry the check while the number matches
        var saved = save(owner, t, Map.of("sellerType", "BUSINESS_PL", "legalCompanyName", "Hurtownia Sp. z o.o.", "taxId", "526 025 02 74", "countryCode", "PL"));
        assertThat(saved.json().get("taxCheck").get("found").asBoolean()).isTrue();
        assertThat(owner.get(base(t) + "/store/publish-readiness").json().get("missing").toString()).doesNotContain("NIP");

        // A valid NIP that is not a VAT payer (e.g. VAT-exempt) is reported, not rejected
        var notFound = owner.post(base(t) + "/store/settings/tax-check", Map.of("countryCode", "PL", "taxNumber", "5260001246"));
        assertThat(notFound.status()).isEqualTo(200);
        assertThat(notFound.json().get("check").get("found").asBoolean()).isFalse();
        // ...and the stored check no longer matches the saved NIP
        assertThat(owner.get(base(t) + "/store/settings").json().get("taxCheck").isNull()).isTrue();

        // Staff without settings permission cannot query the register for the store; other tenants cannot see it
        ApiClient stranger = registeredUser(uniqueEmail("obcy"));
        assertThat(stranger.post(base(t) + "/store/settings/tax-check", Map.of("countryCode", "PL", "taxNumber", "5260250274")).status()).isIn(403, 404);
    }

    @Test
    void foreignBusinessUsesViesAndNeedsAForeignCountry() {
        ApiClient owner = registeredUser(uniqueEmail("firma-de"));
        String t = createStore(owner, "Laden", uniqueSlug("firma-de"));

        assertThat(save(owner, t, Map.of("sellerType", "BUSINESS_FOREIGN", "legalCompanyName", "Laden GmbH", "countryCode", "PL")).code())
                .isEqualTo("INVALID_COUNTRY");

        var saved = save(owner, t, Map.of("sellerType", "BUSINESS_FOREIGN", "legalCompanyName", "Laden GmbH", "countryCode", "DE",
                "taxId", "de 123 456 789", "postalCode", "10115", "city", "Berlin", "addressLine1", "Hauptstraße 1"));
        assertThat(saved.status()).as(saved.body()).isEqualTo(200);
        assertThat(saved.json().get("taxId").asString()).isEqualTo(FakeTaxRegistry.DE_VALID);
        assertThat(saved.json().get("postalCode").asString()).as("no Polish postal format abroad").isEqualTo("10115");

        var valid = owner.post(base(t) + "/store/settings/tax-check", Map.of("countryCode", "DE", "taxNumber", "DE123456789"));
        assertThat(valid.status()).as(valid.body()).isEqualTo(200);
        assertThat(valid.json().get("check").get("source").asString()).isEqualTo("VIES");
        assertThat(valid.json().get("check").get("found").asBoolean()).isTrue();
        assertThat(owner.get(base(t) + "/store/settings").json().get("taxCheck").get("found").asBoolean()).isTrue();

        assertThat(owner.post(base(t) + "/store/settings/tax-check", Map.of("countryCode", "DE", "taxNumber", "999")).json()
                .get("check").get("found").asBoolean()).isFalse();
        assertThat(owner.post(base(t) + "/store/settings/tax-check", Map.of("countryCode", "FR", "taxNumber", "12345678901")).code())
                .isEqualTo("TAX_REGISTRY_UNAVAILABLE");
        assertThat(owner.post(base(t) + "/store/settings/tax-check", Map.of("countryCode", "US", "taxNumber", "123")).code())
                .isEqualTo("TAX_REGISTRY_NOT_AVAILABLE");

        var terms = owner.get(base(t) + "/content/legal/TERMS/template").json().get("body").asString();
        assertThat(terms).contains("Laden GmbH", "numer podatkowy DE123456789", "Niemcy");
    }
}
