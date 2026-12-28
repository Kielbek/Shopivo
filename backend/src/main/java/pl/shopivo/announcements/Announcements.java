package pl.shopivo.announcements;

import java.net.URI;
import java.sql.Array;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.UUID;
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
 * Announcements for merchants. Staff methods ({@code admin*}) run as system; {@link #forStore} and {@link #dismiss} run in
 * the current tenant, which decides the audience — the tenant is never taken from the request body.
 */
@Service
public class Announcements {

    public enum Tone { INFO, WARNING }

    public enum Audience { ALL, PLANS, STORES }

    public enum Status { SCHEDULED, ACTIVE, ENDED }

    public record Input(String title, String body, Tone tone, String linkUrl, String linkLabel, Audience audience,
            List<String> planCodes, List<UUID> tenantIds, Instant startsAt, Instant endsAt, Boolean dismissible) {
    }

    public record StoreRef(UUID id, String name) {
    }

    public record Announcement(UUID id, String title, String body, Tone tone, String linkUrl, String linkLabel, Audience audience,
            List<String> planCodes, List<StoreRef> stores, Instant startsAt, Instant endsAt, boolean dismissible, Status status,
            long reach, long dismissals, String createdByName, Instant createdAt, Instant updatedAt) {
    }

    /** What a store's panel shows: no audience details. */
    public record Notice(UUID id, String title, String body, Tone tone, String linkUrl, String linkLabel, boolean dismissible,
            Instant startsAt) {
    }

    /** Stores on a plan, matched by the plan's code (the subscription row of each store). */
    private static final String ON_PLANS = """
            exists (select 1 from subscriptions s join subscription_plans p on p.id = s.plan_id
                    where s.tenant_id = %s and p.code = any(a.plan_codes))""";

    private final JdbcTemplate jdbc;
    private final AuditLog auditLog;
    private final TransactionTemplate tx;

    Announcements(JdbcTemplate jdbc, AuditLog auditLog, TransactionTemplate tx) {
        this.jdbc = jdbc;
        this.auditLog = auditLog;
        this.tx = tx;
    }

    /** Runs as system in a transaction opened inside the system context (row level security is applied per connection). */
    private <T> T system(java.util.function.Supplier<T> action) {
        return TenantContext.callAsSystem(() -> tx.execute(status -> action.get()));
    }

    // ------------------------------------------------------------------------------------------------ staff side

    public List<Announcement> adminList() {
        return system(() -> {
            List<UUID> ids = jdbc.queryForList("""
                    select id from platform_announcements
                    order by case when ends_at is not null and ends_at <= now() then 1 else 0 end, starts_at desc limit 200""", UUID.class);
            List<Announcement> out = new ArrayList<>(ids.size());
            for (UUID id : ids) out.add(load(id));
            return out;
        });
    }

    public Announcement adminGet(UUID id) {
        return system(() -> load(id));
    }

    public Announcement create(Input in, UUID staffId) {
        return system(() -> {
            Valid v = validate(in);
            UUID id = UuidV7.generate();
            jdbc.update(con -> {
                var ps = con.prepareStatement("""
                        insert into platform_announcements (id, title, body, tone, link_url, link_label, audience, plan_codes, tenant_ids,
                                                            starts_at, ends_at, dismissible, created_by)
                        values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""");
                ps.setObject(1, id);
                bind(ps, 2, v, con);
                ps.setObject(13, staffId);
                return ps;
            });
            auditLog.record(AuditEntry.platform("admin.announcement.created", "announcement", id).with(Map.of("audience", v.audience.name())));
            return load(id);
        });
    }

    public Announcement update(UUID id, Input in) {
        return system(() -> {
            load(id);
            Valid v = validate(in);
            jdbc.update(con -> {
                var ps = con.prepareStatement("""
                        update platform_announcements set title = ?, body = ?, tone = ?, link_url = ?, link_label = ?, audience = ?,
                               plan_codes = ?, tenant_ids = ?, starts_at = ?, ends_at = ?, dismissible = ?, updated_at = now()
                        where id = ?""");
                bind(ps, 1, v, con);
                ps.setObject(12, id);
                return ps;
            });
            auditLog.record(AuditEntry.platform("admin.announcement.updated", "announcement", id));
            return load(id);
        });
    }

    /** Takes the bar down now, keeping it on the list (with how many people closed it). */
    public Announcement end(UUID id) {
        return system(() -> {
            load(id);
            jdbc.update("""
                    update platform_announcements set ends_at = now(), starts_at = least(starts_at, now() - interval '1 second'), updated_at = now()
                    where id = ? and (ends_at is null or ends_at > now())""", id);
            auditLog.record(AuditEntry.platform("admin.announcement.ended", "announcement", id));
            return load(id);
        });
    }

    public void delete(UUID id) {
        system(() -> {
            load(id);
            jdbc.update("delete from platform_announcements where id = ?", id);
            auditLog.record(AuditEntry.platform("admin.announcement.deleted", "announcement", id));
            return null;
        });
    }

    // ------------------------------------------------------------------------------------------------ store side

    /** Current announcements for the current store that this person has not closed; warnings first, at most three. */
    @Transactional(readOnly = true)
    public List<Notice> forStore(UUID userId) {
        UUID tenant = TenantContext.requireTenantId();
        return jdbc.query("""
                select a.id, a.title, a.body, a.tone, a.link_url, a.link_label, a.dismissible, a.starts_at
                from platform_announcements a
                where a.starts_at <= now() and (a.ends_at is null or a.ends_at > now())
                  and (a.audience = 'ALL' or (a.audience = 'STORES' and ? = any(a.tenant_ids))
                       or (a.audience = 'PLANS' and %s))
                  and not exists (select 1 from platform_announcement_dismissals d where d.announcement_id = a.id and d.user_id = ?)
                order by a.tone = 'WARNING' desc, a.starts_at desc
                limit 3""".formatted(ON_PLANS.formatted("?")),
                (rs, i) -> new Notice(rs.getObject("id", UUID.class), rs.getString("title"), rs.getString("body"),
                        Tone.valueOf(rs.getString("tone")), rs.getString("link_url"), rs.getString("link_label"),
                        rs.getBoolean("dismissible"), instant(rs, "starts_at")),
                tenant, tenant, userId);
    }

    @Transactional
    public void dismiss(UUID id, UUID userId) {
        Notice n = forStore(userId).stream().filter(x -> x.id().equals(id)).findFirst().orElseThrow(NotFoundException::new);
        if (!n.dismissible()) {
            throw new BusinessRuleException("NOT_DISMISSIBLE", "Tego komunikatu nie można zamknąć.");
        }
        jdbc.update("insert into platform_announcement_dismissals (announcement_id, user_id) values (?, ?) on conflict do nothing", id, userId);
    }

    // ------------------------------------------------------------------------------------------------ internals

    private record Valid(String title, String body, Tone tone, String linkUrl, String linkLabel, Audience audience, String[] planCodes,
            String[] tenantIds, Instant startsAt, Instant endsAt, boolean dismissible) {
    }

    private Valid validate(Input in) {
        String title = oneLine(in.title());
        if (title.length() < 3 || title.length() > 120) {
            throw new BusinessRuleException("INVALID_TITLE", "Tytuł powinien mieć od 3 do 120 znaków.");
        }
        String body = in.body() == null ? "" : in.body().strip().replaceAll("\\s+", " ");
        if (body.length() < 3 || body.length() > 600) {
            throw new BusinessRuleException("INVALID_BODY", "Treść powinna mieć od 3 do 600 znaków.");
        }
        String link = in.linkUrl() == null ? "" : in.linkUrl().strip();
        String label = oneLine(in.linkLabel());
        if (link.isEmpty()) {
            label = "";
        } else {
            if (!validLink(link)) {
                throw new BusinessRuleException("INVALID_LINK",
                        "Podaj ścieżkę w panelu sklepu zaczynającą się od „/” (np. /subskrypcja) albo pełny adres https://.");
            }
            if (label.length() < 2 || label.length() > 40) {
                throw new BusinessRuleException("INVALID_LINK_LABEL", "Napis na przycisku powinien mieć od 2 do 40 znaków.");
            }
        }
        Audience audience = in.audience() == null ? Audience.ALL : in.audience();
        String[] plans = new String[0];
        String[] stores = new String[0];
        if (audience == Audience.PLANS) {
            List<String> codes = in.planCodes() == null ? List.of() : in.planCodes().stream().filter(c -> c != null && !c.isBlank())
                    .map(String::strip).distinct().toList();
            if (codes.isEmpty()) {
                throw new BusinessRuleException("NO_PLANS", "Wybierz co najmniej jeden plan.");
            }
            Integer known = jdbc.queryForObject("select count(*) from subscription_plans where code = any(?::text[])", Integer.class,
                    (Object) codes.toArray(String[]::new));
            if (known == null || known < codes.size()) {
                throw new BusinessRuleException("UNKNOWN_PLAN", "Nie ma takiego planu.");
            }
            plans = codes.toArray(String[]::new);
        } else if (audience == Audience.STORES) {
            List<UUID> ids = in.tenantIds() == null ? List.of() : new ArrayList<>(new LinkedHashSet<>(in.tenantIds().stream()
                    .filter(java.util.Objects::nonNull).toList()));
            if (ids.isEmpty()) {
                throw new BusinessRuleException("NO_STORES", "Wybierz co najmniej jeden sklep.");
            }
            if (ids.size() > 500) {
                throw new BusinessRuleException("TOO_MANY_STORES", "Można wybrać najwyżej 500 sklepów.");
            }
            stores = ids.stream().map(UUID::toString).toArray(String[]::new);
            Integer known = jdbc.queryForObject("select count(*) from tenants where id = any(?::uuid[])", Integer.class, (Object) stores);
            if (known == null || known < ids.size()) {
                throw new BusinessRuleException("UNKNOWN_STORE", "Nie ma takiego sklepu.");
            }
        }
        Instant starts = in.startsAt() == null ? Instant.now() : in.startsAt();
        Instant ends = in.endsAt();
        if (ends != null && !ends.isAfter(starts)) {
            throw new BusinessRuleException("INVALID_PERIOD", "Koniec musi być później niż początek.");
        }
        return new Valid(title, body, in.tone() == null ? Tone.INFO : in.tone(), link.isEmpty() ? null : link,
                label.isEmpty() ? null : label, audience, plans, stores, starts, ends, in.dismissible() == null || in.dismissible());
    }

    static boolean validLink(String link) {
        if (link.length() > 500 || link.chars().anyMatch(Character::isWhitespace)) return false;
        if (link.startsWith("/")) return !link.startsWith("//") && !link.contains("\\");
        try {
            URI uri = URI.create(link);
            return "https".equals(uri.getScheme()) && uri.getHost() != null && uri.getUserInfo() == null;
        } catch (IllegalArgumentException e) {
            return false;
        }
    }

    private static void bind(java.sql.PreparedStatement ps, int from, Valid v, java.sql.Connection con) throws SQLException {
        ps.setString(from, v.title);
        ps.setString(from + 1, v.body);
        ps.setString(from + 2, v.tone.name());
        ps.setString(from + 3, v.linkUrl);
        ps.setString(from + 4, v.linkLabel);
        ps.setString(from + 5, v.audience.name());
        ps.setArray(from + 6, con.createArrayOf("varchar", v.planCodes));
        ps.setArray(from + 7, con.createArrayOf("uuid", v.tenantIds));
        ps.setTimestamp(from + 8, Timestamp.from(v.startsAt));
        ps.setTimestamp(from + 9, v.endsAt == null ? null : Timestamp.from(v.endsAt));
        ps.setBoolean(from + 10, v.dismissible);
    }

    private Announcement load(UUID id) {
        List<Announcement> found = jdbc.query("""
                select a.*, u.first_name, u.last_name,
                       (select count(*) from platform_announcement_dismissals d where d.announcement_id = a.id) as dismissals,
                       case a.audience
                         when 'ALL' then (select count(*) from tenants t where t.status = 'ACTIVE')
                         when 'STORES' then cardinality(a.tenant_ids)
                         else (select count(*) from tenants t where t.status = 'ACTIVE' and %s)
                       end as reach
                from platform_announcements a
                left join users u on u.id = a.created_by
                where a.id = ?""".formatted(ON_PLANS.formatted("t.id")), (rs, i) -> map(rs), id);
        if (found.isEmpty()) throw new NotFoundException();
        return found.getFirst();
    }

    private Announcement map(ResultSet rs) throws SQLException {
        Instant starts = instant(rs, "starts_at");
        Instant ends = instant(rs, "ends_at");
        Instant now = Instant.now();
        Status status = starts.isAfter(now) ? Status.SCHEDULED : ends != null && !ends.isAfter(now) ? Status.ENDED : Status.ACTIVE;
        List<String> plans = Arrays.stream(array(rs.getArray("plan_codes"))).map(Object::toString).toList();
        List<UUID> tenantIds = Arrays.stream(array(rs.getArray("tenant_ids"))).map(o -> UUID.fromString(o.toString())).toList();
        List<StoreRef> stores = tenantIds.isEmpty() ? List.of() : jdbc.query(
                "select id, name from tenants where id = any(?::uuid[]) order by name",
                (r, i) -> new StoreRef(r.getObject("id", UUID.class), r.getString("name")),
                (Object) tenantIds.stream().map(UUID::toString).toArray(String[]::new));
        String first = rs.getString("first_name");
        String last = rs.getString("last_name");
        String author = first == null ? null : (first + " " + (last == null ? "" : last)).strip();
        return new Announcement(rs.getObject("id", UUID.class), rs.getString("title"), rs.getString("body"), Tone.valueOf(rs.getString("tone")),
                rs.getString("link_url"), rs.getString("link_label"), Audience.valueOf(rs.getString("audience")), plans, stores, starts, ends,
                rs.getBoolean("dismissible"), status, rs.getLong("reach"), rs.getLong("dismissals"), author,
                instant(rs, "created_at"), instant(rs, "updated_at"));
    }

    private static Object[] array(Array a) throws SQLException {
        return a == null ? new Object[0] : (Object[]) a.getArray();
    }

    private static Instant instant(ResultSet rs, String column) throws SQLException {
        Timestamp t = rs.getTimestamp(column);
        return t == null ? null : t.toInstant();
    }

    private static String oneLine(String s) {
        return s == null ? "" : s.strip().replaceAll("\\s+", " ");
    }
}
