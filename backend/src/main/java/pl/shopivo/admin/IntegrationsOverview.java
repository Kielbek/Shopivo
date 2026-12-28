package pl.shopivo.admin;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;
import pl.shopivo.shared.error.NotFoundException;
import pl.shopivo.shared.tenancy.TenantContext;

/**
 * "Integracje" for platform staff: which external services stores have connected (payments, carriers, marketplaces,
 * invoicing, Google sign-in, API keys, webhooks), how many use each, and where something fails. Read-only; it never
 * returns credentials, tokens, webhook URLs or payloads — only store names, on/off, test mode, last sync and its message.
 */
@RestController
class IntegrationsOverview {

    enum Status { OK, WARNING, ERROR }

    /** {@code stores}: connected; {@code active}: switched on; {@code problems}: last sync failed or needs attention. */
    record Integration(String key, String name, String category, long stores, long active, long problems) {
    }

    record StoreRow(UUID tenantId, String storeName, boolean active, Status status, Instant lastAt, String message, String detail) {
    }

    record Detail(Integration integration, List<StoreRow> stores) {
    }

    /**
     * One integration: {@code rows} selects one row per store with the columns tenant_id, active, status (null, WARNING
     * or ERROR), last_at, message and detail. {@code optional}: listed only when a store uses it (developer simulators).
     */
    private record Spec(String key, String name, String category, String rows, boolean optional) {
    }

    private static final String PAYMENTS = "Płatności online";
    private static final String SHIPPING = "Wysyłka";
    private static final String SALES = "Sprzedaż wielokanałowa";

    private static Spec payment(String id, String name, boolean optional) {
        return new Spec("payments-" + id, name, PAYMENTS, """
                select tenant_id, enabled as active,
                       case when verified_at is null then 'WARNING' end as status, verified_at as last_at,
                       case when verified_at is null then 'Konto nie jest zweryfikowane, sklep nie przyjmuje tą metodą płatności' end as message,
                       case when sandbox then 'Tryb testowy' end as detail
                from store_payment_providers where provider_id = '%s'
                """.formatted(id), optional);
    }

    private static Spec carrier(String id, String name, boolean optional) {
        return new Spec("shipping-" + id, name, SHIPPING, """
                select tenant_id, enabled as active,
                       case when enabled and verified_at is null then 'WARNING' end as status, verified_at as last_at,
                       case when enabled and verified_at is null then 'Połączenie nie zostało sprawdzone' end as message,
                       case when sandbox then 'Tryb testowy' end as detail
                from store_carrier_accounts where carrier_id = '%s'
                """.formatted(id), optional);
    }

