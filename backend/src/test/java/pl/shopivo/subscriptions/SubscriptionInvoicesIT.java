package pl.shopivo.subscriptions;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import java.time.Duration;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.TestPropertySource;
import pl.shopivo.payments.internal.FakeGatewayAccess;
import pl.shopivo.shared.tenancy.TenantContext;
import pl.shopivo.subscriptions.internal.PlatformInvoices;
import pl.shopivo.support.ApiClient;
import pl.shopivo.support.FakeFakturownia;
import pl.shopivo.support.IntegrationTest;
import tools.jackson.databind.JsonNode;

/** A paid subscription charge gets a VAT invoice from the operator's Fakturownia account, once, shown in the panel. */
@TestPropertySource(properties = {
        "shopivo.billing.invoices.fakturownia-domain=" + FakeFakturownia.DOMAIN,
        "shopivo.billing.invoices.fakturownia-token=" + FakeFakturownia.TOKEN})
class SubscriptionInvoicesIT extends IntegrationTest {

    private static final String SECRET = "test-billing-secret";

    @Autowired
    JdbcTemplate jdbc;
    @Autowired
    PlatformInvoices invoices;

    @BeforeEach
    void configureOperator() {
        ApiClient admin = login("admin@shopivo.test", "Platforma!Testowa-2026");
        assertThat(admin.put("/api/v1/admin/payment-providers/fake",
                Map.of("enabled", true, "sandbox", true, "credentials", Map.of("secret", SECRET))).status()).isEqualTo(200);
        assertThat(admin.post("/api/v1/admin/payment-providers/fake/activate", Map.of()).status()).isEqualTo(200);
    }

