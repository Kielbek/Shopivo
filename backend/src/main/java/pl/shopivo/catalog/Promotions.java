package pl.shopivo.catalog;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.format.DateTimeParseException;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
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

/**
 * Timed promotions of a store. The discounted price itself is computed by the database (view {@code variant_prices}),
 * so it applies from {@code startsAt} to {@code endsAt} to the second, in the catalogue, carts and orders.
 *
 * <p>Price history matters for the Omnibus rule (lowest price in the 30 days before a reduction), so a promotion that
 * has started cannot change its discount, products or start any more; it can be renamed, extended or ended early.
 * It can be deleted only 30 days after it ended.
 */
@Service
public class Promotions {

    public enum DiscountType { PERCENT, AMOUNT }

    public enum Scope { ALL, PRODUCTS, CATEGORIES }

    public enum Status { SCHEDULED, ACTIVE, ENDED }

    static final int MAX_PRODUCTS = 500;
    static final int MAX_CATEGORIES = 100;
    static final Duration MAX_AHEAD = Duration.ofDays(366);
    static final Duration MAX_LENGTH = Duration.ofDays(366);
    static final Duration KEEP_AFTER_END = Duration.ofDays(30);

    /**
     * {@code startsAt}/{@code endsAt}: Polish local time "YYYY-MM-DDTHH:mm" (Europe/Warsaw, as typed in the panel);
     * an empty start means "now". {@code value}: whole percent, or an amount in minor units.
     */
    public record PromotionInput(String name, DiscountType type, Long value, Scope scope, List<UUID> productIds,
            List<UUID> categoryIds, String startsAt, String endsAt, Long version) {
    }

    public record Ref(UUID id, String name) {
    }

    /** {@code productCount}: active products the promotion covers now (for the panel). */
    public record PromotionView(UUID id, String name, DiscountType type, long value, Scope scope, List<Ref> products,
            List<Ref> categories, Instant startsAt, Instant endsAt, Status status, long productCount, boolean deletable,
            long version) {
    }

    private record Row(UUID id, String name, DiscountType type, long value, Scope scope, Instant startsAt, Instant endsAt,
            Instant now, long version) {

        Status status() {
            return startsAt.isAfter(now) ? Status.SCHEDULED : endsAt.isAfter(now) ? Status.ACTIVE : Status.ENDED;
        }
    }

    private final JdbcTemplate jdbc;
    private final AuditLog auditLog;

    Promotions(JdbcTemplate jdbc, AuditLog auditLog) {
        this.jdbc = jdbc;
        this.auditLog = auditLog;
    }

    @Transactional(readOnly = true)
    public List<PromotionView> list() {
        List<Row> rows = jdbc.query("""
                select q.*, now() as db_now from promotions q where q.tenant_id = ?
                order by case when q.starts_at <= now() and q.ends_at > now() then 0 when q.starts_at > now() then 1 else 2 end,
                         case when q.ends_at <= now() then q.ends_at end desc, q.starts_at, q.id
                limit 300
                """, Promotions::row, TenantContext.requireTenantId());
        return views(rows);
    }

    @Transactional(readOnly = true)
    public PromotionView get(UUID id) {
        return views(List.of(require(id))).getFirst();
    }

    @Transactional
    public PromotionView create(PromotionInput in) {
        UUID tenant = TenantContext.requireTenantId();
        Instant now = dbNow();
        Valid v = validate(in, now, null);
        UUID id = UuidV7.generate();
        jdbc.update("""
                insert into promotions (id, tenant_id, name, discount_type, discount_value, scope, starts_at, ends_at)
                values (?, ?, ?, ?, ?, ?, ?, ?)
                """, id, tenant, v.name, v.type.name(), v.value, v.scope.name(), Timestamp.from(v.startsAt), Timestamp.from(v.endsAt));
        saveTargets(tenant, id, v);
        auditLog.record(AuditEntry.tenant("catalog.promotion.created", tenant, "promotion", id));
        return get(id);
    }

