package pl.shopivo.digests;

import java.sql.Timestamp;
import java.text.NumberFormat;
import java.time.DayOfWeek;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.time.temporal.TemporalAdjusters;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.PageRequest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import pl.shopivo.audit.AuditEntry;
import pl.shopivo.audit.AuditLog;
import pl.shopivo.catalog.Inventory;
import pl.shopivo.email.EmailMessage;
import pl.shopivo.email.EmailSender;
import pl.shopivo.email.EmailTemplates;
import pl.shopivo.orders.Orders;
import pl.shopivo.orders.SalesReport;
import pl.shopivo.shared.config.ShopivoProperties;
import pl.shopivo.shared.error.BusinessRuleException;
import pl.shopivo.shared.tenancy.TenantContext;
import pl.shopivo.stores.StoreView;
import pl.shopivo.stores.Stores;
import pl.shopivo.tenants.StorePermission;
import pl.shopivo.tenants.StoreRole;

/**
 * Daily (every morning, about yesterday) or weekly (Monday morning, about the last 7 days) summary of a store for one
 * team member. The member's role decides the sections: sales and best sellers (ANALYTICS_READ), orders that need doing
 * (ORDERS_READ), low stock (PRODUCTS_READ). A period with no orders, nothing to do and no low stock sends nothing.
 */
@Service
public class StoreDigests {

    private static final Logger log = LoggerFactory.getLogger(StoreDigests.class);

    /** Local hour (store time zone) the digests go out at. */
    static final int SEND_HOUR = 7;
    /** A digest not sent within this time after its moment (e.g. the service was down) waits for the next one. */
    private static final Duration LATE_LIMIT = Duration.ofHours(12);
    private static final Locale PL = Locale.forLanguageTag("pl-PL");

    public enum Frequency { OFF, DAILY, WEEKLY }

    /** {@code sections}: what this member's digest contains (by their role); empty — digests are not available to them. */
    public record Setting(Frequency frequency, String email, List<String> sections) {
    }

    private final JdbcTemplate jdbc;
    private final Stores stores;
    private final Orders orders;
    private final SalesReport sales;
    private final Inventory inventory;
    private final EmailTemplates templates;
    private final EmailSender sender;
    private final AuditLog auditLog;
    private final ShopivoProperties properties;

    StoreDigests(JdbcTemplate jdbc, Stores stores, Orders orders, SalesReport sales, Inventory inventory, EmailTemplates templates,
            EmailSender sender, AuditLog auditLog, ShopivoProperties properties) {
        this.jdbc = jdbc;
        this.stores = stores;
        this.orders = orders;
        this.sales = sales;
        this.inventory = inventory;
        this.templates = templates;
        this.sender = sender;
        this.auditLog = auditLog;
        this.properties = properties;
    }

    // ------------------------------------------------------------------------------------------------ settings

    public Setting get(UUID userId) {
        UUID tenant = TenantContext.requireTenantId();
        Member m = member(tenant, userId);
        List<String> rows = jdbc.queryForList("select frequency from store_digests where tenant_id = ? and user_id = ?", String.class, tenant, userId);
        return new Setting(rows.isEmpty() ? Frequency.OFF : Frequency.valueOf(rows.getFirst()), m.email(), sections(m.role()));
    }

    public Setting set(UUID userId, Frequency frequency) {
        UUID tenant = TenantContext.requireTenantId();
        Member m = member(tenant, userId);
        if (frequency == null) throw new BusinessRuleException("INVALID_FREQUENCY", "Wybierz, jak często wysyłać podsumowanie.");
        if (frequency == Frequency.OFF) {
            jdbc.update("delete from store_digests where tenant_id = ? and user_id = ?", tenant, userId);
        } else {
            if (sections(m.role()).isEmpty()) throw unavailable();
            // The first one goes out at the next scheduled morning, not right away
            jdbc.update("""
                    insert into store_digests (tenant_id, user_id, frequency, last_sent_at) values (?, ?, ?, now())
                    on conflict (tenant_id, user_id) do update set frequency = excluded.frequency, updated_at = now()
                    """, tenant, userId, frequency.name());
        }
        auditLog.record(AuditEntry.tenant("digest.changed", tenant, "user", userId).with(Map.of("frequency", frequency.name())));
        return get(userId);
    }

