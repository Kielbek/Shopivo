package pl.shopivo.newsletter;

import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pl.shopivo.audit.AuditEntry;
import pl.shopivo.audit.AuditLog;
import pl.shopivo.email.EmailMessage;
import pl.shopivo.email.EmailSender;
import pl.shopivo.email.EmailTemplates;
import pl.shopivo.shared.error.BusinessRuleException;
import pl.shopivo.shared.error.ConflictException;
import pl.shopivo.shared.error.NotFoundException;
import pl.shopivo.shared.persistence.UuidV7;
import pl.shopivo.shared.plan.PlanFeature;
import pl.shopivo.shared.plan.PlanFeatures;
import pl.shopivo.shared.tenancy.TenantContext;
import pl.shopivo.stores.StoreView;
import pl.shopivo.stores.Stores;

/**
 * Newsletter campaigns written in the panel and sent to the store's confirmed subscribers (double opt-in) who have not
 * unsubscribed since. Sending snapshots the recipients into a queue that a background job works through in batches,
 * so a restart never sends twice or skips anyone; every e-mail carries a personal one-click unsubscribe link (also as a
 * {@code List-Unsubscribe} header, RFC 8058). Sending requires the marketing tools plan feature.
 */
@Service
public class Campaigns {

    private static final Logger log = LoggerFactory.getLogger(Campaigns.class);
    static final int MAX_BODY = 20_000;
    /** Test e-mails per campaign: enough to check it, not a way around the subscriber list. */
    static final int MAX_TESTS = 10;

    public enum Status { DRAFT, SENDING, SENT, CANCELED }

    public record Campaign(UUID id, String subject, String preheader, String heading, String body, String buttonLabel, String buttonUrl,
            Status status, int recipientsCount, int sentCount, int failedCount, Instant createdAt, Instant updatedAt, Instant sendingAt,
            Instant sentAt, long version) {
    }

    public record CampaignInput(String subject, String preheader, String heading, String body, String buttonLabel, String buttonUrl,
            long version) {
    }

    private final JdbcTemplate jdbc;
    private final Stores stores;
    private final EmailTemplates templates;
    private final EmailSender sender;
    private final MarketingConsents consents;
    private final PlanFeatures plan;
    private final AuditLog auditLog;
    private final String urlTemplate;
    private final Map<UUID, Integer> testsSent = new java.util.concurrent.ConcurrentHashMap<>();

    Campaigns(JdbcTemplate jdbc, Stores stores, EmailTemplates templates, EmailSender sender, MarketingConsents consents, PlanFeatures plan,
            AuditLog auditLog, @Value("${shopivo.storefront-url-template:https://{host}}") String urlTemplate) {
        this.jdbc = jdbc;
        this.stores = stores;
        this.templates = templates;
        this.sender = sender;
        this.consents = consents;
        this.plan = plan;
        this.auditLog = auditLog;
        this.urlTemplate = urlTemplate;
    }

    private static final RowMapper<Campaign> ROW = (rs, i) -> new Campaign(rs.getObject("id", UUID.class), rs.getString("subject"),
            rs.getString("preheader"), rs.getString("heading"), rs.getString("body"), rs.getString("button_label"), rs.getString("button_url"),
            Status.valueOf(rs.getString("status")), rs.getInt("recipients_count"), rs.getInt("sent_count"), rs.getInt("failed_count"),
            rs.getTimestamp("created_at").toInstant(), rs.getTimestamp("updated_at").toInstant(), ts(rs, "sending_at"), ts(rs, "sent_at"),
            rs.getLong("version"));

    private static Instant ts(java.sql.ResultSet rs, String col) throws java.sql.SQLException {
        var t = rs.getTimestamp(col);
        return t == null ? null : t.toInstant();
    }

    // ------------------------------------------------------------------------------------------------ panel

    @Transactional(readOnly = true)
    public List<Campaign> list() {
        return jdbc.query("select * from newsletter_campaigns where tenant_id = ? order by created_at desc limit 200", ROW,
                TenantContext.requireTenantId());
    }

    @Transactional(readOnly = true)
    public Campaign get(UUID id) {
        return jdbc.query("select * from newsletter_campaigns where id = ? and tenant_id = ?", ROW, id, TenantContext.requireTenantId())
                .stream().findFirst().orElseThrow(NotFoundException::new);
    }

