package pl.shopivo.orders;

import java.security.SecureRandom;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Pattern;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pl.shopivo.email.EmailSender;
import pl.shopivo.email.EmailTemplates;
import pl.shopivo.audit.AuditEntry;
import pl.shopivo.audit.AuditLog;
import pl.shopivo.shared.crypto.SecretEncryptor;
import pl.shopivo.shared.crypto.Tokens;
import pl.shopivo.shared.error.BusinessRuleException;
import pl.shopivo.shared.error.ConflictException;
import pl.shopivo.shared.error.NotFoundException;
import pl.shopivo.shared.mail.MailText;
import pl.shopivo.shared.persistence.UuidV7;
import pl.shopivo.shared.tenancy.TenantContext;
import pl.shopivo.stores.StoreView;
import pl.shopivo.stores.Stores;

/**
 * Gift cards: a code with a balance, spent at checkout over one or more orders.
 * <ul>
 * <li>The code (16 characters, about 80 bits) is stored as a SHA-256 for lookup and encrypted for sending it again; the panel
 * shows its last 4 characters only. The full code is shown once, when the merchant issues the card.</li>
 * <li>Every change of the balance is a transaction row: issue, spending in an order, refund when the order is canceled,
 * a correction by the merchant.</li>
 * <li>Spending does not depend on the store's plan: a card already sold or given is money the store owes.</li>
 * </ul>
 */
@Service
public class GiftCards {

    public static final long MIN_MINOR = 100;
    public static final long MAX_MINOR = 2_000_000;
    private static final char[] ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ".toCharArray();
    private static final Pattern CODE = Pattern.compile("[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{16}");
    private static final Pattern EMAIL = Pattern.compile("^[^\\s@]+@[^\\s@]+\\.[^\\s@]{2,}$");
    private static final String AAD = "gift-card";
    private static final SecureRandom RANDOM = new SecureRandom();

    public enum Status { ACTIVE, USED, EXPIRED, DISABLED }

    public enum Kind { ISSUED, REDEEMED, REFUNDED, ADJUSTED }

    public record GiftCardView(UUID id, String last4, long initialMinor, long balanceMinor, String currency, Instant expiresAt,
            Status status, String recipientEmail, String recipientName, String message, String source, UUID orderId, Long orderNumber,
            Instant sentAt, Instant createdAt) {
    }

    public record TransactionView(long amountMinor, Kind kind, UUID orderId, Long orderNumber, String note, String actorName, Instant createdAt) {
    }

    public record Detail(GiftCardView card, List<TransactionView> transactions) {
    }

    /** The full code goes back only here, once. */
    public record Issued(GiftCardView card, String code) {
    }

    /** {@code expiresOn}: last day of validity (store's time zone), null = no end; {@code send}: e-mail the code to the recipient. */
    public record IssueInput(long amountMinor, String recipientEmail, String recipientName, String message, LocalDate expiresOn, boolean send) {
    }

    /** What the cart shows: the card's end of code and balance, or why it cannot be used now. */
    public record CartCard(UUID id, String last4, long balanceMinor, String problem) {
    }

    private final JdbcTemplate jdbc;
    private final Stores stores;
    private final SecretEncryptor encryptor;
    private final AuditLog auditLog;
    private final EmailTemplates templates;
    private final EmailSender sender;
    private final String urlTemplate;

    private final pl.shopivo.stores.StoreEmailBranding branding;

    GiftCards(JdbcTemplate jdbc, Stores stores, SecretEncryptor encryptor, AuditLog auditLog, EmailTemplates templates, EmailSender sender,
            @Value("${shopivo.storefront-url-template:https://{host}}") String urlTemplate, pl.shopivo.stores.StoreEmailBranding branding) {
        this.branding = branding;
        this.jdbc = jdbc;
        this.stores = stores;
        this.encryptor = encryptor;
        this.auditLog = auditLog;
        this.templates = templates;
        this.sender = sender;
        this.urlTemplate = urlTemplate;
    }

    // ------------------------------------------------------------------------------------------------ panel

