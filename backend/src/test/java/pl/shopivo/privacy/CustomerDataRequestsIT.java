package pl.shopivo.privacy;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import pl.shopivo.shared.tenancy.TenantContext;
import pl.shopivo.support.ApiClient;
import pl.shopivo.support.IntegrationTest;

class CustomerDataRequestsIT extends IntegrationTest {

    @Autowired
    JdbcTemplate jdbc;

    private static String base(String tenant) {
        return "/api/v1/tenants/" + tenant;
    }

    private String product(ApiClient owner, String t) {
        Map<String, Object> v = new HashMap<>();
        v.put("optionValues", Map.of());
        v.put("sku", "WAZ-1");
        v.put("priceMinor", 12000);
        v.put("trackInventory", false);
        v.put("allowBackorder", false);
        v.put("initialStock", 0);
        var res = owner.post(base(t) + "/products", Map.of("name", "Wazon", "status", "ACTIVE", "type", "PHYSICAL", "variants", List.of(v), "version", 0));
        assertThat(res.status()).as(res.body()).isEqualTo(201);
        return res.json().get("variants").get(0).get("id").asString();
    }

    private String order(ApiClient owner, String t, String variant, String shippingId, String email) {
        Map<String, Object> c = new HashMap<>();
        c.put("email", email);
        c.put("phone", "+48 600 100 200");
        c.put("firstName", "Anna");
        c.put("lastName", "Klientka");
        c.put("shippingAddress", Map.of("name", "Anna Klientka", "line1", "ul. Piotrkowska 1", "postalCode", "90-001", "city", "Łódź", "countryCode", "PL"));
        c.put("shippingMethodId", shippingId);
        c.put("paymentMethod", "COD");
        c.put("termsAccepted", true);
        c.put("marketingConsent", false);
        var res = owner.post(base(t) + "/orders", Map.of("lines", List.of(Map.of("variantId", variant, "quantity", 1)), "customer", c));
        assertThat(res.status()).as(res.body()).isEqualTo(201);
        return res.json().get("id").asString();
    }

