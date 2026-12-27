package pl.shopivo.tenants;

import java.sql.Array;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.EnumSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pl.shopivo.audit.AuditEntry;
import pl.shopivo.audit.AuditLog;
import pl.shopivo.shared.crypto.Tokens;
import pl.shopivo.shared.error.BusinessRuleException;
import pl.shopivo.shared.error.NotFoundException;
import pl.shopivo.shared.persistence.UuidV7;
import pl.shopivo.shared.plan.PlanFeature;
import pl.shopivo.shared.plan.PlanFeatures;
import pl.shopivo.shared.tenancy.TenantContext;

/**
 * API keys of a store for the merchant's own integrations. A key is {@code shpk_} + 43 random characters; only its
 * SHA-256 is kept. It acts as the member who created it, limited to the chosen permissions — which that member must
 * hold — and never reaches team, billing, keys or webhooks (see {@link ApiKeyAuthenticationFilter}).
 */
@Service
public class ApiKeys {

    public static final String TOKEN_PREFIX = "shpk_";

    /** What a key may be given. Everything about the team, billing, domains, integrations and deleting the store stays in the panel. */
    public static final Set<StorePermission> GRANTABLE = Set.copyOf(EnumSet.of(StorePermission.PRODUCTS_READ, StorePermission.PRODUCTS_WRITE,
            StorePermission.ORDERS_READ, StorePermission.ORDERS_WRITE, StorePermission.CUSTOMERS_READ, StorePermission.CUSTOMERS_WRITE,
            StorePermission.CONTENT_WRITE, StorePermission.MARKETING_WRITE, StorePermission.ANALYTICS_READ));

    static final int MAX_ACTIVE = 20;

    public record ApiKey(UUID id, String name, String prefix, List<StorePermission> scopes, String createdByName, Instant createdAt,
            Instant lastUsedAt, Instant revokedAt) {
    }

    /** The full key comes back only here, once. */
    public record CreatedKey(ApiKey key, String token) {
    }

    /** A key that matched: who it acts as and with what. */
    record Resolved(UUID id, UUID tenantId, UUID createdBy, Set<StorePermission> scopes, Instant lastUsedAt) {
    }

    private final JdbcTemplate jdbc;
    private final AuditLog auditLog;
    private final PlanFeatures planFeatures;

    ApiKeys(JdbcTemplate jdbc, AuditLog auditLog, PlanFeatures planFeatures) {
        this.jdbc = jdbc;
        this.auditLog = auditLog;
        this.planFeatures = planFeatures;
    }

    @Transactional(readOnly = true)
    public List<ApiKey> list() {
        return jdbc.query(SELECT + " where k.tenant_id = ? order by k.revoked_at is not null, k.created_at desc",
                (rs, i) -> toKey(rs), TenantContext.requireTenantId());
    }

    @Transactional
    public CreatedKey create(String name, List<String> scopeNames, MembershipView creator) {
        UUID tenant = TenantContext.requireTenantId();
        planFeatures.require(tenant, PlanFeature.EXTERNAL_INTEGRATIONS);
        String label = name == null ? "" : name.trim();
        if (label.isEmpty() || label.length() > 80) {
            throw new BusinessRuleException("API_KEY_NAME", "Podaj nazwę klucza (do 80 znaków), np. nazwę integracji.");
        }
        Set<StorePermission> scopes = new LinkedHashSet<>();
        for (String s : scopeNames == null ? List.<String>of() : scopeNames) {
            StorePermission p;
            try {
                p = StorePermission.valueOf(s);
            } catch (IllegalArgumentException | NullPointerException e) {
                throw new BusinessRuleException("API_KEY_SCOPE", "Nieznane uprawnienie: " + s + ".");
            }
            if (!GRANTABLE.contains(p)) throw new BusinessRuleException("API_KEY_SCOPE", "Tego uprawnienia nie można dać kluczowi API.");
            if (!creator.role().has(p)) {
                throw new BusinessRuleException("API_KEY_SCOPE_NOT_HELD", "Klucz nie może mieć uprawnień, których nie masz w tym sklepie.");
            }
            scopes.add(p);
        }
        if (scopes.isEmpty()) throw new BusinessRuleException("API_KEY_SCOPE", "Wybierz co najmniej jedno uprawnienie.");
        Integer active = jdbc.queryForObject("select count(*) from tenant_api_keys where tenant_id = ? and revoked_at is null", Integer.class, tenant);
        if (active != null && active >= MAX_ACTIVE) {
            throw new BusinessRuleException("API_KEY_LIMIT", "Sklep może mieć najwyżej " + MAX_ACTIVE + " aktywnych kluczy. Odwołaj nieużywany klucz.");
        }
        String token = TOKEN_PREFIX + Tokens.newToken();
        String prefix = token.substring(0, TOKEN_PREFIX.length() + 6);
        UUID id = UuidV7.generate();
        String[] names = scopes.stream().map(Enum::name).toArray(String[]::new);
        jdbc.update(con -> {
            var ps = con.prepareStatement("insert into tenant_api_keys (id, tenant_id, name, prefix, token_hash, scopes, created_by) values (?, ?, ?, ?, ?, ?, ?)");
            ps.setObject(1, id);
            ps.setObject(2, tenant);
            ps.setString(3, label);
            ps.setString(4, prefix);
            ps.setString(5, Tokens.sha256(token));
            ps.setArray(6, con.createArrayOf("text", names));
            ps.setObject(7, creator.userId());
            return ps;
        });
        auditLog.record(AuditEntry.tenant("api_key.created", tenant, "api_key", id).with(Map.of("name", label, "scopes", List.of(names))));
        return new CreatedKey(get(id), token);
    }

