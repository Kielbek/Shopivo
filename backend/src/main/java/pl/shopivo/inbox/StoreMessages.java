package pl.shopivo.inbox;

import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pl.shopivo.audit.AuditEntry;
import pl.shopivo.audit.AuditLog;
import pl.shopivo.shared.error.BusinessRuleException;
import pl.shopivo.shared.error.NotFoundException;
import pl.shopivo.shared.persistence.UuidV7;
import pl.shopivo.shared.tenancy.TenantContext;

/**
 * Messages customers send through a store's contact form, and the store's replies (e-mailed to the customer). Every
 * query runs in the current tenant; row level security keeps stores apart as well.
 */
@Service
public class StoreMessages {

    /** Which messages a list shows. */
    public enum Filter { OPEN, UNREAD, UNANSWERED, ANSWERED, ARCHIVED, ALL }

    public record NewMessage(String name, String email, String phone, String orderNumber, String subject, String message) {
    }

    public record Summary(UUID id, String name, String email, String subject, String preview, Instant createdAt, Instant readAt,
            Instant repliedAt, Instant archivedAt) {
    }

    public record Reply(UUID id, String body, String sentByName, Instant createdAt) {
    }

    public record Message(UUID id, String name, String email, String phone, String orderNumber, String subject, String message,
            Instant createdAt, Instant readAt, Instant repliedAt, Instant archivedAt, List<Reply> replies) {
    }

    /** Counts for the panel: the navigation badge and the overview. */
    public record Counts(long unread, long unanswered, long archived, long all) {
    }

    /** Published after a customer's message is stored (the mailer notifies the store after commit). */
    public record Received(UUID tenantId, UUID id, String name, String email, String subject, String message) {
    }

    /** Published after a reply is stored (the mailer sends it to the customer after commit). */
    public record Replied(UUID tenantId, UUID messageId, UUID replyId, String to, String customerName, String subject,
            String originalMessage, Instant originalAt, String body) {
    }

    private static final String EMAIL = "^[^\\s@]+@[^\\s@]+\\.[^\\s@]{2,}$";

    private static final RowMapper<Summary> SUMMARY = (rs, i) -> new Summary(rs.getObject("id", UUID.class), rs.getString("name"),
            rs.getString("email"), rs.getString("subject"), preview(rs.getString("message")), instant(rs, "created_at"),
            instant(rs, "read_at"), instant(rs, "replied_at"), instant(rs, "archived_at"));

    private final JdbcTemplate jdbc;
    private final ApplicationEventPublisher events;
    private final AuditLog auditLog;

    StoreMessages(JdbcTemplate jdbc, ApplicationEventPublisher events, AuditLog auditLog) {
        this.jdbc = jdbc;
        this.events = events;
        this.auditLog = auditLog;
    }

    @Transactional
    public UUID submit(NewMessage m) {
        String name = oneLine(m.name());
        if (name.isEmpty() || name.length() > 120) throw new BusinessRuleException("INVALID_NAME", "Podaj imię i nazwisko (do 120 znaków).");
        String email = m.email() == null ? "" : m.email().strip().toLowerCase(Locale.ROOT);
        if (email.length() > 320 || !email.matches(EMAIL)) throw new BusinessRuleException("INVALID_EMAIL", "Podaj prawidłowy adres e-mail.");
        String phone = optional(m.phone(), 40, "INVALID_PHONE", "Numer telefonu może mieć do 40 znaków.");
        if (phone != null && !phone.matches("^[0-9+()\\-\\s]{5,40}$")) throw new BusinessRuleException("INVALID_PHONE", "Podaj prawidłowy numer telefonu.");
        String order = optional(m.orderNumber(), 40, "INVALID_ORDER", "Numer zamówienia może mieć do 40 znaków.");
        String subject = optional(m.subject(), 160, "INVALID_SUBJECT", "Temat może mieć do 160 znaków.");
        String text = m.message() == null ? "" : m.message().strip();
        if (text.length() < 10 || text.length() > 5000) throw new BusinessRuleException("INVALID_MESSAGE", "Wiadomość powinna mieć od 10 do 5000 znaków.");
        UUID tenant = TenantContext.requireTenantId();
        UUID id = UuidV7.generate();
        jdbc.update("insert into store_messages (id, tenant_id, name, email, phone, order_number, subject, message) values (?, ?, ?, ?, ?, ?, ?, ?)",
                id, tenant, name, email, phone, order, subject, text);
        events.publishEvent(new Received(tenant, id, name, email, subject, text));
        return id;
    }

    @Transactional(readOnly = true)
    public Page<Summary> list(Filter filter, String query, Pageable page) {
        StringBuilder where = new StringBuilder(" where tenant_id = ?");
        List<Object> args = new java.util.ArrayList<>(List.of(TenantContext.requireTenantId()));
        where.append(switch (filter == null ? Filter.OPEN : filter) {
            case OPEN -> " and archived_at is null";
            case UNREAD -> " and archived_at is null and read_at is null";
            case UNANSWERED -> " and archived_at is null and replied_at is null";
            case ANSWERED -> " and archived_at is null and replied_at is not null";
            case ARCHIVED -> " and archived_at is not null";
            case ALL -> "";
        });
        String q = query == null ? "" : query.strip();
        if (!q.isEmpty()) {
            String like = "%" + q.toLowerCase(Locale.ROOT).replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%";
            where.append(" and (lower(name) like ? or lower(email) like ? or lower(coalesce(subject, '')) like ? or lower(message) like ? or order_number ilike ?)");
            args.addAll(List.of(like, like, like, like, like));
        }
        Long total = jdbc.queryForObject("select count(*) from store_messages" + where, Long.class, args.toArray());
        args.add(page.getPageSize());
        args.add(page.getOffset());
        List<Summary> items = jdbc.query("select * from store_messages" + where + " order by created_at desc limit ? offset ?", SUMMARY, args.toArray());
        return new PageImpl<>(items, page, total == null ? 0 : total);
    }