    /** Newest first; {@code q}: end of the code, e-mail or name of the recipient. */
    @Transactional(readOnly = true)
    public List<GiftCardView> list(String q, Status status) {
        UUID tenant = TenantContext.requireTenantId();
        StringBuilder sql = new StringBuilder(SELECT + " where g.tenant_id = ?");
        List<Object> args = new ArrayList<>(List.of(tenant));
        String term = q == null ? "" : q.strip();
        if (!term.isEmpty()) {
            String normalized = normalize(term);
            sql.append(" and (g.last4 = ? or lower(g.recipient_email) like ? or lower(g.recipient_name) like ?)");
            args.add(normalized.length() >= 4 ? normalized.substring(normalized.length() - 4) : normalized);
            String like = "%" + term.toLowerCase(Locale.ROOT).replace("%", "").replace("_", "") + "%";
            args.add(like);
            args.add(like);
        }
        if (status != null) sql.append(" and ").append(statusSql(status));
        sql.append(" order by g.created_at desc limit 500");
        return jdbc.query(sql.toString(), (rs, i) -> view(rs), args.toArray());
    }

    @Transactional(readOnly = true)
    public Detail detail(UUID id) {
        return new Detail(get(id), transactions(id));
    }

    @Transactional
    public Issued issue(IssueInput in, UUID actor) {
        if (in == null) throw new BusinessRuleException("INVALID_GIFT_CARD", "Podaj wartość karty.");
        String email = email(in.recipientEmail());
        if (in.send() && email == null) throw new BusinessRuleException("EMAIL_REQUIRED", "Podaj e-mail odbiorcy, aby wysłać mu kartę.");
        Instant expires = expiry(in.expiresOn());
        Issued issued = create(in.amountMinor(), email, text(in.recipientName(), 100), text(in.message(), 500), expires, "MANUAL", null, null, actor);
        auditLog.record(AuditEntry.tenant("giftcard.issued", TenantContext.requireTenantId(), "gift_card", issued.card().id())
                .with(Map.of("amountMinor", in.amountMinor())));
        if (in.send()) send(issued.card().id(), issued.code(), email);
        return new Issued(get(issued.card().id()), issued.code());
    }

    /** A card bought in the store: worth the line's unit price, sent to the buyer (one call per piece). */
    @Transactional
    public Issued issueForOrder(UUID orderId, UUID orderItemId, long amountMinor, String buyerEmail, String buyerName) {
        Issued issued = create(amountMinor, email(buyerEmail), text(buyerName, 100), null, null, "ORDER", orderId, orderItemId, null);
        auditLog.record(AuditEntry.tenant("giftcard.issued", TenantContext.requireTenantId(), "gift_card", issued.card().id())
                .with(Map.of("amountMinor", amountMinor, "orderId", orderId.toString())));
        return issued;
    }

    /**
     * The order is paid: each piece of a gift card product becomes a card worth the line's unit price, e-mailed to the
     * buyer. Runs once per order line (a line that already has its cards is skipped). Returns how many cards were issued.
     */
    @Transactional
    public int issueForPaidOrder(UUID orderId) {
        UUID tenant = TenantContext.requireTenantId();
        List<Map<String, Object>> order = jdbc.queryForList("select email, payment_status, status from orders where id = ? and tenant_id = ? for update",
                orderId, tenant);
        if (order.isEmpty() || !"PAID".equals(order.getFirst().get("payment_status")) || "CANCELED".equals(order.getFirst().get("status"))) return 0;
        String email = (String) order.getFirst().get("email");
        List<Map<String, Object>> lines = jdbc.queryForList("""
                select oi.id, oi.quantity, oi.unit_price_minor from order_items oi join products p on p.id = oi.product_id and p.tenant_id = oi.tenant_id
                where oi.tenant_id = ? and oi.order_id = ? and p.gift_card
                  and not exists (select 1 from gift_cards g where g.tenant_id = oi.tenant_id and g.order_item_id = oi.id)
                order by oi.position""", tenant, orderId);
        List<String> issued = new ArrayList<>();
        for (Map<String, Object> line : lines) {
            UUID itemId = (UUID) line.get("id");
            long unit = ((Number) line.get("unit_price_minor")).longValue();
            for (int i = 0; i < ((Number) line.get("quantity")).intValue(); i++) {
                Issued card = issueForOrder(orderId, itemId, unit, email, null);
                if (email != null) send(card.card().id(), card.code(), email);
                issued.add(card.card().last4());
            }
        }
        if (!issued.isEmpty()) {
            Orders.event(jdbc, tenant, orderId, "GIFT_CARD", "Wydano karty podarunkowe (" + issued.size() + "): ···· " + String.join(", ···· ", issued)
                    + (email == null ? "" : " — kody wysłane do kupującego"), false, null);
        }
        return issued.size();
    }