    @Transactional
    public ApiKey revoke(UUID id, UUID actor) {
        UUID tenant = TenantContext.requireTenantId();
        int n = jdbc.update("update tenant_api_keys set revoked_at = now(), revoked_by = ? where id = ? and tenant_id = ? and revoked_at is null",
                actor, id, tenant);
        ApiKey key = get(id);
        if (n > 0) auditLog.record(AuditEntry.tenant("api_key.revoked", tenant, "api_key", id).with(Map.of("name", key.name())));
        return key;
    }

    /** Looks a key up within the store named in the request path (RLS keeps it to that store). */
    Optional<Resolved> resolve(UUID tenantId, String token) {
        if (token == null || !token.startsWith(TOKEN_PREFIX) || token.length() > 120) return Optional.empty();
        String hash = Tokens.sha256(token);
        return TenantContext.callInTenant(tenantId, () -> jdbc.query(
                "select id, tenant_id, created_by, scopes, last_used_at from tenant_api_keys where tenant_id = ? and token_hash = ? and revoked_at is null",
                (rs, i) -> new Resolved(rs.getObject("id", UUID.class), rs.getObject("tenant_id", UUID.class), rs.getObject("created_by", UUID.class),
                        scopes(rs.getArray("scopes")), instant(rs.getTimestamp("last_used_at"))),
                tenantId, hash).stream().findFirst());
    }

    /** Last use, at most once a minute per key. */
    void touch(Resolved key) {
        if (key.lastUsedAt() != null && key.lastUsedAt().isAfter(Instant.now().minusSeconds(60))) return;
        TenantContext.runInTenant(key.tenantId(), () -> jdbc.update("update tenant_api_keys set last_used_at = now() where id = ?", key.id()));
    }

    boolean planAllows(UUID tenantId) {
        return planFeatures.enabled(tenantId, PlanFeature.EXTERNAL_INTEGRATIONS);
    }

    private ApiKey get(UUID id) {
        return jdbc.query(SELECT + " where k.id = ? and k.tenant_id = ?", (rs, i) -> toKey(rs), id, TenantContext.requireTenantId())
                .stream().findFirst().orElseThrow(() -> new NotFoundException("Nie znaleziono klucza API."));
    }

    private static final String SELECT = """
            select k.id, k.name, k.prefix, k.scopes, k.created_at, k.last_used_at, k.revoked_at,
                   nullif(trim(coalesce(u.first_name, '') || ' ' || coalesce(u.last_name, '')), '') as creator
            from tenant_api_keys k left join users u on u.id = k.created_by""";

    private static ApiKey toKey(java.sql.ResultSet rs) throws java.sql.SQLException {
        return new ApiKey(rs.getObject("id", UUID.class), rs.getString("name"), rs.getString("prefix"),
                scopes(rs.getArray("scopes")).stream().sorted().toList(), rs.getString("creator"), instant(rs.getTimestamp("created_at")),
                instant(rs.getTimestamp("last_used_at")), instant(rs.getTimestamp("revoked_at")));
    }

    private static Set<StorePermission> scopes(Array array) throws java.sql.SQLException {
        Set<StorePermission> out = EnumSet.noneOf(StorePermission.class);
        for (Object o : (Object[]) array.getArray()) {
            try {
                out.add(StorePermission.valueOf(String.valueOf(o)));
            } catch (IllegalArgumentException ignored) {
                // a permission renamed since the key was made simply no longer applies
            }
        }
        out.retainAll(GRANTABLE);
        out.add(StorePermission.STORE_READ);
        return out;
    }

    private static Instant instant(Timestamp t) {
        return t == null ? null : t.toInstant();
    }
}
