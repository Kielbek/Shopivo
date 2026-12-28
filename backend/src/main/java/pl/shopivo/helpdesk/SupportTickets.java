package pl.shopivo.helpdesk;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.util.ArrayList;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import pl.shopivo.audit.AuditEntry;
import pl.shopivo.audit.AuditLog;
import pl.shopivo.shared.error.BusinessRuleException;
import pl.shopivo.shared.error.NotFoundException;
import pl.shopivo.shared.persistence.UuidV7;
import pl.shopivo.shared.tenancy.TenantContext;

/**
 * Support tickets. Store-side methods run in the current tenant (row level security keeps stores apart); staff-side
 * methods ({@code admin*}, {@code staff*}) run as system and see every store.
 */
@Service
public class SupportTickets {

    public enum Status { OPEN, ANSWERED, CLOSED }

    public enum Category { ACCOUNT, BILLING, STORE, PAYMENTS, SHIPPING, INTEGRATIONS, OTHER }

    public record NewTicket(String subject, Category category, String body) {
    }

    public record Summary(UUID id, long number, UUID tenantId, String storeName, String subject, Category category, Status status,
            String authorName, Instant createdAt, Instant lastMessageAt, boolean lastFromStaff) {
    }

    public record Message(UUID id, boolean fromStaff, String authorName, String body, Instant createdAt) {
    }

    public record Ticket(UUID id, long number, UUID tenantId, String storeName, String subject, Category category, Status status,
            String authorName, String authorEmail, Instant createdAt, Instant lastMessageAt, Instant closedAt, List<Message> messages) {
    }

    /** A store's team wrote (a new ticket or a reply); the mailer tells the platform's support address after commit. */
    public record StoreWrote(UUID ticketId, long number, String storeName, String subject, String authorName, String body, boolean isNew) {
    }

    /** Staff answered; the mailer tells the ticket's author after commit. */
    public record StaffAnswered(UUID ticketId, UUID tenantId, long number, String subject, String storeName, String toEmail,
            String toFirstName, String body) {
    }

    private static final String SELECT = """
            select t.id, t.number, t.tenant_id, tn.name as store_name, t.subject, t.category, t.status, t.created_at,
                   t.last_message_at, t.closed_at, u.first_name, u.last_name, u.email,
                   coalesce((select m.from_staff from support_ticket_messages m where m.ticket_id = t.id
                             order by m.created_at desc limit 1), false) as last_from_staff
            from support_tickets t
            join tenants tn on tn.id = t.tenant_id
            left join users u on u.id = t.created_by""";

    private final JdbcTemplate jdbc;
    private final ApplicationEventPublisher events;
    private final AuditLog auditLog;
    private final TransactionTemplate tx;

    SupportTickets(JdbcTemplate jdbc, ApplicationEventPublisher events, AuditLog auditLog, TransactionTemplate tx) {
        this.jdbc = jdbc;
        this.events = events;
        this.auditLog = auditLog;
        this.tx = tx;
    }

    // ------------------------------------------------------------------------------------------------ store side

    @Transactional
    public Ticket create(NewTicket t, UUID userId) {
        UUID tenant = TenantContext.requireTenantId();
        String subject = oneLine(t.subject());
        if (subject.length() < 3 || subject.length() > 160) {
            throw new BusinessRuleException("INVALID_SUBJECT", "Temat powinien mieć od 3 do 160 znaków.");
        }
        if (t.category() == null) {
            throw new BusinessRuleException("INVALID_CATEGORY", "Wybierz, czego dotyczy zgłoszenie.");
        }
        String body = body(t.body(), 10);
        UUID id = UuidV7.generate();
        jdbc.update("insert into support_tickets (id, tenant_id, subject, category, created_by) values (?, ?, ?, ?, ?)",
                id, tenant, subject, t.category().name(), userId);
        insertMessage(tenant, id, false, userId, body);
        Ticket ticket = load(id, false);
        auditLog.record(AuditEntry.tenant("support_ticket.created", tenant, "support_ticket", id));
        events.publishEvent(new StoreWrote(id, ticket.number(), ticket.storeName(), subject, ticket.authorName(), body, true));
        return ticket;
    }

    @Transactional(readOnly = true)
    public Page<Summary> listForStore(Status status, int page, int size) {
        return list(status, null, page, size, false);
    }