    /** Merchant's correction of the balance (+ or −), with a reason in the history. */
    @Transactional
    public Detail adjust(UUID id, long deltaMinor, String note, UUID actor) {
        UUID tenant = TenantContext.requireTenantId();
        Locked c = lock(id);
        if (deltaMinor == 0) throw new BusinessRuleException("INVALID_AMOUNT", "Podaj kwotę zmiany salda.");
        long balance = c.balance() + deltaMinor;
        if (balance < 0) throw new BusinessRuleException("BALANCE_NEGATIVE", "Saldo karty nie może być ujemne.");
        if (balance > MAX_MINOR) throw new BusinessRuleException("BALANCE_TOO_HIGH", "Saldo karty może wynosić najwyżej " + OrderPlacement.money(MAX_MINOR, c.currency()) + ".");
        String reason = text(note, 300);
        if (reason == null) throw new BusinessRuleException("NOTE_REQUIRED", "Podaj powód zmiany salda.");
        jdbc.update("update gift_cards set balance_minor = ?, updated_at = now() where id = ? and tenant_id = ?", balance, id, tenant);
        transaction(id, deltaMinor, Kind.ADJUSTED, null, reason, actor);
        auditLog.record(AuditEntry.tenant("giftcard.adjusted", tenant, "gift_card", id).with(Map.of("deltaMinor", deltaMinor)));
        return detail(id);
    }

    /** Disabled cards cannot be spent; the balance stays (turning the card on again restores it). */
    @Transactional
    public Detail setDisabled(UUID id, boolean disabled) {
        UUID tenant = TenantContext.requireTenantId();
        lock(id);
        jdbc.update("update gift_cards set disabled_at = " + (disabled ? "coalesce(disabled_at, now())" : "null") + ", updated_at = now() where id = ? and tenant_id = ?",
                id, tenant);
        auditLog.record(AuditEntry.tenant(disabled ? "giftcard.disabled" : "giftcard.enabled", tenant, "gift_card", id));
        return detail(id);
    }

    @Transactional
    public Detail setExpiry(UUID id, LocalDate expiresOn) {
        UUID tenant = TenantContext.requireTenantId();
        lock(id);
        jdbc.update("update gift_cards set expires_at = ?, updated_at = now() where id = ? and tenant_id = ?",
                ts(expiry(expiresOn)), id, tenant);
        auditLog.record(AuditEntry.tenant("giftcard.expiry.changed", tenant, "gift_card", id)
                .with(Map.of("expiresOn", expiresOn == null ? "" : expiresOn.toString())));
        return detail(id);
    }

    /** Sends the code again: to the given address, or to the card's recipient. */
    @Transactional
    public Detail resend(UUID id, String to) {
        UUID tenant = TenantContext.requireTenantId();
        GiftCardView c = get(id);
        String email = email(to == null || to.isBlank() ? c.recipientEmail() : to);
        if (email == null) throw new BusinessRuleException("EMAIL_REQUIRED", "Podaj adres e-mail, na który wysłać kartę.");
        String encrypted = jdbc.queryForObject("select code_encrypted from gift_cards where id = ? and tenant_id = ?", String.class, id, tenant);
        send(id, encryptor.decrypt(encrypted, AAD + ":" + id), email);
        if (c.recipientEmail() == null) jdbc.update("update gift_cards set recipient_email = ? where id = ? and tenant_id = ?", email, id, tenant);
        auditLog.record(AuditEntry.tenant("giftcard.sent", tenant, "gift_card", id));
        return detail(id);
    }