    /** A digest right now, to the member's own address (to see what it looks like). Sent even when the period is empty. */
    public void sendTest(UUID userId, Frequency frequency) {
        UUID tenant = TenantContext.requireTenantId();
        Member m = member(tenant, userId);
        if (sections(m.role()).isEmpty()) throw unavailable();
        Frequency f = frequency == Frequency.WEEKLY ? Frequency.WEEKLY : Frequency.DAILY;
        EmailMessage message = build(tenant, m, f, Instant.now(), true);
        if (message != null) sender.send(message);
    }

    // ------------------------------------------------------------------------------------------------ sending

    private record Due(UUID tenantId, UUID userId, Frequency frequency, Instant lastSentAt, String timezone) {
    }

    /** Hourly job: the digests whose morning has come. Returns how many were sent. */
    public int sendDue(Instant now) {
        List<Due> all = TenantContext.callAsSystem(() -> jdbc.query("""
                select d.tenant_id, d.user_id, d.frequency, d.last_sent_at, s.timezone
                from store_digests d
                join tenant_memberships m on m.tenant_id = d.tenant_id and m.user_id = d.user_id and m.status = 'ACTIVE'
                join tenants t on t.id = d.tenant_id and t.status = 'ACTIVE'
                join stores s on s.tenant_id = d.tenant_id
                join users u on u.id = d.user_id and u.status = 'ACTIVE'
                """, (rs, i) -> new Due(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class), Frequency.valueOf(rs.getString(3)),
                rs.getTimestamp(4) == null ? null : rs.getTimestamp(4).toInstant(), rs.getString(5))));
        int sent = 0;
        for (Due d : all) {
            Instant moment = moment(d.frequency(), now, ZoneId.of(d.timezone()));
            if (d.lastSentAt() != null && !d.lastSentAt().isBefore(moment)) continue;
            if (Duration.between(moment, now).compareTo(LATE_LIMIT) > 0) continue;
            // Claimed first: a digest never goes out twice, even if sending fails half-way
            int claimed = TenantContext.callInTenant(d.tenantId(), () -> jdbc.update("""
                    update store_digests set last_sent_at = ? where tenant_id = ? and user_id = ? and (last_sent_at is null or last_sent_at < ?)
                    """, Timestamp.from(now), d.tenantId(), d.userId(), Timestamp.from(moment)));
            if (claimed == 0) continue;
            try {
                EmailMessage message = TenantContext.callInTenant(d.tenantId(), () -> {
                    Member m = member(d.tenantId(), d.userId());
                    return sections(m.role()).isEmpty() ? null : build(d.tenantId(), m, d.frequency(), now, false);
                });
                if (message != null) {
                    sender.send(message);
                    sent++;
                }
            } catch (RuntimeException e) {
                log.warn("Store digest not sent: {}", e.getClass().getSimpleName());
            }
        }
        return sent;
    }

    /** The latest scheduled moment at or before {@code now}: today's (or yesterday's) 7:00, or the last Monday's. */
    static Instant moment(Frequency frequency, Instant now, ZoneId zone) {
        ZonedDateTime local = now.atZone(zone);
        ZonedDateTime today = local.toLocalDate().atTime(LocalTime.of(SEND_HOUR, 0)).atZone(zone);
        if (frequency == Frequency.WEEKLY) {
            ZonedDateTime monday = local.toLocalDate().with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY))
                    .atTime(LocalTime.of(SEND_HOUR, 0)).atZone(zone);
            return (monday.isAfter(local) ? monday.minusWeeks(1) : monday).toInstant();
        }
        return (today.isAfter(local) ? today.minusDays(1) : today).toInstant();
    }

    // ------------------------------------------------------------------------------------------------ content

    private record Member(UUID userId, String email, String firstName, StoreRole role) {
    }

    private Member member(UUID tenant, UUID userId) {
        List<Member> found = jdbc.query("""
                select u.id, u.email, u.first_name, m.role from tenant_memberships m join users u on u.id = m.user_id
                where m.tenant_id = ? and m.user_id = ? and m.status = 'ACTIVE'
                """, (rs, i) -> new Member(rs.getObject(1, UUID.class), rs.getString(2), rs.getString(3), StoreRole.valueOf(rs.getString(4))),
                tenant, userId);
        if (found.isEmpty()) throw new BusinessRuleException("NOT_A_MEMBER", "Nie należysz do zespołu tego sklepu.");
        return found.getFirst();
    }

    private static List<String> sections(StoreRole role) {
        List<String> s = new ArrayList<>();
        if (role.has(StorePermission.ANALYTICS_READ)) s.add("SALES");
        if (role.has(StorePermission.ORDERS_READ)) s.add("ORDERS");
        if (role.has(StorePermission.PRODUCTS_READ)) s.add("STOCK");
        return s;
    }

    private static BusinessRuleException unavailable() {
        return new BusinessRuleException("DIGEST_NOT_AVAILABLE", "Twoja rola w sklepie nie ma dostępu do sprzedaży, zamówień ani magazynu.");
    }

    /** The e-mail, or null when the period is empty (unless {@code always}). Runs in the store's tenant context. */
    private EmailMessage build(UUID tenant, Member m, Frequency f, Instant now, boolean always) {
        StoreView store = stores.current();
        ZoneId zone = ZoneId.of(store.timezone());
        LocalDate today = now.atZone(zone).toLocalDate();
        boolean weekly = f == Frequency.WEEKLY;
        // A scheduled digest is about finished days; a test one shows today so far, so it has something to show right away
        LocalDate to = always ? today : today.minusDays(1);
        LocalDate from = weekly ? to.minusDays(6) : to;
        LocalDate prevTo = from.minusDays(1);
        LocalDate prevFrom = weekly ? from.minusDays(7) : prevTo;
        String currency = store.defaultCurrency();
        String panel = properties.appUrl() + "/sklep/" + tenant;
        List<String> sections = sections(m.role());
        boolean content = false;

        Map<String, Object> vars = new HashMap<>();
        DateTimeFormatter day = DateTimeFormatter.ofPattern("d MMMM", PL);
        String time = now.atZone(zone).format(DateTimeFormatter.ofPattern("HH:mm"));
        String period = weekly ? from.format(day) + " – " + to.format(day) + (always ? ", do " + time : "")
                : always ? "dziś, do " + time : "wczoraj, " + to.format(DateTimeFormatter.ofPattern("EEEE d MMMM", PL));
        String subject = (weekly ? "Tydzień w sklepie " : always ? "Dziś w sklepie " : "Wczoraj w sklepie ") + store.name();
        vars.put("subject", always ? "Próbne podsumowanie: " + subject : subject);
        vars.put("heading", weekly ? "Podsumowanie tygodnia" : "Podsumowanie dnia");
        vars.put("intro", store.name() + " · " + period);
        vars.put("actionUrl", panel);
        vars.put("footnote", "Dostajesz to podsumowanie, bo jest włączone w Twoich ustawieniach sklepu " + store.name()
                + ". Zmienisz je lub wyłączysz w panelu, w Powiadomieniach.");

        if (sections.contains("SALES")) {
            SalesReport.Summary now0 = sales.summary(from, to);
            SalesReport.Summary prev = sales.summary(prevFrom, prevTo);
            String vs = weekly ? "poprzednie 7 dni" : always ? "wczoraj" : "przedwczoraj";
            List<Map<String, String>> rows = new ArrayList<>();
            rows.add(row("Przychód", money(now0.revenueMinor(), currency), change(now0.revenueMinor(), prev.revenueMinor(), vs)));
            rows.add(row("Zamówienia", String.valueOf(now0.orders()), change(now0.orders(), prev.orders(), vs)));
            if (now0.orders() > 0) rows.add(row("Średnia wartość", money(now0.revenueMinor() / now0.orders(), currency), ""));
            if (now0.newCustomers() > 0) rows.add(row("Nowi klienci", String.valueOf(now0.newCustomers()), ""));
            vars.put("sales", rows);
            content |= now0.orders() > 0;
            List<Map<String, String>> top = sales.topProducts(from, to, 3).stream()
                    .map(p -> row(p.name(), p.quantity() + " szt. · " + money(p.revenueMinor(), currency), "")).toList();
            vars.put("top", top);
        }
        if (sections.contains("ORDERS")) {
            var stats = orders.stats();
            Long returns = jdbc.queryForObject("select count(*) from return_requests where tenant_id = ? and status = 'REQUESTED'",
                    Long.class, tenant);
            List<Map<String, String>> tasks = new ArrayList<>();
            if (stats.newOrders() > 0) tasks.add(task("Nowe — do przyjęcia", stats.newOrders(), panel + "/zamowienia?status=NEW"));
            if (stats.processing() > 0) tasks.add(task("W realizacji — do wysłania", stats.processing(), panel + "/zamowienia?status=PROCESSING"));
            if (stats.unpaid() > 0) tasks.add(task("Czekają na wpłatę", stats.unpaid(), panel + "/zamowienia?kolejka=PREPAYMENT"));
            if (stats.refundDue() > 0) tasks.add(task("Do zwrotu pieniędzy", stats.refundDue(), panel + "/zamowienia?kolejka=REFUND_DUE"));
            if (returns != null && returns > 0) tasks.add(task("Zwroty do rozpatrzenia", returns, panel + "/zwroty"));
            vars.put("tasks", tasks);
            content |= !tasks.isEmpty();
        }
        if (sections.contains("STOCK")) {
            var low = inventory.list(null, true, PageRequest.of(0, 5));
            List<Map<String, String>> rows = low.getContent().stream().map(r -> row(
                    r.productName() + (r.variantTitle() == null || r.variantTitle().isBlank() ? "" : " — " + r.variantTitle()),
                    Math.max(r.available(), 0) + " szt.", "")).toList();
            vars.put("low", rows);
            vars.put("lowHeading", "Niski stan (" + low.getTotalElements() + ")");
            vars.put("lowUrl", low.getTotalElements() > rows.size() ? panel + "/magazyn?niski=1" : null);
            content |= !rows.isEmpty();
        }
        if (!content && !always) return null;
        return templates.render("store-digest", m.email(), vars);
    }

    private static Map<String, String> row(String label, String value, String change) {
        return Map.of("label", label, "value", value, "change", change);
    }

    private static Map<String, String> task(String label, long count, String url) {
        return Map.of("label", label, "value", String.valueOf(count), "url", url);
    }

    /** "+12% wobec …" — only when the previous period had something to compare with. */
    static String change(long current, long previous, String vs) {
        if (previous <= 0) return "";
        long pct = Math.round((current - previous) * 100.0 / previous);
        return (pct > 0 ? "+" : pct < 0 ? "−" : "") + Math.abs(pct) + "% wobec " + vs;
    }

    private static String money(long minor, String currency) {
        NumberFormat f = NumberFormat.getNumberInstance(PL);
        f.setMinimumFractionDigits(2);
        f.setMaximumFractionDigits(2);
        return f.format(minor / 100.0) + ("PLN".equals(currency) ? " zł" : " " + currency);
    }
}
