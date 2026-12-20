package pl.shopivo.stores.internal;

import java.net.http.HttpClient;
import java.time.Duration;
import java.time.LocalDate;
import java.time.ZoneId;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import pl.shopivo.shared.error.BusinessRuleException;
import pl.shopivo.stores.TaxIds;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Public tax registers, no keys needed:
 * <ul>
 *     <li>MF "Wykaz podatników VAT" (Biała lista), {@code GET /api/search/nip/{nip}?date=YYYY-MM-DD}: VAT-registered
 *     businesses in Poland (also those exempt from VAT that registered). {@code result.subject} is null when the NIP
 *     is not on the list — normal for a small business that never registered for VAT. The API limits daily queries.</li>
 *     <li>EU VIES, {@code GET /ms/{country}/vat/{number}}: whether an EU VAT number is active for intra-EU trade.
 *     Some countries do not disclose the name and address ("---").</li>
 * </ul>
 */
@Component
public class TaxRegistryClient {

    /** One register answer. {@code address} is the register's own one-line text. */
    public record Answer(boolean found, String name, String address, String status) {
    }

    private final RestClient http;
    private final JsonMapper json;
    private final String mfUrl;
    private final String viesUrl;

    TaxRegistryClient(JsonMapper json,
            @Value("${shopivo.tax-registry.mf-url:https://wl-api.mf.gov.pl}") String mfUrl,
            @Value("${shopivo.tax-registry.vies-url:https://ec.europa.eu/taxation_customs/vies/rest-api}") String viesUrl) {
        HttpClient client = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).followRedirects(HttpClient.Redirect.NEVER).build();
        JdkClientHttpRequestFactory factory = new JdkClientHttpRequestFactory(client);
        factory.setReadTimeout(Duration.ofSeconds(10));
        this.http = RestClient.builder().requestFactory(factory).defaultHeader("User-Agent", "Shopivo/1.0").build();
        this.json = json;
        this.mfUrl = mfUrl;
        this.viesUrl = viesUrl;
    }

    /** A Polish NIP (10 digits, checksum already valid) in the MF list of VAT payers, as of today. */
    public Answer polishVatPayer(String nip) {
        String today = LocalDate.now(ZoneId.of("Europe/Warsaw")).toString();
        JsonNode body = get(mfUrl + "/api/search/nip/" + nip + "?date=" + today, "Wykaz podatników VAT Ministerstwa Finansów");
        JsonNode subject = body.path("result").path("subject");
        if (subject.isMissingNode() || subject.isNull()) return new Answer(false, null, null, null);
        String address = text(subject.path("workingAddress"));
        if (address == null) address = text(subject.path("residenceAddress"));
        return new Answer(true, text(subject.path("name")), address, text(subject.path("statusVat")));
    }

    /** An EU VAT number in VIES (country ISO code, number without the prefix). */
    public Answer euVatNumber(String countryCode, String number) {
        JsonNode body = get(viesUrl + "/ms/" + TaxIds.viesPrefix(countryCode) + "/vat/" + number, "System VIES Komisji Europejskiej");
        String userError = text(body.path("userError"));
        if (userError != null && !"VALID".equals(userError) && !"INVALID".equals(userError)) {
            // MS_UNAVAILABLE, TIMEOUT, MS_MAX_CONCURRENT_REQ… — the member state's system did not answer
            throw new BusinessRuleException("TAX_REGISTRY_UNAVAILABLE",
                    "Rejestr VAT tego kraju chwilowo nie odpowiada w systemie VIES. Spróbuj ponownie później.");
        }
        boolean valid = body.path("isValid").asBoolean(false);
        String address = text(body.path("address"));
        return new Answer(valid, text(body.path("name")), address == null ? null : address.replaceAll("\\s*\\n\\s*", ", "),
                null);
    }

    private JsonNode get(String url, String registerName) {
        try {
            String text = http.get().uri(java.net.URI.create(url)).accept(MediaType.APPLICATION_JSON).exchange((req, res) -> {
                String b = new String(res.getBody().readAllBytes(), java.nio.charset.StandardCharsets.UTF_8);
                if (res.getStatusCode().value() == 429) {
                    throw new BusinessRuleException("TAX_REGISTRY_LIMIT", "Dzisiejszy limit zapytań do rejestru (" + registerName + ") został wyczerpany. Spróbuj jutro.");
                }
                // MF answers 400 with a WL-1xx code for a number it does not accept; treat it as "not found"
                if (res.getStatusCode().value() == 400) return "{}";
                if (res.getStatusCode().isError()) {
                    throw new BusinessRuleException("TAX_REGISTRY_UNAVAILABLE", "Nie udało się sprawdzić numeru: " + registerName
                            + " zwrócił błąd. Spróbuj ponownie za chwilę.");
                }
                return b;
            });
            return json.readTree(text == null || text.isBlank() ? "{}" : text);
        } catch (BusinessRuleException e) {
            throw e;
        } catch (RestClientException | tools.jackson.core.JacksonException e) {
            throw new BusinessRuleException("TAX_REGISTRY_UNAVAILABLE",
                    "Nie udało się sprawdzić numeru: " + registerName + " chwilowo nie odpowiada. Spróbuj ponownie za chwilę.");
        }
    }

    private static String text(JsonNode n) {
        if (n == null || n.isMissingNode() || n.isNull()) return null;
        String s = n.asString("").strip();
        return s.isEmpty() || s.equals("---") ? null : s;
    }
}
