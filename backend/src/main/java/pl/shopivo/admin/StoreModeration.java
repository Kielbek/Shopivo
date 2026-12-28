package pl.shopivo.admin;

import java.sql.Array;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;
import pl.shopivo.audit.AuditEntry;
import pl.shopivo.audit.AuditLog;
import pl.shopivo.email.EmailSender;
import pl.shopivo.email.EmailTemplates;
import pl.shopivo.shared.config.ShopivoProperties;
import pl.shopivo.shared.error.BusinessRuleException;
import pl.shopivo.shared.error.NotFoundException;
import pl.shopivo.shared.persistence.UuidV7;
import pl.shopivo.shared.tenancy.TenantContext;
import pl.shopivo.tenants.TenantAdministration;

/**
 * Store moderation: which live stores need a look from the platform team and why, internal notes, and decisions. Signals
 * come only from data the platform has (publication date, the store's legal pages, returns and cancellations); nothing here
 * is shown to the store, except the warning e-mail sent to its owners. Runs as system.
 */
@Service
class StoreModeration {

    private static final Logger log = LoggerFactory.getLogger(StoreModeration.class);

    /** A store counts as new for this long after publication. */
    static final int NEW_STORE_DAYS = 14;
    /** Returns and cancellations are counted over this window. */
    static final int WINDOW_DAYS = 90;
    static final int MIN_RETURNS = 5;
    static final int RETURNS_PERCENT = 15;
    static final int MIN_CANCELLATIONS = 5;
    static final int CANCELLATIONS_PERCENT = 20;
    /** After a decision the store leaves the queue for this long (unless it is published again). */
    static final int QUIET_DAYS = 30;

    enum Signal { NEW_STORE, MISSING_LEGAL, MANY_RETURNS, MANY_CANCELLATIONS }

    enum Kind { NOTE, OK, WARNING, SUSPENDED }

    record Decision(Kind kind, Instant at) {
    }

    record StoreSignals(UUID tenantId, String storeName, String tenantStatus, Instant publishedAt, long orders, long returns,
            long cancellations, List<String> missingLegal, List<Signal> signals, Decision lastDecision) {
    }

    record Event(UUID id, Kind kind, String body, List<String> signals, String createdByName, Instant createdAt) {
    }

    record RecentDecision(UUID tenantId, String storeName, Kind kind, String body, String createdByName, Instant createdAt) {
    }

    record Thresholds(int newStoreDays, int windowDays, int minReturns, int returnsPercent, int minCancellations,
            int cancellationsPercent, int quietDays) {
    }

    record Queue(List<StoreSignals> queue, List<RecentDecision> recent, Thresholds thresholds) {
    }

    record StoreModerationView(StoreSignals signals, List<Event> events, Thresholds thresholds) {
    }

    private static final Thresholds THRESHOLDS = new Thresholds(NEW_STORE_DAYS, WINDOW_DAYS, MIN_RETURNS, RETURNS_PERCENT,
            MIN_CANCELLATIONS, CANCELLATIONS_PERCENT, QUIET_DAYS);

    private final JdbcTemplate jdbc;
    private final TransactionTemplate tx;
    private final AuditLog auditLog;
    private final TenantAdministration tenants;
    private final EmailTemplates templates;
    private final EmailSender sender;
    private final ShopivoProperties properties;

    StoreModeration(JdbcTemplate jdbc, TransactionTemplate tx, AuditLog auditLog, TenantAdministration tenants,
            EmailTemplates templates, EmailSender sender, ShopivoProperties properties) {
        this.jdbc = jdbc;
        this.tx = tx;
        this.auditLog = auditLog;
        this.tenants = tenants;
        this.templates = templates;
        this.sender = sender;
        this.properties = properties;
    }

    private <T> T system(java.util.function.Supplier<T> action) {
        return TenantContext.callAsSystem(() -> tx.execute(status -> action.get()));
    }

    /** Active, published stores with at least one signal that nobody has decided on in the last {@link #QUIET_DAYS} days. */
    Queue queue() {
        return system(() -> {
            Instant quiet = Instant.now().minus(Duration.ofDays(QUIET_DAYS));
            List<StoreSignals> queue = signals(null).stream()
                    .filter(s -> !s.signals().isEmpty())
                    .filter(s -> s.lastDecision() == null || s.lastDecision().at().isBefore(quiet)
                            || (s.publishedAt() != null && s.lastDecision().at().isBefore(s.publishedAt())))
                    .sorted((a, b) -> {
                        int bySignals = Integer.compare(b.signals().size(), a.signals().size());
                        return bySignals != 0 ? bySignals : b.publishedAt().compareTo(a.publishedAt());
                    })
                    .toList();
            List<RecentDecision> recent = jdbc.query("""
                    select e.tenant_id, t.name, e.kind, e.body, e.created_at, u.first_name, u.last_name, u.email
                    from store_moderation_events e
                    join tenants t on t.id = e.tenant_id
                    left join users u on u.id = e.created_by
                    where e.kind <> 'NOTE'
                    order by e.created_at desc
                    limit 20""",
                    (rs, i) -> new RecentDecision(rs.getObject("tenant_id", UUID.class), rs.getString("name"),
                            Kind.valueOf(rs.getString("kind")), rs.getString("body"), author(rs), instant(rs, "created_at")));
            return new Queue(queue, recent, THRESHOLDS);
        });
    }