    /** Confirmed subscribers who would receive a campaign sent now. */
    @Transactional(readOnly = true)
    public long audience() {
        UUID tenant = TenantContext.requireTenantId();
        Long n = jdbc.queryForObject("""
                select count(*) from newsletter_subscribers s where s.tenant_id = ? and s.status = 'CONFIRMED'
                  and not exists (select 1 from marketing_opt_outs o where o.tenant_id = s.tenant_id and o.email = s.email and o.created_at > s.confirmed_at)
                """, Long.class, tenant);
        return n == null ? 0 : n;
    }

    @Transactional
    public Campaign create(CampaignInput in, UUID actor) {
        UUID tenant = TenantContext.requireTenantId();
        Clean c = clean(in);
        UUID id = UuidV7.generate();
        jdbc.update("""
                insert into newsletter_campaigns (id, tenant_id, subject, preheader, heading, body, button_label, button_url, created_by)
                values (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """, id, tenant, c.subject, c.preheader, c.heading, c.body, c.buttonLabel, c.buttonUrl, actor);
        auditLog.record(AuditEntry.tenant("newsletter.campaign.created", tenant, "newsletter_campaign", id));
        return get(id);
    }

    @Transactional
    public Campaign update(UUID id, CampaignInput in) {
        UUID tenant = TenantContext.requireTenantId();
        Campaign current = get(id);
        if (current.status() != Status.DRAFT) throw new ConflictException("CAMPAIGN_NOT_DRAFT", "Wysłanej kampanii nie można już zmienić.");
        Clean c = clean(in);
        int updated = jdbc.update("""
                update newsletter_campaigns set subject = ?, preheader = ?, heading = ?, body = ?, button_label = ?, button_url = ?,
                    updated_at = now(), version = version + 1
                where id = ? and tenant_id = ? and version = ? and status = 'DRAFT'
                """, c.subject, c.preheader, c.heading, c.body, c.buttonLabel, c.buttonUrl, id, tenant, in.version());
        if (updated == 0) throw new ConflictException("STALE_VERSION", "Ktoś w międzyczasie zmienił tę kampanię. Odśwież stronę.");
        return get(id);
    }

    @Transactional
    public void delete(UUID id) {
        UUID tenant = TenantContext.requireTenantId();
        Campaign current = get(id);
        if (current.status() == Status.SENDING) throw new ConflictException("CAMPAIGN_SENDING", "Najpierw zatrzymaj wysyłkę.");
        jdbc.update("delete from newsletter_campaigns where id = ? and tenant_id = ?", id, tenant);
        auditLog.record(AuditEntry.tenant("newsletter.campaign.deleted", tenant, "newsletter_campaign", id));
    }

    /** Sends the campaign to one address (the merchant's own) to check how it looks. */
    public void sendTest(UUID id, String to) {
        UUID tenant = TenantContext.requireTenantId();
        Campaign campaign = get(id);
        int sent = testsSent.merge(id, 1, Integer::sum);
        if (sent > MAX_TESTS) throw new BusinessRuleException("TEST_LIMIT", "Wysłano już " + MAX_TESTS + " wiadomości testowych tej kampanii.");
        StoreView store = stores.current();
        EmailMessage message = render(store, campaign, to, true);
        sender.send(message);
        auditLog.record(AuditEntry.tenant("newsletter.campaign.test_sent", tenant, "newsletter_campaign", id));
    }

    /** Queues the campaign for every current recipient; the background sender delivers it. */
    @Transactional
    public Campaign send(UUID id, long version) {
        UUID tenant = TenantContext.requireTenantId();
        plan.require(tenant, PlanFeature.MARKETING_TOOLS);
        Campaign campaign = get(id);
        if (campaign.status() != Status.DRAFT) throw new ConflictException("CAMPAIGN_NOT_DRAFT", "Ta kampania została już wysłana.");
        if (campaign.version() != version) throw new ConflictException("STALE_VERSION", "Ktoś w międzyczasie zmienił tę kampanię. Odśwież stronę.");
        int queued = jdbc.update("""
                insert into newsletter_deliveries (campaign_id, subscriber_id, tenant_id, email)
                select ?, s.id, s.tenant_id, s.email from newsletter_subscribers s where s.tenant_id = ? and s.status = 'CONFIRMED'
                  and not exists (select 1 from marketing_opt_outs o where o.tenant_id = s.tenant_id and o.email = s.email and o.created_at > s.confirmed_at)
                """, id, tenant);
        if (queued == 0) throw new BusinessRuleException("NO_SUBSCRIBERS", "Nie masz jeszcze potwierdzonych subskrybentów newslettera.");
        jdbc.update("""
                update newsletter_campaigns set status = 'SENDING', recipients_count = ?, sending_at = now(), updated_at = now(), version = version + 1
                where id = ? and tenant_id = ?
                """, queued, id, tenant);
        auditLog.record(AuditEntry.tenant("newsletter.campaign.sent", tenant, "newsletter_campaign", id).with(Map.of("recipients", queued)));
        return get(id);
    }