    @Test
    void paidChargeIsInvoicedOnceToTheStoreCompany() throws Exception {
        ApiClient owner = registeredUser(uniqueEmail("subinv"));
        String tenant = createStore(owner, "Sklep z Fakturą", uniqueSlug("subinv"));
        String base = "/api/v1/tenants/" + tenant;
        JsonNode settings = owner.get(base + "/store/settings").json();
        var saved = owner.put(base + "/store/settings", Map.ofEntries(Map.entry("legalCompanyName", "Pracownia Anny Sp. z o.o."),
                Map.entry("taxId", "526-000-12-46"), Map.entry("addressLine1", "ul. Prosta 1"), Map.entry("postalCode", "00-001"),
                Map.entry("city", "Warszawa"), Map.entry("countryCode", "PL"), Map.entry("pricesIncludeTax", true),
                Map.entry("version", settings.get("version").asLong())));
        assertThat(saved.status()).as(saved.body()).isEqualTo(200);

        var checkout = owner.post(base + "/subscription/checkout", Map.of("planCode", "BUSINESS", "interval", "MONTH"));
        assertThat(checkout.status()).as(checkout.body()).isEqualTo(200);
        JsonNode charge = checkout.json().get("charge");
        String chargeId = charge.get("id").asString();
        long total = charge.get("totalMinor").asLong();
        assertThat(pay(chargeId, total)).isEqualTo(200);

        await().atMost(Duration.ofSeconds(10)).until(() -> FAKTUROWNIA.byOid.containsKey(chargeId));
        JsonNode sent = FAKTUROWNIA.byOid.get(chargeId);
        assertThat(sent.get("oid_unique").asString()).isEqualTo("yes");
        assertThat(sent.get("status").asString()).isEqualTo("paid");
        assertThat(sent.get("buyer_name").asString()).isEqualTo("Pracownia Anny Sp. z o.o.");
        assertThat(sent.get("buyer_tax_no").asString()).isEqualTo("5260001246");
        assertThat(sent.get("buyer_city").asString()).isEqualTo("Warszawa");
        JsonNode position = sent.get("positions").get(0);
        assertThat(position.get("name").asString()).contains("plan").contains("okres");
        assertThat(position.get("tax").asString()).isEqualTo("23");
        assertThat(position.get("total_price_gross").asString()).isEqualTo(String.format("%d.%02d", total / 100, total % 100));

        // The merchant sees the invoice next to the payment
        await().atMost(Duration.ofSeconds(5)).until(() -> invoiceOf(owner.get(base + "/subscription/charges").json(), chargeId) != null);
        JsonNode listed = invoiceOf(owner.get(base + "/subscription/charges").json(), chargeId);
        assertThat(listed.get("invoiceStatus").asString()).isEqualTo("ISSUED");
        assertThat(listed.get("invoiceNumber").asString()).startsWith("FV ");
        assertThat(listed.get("invoiceUrl").asString()).contains("/invoice/TOK");

        // Issuing again (duplicate event, retry job) does not call Fakturownia a second time
        long before = invoiceCalls(chargeId);
        TenantContext.runInTenant(UUID.fromString(tenant), () -> invoices.issue(UUID.fromString(chargeId)));
        invoices.retry();
        assertThat(invoiceCalls(chargeId)).isEqualTo(before);

        // A failed attempt is retried; a rejection (here: the oid already exists) is final and its reason is kept
        TenantContext.runAsSystem(() -> jdbc.update("update subscription_invoices set status = 'FAILED', attempts = 1, "
                + "updated_at = now() - interval '1 hour' where charge_id = ?::uuid", chargeId));
        TenantContext.runAsSystem(() -> jdbc.update("update subscription_charges set paid_at = now() - interval '1 hour' where id = ?::uuid", chargeId));
        invoices.retry();
        assertThat(invoiceCalls(chargeId)).isEqualTo(before + 1);
        Map<String, Object> row = TenantContext.callAsSystem(() -> jdbc.queryForMap(
                "select status, attempts, error from subscription_invoices where charge_id = ?::uuid", chargeId));
        assertThat(row.get("status")).isEqualTo("FAILED");
        assertThat(((Number) row.get("attempts")).intValue()).isEqualTo(5);
        assertThat((String) row.get("error")).contains("oid");
        invoices.retry();
        assertThat(invoiceCalls(chargeId)).isEqualTo(before + 1);

        // Platform staff see the failed invoice with its reason; an administrator can ask for another attempt
        ApiClient admin = login("admin@shopivo.test", "Platforma!Testowa-2026");
        JsonNode failed = admin.get("/api/v1/admin/billing/invoices?status=FAILED&q=" + "Sklep z Fakturą").json();
        assertThat(failed.get("enabled").asBoolean()).isTrue();
        assertThat(failed.get("counts").get("FAILED").asLong()).isGreaterThanOrEqualTo(1);
        JsonNode item = failed.get("page").get("items").get(0);
        assertThat(item.get("chargeId").asString()).isEqualTo(chargeId);
        assertThat(item.get("tenantId").asString()).isEqualTo(tenant);
        assertThat(item.get("error").asString()).contains("oid");
        assertThat(admin.get("/api/v1/admin/billing/invoices?status=WRONG").code()).isEqualTo("INVALID_STATUS");

        String supportEmail = uniqueEmail("wspfv");
        registeredUser(supportEmail);
        admin.post("/api/v1/admin/staff", Map.of("email", supportEmail, "role", "PLATFORM_SUPPORT"));
        ApiClient support = login(supportEmail, PASSWORD);
        assertThat(support.get("/api/v1/admin/billing/invoices").status()).isEqualTo(200);
        assertThat(support.post("/api/v1/admin/billing/invoices/" + chargeId + "/retry", null).status()).isEqualTo(403);
        assertThat(owner.get("/api/v1/admin/billing/invoices").status()).isEqualTo(403);

        assertThat(admin.post("/api/v1/admin/billing/invoices/" + chargeId + "/retry", null).status()).isEqualTo(204);
        assertThat(invoiceCalls(chargeId)).isEqualTo(before + 2);
        assertThat(admin.get("/api/v1/admin/audit-logs?action=admin.billing.invoice_retry").body()).contains(chargeId);
    }

    private long invoiceCalls(String chargeId) {
        return FAKTUROWNIA.calls("/invoices.json").stream()
                .filter(c -> c.body() != null && chargeId.equals(c.body().path("invoice").path("oid").asString(""))).count();
    }

    private static JsonNode invoiceOf(JsonNode charges, String chargeId) {
        for (JsonNode c : charges) {
            if (c.get("id").asString().equals(chargeId) && c.hasNonNull("invoiceStatus")) return c;
        }
        return null;
    }

    private int pay(String chargeId, long amount) throws Exception {
        String body = jsonMapper.writeValueAsString(Map.of("externalId", chargeId + "_abc", "paymentId", "pay-" + UUID.randomUUID(),
                "status", "PAID", "amount", amount, "currency", "PLN"));
        return mvc.perform(post("/api/v1/webhooks/billing/fake").contentType(MediaType.APPLICATION_JSON).content(body)
                .header("X-Fake-Signature", FakeGatewayAccess.sign(body, SECRET))).andReturn().getResponse().getStatus();
    }
}