    /** Cards bought with an order (order detail). */
    @Transactional(readOnly = true)
    public List<GiftCardView> ofOrder(UUID orderId) {
        return jdbc.query(SELECT + " where g.tenant_id = ? and g.order_id = ? order by g.created_at", (rs, i) -> view(rs),
                TenantContext.requireTenantId(), orderId);
    }

    /** Whether the store has a card that can still be spent (the checkout shows the gift card wording only then). */
    @Transactional(readOnly = true)
    public boolean anyActive() {
        return Boolean.TRUE.equals(jdbc.queryForObject("select exists(select 1 from gift_cards g where g.tenant_id = ? and " + statusSql(Status.ACTIVE) + ")",
                Boolean.class, TenantContext.requireTenantId()));
    }

    // ------------------------------------------------------------------------------------------------ checkout

    /** Whether the typed text has the form of a gift card code (the checkout's one field takes discount codes too). */
    public static boolean looksLikeCode(String typed) {
        return typed != null && CODE.matcher(normalize(typed)).matches();
    }

    /** The card with this code, or null (no difference between a wrong and a used code for the customer). */
    @Transactional(readOnly = true)
    public UUID find(String typed) {
        if (!looksLikeCode(typed)) return null;
        List<UUID> ids = jdbc.queryForList("select id from gift_cards where tenant_id = ? and code_hash = ?", UUID.class,
                TenantContext.requireTenantId(), Tokens.sha256(normalize(typed)));
        return ids.isEmpty() ? null : ids.getFirst();
    }

    /** The card as the cart shows it; null for no card. */
    @Transactional(readOnly = true)
    public CartCard forCart(UUID id) {
        if (id == null) return null;
        List<GiftCardView> cards = jdbc.query(SELECT + " where g.tenant_id = ? and g.id = ?", (rs, i) -> view(rs), TenantContext.requireTenantId(), id);
        if (cards.isEmpty()) return null;
        GiftCardView c = cards.getFirst();
        String shopping = pl.shopivo.shared.tenancy.CurrencyContext.current().orElse(null);
        if (shopping != null && !shopping.equals(c.currency())) {
            return new CartCard(c.id(), c.last4(), 0, "Kartą podarunkową zapłacisz tylko w walucie " + c.currency() + ".");
        }
        return new CartCard(c.id(), c.last4(), c.status() == Status.ACTIVE ? c.balanceMinor() : 0, problem(c));
    }

    /**
     * A new order wants to pay with the card: locks it until the order's transaction ends and returns its balance.
     * Refused when the card cannot be used now.
     */
    long lockForOrder(UUID id, String currency) {
        Locked c = lock(id);
        String problem = problem(get(id));
        if (problem != null) throw new ConflictException("GIFT_CARD_INVALID", problem + " Usuń kartę i złóż zamówienie ponownie.");
        if (!c.currency().equals(currency)) throw new ConflictException("GIFT_CARD_INVALID", "Karty nie można użyć w tej walucie.");
        return c.balance();
    }

    /** Takes the amount for the order (after {@link #lockForOrder}); returns the card's last 4 characters for the order's history. */
    String spend(UUID id, long amountMinor, UUID orderId) {
        UUID tenant = TenantContext.requireTenantId();
        Locked c = lock(id);
        if (amountMinor <= 0 || amountMinor > c.balance()) throw new IllegalStateException("Gift card amount out of balance");
        jdbc.update("update gift_cards set balance_minor = balance_minor - ?, updated_at = now() where id = ? and tenant_id = ?", amountMinor, id, tenant);
        transaction(id, -amountMinor, Kind.REDEEMED, orderId, null, null);
        return c.last4();
    }

    /** Balance available for an order right now (0 when the card cannot be used). */
    long available(UUID id) {
        CartCard c = forCart(id);
        return c == null || c.problem() != null ? 0 : c.balanceMinor();
    }

