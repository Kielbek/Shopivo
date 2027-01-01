package pl.shopivo.reviews;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pl.shopivo.audit.AuditEntry;
import pl.shopivo.audit.AuditLog;
import pl.shopivo.orders.OrderModel.OrderStatus;
import pl.shopivo.orders.OrderModel.OrderView;
import pl.shopivo.orders.Orders;
import pl.shopivo.shared.crypto.Tokens;
import pl.shopivo.shared.error.ApiException;
import pl.shopivo.shared.error.BusinessRuleException;
import pl.shopivo.shared.error.ConflictException;
import pl.shopivo.shared.error.NotFoundException;
import pl.shopivo.shared.persistence.UuidV7;
import pl.shopivo.shared.tenancy.TenantContext;

/**
 * Product reviews of the current store. Only verified buyers can write one: the customer gets a one-time link (hash
 * stored) after the order is completed, which lists exactly the products of that order. Every review waits for
 * moderation; the store can reply publicly.
 */
@Service
public class Reviews {

    static final Duration INVITATION_TTL = Duration.ofDays(90);

    private final JdbcTemplate jdbc;
    private final Orders orders;
    private final AuditLog auditLog;
    private final ApplicationEventPublisher events;

    private final pl.shopivo.stores.StorePreferences preferences;

    Reviews(JdbcTemplate jdbc, Orders orders, AuditLog auditLog, ApplicationEventPublisher events, pl.shopivo.stores.StorePreferences preferences) {
        this.preferences = preferences;
        this.jdbc = jdbc;
        this.orders = orders;
        this.auditLog = auditLog;
        this.events = events;
    }

    public enum Status { PENDING, APPROVED, REJECTED }

    /** Published after a customer submits a review (the store is notified after commit). */
    public record ReviewSubmitted(UUID tenantId, UUID reviewId) {
    }

    // ------------------------------------------------------------------------------------------------ invitations

    /** False when the store switched reviews off: nothing is shown in the store and no new reviews are collected. */
    public boolean enabled() {
        return preferences.current().aftersale().reviewsEnabled();
    }

    /** Creates the invitation of a completed order (idempotent) and returns the raw token, or null if one exists. */
    @Transactional
    public String invite(UUID orderId) {
        if (!enabled()) return null; // the store switched reviews off: no invitation e-mails
        UUID tenant = TenantContext.requireTenantId();
        String token = Tokens.newToken();
        int inserted = jdbc.update("""
                insert into review_invitations (id, tenant_id, order_id, token_hash, expires_at) values (?, ?, ?, ?, ?)
                on conflict (order_id) do nothing
                """, UuidV7.generate(), tenant, orderId, Tokens.sha256(token), java.sql.Timestamp.from(Instant.now().plus(INVITATION_TTL)));
        return inserted == 1 ? token : null;
    }

    /** A completed order whose review invitation is due now (stores that send it some days after completion). */
    public record DueInvitation(UUID tenantId, UUID orderId) {
    }