    StoreModerationView of(UUID tenantId) {
        return system(() -> {
            List<StoreSignals> found = signals(tenantId);
            if (found.isEmpty()) {
                throw new NotFoundException();
            }
            return new StoreModerationView(found.getFirst(), events(tenantId), THRESHOLDS);
        });
    }

    /** An internal note: any member of the platform team. */
    Event note(UUID tenantId, String body, UUID staffId) {
        String text = required(body, 2000, "Wpisz treść notatki.");
        return system(() -> {
            StoreSignals s = requireStore(tenantId);
            UUID id = insert(tenantId, Kind.NOTE, text, s.signals(), staffId);
            auditLog.record(AuditEntry.platform("admin.moderation.note", "tenant", tenantId).with(Map.of("event", id.toString())));
            return event(id);
        });
    }

    /**
     * A decision. OK: the store looks fine (comment optional). WARNING: the text is e-mailed to the store's owners.
     * SUSPENDED: suspends the store with the text as the reason.
     */
    Event decide(UUID tenantId, Kind kind, String body, UUID staffId) {
        if (kind == null || kind == Kind.NOTE) {
            throw new BusinessRuleException("INVALID_DECISION", "Wybierz decyzję.");
        }
        String text = switch (kind) {
            case OK -> optional(body, 2000);
            case WARNING -> required(body, 2000, "Napisz, co sprzedawca ma poprawić.");
            default -> required(body, 500, "Podaj powód zawieszenia.");
        };
        if (kind == Kind.WARNING && text.length() < 20) {
            throw new BusinessRuleException("BODY_TOO_SHORT", "Opisz dokładniej, co sprzedawca ma poprawić.");
        }
        record Saved(Event event, String storeName, List<String> owners) {
        }
        Saved saved = system(() -> {
            StoreSignals s = requireStore(tenantId);
            if (kind == Kind.SUSPENDED) {
                tenants.suspend(tenantId, text);
            } else if (!"ACTIVE".equals(s.tenantStatus())) {
                throw new BusinessRuleException("INVALID_STATUS", "Sklep nie jest aktywny.");
            }
            UUID id = insert(tenantId, kind, text, s.signals(), staffId);
            auditLog.record(AuditEntry.platform("admin.moderation." + kind.name().toLowerCase(), "tenant", tenantId)
                    .with(Map.of("signals", s.signals().stream().map(Enum::name).toList().toString())));
            return new Saved(event(id), s.storeName(), kind == Kind.WARNING ? ownerEmails(tenantId) : List.of());
        });
        for (String to : saved.owners()) {
            try {
                sender.send(templates.render("store-warning", to, Map.of(
                        "subject", "Prośba o poprawki w sklepie " + saved.storeName(),
                        "heading", "Prośba o poprawki w sklepie " + saved.storeName(),
                        "lines", Arrays.stream(text.split("\\R+")).map(String::trim).filter(l -> !l.isEmpty()).toList(),
                        "link", properties.appUrl() + "/sklep/" + tenantId)));
            } catch (RuntimeException e) {
                log.warn("Could not send a moderation warning for tenant {}: {}", tenantId, e.getClass().getSimpleName());
            }
        }
        return saved.event();
    }

    // ---------------------------------------------------------------------------------------------------------------

    private StoreSignals requireStore(UUID tenantId) {
        List<StoreSignals> found = signals(tenantId);
        if (found.isEmpty()) {
            throw new NotFoundException();
        }
        return found.getFirst();
    }

    /** All active published stores ({@code tenantId == null}), or one store whatever its status. */
    private List<StoreSignals> signals(UUID tenantId) {
        Timestamp window = Timestamp.from(Instant.now().minus(Duration.ofDays(WINDOW_DAYS)));
        String where = tenantId == null ? "where t.status = 'ACTIVE' and st.status = 'PUBLISHED'" : "where t.id = ?";
        List<Object> args = new ArrayList<>(List.of(window, window, window));
        if (tenantId != null) {
            args.add(tenantId);
        }
        return jdbc.query("""
                select t.id, coalesce(st.name, t.name) as name, t.status as tenant_status, st.status as store_status,
                       st.published_at,
                       (select count(*) from orders o where o.tenant_id = t.id and o.created_at >= ?) as orders,
                       (select count(*) from orders o where o.tenant_id = t.id and o.created_at >= ?
                          and o.canceled_at is not null) as cancellations,
                       (select count(*) from return_requests r where r.tenant_id = t.id and r.created_at >= ?) as returns,
                       array(select k from unnest(array['TERMS', 'PRIVACY']) k
                             where not exists (select 1 from content_entries c where c.tenant_id = t.id
                                               and c.system_key = k and c.status = 'PUBLISHED')) as missing_legal,
                       d.kind as last_kind, d.created_at as last_at
                from tenants t
                left join stores st on st.tenant_id = t.id
                left join lateral (select e.kind, e.created_at from store_moderation_events e
                                   where e.tenant_id = t.id and e.kind <> 'NOTE'
                                   order by e.created_at desc limit 1) d on true
                """ + where, (rs, i) -> toSignals(rs), args.toArray());
    }

