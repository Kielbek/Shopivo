package pl.shopivo.retention;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pl.shopivo.audit.AuditEntry;
import pl.shopivo.audit.AuditLog;
import pl.shopivo.email.EmailMessage;
import pl.shopivo.email.EmailSender;
import pl.shopivo.email.EmailTemplates;
import pl.shopivo.newsletter.MarketingConsents;
import pl.shopivo.newsletter.WelcomeOffer;
import pl.shopivo.orders.DiscountCodes;
import pl.shopivo.shared.error.BusinessRuleException;
import pl.shopivo.shared.mail.MailText;
import pl.shopivo.shared.persistence.UuidV7;
import pl.shopivo.shared.plan.PlanFeature;
import pl.shopivo.shared.plan.PlanFeatures;
import pl.shopivo.shared.tenancy.TenantContext;
import pl.shopivo.stores.StoreView;
import pl.shopivo.stores.Stores;

/**
 * Automatic marketing e-mails.
 * <ul>
 * <li><b>Welcome code</b>: the welcome e-mail after a confirmed newsletter subscription carries a personal code (percent
 * off the order, one use, only for that address, valid N days) — once per address, and not for addresses that have
 * already ordered. Optionally a reminder goes out 3 days before the code expires, if it is unused and the address is
 * still subscribed.</li>
 * <li><b>"We miss you"</b>: once per pause, to a customer whose last order was N days ago (a 30-day window after that,
 * so switching it on does not write to customers gone for years), with an optional personal code. Only to addresses
 * that may receive marketing (newsletter, or consent at checkout or in the panel, not withdrawn since).</li>
 * </ul>
 */
@Service
public class RetentionEmails implements WelcomeOffer {

    private static final Logger log = LoggerFactory.getLogger(RetentionEmails.class);
    /** The reminder goes out when the code has this long left. */
    static final Duration REMIND_BEFORE = Duration.ofDays(3);
    /** "We miss you" goes to customers whose last order is between N and N + this many days ago. */
    static final int WINBACK_WINDOW_DAYS = 30;

    public record Settings(boolean welcomeEnabled, int welcomePercent, int welcomeValidDays, boolean welcomeReminder, boolean winbackEnabled,
            int winbackDays, int winbackPercent, int winbackValidDays, Stats welcome, Stats winback) {
    }

    /** The last 30 days: e-mails sent (reminders included for the welcome), orders with their codes and what they brought. */
    public record Stats(long sent, long orders, long revenueMinor) {
    }

    public record Input(boolean welcomeEnabled, int welcomePercent, int welcomeValidDays, boolean welcomeReminder, boolean winbackEnabled,
            int winbackDays, int winbackPercent, int winbackValidDays) {
    }

    private record Config(boolean welcomeEnabled, int welcomePercent, int welcomeValidDays, boolean welcomeReminder, boolean winbackEnabled,
            int winbackDays, int winbackPercent, int winbackValidDays) {
    }

    private static final Config DEFAULTS = new Config(false, 10, 14, true, false, 90, 10, 14);

    private final JdbcTemplate jdbc;
    private final DiscountCodes codes;
    private final MarketingConsents consents;
    private final Stores stores;
    private final PlanFeatures plan;
    private final EmailTemplates templates;
    private final EmailSender sender;
    private final AuditLog auditLog;
    private final String urlTemplate;

    private final pl.shopivo.stores.StoreEmailBranding branding;

    RetentionEmails(JdbcTemplate jdbc, DiscountCodes codes, MarketingConsents consents, Stores stores, PlanFeatures plan, EmailTemplates templates,
            EmailSender sender, AuditLog auditLog, @Value("${shopivo.storefront-url-template:https://{host}}") String urlTemplate, pl.shopivo.stores.StoreEmailBranding branding) {
        this.branding = branding;
        this.jdbc = jdbc;
        this.codes = codes;
        this.consents = consents;
        this.stores = stores;
        this.plan = plan;
        this.templates = templates;
        this.sender = sender;
        this.auditLog = auditLog;
        this.urlTemplate = urlTemplate;
    }

