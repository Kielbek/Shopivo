package pl.shopivo.savedviews;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pl.shopivo.audit.AuditEntry;
import pl.shopivo.audit.AuditLog;
import pl.shopivo.shared.error.BusinessRuleException;
import pl.shopivo.shared.error.ConflictException;
import pl.shopivo.shared.error.NotFoundException;
import pl.shopivo.shared.persistence.UuidV7;
import pl.shopivo.shared.tenancy.TenantContext;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

/** Named filter sets of the orders and products lists. Only known filters with known values are stored. */
@Service
public class SavedViews {

    public static final int MAX_PER_LIST = 20;

    public enum ListKind { ORDERS, PRODUCTS }

    public record View(UUID id, String name, Map<String, String> filters) {
    }

    private static final Pattern UUID_FORMAT = Pattern.compile("[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}");

    /** Allowed filters per list: the key and its allowed values ({@code null} = checked separately). */
    private static final Map<ListKind, Map<String, Set<String>>> FILTERS = Map.of(
            ListKind.ORDERS, Map.of(
                    "status", Set.of("NEW", "PROCESSING", "SHIPPED", "COMPLETED", "CANCELED"),
                    "payment", Set.of("UNPAID", "PAID", "REFUNDED"),
                    "method", Set.of("BANK_TRANSFER", "COD", "MANUAL", "ONLINE"),
                    "queue", Set.of("PREPAYMENT", "REFUND_DUE"),
                    "q", Set.of()),
            ListKind.PRODUCTS, Map.of(
                    "status", Set.of("ACTIVE", "DRAFT", "ARCHIVED"),
                    "category", Set.of(),
                    "lowStock", Set.of("true"),
                    "sort", Set.of("NAME", "PRICE", "STOCK"),
                    "q", Set.of()));

    private final JdbcTemplate jdbc;
    private final AuditLog auditLog;
    private final JsonMapper json;

    SavedViews(JdbcTemplate jdbc, AuditLog auditLog, JsonMapper json) {
        this.jdbc = jdbc;
        this.auditLog = auditLog;
        this.json = json;
    }

    @Transactional(readOnly = true)
    public List<View> list(ListKind list) {
        return jdbc.query("select id, name, filters::text as filters from saved_views where tenant_id = ? and list = ? order by position, created_at",
                (rs, i) -> new View(rs.getObject("id", UUID.class), rs.getString("name"), read(rs.getString("filters"))),
                TenantContext.requireTenantId(), list.name());
    }

    @Transactional
    public View create(ListKind list, String rawName, Map<String, String> rawFilters, UUID actor) {
        UUID tenant = TenantContext.requireTenantId();
        String name = name(rawName);
        Map<String, String> filters = filters(list, rawFilters);
        jdbc.query("select pg_advisory_xact_lock(hashtext(?))", rs -> { }, "views:" + tenant + ":" + list);
        Integer count = jdbc.queryForObject("select count(*) from saved_views where tenant_id = ? and list = ?", Integer.class, tenant, list.name());
        if (count != null && count >= MAX_PER_LIST) {
            throw new BusinessRuleException("TOO_MANY_VIEWS", "Możesz zapisać najwyżej " + MAX_PER_LIST + " widoków tej listy. Usuń nieużywany widok.");
        }
        UUID id = UuidV7.generate();
        try {
            jdbc.update("insert into saved_views (id, tenant_id, list, name, filters, position, created_by) values (?, ?, ?, ?, ?::jsonb, ?, ?)",
                    id, tenant, list.name(), name, json.writeValueAsString(filters), count == null ? 0 : count, actor);
        } catch (DuplicateKeyException e) {
            throw taken(name);
        }
        auditLog.record(AuditEntry.tenant("view.created", tenant, "saved_view", id).with(Map.of("list", list.name())));
        return new View(id, name, filters);
    }

    /** Renames the view and/or replaces its filters with the ones now set on the list. */
    @Transactional
    public View update(ListKind list, UUID id, String rawName, Map<String, String> rawFilters) {
        UUID tenant = TenantContext.requireTenantId();
        String name = name(rawName);
        Map<String, String> filters = filters(list, rawFilters);
        int updated;
        try {
            updated = jdbc.update("update saved_views set name = ?, filters = ?::jsonb where id = ? and tenant_id = ? and list = ?",
                    name, json.writeValueAsString(filters), id, tenant, list.name());
        } catch (DuplicateKeyException e) {
            throw taken(name);
        }
        if (updated == 0) throw new NotFoundException("Nie znaleziono widoku.");
        auditLog.record(AuditEntry.tenant("view.updated", tenant, "saved_view", id));
        return new View(id, name, filters);
    }

    @Transactional
    public void delete(ListKind list, UUID id) {
        UUID tenant = TenantContext.requireTenantId();
        if (jdbc.update("delete from saved_views where id = ? and tenant_id = ? and list = ?", id, tenant, list.name()) == 0) {
            throw new NotFoundException("Nie znaleziono widoku.");
        }
        auditLog.record(AuditEntry.tenant("view.deleted", tenant, "saved_view", id));
    }

    private static String name(String raw) {
        String name = raw == null ? "" : raw.strip().replaceAll("\\s+", " ");
        if (name.isEmpty() || name.length() > 40 || name.chars().anyMatch(Character::isISOControl)) {
            throw new BusinessRuleException("INVALID_NAME", "Podaj nazwę widoku (do 40 znaków).");
        }
        return name;
    }

    static Map<String, String> filters(ListKind list, Map<String, String> raw) {
        Map<String, Set<String>> allowed = FILTERS.get(list);
        Map<String, String> result = new LinkedHashMap<>();
        if (raw != null) {
            raw.forEach((key, value) -> {
                if (value == null || value.isBlank()) return;
                Set<String> values = allowed.get(key);
                String v = value.strip();
                boolean ok = values != null && switch (key) {
                    case "q" -> v.length() <= 100 && v.chars().noneMatch(Character::isISOControl);
                    case "category" -> UUID_FORMAT.matcher(v).matches();
                    default -> values.contains(v);
                };
                if (!ok) throw new BusinessRuleException("INVALID_FILTER", "Nieprawidłowy filtr widoku.");
                result.put(key, v);
            });
        }
        if (result.isEmpty()) throw new BusinessRuleException("NO_FILTERS", "Ustaw najpierw filtr albo wyszukiwanie, które chcesz zapisać.");
        return result;
    }

    private Map<String, String> read(String text) {
        return json.readValue(text, new TypeReference<LinkedHashMap<String, String>>() { });
    }

    private static ConflictException taken(String name) {
        return new ConflictException("NAME_TAKEN", "Widok „" + name + "” już istnieje.");
    }
}