    @Transactional(readOnly = true)
    public Ticket getForStore(UUID id) {
        return load(id, false);
    }

    @Transactional
    public Ticket replyFromStore(UUID id, String text, UUID userId) {
        Ticket t = load(id, false);
        String body = body(text, 2);
        insertMessage(t.tenantId(), id, false, userId, body);
        jdbc.update("update support_tickets set status = 'OPEN', closed_at = null, last_message_at = now() where id = ?", id);
        String author = jdbc.query("select first_name || ' ' || last_name from users where id = ?", rs -> rs.next() ? rs.getString(1) : null, userId);
        events.publishEvent(new StoreWrote(id, t.number(), t.storeName(), t.subject(), author, body, false));
        return load(id, false);
    }

    @Transactional
    public Ticket closeByStore(UUID id) {
        Ticket t = load(id, false);
        if (t.status() != Status.CLOSED) {
            jdbc.update("update support_tickets set status = 'CLOSED', closed_at = now() where id = ?", id);
            auditLog.record(AuditEntry.tenant("support_ticket.closed", t.tenantId(), "support_ticket", id));
        }
        return load(id, false);
    }

    // ------------------------------------------------------------------------------------------------ staff side

    public Page<Summary> adminList(Status status, String query, int page, int size) {
        return TenantContext.callAsSystem(() -> list(status, query, page, size, true));
    }

    public Map<Status, Long> adminCounts() {
        return TenantContext.callAsSystem(() -> {
            Map<Status, Long> counts = new EnumMap<>(Status.class);
            for (Status s : Status.values()) counts.put(s, 0L);
            jdbc.query("select status, count(*) from support_tickets group by status",
                    rs -> { counts.put(Status.valueOf(rs.getString(1)), rs.getLong(2)); });
            return counts;
        });
    }

    public Ticket adminGet(UUID id) {
        return TenantContext.callAsSystem(() -> load(id, true));
    }

    public Ticket staffReply(UUID id, String text, UUID staffId) {
        return TenantContext.callAsSystem(() -> tx.execute(status -> {
            Ticket t = load(id, true);
            String body = body(text, 2);
            insertMessage(t.tenantId(), id, true, staffId, body);
            jdbc.update("update support_tickets set status = 'ANSWERED', closed_at = null, last_message_at = now() where id = ?", id);
            auditLog.record(AuditEntry.platform("admin.support.replied", "support_ticket", id).with(Map.of("tenantId", t.tenantId())));
            String firstName = jdbc.query("select u.first_name from support_tickets s join users u on u.id = s.created_by where s.id = ?",
                    rs -> rs.next() ? rs.getString(1) : null, id);
            if (t.authorEmail() != null) {
                events.publishEvent(new StaffAnswered(id, t.tenantId(), t.number(), t.subject(), t.storeName(), t.authorEmail(), firstName, body));
            }
            return load(id, true);
        }));
    }

    public Ticket staffSetClosed(UUID id, boolean closed) {
        return TenantContext.callAsSystem(() -> tx.execute(status -> {
            Ticket t = load(id, true);
            if (closed && t.status() != Status.CLOSED) {
                jdbc.update("update support_tickets set status = 'CLOSED', closed_at = now() where id = ?", id);
                auditLog.record(AuditEntry.platform("admin.support.closed", "support_ticket", id));
            } else if (!closed && t.status() == Status.CLOSED) {
                jdbc.update("update support_tickets set status = 'OPEN', closed_at = null where id = ?", id);
                auditLog.record(AuditEntry.platform("admin.support.reopened", "support_ticket", id));
            }
            return load(id, true);
        }));
    }

    // ------------------------------------------------------------------------------------------------ internals

