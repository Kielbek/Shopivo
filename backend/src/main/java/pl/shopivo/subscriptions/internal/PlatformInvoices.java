package pl.shopivo.subscriptions.internal;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Async;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;
import org.springframework.transaction.support.TransactionTemplate;
import pl.shopivo.invoicing.FakturowniaApi;
import pl.shopivo.shared.error.BusinessRuleException;
import pl.shopivo.shared.web.PageResponse;
import pl.shopivo.shared.tenancy.TenantContext;
import pl.shopivo.stores.StoreSettingsView;
import pl.shopivo.stores.StoreView;
import pl.shopivo.stores.Stores;
import pl.shopivo.subscriptions.BillingProperties;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;

/**
 * VAT invoices for paid subscription charges, issued from the platform operator's Fakturownia account
 * ({@code shopivo.billing.invoices.*}). The seller, numbering and KSeF submission come from that account; the buyer is
 * the store's company data ("Dane firmy"). The charge id is the invoice {@code oid} with {@code oid_unique}, so
 * Fakturownia itself refuses a duplicate. Failed attempts are retried by a job; validation errors are not.
 */
@Component
public class PlatformInvoices {

    public record InvoiceLink(String status, String number, String viewUrl) {
    }

    /** One paid charge as the platform staff see it; status MISSING means no invoice row yet. */
    public record AdminRow(UUID chargeId, UUID tenantId, String storeName, String chargeNumber, long totalMinor, String currency,
            Instant paidAt, String status, String number, String viewUrl, String pdfUrl, String error, int attempts) {
    }

    public record AdminList(boolean enabled, Map<String, Long> counts, PageResponse<AdminRow> page) {
    }

    static final int MAX_ATTEMPTS = 5;
    private static final Logger log = LoggerFactory.getLogger(PlatformInvoices.class);
    private static final ZoneId WARSAW = ZoneId.of("Europe/Warsaw");
    private static final DateTimeFormatter DATE = DateTimeFormatter.ofPattern("d.MM.yyyy").withZone(WARSAW);

    private final BillingProperties.Invoices config;
    private final FakturowniaApi api;
    private final ChargeRepository charges;
    private final Stores stores;
    private final JdbcTemplate jdbc;
    private final TransactionTemplate tx;
    private final JsonMapper json;

    PlatformInvoices(BillingProperties properties, FakturowniaApi api, ChargeRepository charges, Stores stores,
            JdbcTemplate jdbc, TransactionTemplate tx, JsonMapper json) {
        this.config = properties.invoices();
        this.api = api;
        this.charges = charges;
        this.stores = stores;
        this.jdbc = jdbc;
        this.tx = tx;
        this.json = json;
    }

    @Async
    @TransactionalEventListener
    void on(SubscriptionNotice notice) {
        if (notice.type() != SubscriptionNotice.Type.PAYMENT_RECEIVED || notice.chargeId() == null || !config.enabled()) return;
        TenantContext.runInTenant(notice.tenantId(), () -> issue(notice.chargeId()));
    }

    /** Retries failed or interrupted invoices and catches payments whose event was lost (e.g. a restart). */
    @Scheduled(fixedDelayString = "${shopivo.billing.invoices.retry-interval:PT30M}", initialDelayString = "PT3M")
    public void retry() {
        if (!config.enabled()) return;
        List<Map<String, Object>> due = TenantContext.callAsSystem(() -> tx.execute(s -> jdbc.queryForList("""
                select c.id, c.tenant_id from subscription_charges c
                left join subscription_invoices i on i.charge_id = c.id
                where c.status = 'PAID' and c.total_minor > 0
                  and c.paid_at > now() - interval '30 days' and c.paid_at < now() - interval '10 minutes'
                  and (i.charge_id is null
                       or (i.status = 'FAILED' and i.attempts < ? and i.updated_at < now() - interval '20 minutes')
                       or (i.status = 'PENDING' and i.updated_at < now() - interval '1 hour'))
                limit 100
                """, MAX_ATTEMPTS)));
        for (Map<String, Object> row : due) {
            TenantContext.runInTenant((UUID) row.get("tenant_id"), () -> issue((UUID) row.get("id")));
        }
    }

    /** Invoices of the current tenant's charges, by charge id. */
    public Map<UUID, InvoiceLink> ofCurrentTenant() {
        Map<UUID, InvoiceLink> out = new HashMap<>();
        jdbc.query("select charge_id, status, number, view_url from subscription_invoices where tenant_id = ?",
                rs -> {
                    out.put(rs.getObject(1, UUID.class), new InvoiceLink(rs.getString(2), rs.getString(3), rs.getString(4)));
                }, TenantContext.requireTenantId());
        return out;
    }