    private static StoreSignals toSignals(ResultSet rs) throws SQLException {
        Instant published = instant(rs, "published_at");
        boolean live = "PUBLISHED".equals(rs.getString("store_status"));
        long orders = rs.getLong("orders");
        long returns = rs.getLong("returns");
        long cancellations = rs.getLong("cancellations");
        List<String> missing = live ? strings(rs.getArray("missing_legal")) : List.of();
        List<Signal> signals = new ArrayList<>();
        if (live && published != null && published.isAfter(Instant.now().minus(Duration.ofDays(NEW_STORE_DAYS)))) {
            signals.add(Signal.NEW_STORE);
        }
        if (!missing.isEmpty()) {
            signals.add(Signal.MISSING_LEGAL);
        }
        if (returns >= MIN_RETURNS && returns * 100 >= orders * RETURNS_PERCENT) {
            signals.add(Signal.MANY_RETURNS);
        }
        if (cancellations >= MIN_CANCELLATIONS && cancellations * 100 >= orders * CANCELLATIONS_PERCENT) {
            signals.add(Signal.MANY_CANCELLATIONS);
        }
        String lastKind = rs.getString("last_kind");
        Decision last = lastKind == null ? null : new Decision(Kind.valueOf(lastKind), instant(rs, "last_at"));
        return new StoreSignals(rs.getObject("id", UUID.class), rs.getString("name"), rs.getString("tenant_status"), published,
                orders, returns, cancellations, missing, List.copyOf(signals), last);
    }

    private UUID insert(UUID tenantId, Kind kind, String body, List<Signal> signals, UUID staffId) {
        UUID id = UuidV7.generate();
        jdbc.update(con -> {
            var ps = con.prepareStatement("""
                    insert into store_moderation_events (id, tenant_id, kind, body, signals, created_by)
                    values (?, ?, ?, ?, ?, ?)""");
            ps.setObject(1, id);
            ps.setObject(2, tenantId);
            ps.setString(3, kind.name());
            ps.setString(4, body);
            ps.setArray(5, con.createArrayOf("varchar", signals.stream().map(Enum::name).toArray(String[]::new)));
            ps.setObject(6, staffId);
            return ps;
        });
        return id;
    }

    private List<Event> events(UUID tenantId) {
        return jdbc.query(EVENT_SQL + " where e.tenant_id = ? order by e.created_at desc limit 100",
                (rs, i) -> toEvent(rs), tenantId);
    }

    private Event event(UUID id) {
        return jdbc.queryForObject(EVENT_SQL + " where e.id = ?", (rs, i) -> toEvent(rs), id);
    }

    private static final String EVENT_SQL = """
            select e.id, e.kind, e.body, e.signals, e.created_at, u.first_name, u.last_name, u.email
            from store_moderation_events e left join users u on u.id = e.created_by""";

    private static Event toEvent(ResultSet rs) throws SQLException {
        return new Event(rs.getObject("id", UUID.class), Kind.valueOf(rs.getString("kind")), rs.getString("body"),
                strings(rs.getArray("signals")), author(rs), instant(rs, "created_at"));
    }

    private List<String> ownerEmails(UUID tenantId) {
        return jdbc.queryForList("""
                select u.email from tenant_memberships m join users u on u.id = m.user_id
                where m.tenant_id = ? and m.role = 'OWNER' and m.status = 'ACTIVE' and u.status = 'ACTIVE'""",
                String.class, tenantId);
    }

    private static String author(ResultSet rs) throws SQLException {
        String name = String.join(" ", java.util.stream.Stream.of(rs.getString("first_name"), rs.getString("last_name"))
                .filter(s -> s != null && !s.isBlank()).toList());
        return name.isBlank() ? rs.getString("email") : name;
    }

    private static Instant instant(ResultSet rs, String column) throws SQLException {
        Timestamp t = rs.getTimestamp(column);
        return t == null ? null : t.toInstant();
    }

    private static List<String> strings(Array array) throws SQLException {
        return array == null ? List.of() : List.of((String[]) array.getArray());
    }

    private static String required(String body, int max, String message) {
        String text = body == null ? "" : body.trim();
        if (text.isEmpty()) {
            throw new BusinessRuleException("BODY_REQUIRED", message);
        }
        if (text.length() > max) {
            throw new BusinessRuleException("BODY_TOO_LONG", "Tekst może mieć najwyżej " + max + " znaków.");
        }
        return text;
    }

    private static String optional(String body, int max) {
        String text = body == null ? "" : body.trim();
        if (text.length() > max) {
            throw new BusinessRuleException("BODY_TOO_LONG", "Tekst może mieć najwyżej " + max + " znaków.");
        }
        return text.isEmpty() ? null : text;
    }
}