    private Page<Summary> list(Status status, String query, int page, int size, boolean staff) {
        List<Object> args = new ArrayList<>();
        StringBuilder where = new StringBuilder(" where true");
        if (status != null) {
            where.append(" and t.status = ?");
            args.add(status.name());
        }
        if (staff && query != null && !query.isBlank()) {
            String q = query.strip();
            String like = "%" + q.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%";
            where.append(" and (t.subject ilike ? or tn.name ilike ? or u.email ilike ?");
            args.add(like);
            args.add(like);
            args.add(like);
            if (q.replace("#", "").matches("\\d{1,12}")) {
                where.append(" or t.number = ?");
                args.add(Long.parseLong(q.replace("#", "")));
            }
            where.append(")");
        }
        Long total = jdbc.queryForObject("select count(*) from support_tickets t join tenants tn on tn.id = t.tenant_id"
                + " left join users u on u.id = t.created_by" + where, Long.class, args.toArray());
        List<Object> pageArgs = new ArrayList<>(args);
        pageArgs.add(size);
        pageArgs.add((long) page * size);
        // Waiting for staff first, then the most recent activity.
        String order = staff ? " order by (t.status = 'OPEN') desc, t.last_message_at desc" : " order by t.last_message_at desc";
        List<Summary> items = jdbc.query(SELECT + where + order + " limit ? offset ?", (rs, i) -> new Summary(
                rs.getObject("id", UUID.class), rs.getLong("number"), rs.getObject("tenant_id", UUID.class), rs.getString("store_name"),
                rs.getString("subject"), Category.valueOf(rs.getString("category")), Status.valueOf(rs.getString("status")),
                fullName(rs), instant(rs, "created_at"), instant(rs, "last_message_at"), rs.getBoolean("last_from_staff")),
                pageArgs.toArray());
        return new PageImpl<>(items, PageRequest.of(page, size), total == null ? 0 : total);
    }

    private Ticket load(UUID id, boolean staff) {
        List<Ticket> found = jdbc.query(SELECT + " where t.id = ?", (rs, i) -> new Ticket(rs.getObject("id", UUID.class),
                rs.getLong("number"), rs.getObject("tenant_id", UUID.class), rs.getString("store_name"), rs.getString("subject"),
                Category.valueOf(rs.getString("category")), Status.valueOf(rs.getString("status")), fullName(rs),
                rs.getString("email"), instant(rs, "created_at"), instant(rs, "last_message_at"), instant(rs, "closed_at"), List.of()), id);
        if (found.isEmpty()) {
            throw new NotFoundException("Nie znaleziono zgłoszenia.");
        }
        Ticket t = found.getFirst();
        // The store sees staff by first name only; staff see full names.
        List<Message> messages = jdbc.query("""
                select m.id, m.from_staff, m.body, m.created_at, u.first_name, u.last_name
                from support_ticket_messages m left join users u on u.id = m.author_id
                where m.ticket_id = ? order by m.created_at, m.id""", (rs, i) -> {
            boolean fromStaff = rs.getBoolean("from_staff");
            String first = rs.getString("first_name");
            String name = first == null ? null : fromStaff && !staff ? first : first + " " + rs.getString("last_name");
            return new Message(rs.getObject("id", UUID.class), fromStaff, name, rs.getString("body"), instant(rs, "created_at"));
        }, id);
        return new Ticket(t.id(), t.number(), t.tenantId(), t.storeName(), t.subject(), t.category(), t.status(), t.authorName(),
                t.authorEmail(), t.createdAt(), t.lastMessageAt(), t.closedAt(), messages);
    }

    private void insertMessage(UUID tenant, UUID ticket, boolean fromStaff, UUID author, String body) {
        jdbc.update("insert into support_ticket_messages (id, tenant_id, ticket_id, from_staff, author_id, body) values (?, ?, ?, ?, ?, ?)",
                UuidV7.generate(), tenant, ticket, fromStaff, author, body);
    }

    private static String body(String text, int min) {
        String body = text == null ? "" : text.strip();
        if (body.length() < min || body.length() > 5000) {
            throw new BusinessRuleException("INVALID_MESSAGE", "Wiadomość powinna mieć od " + min + " do 5000 znaków.");
        }
        return body;
    }

    private static String fullName(ResultSet rs) throws SQLException {
        String first = rs.getString("first_name");
        return first == null ? null : first + " " + rs.getString("last_name");
    }

    private static Instant instant(ResultSet rs, String column) throws SQLException {
        var ts = rs.getTimestamp(column);
        return ts == null ? null : ts.toInstant();
    }

    /** Line breaks and control characters out: the subject goes into e-mail subjects. */
    static String oneLine(String s) {
        return s == null ? "" : s.replaceAll("[\\p{Cntrl}\\u2028\\u2029]+", " ").strip();
    }
}
