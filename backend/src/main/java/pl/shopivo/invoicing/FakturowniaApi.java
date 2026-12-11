package pl.shopivo.invoicing;

import org.springframework.stereotype.Component;
import pl.shopivo.invoicing.internal.FakturowniaClient;
import pl.shopivo.invoicing.internal.FakturowniaClient.FakturowniaException;
import tools.jackson.databind.JsonNode;

/**
 * Fakturownia API for other modules (e.g. platform invoices for subscriptions). Errors become {@link Failure} with a
 * message safe to store and show; the token is never logged.
 */
@Component
public class FakturowniaApi {

    public static class Failure extends RuntimeException {
        private final String code;

        Failure(String code, String message) {
            super(message);
            this.code = code;
        }

        public String code() {
            return code;
        }
    }

    private final FakturowniaClient client;

    FakturowniaApi(FakturowniaClient client) {
        this.client = client;
    }

    /** The account's public address, e.g. for invoice links ({@code <base>/invoice/<token>}). */
    public String base(String domain) {
        return client.base(domain);
    }

    /** Creates an invoice ({@code POST /invoices.json} with {@code {"invoice": …}}) and returns Fakturownia's answer. */
    public JsonNode createInvoice(String domain, String token, JsonNode request) {
        try {
            return client.post(domain, token, "/invoices.json", request);
        } catch (FakturowniaException e) {
            throw new Failure(e.code(), e.getMessage());
        }
    }
}
