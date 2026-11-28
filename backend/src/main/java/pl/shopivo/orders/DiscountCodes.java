package pl.shopivo.orders;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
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

/**
 * Discount codes a customer types at checkout. Four kinds, as merchants know them: off products, off the order,
 * "buy X, get Y" and free delivery. The discount is computed here, on the server, from catalogue prices (timed
 * promotions included); the browser only sends the code.
 */
@Service
public class DiscountCodes {

    public enum Kind { PRODUCTS, ORDER, BUY_X_GET_Y, FREE_SHIPPING }

    public enum ValueType { PERCENT, AMOUNT }

    public enum Scope { ALL, PRODUCTS, CATEGORIES }

    public enum Status { ACTIVE, SCHEDULED, EXPIRED, USED_UP, DISABLED }

    static final Pattern CODE = Pattern.compile("^[A-Z0-9][A-Z0-9_-]{2,39}$");
    static final ZoneId WARSAW = ZoneId.of("Europe/Warsaw");
    private static final DateTimeFormatter LABEL = DateTimeFormatter.ofPattern("d MMMM yyyy, HH:mm", Locale.forLanguageTag("pl-PL")).withZone(WARSAW);

    /**
     * {@code startsAt}/{@code endsAt}: Polish local time "YYYY-MM-DDTHH:mm" or empty (no limit). {@code value}: whole
     * percent or minor units (ignored for free delivery).
     */
    public record DiscountCodeInput(String code, Kind kind, ValueType valueType, Long value, Scope scope, List<UUID> productIds,
            List<UUID> categoryIds, Integer buyQuantity, Integer getQuantity, boolean excludeSale, Long minSubtotalMinor, String startsAt,
            String endsAt, Integer usageLimit, boolean oncePerCustomer, boolean active, Long version) {
    }

    public record Ref(UUID id, String name) {
    }

    public record DiscountCodeView(UUID id, String code, Kind kind, ValueType valueType, long value, Scope scope, List<Ref> products,
            List<Ref> categories, Integer buyQuantity, Integer getQuantity, boolean excludeSale, Long minSubtotalMinor, Instant startsAt,
            Instant endsAt, Integer usageLimit, boolean oncePerCustomer, int usedCount, boolean active, Status status, long version) {
    }

    /** A cart line as the discount sees it: gross prices, and whether the product is already reduced. */
    record Line(UUID variantId, UUID productId, int quantity, long unitMinor, boolean onSale) {
        long total() {
            return unitMinor * quantity;
        }
    }

    /**
     * The outcome for a cart: the discount per variant (sums to {@code discountMinor}), free delivery, a label for the
     * customer — or the reason the code does not apply now ({@code problem}).
     */
    record Result(UUID codeId, String code, long discountMinor, boolean freeShipping, Map<UUID, Long> perVariant, String label, String problem) {
        boolean ok() {
            return problem == null;
        }
    }

    private record Row(UUID id, String code, Kind kind, ValueType valueType, long value, Scope scope, Integer buy, Integer get,
            boolean excludeSale, Long minSubtotal, Instant startsAt, Instant endsAt, Integer usageLimit, boolean oncePerCustomer,
            int usedCount, boolean active, Instant now, long version) {

        Status status() {
            if (!active) return Status.DISABLED;
            if (endsAt != null && !endsAt.isAfter(now)) return Status.EXPIRED;
            if (usageLimit != null && usedCount >= usageLimit) return Status.USED_UP;
            if (startsAt != null && startsAt.isAfter(now)) return Status.SCHEDULED;
            return Status.ACTIVE;
        }
    }

    private final JdbcTemplate jdbc;
    private final AuditLog auditLog;

    DiscountCodes(JdbcTemplate jdbc, AuditLog auditLog) {
        this.jdbc = jdbc;
        this.auditLog = auditLog;
    }

    // ---------------------------------------------------------------- panel

    @Transactional(readOnly = true)
    public List<DiscountCodeView> list() {
        return views(jdbc.query("select d.*, now() as db_now from discount_codes d where d.tenant_id = ? order by d.created_at desc limit 500",
                DiscountCodes::row, TenantContext.requireTenantId()));
    }

    @Transactional(readOnly = true)
    public DiscountCodeView get(UUID id) {
        return views(List.of(require(id, false))).getFirst();
    }

