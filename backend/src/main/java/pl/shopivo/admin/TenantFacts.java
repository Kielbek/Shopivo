package pl.shopivo.admin;

import java.sql.Timestamp;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import pl.shopivo.shared.tenancy.TenantContext;

/**
 * What the platform staff see on a store's card: catalogue and sales counts, the team and the domains. Read-only
 * aggregates across the store's tables, run as system (the staff member is not a member of the store).
 */
@Component
class TenantFacts {

    record Counts(long products, long activeProducts, long orders, long orders30d, long revenue30dMinor, String currency,
            long customers, Instant lastOrderAt) {
    }

    record Member(UUID userId, String email, String firstName, String lastName, String role, String status, Instant since) {
    }

    record Domain(String hostname, String type, String status, boolean primary) {
    }

    record Facts(Counts counts, List<Member> team, List<Domain> domains) {
    }

    record Membership(UUID tenantId, String storeName, String tenantStatus, String role, String status, Instant since) {
    }

    private final JdbcTemplate jdbc;

    TenantFacts(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    Facts of(UUID tenantId, String currency) {
        return TenantContext.callAsSystem(() -> new Facts(counts(tenantId, currency), team(tenantId), domains(tenantId)));
    }

    /** Stores the account belongs to (any role), newest first. */
    List<Membership> membershipsOf(UUID userId) {
        return TenantContext.callAsSystem(() -> jdbc.query("""
                select m.tenant_id, t.name, t.status as tenant_status, m.role, m.status, m.created_at
                from tenant_memberships m join tenants t on t.id = m.tenant_id
                where m.user_id = ?
                order by m.created_at desc""",
                (rs, i) -> new Membership(rs.getObject("tenant_id", UUID.class), rs.getString("name"), rs.getString("tenant_status"),
                        rs.getString("role"), rs.getString("status"), rs.getTimestamp("created_at").toInstant()),
                userId));
    }

    private Counts counts(UUID tenantId, String currency) {
        Timestamp since = Timestamp.from(Instant.now().minus(30, ChronoUnit.DAYS));
        return jdbc.queryForObject("""
                select
                  (select count(*) from products where tenant_id = ? and status <> 'ARCHIVED') as products,
                  (select count(*) from products where tenant_id = ? and status = 'ACTIVE') as active_products,
                  (select count(*) from orders where tenant_id = ?) as orders,
                  (select count(*) from orders where tenant_id = ? and created_at >= ?) as orders_30d,
                  (select coalesce(sum(total_minor), 0) from orders where tenant_id = ? and paid_at >= ? and canceled_at is null
                     and currency = ?) as revenue_30d,
                  (select count(*) from customers where tenant_id = ?) as customers,
                  (select max(created_at) from orders where tenant_id = ?) as last_order_at""",
                (rs, i) -> {
                    Timestamp last = rs.getTimestamp("last_order_at");
                    return new Counts(rs.getLong("products"), rs.getLong("active_products"), rs.getLong("orders"),
                            rs.getLong("orders_30d"), rs.getLong("revenue_30d"), currency, rs.getLong("customers"),
                            last == null ? null : last.toInstant());
                },
                tenantId, tenantId, tenantId, tenantId, since, tenantId, since, currency, tenantId, tenantId);
    }

    private List<Member> team(UUID tenantId) {
        return jdbc.query("""
                select m.user_id, u.email, u.first_name, u.last_name, m.role, m.status, m.created_at
                from tenant_memberships m join users u on u.id = m.user_id
                where m.tenant_id = ?
                order by case m.role when 'OWNER' then 0 else 1 end, m.created_at""",
                (rs, i) -> new Member(rs.getObject("user_id", UUID.class), rs.getString("email"), rs.getString("first_name"),
                        rs.getString("last_name"), rs.getString("role"), rs.getString("status"),
                        rs.getTimestamp("created_at").toInstant()),
                tenantId);
    }

    private List<Domain> domains(UUID tenantId) {
        return jdbc.query("""
                select hostname, type, status, is_primary from store_domains
                where tenant_id = ? and status <> 'REMOVED'
                order by is_primary desc, type, hostname""",
                (rs, i) -> new Domain(rs.getString("hostname"), rs.getString("type"), rs.getString("status"),
                        rs.getBoolean("is_primary")),
                tenantId);
    }
}
