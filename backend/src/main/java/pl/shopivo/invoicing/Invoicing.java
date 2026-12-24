package pl.shopivo.invoicing;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Pattern;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;
import pl.shopivo.audit.AuditEntry;
import pl.shopivo.audit.AuditLog;
import pl.shopivo.invoicing.internal.FakturowniaClient;
import pl.shopivo.invoicing.internal.FakturowniaClient.FakturowniaException;
import pl.shopivo.orders.OrderModel.Address;
import pl.shopivo.orders.OrderModel.OrderItemView;
import pl.shopivo.orders.OrderModel.OrderStatus;
import pl.shopivo.orders.OrderModel.OrderView;
import pl.shopivo.orders.OrderModel.PaymentMethod;
import pl.shopivo.orders.OrderModel.PaymentStatus;
import pl.shopivo.orders.Orders;
import pl.shopivo.shared.crypto.SecretEncryptor;
import pl.shopivo.shared.error.BusinessRuleException;
import pl.shopivo.shared.error.ConflictException;
import pl.shopivo.shared.error.NotFoundException;
import pl.shopivo.shared.tenancy.TenantContext;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.ObjectNode;

/**
 * Invoices for store orders through the merchant's Fakturownia account. One invoice per order: the order number goes as
 * {@code oid} with {@code oid_unique}, so Fakturownia itself refuses a second one. Positions are what the customer paid
 * (gross, discount spread over the lines, per VAT rate), delivery and the cash-on-delivery fee at 23%.
 */
@Service
public class Invoicing {

    static final ZoneId WARSAW = ZoneId.of("Europe/Warsaw");
    private static final Pattern DOMAIN = Pattern.compile("^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$");
    private static final Pattern TOKEN = Pattern.compile("^[A-Za-z0-9_/-]{8,200}$");

    public enum Mode { AUTO, MANUAL }

    public enum Scope { ALL, COMPANY }

    public record Settings(boolean connected, String provider, String domain, Mode mode, Scope scope, boolean sendEmail, int issued, long version) {
    }

    public record InvoiceView(String status, String number, String viewUrl, String pdfUrl, String error, Instant createdAt) {
    }

    private record Account(String domain, String token, Mode mode, Scope scope, boolean sendEmail) {
    }

    private final JdbcTemplate jdbc;
    private final TransactionTemplate tx;
    private final FakturowniaClient api;
    private final SecretEncryptor encryptor;
    private final Orders orders;
    private final AuditLog auditLog;
    private final JsonMapper json;

    Invoicing(JdbcTemplate jdbc, TransactionTemplate tx, FakturowniaClient api, SecretEncryptor encryptor, Orders orders, AuditLog auditLog,
            JsonMapper json) {
        this.jdbc = jdbc;
        this.tx = tx;
        this.api = api;
        this.encryptor = encryptor;
        this.orders = orders;
        this.auditLog = auditLog;
        this.json = json;
    }

    private static String aad(UUID tenant) {
        return "invoicing:fakturownia:" + tenant;
    }

    private Account account() {
        UUID tenant = TenantContext.requireTenantId();
        return jdbc.query("select * from invoicing_accounts where tenant_id = ?", (rs, i) -> new Account(rs.getString("domain"),
                encryptor.decrypt(rs.getString("token_encrypted"), aad(tenant)), Mode.valueOf(rs.getString("mode")),
                Scope.valueOf(rs.getString("scope")), rs.getBoolean("send_email")), tenant).stream().findFirst().orElse(null);
    }

    public Settings settings() {
        UUID tenant = TenantContext.requireTenantId();
        var rows = jdbc.queryForList("select * from invoicing_accounts where tenant_id = ?", tenant);
        if (rows.isEmpty()) return new Settings(false, null, null, Mode.AUTO, Scope.ALL, true, 0, -1);
        var r = rows.getFirst();
        Integer issued = jdbc.queryForObject("select count(*) from order_invoices where tenant_id = ? and status = 'ISSUED'", Integer.class, tenant);
        return new Settings(true, (String) r.get("provider"), (String) r.get("domain"), Mode.valueOf((String) r.get("mode")),
                Scope.valueOf((String) r.get("scope")), (Boolean) r.get("send_email"), issued == null ? 0 : issued, ((Number) r.get("version")).longValue());
    }