    @Transactional
    public DiscountCodeView create(DiscountCodeInput in) {
        UUID tenant = TenantContext.requireTenantId();
        Valid v = validate(in);
        UUID id = UuidV7.generate();
        try {
            jdbc.update("""
                    insert into discount_codes (id, tenant_id, code, kind, value_type, value, scope, buy_quantity, get_quantity, exclude_sale,
                        min_subtotal_minor, starts_at, ends_at, usage_limit, once_per_customer, active)
                    values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """, id, tenant, v.code, v.kind.name(), v.valueType == null ? null : v.valueType.name(), v.value, v.scope.name(), v.buy, v.get,
                    v.excludeSale, v.minSubtotal, ts(v.startsAt), ts(v.endsAt), v.usageLimit, v.oncePerCustomer, v.active);
        } catch (DuplicateKeyException e) {
            throw new ConflictException("DISCOUNT_CODE_EXISTS", "Kod " + v.code + " już istnieje w sklepie.");
        }
        saveTargets(tenant, id, v);
        auditLog.record(AuditEntry.tenant("orders.discount_code.created", tenant, "discount_code", id));
        return get(id);
    }

    @Transactional
    public DiscountCodeView update(UUID id, DiscountCodeInput in) {
        UUID tenant = TenantContext.requireTenantId();
        Row current = require(id, true);
        if (in.version() != null && in.version() != current.version()) {
            throw new ConflictException("VERSION_CONFLICT", "Kod został w międzyczasie zmieniony. Odśwież stronę.");
        }
        Valid v = validate(in);
        try {
            jdbc.update("""
                    update discount_codes set code = ?, kind = ?, value_type = ?, value = ?, scope = ?, buy_quantity = ?, get_quantity = ?,
                        exclude_sale = ?, min_subtotal_minor = ?, starts_at = ?, ends_at = ?, usage_limit = ?, once_per_customer = ?, active = ?,
                        updated_at = now(), version = version + 1
                    where tenant_id = ? and id = ?
                    """, v.code, v.kind.name(), v.valueType == null ? null : v.valueType.name(), v.value, v.scope.name(), v.buy, v.get,
                    v.excludeSale, v.minSubtotal, ts(v.startsAt), ts(v.endsAt), v.usageLimit, v.oncePerCustomer, v.active, tenant, id);
        } catch (DuplicateKeyException e) {
            throw new ConflictException("DISCOUNT_CODE_EXISTS", "Kod " + v.code + " już istnieje w sklepie.");
        }
        jdbc.update("delete from discount_code_products where tenant_id = ? and discount_code_id = ?", tenant, id);
        jdbc.update("delete from discount_code_categories where tenant_id = ? and discount_code_id = ?", tenant, id);
        saveTargets(tenant, id, v);
        auditLog.record(AuditEntry.tenant("orders.discount_code.updated", tenant, "discount_code", id));
        return get(id);
    }

    /** Orders keep the code's text and amount; carts that hold it simply lose it. */
    @Transactional
    public void delete(UUID id) {
        UUID tenant = TenantContext.requireTenantId();
        require(id, true);
        jdbc.update("delete from discount_codes where tenant_id = ? and id = ?", tenant, id);
        auditLog.record(AuditEntry.tenant("orders.discount_code.deleted", tenant, "discount_code", id));
    }

    // ---------------------------------------------------------------- checkout

    /** The code's id for what the customer typed (case and spaces do not matter); null when there is none. */
    UUID find(String typed) {
        String code = normalize(typed);
        if (code == null) return null;
        return jdbc.query("select id from discount_codes where tenant_id = ? and code = ?", (rs, i) -> rs.getObject(1, UUID.class),
                TenantContext.requireTenantId(), code).stream().findFirst().orElse(null);
    }