    /** Paid charges of all stores with their invoice, newest first. Call as system (reads across tenants). */
    public AdminList adminList(String status, String query, int page, int size) {
        StringBuilder where = new StringBuilder(" where c.status = 'PAID' and c.total_minor > 0");
        List<Object> args = new ArrayList<>();
        if ("MISSING".equals(status)) {
            where.append(" and i.charge_id is null");
        } else if (status != null && !status.isBlank()) {
            where.append(" and i.status = ?");
            args.add(status);
        }
        if (query != null && !query.isBlank()) {
            where.append(" and (t.name ilike ? or c.number ilike ? or i.number ilike ?)");
            String like = "%" + query.strip().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%";
            args.add(like);
            args.add(like);
            args.add(like);
        }
        String from = " from subscription_charges c join tenants t on t.id = c.tenant_id"
                + " left join subscription_invoices i on i.charge_id = c.id";
        Long total = jdbc.queryForObject("select count(*)" + from + where, Long.class, args.toArray());
        List<Object> pageArgs = new ArrayList<>(args);
        pageArgs.add(size);
        pageArgs.add((long) page * size);
        List<AdminRow> rows = jdbc.query("select c.id, c.tenant_id, t.name, c.number, c.total_minor, c.currency, c.paid_at,"
                + " coalesce(i.status, 'MISSING') as status, i.number as invoice_number, i.view_url, i.pdf_url, i.error,"
                + " coalesce(i.attempts, 0) as attempts" + from + where + " order by c.paid_at desc nulls last, c.id limit ? offset ?",
                (rs, n) -> new AdminRow(rs.getObject("id", UUID.class), rs.getObject("tenant_id", UUID.class), rs.getString("name"),
                        rs.getString("number"), rs.getLong("total_minor"), rs.getString("currency"),
                        rs.getTimestamp("paid_at") == null ? null : rs.getTimestamp("paid_at").toInstant(), rs.getString("status"),
                        rs.getString("invoice_number"), rs.getString("view_url"), rs.getString("pdf_url"), rs.getString("error"),
                        rs.getInt("attempts")),
                pageArgs.toArray());
        Map<String, Long> counts = new LinkedHashMap<>();
        for (String k : List.of("ISSUED", "PENDING", "FAILED", "MISSING")) counts.put(k, 0L);
        jdbc.query("select coalesce(i.status, 'MISSING') as s, count(*) as n from subscription_charges c"
                + " left join subscription_invoices i on i.charge_id = c.id where c.status = 'PAID' and c.total_minor > 0 group by 1",
                rs -> {
                    counts.put(rs.getString("s"), rs.getLong("n"));
                });
        long t = total == null ? 0 : total;
        return new AdminList(config.enabled(), counts, new PageResponse<>(rows, page, size, t, (int) ((t + size - 1) / size)));
    }

    /**
     * Platform administrator asks for another attempt (e.g. after the store fixed its company data): the attempt counter is
     * reset and the invoice is issued now. Returns the tenant of the charge.
     */
    public UUID retryByStaff(UUID chargeId) {
        if (!config.enabled()) {
            throw new BusinessRuleException("INVOICING_DISABLED", "Fakturowanie subskrypcji jest wyłączone w konfiguracji serwera.");
        }
        Map<String, Object> row = TenantContext.callAsSystem(() -> tx.execute(s -> jdbc.queryForList(
                "select c.tenant_id, c.status as charge_status, c.total_minor, i.status from subscription_charges c"
                        + " left join subscription_invoices i on i.charge_id = c.id where c.id = ?", chargeId)
                .stream().findFirst().orElse(null)));
        if (row == null || !"PAID".equals(row.get("charge_status")) || ((Number) row.get("total_minor")).longValue() <= 0) {
            throw new BusinessRuleException("CHARGE_NOT_INVOICEABLE", "Ta płatność nie jest opłacona albo jest zerowa.");
        }
        if ("ISSUED".equals(row.get("status"))) {
            throw new BusinessRuleException("INVOICE_ALREADY_ISSUED", "Faktura do tej płatności jest już wystawiona.");
        }
        UUID tenantId = (UUID) row.get("tenant_id");
        TenantContext.runAsSystem(() -> tx.executeWithoutResult(s -> jdbc.update(
                "update subscription_invoices set attempts = 0, status = 'FAILED', updated_at = now() where charge_id = ? and status <> 'ISSUED'",
                chargeId)));
        TenantContext.runInTenant(tenantId, () -> issue(chargeId));
        return tenantId;
    }