    /** The order was canceled: what it took from the card goes back (also onto an expired card; the merchant can extend it). */
    void refund(UUID orderId, UUID actor) {
        UUID tenant = TenantContext.requireTenantId();
        List<Map<String, Object>> rows = jdbc.queryForList("select gift_card_id, gift_card_minor, number, currency from orders where id = ? and tenant_id = ?",
                orderId, tenant);
        if (rows.isEmpty() || rows.getFirst().get("gift_card_id") == null) return;
        UUID cardId = (UUID) rows.getFirst().get("gift_card_id");
        long amount = ((Number) rows.getFirst().get("gift_card_minor")).longValue();
        if (amount <= 0) return;
        Locked c = lock(cardId);
        jdbc.update("update gift_cards set balance_minor = balance_minor + ?, updated_at = now() where id = ? and tenant_id = ?", amount, cardId, tenant);
        transaction(cardId, amount, Kind.REFUNDED, orderId, null, actor);
        Orders.event(jdbc, tenant, orderId, "PAYMENT", OrderPlacement.money(amount, c.currency()) + " wróciło na kartę podarunkową ···· " + c.last4(), false, actor);
    }

    /** Cards bought with an order that was canceled: switched off (the money goes back to the buyer by the payment's own way). */
    void disableBoughtWith(UUID orderId, UUID actor) {
        UUID tenant = TenantContext.requireTenantId();
        List<GiftCardView> cards = ofOrder(orderId);
        if (cards.isEmpty()) return;
        jdbc.update("update gift_cards set disabled_at = coalesce(disabled_at, now()), updated_at = now() where tenant_id = ? and order_id = ?", tenant, orderId);
        long spent = cards.stream().mapToLong(c -> c.initialMinor() - c.balanceMinor()).sum();
        Orders.event(jdbc, tenant, orderId, "GIFT_CARD", "Wyłączono karty podarunkowe z tego zamówienia (" + cards.size() + ")"
                + (spent > 0 ? "; część salda była już wykorzystana: " + OrderPlacement.money(spent, cards.getFirst().currency()) : ""), true, actor);
    }

    // ------------------------------------------------------------------------------------------------ internals

    private static final String SELECT = """
            select g.*, o.number as order_number from gift_cards g left join orders o on o.id = g.order_id and o.tenant_id = g.tenant_id""";

    private static String statusSql(Status s) {
        return switch (s) {
            case DISABLED -> "g.disabled_at is not null";
            case EXPIRED -> "g.disabled_at is null and g.expires_at is not null and g.expires_at <= now()";
            case USED -> "g.disabled_at is null and (g.expires_at is null or g.expires_at > now()) and g.balance_minor = 0";
            case ACTIVE -> "g.disabled_at is null and (g.expires_at is null or g.expires_at > now()) and g.balance_minor > 0";
        };
    }

    private Issued create(long amountMinor, String email, String name, String message, Instant expires, String source, UUID orderId,
            UUID orderItemId, UUID actor) {
        if (amountMinor < MIN_MINOR || amountMinor > MAX_MINOR) {
            throw new BusinessRuleException("INVALID_AMOUNT", "Wartość karty: od " + OrderPlacement.money(MIN_MINOR, "PLN") + " do "
                    + OrderPlacement.money(MAX_MINOR, "PLN") + ".");
        }
        UUID tenant = TenantContext.requireTenantId();
        UUID id = UuidV7.generate();
        String currency = stores.current().defaultCurrency();
        String code = newCode();
        jdbc.update("""
                insert into gift_cards (id, tenant_id, code_hash, code_encrypted, last4, initial_minor, balance_minor, currency, expires_at,
                    recipient_email, recipient_name, message, source, order_id, order_item_id, created_by)
                values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """, id, tenant, Tokens.sha256(code), encryptor.encrypt(code, AAD + ":" + id), code.substring(12), amountMinor, amountMinor,
                currency, ts(expires), email, name, message, source, orderId, orderItemId, actor);
        transaction(id, amountMinor, Kind.ISSUED, orderId, null, actor);
        return new Issued(get(id), format(code));
    }