    @Transactional
    public PromotionView update(UUID id, PromotionInput in) {
        UUID tenant = TenantContext.requireTenantId();
        Row current = lock(id);
        if (in.version() != null && in.version() != current.version()) {
            throw new ConflictException("VERSION_CONFLICT", "Promocja została w międzyczasie zmieniona. Odśwież stronę.");
        }
        switch (current.status()) {
            case ENDED -> throw new ConflictException("PROMOTION_ENDED", "Ta promocja już się zakończyła — utwórz nową.");
            case SCHEDULED -> {
                Valid v = validate(in, current.now(), null);
                jdbc.update("""
                        update promotions set name = ?, discount_type = ?, discount_value = ?, scope = ?, starts_at = ?, ends_at = ?,
                               updated_at = now(), version = version + 1 where tenant_id = ? and id = ?
                        """, v.name, v.type.name(), v.value, v.scope.name(), Timestamp.from(v.startsAt), Timestamp.from(v.endsAt), tenant, id);
                jdbc.update("delete from promotion_products where tenant_id = ? and promotion_id = ?", tenant, id);
                jdbc.update("delete from promotion_categories where tenant_id = ? and promotion_id = ?", tenant, id);
                saveTargets(tenant, id, v);
            }
            case ACTIVE -> {
                Valid v = validate(in, current.now(), current.startsAt());
                if (v.type != current.type() || v.value != current.value() || v.scope != current.scope()
                        || !v.productIds.equals(Set.copyOf(targets("promotion_products", "product_id", tenant, id)))
                        || !v.categoryIds.equals(Set.copyOf(targets("promotion_categories", "category_id", tenant, id)))) {
                    throw new ConflictException("PROMOTION_RUNNING",
                            "Trwającej promocji nie można zmienić rabatu ani produktów (ceny już obowiązują). Zakończ ją i utwórz nową.");
                }
                jdbc.update("update promotions set name = ?, ends_at = ?, updated_at = now(), version = version + 1 where tenant_id = ? and id = ?",
                        v.name, Timestamp.from(v.endsAt), tenant, id);
            }
        }
        auditLog.record(AuditEntry.tenant("catalog.promotion.updated", tenant, "promotion", id));
        return get(id);
    }

    /** Ends a running promotion now (prices return at once). */
    @Transactional
    public PromotionView end(UUID id) {
        UUID tenant = TenantContext.requireTenantId();
        Row current = lock(id);
        if (current.status() != Status.ACTIVE) {
            throw new ConflictException("PROMOTION_NOT_ACTIVE", current.status() == Status.SCHEDULED
                    ? "Ta promocja jeszcze się nie zaczęła — możesz ją usunąć." : "Ta promocja już się zakończyła.");
        }
        jdbc.update("update promotions set ends_at = now(), updated_at = now(), version = version + 1 where tenant_id = ? and id = ?", tenant, id);
        auditLog.record(AuditEntry.tenant("catalog.promotion.ended", tenant, "promotion", id));
        return get(id);
    }

    @Transactional
    public void delete(UUID id) {
        UUID tenant = TenantContext.requireTenantId();
        Row current = lock(id);
        if (!deletable(current)) {
            throw new ConflictException("PROMOTION_IN_PRICE_HISTORY", current.status() == Status.ACTIVE
                    ? "Promocja trwa — najpierw ją zakończ."
                    : "Promocję, która już obowiązywała, można usunąć 30 dni po jej końcu — do tego czasu jest potrzebna do ceny Omnibus.");
        }
        jdbc.update("delete from promotions where tenant_id = ? and id = ?", tenant, id);
        auditLog.record(AuditEntry.tenant("catalog.promotion.deleted", tenant, "promotion", id));
    }

    // ---------------------------------------------------------------- validation

    private record Valid(String name, DiscountType type, long value, Scope scope, Set<UUID> productIds, Set<UUID> categoryIds,
            Instant startsAt, Instant endsAt) {
    }