    /** Issues the invoice for one paid charge of the current tenant, at most once. */
    public void issue(UUID chargeId) {
        ObjectNode request = tx.execute(s -> claim(chargeId));
        if (request == null) return;
        try {
            var answer = api.createInvoice(config.fakturowniaDomain(), config.fakturowniaToken(), request);
            String token = answer.path("token").asString("");
            String base = api.base(config.fakturowniaDomain());
            String view = token.isEmpty() ? null : base + "/invoice/" + token;
            String pdf = token.isEmpty() ? null : base + "/invoice/" + token + ".pdf";
            tx.executeWithoutResult(s -> jdbc.update("""
                    update subscription_invoices set status = 'ISSUED', external_id = ?, number = ?, view_url = ?, pdf_url = ?,
                        error = null, attempts = attempts + 1, updated_at = now() where charge_id = ?
                    """, answer.path("id").asString(null), answer.path("number").asString(null), view, pdf, chargeId));
        } catch (FakturowniaApi.Failure e) {
            // A rejected invoice (422, e.g. missing data or a duplicate oid) will not pass on a retry.
            boolean final_ = "INVALID".equals(e.code());
            log.warn("Platform invoice for charge {} failed: {}", chargeId, e.code());
            tx.executeWithoutResult(s -> jdbc.update("""
                    update subscription_invoices set status = 'FAILED', error = ?, attempts = case when ? then ? else attempts + 1 end,
                        updated_at = now() where charge_id = ?
                    """, cut(e.getMessage()), final_, MAX_ATTEMPTS, chargeId));
        }
    }

    /** Claims the charge's invoice row (new, failed or stale) and builds the request; null when there is nothing to do. */
    private ObjectNode claim(UUID chargeId) {
        ChargeEntity charge = charges.findById(chargeId).orElse(null);
        if (charge == null || charge.getStatus() != ChargeEntity.Status.PAID || charge.getTotalMinor() <= 0) return null;
        int claimed = jdbc.update("""
                insert into subscription_invoices (charge_id, tenant_id) values (?, ?)
                on conflict (charge_id) do update set status = 'PENDING', updated_at = now()
                where (subscription_invoices.status = 'FAILED' and subscription_invoices.attempts < ?)
                   or (subscription_invoices.status = 'PENDING' and subscription_invoices.updated_at < now() - interval '1 hour')
                """, chargeId, charge.getTenantId(), MAX_ATTEMPTS);
        if (claimed == 0) return null;
        return request(charge, stores.current(), stores.currentSettings());
    }

    ObjectNode request(ChargeEntity c, StoreView store, StoreSettingsView company) {
        ObjectNode root = json.createObjectNode();
        ObjectNode i = root.putObject("invoice");
        Instant paid = c.getPaidAt() == null ? Instant.now() : c.getPaidAt();
        LocalDate paidDate = paid.atZone(WARSAW).toLocalDate();
        i.put("kind", "vat").put("oid", c.getId().toString()).put("oid_unique", "yes")
                .put("sell_date", paidDate.toString()).put("issue_date", LocalDate.now(WARSAW).toString())
                .put("currency", c.getCurrency()).put("payment_type", "transfer").put("status", "paid")
                .put("paid_date", paidDate.toString()).put("payment_to_kind", "off");
        String name = blank(company.legalCompanyName()) ? store.name() : company.legalCompanyName();
        i.put("buyer_company", "1").put("buyer_name", name);
        if (!blank(company.taxId())) i.put("buyer_tax_no", company.taxId());
        if (!blank(company.addressLine1())) {
            i.put("buyer_street", (company.addressLine1() + (blank(company.addressLine2()) ? "" : " " + company.addressLine2())).strip())
                    .put("buyer_post_code", company.postalCode() == null ? "" : company.postalCode())
                    .put("buyer_city", company.city() == null ? "" : company.city())
                    .put("buyer_country", company.countryCode() == null ? "PL" : company.countryCode());
        }
        if (!blank(store.contactEmail())) i.put("buyer_email", store.contactEmail());
        String position = (blank(c.getDescription()) ? "Subskrypcja Sklepoo" : c.getDescription())
                + (c.getPeriodStart() != null && c.getPeriodEnd() != null
                        ? ", okres " + DATE.format(c.getPeriodStart()) + "–" + DATE.format(c.getPeriodEnd()) : "");
        i.putArray("positions").addObject().put("name", position).put("quantity", 1).put("quantity_unit", "usł")
                .put("tax", tax(c.getTaxRateBps())).put("total_price_gross", amount(c.getTotalMinor()));
        i.put("description", "Płatność " + c.getNumber());
        return root;
    }

    private static String tax(int bps) {
        return bps % 100 == 0 ? String.valueOf(bps / 100) : String.format(java.util.Locale.ROOT, "%.2f", bps / 100.0);
    }

    private static String amount(long minor) {
        return String.format(java.util.Locale.ROOT, "%d.%02d", minor / 100, minor % 100);
    }

    private static boolean blank(String s) {
        return s == null || s.isBlank();
    }

    private static String cut(String s) {
        return s == null ? null : s.length() > 400 ? s.substring(0, 400) : s;
    }
}