    /**
     * Saves the account (the token is checked with Fakturownia first). An empty token keeps the saved one, so the
     * options can change without pasting it again.
     */
    public Settings save(String domain, String token, Mode mode, Scope scope, boolean sendEmail, long version, UUID actor) {
        String d = normalise(domain);
        if (!DOMAIN.matcher(d).matches()) {
            throw new BusinessRuleException("INVALID_DOMAIN", "Podaj adres konta Fakturowni, np. mojafirma (z adresu mojafirma.fakturownia.pl).");
        }
        String t = token == null ? "" : token.strip();
        Account current = account();
        if (t.isEmpty()) {
            if (current == null) throw new BusinessRuleException("INVALID_TOKEN", "Wklej token API z Fakturowni.");
            t = current.token();
        } else if (!TOKEN.matcher(t).matches()) {
            throw new BusinessRuleException("INVALID_TOKEN", "Token API wygląda nieprawidłowo — skopiuj go z Fakturowni jeszcze raz.");
        }
        if (current == null || !t.equals(current.token()) || !d.equals(current.domain())) {
            try {
                api.get(d, t, "/invoices.json?page=1&per_page=1");
            } catch (FakturowniaException e) {
                throw new BusinessRuleException("FAKTUROWNIA_" + e.code(), e.getMessage());
            }
        }
        UUID tenant = TenantContext.requireTenantId();
        String enc = encryptor.encrypt(t, aad(tenant));
        tx.executeWithoutResult(s -> {
            int n = version < 0
                    ? jdbc.update("""
                            insert into invoicing_accounts (tenant_id, provider, domain, token_encrypted, mode, scope, send_email)
                            values (?, 'FAKTUROWNIA', ?, ?, ?, ?, ?) on conflict (tenant_id) do nothing
                            """, tenant, d, enc, mode.name(), scope.name(), sendEmail)
                    : jdbc.update("""
                            update invoicing_accounts set domain = ?, token_encrypted = ?, mode = ?, scope = ?, send_email = ?, updated_at = now(),
                            version = version + 1 where tenant_id = ? and version = ?
                            """, d, enc, mode.name(), scope.name(), sendEmail, tenant, version);
            if (n == 0) throw new ConflictException("VERSION_CONFLICT", "Ustawienia faktur zmieniono w innym oknie. Odśwież stronę.");
            auditLog.record(AuditEntry.tenant("invoicing.configured", tenant, "integration", "fakturownia").with(Map.of("mode", mode.name())));
        });
        return settings();
    }

    public void disconnect(UUID actor) {
        UUID tenant = TenantContext.requireTenantId();
        if (jdbc.update("delete from invoicing_accounts where tenant_id = ?", tenant) == 0) throw new NotFoundException("Faktury nie są skonfigurowane.");
        auditLog.record(AuditEntry.tenant("invoicing.disconnected", tenant, "integration", "fakturownia"));
    }

    private static String normalise(String domain) {
        String d = domain == null ? "" : domain.strip().toLowerCase(java.util.Locale.ROOT);
        d = d.replaceFirst("^https?://", "").replaceFirst("/.*$", "").replaceFirst("\\.fakturownia\\.pl$", "");
        return d;
    }

    public InvoiceView invoiceOf(UUID orderId) {
        return jdbc.query("select * from order_invoices where tenant_id = ? and order_id = ?", (rs, i) -> new InvoiceView(rs.getString("status"),
                rs.getString("number"), rs.getString("view_url"), rs.getString("pdf_url"), rs.getString("error"),
                rs.getTimestamp("created_at").toInstant()), TenantContext.requireTenantId(), orderId).stream().findFirst().orElse(null);
    }

    /** The invoice of an order of this store (404 for an unknown order). */
    public InvoiceView invoiceForOrder(UUID orderId) {
        orders.get(orderId);
        return invoiceOf(orderId);
    }