    /** {@code email}: checks "once per customer" when known (at checkout). */
    Result evaluate(UUID codeId, List<Line> lines, String email) {
        Row c = jdbc.query("select d.*, now() as db_now from discount_codes d where d.tenant_id = ? and d.id = ?", DiscountCodes::row,
                TenantContext.requireTenantId(), codeId).stream().findFirst().orElse(null);
        if (c == null) return new Result(codeId, null, 0, false, Map.of(), null, "Ten kod nie jest już dostępny.");
        String label = label(c);
        java.util.function.Function<String, Result> fail = p -> new Result(c.id(), c.code(), 0, false, Map.of(), label, p);
        switch (c.status()) {
            case DISABLED -> { return fail.apply("Kod " + c.code() + " jest nieaktywny."); }
            case EXPIRED -> { return fail.apply("Kod " + c.code() + " wygasł."); }
            case USED_UP -> { return fail.apply("Kod " + c.code() + " został już wykorzystany."); }
            case SCHEDULED -> { return fail.apply("Kod " + c.code() + " zadziała od " + LABEL.format(c.startsAt()) + "."); }
            case ACTIVE -> { }
        }
        long subtotal = lines.stream().mapToLong(Line::total).sum();
        if (c.minSubtotal() != null && subtotal < c.minSubtotal()) {
            return fail.apply("Kod " + c.code() + " działa przy zamówieniu od " + money(c.minSubtotal()) + " — brakuje " + money(c.minSubtotal() - subtotal) + ".");
        }
        if (c.oncePerCustomer() && email != null && Boolean.TRUE.equals(jdbc.queryForObject("""
                select exists(select 1 from orders where tenant_id = ? and discount_code_id = ? and lower(email) = lower(?) and status <> 'CANCELED')
                """, Boolean.class, TenantContext.requireTenantId(), c.id(), email))) {
            return fail.apply("Kod " + c.code() + " można użyć tylko raz — na ten adres e-mail został już wykorzystany.");
        }
        if (c.kind() == Kind.FREE_SHIPPING) return new Result(c.id(), c.code(), 0, true, Map.of(), label, null);

        Set<UUID> covered = covered(c, lines.stream().map(Line::productId).distinct().toList());
        List<Line> eligible = lines.stream().filter(l -> covered.contains(l.productId()) && !(c.excludeSale() && l.onSale())).toList();
        Map<UUID, Long> per = new LinkedHashMap<>();
        switch (c.kind()) {
            case PRODUCTS -> {
                for (Line l : eligible) {
                    long d = c.valueType() == ValueType.PERCENT ? Math.round(l.total() * c.value() / 100.0) : Math.min(c.value(), l.unitMinor()) * l.quantity();
                    if (d > 0) per.merge(l.variantId(), d, Long::sum);
                }
            }
            case ORDER -> {
                long base = eligible.stream().mapToLong(Line::total).sum();
                long d = c.valueType() == ValueType.PERCENT ? Math.round(base * c.value() / 100.0) : Math.min(c.value(), base);
                spread(d, eligible, per);
            }
            case BUY_X_GET_Y -> {
                List<long[]> units = new ArrayList<>(); // {unit price, index of line}
                for (int i = 0; i < eligible.size(); i++) {
                    for (int q = 0; q < eligible.get(i).quantity(); q++) units.add(new long[] {eligible.get(i).unitMinor(), i});
                }
                units.sort(Comparator.comparingLong((long[] u) -> u[0]).reversed());
                int group = c.buy() + c.get();
                int free = units.size() / group * c.get();
                if (free == 0) {
                    int missing = group - units.size() % group;
                    return fail.apply(eligible.isEmpty() ? "Kod " + c.code() + " nie obejmuje produktów w koszyku."
                            : "Dodaj jeszcze " + missing + " szt. produktów objętych kodem " + c.code() + ", aby z niego skorzystać.");
                }
                for (int k = units.size() - free; k < units.size(); k++) {
                    long[] u = units.get(k);
                    per.merge(eligible.get((int) u[1]).variantId(), Math.round(u[0] * c.value() / 100.0), Long::sum);
                }
            }
            case FREE_SHIPPING -> { }
        }
        long total = per.values().stream().mapToLong(Long::longValue).sum();
        if (total <= 0) {
            return fail.apply(c.excludeSale() && !lines.isEmpty() && eligible.isEmpty() && !covered.isEmpty()
                    ? "Kod " + c.code() + " nie obejmuje produktów już przecenionych."
                    : "Kod " + c.code() + " nie obejmuje produktów w koszyku.");
        }
        return new Result(c.id(), c.code(), total, false, per, label, null);
    }