    private String orderLanguage(UUID orderId) {
        return jdbc.query("select language from orders where id = ? and tenant_id = ?", (rs, i) -> rs.getString(1), orderId,
                TenantContext.requireTenantId()).stream().filter(java.util.Objects::nonNull).findFirst().orElse(null);
    }

    /** E-mails the code (the store's own e-mail template, replies go to the store). */
    void send(UUID id, String code, String to) {
        StoreView store = stores.current();
        GiftCardView c = get(id);
        // A card bought in the store is written in the buyer's language; one issued from the panel in the store's
        MailText t = MailText.of(c.orderId() == null ? null : orderLanguage(c.orderId()));
        String amount = t.money(c.balanceMinor(), c.currency());
        Map<String, Object> vars = t.into(new HashMap<>());
        vars.put("subject", t.t("giftcard.subject", "store", store.name(), "amount", amount));
        vars.put("preheader", t.t("giftcard.preheader", "amount", amount, "store", store.name()));
        vars.put("heading", c.recipientName() == null ? t.t("giftcard.heading") : t.t("giftcard.headingNamed", "name", c.recipientName()));
        List<String> lines = new ArrayList<>();
        lines.add(t.t("giftcard.line", "store", store.name()));
        if ("ORDER".equals(c.source())) lines.add(t.t("giftcard.order", "no", c.orderNumber()));
        if (c.message() != null) lines.add("„" + c.message() + "”");
        vars.put("lines", lines);
        vars.put("offerLabel", t.t("giftcard.label", "amount", amount));
        vars.put("offerCode", format(code.replace("-", "")));
        vars.put("offerNote", t.t("giftcard.note")
                + (c.expiresAt() == null ? "" : " " + t.t("giftcard.until", "date", t.day(c.expiresAt(), ZoneId.of(store.timezone())))));
        String base = urlTemplate.replace("{host}", store.primaryHostname());
        vars.putAll(branding.of(store));
        vars.put("actionUrl", base + t.path("/"));
        vars.put("actionLabel", t.t("shop.visit"));
        var message = templates.render("order-notice", to, vars);
        if (store.contactEmail() != null) message = message.withReplyTo(store.contactEmail());
        sender.send(message);
        jdbc.update("update gift_cards set sent_at = now() where id = ? and tenant_id = ?", id, TenantContext.requireTenantId());
    }

    private GiftCardView get(UUID id) {
        List<GiftCardView> cards = jdbc.query(SELECT + " where g.tenant_id = ? and g.id = ?", (rs, i) -> view(rs), TenantContext.requireTenantId(), id);
        if (cards.isEmpty()) throw new NotFoundException("Nie znaleziono karty podarunkowej.");
        return cards.getFirst();
    }

    private record Locked(long balance, String currency, String last4) {
    }

    private Locked lock(UUID id) {
        List<Locked> rows = jdbc.query("select balance_minor, currency, last4 from gift_cards where id = ? and tenant_id = ? for update",
                (rs, i) -> new Locked(rs.getLong(1), rs.getString(2), rs.getString(3)), id, TenantContext.requireTenantId());
        if (rows.isEmpty()) throw new NotFoundException("Nie znaleziono karty podarunkowej.");
        return rows.getFirst();
    }

    private List<TransactionView> transactions(UUID id) {
        return jdbc.query("""
                select t.amount_minor, t.kind, t.order_id, o.number, t.note, t.created_at,
                       nullif(trim(coalesce(u.first_name, '') || ' ' || coalesce(u.last_name, '')), '') as actor
                from gift_card_transactions t
                left join orders o on o.id = t.order_id and o.tenant_id = t.tenant_id
                left join users u on u.id = t.actor_user_id
                where t.tenant_id = ? and t.gift_card_id = ? order by t.created_at desc, t.id desc
                """, (rs, i) -> new TransactionView(rs.getLong(1), Kind.valueOf(rs.getString(2)), rs.getObject(3, UUID.class),
                rs.getObject(4) == null ? null : rs.getLong(4), rs.getString(5), rs.getString("actor"), rs.getTimestamp(6).toInstant()),
                TenantContext.requireTenantId(), id);
    }