    // ------------------------------------------------------------------------------------------------ panel

    @Transactional(readOnly = true)
    public Settings settings() {
        UUID tenant = TenantContext.requireTenantId();
        Config c = config(tenant);
        return new Settings(c.welcomeEnabled(), c.welcomePercent(), c.welcomeValidDays(), c.welcomeReminder(), c.winbackEnabled(), c.winbackDays(),
                c.winbackPercent(), c.winbackValidDays(), stats(tenant, "WELCOME", "'WELCOME', 'WELCOME_REMINDER'"),
                stats(tenant, "WINBACK", "'WINBACK'"));
    }

    @Transactional
    public Settings configure(Input in) {
        UUID tenant = TenantContext.requireTenantId();
        if (in.welcomeEnabled() || in.winbackEnabled()) plan.require(tenant, PlanFeature.MARKETING_TOOLS);
        if (in.welcomePercent() < 1 || in.welcomePercent() > 50) {
            throw new BusinessRuleException("INVALID_PERCENT", "Rabat powitalny: od 1 do 50%.");
        }
        if (in.winbackPercent() < 0 || in.winbackPercent() > 50) {
            throw new BusinessRuleException("INVALID_PERCENT", "Rabat na powrót: od 0 (bez kodu) do 50%.");
        }
        if (in.welcomeValidDays() < 7 || in.welcomeValidDays() > 60 || in.winbackValidDays() < 7 || in.winbackValidDays() > 60) {
            throw new BusinessRuleException("INVALID_VALIDITY", "Kod może być ważny od 7 do 60 dni.");
        }
        if (in.winbackDays() < 30 || in.winbackDays() > 365) {
            throw new BusinessRuleException("INVALID_DAYS", "E-mail „Dawno Cię nie było”: od 30 do 365 dni po ostatnim zamówieniu.");
        }
        jdbc.update("""
                insert into retention_settings (tenant_id, welcome_enabled, welcome_percent, welcome_valid_days, welcome_reminder,
                    winback_enabled, winback_days, winback_percent, winback_valid_days)
                values (?, ?, ?, ?, ?, ?, ?, ?, ?)
                on conflict (tenant_id) do update set welcome_enabled = excluded.welcome_enabled, welcome_percent = excluded.welcome_percent,
                    welcome_valid_days = excluded.welcome_valid_days, welcome_reminder = excluded.welcome_reminder,
                    winback_enabled = excluded.winback_enabled, winback_days = excluded.winback_days, winback_percent = excluded.winback_percent,
                    winback_valid_days = excluded.winback_valid_days, updated_at = now()
                """, tenant, in.welcomeEnabled(), in.welcomePercent(), in.welcomeValidDays(), in.welcomeReminder(), in.winbackEnabled(),
                in.winbackDays(), in.winbackPercent(), in.winbackValidDays());
        Map<String, Object> details = new HashMap<>();
        details.put("welcomeEnabled", in.welcomeEnabled());
        details.put("welcomePercent", in.welcomePercent());
        details.put("winbackEnabled", in.winbackEnabled());
        details.put("winbackDays", in.winbackDays());
        details.put("winbackPercent", in.winbackPercent());
        auditLog.record(AuditEntry.tenant("marketing.retention.configured", tenant, "retention", null).with(details));
        return settings();
    }

    private Config config(UUID tenant) {
        return jdbc.query("""
                select welcome_enabled, welcome_percent, welcome_valid_days, welcome_reminder, winback_enabled, winback_days, winback_percent,
                       winback_valid_days from retention_settings where tenant_id = ?
                """, (rs, i) -> new Config(rs.getBoolean(1), rs.getInt(2), rs.getInt(3), rs.getBoolean(4), rs.getBoolean(5), rs.getInt(6),
                rs.getInt(7), rs.getInt(8)), tenant).stream().findFirst().orElse(DEFAULTS);
    }