    /** Counts a use when an order is placed; refuses when the limit was reached meanwhile. */
    void use(UUID codeId) {
        int n = jdbc.update("""
                update discount_codes set used_count = used_count + 1
                where tenant_id = ? and id = ? and (usage_limit is null or used_count < usage_limit)
                """, TenantContext.requireTenantId(), codeId);
        if (n == 0) throw new ConflictException("DISCOUNT_CODE_INVALID", "Kod został już wykorzystany. Usuń go i złóż zamówienie ponownie.");
    }

    /** Spreads an order discount over lines in proportion to their value (VAT is then computed per line). */
    private static void spread(long discount, List<Line> lines, Map<UUID, Long> per) {
        long base = lines.stream().mapToLong(Line::total).sum();
        if (discount <= 0 || base <= 0) return;
        long given = 0;
        Line largest = null;
        for (Line l : lines) {
            long share = discount * l.total() / base;
            if (share > 0) per.merge(l.variantId(), share, Long::sum);
            given += share;
            if (largest == null || l.total() > largest.total()) largest = l;
        }
        if (discount > given) per.merge(largest.variantId(), discount - given, Long::sum);
    }

    private Set<UUID> covered(Row c, List<UUID> productIds) {
        if (productIds.isEmpty()) return Set.of();
        if (c.scope() == Scope.ALL) return new HashSet<>(productIds);
        UUID tenant = TenantContext.requireTenantId();
        String sql = c.scope() == Scope.PRODUCTS
                ? "select product_id from discount_code_products where tenant_id = ? and discount_code_id = ? and product_id = any(?)"
                : """
                  select distinct x.product_id from discount_code_categories dc
                  join categories c on c.id = dc.category_id
                  join categories c2 on c2.tenant_id = dc.tenant_id and c2.path like c.path || '%'
                  join product_categories x on x.category_id = c2.id
                  where dc.tenant_id = ? and dc.discount_code_id = ? and x.product_id = any(?)
                  """;
        return new HashSet<>(jdbc.queryForList(sql, UUID.class, tenant, c.id(), productIds.toArray(UUID[]::new)));
    }

    /** What the customer reads next to the code, e.g. "−10% na zamówienie", "Kup 2, trzeci gratis". */
    static String label(Kind kind, ValueType type, long value, Integer buy, Integer get) {
        String v = type == ValueType.PERCENT ? "−" + value + "%" : "−" + money(value);
        return switch (kind) {
            case PRODUCTS -> v + (type == ValueType.AMOUNT ? " na każdy produkt" : " na produkty");
            case ORDER -> v + " na zamówienie";
            case BUY_X_GET_Y -> "Kup " + buy + ", " + (get == 1 ? "kolejny" : "kolejne " + get) + (value == 100 ? " gratis" : " " + value + "% taniej");
            case FREE_SHIPPING -> "Darmowa dostawa";
        };
    }

    private static String label(Row c) {
        return label(c.kind(), c.valueType(), c.value(), c.buy(), c.get());
    }

    static String money(long minor) {
        String s = String.format(Locale.ROOT, "%d,%02d", minor / 100, minor % 100);
        return (s.endsWith(",00") ? s.substring(0, s.length() - 3) : s) + " zł";
    }

    static String normalize(String typed) {
        if (typed == null) return null;
        String code = typed.strip().toUpperCase(Locale.ROOT).replace(' ', '-');
        return code.isEmpty() || code.length() > 40 ? null : code;
    }

    // ---------------------------------------------------------------- validation

    private record Valid(String code, Kind kind, ValueType valueType, long value, Scope scope, Set<UUID> productIds, Set<UUID> categoryIds,
            Integer buy, Integer get, boolean excludeSale, Long minSubtotal, Instant startsAt, Instant endsAt, Integer usageLimit,
            boolean oncePerCustomer, boolean active) {
    }