    /** "Wystaw fakturę" on the order (also after a failed automatic attempt). */
    public InvoiceView issue(UUID orderId, UUID actor) {
        Account a = account();
        if (a == null) throw new BusinessRuleException("INVOICING_NOT_CONFIGURED", "Najpierw połącz Fakturownię w Integracjach.");
        OrderView o = orders.get(orderId);
        if (o.status() == OrderStatus.CANCELED) throw new BusinessRuleException("ORDER_CANCELED", "Zamówienie jest anulowane — faktury nie wystawiamy.");
        InvoiceView existing = invoiceOf(orderId);
        if (existing != null && "ISSUED".equals(existing.status())) throw new BusinessRuleException("INVOICE_EXISTS", "Faktura do tego zamówienia już jest.");
        return issue(a, o);
    }

    /** After a payment (or completing a cash-on-delivery order): issued by itself when the store wants that. */
    public void issueAutomatically(UUID orderId) {
        Account a = account();
        if (a == null || a.mode() != Mode.AUTO) return;
        OrderView o = orders.get(orderId);
        if (o.status() == OrderStatus.CANCELED) return;
        boolean settled = o.paymentStatus() == PaymentStatus.PAID || (o.paymentMethod() == PaymentMethod.COD && o.status() == OrderStatus.COMPLETED);
        if (!settled) return;
        if (a.scope() == Scope.COMPANY && (o.billing() == null || !o.billing().invoice())) return;
        if (invoiceOf(orderId) != null) return; // issued already, or failed (the merchant retries by hand)
        issue(a, o);
    }

    private InvoiceView issue(Account a, OrderView o) {
        UUID tenant = TenantContext.requireTenantId();
        ObjectNode body = json.createObjectNode();
        body.set("invoice", invoice(o));
        InvoiceView result;
        try {
            JsonNode inv = api.post(a.domain(), a.token(), "/invoices.json", body);
            String token = inv.path("token").asString("");
            String view = token.isEmpty() ? null : api.base(a.domain()) + "/invoice/" + token;
            result = new InvoiceView("ISSUED", inv.path("number").asString(null), view, view == null ? null : view + ".pdf", null, Instant.now());
            save(tenant, o.id(), result, inv.path("id").asString(null));
            if (a.sendEmail() && o.email() != null) {
                try {
                    api.post(a.domain(), a.token(), "/invoices/" + inv.path("id").asLong() + "/send_by_email.json", json.createObjectNode());
                } catch (FakturowniaException e) {
                    // the invoice exists; sending can be repeated from Fakturownia
                }
            }
        } catch (FakturowniaException e) {
            result = new InvoiceView("FAILED", null, null, null, e.getMessage(), Instant.now());
            save(tenant, o.id(), result, null);
        }
        return result;
    }

    private void save(UUID tenant, UUID orderId, InvoiceView v, String externalId) {
        jdbc.update("""
                insert into order_invoices (tenant_id, order_id, provider, status, external_id, number, view_url, pdf_url, error)
                values (?, ?, 'FAKTUROWNIA', ?, ?, ?, ?, ?, ?)
                on conflict (tenant_id, order_id) do update set status = excluded.status, external_id = excluded.external_id,
                    number = excluded.number, view_url = excluded.view_url, pdf_url = excluded.pdf_url, error = excluded.error, updated_at = now()
                """, tenant, orderId, v.status(), externalId, v.number(), v.viewUrl(), v.pdfUrl(), v.error());
    }