    /** Stops a campaign that is still being sent; whoever has not received it yet will not. */
    @Transactional
    public Campaign cancel(UUID id) {
        UUID tenant = TenantContext.requireTenantId();
        Campaign campaign = get(id);
        if (campaign.status() != Status.SENDING) throw new ConflictException("CAMPAIGN_NOT_SENDING", "Ta kampania nie jest teraz wysyłana.");
        jdbc.update("update newsletter_deliveries set status = 'SKIPPED' where campaign_id = ? and tenant_id = ? and status = 'PENDING'", id, tenant);
        jdbc.update("update newsletter_campaigns set status = 'CANCELED', updated_at = now(), version = version + 1 where id = ? and tenant_id = ?",
                id, tenant);
        auditLog.record(AuditEntry.tenant("newsletter.campaign.canceled", tenant, "newsletter_campaign", id));
        return get(id);
    }

    // ------------------------------------------------------------------------------------------------ sending

    private record Pending(UUID campaignId, UUID subscriberId, UUID tenantId, String email) {
    }

    /** Sends up to {@code batch} queued e-mails across stores (system context). Returns how many were attempted. */
    public int sendDue(int batch) {
        List<Pending> due = TenantContext.callAsSystem(() -> jdbc.query("""
                select d.campaign_id, d.subscriber_id, d.tenant_id, d.email from newsletter_deliveries d
                join newsletter_campaigns c on c.id = d.campaign_id and c.status = 'SENDING'
                where d.status = 'PENDING' order by c.sending_at, d.subscriber_id limit ?
                """, (rs, i) -> new Pending(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class), rs.getObject(3, UUID.class), rs.getString(4)),
                batch));
        Map<UUID, Campaign> campaigns = new HashMap<>();
        Map<UUID, StoreView> storeViews = new HashMap<>();
        for (Pending p : due) {
            TenantContext.runInTenant(p.tenantId(), () -> deliver(p, campaigns, storeViews));
        }
        due.stream().map(p -> Map.entry(p.tenantId(), p.campaignId())).distinct()
                .forEach(e -> TenantContext.runInTenant(e.getKey(), () -> finishIfDone(e.getValue())));
        return due.size();
    }

    private void deliver(Pending p, Map<UUID, Campaign> campaigns, Map<UUID, StoreView> storeViews) {
        // Unsubscribed since the campaign was queued: skip
        Boolean still = jdbc.queryForObject("""
                select exists (select 1 from newsletter_subscribers s where s.id = ? and s.tenant_id = ? and s.status = 'CONFIRMED')
                """, Boolean.class, p.subscriberId(), p.tenantId());
        String status;
        if (!Boolean.TRUE.equals(still)) {
            status = "SKIPPED";
        } else {
            try {
                Campaign c = campaigns.computeIfAbsent(p.campaignId(), this::get);
                StoreView store = storeViews.computeIfAbsent(p.tenantId(), t -> stores.current());
                sender.send(render(store, c, p.email(), false));
                status = "SENT";
            } catch (RuntimeException e) {
                log.warn("Newsletter e-mail of campaign {} not sent: {}", p.campaignId(), e.getClass().getSimpleName());
                status = "FAILED";
            }
        }
        jdbc.update("update newsletter_deliveries set status = ?, sent_at = now() where campaign_id = ? and subscriber_id = ? and tenant_id = ?",
                status, p.campaignId(), p.subscriberId(), p.tenantId());
    }

    private void finishIfDone(UUID campaignId) {
        UUID tenant = TenantContext.requireTenantId();
        jdbc.update("""
                update newsletter_campaigns c set
                    sent_count = (select count(*) from newsletter_deliveries d where d.campaign_id = c.id and d.status = 'SENT'),
                    failed_count = (select count(*) from newsletter_deliveries d where d.campaign_id = c.id and d.status = 'FAILED'),
                    status = case when exists (select 1 from newsletter_deliveries d where d.campaign_id = c.id and d.status = 'PENDING')
                                  then c.status else 'SENT' end,
                    sent_at = case when exists (select 1 from newsletter_deliveries d where d.campaign_id = c.id and d.status = 'PENDING')
                                  then c.sent_at else now() end,
                    updated_at = now()
                where c.id = ? and c.tenant_id = ? and c.status = 'SENDING'
                """, campaignId, tenant);
    }

    // ------------------------------------------------------------------------------------------------ e-mail

    String storeBase(StoreView store) {
        return urlTemplate.replace("{host}", store.primaryHostname());
    }

    EmailMessage render(StoreView store, Campaign c, String to, boolean test) {
        String base = storeBase(store);
        String token = consents.unsubscribeToken(to);
        String unsubscribe = base + "/newsletter?wypisz=1#t=" + token;
        Map<String, Object> vars = new HashMap<>();
        vars.put("subject", (test ? "[TEST] " : "") + c.subject());
        vars.put("brand", store.name());
        vars.put("preheader", c.preheader());
        vars.put("heading", c.heading());
        vars.put("paragraphs", paragraphs(c.body()));
        if (c.buttonLabel() != null && c.buttonUrl() != null) {
            vars.put("actionUrl", c.buttonUrl().startsWith("/") ? base + c.buttonUrl() : c.buttonUrl());
            vars.put("actionLabel", c.buttonLabel());
        }
        vars.put("unsubscribeUrl", unsubscribe);
        EmailMessage message = templates.render("newsletter-campaign", to, vars);
        if (store.contactEmail() != null) message = message.withReplyTo(store.contactEmail());
        // One-click unsubscribe (RFC 8058) — required by large mailbox providers for bulk mail
        String oneClick = base + "/api/v1/storefront/newsletter/unsubscribe-one-click?t=" + java.net.URLEncoder.encode(token, java.nio.charset.StandardCharsets.UTF_8);
        return message.withHeaders(Map.of("List-Unsubscribe", "<" + oneClick + ">", "List-Unsubscribe-Post", "List-Unsubscribe=One-Click"));
    }

    /** Paragraphs separated by an empty line; single line breaks are kept. */
    static List<List<String>> paragraphs(String body) {
        List<List<String>> out = new ArrayList<>();
        for (String p : body.replace("\r", "").split("\\n\\s*\\n")) {
            List<String> lines = p.lines().map(String::strip).filter(l -> !l.isEmpty()).toList();
            if (!lines.isEmpty()) out.add(lines);
        }
        return out;
    }

    // ------------------------------------------------------------------------------------------------ validation

    private record Clean(String subject, String preheader, String heading, String body, String buttonLabel, String buttonUrl) {
    }

    private static Clean clean(CampaignInput in) {
        String subject = trim(in.subject());
        if (subject == null || subject.length() > 150) throw new BusinessRuleException("INVALID_SUBJECT", "Temat: od 1 do 150 znaków.");
        String body = in.body() == null ? null : in.body().strip();
        if (body == null || body.isEmpty()) throw new BusinessRuleException("INVALID_BODY", "Napisz treść wiadomości.");
        if (body.length() > MAX_BODY) throw new BusinessRuleException("INVALID_BODY", "Treść może mieć najwyżej 20 000 znaków.");
        String preheader = limit(trim(in.preheader()), 200, "Zajawka");
        String heading = limit(trim(in.heading()), 150, "Nagłówek");
        String label = limit(trim(in.buttonLabel()), 60, "Tekst przycisku");
        String url = trim(in.buttonUrl());
        if ((label == null) != (url == null)) {
            throw new BusinessRuleException("INVALID_BUTTON", "Przycisk potrzebuje tekstu i adresu (albo usuń oba).");
        }
        if (url != null) {
            boolean ok = url.length() <= 500 && (url.startsWith("/") && !url.startsWith("//") || url.toLowerCase(Locale.ROOT).startsWith("https://"));
            if (!ok) throw new BusinessRuleException("INVALID_BUTTON", "Adres przycisku musi zaczynać się od https:// albo od / (strona Twojego sklepu).");
        }
        return new Clean(subject, preheader, heading, body, label, url);
    }

    private static String trim(String s) {
        return s == null || s.isBlank() ? null : s.strip();
    }

    private static String limit(String s, int max, String field) {
        if (s != null && s.length() > max) throw new BusinessRuleException("TOO_LONG", field + " może mieć najwyżej " + max + " znaków.");
        return s;
    }
}