    private Valid validate(DiscountCodeInput in) {
        if (in == null) throw new BusinessRuleException("INVALID_DISCOUNT_CODE", "Uzupełnij kod rabatowy.");
        String code = normalize(in.code());
        if (code == null || !CODE.matcher(code).matches()) {
            throw new BusinessRuleException("INVALID_CODE", "Kod: 3–40 znaków — litery A–Z, cyfry, myślnik lub podkreślenie.");
        }
        Kind kind = in.kind();
        if (kind == null) throw new BusinessRuleException("DISCOUNT_KIND_REQUIRED", "Wybierz rodzaj rabatu.");
        ValueType type = switch (kind) {
            case FREE_SHIPPING -> null;
            case BUY_X_GET_Y -> ValueType.PERCENT;
            default -> in.valueType();
        };
        long value = kind == Kind.FREE_SHIPPING ? 0 : in.value() == null ? 0 : in.value();
        if (kind == Kind.PRODUCTS || kind == Kind.ORDER) {
            if (type == null) throw new BusinessRuleException("DISCOUNT_TYPE_REQUIRED", "Wybierz: procent czy kwota.");
            if (type == ValueType.PERCENT && (value < 1 || value > 100)) throw new BusinessRuleException("INVALID_DISCOUNT", "Rabat procentowy: od 1 do 100%.");
            if (type == ValueType.AMOUNT && (value < 1 || value > 100_000_000)) throw new BusinessRuleException("INVALID_DISCOUNT", "Podaj kwotę rabatu (od 0,01 zł).");
        }
        Integer buy = null, get = null;
        if (kind == Kind.BUY_X_GET_Y) {
            buy = in.buyQuantity();
            get = in.getQuantity();
            if (buy == null || buy < 1 || buy > 50 || get == null || get < 1 || get > 50) {
                throw new BusinessRuleException("INVALID_QUANTITIES", "Podaj, ile sztuk klient kupuje (1–50) i ile dostaje (1–50).");
            }
            if (value < 1 || value > 100) throw new BusinessRuleException("INVALID_DISCOUNT", "Rabat na odbierane sztuki: od 1 do 100% (100% = gratis).");
        }
        Scope scope = kind == Kind.PRODUCTS || kind == Kind.BUY_X_GET_Y ? (in.scope() == null ? Scope.ALL : in.scope()) : Scope.ALL;
        UUID tenant = TenantContext.requireTenantId();
        Set<UUID> products = scope == Scope.PRODUCTS ? ids(in.productIds()) : Set.of();
        Set<UUID> categories = scope == Scope.CATEGORIES ? ids(in.categoryIds()) : Set.of();
        if (scope == Scope.PRODUCTS) {
            if (products.isEmpty() || products.size() > 500) throw new BusinessRuleException("DISCOUNT_PRODUCTS_REQUIRED", "Wybierz od 1 do 500 produktów.");
            Integer found = jdbc.queryForObject("select count(*) from products where tenant_id = ? and id = any(?)", Integer.class, tenant, products.toArray(UUID[]::new));
            if (found == null || found != products.size()) throw new BusinessRuleException("PRODUCT_NOT_FOUND", "Jeden z produktów nie istnieje.");
        }
        if (scope == Scope.CATEGORIES) {
            if (categories.isEmpty() || categories.size() > 100) throw new BusinessRuleException("DISCOUNT_CATEGORIES_REQUIRED", "Wybierz od 1 do 100 kategorii.");
            Integer found = jdbc.queryForObject("select count(*) from categories where tenant_id = ? and id = any(?)", Integer.class, tenant, categories.toArray(UUID[]::new));
            if (found == null || found != categories.size()) throw new BusinessRuleException("CATEGORY_NOT_FOUND", "Jedna z kategorii nie istnieje.");
        }
        Long min = in.minSubtotalMinor();
        if (min != null && (min < 1 || min > 100_000_000)) throw new BusinessRuleException("INVALID_MIN_SUBTOTAL", "Minimalna wartość zamówienia: od 0,01 zł.");
        Instant start = warsaw(in.startsAt(), "Początek");
        Instant end = warsaw(in.endsAt(), "Koniec");
        if (start != null && end != null && !end.isAfter(start)) throw new BusinessRuleException("INVALID_WINDOW", "Koniec ważności musi być po początku.");
        Integer limit = in.usageLimit();
        if (limit != null && (limit < 1 || limit > 1_000_000)) throw new BusinessRuleException("INVALID_USAGE_LIMIT", "Limit użyć: od 1.");
        return new Valid(code, kind, type, value, scope, products, categories, buy, get, kind != Kind.FREE_SHIPPING && in.excludeSale(), min,
                start, end, limit, in.oncePerCustomer(), in.active());
    }