    /** {@code kinds}: a fixed SQL list (never user input). */
    private Stats stats(UUID tenant, String issuedBy, String kinds) {
        Timestamp since = Timestamp.from(Instant.now().minus(Duration.ofDays(30)));
        Long sent = jdbc.queryForObject("select count(*) from retention_emails where tenant_id = ? and kind in (" + kinds
                + ") and not skipped and sent_at > ?", Long.class, tenant, since);
        long[] o = jdbc.queryForObject("""
                select count(*), coalesce(sum(round((o.total_minor) * coalesce(o.main_rate, 0))), 0) from orders o join discount_codes d on d.id = o.discount_code_id
                where o.tenant_id = ? and d.issued_by = ? and o.status <> 'CANCELED' and o.created_at > ?
                """, (rs, i) -> new long[] {rs.getLong(1), rs.getLong(2)}, tenant, issuedBy, since);
        return new Stats(sent == null ? 0 : sent, o[0], o[1]);
    }

    // ------------------------------------------------------------------------------------------------ welcome

    @Override
    @Transactional
    public Optional<Offer> issue(String email) {
        UUID tenant = TenantContext.requireTenantId();
        Config c = config(tenant);
        if (!c.welcomeEnabled() || !plan.enabled(tenant, PlanFeature.MARKETING_TOOLS)) return Optional.empty();
        String e = email.strip().toLowerCase(Locale.ROOT);
        // Once per address (unsubscribing and subscribing again does not give a new code), and only before the first order
        Boolean had = jdbc.queryForObject("""
                select exists (select 1 from retention_emails where tenant_id = ? and kind = 'WELCOME' and email = ?)
                    or exists (select 1 from orders where tenant_id = ? and lower(email) = ? and status <> 'CANCELED')
                """, Boolean.class, tenant, e, tenant, e);
        if (Boolean.TRUE.equals(had)) return Optional.empty();
        DiscountCodes.IssuedCode code = codes.issuePersonal("WELCOME", "WITAJ", e, c.welcomePercent(),
                Instant.now().plus(Duration.ofDays(c.welcomeValidDays())));
        record(tenant, "WELCOME", e, code.id(), false);
        return Optional.of(new Offer(code.code(), c.welcomePercent(), code.endsAt()));
    }

    private record Reminder(UUID tenantId, String email, UUID codeId, String code, Instant endsAt, int percent, Instant issuedAt,
            String language) {
    }

    /** Reminders for unused welcome codes that expire in under 3 days, across stores (system context). */
    public int remindDue(int batch) {
        List<Reminder> due = TenantContext.callAsSystem(() -> jdbc.query("""
                select r.tenant_id, r.email, d.id, d.code, d.ends_at, d.value, r.sent_at,
                    (select ns.language from newsletter_subscribers ns where ns.tenant_id = r.tenant_id and ns.email = lower(r.email))
                from retention_emails r
                join retention_settings s on s.tenant_id = r.tenant_id and s.welcome_enabled and s.welcome_reminder
                join discount_codes d on d.id = r.discount_code_id
                where r.kind = 'WELCOME' and not r.skipped and d.active and d.used_count = 0
                  and d.ends_at > now() + interval '1 hour' and d.ends_at < now() + make_interval(days => ?)
                  and not exists (select 1 from retention_emails x where x.tenant_id = r.tenant_id and x.kind = 'WELCOME_REMINDER'
                                  and x.discount_code_id = d.id)
                order by d.ends_at limit ?
                """, (rs, i) -> new Reminder(rs.getObject(1, UUID.class), rs.getString(2), rs.getObject(3, UUID.class), rs.getString(4),
                rs.getTimestamp(5).toInstant(), rs.getInt(6), rs.getTimestamp(7).toInstant(), rs.getString(8)), (int) REMIND_BEFORE.toDays(), batch));
        int sent = 0;
        for (Reminder r : due) {
            try {
                if (TenantContext.callInTenant(r.tenantId(), () -> remind(r))) sent++;
            } catch (RuntimeException e) {
                log.warn("Welcome code reminder in tenant {} failed: {}", r.tenantId(), e.getClass().getSimpleName());
                TenantContext.runInTenant(r.tenantId(), () -> record(r.tenantId(), "WELCOME_REMINDER", r.email(), r.codeId(), true));
            }
        }
        return sent;
    }