    private static final List<Spec> SPECS = List.of(
            payment("stripe", "Stripe", false),
            payment("tpay", "Tpay", false),
            payment("payu", "PayU", false),
            payment("przelewy24", "Przelewy24", false),
            payment("fake", "Symulator płatności (dev)", true),
            carrier("inpost", "InPost", false),
            carrier("furgonetka", "Furgonetka", false),
            carrier("apaczka", "Apaczka", false),
            carrier("fake", "Symulator przewoźnika (dev)", true),
            new Spec("allegro", "Allegro", SALES, """
                    select tenant_id, enabled as active, nullif(last_sync_status, 'OK') as status, last_sync_at as last_at,
                           case when last_sync_status in ('WARNING', 'ERROR') then last_sync_message end as message,
                           concat_ws(' · ', seller_login, case when sandbox then 'Sandbox' end) as detail
                    from allegro_accounts
                    """, false),
            new Spec("baselinker", "BaseLinker", SALES, """
                    select tenant_id, enabled as active, nullif(last_sync_status, 'OK') as status, last_sync_at as last_at,
                           case when last_sync_status in ('WARNING', 'ERROR') then last_sync_message end as message, null as detail
                    from baselinker_accounts
                    """, false),
            new Spec("fakturownia", "Fakturownia", "Faktury", """
                    select a.tenant_id, true as active, case when f.failed > 0 then 'ERROR' end as status, f.last_at,
                           case when f.failed > 0 then f.failed || ' nieudanych faktur w ostatnich 7 dniach' end as message,
                           case when a.mode = 'AUTO' then 'Wystawianie automatyczne' else 'Wystawianie ręczne' end as detail
                    from invoicing_accounts a
                    left join (select tenant_id, count(*) filter (where status = 'FAILED' and updated_at > now() - interval '7 days') as failed,
                                      max(updated_at) as last_at
                               from order_invoices where provider = 'FAKTUROWNIA' group by tenant_id) f on f.tenant_id = a.tenant_id
                    where a.provider = 'FAKTUROWNIA'
                    """, false),
            new Spec("google-sign-in", "Logowanie klientów przez Google", "Konta klientów", """
                    select tenant_id, enabled as active, null as status, updated_at as last_at, null as message, null as detail
                    from store_google_sign_in
                    """, false),
            new Spec("api-keys", "Klucze API", "Dla programistów", """
                    select tenant_id, true as active, null as status, max(last_used_at) as last_at, null as message,
                           count(*) || ' aktywn' || case when count(*) = 1 then 'y klucz' when count(*) % 10 between 2 and 4
                               and count(*) % 100 not between 12 and 14 then 'e klucze' else 'ych kluczy' end as detail
                    from tenant_api_keys where revoked_at is null group by tenant_id
                    """, false),
            new Spec("webhooks", "Webhooki", "Dla programistów", """
                    select e.tenant_id, bool_or(e.enabled) as active, case when max(d.failed) > 0 then 'ERROR' end as status,
                           max(d.last_at) as last_at,
                           case when max(d.failed) > 0 then max(d.failed) || ' nieudanych dostaw w ostatniej dobie' end as message,
                           count(*) || ' adres' || case when count(*) = 1 then '' when count(*) % 10 between 2 and 4
                               and count(*) % 100 not between 12 and 14 then 'y' else 'ów' end as detail
                    from webhook_endpoints e
                    left join (select endpoint_id, count(*) filter (where status = 'FAILED' and created_at > now() - interval '24 hours') as failed,
                                      max(delivered_at) as last_at
                               from webhook_deliveries group by endpoint_id) d on d.endpoint_id = e.id
                    group by e.tenant_id
                    """, false));

    private final JdbcTemplate jdbc;

    IntegrationsOverview(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @GetMapping("/api/v1/admin/integrations")
    List<Integration> list() {
        return TenantContext.callAsSystem(() -> {
            List<Integration> out = new ArrayList<>();
            for (Spec s : SPECS) {
                Integration i = jdbc.queryForObject("""
                        select count(*) as stores, count(*) filter (where active) as active,
                               count(*) filter (where status in ('WARNING', 'ERROR')) as problems
                        from (%s) x
                        """.formatted(s.rows()), (rs, n) -> new Integration(s.key(), s.name(), s.category(),
                        rs.getLong("stores"), rs.getLong("active"), rs.getLong("problems")));
                if (!s.optional() || i.stores() > 0) out.add(i);
            }
            return out;
        });
    }

    /** One integration with the stores that connected it: problems first, then switched on, by store name. */
    @GetMapping("/api/v1/admin/integrations/{key}")
    Detail detail(@PathVariable String key) {
        Spec spec = SPECS.stream().filter(s -> s.key().equals(key)).findFirst().orElseThrow(NotFoundException::new);
        Integration summary = list().stream().filter(i -> i.key().equals(key)).findFirst()
                .orElse(new Integration(spec.key(), spec.name(), spec.category(), 0, 0, 0));
        List<StoreRow> rows = TenantContext.callAsSystem(() -> jdbc.query("""
                select x.*, st.name as store_name from (%s) x join stores st on st.tenant_id = x.tenant_id
                order by (x.status is not null) desc, x.active desc, st.name
                limit 500
                """.formatted(spec.rows()), (rs, n) -> {
            Timestamp last = rs.getTimestamp("last_at");
            String status = rs.getString("status");
            return new StoreRow(rs.getObject("tenant_id", UUID.class), rs.getString("store_name"), rs.getBoolean("active"),
                    status == null ? null : Status.valueOf(status), last == null ? null : last.toInstant(), rs.getString("message"),
                    blankToNull(rs.getString("detail")));
        }));
        return new Detail(summary, rows);
    }

    private static String blankToNull(String s) {
        return s == null || s.isBlank() ? null : s;
    }
}