    private void transaction(UUID cardId, long amount, Kind kind, UUID orderId, String note, UUID actor) {
        jdbc.update("""
                insert into gift_card_transactions (id, tenant_id, gift_card_id, amount_minor, kind, order_id, note, actor_user_id)
                values (?, ?, ?, ?, ?, ?, ?, ?)""", UuidV7.generate(), TenantContext.requireTenantId(), cardId, amount, kind.name(), orderId, note, actor);
    }

    private static GiftCardView view(ResultSet rs) throws SQLException {
        Instant expires = instant(rs, "expires_at");
        long balance = rs.getLong("balance_minor");
        Status status = rs.getTimestamp("disabled_at") != null ? Status.DISABLED
                : expires != null && !expires.isAfter(Instant.now()) ? Status.EXPIRED
                : balance == 0 ? Status.USED : Status.ACTIVE;
        return new GiftCardView(rs.getObject("id", UUID.class), rs.getString("last4"), rs.getLong("initial_minor"), balance, rs.getString("currency"),
                expires, status, rs.getString("recipient_email"), rs.getString("recipient_name"), rs.getString("message"), rs.getString("source"),
                rs.getObject("order_id", UUID.class), rs.getObject("order_number") == null ? null : rs.getLong("order_number"),
                instant(rs, "sent_at"), instant(rs, "created_at"));
    }

    private static String problem(GiftCardView c) {
        return switch (c.status()) {
            case ACTIVE -> null;
            case USED -> "Saldo tej karty podarunkowej zostało już wykorzystane.";
            case EXPIRED -> "Ta karta podarunkowa straciła ważność.";
            case DISABLED -> "Ta karta podarunkowa jest nieaktywna. Skontaktuj się ze sklepem.";
        };
    }

    private Instant expiry(LocalDate day) {
        if (day == null) return null;
        ZoneId zone = ZoneId.of(stores.current().timezone());
        if (day.isBefore(LocalDate.now(zone))) throw new BusinessRuleException("INVALID_EXPIRY", "Data ważności nie może być w przeszłości.");
        if (day.isAfter(LocalDate.now(zone).plusYears(10))) throw new BusinessRuleException("INVALID_EXPIRY", "Data ważności może być najwyżej 10 lat od dziś.");
        return day.plusDays(1).atStartOfDay(zone).toInstant();
    }

    static String normalize(String typed) {
        return typed == null ? "" : typed.replaceAll("[\\s-]", "").toUpperCase(Locale.ROOT);
    }

    /** XXXX-XXXX-XXXX-XXXX */
    static String format(String code) {
        String c = normalize(code);
        return c.length() != 16 ? c : c.substring(0, 4) + "-" + c.substring(4, 8) + "-" + c.substring(8, 12) + "-" + c.substring(12);
    }

    private static String newCode() {
        char[] out = new char[16];
        for (int i = 0; i < out.length; i++) out[i] = ALPHABET[RANDOM.nextInt(ALPHABET.length)];
        return new String(out);
    }

    private static String email(String value) {
        if (value == null || value.isBlank()) return null;
        String e = value.strip().toLowerCase(Locale.ROOT);
        if (e.length() > 320 || !EMAIL.matcher(e).matches()) throw new BusinessRuleException("INVALID_EMAIL", "Nieprawidłowy adres e-mail.");
        return e;
    }

    private static String text(String value, int max) {
        if (value == null || value.isBlank()) return null;
        String v = value.strip();
        if (v.length() > max) throw new BusinessRuleException("TOO_LONG", "Tekst może mieć najwyżej " + max + " znaków.");
        return v;
    }

    private static Timestamp ts(Instant i) {
        return i == null ? null : Timestamp.from(i);
    }

    private static Instant instant(ResultSet rs, String col) throws SQLException {
        Timestamp t = rs.getTimestamp(col);
        return t == null ? null : t.toInstant();
    }
}
