package pl.shopivo.invoicing;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;

import java.time.Duration;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import pl.shopivo.support.ApiClient;
import pl.shopivo.support.FakeFakturownia;
import pl.shopivo.support.IntegrationTest;
import tools.jackson.databind.JsonNode;

/** Invoices through Fakturownia: issued automatically when an order is paid, by hand from the order, never twice. */
class InvoicingIT extends IntegrationTest {

    private static String base(String t) {
        return "/api/v1/tenants/" + t;
    }

    private static Map<String, Object> customer(String payment, String shippingId, boolean company) {
        Map<String, Object> c = new HashMap<>();
        c.put("email", "anna@example.com");
        c.put("phone", "+48 600 100 200");
        c.put("firstName", "Anna");
        c.put("lastName", "Klientka");
        c.put("shippingAddress", Map.of("name", "Anna Klientka", "line1", "ul. Piotrkowska 1", "postalCode", "90-001", "city", "Łódź", "countryCode", "PL"));
        if (company) c.put("billing", Map.of("invoice", true, "companyName", "Firma Anny Sp. z o.o.", "taxId", "5260001246"));
        c.put("shippingMethodId", shippingId);
        c.put("paymentMethod", payment);
        c.put("termsAccepted", true);
        c.put("marketingConsent", false);
        return c;
    }