    @Transactional(readOnly = true)
    public Counts counts() {
        return jdbc.queryForObject("""
                select count(*) filter (where archived_at is null and read_at is null),
                       count(*) filter (where archived_at is null and replied_at is null),
                       count(*) filter (where archived_at is not null),
                       count(*)
                from store_messages where tenant_id = ?
                """, (rs, i) -> new Counts(rs.getLong(1), rs.getLong(2), rs.getLong(3), rs.getLong(4)), TenantContext.requireTenantId());
    }

    /** Opening a message marks it read. */
    @Transactional
    public Message open(UUID id) {
        jdbc.update("update store_messages set read_at = now() where id = ? and tenant_id = ? and read_at is null", id, TenantContext.requireTenantId());
        return get(id);
    }

    @Transactional(readOnly = true)
    public Message get(UUID id) {
        UUID tenant = TenantContext.requireTenantId();
        List<Reply> replies = jdbc.query("""
                select r.id, r.body, r.created_at, nullif(trim(coalesce(u.first_name, '') || ' ' || coalesce(u.last_name, '')), '') as by_name
                from store_message_replies r left join users u on u.id = r.sent_by
                where r.message_id = ? and r.tenant_id = ? order by r.created_at
                """, (rs, i) -> new Reply(rs.getObject("id", UUID.class), rs.getString("body"), rs.getString("by_name"), instant(rs, "created_at")),
                id, tenant);
        return jdbc.query("select * from store_messages where id = ? and tenant_id = ?", (rs, i) -> new Message(rs.getObject("id", UUID.class),
                        rs.getString("name"), rs.getString("email"), rs.getString("phone"), rs.getString("order_number"), rs.getString("subject"),
                        rs.getString("message"), instant(rs, "created_at"), instant(rs, "read_at"), instant(rs, "replied_at"),
                        instant(rs, "archived_at"), replies), id, tenant)
                .stream().findFirst().orElseThrow(() -> new NotFoundException("Nie znaleziono wiadomości."));
    }

    @Transactional
    public Message reply(UUID id, String body, UUID userId) {
        String text = body == null ? "" : body.strip();
        if (text.length() < 2 || text.length() > 5000) throw new BusinessRuleException("INVALID_REPLY", "Odpowiedź powinna mieć od 2 do 5000 znaków.");
        Message m = get(id);
        UUID tenant = TenantContext.requireTenantId();
        UUID replyId = UuidV7.generate();
        jdbc.update("insert into store_message_replies (id, tenant_id, message_id, body, sent_by) values (?, ?, ?, ?, ?)", replyId, tenant, id, text, userId);
        // A reply also takes the message out of the archive: the conversation goes on.
        jdbc.update("update store_messages set replied_at = now(), read_at = coalesce(read_at, now()), archived_at = null where id = ? and tenant_id = ?", id, tenant);
        auditLog.record(AuditEntry.tenant("store_message.replied", tenant, "store_message", id));
        events.publishEvent(new Replied(tenant, id, replyId, m.email(), m.name(), m.subject(), m.message(), m.createdAt(), text));
        return get(id);
    }

    @Transactional
    public Message setRead(UUID id, boolean read) {
        update(id, read ? "read_at = coalesce(read_at, now())" : "read_at = null");
        return get(id);
    }

    @Transactional
    public Message setArchived(UUID id, boolean archived) {
        update(id, archived ? "archived_at = coalesce(archived_at, now()), read_at = coalesce(read_at, now())" : "archived_at = null");
        return get(id);
    }

    @Transactional
    public void delete(UUID id) {
        UUID tenant = TenantContext.requireTenantId();
        if (jdbc.update("delete from store_messages where id = ? and tenant_id = ?", id, tenant) == 0) {
            throw new NotFoundException("Nie znaleziono wiadomości.");
        }
        auditLog.record(AuditEntry.tenant("store_message.deleted", tenant, "store_message", id));
    }

    private void update(UUID id, String set) {
        if (jdbc.update("update store_messages set " + set + " where id = ? and tenant_id = ?", id, TenantContext.requireTenantId()) == 0) {
            throw new NotFoundException("Nie znaleziono wiadomości.");
        }
    }

    private static String optional(String value, int max, String code, String error) {
        String v = oneLine(value);
        if (v.isEmpty()) return null;
        if (v.length() > max) throw new BusinessRuleException(code, error);
        return v;
    }

    /** Line breaks and control characters out: these go into e-mail subjects and headers. */
    static String oneLine(String s) {
        return s == null ? "" : s.replaceAll("[\\p{Cntrl}\\u2028\\u2029]+", " ").strip();
    }

    private static String preview(String message) {
        String flat = message == null ? "" : message.replaceAll("\\s+", " ").strip();
        return flat.length() > 140 ? flat.substring(0, 139) + "…" : flat;
    }

    private static Instant instant(java.sql.ResultSet rs, String column) throws java.sql.SQLException {
        java.sql.Timestamp t = rs.getTimestamp(column);
        return t == null ? null : t.toInstant();
    }
}