    /**
     * Orders, across stores (system context), whose delayed invitation is due: completed at least the store's number of days
     * ago (at most a week later, so a store switching the delay on does not mail its whole history) and not invited yet.
     */
    public List<DueInvitation> dueInvitations(int batch) {
        return TenantContext.callAsSystem(() -> jdbc.query("""
                select o.tenant_id, o.id from orders o
                join store_preferences p on p.tenant_id = o.tenant_id and p.reviews_enabled and p.review_invite_days > 0
                where o.status = 'COMPLETED' and o.source = 'STOREFRONT'
                  and o.completed_at <= now() - make_interval(days => p.review_invite_days)
                  and o.completed_at > now() - make_interval(days => p.review_invite_days + 7)
                  and not exists (select 1 from review_invitations r where r.order_id = o.id)
                order by o.completed_at limit ?
                """, (rs, i) -> new DueInvitation(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class)), batch));
    }

    /** Days after completion when this store's invitation goes out (0 = right away, when the order is completed). */
    public int inviteDelayDays() {
        return preferences.current().aftersale().inviteDays();
    }

    public record InvitationItem(UUID productId, String name, boolean reviewed, String imageUrl) {
    }

    public record Invitation(long orderNumber, String suggestedAuthor, List<InvitationItem> items) {
    }

    @Transactional(readOnly = true)
    public Invitation invitation(String token) {
        OrderView order = orderFor(token);
        Set<UUID> reviewed = reviewedProducts(order.id());
        Map<UUID, InvitationItem> items = new java.util.LinkedHashMap<>();
        order.items().stream().filter(i -> i.productId() != null).forEach(i ->
                items.putIfAbsent(i.productId(), new InvitationItem(i.productId(), i.name(), reviewed.contains(i.productId()), i.imageUrl())));
        return new Invitation(order.number(), suggestedAuthor(order.firstName(), order.lastName()), List.copyOf(items.values()));
    }

    public record ReviewInput(UUID productId, Integer rating, String body, String authorName, List<String> photos) {
        public ReviewInput(UUID productId, Integer rating, String body, String authorName) {
            this(productId, rating, body, authorName, List.of());
        }
    }

    @Transactional
    public void submit(String token, ReviewInput in) {
        store(orderFor(token), in);
    }

    /** Review written from a customer account: the caller must have checked that the order belongs to the account. */
    @Transactional
    public void submitForOrder(OrderView order, ReviewInput in) {
        if (!isVerifiedPurchase(order)) {
            throw new BusinessRuleException("NOT_VERIFIED_PURCHASE", "Opinię można wystawić po zrealizowaniu i opłaceniu zamówienia.");
        }
        store(order, in);
    }

    public record Reviewable(long orderNumber, UUID productId, String name, Instant completedAt, String imageUrl) {
    }

    /** Same eligibility as isVerifiedPurchase. One row per purchase and product, even for multiple variants. */
    private static final String PENDING = """
                select distinct on (o.created_at, o.number, i.product_id)
                       o.number, i.product_id, i.name, o.completed_at
                from orders o join order_items i on i.order_id = o.id and i.tenant_id = o.tenant_id
                where o.tenant_id = ? and lower(o.email) = lower(?)
                  and o.status = 'COMPLETED' and o.payment_status <> 'REFUNDED'
                  and (o.payment_status = 'PAID' or o.payment_method = 'COD')
                  and i.product_id is not null
                  and not exists (select 1 from product_reviews r where r.tenant_id = o.tenant_id
                                  and r.order_id = o.id and r.product_id = i.product_id)
                """;

    public record PendingPage(List<Reviewable> items, long total) {}

    @Transactional(readOnly = true)
    public PendingPage pendingPage(String email, int offset, int limit) {
        if (!enabled()) return new PendingPage(List.of(), 0);
        long total = jdbc.queryForObject("select count(*) from (" + PENDING + ") pending",
                Long.class, TenantContext.requireTenantId(), email);
        return new PendingPage(limit == 0 || offset >= total ? List.of() : pendingItems(email, offset, limit), total);
    }

    @Transactional(readOnly = true)
    public List<Reviewable> reviewableForEmail(String email) {
        return enabled() ? pendingItems(email, 0, Integer.MAX_VALUE) : List.of();
    }

    private List<Reviewable> pendingItems(String email, int offset, int limit) {
        var pending = jdbc.query(PENDING + """
                order by o.created_at desc, o.number desc, i.product_id, i.position, i.id limit ? offset ?
                """, (rs, row) -> new Reviewable(rs.getLong("number"), rs.getObject("product_id", UUID.class),
                rs.getString("name"), ts(rs, "completed_at"), null), TenantContext.requireTenantId(), email, limit, offset);
        if (pending.isEmpty()) return List.of();
        var photos = orders.productPhotos(pending.stream().map(Reviewable::productId).distinct().toList());
        return pending.stream().map(r -> new Reviewable(r.orderNumber(), r.productId(), r.name(), r.completedAt(),
                photos.get(r.productId()))).toList();
    }

    public record Written(long number, String name, UUID productId, int rating, String body, String status,
            String reply, Instant createdAt, List<String> photos) {}

    public List<Written> written(String email, int offset) {
        if (!enabled()) return List.of();
        return jdbc.query("""
                select o.number, i.name, r.* from product_reviews r
                join orders o on o.id = r.order_id and o.tenant_id = r.tenant_id
                join lateral (select name from order_items where tenant_id = r.tenant_id and order_id = r.order_id
                             and product_id = r.product_id order by position limit 1) i on true
                where r.tenant_id = ? and lower(o.email) = lower(?)
                order by r.created_at desc, r.id limit 7 offset ?
                """, (rs, n) -> new Written(rs.getLong("number"), rs.getString("name"), rs.getObject("product_id", UUID.class),
                rs.getInt("rating"), rs.getString("body"), rs.getString("status"), rs.getString("reply"),
                ts(rs,"created_at"), pl.shopivo.shared.CustomerPhotos.read(rs.getString("photos"))), TenantContext.requireTenantId(), email, offset);
    }

    /** Caller resolves a verified account's own order. Never let edits bypass moderation: a changed text or photos wait again. */
    @Transactional
    public void edit(OrderView order, ReviewInput in) {
        if (!enabled() || !isVerifiedPurchase(order)) throw new BusinessRuleException("REVIEW_LOCKED", "Nie można edytować tej opinii.");
        if (in.rating() == null || in.rating() < 1 || in.rating() > 5)
            throw new BusinessRuleException("INVALID_RATING", "Wybierz ocenę od 1 do 5 gwiazdek.");
        String photos = pl.shopivo.shared.CustomerPhotos.encode(in.photos());
        String body = clean(in.body(), 2000, "Opinia");
        // Stars alone are public at once; anything to read or look at goes back to moderation
        int count = jdbc.update("""
                update product_reviews set rating = ?, body = ?, moderated_by = null, moderated_at = null,
                       photos = case when ? then photos else ? end,
                       status = case when ?::text is null and (case when ? then photos else ? end) is null then 'APPROVED' else 'PENDING' end
                where tenant_id = ? and order_id = ? and product_id = ?
                """, in.rating(), body, in.photos() == null, photos, body, in.photos() == null, photos,
                TenantContext.requireTenantId(), order.id(), in.productId());
        if (count != 1) throw new NotFoundException("Nie znaleziono opinii.");
    }

    private void store(OrderView order, ReviewInput in) {
        if (in.productId() == null || order.items().stream().noneMatch(i -> in.productId().equals(i.productId()))) {
            throw new BusinessRuleException("PRODUCT_NOT_IN_ORDER", "Ten produkt nie należy do zamówienia.");
        }
        if (!enabled()) throw new BusinessRuleException("REVIEWS_OFF", "Ten sklep nie zbiera obecnie opinii.");
        if (in.rating() == null || in.rating() < 1 || in.rating() > 5) {
            throw new BusinessRuleException("INVALID_RATING", "Wybierz ocenę od 1 do 5 gwiazdek.");
        }
        String body = clean(in.body(), 2000, "Opinia");
        String author = clean(in.authorName(), 60, "Podpis");
        if (author == null) author = suggestedAuthor(order.firstName(), order.lastName());
        UUID id = UuidV7.generate();
        // Stars always count at once (only buyers of the product can rate). Only a written text waits for approval,
        // unless the store publishes texts of enough stars at once.
        int autoMin = preferences.current().aftersale().reviewsAutoMin();
        boolean photos = in.photos() != null && !in.photos().isEmpty();
        // Photos always wait for approval; a text waits unless the store publishes texts of enough stars at once
        Status status = !photos && (body == null || autoMin > 0 && in.rating() >= autoMin) ? Status.APPROVED : Status.PENDING;
        int inserted = jdbc.update("""
                insert into product_reviews (id, tenant_id, product_id, order_id, author_name, rating, body, status, photos) values (?, ?, ?, ?, ?, ?, ?, ?, ?)
                on conflict (order_id, product_id) do nothing
                """, id, TenantContext.requireTenantId(), in.productId(), order.id(), author, in.rating(), body, status.name(), pl.shopivo.shared.CustomerPhotos.encode(in.photos()));
        if (inserted == 0) throw new ConflictException("ALREADY_REVIEWED", "Ten produkt został już oceniony.");
        events.publishEvent(new ReviewSubmitted(TenantContext.requireTenantId(), id));
    }

    private OrderView orderFor(String token) {
        if (token == null || token.isBlank() || token.length() > 100) throw invalidLink();
        record Inv(UUID orderId, Instant expires) {
        }
        Inv inv = jdbc.query("select order_id, expires_at from review_invitations where tenant_id = ? and token_hash = ?",
                (rs, i) -> new Inv(rs.getObject(1, UUID.class), rs.getTimestamp(2).toInstant()), TenantContext.requireTenantId(),
                Tokens.sha256(token)).stream().findFirst().orElseThrow(Reviews::invalidLink);
        if (inv.expires().isBefore(Instant.now())) {
            throw new ApiException(org.springframework.http.HttpStatus.GONE, "INVITATION_EXPIRED", "Link do wystawienia opinii wygasł.");
        }
        OrderView order = orders.get(inv.orderId());
        if (!isVerifiedPurchase(order)) throw invalidLink();
        return order;
    }

    /**
     * A purchase counts as verified only when the order was delivered (completed) and actually paid — or paid on delivery
     * (cash on delivery) — and the money was not returned. Canceled or refunded orders never qualify.
     */
    public static boolean isVerifiedPurchase(OrderView order) {
        return order.status() == OrderStatus.COMPLETED
                && order.paymentStatus() != pl.shopivo.orders.OrderModel.PaymentStatus.REFUNDED
                && (order.paymentStatus() == pl.shopivo.orders.OrderModel.PaymentStatus.PAID
                        || order.paymentMethod() == pl.shopivo.orders.OrderModel.PaymentMethod.COD);
    }

    private static NotFoundException invalidLink() {
        return new NotFoundException("Link do wystawienia opinii jest nieprawidłowy.");
    }

    private Set<UUID> reviewedProducts(UUID orderId) {
        return Set.copyOf(jdbc.query("select product_id from product_reviews where tenant_id = ? and order_id = ?",
                (rs, i) -> rs.getObject(1, UUID.class), TenantContext.requireTenantId(), orderId));
    }

    // ------------------------------------------------------------------------------------------------ public

    public record PublicReview(String authorName, int rating, String body, Instant createdAt, String reply, Instant repliedAt, List<String> photos) {
    }

    public record Summary(double average, long count, long[] distribution) {
        public static final Summary EMPTY = new Summary(0, 0, new long[5]);
    }

    @Transactional(readOnly = true)
    public Summary summary(UUID productId) {
        return summaries(List.of(productId)).getOrDefault(productId, Summary.EMPTY);
    }

    /**
     * Average and count of ratings per product (for product cards and pages). Every rating counts, whatever happened
     * to its text: moderation hides a text, never the stars.
     */
    @Transactional(readOnly = true)
    public Map<UUID, Summary> summaries(Collection<UUID> productIds) {
        Map<UUID, long[]> dist = new HashMap<>();
        if (productIds.isEmpty() || !enabled()) return Map.of();
        jdbc.query("""
                select product_id, rating, count(*) from product_reviews
                where tenant_id = ? and product_id = any(?) group by product_id, rating
                """, rs -> {
                    dist.computeIfAbsent(rs.getObject(1, UUID.class), k -> new long[5])[rs.getInt(2) - 1] = rs.getLong(3);
                }, TenantContext.requireTenantId(), productIds.toArray(UUID[]::new));
        Map<UUID, Summary> result = new HashMap<>();
        dist.forEach((id, d) -> {
            long count = 0, sum = 0;
            for (int i = 0; i < 5; i++) {
                count += d[i];
                sum += d[i] * (i + 1);
            }
            result.put(id, new Summary(count == 0 ? 0 : Math.round(sum * 10.0 / count) / 10.0, count, d));
        });
        return result;
    }

    @Transactional(readOnly = true)
    public Page<PublicReview> approved(UUID productId, Pageable pageable) {
        if (!enabled()) return new PageImpl<>(List.of(), pageable, 0);
        UUID tenant = TenantContext.requireTenantId();
        // The store's order (Sklep i zakupy → Zwroty i opinie); ties: the newest first
        String order = switch (preferences.current().aftersale().sort()) {
            case HIGHEST -> "rating desc, created_at desc";
            case LOWEST -> "rating asc, created_at desc";
            case NEWEST -> "created_at desc";
        };
        // All ratings; the text (and the store's reply to it) only once approved
        Long total = jdbc.queryForObject("select count(*) from product_reviews where tenant_id = ? and product_id = ?",
                Long.class, tenant, productId);
        List<PublicReview> items = jdbc.query("select author_name, rating, case when status = 'APPROVED' then body end as body, created_at,"
                + " case when status = 'APPROVED' then reply end as reply, case when status = 'APPROVED' then replied_at end as replied_at,"
                + " case when status = 'APPROVED' then photos end as photos from product_reviews"
                + " where tenant_id = ? and product_id = ? order by " + order + ", id limit ? offset ?", (rs, i) -> new PublicReview(rs.getString(1), rs.getInt(2), rs.getString(3), ts(rs, "created_at"), rs.getString(5),
                ts(rs, "replied_at"), pl.shopivo.shared.CustomerPhotos.read(rs.getString(7))), tenant, productId, pageable.getPageSize(), pageable.getOffset());
        return new PageImpl<>(items, pageable, total == null ? 0 : total);
    }

    /** A highlighted review on the home page: who, how many stars, what and about which product. */
    public record FeaturedReview(String authorName, int rating, String body, Instant createdAt, String productName, String productSlug) {
    }

    /** The newest approved reviews with text across the store (home-page section). */
    @Transactional(readOnly = true)
    public List<FeaturedReview> latest(int limit) {
        if (!enabled()) return List.of();
        return jdbc.query("""
                select r.author_name, r.rating, r.body, r.created_at, p.name, p.slug from product_reviews r
                join products p on p.id = r.product_id and p.tenant_id = r.tenant_id and p.status = 'ACTIVE'
                where r.tenant_id = ? and r.status = 'APPROVED' and r.body is not null and length(r.body) > 0
                order by r.rating desc, r.created_at desc limit ?
                """, (rs, i) -> new FeaturedReview(rs.getString(1), rs.getInt(2), rs.getString(3), ts(rs, "created_at"), rs.getString(5),
                rs.getString(6)), TenantContext.requireTenantId(), Math.clamp(limit, 1, 12));
    }

    // ------------------------------------------------------------------------------------------------ moderation

    public record ReviewView(UUID id, UUID productId, String productName, UUID orderId, long orderNumber, String authorName, int rating,
            String body, Status status, String reply, Instant repliedAt, Instant moderatedAt, Instant createdAt, List<String> photos) {
    }

    @Transactional(readOnly = true)
    public Page<ReviewView> list(Status status, Pageable pageable) {
        UUID tenant = TenantContext.requireTenantId();
        List<Object> args = new ArrayList<>(List.of(tenant));
        String where = " where r.tenant_id = ?";
        if (status != null) {
            where += " and r.status = ?";
            args.add(status.name());
        }
        Long total = jdbc.queryForObject("select count(*) from product_reviews r" + where, Long.class, args.toArray());
        args.add(pageable.getPageSize());
        args.add(pageable.getOffset());
        List<ReviewView> items = labelled(jdbc.query("select r.* from product_reviews r" + where + " order by r.created_at desc, r.id limit ? offset ?",
                (rs, i) -> view(rs), args.toArray()));
        return new PageImpl<>(items, pageable, total == null ? 0 : total);
    }

    @Transactional(readOnly = true)
    public long pendingCount() {
        Long n = jdbc.queryForObject("select count(*) from product_reviews where tenant_id = ? and status = 'PENDING'", Long.class,
                TenantContext.requireTenantId());
        return n == null ? 0 : n;
    }

    @Transactional
    public ReviewView moderate(UUID id, Status status, UUID actor) {
        if (status == Status.PENDING) throw new BusinessRuleException("INVALID_STATUS", "Wybierz: opublikuj lub odrzuć.");
        UUID tenant = TenantContext.requireTenantId();
        if (jdbc.update("update product_reviews set status = ?, moderated_at = now(), moderated_by = ? where id = ? and tenant_id = ?",
                status.name(), actor, id, tenant) == 0) {
            throw new NotFoundException("Nie znaleziono opinii.");
        }
        auditLog.record(AuditEntry.tenant("review." + status.name().toLowerCase(), tenant, "review", id));
        return get(id);
    }

    @Transactional
    public ReviewView reply(UUID id, String reply) {
        UUID tenant = TenantContext.requireTenantId();
        String text = clean(reply, 2000, "Odpowiedź");
        if (jdbc.update("update product_reviews set reply = ?, replied_at = case when cast(? as text) is null then null else now() end where id = ? and tenant_id = ?",
                text, text, id, tenant) == 0) {
            throw new NotFoundException("Nie znaleziono opinii.");
        }
        auditLog.record(AuditEntry.tenant("review.replied", tenant, "review", id));
        return get(id);
    }

    @Transactional(readOnly = true)
    public ReviewView get(UUID id) {
        return labelled(jdbc.query("select * from product_reviews where id = ? and tenant_id = ?", (rs, i) -> view(rs), id,
                TenantContext.requireTenantId())).stream().findFirst().orElseThrow(() -> new NotFoundException("Nie znaleziono opinii."));
    }

    // ------------------------------------------------------------------------------------------------ helpers

    /** Product name and order number come from the orders module (the order's own snapshot), not from its tables. */
    private List<ReviewView> labelled(List<ReviewView> reviews) {
        Map<UUID, Orders.OrderLabel> labels = orders.labels(reviews.stream().map(ReviewView::orderId).collect(java.util.stream.Collectors.toSet()));
        return reviews.stream().map(r -> {
            Orders.OrderLabel l = labels.get(r.orderId());
            return new ReviewView(r.id(), r.productId(), l == null ? null : l.productNames().get(r.productId()), r.orderId(),
                    l == null ? 0 : l.number(), r.authorName(), r.rating(), r.body(), r.status(), r.reply(), r.repliedAt(), r.moderatedAt(), r.createdAt(), r.photos());
        }).toList();
    }

    private static ReviewView view(ResultSet rs) throws SQLException {
        return new ReviewView(rs.getObject("id", UUID.class), rs.getObject("product_id", UUID.class), null,
                rs.getObject("order_id", UUID.class), 0, rs.getString("author_name"), rs.getInt("rating"),
                rs.getString("body"), Status.valueOf(rs.getString("status")), rs.getString("reply"), ts(rs, "replied_at"),
                ts(rs, "moderated_at"), ts(rs, "created_at"), pl.shopivo.shared.CustomerPhotos.read(rs.getString("photos")));
    }

    private static Instant ts(ResultSet rs, String col) throws SQLException {
        var t = rs.getTimestamp(col);
        return t == null ? null : t.toInstant();
    }

    static String suggestedAuthor(String firstName, String lastName) {
        String f = firstName == null ? "" : firstName.strip();
        String l = lastName == null || lastName.isBlank() ? "" : " " + lastName.strip().charAt(0) + ".";
        String name = (f + l).strip();
        return name.isEmpty() ? "Klient" : name.length() > 60 ? name.substring(0, 60) : name;
    }

    private static String clean(String v, int max, String label) {
        if (v == null || v.isBlank()) return null;
        String s = v.replace("\r\n", "\n").strip();
        if (s.length() > max) throw new BusinessRuleException("TOO_LONG", label + ": najwyżej " + max + " znaków.");
        if (s.chars().anyMatch(ch -> ch < 0x20 && ch != '\n')) throw new BusinessRuleException("INVALID_CHARACTERS", label + " zawiera niedozwolone znaki.");
        return s;
    }
}
