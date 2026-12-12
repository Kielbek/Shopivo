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
import pl.shopivo.catalog.PublicCatalog;
import pl.shopivo.media.Media;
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

    /** Products shown as cards under the text. */
    static final int MAX_PRODUCTS = 4;

    public enum Status { DRAFT, SCHEDULED, SENDING, SENT, CANCELED }

    /** The main photo above the text: {@code urls} holds the variants (w400, w1200). */
    public record CampaignImage(UUID id, String alt, Map<String, String> urls) {
    }

    public record Campaign(UUID id, String subject, String preheader, String heading, String body, String buttonLabel, String buttonUrl,
            CampaignImage image, List<UUID> productIds, Instant scheduledAt, Status status, int recipientsCount, int sentCount, int failedCount, Instant createdAt, Instant updatedAt, Instant sendingAt,
            Instant sentAt, long version) {
    }

    /** {@code productIds}: up to 4 active products shown as cards (null = none). */
    public record CampaignInput(String subject, String preheader, String heading, String body, String buttonLabel, String buttonUrl,
            List<UUID> productIds, long version) {
    }

    private final JdbcTemplate jdbc;
    private final Stores stores;
    private final EmailTemplates templates;
    private final EmailSender sender;
    private final MarketingConsents consents;
    private final PlanFeatures plan;
    private final AuditLog auditLog;
    private final Media media;
    private final PublicCatalog catalog;
    private final String urlTemplate;
    private final Map<UUID, Integer> testsSent = new java.util.concurrent.ConcurrentHashMap<>();

    Campaigns(JdbcTemplate jdbc, Stores stores, EmailTemplates templates, EmailSender sender, MarketingConsents consents, PlanFeatures plan,
            AuditLog auditLog, Media media, PublicCatalog catalog,
            @Value("${shopivo.storefront-url-template:https://{host}}") String urlTemplate) {
        this.media = media;
        this.catalog = catalog;
        this.jdbc = jdbc;
        this.stores = stores;
        this.templates = templates;
        this.sender = sender;
        this.consents = consents;
        this.plan = plan;
        this.auditLog = auditLog;
        this.urlTemplate = urlTemplate;
    }

    private static final String SELECT = """
            select c.*, m.alt as image_alt, m.variant_ext as image_ext from newsletter_campaigns c
            left join media_assets m on m.id = c.image_id and m.tenant_id = c.tenant_id
            """;

    private static final RowMapper<Campaign> ROW = (rs, i) -> new Campaign(rs.getObject("id", UUID.class), rs.getString("subject"),
            rs.getString("preheader"), rs.getString("heading"), rs.getString("body"), rs.getString("button_label"), rs.getString("button_url"),
            image(rs), uuids(rs, "product_ids"), ts(rs, "scheduled_at"), Status.valueOf(rs.getString("status")), rs.getInt("recipients_count"), rs.getInt("sent_count"), rs.getInt("failed_count"),
            rs.getTimestamp("created_at").toInstant(), rs.getTimestamp("updated_at").toInstant(), ts(rs, "sending_at"), ts(rs, "sent_at"),
            rs.getLong("version"));

    private static CampaignImage image(java.sql.ResultSet rs) throws java.sql.SQLException {
        UUID id = rs.getObject("image_id", UUID.class);
        if (id == null || rs.getString("image_ext") == null) return null;
        return new CampaignImage(id, rs.getString("image_alt"), Media.urls(rs.getObject("tenant_id", UUID.class), id, rs.getString("image_ext")));
    }

    private static List<UUID> uuids(java.sql.ResultSet rs, String col) throws java.sql.SQLException {
        java.sql.Array a = rs.getArray(col);
        return a == null ? List.of() : List.of((UUID[]) a.getArray());
    }

    private static Instant ts(java.sql.ResultSet rs, String col) throws java.sql.SQLException {
        var t = rs.getTimestamp(col);
        return t == null ? null : t.toInstant();
    }

    // ------------------------------------------------------------------------------------------------ panel

    @Transactional(readOnly = true)
    public List<Campaign> list() {
        return jdbc.query(SELECT + " where c.tenant_id = ? order by c.created_at desc limit 200", ROW,
                TenantContext.requireTenantId());
    }

    @Transactional(readOnly = true)
    public Campaign get(UUID id) {
        return jdbc.query(SELECT + " where c.id = ? and c.tenant_id = ?", ROW, id, TenantContext.requireTenantId())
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
                insert into newsletter_campaigns (id, tenant_id, subject, preheader, heading, body, button_label, button_url, product_ids, created_by)
                values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """, id, tenant, c.subject, c.preheader, c.heading, c.body, c.buttonLabel, c.buttonUrl, products(in.productIds()), actor);
        auditLog.record(AuditEntry.tenant("newsletter.campaign.created", tenant, "newsletter_campaign", id));
        return get(id);
    }

    @Transactional
    public Campaign update(UUID id, CampaignInput in) {
        UUID tenant = TenantContext.requireTenantId();
        Campaign current = get(id);
        if (current.status() == Status.SCHEDULED) {
            throw new ConflictException("CAMPAIGN_SCHEDULED", "Kampania czeka na wysyłkę. Aby ją zmienić, najpierw anuluj planowanie.");
        }
        if (current.status() != Status.DRAFT) throw new ConflictException("CAMPAIGN_NOT_DRAFT", "Wysłanej kampanii nie można już zmienić.");
        Clean c = clean(in);
        int updated = jdbc.update("""
                update newsletter_campaigns set subject = ?, preheader = ?, heading = ?, body = ?, button_label = ?, button_url = ?,
                    product_ids = ?, updated_at = now(), version = version + 1
                where id = ? and tenant_id = ? and version = ? and status = 'DRAFT'
                """, c.subject, c.preheader, c.heading, c.body, c.buttonLabel, c.buttonUrl, products(in.productIds()), id, tenant, in.version());
        if (updated == 0) throw new ConflictException("STALE_VERSION", "Ktoś w międzyczasie zmienił tę kampanię. Odśwież stronę.");
        return get(id);
    }

    @Transactional
    public void delete(UUID id) {
        UUID tenant = TenantContext.requireTenantId();
        Campaign current = get(id);
        if (current.status() == Status.SENDING) throw new ConflictException("CAMPAIGN_SENDING", "Najpierw zatrzymaj wysyłkę.");
        media.deleteOwner(Media.CAMPAIGN_OWNER, id);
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
        return queue(id);
    }

    /**
     * Plans sending for a moment in the future (at most a year ahead). Until then the campaign can't be edited; cancelling
     * the plan turns it back into a draft. Recipients are taken at the moment of sending.
     */
    @Transactional
    public Campaign schedule(UUID id, Instant at, long version) {
        UUID tenant = TenantContext.requireTenantId();
        plan.require(tenant, PlanFeature.MARKETING_TOOLS);
        Campaign campaign = get(id);
        if (campaign.status() != Status.DRAFT) throw new ConflictException("CAMPAIGN_NOT_DRAFT", "Zaplanować można tylko szkic kampanii.");
        if (campaign.version() != version) throw new ConflictException("STALE_VERSION", "Ktoś w międzyczasie zmienił tę kampanię. Odśwież stronę.");
        Instant now = Instant.now();
        if (at == null || at.isBefore(now.plusSeconds(5 * 60))) {
            throw new BusinessRuleException("INVALID_SCHEDULE", "Wybierz termin co najmniej 5 minut od teraz.");
        }
        if (at.isAfter(now.plus(java.time.Duration.ofDays(365)))) {
            throw new BusinessRuleException("INVALID_SCHEDULE", "Kampanię można zaplanować najwyżej rok naprzód.");
        }
        jdbc.update("""
                update newsletter_campaigns set status = 'SCHEDULED', scheduled_at = ?, updated_at = now(), version = version + 1
                where id = ? and tenant_id = ?
                """, java.sql.Timestamp.from(at), id, tenant);
        auditLog.record(AuditEntry.tenant("newsletter.campaign.scheduled", tenant, "newsletter_campaign", id).with(Map.of("at", at.toString())));
        return get(id);
    }

    /** Cancels a planned sending: the campaign becomes a draft again. */
    @Transactional
    public Campaign unschedule(UUID id) {
        UUID tenant = TenantContext.requireTenantId();
        Campaign campaign = get(id);
        if (campaign.status() != Status.SCHEDULED) throw new ConflictException("CAMPAIGN_NOT_SCHEDULED", "Ta kampania nie jest zaplanowana.");
        jdbc.update("""
                update newsletter_campaigns set status = 'DRAFT', scheduled_at = null, updated_at = now(), version = version + 1
                where id = ? and tenant_id = ? and status = 'SCHEDULED'
                """, id, tenant);
        auditLog.record(AuditEntry.tenant("newsletter.campaign.unscheduled", tenant, "newsletter_campaign", id));
        return get(id);
    }

    /** Starts the campaigns whose planned time has come (system context, called by the background job). */
    public int startScheduled() {
        record Due(UUID tenant, UUID id) {
        }
        List<Due> due = TenantContext.callAsSystem(() -> jdbc.query(
                "select tenant_id, id from newsletter_campaigns where status = 'SCHEDULED' and scheduled_at <= now() order by scheduled_at limit 50",
                (rs, i) -> new Due(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class))));
        for (Due d : due) {
            TenantContext.runInTenant(d.tenant(), () -> {
                try {
                    plan.require(d.tenant(), PlanFeature.MARKETING_TOOLS);
                    queue(d.id());
                } catch (RuntimeException e) {
                    // No subscribers any more, or the plan no longer has marketing tools: not sent, the merchant sees it as cancelled
                    log.warn("Scheduled campaign {} not started: {}", d.id(), e.getClass().getSimpleName());
                    jdbc.update("update newsletter_campaigns set status = 'CANCELED', updated_at = now(), version = version + 1 "
                            + "where id = ? and tenant_id = ? and status = 'SCHEDULED'", d.id(), d.tenant());
                }
            });
        }
        return due.size();
    }

    private Campaign queue(UUID id) {
        UUID tenant = TenantContext.requireTenantId();
        int queued = jdbc.update("""
                insert into newsletter_deliveries (campaign_id, subscriber_id, tenant_id, email)
                select ?, s.id, s.tenant_id, s.email from newsletter_subscribers s where s.tenant_id = ? and s.status = 'CONFIRMED'
                  and not exists (select 1 from marketing_opt_outs o where o.tenant_id = s.tenant_id and o.email = s.email and o.created_at > s.confirmed_at)
                """, id, tenant);
        if (queued == 0) throw new BusinessRuleException("NO_SUBSCRIBERS", "Nie masz jeszcze potwierdzonych subskrybentów newslettera.");
        jdbc.update("""
                update newsletter_campaigns set status = 'SENDING', recipients_count = ?, sending_at = now(), scheduled_at = null,
                    updated_at = now(), version = version + 1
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
        if (c.image() != null) {
            vars.put("imageUrl", absolute(base, c.image().urls().get("w1200")));
            vars.put("imageAlt", c.image().alt() != null ? c.image().alt() : c.heading() != null ? c.heading() : c.subject());
        }
        List<Map<String, Object>> products = new ArrayList<>();
        for (PublicCatalog.ProductCard p : catalog.cards(c.productIds())) {
            Map<String, Object> card = new HashMap<>();
            card.put("name", p.name());
            card.put("url", base + "/produkt/" + p.slug());
            card.put("imageUrl", p.imageUrl() == null ? null : absolute(base, p.imageUrl()));
            card.put("imageAlt", p.imageAlt() != null ? p.imageAlt() : p.name());
            // Current price only (no old price or discount: those need the 30-day lowest price, Omnibus)
            card.put("price", (p.maxPriceMinor() > p.priceMinor() ? "od " : "") + money(p.priceMinor()));
            products.add(card);
        }
        if (!products.isEmpty()) {
            // Two cards per row; an odd last card gets an empty neighbour so it keeps half the width
            List<List<Map<String, Object>>> rows = new ArrayList<>();
            for (int i = 0; i < products.size(); i += 2) {
                List<Map<String, Object>> row = new ArrayList<>();
                row.add(products.get(i));
                row.add(i + 1 < products.size() ? products.get(i + 1) : null);
                rows.add(row);
            }
            vars.put("productRows", rows);
        }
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

    private static String absolute(String base, String url) {
        return url == null || url.startsWith("http") ? url : base + url;
    }

    static String money(long minor) {
        java.text.NumberFormat f = java.text.NumberFormat.getNumberInstance(Locale.forLanguageTag("pl-PL"));
        f.setMinimumFractionDigits(2);
        f.setMaximumFractionDigits(2);
        return f.format(minor / 100.0) + " zł";
    }

    // ------------------------------------------------------------------------------------------------ main photo

    /** Sets the campaign's main photo (replacing the previous one). Not transactional — see {@link Media#upload}. */
    public Campaign setImage(UUID id, byte[] data, String alt) {
        UUID tenant = TenantContext.requireTenantId();
        Campaign current = get(id);
        if (current.status() != Status.DRAFT) throw new ConflictException("CAMPAIGN_NOT_DRAFT", "Zmienić można tylko szkic kampanii.");
        // A replaced photo keeps its description unless a new one is given
        if ((alt == null || alt.isBlank()) && current.image() != null) alt = current.image().alt();
        if (current.image() != null) media.delete(Media.CAMPAIGN_OWNER, id, current.image().id());
        Media.ImageView image = media.upload(Media.CAMPAIGN_OWNER, id, data, alt, () -> lockDraft(id));
        jdbc.update("update newsletter_campaigns set image_id = ?, updated_at = now(), version = version + 1 where id = ? and tenant_id = ?",
                image.id(), id, tenant);
        auditLog.record(AuditEntry.tenant("newsletter.campaign.image_set", tenant, "newsletter_campaign", id));
        return get(id);
    }

    @Transactional
    public Campaign removeImage(UUID id) {
        UUID tenant = TenantContext.requireTenantId();
        lockDraft(id);
        Campaign current = get(id);
        if (current.image() != null) media.delete(Media.CAMPAIGN_OWNER, id, current.image().id());
        jdbc.update("update newsletter_campaigns set image_id = null, updated_at = now(), version = version + 1 where id = ? and tenant_id = ?",
                id, tenant);
        return get(id);
    }

    @Transactional
    public Campaign describeImage(UUID id, String alt) {
        lockDraft(id);
        Campaign current = get(id);
        if (current.image() == null) throw new NotFoundException("Kampania nie ma zdjęcia.");
        String clean = alt == null || alt.isBlank() ? null : alt.strip();
        if (clean != null && clean.length() > 200) throw new BusinessRuleException("TOO_LONG", "Opis zdjęcia może mieć najwyżej 200 znaków.");
        media.update(Media.CAMPAIGN_OWNER, id, null, Map.of(current.image().id(), clean == null ? "" : clean));
        return get(id);
    }

    private void lockDraft(UUID id) {
        String status = jdbc.query("select status from newsletter_campaigns where id = ? and tenant_id = ? for update",
                (rs, i) -> rs.getString(1), id, TenantContext.requireTenantId()).stream().findFirst().orElseThrow(NotFoundException::new);
        if (!"DRAFT".equals(status)) throw new ConflictException("CAMPAIGN_NOT_DRAFT", "Zmienić można tylko szkic kampanii.");
    }

    /** Validated product ids: at most 4, each an active product of this store. */
    private UUID[] products(List<UUID> ids) {
        if (ids == null || ids.isEmpty()) return new UUID[0];
        List<UUID> wanted = ids.stream().filter(java.util.Objects::nonNull).distinct().toList();
        if (wanted.size() > MAX_PRODUCTS) throw new BusinessRuleException("TOO_MANY_PRODUCTS", "W wiadomości mogą być najwyżej " + MAX_PRODUCTS + " produkty.");
        if (catalog.cards(wanted).size() != wanted.size()) {
            throw new BusinessRuleException("INVALID_PRODUCT", "Do wiadomości można dodać tylko aktywne produkty sklepu.");
        }
        return wanted.toArray(UUID[]::new);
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