    @Test
    void storeExportsAndErasesItsCustomersData() {
        ApiClient owner = registeredUser(uniqueEmail("rodo-store"));
        String t = createStore(owner, "Sklep RODO", uniqueSlug("rodo"));
        String variant = product(owner, t);
        var shipping = owner.post(base(t) + "/shipping-methods", Map.of("name", "Kurier", "type", "COURIER", "priceMinor", 1599, "active", true, "version", 0));
        assertThat(shipping.status()).as(shipping.body()).isEqualTo(201);
        var payments = owner.put(base(t) + "/payment-settings", Map.of("bankTransferEnabled", false, "codEnabled", true, "codFeeMinor", 0, "unpaidCancelDays", 7, "version", -1));
        assertThat(payments.status()).as(payments.body()).isEqualTo(200);

        String email = "anna.rodo@example.com";
        String orderId = order(owner, t, variant, shipping.json().get("id").asString(), email);
        order(owner, t, variant, shipping.json().get("id").asString(), "ktos.inny@example.com");
        UUID tenant = UUID.fromString(t);
        UUID customerId = TenantContext.callAsSystem(() -> jdbc.queryForObject(
                "select id from customers where tenant_id = ? and lower(email) = ?", UUID.class, tenant, email));
        UUID productId = TenantContext.callAsSystem(() -> jdbc.queryForObject(
                "select id from products where tenant_id = ? limit 1", UUID.class, tenant));

        TenantContext.callAsSystem(() -> {
            jdbc.update("insert into customer_accounts (id, tenant_id, email, password_hash, first_name, last_name) values (?, ?, ?, '$2a$10$x', 'Anna', 'Klientka')",
                    UUID.randomUUID(), tenant, email);
            jdbc.update("insert into newsletter_subscribers (id, tenant_id, email, status, confirmed_at) values (?, ?, ?, 'CONFIRMED', now())",
                    UUID.randomUUID(), tenant, email);
            jdbc.update("insert into store_messages (id, tenant_id, name, email, message) values (?, ?, 'Anna', ?, 'Gdzie paczka?')",
                    UUID.randomUUID(), tenant, "Anna.Rodo@example.com");
            jdbc.update("insert into product_reviews (id, tenant_id, product_id, order_id, author_name, rating, body, status) values (?, ?, ?, ?, 'Anna K.', 5, 'Super', 'APPROVED')",
                    UUID.randomUUID(), tenant, productId, UUID.fromString(orderId));
            return null;
        });

        String path = base(t) + "/customers/" + customerId + "/privacy";
        var export = owner.get(path + "/export");
        assertThat(export.status()).as(export.body()).isEqualTo(200);
        assertThat(export.raw().getHeader("Content-Disposition")).contains("attachment").contains("dane-klienta-");
        assertThat(export.json().get("customer").get("email").asString()).isEqualTo(email);
        assertThat(export.json().get("orders").size()).isEqualTo(1);
        assertThat(export.json().get("orders").get(0).get("items").get(0).get("name").asString()).isEqualTo("Wazon");
        assertThat(export.json().get("orders").get(0).get("shippingAddress").get("city").asString()).isEqualTo("Łódź");
        assertThat(export.json().get("storeAccount").get("email").asString()).isEqualTo(email);
        assertThat(export.json().get("newsletter").size()).isEqualTo(1);
        assertThat(export.json().get("contactMessages").get(0).get("message").asString()).isEqualTo("Gdzie paczka?");
        assertThat(export.json().get("reviews").get(0).get("body").asString()).isEqualTo("Super");
        assertThat(export.body()).doesNotContain("ktos.inny").doesNotContain("$2a$").doesNotContain("passwordHash");

        // Confirmation must be the customer's own email
        var wrong = owner.post(path + "/erase", Map.of("email", "inny@example.com"));
        assertThat(wrong.status()).isEqualTo(422);
        assertThat(wrong.code()).isEqualTo("CONFIRMATION_MISMATCH");

        // Another store can't reach this customer
        ApiClient stranger = registeredUser(uniqueEmail("rodo-other"));
        String other = createStore(stranger, "Inny sklep", uniqueSlug("rodo-other"));
        assertThat(stranger.get(base(other) + "/customers/" + customerId + "/privacy/export").status()).isEqualTo(404);
        assertThat(stranger.post(base(t) + "/customers/" + customerId + "/privacy/erase", Map.of("email", email)).status()).isEqualTo(404);

        var erased = owner.post(path + "/erase", Map.of("email", "ANNA.rodo@example.com"));
        assertThat(erased.status()).as(erased.body()).isEqualTo(200);
        assertThat(erased.json().get("accounts").asInt()).isEqualTo(1);
        assertThat(erased.json().get("newsletter").asInt()).isEqualTo(1);
        assertThat(erased.json().get("messages").asInt()).isEqualTo(1);
        assertThat(erased.json().get("reviews").asInt()).isEqualTo(1);
        assertThat(erased.json().get("orders").asInt()).isEqualTo(1);

        TenantContext.callAsSystem(() -> {
            assertThat(jdbc.queryForObject("select count(*) from customers where id = ?", Integer.class, customerId)).isZero();
            assertThat(jdbc.queryForObject("select count(*) from customer_accounts where tenant_id = ? and email = ?", Integer.class, tenant, email)).isZero();
            assertThat(jdbc.queryForObject("select count(*) from newsletter_subscribers where tenant_id = ? and lower(email) = ?", Integer.class, tenant, email)).isZero();
            assertThat(jdbc.queryForObject("select count(*) from store_messages where tenant_id = ?", Integer.class, tenant)).isZero();
            assertThat(jdbc.queryForObject("select author_name from product_reviews where tenant_id = ?", String.class, tenant)).isEqualTo("Klient sklepu");
            // the sales record stays: it's a document the store must keep
            assertThat(jdbc.queryForObject("select customer_id is null from orders where id = ?", Boolean.class, UUID.fromString(orderId))).isTrue();
            assertThat(jdbc.queryForObject("select count(*) from customers where tenant_id = ?", Integer.class, tenant)).isEqualTo(1);
            assertThat(jdbc.queryForObject("select count(*) from audit_logs where tenant_id = ? and action in ('customer.data_exported','customer.erased')",
                    Integer.class, tenant)).isEqualTo(2);
            return null;
        });
        assertThat(owner.get(path + "/export").status()).isEqualTo(404);
    }
}
