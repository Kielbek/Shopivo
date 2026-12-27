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

    /** Who receives the campaign: all confirmed subscribers, or those who did / did not order, or who bought from a category. */
    public enum Audience { ALL, CUSTOMERS, NON_CUSTOMERS, CATEGORY_BUYERS }

    /** Test e-mails sent at once to addresses typed in the panel. */
    static final int MAX_TEST_ADDRESSES = 3;
    /** Orders placed this many days after a click on a campaign link count as coming from it. */
    static final int ATTRIBUTION_DAYS = 7;

    /** One link of a sent campaign: recipients who clicked it and all clicks. */
    public record LinkStat(String url, int clickers, int clicks) {
    }

    /**
     * Results of a sent campaign: recipients who clicked any link, all clicks, and orders (with their total) placed from the
     * clicking address within {@link #ATTRIBUTION_DAYS} days of the first click. {@code links} is empty in lists.
     */
    public record Stats(int clickers, int clicks, int orders, long revenueMinor, List<LinkStat> links) {
    }

    /** The main photo above the text: {@code urls} holds the variants (w400, w1200). */
    public record CampaignImage(UUID id, String alt, Map<String, String> urls) {
    }

    public record Campaign(UUID id, String subject, String preheader, String heading, String body, String buttonLabel, String buttonUrl,
            CampaignImage image, List<UUID> productIds, Instant scheduledAt, Audience audience, UUID audienceCategoryId, Status status,
            int recipientsCount, int sentCount, int failedCount, Instant createdAt, Instant updatedAt, Instant sendingAt, Instant sentAt, Stats stats,
            long version) {

        Campaign withStats(Stats s) {
            return new Campaign(id, subject, preheader, heading, body, buttonLabel, buttonUrl, image, productIds, scheduledAt, audience,
                    audienceCategoryId, status, recipientsCount, sentCount, failedCount, createdAt, updatedAt, sendingAt, sentAt, s, version);
        }
    }

    /**
     * {@code productIds}: up to 4 active products shown as cards (null = none). {@code audience} null = all subscribers;
     * {@code audienceCategoryId} only with {@link Audience#CATEGORY_BUYERS}.
     */
    public record CampaignInput(String subject, String preheader, String heading, String body, String buttonLabel, String buttonUrl,
            List<UUID> productIds, Audience audience, UUID audienceCategoryId, long version) {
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
    private final MarketingTokens tokens;
    private final String urlTemplate;
    private final Map<UUID, Integer> testsSent = new java.util.concurrent.ConcurrentHashMap<>();

    private final pl.shopivo.stores.StoreEmailBranding branding;

    Campaigns(JdbcTemplate jdbc, Stores stores, EmailTemplates templates, EmailSender sender, MarketingConsents consents, PlanFeatures plan,
            AuditLog auditLog, Media media, PublicCatalog catalog, MarketingTokens tokens,
            @Value("${shopivo.storefront-url-template:https://{host}}") String urlTemplate, pl.shopivo.stores.StoreEmailBranding branding) {
        this.branding = branding;
        this.media = media;
        this.catalog = catalog;
        this.tokens = tokens;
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
            image(rs), uuids(rs, "product_ids"), ts(rs, "scheduled_at"), Audience.valueOf(rs.getString("audience")),
            rs.getObject("audience_category_id", UUID.class), Status.valueOf(rs.getString("status")), rs.getInt("recipients_count"),
            rs.getInt("sent_count"), rs.getInt("failed_count"), rs.getTimestamp("created_at").toInstant(), rs.getTimestamp("updated_at").toInstant(),
            ts(rs, "sending_at"), ts(rs, "sent_at"), null, rs.getLong("version"));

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
    public Map<String, Long> counts() {
        return jdbc.queryForObject("""
                select count(*), count(*) filter (where status = 'DRAFT'), count(*) filter (where status = 'SCHEDULED'),
                       count(*) filter (where status in ('SENDING', 'SENT', 'CANCELED'))
                from newsletter_campaigns where tenant_id = ?
                """, (rs, i) -> Map.of("all", rs.getLong(1), "drafts", rs.getLong(2), "scheduled", rs.getLong(3),
                "sent", rs.getLong(4)), TenantContext.requireTenantId());
    }

    @Transactional(readOnly = true)
    public List<Campaign> list(String tab, int page) {
        UUID tenant = TenantContext.requireTenantId();
        String filter = switch (tab) {
            case "drafts" -> " and c.status = 'DRAFT'";
            case "scheduled" -> " and c.status = 'SCHEDULED'";
            case "sent" -> " and c.status in ('SENDING', 'SENT', 'CANCELED')";
            default -> "";
        };
        String sort = "scheduled".equals(tab) ? "c.scheduled_at, c.id" : "c.created_at desc, c.id";
        List<Campaign> list = jdbc.query(SELECT + " where c.tenant_id = ?" + filter + " order by " + sort + " limit 25 offset ?",
                ROW, tenant, Math.max(page, 0) * 25L);
        Map<UUID, Stats> stats = summaries(list.stream().filter(c -> c.sendingAt() != null).map(Campaign::id).toList());
        return list.stream().map(c -> stats.containsKey(c.id()) ? c.withStats(stats.get(c.id())) : c).toList();
    }

    /** One campaign with its results, including clicks per link. */
    @Transactional(readOnly = true)
    public Campaign details(UUID id) {
        Campaign c = get(id);
        if (c.sendingAt() == null) return c;
        Stats sum = summaries(List.of(id)).getOrDefault(id, new Stats(0, 0, 0, 0, List.of()));
        List<LinkStat> links = jdbc.query("""
                select url, count(*) as clickers, sum(clicks) as clicks from newsletter_clicks where campaign_id = ? and tenant_id = ?
                group by url order by count(*) desc, url limit 20
                """, (rs, i) -> new LinkStat(rs.getString(1), rs.getInt(2), rs.getInt(3)), id, TenantContext.requireTenantId());
        return c.withStats(new Stats(sum.clickers(), sum.clicks(), sum.orders(), sum.revenueMinor(), links));
    }

    private Map<UUID, Stats> summaries(List<UUID> ids) {
        Map<UUID, Stats> out = new HashMap<>();
        if (ids.isEmpty()) return out;
        UUID tenant = TenantContext.requireTenantId();
        UUID[] arr = ids.toArray(UUID[]::new);
        jdbc.query("""
                select k.campaign_id, count(distinct k.subscriber_id), sum(k.clicks) from newsletter_clicks k
                where k.tenant_id = ? and k.campaign_id = any(?) group by k.campaign_id
                """, rs -> {
            out.put(rs.getObject(1, UUID.class), new Stats(rs.getInt(2), rs.getInt(3), 0, 0, List.of()));
        }, tenant, arr);
        // Orders from the clicking address within the attribution window after its first click; each order once per campaign
        jdbc.query("""
                with firsts as (
                    select k.campaign_id, d.email, min(k.first_at) as at from newsletter_clicks k
                    join newsletter_deliveries d on d.campaign_id = k.campaign_id and d.subscriber_id = k.subscriber_id
                    where k.tenant_id = ? and k.campaign_id = any(?) group by k.campaign_id, d.email)
                select f.campaign_id, count(distinct o.id), coalesce(sum(round((o.total_minor) * coalesce(o.main_rate, 0))), 0) from firsts f
                join orders o on o.tenant_id = ? and lower(o.email) = lower(f.email) and o.status <> 'CANCELED'
                    and o.created_at >= f.at and o.created_at < f.at + make_interval(days => ?)
                group by f.campaign_id
                """, rs -> {
            UUID id = rs.getObject(1, UUID.class);
            Stats prev = out.getOrDefault(id, new Stats(0, 0, 0, 0, List.of()));
            out.put(id, new Stats(prev.clickers(), prev.clicks(), rs.getInt(2), rs.getLong(3), List.of()));
        }, tenant, arr, tenant, ATTRIBUTION_DAYS);
        return out;
    }

    @Transactional(readOnly = true)
    public Campaign get(UUID id) {
        return jdbc.query(SELECT + " where c.id = ? and c.tenant_id = ?", ROW, id, TenantContext.requireTenantId())
                .stream().findFirst().orElseThrow(NotFoundException::new);
    }

    /** Confirmed subscribers who would receive a campaign sent now. */
    @Transactional(readOnly = true)
    public long audience() {
        return audience(Audience.ALL, null);
    }

    /** Confirmed subscribers of the chosen group who would receive a campaign sent now. */
    @Transactional(readOnly = true)
    public long audience(Audience audience, UUID categoryId) {
        UUID tenant = TenantContext.requireTenantId();
        List<Object> args = new ArrayList<>(List.of(tenant));
        String filter = audienceFilter(audience, categoryId, args);
        Long n = jdbc.queryForObject("select count(*) from newsletter_subscribers s where s.tenant_id = ? and s.status = 'CONFIRMED' "
                + NOT_OPTED_OUT + filter, Long.class, args.toArray());
        return n == null ? 0 : n;
    }

    private static final String NOT_OPTED_OUT = """
             and not exists (select 1 from marketing_opt_outs o where o.tenant_id = s.tenant_id and o.email = s.email and o.created_at > s.confirmed_at)
            """;
    // Orders are read straight from the orders tables (the orders module itself depends on this one, so it can't be called)
    private static final String ORDERED = """
            exists (select 1 from orders o where o.tenant_id = s.tenant_id and lower(o.email) = lower(s.email) and o.status <> 'CANCELED')""";

    /** SQL condition on subscriber {@code s} for the group; adds its parameters to {@code args}. */
    private static String audienceFilter(Audience audience, UUID categoryId, List<Object> args) {
        return switch (audience == null ? Audience.ALL : audience) {
            case ALL -> "";
            case CUSTOMERS -> " and " + ORDERED;
            case NON_CUSTOMERS -> " and not " + ORDERED;
            case CATEGORY_BUYERS -> {
                args.add(categoryId);
                // The category and all its subcategories
                yield """
                         and exists (select 1 from orders o join order_items i on i.order_id = o.id and i.tenant_id = o.tenant_id
                            join product_categories pc on pc.product_id = i.product_id and pc.tenant_id = o.tenant_id
                            where o.tenant_id = s.tenant_id and lower(o.email) = lower(s.email) and o.status <> 'CANCELED'
                              and pc.category_id in (with recursive t(id) as (select ?::uuid union all
                                  select c.id from categories c join t on c.parent_id = t.id) select id from t))
                        """;
            }
        };
    }

    private void checkAudience(Audience audience, UUID categoryId) {
        if (audience == Audience.CATEGORY_BUYERS) {
            if (categoryId == null) throw new BusinessRuleException("INVALID_AUDIENCE", "Wybierz kategorię.");
            Boolean exists = jdbc.queryForObject("select exists (select 1 from categories where id = ? and tenant_id = ?)", Boolean.class,
                    categoryId, TenantContext.requireTenantId());
            if (!Boolean.TRUE.equals(exists)) throw new BusinessRuleException("INVALID_AUDIENCE", "Wybrana kategoria nie istnieje.");
        }
    }

    @Transactional
    public Campaign create(CampaignInput in, UUID actor) {
        UUID tenant = TenantContext.requireTenantId();
        Clean c = clean(in);
        Audience audience = in.audience() == null ? Audience.ALL : in.audience();
        UUID category = audience == Audience.CATEGORY_BUYERS ? in.audienceCategoryId() : null;
        checkAudience(audience, category);
        UUID id = UuidV7.generate();
        jdbc.update("""
                insert into newsletter_campaigns (id, tenant_id, subject, preheader, heading, body, button_label, button_url, product_ids,
                    audience, audience_category_id, created_by)
                values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """, id, tenant, c.subject, c.preheader, c.heading, c.body, c.buttonLabel, c.buttonUrl, products(in.productIds()),
                audience.name(), category, actor);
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
        Audience audience = in.audience() == null ? Audience.ALL : in.audience();
        UUID category = audience == Audience.CATEGORY_BUYERS ? in.audienceCategoryId() : null;
        checkAudience(audience, category);
        int updated = jdbc.update("""
                update newsletter_campaigns set subject = ?, preheader = ?, heading = ?, body = ?, button_label = ?, button_url = ?,
                    product_ids = ?, audience = ?, audience_category_id = ?, updated_at = now(), version = version + 1
                where id = ? and tenant_id = ? and version = ? and status = 'DRAFT'
                """, c.subject, c.preheader, c.heading, c.body, c.buttonLabel, c.buttonUrl, products(in.productIds()), audience.name(), category,
                id, tenant, in.version());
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

    /**
     * A new draft with the same content, recipients and products ("Kopia: …"); the main photo is copied too. Not
     * transactional because copying the photo goes through {@link Media#upload}.
     */
    public Campaign duplicate(UUID id, UUID actor) {
        Campaign source = get(id);
        String subject = "Kopia: " + source.subject();
        if (subject.length() > 150) subject = subject.substring(0, 150);
        Campaign copy = create(new CampaignInput(subject, source.preheader(), source.heading(), source.body(), source.buttonLabel(),
                source.buttonUrl(), activeProducts(source.productIds()), source.audience(), source.audienceCategoryId(), 0), actor);
        if (source.image() != null) {
            try {
                var bytes = media.original(Media.CAMPAIGN_OWNER, id, source.image().id());
                if (bytes.isPresent()) copy = setImage(copy.id(), bytes.get(), source.image().alt());
            } catch (RuntimeException e) {
                // The copy is still useful without its photo; the merchant can add it again
                log.warn("Photo of campaign {} not copied: {}", id, e.getClass().getSimpleName());
            }
        }
        return copy;
    }

    /** Products of an older campaign that are still active (inactive ones would make the copy invalid). */
    private List<UUID> activeProducts(List<UUID> ids) {
        return catalog.cards(ids).stream().map(PublicCatalog.ProductCard::id).toList();
    }

    /**
     * Sends the campaign marked [TEST] to up to {@link #MAX_TEST_ADDRESSES} addresses to check how it looks; links are not
     * tracked. At most {@link #MAX_TESTS} test e-mails per campaign, so this can't replace the subscriber list.
     */
    public List<String> sendTest(UUID id, List<String> to) {
        UUID tenant = TenantContext.requireTenantId();
        List<String> addresses = to.stream().filter(java.util.Objects::nonNull).map(String::strip).filter(a -> !a.isEmpty())
                .map(a -> a.toLowerCase(Locale.ROOT)).distinct().toList();
        if (addresses.isEmpty()) throw new BusinessRuleException("INVALID_EMAIL", "Podaj adres e-mail.");
        if (addresses.size() > MAX_TEST_ADDRESSES) {
            throw new BusinessRuleException("TOO_MANY_ADDRESSES", "Test możesz wysłać naraz najwyżej na " + MAX_TEST_ADDRESSES + " adresy.");
        }
        for (String a : addresses) {
            if (a.length() > 254 || !EMAIL.matcher(a).matches()) throw new BusinessRuleException("INVALID_EMAIL", "Nieprawidłowy adres: " + a);
        }
        Campaign campaign = get(id);
        int sent = testsSent.merge(id, addresses.size(), Integer::sum);
        if (sent > MAX_TESTS) {
            testsSent.merge(id, -addresses.size(), Integer::sum);
            throw new BusinessRuleException("TEST_LIMIT", "Wysłano już " + MAX_TESTS + " wiadomości testowych tej kampanii.");
        }
        StoreView store = stores.current();
        List<PublicCatalog.ProductCard> cards = catalog.cards(campaign.productIds());
        for (String a : addresses) sender.send(render(store, campaign, a, null, cards));
        auditLog.record(AuditEntry.tenant("newsletter.campaign.test_sent", tenant, "newsletter_campaign", id).with(Map.of("count", addresses.size())));
        return addresses;
    }

    private static final java.util.regex.Pattern EMAIL = java.util.regex.Pattern.compile("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$");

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
        Campaign campaign = get(id);
        List<Object> args = new ArrayList<>(List.of(id, tenant));
        String filter = audienceFilter(campaign.audience(), campaign.audienceCategoryId(), args);
        int queued = jdbc.update("""
                insert into newsletter_deliveries (campaign_id, subscriber_id, tenant_id, email)
                select ?, s.id, s.tenant_id, s.email from newsletter_subscribers s where s.tenant_id = ? and s.status = 'CONFIRMED'
                """ + NOT_OPTED_OUT + filter, args.toArray());
        if (queued == 0) {
            throw new BusinessRuleException("NO_SUBSCRIBERS", campaign.audience() == Audience.ALL
                    ? "Nie masz jeszcze potwierdzonych subskrybentów newslettera."
                    : "W wybranej grupie odbiorców nie ma teraz potwierdzonych subskrybentów.");
        }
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

    private record Pending(UUID campaignId, UUID subscriberId, UUID tenantId, String email, boolean stillSubscribed) {
    }

    /** What one batch reuses for every e-mail of a campaign: loaded once, not per recipient. */
    private record Prepared(Campaign campaign, StoreView store, List<PublicCatalog.ProductCard> cards) {
    }

    /** Sends up to {@code batch} queued e-mails across stores (system context). Returns how many were attempted. */
    public int sendDue(int batch) {
        // Whether the recipient is still subscribed is read here, for the whole batch at once
        List<Pending> due = TenantContext.callAsSystem(() -> jdbc.query("""
                select d.campaign_id, d.subscriber_id, d.tenant_id, d.email, coalesce(s.status = 'CONFIRMED', false) from newsletter_deliveries d
                join newsletter_campaigns c on c.id = d.campaign_id and c.status = 'SENDING'
                left join newsletter_subscribers s on s.id = d.subscriber_id and s.tenant_id = d.tenant_id
                where d.status = 'PENDING'
                  -- paused while the store takes no orders (subscription ended); continues once it is paid again
                  and not exists (select 1 from subscriptions sub where sub.tenant_id = d.tenant_id and sub.access_ended_at is not null)
                order by c.sending_at, d.subscriber_id limit ?
                """, (rs, i) -> new Pending(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class), rs.getObject(3, UUID.class), rs.getString(4),
                rs.getBoolean(5)), batch));
        Map<UUID, Prepared> prepared = new HashMap<>();
        for (Pending p : due) {
            TenantContext.runInTenant(p.tenantId(), () -> deliver(p, prepared));
        }
        due.stream().map(p -> Map.entry(p.tenantId(), p.campaignId())).distinct()
                .forEach(e -> TenantContext.runInTenant(e.getKey(), () -> finishIfDone(e.getValue())));
        return due.size();
    }

    private void deliver(Pending p, Map<UUID, Prepared> prepared) {
        String status;
        if (!p.stillSubscribed()) {
            status = "SKIPPED"; // unsubscribed since the campaign was queued
        } else {
            try {
                Prepared ready = prepared.computeIfAbsent(p.campaignId(), id -> {
                    Campaign c = get(id);
                    return new Prepared(c, stores.current(), catalog.cards(c.productIds()));
                });
                sender.send(render(ready.store(), ready.campaign(), p.email(), p.subscriberId(), ready.cards()));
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

    // ------------------------------------------------------------------------------------------------ clicks

    /**
     * A click on a link of a sent campaign (store resolved from the host): counts it once per recipient and link and
     * returns where to go. Unsigned or altered links return empty — the caller then sends the visitor to the store's
     * home page, so this can never be used to redirect anywhere else.
     */
    public java.util.Optional<String> click(UUID tenant, UUID campaignId, UUID subscriberId, String encodedTarget, String signature) {
        String target;
        try {
            target = Base64Url.decode(encodedTarget);
        } catch (IllegalArgumentException e) {
            return java.util.Optional.empty();
        }
        if (target.length() > 1000 || !tokens.linkValid(tenant, campaignId, subscriberId, target, signature)) return java.util.Optional.empty();
        TenantContext.runInTenant(tenant, () -> jdbc.update("""
                insert into newsletter_clicks (tenant_id, campaign_id, subscriber_id, url)
                select d.tenant_id, d.campaign_id, d.subscriber_id, ? from newsletter_deliveries d
                where d.campaign_id = ? and d.subscriber_id = ? and d.tenant_id = ?
                on conflict (campaign_id, subscriber_id, url) do update set clicks = newsletter_clicks.clicks + 1, last_at = now()
                """, withoutUtm(target), campaignId, subscriberId, tenant));
        return java.util.Optional.of(target);
    }

    /** Links are grouped in the results without their UTM tags. */
    static String withoutUtm(String url) {
        String out = url.replaceAll("([?&])utm_(source|medium|campaign)=[^&#]*", "$1").replaceAll("[?&]+(#|$)", "$1").replaceAll("\\?&+", "?")
                .replaceAll("&&+", "&");
        return out.length() > 1000 ? out.substring(0, 1000) : out;
    }

    // ------------------------------------------------------------------------------------------------ e-mail

    String storeBase(StoreView store) {
        return urlTemplate.replace("{host}", store.primaryHostname());
    }

    /**
     * The e-mail for one recipient. With {@code subscriberId} (a real sending) every link goes through the click endpoint,
     * which counts it and redirects; a test ({@code subscriberId} null) links directly. Links to the store get UTM tags
     * either way, so the store's analytics show the visits as coming from this campaign.
     */
    EmailMessage render(StoreView store, Campaign c, String to, UUID subscriberId, List<PublicCatalog.ProductCard> cards) {
        boolean test = subscriberId == null;
        String base = storeBase(store);
        String token = consents.unsubscribeToken(to);
        String unsubscribe = base + "/newsletter?wypisz=1#t=" + token;
        UUID tenant = TenantContext.requireTenantId();
        java.util.function.UnaryOperator<String> link = url -> {
            String target = url.startsWith("/") ? base + utm(url, c) : url;
            if (test) return target;
            return base + "/api/v1/storefront/newsletter/click?c=" + c.id() + "&s=" + subscriberId + "&u="
                    + Base64Url.encode(target) + "&k=" + tokens.signLink(tenant, c.id(), subscriberId, target);
        };
        Map<String, Object> vars = new HashMap<>();
        vars.put("subject", (test ? "[TEST] " : "") + c.subject());
        vars.putAll(branding.of(store));
        vars.put("preheader", c.preheader());
        vars.put("heading", c.heading());
        vars.put("paragraphs", formatted(c.body(), link));
        if (c.image() != null) {
            vars.put("imageUrl", absolute(base, c.image().urls().get("w1200")));
            vars.put("imageAlt", c.image().alt() != null ? c.image().alt() : c.heading() != null ? c.heading() : c.subject());
        }
        List<Map<String, Object>> products = new ArrayList<>();
        for (PublicCatalog.ProductCard p : cards) {
            Map<String, Object> card = new HashMap<>();
            card.put("name", p.name());
            card.put("url", link.apply("/produkt/" + p.slug()));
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
            vars.put("actionUrl", link.apply(c.buttonUrl()));
            vars.put("actionLabel", c.buttonLabel());
        }
        vars.put("unsubscribeUrl", unsubscribe);
        EmailMessage message = templates.render("newsletter-campaign", to, vars);
        if (store.contactEmail() != null) message = message.withReplyTo(store.contactEmail());
        // One-click unsubscribe (RFC 8058) — required by large mailbox providers for bulk mail
        String oneClick = base + "/api/v1/storefront/newsletter/unsubscribe-one-click?t=" + java.net.URLEncoder.encode(token, java.nio.charset.StandardCharsets.UTF_8);
        return message.withHeaders(Map.of("List-Unsubscribe", "<" + oneClick + ">", "List-Unsubscribe-Post", "List-Unsubscribe=One-Click"));
    }

    /** Adds UTM tags to a store link (before any #fragment); existing UTM tags are kept as they are. */
    static String utm(String url, Campaign c) {
        if (url.contains("utm_source=")) return url;
        int hash = url.indexOf('#');
        String path = hash < 0 ? url : url.substring(0, hash);
        String fragment = hash < 0 ? "" : url.substring(hash);
        String name = slug(c.subject());
        return path + (path.contains("?") ? "&" : "?") + "utm_source=newsletter&utm_medium=email&utm_campaign="
                + java.net.URLEncoder.encode(name.isEmpty() ? "kampania" : name, java.nio.charset.StandardCharsets.UTF_8) + fragment;
    }

    private static String slug(String text) {
        String ascii = java.text.Normalizer.normalize(text.replace("ł", "l").replace("Ł", "L"), java.text.Normalizer.Form.NFD)
                .replaceAll("\\p{M}", "").toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]+", "-").replaceAll("(^-|-$)", "");
        return ascii.length() > 60 ? ascii.substring(0, 60).replaceAll("-$", "") : ascii;
    }

    /** URL-safe Base64 of link targets in click links. */
    static final class Base64Url {
        static String encode(String s) {
            return java.util.Base64.getUrlEncoder().withoutPadding().encodeToString(s.getBytes(java.nio.charset.StandardCharsets.UTF_8));
        }

        static String decode(String s) {
            if (s == null || s.length() > 1400) throw new IllegalArgumentException();
            return new String(java.util.Base64.getUrlDecoder().decode(s), java.nio.charset.StandardCharsets.UTF_8);
        }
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

    /** A piece of a line of text: plain, bold, or a link ({@code href} already tracked). */
    public record Segment(String text, boolean bold, String href) {
    }

    private static final java.util.regex.Pattern MARKUP = java.util.regex.Pattern.compile("\\*\\*(.+?)\\*\\*|\\[([^\\]\\n]{1,200})\\]\\(([^)\\s]{1,500})\\)");

    /** Paragraphs → lines → segments: {@code **bold**} and {@code [text](address)}; anything else stays plain text. */
    static List<List<List<Segment>>> formatted(String body, java.util.function.UnaryOperator<String> link) {
        List<List<List<Segment>>> out = new ArrayList<>();
        for (List<String> paragraph : paragraphs(body)) {
            List<List<Segment>> lines = new ArrayList<>();
            for (String line : paragraph) lines.add(segments(line, link));
            out.add(lines);
        }
        return out;
    }

    static List<Segment> segments(String line, java.util.function.UnaryOperator<String> link) {
        List<Segment> out = new ArrayList<>();
        java.util.regex.Matcher m = MARKUP.matcher(line);
        int at = 0;
        while (m.find()) {
            if (m.start() > at) out.add(new Segment(line.substring(at, m.start()), false, null));
            if (m.group(1) != null) {
                out.add(new Segment(m.group(1), true, null));
            } else if (validLink(m.group(3))) {
                out.add(new Segment(m.group(2), false, link.apply(m.group(3))));
            } else {
                out.add(new Segment(m.group(), false, null));
            }
            at = m.end();
        }
        if (at < line.length()) out.add(new Segment(line.substring(at), false, null));
        return out;
    }

    static boolean validLink(String url) {
        return url != null && url.length() <= 500 && (url.startsWith("/") && !url.startsWith("//") || url.toLowerCase(Locale.ROOT).startsWith("https://"));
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
        java.util.regex.Matcher links = MARKUP.matcher(body);
        while (links.find()) {
            if (links.group(3) != null && !validLink(links.group(3))) {
                throw new BusinessRuleException("INVALID_LINK", "Link „" + links.group(2) + "” musi prowadzić do strony sklepu (/…) albo zaczynać się od https://");
            }
        }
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
