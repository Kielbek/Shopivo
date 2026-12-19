package pl.shopivo.orders;

import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pl.shopivo.audit.AuditEntry;
import pl.shopivo.audit.AuditLog;
import pl.shopivo.shared.error.BusinessRuleException;
import pl.shopivo.shared.tenancy.TenantContext;

/**
 * Numbers of the store's orders: one counter per store (starts at 1001). The store may move the next number forward
 * (e.g. continue the numbering from its previous shop) but never back, so two orders never share a number.
 */
@Service
public class OrderNumbering {

    public static final long FIRST = 1001;
    public static final long MAX = 999_999_999L;

    public record View(long nextNumber, long lowestAllowed) {
    }

    private final JdbcTemplate jdbc;
    private final AuditLog auditLog;

    OrderNumbering(JdbcTemplate jdbc, AuditLog auditLog) {
        this.jdbc = jdbc;
        this.auditLog = auditLog;
    }

    @Transactional(readOnly = true)
    public View current() {
        long next = jdbc.query("select value from tenant_counters where tenant_id = ? and name = 'order'", (rs, i) -> rs.getLong(1) + 1,
                TenantContext.requireTenantId()).stream().findFirst().orElse(FIRST);
        return new View(next, next);
    }

    @Transactional
    public View setNext(long next) {
        UUID tenant = TenantContext.requireTenantId();
        jdbc.queryForList("select pg_advisory_xact_lock(hashtext(?))", "order-number:" + tenant);
        long lowest = current().nextNumber();
        if (next < lowest) {
            throw new BusinessRuleException("NUMBER_TOO_LOW", "Następny numer musi być co najmniej " + lowest + " — numery zamówień nie mogą się powtarzać.",
                    Map.of("lowest", lowest));
        }
        if (next > MAX) throw new BusinessRuleException("NUMBER_TOO_HIGH", "Numer może mieć najwyżej 9 cyfr.");
        jdbc.update("""
                insert into tenant_counters (tenant_id, name, value) values (?, 'order', ?)
                on conflict (tenant_id, name) do update set value = excluded.value
                """, tenant, next - 1);
        auditLog.record(AuditEntry.tenant("order.numbering.updated", tenant, "tenant_counters", null).with(Map.of("nextNumber", next)));
        return current();
    }
}