    private boolean remind(Reminder r) {
        Boolean orderedSince = jdbc.queryForObject("select exists (select 1 from orders where tenant_id = ? and lower(email) = ? and created_at > ?)",
                Boolean.class, r.tenantId(), r.email(), Timestamp.from(r.issuedAt()));
        boolean allowed = plan.enabled(r.tenantId(), PlanFeature.MARKETING_TOOLS) && !Boolean.TRUE.equals(orderedSince)
                && consents.mayEmail(r.email(), false, null);
        if (!allowed) {
            record(r.tenantId(), "WELCOME_REMINDER", r.email(), r.codeId(), true);
            return false;
        }
        StoreView store = stores.current();
        MailText t = MailText.of(r.language());
        String day = t.day(r.endsAt(), ZoneId.of(store.timezone()));
        String label = t.t("offer.first", "percent", r.percent());
        Map<String, Object> vars = t.into(new HashMap<>());
        vars.put("subject", t.t("retention.reminder.subject", "store", store.name(), "date", day));
        vars.put("preheader", t.t("offer.preheader", "offer", label, "code", r.code()));
        vars.put("heading", t.t("retention.reminder.heading"));
        vars.put("lines", List.of(t.t("retention.reminder.line", "store", store.name())));
        offer(t, vars, label, r.code(), day);
        sender.send(marketing(t, store, r.email(), vars, "/produkty", t.t("shop.visit")));
        record(r.tenantId(), "WELCOME_REMINDER", r.email(), r.codeId(), false);
        auditLog.record(AuditEntry.tenant("marketing.welcome_reminder.sent", r.tenantId(), "discount_code", r.codeId()));
        return true;
    }

    // ------------------------------------------------------------------------------------------------ "we miss you"

    /** "We miss you" e-mails that are due, store by store (system context); at most {@code batch} per store and run. */
    public int winBackDue(int batch) {
        List<UUID> tenants = TenantContext.callAsSystem(() -> jdbc.queryForList(
                "select tenant_id from retention_settings where winback_enabled", UUID.class));
        int sent = 0;
        for (UUID tenant : tenants) {
            try {
                sent += TenantContext.callInTenant(tenant, () -> winBack(tenant, batch));
            } catch (RuntimeException e) {
                log.warn("\"We miss you\" e-mails in tenant {} failed: {}", tenant, e.getClass().getSimpleName());
            }
        }
        return sent;
    }

    private record Lapsed(String email, Instant lastOrderAt, String firstName, boolean consent, Instant consentAt, String language) {
    }