    /** The invoice body: buyer, dates, payment and positions of what the customer paid (gross). */
    ObjectNode invoice(OrderView o) {
        ObjectNode i = json.createObjectNode();
        LocalDate sold = o.createdAt().atZone(WARSAW).toLocalDate();
        i.put("kind", "vat").put("oid", String.valueOf(o.number())).put("oid_unique", "yes")
                .put("sell_date", sold.toString()).put("issue_date", LocalDate.now(WARSAW).toString()).put("currency", o.currency());
        i.put("payment_type", switch (o.paymentMethod()) {
            case BANK_TRANSFER -> "transfer";
            case COD -> "cash_on_delivery";
            case ONLINE -> "card";
            case MANUAL, GIFT_CARD -> "off";
        });
        if (o.paymentStatus() == PaymentStatus.PAID) {
            i.put("status", "paid").put("payment_to_kind", "off");
            if (o.paidAt() != null) i.put("paid_date", o.paidAt().atZone(WARSAW).toLocalDate().toString());
        } else {
            i.put("payment_to_kind", 7);
        }
        boolean company = o.billing() != null && o.billing().invoice() && o.billing().companyName() != null && !o.billing().companyName().isBlank();
        Address addr = company && o.billing().address() != null ? o.billing().address() : o.shippingAddress();
        if (company) {
            i.put("buyer_company", "1").put("buyer_name", o.billing().companyName());
            if (o.billing().taxId() != null && !o.billing().taxId().isBlank()) i.put("buyer_tax_no", o.billing().taxId());
        } else {
            i.put("buyer_company", "0").put("buyer_first_name", nz(o.firstName())).put("buyer_last_name", nz(o.lastName()))
                    .put("buyer_name", (nz(o.firstName()) + " " + nz(o.lastName())).strip());
        }
        if (o.email() != null) i.put("buyer_email", o.email());
        if (addr != null) {
            i.put("buyer_street", (nz(addr.line1()) + (addr.line2() == null || addr.line2().isBlank() ? "" : " " + addr.line2())).strip())
                    .put("buyer_post_code", nz(addr.postalCode())).put("buyer_city", nz(addr.city()))
                    .put("buyer_country", addr.countryCode() == null ? "PL" : addr.countryCode());
        }
        ArrayNode positions = i.putArray("positions");
        Map<UUID, Long> discounts = itemDiscounts(o.id());
        for (OrderItemView item : o.items()) {
            long paid = item.lineTotalMinor() - discounts.getOrDefault(item.id(), 0L);
            String name = item.variantTitle() == null || item.variantTitle().isBlank() ? item.name() : item.name() + " (" + item.variantTitle() + ")";
            ObjectNode p = positions.addObject().put("name", name).put("quantity", item.quantity()).put("quantity_unit", "szt")
                    .put("tax", item.vatRateBps() / 100).put("total_price_gross", amount(paid));
            if (item.sku() != null) p.put("code", item.sku());
        }
        if (o.shippingMinor() > 0) {
            positions.addObject().put("name", "Dostawa" + (o.shippingMethodName() == null ? "" : ": " + o.shippingMethodName()))
                    .put("quantity", 1).put("quantity_unit", "usł").put("tax", 23).put("total_price_gross", amount(o.shippingMinor()));
        }
        if (o.paymentFeeMinor() > 0) {
            positions.addObject().put("name", "Opłata za pobranie").put("quantity", 1).put("quantity_unit", "usł").put("tax", 23)
                    .put("total_price_gross", amount(o.paymentFeeMinor()));
        }
        if (o.giftFeeMinor() > 0) {
            positions.addObject().put("name", "Liścik do prezentu").put("quantity", 1).put("quantity_unit", "usł").put("tax", 23)
                    .put("total_price_gross", amount(o.giftFeeMinor()));
        }
        if (o.giftWrapFeeMinor() > 0) {
            positions.addObject().put("name", "Pakowanie na prezent").put("quantity", 1).put("quantity_unit", "usł").put("tax", 23)
                    .put("total_price_gross", amount(o.giftWrapFeeMinor()));
        }
        return i;
    }

    /** The order's discount (code, automatic) spread over its lines, as stored with the order. */
    private Map<UUID, Long> itemDiscounts(UUID orderId) {
        Map<UUID, Long> out = new HashMap<>();
        jdbc.query("select id, discount_minor from order_items where tenant_id = ? and order_id = ?",
                rs -> {
                    out.put(rs.getObject(1, UUID.class), rs.getLong(2));
                }, TenantContext.requireTenantId(), orderId);
        return out;
    }

    private static String nz(String s) {
        return s == null ? "" : s.strip();
    }

    private static String amount(long minor) {
        return String.format(java.util.Locale.ROOT, "%d.%02d", minor / 100, Math.abs(minor % 100));
    }
}