    /** {@code fixedStart}: the start of a running promotion (cannot change). */
    private Valid validate(PromotionInput in, Instant now, Instant fixedStart) {
        if (in == null) throw new BusinessRuleException("INVALID_PROMOTION", "Uzupełnij promocję.");
        String name = in.name() == null ? "" : in.name().strip();
        if (name.isEmpty()) throw new BusinessRuleException("PROMOTION_NAME_REQUIRED", "Podaj nazwę promocji.");
        if (name.length() > 80) throw new BusinessRuleException("PROMOTION_NAME_TOO_LONG", "Nazwa może mieć najwyżej 80 znaków.");
        if (in.type() == null) throw new BusinessRuleException("PROMOTION_TYPE_REQUIRED", "Wybierz rodzaj rabatu.");
        long value = in.value() == null ? 0 : in.value();
        if (in.type() == DiscountType.PERCENT && (value < 1 || value > 90)) {
            throw new BusinessRuleException("INVALID_DISCOUNT", "Rabat procentowy: od 1 do 90%.");
        }
        if (in.type() == DiscountType.AMOUNT && (value < 1 || value > 100_000_000)) {
            throw new BusinessRuleException("INVALID_DISCOUNT", "Podaj kwotę rabatu (od 0,01 zł).");
        }
        if (in.scope() == null) throw new BusinessRuleException("PROMOTION_SCOPE_REQUIRED", "Wybierz, których produktów dotyczy promocja.");
        Set<UUID> products = in.scope() == Scope.PRODUCTS ? ids(in.productIds()) : Set.of();
        Set<UUID> categories = in.scope() == Scope.CATEGORIES ? ids(in.categoryIds()) : Set.of();
        UUID tenant = TenantContext.requireTenantId();
        if (in.scope() == Scope.PRODUCTS) {
            if (products.isEmpty()) throw new BusinessRuleException("PROMOTION_PRODUCTS_REQUIRED", "Wybierz produkty objęte promocją.");
            if (products.size() > MAX_PRODUCTS) {
                throw new BusinessRuleException("TOO_MANY_PRODUCTS", "Promocja może obejmować najwyżej " + MAX_PRODUCTS + " wybranych produktów — wybierz kategorie.");
            }
            Integer found = jdbc.queryForObject("select count(*) from products where tenant_id = ? and id = any(?)", Integer.class,
                    tenant, products.toArray(UUID[]::new));
            if (found == null || found != products.size()) throw new BusinessRuleException("PRODUCT_NOT_FOUND", "Jeden z produktów nie istnieje.");
        }
        if (in.scope() == Scope.CATEGORIES) {
            if (categories.isEmpty()) throw new BusinessRuleException("PROMOTION_CATEGORIES_REQUIRED", "Wybierz kategorie objęte promocją.");
            if (categories.size() > MAX_CATEGORIES) throw new BusinessRuleException("TOO_MANY_CATEGORIES", "Wybierz najwyżej " + MAX_CATEGORIES + " kategorii.");
            Integer found = jdbc.queryForObject("select count(*) from categories where tenant_id = ? and id = any(?)", Integer.class,
                    tenant, categories.toArray(UUID[]::new));
            if (found == null || found != categories.size()) throw new BusinessRuleException("CATEGORY_NOT_FOUND", "Jedna z kategorii nie istnieje.");
        }
        Instant start;
        if (fixedStart != null) {
            start = fixedStart;
        } else {
            Instant typed = warsaw(in.startsAt(), "INVALID_PROMOTION_START", "Podaj datę i godzinę początku promocji.");
            // Prices already shown cannot be rewritten backwards (Omnibus); the current minute counts as "now".
            if (typed == null || !typed.isAfter(now)) {
                if (typed != null && typed.isBefore(now.truncatedTo(ChronoUnit.MINUTES).minusSeconds(60))) {
                    throw new BusinessRuleException("PROMOTION_START_IN_PAST", "Początek promocji już minął — wybierz „Od teraz” albo późniejszą godzinę.");
                }
                start = now;
            } else {
                start = typed;
            }
            if (start.isAfter(now.plus(MAX_AHEAD))) throw new BusinessRuleException("PROMOTION_TOO_FAR", "Promocja może zacząć się najwyżej rok naprzód.");
        }
        Instant end = warsaw(in.endsAt(), "INVALID_PROMOTION_END", "Podaj datę i godzinę końca promocji.");
        if (end == null) throw new BusinessRuleException("PROMOTION_END_REQUIRED", "Podaj, kiedy promocja się kończy.");
        if (!end.isAfter(start) || !end.isAfter(now)) throw new BusinessRuleException("PROMOTION_END_BEFORE_START", "Koniec promocji musi być po jej początku i w przyszłości.");
        if (Duration.between(start, end).compareTo(MAX_LENGTH) > 0) throw new BusinessRuleException("PROMOTION_TOO_LONG", "Promocja może trwać najwyżej rok.");
        return new Valid(name, in.type(), value, in.scope(), products, categories, start, end);
    }

    private static Set<UUID> ids(List<UUID> list) {
        Set<UUID> out = new LinkedHashSet<>();
        if (list != null) list.stream().filter(java.util.Objects::nonNull).forEach(out::add);
        return out;
    }

    private static Instant warsaw(String value, String code, String message) {
        if (value == null || value.isBlank()) return null;
        try {
            return LocalDateTime.parse(value.strip()).atZone(Products.WARSAW).toInstant();
        } catch (DateTimeParseException e) {
            throw new BusinessRuleException(code, message);
        }
    }