    private int winBack(UUID tenant, int batch) {
        if (!plan.enabled(tenant, PlanFeature.MARKETING_TOOLS)) return 0;
        Config c = config(tenant);
        if (!c.winbackEnabled()) return 0;
        List<Lapsed> lapsed = jdbc.query("""
                with last as (select lower(email) as k, max(created_at) as last_at from orders
                              where tenant_id = ? and status <> 'CANCELED' group by 1)
                select l.k, l.last_at, cu.first_name, coalesce(cu.accepts_marketing, false), cu.marketing_consent_at,
                    (select o.language from orders o where o.tenant_id = ? and lower(o.email) = l.k order by o.created_at desc limit 1)
                from last l
                left join customers cu on cu.tenant_id = ? and lower(cu.email) = l.k
                where l.last_at < now() - make_interval(days => ?) and l.last_at > now() - make_interval(days => ?)
                  and not exists (select 1 from retention_emails r where r.tenant_id = ? and r.kind = 'WINBACK' and r.email = l.k
                                  and r.sent_at > l.last_at)
                order by l.last_at limit ?
                """, (rs, i) -> new Lapsed(rs.getString(1), rs.getTimestamp(2).toInstant(), rs.getString(3), rs.getBoolean(4),
                rs.getTimestamp(5) == null ? null : rs.getTimestamp(5).toInstant(), rs.getString(6)),
                tenant, tenant, tenant, c.winbackDays(), c.winbackDays() + WINBACK_WINDOW_DAYS, tenant, batch);
        int sent = 0;
        StoreView store = lapsed.isEmpty() ? null : stores.current();
        for (Lapsed l : lapsed) {
            if (!consents.mayEmail(l.email(), l.consent(), l.consentAt())) {
                record(tenant, "WINBACK", l.email(), null, true);
                continue;
            }
            DiscountCodes.IssuedCode code = c.winbackPercent() == 0 ? null : codes.issuePersonal("WINBACK", "WRACAJ", l.email(), c.winbackPercent(),
                    Instant.now().plus(Duration.ofDays(c.winbackValidDays())));
            MailText t = MailText.of(l.language());
            Map<String, Object> vars = t.into(new HashMap<>());
            vars.put("subject", t.t("retention.winback.subject", "store", store.name()));
            vars.put("heading", l.firstName() == null || l.firstName().isBlank() ? t.t("retention.winback.heading")
                    : t.t("retention.winback.headingNamed", "name", l.firstName().strip()));
            List<String> lines = new ArrayList<>();
            lines.add(t.t("retention.winback.line", "store", store.name()));
            vars.put("lines", lines);
            if (code != null) {
                String day = t.day(code.endsAt(), ZoneId.of(store.timezone()));
                String label = t.t("offer.next", "percent", c.winbackPercent());
                vars.put("preheader", t.t("offer.preheader", "offer", label, "code", code.code()));
                offer(t, vars, label, code.code(), day);
            }
            sender.send(marketing(t, store, l.email(), vars, "", t.t("retention.winback.action")));
            record(tenant, "WINBACK", l.email(), code == null ? null : code.id(), false);
            sent++;
        }
        if (sent > 0) auditLog.record(AuditEntry.tenant("marketing.winback.sent", tenant, "retention", null).with(Map.of("count", sent)));
        return sent;
    }

    // ------------------------------------------------------------------------------------------------ e-mails

    private static void offer(MailText t, Map<String, Object> vars, String label, String code, String day) {
        vars.put("offerLabel", label);
        vars.put("offerCode", code);
        vars.put("offerNote", t.t("offer.note", "date", day));
    }

    /** A marketing e-mail of the store: reply to the store, an unsubscribe link and the one-click unsubscribe headers. */
    private EmailMessage marketing(MailText t, StoreView store, String to, Map<String, Object> vars, String path, String actionLabel) {
        String base = urlTemplate.replace("{host}", store.primaryHostname());
        String unsubscribeToken = consents.unsubscribeToken(to);
        vars.putAll(branding.of(store));
        vars.put("actionUrl", base + t.path(path.isEmpty() ? "/" : path));
        vars.put("actionLabel", actionLabel);
        vars.put("unsubscribeUrl", base + t.path("/newsletter") + "?wypisz=1#t=" + unsubscribeToken);
        EmailMessage message = templates.render("order-notice", to, vars);
        if (store.contactEmail() != null) message = message.withReplyTo(store.contactEmail());
        String oneClick = base + "/api/v1/storefront/newsletter/unsubscribe-one-click?t=" + URLEncoder.encode(unsubscribeToken, StandardCharsets.UTF_8);
        return message.withHeaders(Map.of("List-Unsubscribe", "<" + oneClick + ">", "List-Unsubscribe-Post", "List-Unsubscribe=One-Click"));
    }

    private void record(UUID tenant, String kind, String email, UUID codeId, boolean skipped) {
        jdbc.update("insert into retention_emails (id, tenant_id, kind, email, discount_code_id, skipped) values (?, ?, ?, ?, ?, ?)",
                UuidV7.generate(), tenant, kind, email, codeId, skipped);
    }
}