    @Test
    void invoicesAreIssuedOnPaymentOnceAndByHand() throws Exception {
        FAKTUROWNIA.reset();
        ApiClient owner = registeredUser(uniqueEmail("fv"));
        String t = createStore(owner, "Sklep FV", uniqueSlug("fv"));
        String inv = base(t) + "/integrations/invoicing";
        Map<String, Object> v = new HashMap<>(Map.of("optionValues", Map.of(), "sku", "KUB-1", "priceMinor", 5000, "trackInventory", true,
                "allowBackorder", false, "initialStock", 20));
        String variant = owner.post(base(t) + "/products", Map.of("name", "Kubek", "status", "ACTIVE", "vatRateBps", 2300, "variants", List.of(v),
                "version", 0)).json().get("variants").get(0).get("id").asString();
        String shipping = owner.post(base(t) + "/shipping-methods", Map.of("name", "Kurier", "type", "COURIER", "priceMinor", 1500, "active", true,
                "version", 0)).json().get("id").asString();
        owner.put(base(t) + "/payment-settings", Map.of("bankTransferEnabled", true, "bankAccountNumber", "PL61109010140000071219812874",
                "bankAccountHolder", "Sklep FV", "codEnabled", true, "codFeeMinor", 500, "unpaidCancelDays", 7, "version", -1));

        assertThat(owner.get(inv).json().get("connected").asBoolean()).isFalse();
        assertThat(owner.put(inv, Map.of("domain", "zla domena!", "token", FakeFakturownia.TOKEN, "mode", "AUTO", "scope", "ALL", "sendEmail", true,
                "version", -1)).code()).isEqualTo("INVALID_DOMAIN");
        assertThat(owner.put(inv, Map.of("domain", FakeFakturownia.DOMAIN, "token", "zly-token-xyz", "mode", "AUTO", "scope", "ALL", "sendEmail", true,
                "version", -1)).code()).isEqualTo("FAKTUROWNIA_UNAUTHORIZED");
        var saved = owner.put(inv, Map.of("domain", "https://" + FakeFakturownia.DOMAIN + ".fakturownia.pl/", "token", FakeFakturownia.TOKEN,
                "mode", "AUTO", "scope", "ALL", "sendEmail", true, "version", -1));
        assertThat(saved.status()).as(saved.body()).isEqualTo(200);
        assertThat(saved.json().get("domain").asString()).as("pasted address is understood").isEqualTo(FakeFakturownia.DOMAIN);
        assertThat(saved.body()).doesNotContain(FakeFakturownia.TOKEN);

        // Bank transfer: no invoice until paid; when paid — issued by itself, paid, with delivery as a position
        var placed = owner.post(base(t) + "/orders", Map.of("lines", List.of(Map.of("variantId", variant, "quantity", 2)),
                "customer", customer("BANK_TRANSFER", shipping, true)));
        assertThat(placed.status()).as(placed.body()).isEqualTo(201);
        String orderId = placed.json().get("id").asString();
        assertThat(owner.get(base(t) + "/orders/" + orderId + "/invoice").status()).isEqualTo(204);
        long version = owner.get(base(t) + "/orders/" + orderId).json().get("version").asLong();
        assertThat(owner.post(base(t) + "/orders/" + orderId + "/paid", Map.of("version", version)).status()).isEqualTo(200);
        await().atMost(Duration.ofSeconds(10)).until(() -> owner.get(base(t) + "/orders/" + orderId + "/invoice").status() == 200);
        JsonNode invoice = owner.get(base(t) + "/orders/" + orderId + "/invoice").json();
        assertThat(invoice.get("status").asString()).isEqualTo("ISSUED");
        assertThat(invoice.get("number").asString()).startsWith("FV ");
        assertThat(invoice.get("pdfUrl").asString()).endsWith(".pdf").contains("/" + FakeFakturownia.DOMAIN + "/invoice/TOK");
        JsonNode sent = FAKTUROWNIA.calls("/invoices.json").stream().filter(c -> c.method().equals("POST")).findFirst().orElseThrow().body().get("invoice");
        assertThat(sent.get("kind").asString()).isEqualTo("vat");
        assertThat(sent.get("oid_unique").asString()).isEqualTo("yes");
        assertThat(sent.get("status").asString()).isEqualTo("paid");
        assertThat(sent.get("payment_type").asString()).isEqualTo("transfer");
        assertThat(sent.get("buyer_name").asString()).isEqualTo("Firma Anny Sp. z o.o.");
        assertThat(sent.get("buyer_tax_no").asString()).isEqualTo("5260001246");
        assertThat(sent.get("positions").get(0).get("name").asString()).isEqualTo("Kubek");
        assertThat(sent.get("positions").get(0).get("total_price_gross").asString()).isEqualTo("100.00");
        assertThat(sent.get("positions").get(0).get("tax").asInt()).isEqualTo(23);
        assertThat(sent.get("positions").get(1).get("name").asString()).isEqualTo("Dostawa: Kurier");
        assertThat(sent.get("positions").get(1).get("total_price_gross").asString()).isEqualTo("15.00");
        await().atMost(Duration.ofSeconds(5)).until(() -> !FAKTUROWNIA.calls("send_by_email.json").isEmpty());

        // Never twice: by hand → refused here; Fakturownia itself also refuses the same order number
        assertThat(owner.post(base(t) + "/orders/" + orderId + "/invoice", Map.of()).code()).isEqualTo("INVOICE_EXISTS");

        // Manual mode: nothing by itself; the button issues it; a failure is kept with Fakturownia's reason
        long sv = owner.get(inv).json().get("version").asLong();
        assertThat(owner.put(inv, Map.of("domain", FakeFakturownia.DOMAIN, "token", "", "mode", "MANUAL", "scope", "ALL", "sendEmail", false,
                "version", sv)).status()).as("empty token keeps the saved one").isEqualTo(200);
        String cod = owner.post(base(t) + "/orders", Map.of("lines", List.of(Map.of("variantId", variant, "quantity", 1)),
                "customer", customer("COD", shipping, false))).json().get("id").asString();
        var byHand = owner.post(base(t) + "/orders/" + cod + "/invoice", Map.of());
        assertThat(byHand.status()).as(byHand.body()).isEqualTo(200);
        assertThat(byHand.json().get("status").asString()).isEqualTo("ISSUED");
        JsonNode codSent = FAKTUROWNIA.byOid.values().stream().filter(x -> "cash_on_delivery".equals(x.path("payment_type").asString())).findFirst().orElseThrow();
        assertThat(codSent.get("buyer_first_name").asString()).isEqualTo("Anna");
        assertThat(codSent.get("payment_to_kind").asInt()).isEqualTo(7);
        assertThat(codSent.get("positions").get(2).get("name").asString()).isEqualTo("Opłata za pobranie");
        assertThat(owner.get(inv).json().get("issued").asInt()).isEqualTo(2);

        // Other stores: nothing
        ApiClient other = registeredUser(uniqueEmail("fv-obcy"));
        createStore(other, "Obcy", uniqueSlug("fv-obcy"));
        assertThat(other.get(base(t) + "/orders/" + orderId + "/invoice").status()).isEqualTo(404);
        assertThat(other.post(base(t) + "/orders/" + orderId + "/invoice", Map.of()).status()).isEqualTo(404);

        assertThat(owner.delete(inv).status()).isEqualTo(204);
        assertThat(owner.post(base(t) + "/orders/" + cod + "/invoice", Map.of()).code()).isEqualTo("INVOICING_NOT_CONFIGURED");
    }
}