    // ---------------------------------------------------------------- persistence

    private void saveTargets(UUID tenant, UUID id, Valid v) {
        for (UUID p : v.productIds) {
            jdbc.update("insert into promotion_products (promotion_id, product_id, tenant_id) values (?, ?, ?)", id, p, tenant);
        }
        for (UUID c : v.categoryIds) {
            jdbc.update("insert into promotion_categories (promotion_id, category_id, tenant_id) values (?, ?, ?)", id, c, tenant);
        }
    }

    private List<UUID> targets(String table, String column, UUID tenant, UUID id) {
        return jdbc.queryForList("select " + column + " from " + table + " where tenant_id = ? and promotion_id = ?", UUID.class, tenant, id);
    }

    private Instant dbNow() {
        return jdbc.queryForObject("select now()", Timestamp.class).toInstant();
    }

    private Row require(UUID id) {
        return jdbc.query("select q.*, now() as db_now from promotions q where q.tenant_id = ? and q.id = ?", Promotions::row,
                TenantContext.requireTenantId(), id).stream().findFirst().orElseThrow(() -> new NotFoundException("Nie znaleziono promocji."));
    }

    private Row lock(UUID id) {
        return jdbc.query("select q.*, now() as db_now from promotions q where q.tenant_id = ? and q.id = ? for update", Promotions::row,
                TenantContext.requireTenantId(), id).stream().findFirst().orElseThrow(() -> new NotFoundException("Nie znaleziono promocji."));
    }

    private static Row row(ResultSet rs, int i) throws SQLException {
        return new Row(rs.getObject("id", UUID.class), rs.getString("name"), DiscountType.valueOf(rs.getString("discount_type")),
                rs.getLong("discount_value"), Scope.valueOf(rs.getString("scope")), rs.getTimestamp("starts_at").toInstant(),
                rs.getTimestamp("ends_at").toInstant(), rs.getTimestamp("db_now").toInstant(), rs.getLong("version"));
    }

    private static boolean deletable(Row r) {
        return r.status() == Status.SCHEDULED || (r.status() == Status.ENDED && r.endsAt().isBefore(r.now().minus(KEEP_AFTER_END)));
    }

    private List<PromotionView> views(List<Row> rows) {
        if (rows.isEmpty()) return List.of();
        UUID tenant = TenantContext.requireTenantId();
        UUID[] ids = rows.stream().map(Row::id).toArray(UUID[]::new);
        Map<UUID, List<Ref>> products = new HashMap<>();
        jdbc.query("""
                select pp.promotion_id, p.id, p.name from promotion_products pp join products p on p.id = pp.product_id
                where pp.tenant_id = ? and pp.promotion_id = any(?) order by lower(p.name)
                """, rs -> {
                    products.computeIfAbsent(rs.getObject(1, UUID.class), k -> new ArrayList<>())
                            .add(new Ref(rs.getObject(2, UUID.class), rs.getString(3)));
                }, tenant, ids);
        Map<UUID, List<Ref>> categories = new HashMap<>();
        jdbc.query("""
                select pc.promotion_id, c.id, c.name from promotion_categories pc join categories c on c.id = pc.category_id
                where pc.tenant_id = ? and pc.promotion_id = any(?) order by c.path
                """, rs -> {
                    categories.computeIfAbsent(rs.getObject(1, UUID.class), k -> new ArrayList<>())
                            .add(new Ref(rs.getObject(2, UUID.class), rs.getString(3)));
                }, tenant, ids);
        Map<UUID, Long> counts = new HashMap<>();
        jdbc.query("""
                select q.id, (select count(*) from products p where p.tenant_id = q.tenant_id and p.status = 'ACTIVE'
                              and promotion_covers(q.id, q.scope, p.id)) from promotions q
                where q.tenant_id = ? and q.id = any(?)
                """, rs -> {
                    counts.put(rs.getObject(1, UUID.class), rs.getLong(2));
                }, tenant, ids);
        return rows.stream().map(r -> new PromotionView(r.id(), r.name(), r.type(), r.value(), r.scope(),
                products.getOrDefault(r.id(), List.of()), categories.getOrDefault(r.id(), List.of()), r.startsAt(), r.endsAt(),
                r.status(), counts.getOrDefault(r.id(), 0L), deletable(r), r.version())).toList();
    }
}