    private static Instant warsaw(String value, String what) {
        if (value == null || value.isBlank()) return null;
        try {
            return LocalDateTime.parse(value.strip()).atZone(WARSAW).toInstant();
        } catch (DateTimeParseException e) {
            throw new BusinessRuleException("INVALID_DATE", what + " ważności: podaj datę i godzinę.");
        }
    }

    private static Set<UUID> ids(List<UUID> list) {
        Set<UUID> out = new LinkedHashSet<>();
        if (list != null) list.stream().filter(java.util.Objects::nonNull).forEach(out::add);
        return out;
    }

    private static Timestamp ts(Instant i) {
        return i == null ? null : Timestamp.from(i);
    }

    // ---------------------------------------------------------------- persistence

    private void saveTargets(UUID tenant, UUID id, Valid v) {
        for (UUID p : v.productIds) {
            jdbc.update("insert into discount_code_products (discount_code_id, product_id, tenant_id) values (?, ?, ?)", id, p, tenant);
        }
        for (UUID c : v.categoryIds) {
            jdbc.update("insert into discount_code_categories (discount_code_id, category_id, tenant_id) values (?, ?, ?)", id, c, tenant);
        }
    }

    private Row require(UUID id, boolean lock) {
        return jdbc.query("select d.*, now() as db_now from discount_codes d where d.tenant_id = ? and d.id = ?" + (lock ? " for update" : ""),
                DiscountCodes::row, TenantContext.requireTenantId(), id).stream().findFirst()
                .orElseThrow(() -> new NotFoundException("Nie znaleziono kodu rabatowego."));
    }

    private static Row row(ResultSet rs, int i) throws SQLException {
        Timestamp s = rs.getTimestamp("starts_at"), e = rs.getTimestamp("ends_at");
        return new Row(rs.getObject("id", UUID.class), rs.getString("code"), Kind.valueOf(rs.getString("kind")),
                rs.getString("value_type") == null ? null : ValueType.valueOf(rs.getString("value_type")), rs.getLong("value"),
                Scope.valueOf(rs.getString("scope")), (Integer) rs.getObject("buy_quantity"), (Integer) rs.getObject("get_quantity"),
                rs.getBoolean("exclude_sale"), rs.getObject("min_subtotal_minor") == null ? null : rs.getLong("min_subtotal_minor"),
                s == null ? null : s.toInstant(), e == null ? null : e.toInstant(), (Integer) rs.getObject("usage_limit"),
                rs.getBoolean("once_per_customer"), rs.getInt("used_count"), rs.getBoolean("active"), rs.getTimestamp("db_now").toInstant(),
                rs.getLong("version"));
    }

    private List<DiscountCodeView> views(List<Row> rows) {
        if (rows.isEmpty()) return List.of();
        UUID tenant = TenantContext.requireTenantId();
        UUID[] ids = rows.stream().map(Row::id).toArray(UUID[]::new);
        Map<UUID, List<Ref>> products = new HashMap<>();
        jdbc.query("""
                select x.discount_code_id, p.id, p.name from discount_code_products x join products p on p.id = x.product_id
                where x.tenant_id = ? and x.discount_code_id = any(?) order by lower(p.name)
                """, rs -> {
                    products.computeIfAbsent(rs.getObject(1, UUID.class), k -> new ArrayList<>()).add(new Ref(rs.getObject(2, UUID.class), rs.getString(3)));
                }, tenant, ids);
        Map<UUID, List<Ref>> categories = new HashMap<>();
        jdbc.query("""
                select x.discount_code_id, c.id, c.name from discount_code_categories x join categories c on c.id = x.category_id
                where x.tenant_id = ? and x.discount_code_id = any(?) order by c.path
                """, rs -> {
                    categories.computeIfAbsent(rs.getObject(1, UUID.class), k -> new ArrayList<>()).add(new Ref(rs.getObject(2, UUID.class), rs.getString(3)));
                }, tenant, ids);
        return rows.stream().map(r -> new DiscountCodeView(r.id(), r.code(), r.kind(), r.valueType(), r.value(), r.scope(),
                products.getOrDefault(r.id(), List.of()), categories.getOrDefault(r.id(), List.of()), r.buy(), r.get(), r.excludeSale(),
                r.minSubtotal(), r.startsAt(), r.endsAt(), r.usageLimit(), r.oncePerCustomer(), r.usedCount(), r.active(), r.status(), r.version())).toList();
    }
}
