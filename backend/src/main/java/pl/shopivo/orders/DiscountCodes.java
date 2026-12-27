package pl.shopivo.orders;

import pl.shopivo.shared.plan.PlanFeature;
import pl.shopivo.shared.plan.PlanFeatures;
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
 * Discounts of a store, as merchants know them: off products, off the order, "buy X, get Y" and free delivery. Each is
 * either a code the customer types at checkout or an automatic discount that applies to every cart that qualifies.
 * The discount is computed here, on the server, from catalogue prices (timed promotions included); the browser only
 * sends the code. A cart gets one discount: the typed code, or else the automatic discount that gives the most.
 */
@Service
public class DiscountCodes {

    public enum Kind { PRODUCTS, ORDER, BUY_X_GET_Y, FREE_SHIPPING }

    public enum Method { CODE, AUTOMATIC }

    public enum ValueType { PERCENT, AMOUNT }

    public enum Scope { ALL, PRODUCTS, CATEGORIES }

    public enum Status { ACTIVE, SCHEDULED, EXPIRED, USED_UP, DISABLED }

    static final Pattern CODE = Pattern.compile("^[A-Z0-9][A-Z0-9_-]{2,39}$");
    static final ZoneId WARSAW = ZoneId.of("Europe/Warsaw");
    private static final DateTimeFormatter LABEL = DateTimeFormatter.ofPattern("d MMMM yyyy, HH:mm", Locale.forLanguageTag("pl-PL")).withZone(WARSAW);

    /**
     * {@code startsAt}/{@code endsAt}: Polish local time "YYYY-MM-DDTHH:mm" or empty (no limit). {@code value}: whole
     * percent or minor units (ignored for free delivery). Buy X get Y: {@code scope}/{@code productIds}/{@code categoryIds}
     * are the "buy" items, {@code getScope}/{@code getProductIds}/{@code getCategoryIds} the discounted ones; the
     * condition is {@code buyQuantity} items or {@code buyAmountMinor} worth of "buy" items.
     */
    public record DiscountCodeInput(Method method, String code, String title, Kind kind, ValueType valueType, Long value, Scope scope,
            List<UUID> productIds, List<UUID> categoryIds, Integer buyQuantity, Long buyAmountMinor, Integer getQuantity, Scope getScope,
            List<UUID> getProductIds, List<UUID> getCategoryIds, Integer maxPerOrder, boolean excludeSale, Long minSubtotalMinor,
            Integer minQuantity, Long freeShippingMaxMinor, String startsAt, String endsAt, Integer usageLimit, boolean oncePerCustomer,
            boolean active, Long version) {
    }

    public record Ref(UUID id, String name) {
    }

    public record DiscountCodeView(UUID id, Method method, String code, String title, Kind kind, ValueType valueType, long value, Scope scope,
            List<Ref> products, List<Ref> categories, Integer buyQuantity, Long buyAmountMinor, Integer getQuantity, Scope getScope,
            List<Ref> getProducts, List<Ref> getCategories, Integer maxPerOrder, boolean excludeSale, Long minSubtotalMinor, Integer minQuantity,
            Long freeShippingMaxMinor, Instant startsAt, Instant endsAt, Integer usageLimit, boolean oncePerCustomer, int usedCount,
            boolean active, Status status, String label, long version, boolean uniqueOnly, int uniqueTotal, int uniqueUsed) {
    }

    /** A cart line as the discount sees it: gross prices, and whether the product is already reduced. */
    record Line(UUID variantId, UUID productId, int quantity, long unitMinor, boolean onSale) {
        long total() {
            return unitMinor * quantity;
        }
    }

    /**
     * The outcome for a cart: the discount per variant (sums to {@code discountMinor}), free delivery (for rates up to
     * {@code freeShippingMaxMinor}, null = any), a name and a label for the customer — or the reason the discount does
     * not apply now ({@code problem}). {@code code} is null for an automatic discount ({@code name} is its title).
     */
    record Result(UUID codeId, String code, String name, long discountMinor, boolean freeShipping, Long freeShippingMaxMinor,
            Map<UUID, Long> perVariant, String label, String problem) {
        boolean ok() {
            return problem == null;
        }

        boolean automatic() {
            return code == null;
        }

        /** Free delivery for this shipping price? */
        boolean freeFor(long shippingMinor) {
            return freeShipping && (freeShippingMaxMinor == null || shippingMinor <= freeShippingMaxMinor);
        }
    }

    private record Row(UUID id, Method method, String code, String title, Kind kind, ValueType valueType, long value, Scope scope,
            Integer buy, Long buyAmount, Integer get, Scope getScope, Integer maxPerOrder, boolean excludeSale, Long minSubtotal,
            Integer minQuantity, Long freeShippingMax, Instant startsAt, Instant endsAt, Integer usageLimit, boolean oncePerCustomer,
            int usedCount, boolean active, Instant now, long version, String issuedTo, boolean uniqueOnly) {

        /** The same discount as one of its single-use codes (the customer sees and uses that code). */
        Row withCode(String c) {
            return new Row(id, method, c, title, kind, valueType, value, scope, buy, buyAmount, get, getScope, maxPerOrder, excludeSale,
                    minSubtotal, minQuantity, freeShippingMax, startsAt, endsAt, usageLimit, oncePerCustomer, usedCount, active, now, version,
                    issuedTo, uniqueOnly);
        }

        Status status() {
            if (!active) return Status.DISABLED;
            if (endsAt != null && !endsAt.isAfter(now)) return Status.EXPIRED;
            if (usageLimit != null && usedCount >= usageLimit) return Status.USED_UP;
            if (startsAt != null && startsAt.isAfter(now)) return Status.SCHEDULED;
            return Status.ACTIVE;
        }

        /** How the customer sees it: the code, or the automatic discount's title. */
        String name() {
            return method == Method.CODE ? code : title;
        }
    }

    private final JdbcTemplate jdbc;
    private final AuditLog auditLog;
    private final PlanFeatures plan;
    private final pl.shopivo.stores.StoreCurrencies currencies;

    DiscountCodes(JdbcTemplate jdbc, AuditLog auditLog, PlanFeatures plan, pl.shopivo.stores.StoreCurrencies currencies) {
        this.currencies = currencies;
        this.jdbc = jdbc;
        this.auditLog = auditLog;
        this.plan = plan;
    }

    /** Discount codes and automatic discounts work only while the plan includes the marketing tools. */
    boolean inPlan() {
        return plan.enabled(TenantContext.requireTenantId(), PlanFeature.MARKETING_TOOLS);
    }

    // ---------------------------------------------------------------- panel

    @Transactional(readOnly = true)
    public List<DiscountCodeView> list() {
        return views(jdbc.query("select d.*, now() as db_now from discount_codes d where d.tenant_id = ? and d.issued_by is null order by d.created_at desc limit 500",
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
        requireFreeCode(v.code);
        UUID id = UuidV7.generate();
        try {
            jdbc.update("""
                    insert into discount_codes (id, tenant_id, method, code, title, kind, value_type, value, scope, buy_quantity, buy_amount_minor,
                        get_quantity, get_scope, max_per_order, exclude_sale, min_subtotal_minor, min_quantity, free_shipping_max_minor,
                        starts_at, ends_at, usage_limit, once_per_customer, active)
                    values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """, id, tenant, v.method.name(), v.code, v.title, v.kind.name(), v.valueType == null ? null : v.valueType.name(), v.value,
                    v.scope.name(), v.buy, v.buyAmount, v.get, v.getScope.name(), v.maxPerOrder, v.excludeSale, v.minSubtotal, v.minQuantity,
                    v.freeShippingMax, ts(v.startsAt), ts(v.endsAt), v.usageLimit, v.oncePerCustomer, v.active);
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
            throw new ConflictException("VERSION_CONFLICT", "Rabat został w międzyczasie zmieniony. Odśwież stronę.");
        }
        Valid v = validate(in);
        requireFreeCode(v.code);
        try {
            jdbc.update("""
                    update discount_codes set method = ?, code = ?, title = ?, kind = ?, value_type = ?, value = ?, scope = ?, buy_quantity = ?,
                        buy_amount_minor = ?, get_quantity = ?, get_scope = ?, max_per_order = ?, exclude_sale = ?, min_subtotal_minor = ?,
                        min_quantity = ?, free_shipping_max_minor = ?, starts_at = ?, ends_at = ?, usage_limit = ?, once_per_customer = ?,
                        active = ?, updated_at = now(), version = version + 1
                    where tenant_id = ? and id = ?
                    """, v.method.name(), v.code, v.title, v.kind.name(), v.valueType == null ? null : v.valueType.name(), v.value, v.scope.name(),
                    v.buy, v.buyAmount, v.get, v.getScope.name(), v.maxPerOrder, v.excludeSale, v.minSubtotal, v.minQuantity, v.freeShippingMax,
                    ts(v.startsAt), ts(v.endsAt), v.usageLimit, v.oncePerCustomer, v.active, tenant, id);
        } catch (DuplicateKeyException e) {
            throw new ConflictException("DISCOUNT_CODE_EXISTS", "Kod " + v.code + " już istnieje w sklepie.");
        }
        for (String table : List.of("discount_code_products", "discount_code_categories", "discount_code_get_products", "discount_code_get_categories")) {
            jdbc.update("delete from " + table + " where tenant_id = ? and discount_code_id = ?", tenant, id);
        }
        saveTargets(tenant, id, v);
        auditLog.record(AuditEntry.tenant("orders.discount_code.updated", tenant, "discount_code", id));
        return get(id);
    }

    /** Orders keep the discount's name and amount; carts that hold it simply lose it. */
    @Transactional
    public void delete(UUID id) {
        UUID tenant = TenantContext.requireTenantId();
        require(id, true);
        jdbc.update("delete from discount_codes where tenant_id = ? and id = ?", tenant, id);
        auditLog.record(AuditEntry.tenant("orders.discount_code.deleted", tenant, "discount_code", id));
    }

    /** A discount's code must not be one of the store's single-use codes. */
    private void requireFreeCode(String code) {
        if (code == null) return;
        if (Boolean.TRUE.equals(jdbc.queryForObject("select exists(select 1 from discount_unique_codes where tenant_id = ? and code = ?)",
                Boolean.class, TenantContext.requireTenantId(), code))) {
            throw new ConflictException("DISCOUNT_CODE_EXISTS", "Kod " + code + " już istnieje w sklepie.");
        }
    }

    // ---------------------------------------------------------------- single-use codes

    /** A single-use code of a discount: when and by which order it was used (null = not yet). */
    public record UniqueCode(UUID id, String code, Instant createdAt, Instant usedAt, UUID orderId, Long orderNumber) {
    }

    /** {@code uniqueOnly}: the discount's own code is not accepted, only these codes. */
    public record UniqueCodes(boolean uniqueOnly, int total, int used, List<UniqueCode> codes) {
    }

    /** {@code count} new codes "PREFIX-XXXXXXXX" (prefix optional); {@code uniqueOnly} switches the shared code off/on. */
    public record GenerateUniqueInput(Integer count, String prefix, Boolean uniqueOnly) {
    }

    static final int MAX_BATCH = 1000;
    static final int MAX_UNIQUE = 10_000;
    private static final Pattern PREFIX = Pattern.compile("^[A-Z0-9][A-Z0-9_-]{0,19}$");

    @Transactional(readOnly = true)
    public UniqueCodes uniqueCodes(UUID id) {
        UUID tenant = TenantContext.requireTenantId();
        Row d = require(id, false);
        List<UniqueCode> list = jdbc.query("""
                select u.id, u.code, u.created_at, u.used_at, u.order_id, o.number from discount_unique_codes u
                left join orders o on o.id = u.order_id and o.tenant_id = u.tenant_id
                where u.tenant_id = ? and u.discount_code_id = ? order by u.created_at, u.code
                """, (rs, i) -> {
            Timestamp used = rs.getTimestamp(4);
            return new UniqueCode(rs.getObject(1, UUID.class), rs.getString(2), rs.getTimestamp(3).toInstant(), used == null ? null : used.toInstant(),
                    rs.getObject(5, UUID.class), rs.getObject(6) == null ? null : rs.getLong(6));
        }, tenant, id);
        return new UniqueCodes(d.uniqueOnly(), list.size(), (int) list.stream().filter(u -> u.usedAt() != null).count(), list);
    }

    @Transactional
    public UniqueCodes generateUnique(UUID id, GenerateUniqueInput in) {
        UUID tenant = TenantContext.requireTenantId();
        Row d = require(id, true);
        if (d.method() != Method.CODE) {
            throw new BusinessRuleException("DISCOUNT_UNIQUE_AUTOMATIC", "Kody jednorazowe można dodać tylko do rabatu z kodem.");
        }
        int count = in == null || in.count() == null ? 0 : in.count();
        if (in != null && in.uniqueOnly() != null) {
            jdbc.update("update discount_codes set unique_only = ?, updated_at = now(), version = version + 1 where tenant_id = ? and id = ?",
                    in.uniqueOnly(), tenant, id);
        }
        if (count != 0) {
            if (count < 1 || count > MAX_BATCH) {
                throw new BusinessRuleException("DISCOUNT_UNIQUE_COUNT", "Jednorazowo można utworzyć od 1 do " + MAX_BATCH + " kodów.");
            }
            String prefix = in.prefix() == null || in.prefix().isBlank() ? null : in.prefix().strip().toUpperCase(Locale.ROOT).replace(' ', '-');
            if (prefix != null && !PREFIX.matcher(prefix).matches()) {
                throw new BusinessRuleException("DISCOUNT_UNIQUE_PREFIX", "Początek kodu: do 20 liter i cyfr (bez polskich znaków), może zawierać - i _.");
            }
            int existing = jdbc.queryForObject("select count(*) from discount_unique_codes where tenant_id = ? and discount_code_id = ?", Integer.class,
                    tenant, id);
            if (existing + count > MAX_UNIQUE) {
                throw new BusinessRuleException("DISCOUNT_UNIQUE_LIMIT", "Rabat może mieć do " + MAX_UNIQUE + " kodów jednorazowych (ma już " + existing + ").");
            }
            int made = 0;
            for (int round = 0; made < count && round < 5; round++) {
                Set<String> batch = new LinkedHashSet<>();
                while (batch.size() < count - made) {
                    StringBuilder c = new StringBuilder(prefix == null ? "" : prefix + "-");
                    for (int i = 0; i < 8; i++) c.append(CODE_ALPHABET.charAt(RANDOM.nextInt(CODE_ALPHABET.length())));
                    batch.add(c.toString());
                }
                // not a discount's code of the store either
                batch.removeAll(jdbc.queryForList("select code from discount_codes where tenant_id = ? and code = any(?)", String.class, tenant,
                        batch.toArray(String[]::new)));
                int[][] rows = jdbc.batchUpdate("""
                        insert into discount_unique_codes (id, tenant_id, discount_code_id, code) values (?, ?, ?, ?)
                        on conflict (tenant_id, code) do nothing
                        """, batch.stream().map(c -> new Object[] {UuidV7.generate(), tenant, id, c}).toList(), 500, (ps, args) -> {
                    for (int i = 0; i < args.length; i++) ps.setObject(i + 1, args[i]);
                });
                for (int[] chunk : rows) for (int n : chunk) made += Math.max(n, 0);
            }
            auditLog.record(AuditEntry.tenant("orders.discount_code.unique_generated", tenant, "discount_code", id));
        }
        return uniqueCodes(id);
    }

    /** Removes the codes nobody used yet (used ones stay with their orders). */
    @Transactional
    public UniqueCodes deleteUnusedUnique(UUID id) {
        UUID tenant = TenantContext.requireTenantId();
        require(id, true);
        jdbc.update("delete from discount_unique_codes where tenant_id = ? and discount_code_id = ? and used_at is null", tenant, id);
        if (jdbc.queryForObject("select count(*) from discount_unique_codes where tenant_id = ? and discount_code_id = ?", Integer.class, tenant, id) == 0) {
            jdbc.update("update discount_codes set unique_only = false where tenant_id = ? and id = ?", tenant, id);
        }
        auditLog.record(AuditEntry.tenant("orders.discount_code.unique_deleted", tenant, "discount_code", id));
        return uniqueCodes(id);
    }

    // ---------------------------------------------------------------- personal codes

    /** A code issued for one address: {@code code} as the customer types it, valid until {@code endsAt}. */
    public record IssuedCode(UUID id, String code, Instant endsAt) {
    }

    private static final String CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    private static final java.security.SecureRandom RANDOM = new java.security.SecureRandom();

    /**
     * A personal code from an automation ({@code issuedBy}: WELCOME or WINBACK): {@code percent} off the whole order, one
     * use, only for {@code email}, until {@code endsAt}. It is not listed with the merchant's codes.
     */
    @Transactional
    public IssuedCode issuePersonal(String issuedBy, String prefix, String email, int percent, Instant endsAt) {
        if (percent < 1 || percent > 50) throw new IllegalArgumentException("percent");
        String to = email.strip().toLowerCase(Locale.ROOT);
        return insertPersonal(issuedBy, prefix, to, ("WELCOME".equals(issuedBy) ? "Powitanie: " : "Powrót: ") + to, ValueType.PERCENT, percent, endsAt);
    }

    /**
     * A personal code bought with loyalty points: {@code amountMinor} off the order (at most the products' value), one use,
     * only for {@code email}, without an end date (null) or until {@code endsAt}.
     */
    @Transactional
    public IssuedCode issuePersonalAmount(String prefix, String email, long amountMinor, Instant endsAt) {
        if (amountMinor < 1) throw new IllegalArgumentException("amount");
        String to = email.strip().toLowerCase(Locale.ROOT);
        return insertPersonal("LOYALTY", prefix, to, "Punkty: " + to, ValueType.AMOUNT, amountMinor, endsAt);
    }

    private IssuedCode insertPersonal(String issuedBy, String prefix, String to, String title, ValueType type, long value, Instant endsAt) {
        UUID tenant = TenantContext.requireTenantId();
        for (int attempt = 0; ; attempt++) {
            StringBuilder code = new StringBuilder(prefix).append('-');
            for (int i = 0; i < 8; i++) code.append(CODE_ALPHABET.charAt(RANDOM.nextInt(CODE_ALPHABET.length())));
            UUID id = UuidV7.generate();
            try {
                jdbc.update("""
                        insert into discount_codes (id, tenant_id, method, code, title, kind, value_type, value, scope, get_scope, exclude_sale,
                            ends_at, usage_limit, once_per_customer, active, issued_by, issued_to)
                        values (?, ?, 'CODE', ?, ?, 'ORDER', ?, ?, 'ALL', 'ALL', false, ?, 1, true, true, ?, ?)
                        """, id, tenant, code.toString(), title.length() > 80 ? title.substring(0, 80) : title, type.name(), value,
                        endsAt == null ? null : Timestamp.from(endsAt), issuedBy, to);
                return new IssuedCode(id, code.toString(), endsAt);
            } catch (DuplicateKeyException e) {
                if (attempt >= 4) throw e;
            }
        }
    }

    // ---------------------------------------------------------------- checkout

    /** What the customer typed: a discount's code, or one of its single-use codes ({@code uniqueId}, else null). */
    record Found(UUID codeId, UUID uniqueId) {
    }

    /**
     * The discount for what the customer typed (case and spaces do not matter); null when there is none. A discount that
     * takes only single-use codes does not accept its own code.
     */
    Found find(String typed) {
        String code = normalize(typed);
        if (code == null) return null;
        UUID tenant = TenantContext.requireTenantId();
        List<Found> shared = jdbc.query("select id, unique_only from discount_codes where tenant_id = ? and method = 'CODE' and code = ?",
                (rs, i) -> new Found(rs.getBoolean(2) ? null : rs.getObject(1, UUID.class), null), tenant, code);
        if (!shared.isEmpty()) return shared.getFirst().codeId() == null ? null : shared.getFirst();
        return jdbc.query("""
                select u.discount_code_id, u.id from discount_unique_codes u join discount_codes d on d.id = u.discount_code_id and d.method = 'CODE'
                where u.tenant_id = ? and u.code = ?
                """, (rs, i) -> new Found(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class)), tenant, code).stream().findFirst().orElse(null);
    }

    /**
     * The discount a cart gets: the typed code (also when it does not apply now — the result says why), or else the
     * automatic discount that gives the most; null when there is neither.
     */
    Result best(UUID typedCode, UUID uniqueId, List<Line> lines, String email) {
        if (!inPlan()) return null;
        if (typedCode != null) return evaluate(typedCode, uniqueId, lines, email);
        Result best = null;
        // All automatic discounts in one query; the checks after it query only for the ones that pass the cheap conditions.
        for (Row row : jdbc.query("select d.*, now() as db_now from discount_codes d where d.tenant_id = ? and d.method = 'AUTOMATIC' and d.active",
                DiscountCodes::row, TenantContext.requireTenantId())) {
            Result r = evaluate(row, lines, email);
            if (!r.ok()) continue;
            if (best == null || r.discountMinor() > best.discountMinor() || (r.discountMinor() == best.discountMinor() && r.freeShipping() && !best.freeShipping())) {
                best = r;
            }
        }
        return best;
    }

    /** {@code email}: checks "once per customer" when known (at checkout). */
    Result evaluate(UUID codeId, UUID uniqueId, List<Line> lines, String email) {
        UUID tenant = TenantContext.requireTenantId();
        Row c = jdbc.query("select d.*, now() as db_now from discount_codes d where d.tenant_id = ? and d.id = ?", DiscountCodes::row,
                tenant, codeId).stream().findFirst().orElse(null);
        Result gone = new Result(codeId, null, null, 0, false, null, Map.of(), null, "Ten kod nie jest już dostępny.");
        if (c == null) return gone;
        if (uniqueId != null) {
            record Unique(String code, boolean used) {
            }
            Unique u = jdbc.query("select code, used_at is not null from discount_unique_codes where tenant_id = ? and id = ? and discount_code_id = ?",
                    (rs, i) -> new Unique(rs.getString(1), rs.getBoolean(2)), tenant, uniqueId, codeId).stream().findFirst().orElse(null);
            if (u == null) return gone;
            c = c.withCode(u.code());
            if (u.used()) {
                return new Result(c.id(), c.code(), c.name(), 0, false, null, Map.of(), label(c), "Kod " + u.code() + " został już wykorzystany.");
            }
        } else if (c.uniqueOnly() && c.method() == Method.CODE) {
            return gone;
        }
        return evaluate(c, lines, email);
    }

    private Result evaluate(Row c, List<Line> lines, String email) {
        String label = label(c);
        String who = c.method() == Method.CODE ? "Kod " + c.code() : "Rabat „" + c.title() + "”";
        java.util.function.Function<String, Result> fail = p -> new Result(c.id(), c.code(), c.name(), 0, false, null, Map.of(), label, p);
        switch (c.status()) {
            case DISABLED -> { return fail.apply(who + " jest nieaktywny."); }
            case EXPIRED -> { return fail.apply(who + " wygasł."); }
            case USED_UP -> { return fail.apply(who + " został już wykorzystany."); }
            case SCHEDULED -> { return fail.apply(who + " zadziała od " + LABEL.format(c.startsAt()) + "."); }
            case ACTIVE -> { }
        }
        // A personal code (welcome, "we miss you") works only for the address it was sent to
        if (c.issuedTo() != null && email != null && !c.issuedTo().equals(email.strip().toLowerCase(Locale.ROOT))) {
            return fail.apply(who + " jest przypisany do innego adresu e-mail — użyj adresu, na który przyszedł.");
        }
        // In an extra currency: amounts set in the main currency are not converted into discounts (the customer would
        // get a value that changes with the rate); percentages and free delivery work, thresholds follow the NBP rate.
        String currency = currencies.current();
        if (currencies.foreign() && c.valueType() == ValueType.AMOUNT && c.kind() != Kind.FREE_SHIPPING) {
            return fail.apply(who + " działa tylko przy płatności w " + currencies.main() + ".");
        }
        java.util.function.LongFunction<String> money = m -> money(m, currency);
        Long minSubtotal = currencies.thresholdOrNull(c.minSubtotal());
        Long buyAmount = currencies.thresholdOrNull(c.buyAmount());
        Long freeShippingMax = currencies.thresholdOrNull(c.freeShippingMax());
        if ((c.minSubtotal() != null && minSubtotal == null) || (c.buyAmount() != null && buyAmount == null)
                || (c.freeShippingMax() != null && freeShippingMax == null)) {
            return fail.apply(who + " jest chwilowo niedostępny w walucie " + currency + ".");
        }
        long subtotal = lines.stream().mapToLong(Line::total).sum();
        int items = lines.stream().mapToInt(Line::quantity).sum();
        if (minSubtotal != null && subtotal < minSubtotal) {
            return fail.apply(who + " działa przy zamówieniu od " + money.apply(minSubtotal) + " — brakuje " + money.apply(minSubtotal - subtotal) + ".");
        }
        if (c.minQuantity() != null && items < c.minQuantity()) {
            return fail.apply(who + " działa przy zakupie co najmniej " + c.minQuantity() + " szt. — dodaj jeszcze " + (c.minQuantity() - items) + ".");
        }
        if (c.oncePerCustomer() && email != null && Boolean.TRUE.equals(jdbc.queryForObject("""
                select exists(select 1 from orders where tenant_id = ? and discount_code_id = ? and lower(email) = lower(?) and status <> 'CANCELED')
                """, Boolean.class, TenantContext.requireTenantId(), c.id(), email))) {
            return fail.apply(who + " można użyć tylko raz — na ten adres e-mail został już wykorzystany.");
        }
        if (c.kind() == Kind.FREE_SHIPPING) return new Result(c.id(), c.code(), c.name(), 0, true, freeShippingMax, Map.of(), label, null);

        List<UUID> productIds = lines.stream().map(Line::productId).distinct().toList();
        Set<UUID> covered = covered(c.id(), c.scope(), "discount_code_products", "discount_code_categories", productIds);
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
                Set<UUID> gets = covered(c.id(), c.getScope(), "discount_code_get_products", "discount_code_get_categories", productIds);
                String problem = buyXGetY(c, buyAmount, money, eligible, lines.stream().filter(l -> gets.contains(l.productId()) && !(c.excludeSale() && l.onSale())).toList(), per);
                if (problem != null) return fail.apply(problem);
            }
            case FREE_SHIPPING -> { }
        }
        long total = per.values().stream().mapToLong(Long::longValue).sum();
        if (total <= 0) {
            return fail.apply(c.excludeSale() && !lines.isEmpty() && eligible.isEmpty() && !covered.isEmpty()
                    ? who + " nie obejmuje produktów już przecenionych."
                    : who + " nie obejmuje produktów w koszyku.");
        }
        return new Result(c.id(), c.code(), c.name(), total, false, null, per, label, null);
    }

    /**
     * Buy X get Y. Each application takes the Y cheapest "get" pieces and — for a quantity condition — X of the most
     * expensive "buy" pieces not already used (a piece never counts twice); an amount condition is met once by the value
     * of the "buy" pieces. Applications stop at {@code max_per_order}. Returns why it does not apply, or null.
     */
    private static String buyXGetY(Row c, Long buyAmount, java.util.function.LongFunction<String> money, List<Line> buyLines, List<Line> getLines,
            Map<UUID, Long> per) {
        record Unit(UUID variant, long price, int id) {
        }
        List<Unit> getUnits = new ArrayList<>();
        Map<UUID, List<Unit>> byVariant = new HashMap<>();
        int n = 0;
        for (Line l : getLines) {
            for (int q = 0; q < l.quantity(); q++) {
                Unit u = new Unit(l.variantId(), l.unitMinor(), n++);
                getUnits.add(u);
                byVariant.computeIfAbsent(l.variantId(), k -> new ArrayList<>()).add(u);
            }
        }
        // "buy" pieces: the same unit objects when a line is both "buy" and "get", so a piece is used once
        List<Unit> buyUnits = new ArrayList<>();
        for (Line l : buyLines) {
            List<Unit> shared = byVariant.getOrDefault(l.variantId(), List.of());
            for (int q = 0; q < l.quantity(); q++) buyUnits.add(q < shared.size() ? shared.get(q) : new Unit(l.variantId(), l.unitMinor(), n++));
        }
        getUnits.sort(Comparator.comparingLong(Unit::price));
        buyUnits.sort(Comparator.comparingLong(Unit::price).reversed());
        Set<Integer> used = new HashSet<>();
        int applications = 0;
        int cap = c.maxPerOrder() == null ? Integer.MAX_VALUE : c.maxPerOrder();
        String who = c.method() == Method.CODE ? "kodu " + c.code() : "rabatu „" + c.title() + "”";
        if (buyAmount != null) {
            long value = buyUnits.stream().mapToLong(Unit::price).sum();
            if (value < buyAmount) {
                return "Do " + who + " brakuje " + money.apply(buyAmount - value) + " zakupów z objętych produktów.";
            }
            cap = Math.min(cap, 1);
        }
        while (applications < cap) {
            List<Unit> gets = getUnits.stream().filter(u -> !used.contains(u.id())).limit(c.get()).toList();
            if (gets.size() < c.get()) break;
            if (buyAmount == null) {
                Set<Integer> getIds = new HashSet<>(gets.stream().map(Unit::id).toList());
                List<Unit> buys = buyUnits.stream().filter(u -> !used.contains(u.id()) && !getIds.contains(u.id())).limit(c.buy()).toList();
                if (buys.size() < c.buy()) break;
                buys.forEach(u -> used.add(u.id()));
            }
            gets.forEach(u -> used.add(u.id()));
            for (Unit u : gets) {
                long d = c.valueType() == ValueType.AMOUNT ? Math.min(c.value(), u.price()) : Math.round(u.price() * c.value() / 100.0);
                if (d > 0) per.merge(u.variant(), d, Long::sum);
            }
            applications++;
        }
        if (applications == 0) {
            if (getUnits.isEmpty() && !buyUnits.isEmpty()) return "Dodaj do koszyka produkt objęty " + who + " — " + c.get() + " szt. będzie taniej.";
            if (buyAmount != null) return "Dodaj do koszyka produkt objęty " + who + ".";
            long have = buyUnits.size();
            long need = c.buy() + (c.getScope() == c.scope() ? c.get() : 0);
            return have == 0 ? "Dodaj do koszyka produkty objęte warunkiem " + who + " (kup " + c.buy() + " szt.), aby z niego skorzystać."
                    : "Dodaj jeszcze " + Math.max(1, need - have) + " szt. produktów objętych " + who + ", aby z niego skorzystać.";
        }
        return null;
    }

    /** Counts a use when an order is placed; refuses when the limit was reached meanwhile. */
    void use(UUID codeId) {
        int n = jdbc.update("""
                update discount_codes set used_count = used_count + 1
                where tenant_id = ? and id = ? and (usage_limit is null or used_count < usage_limit)
                """, TenantContext.requireTenantId(), codeId);
        if (n == 0) throw new ConflictException("DISCOUNT_CODE_INVALID", "Rabat został już wykorzystany. Złóż zamówienie ponownie.");
    }

    /** Marks a single-use code as used by {@code orderId}; refuses when another order took it meanwhile. */
    void useUnique(UUID uniqueId, UUID orderId) {
        int n = jdbc.update("update discount_unique_codes set used_at = now(), order_id = ? where tenant_id = ? and id = ? and used_at is null",
                orderId, TenantContext.requireTenantId(), uniqueId);
        if (n == 0) throw new ConflictException("DISCOUNT_CODE_INVALID", "Ten kod został już wykorzystany. Usuń kod i złóż zamówienie ponownie.");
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

    private Set<UUID> covered(UUID id, Scope scope, String productTable, String categoryTable, List<UUID> productIds) {
        if (productIds.isEmpty()) return Set.of();
        if (scope == Scope.ALL) return new HashSet<>(productIds);
        UUID tenant = TenantContext.requireTenantId();
        String sql = scope == Scope.PRODUCTS
                ? "select product_id from " + productTable + " where tenant_id = ? and discount_code_id = ? and product_id = any(?)"
                : """
                  select distinct x.product_id from %s dc
                  join categories c on c.id = dc.category_id
                  join categories c2 on c2.tenant_id = dc.tenant_id and c2.path like c.path || '%%'
                  join product_categories x on x.category_id = c2.id
                  where dc.tenant_id = ? and dc.discount_code_id = ? and x.product_id = any(?)
                  """.formatted(categoryTable);
        return new HashSet<>(jdbc.queryForList(sql, UUID.class, tenant, id, productIds.toArray(UUID[]::new)));
    }

    /** What the customer reads next to the discount, e.g. "−10% na zamówienie", "Kup 2, kolejny gratis". */
    static String label(Kind kind, ValueType type, long value, Integer buy, Long buyAmount, Integer get) {
        String v = type == ValueType.PERCENT ? "−" + value + "%" : "−" + money(value);
        return switch (kind) {
            case PRODUCTS -> v + (type == ValueType.AMOUNT ? " na każdy produkt" : " na produkty");
            case ORDER -> v + " na zamówienie";
            case BUY_X_GET_Y -> {
                String condition = buyAmount != null ? "Przy zakupie za " + money(buyAmount) : "Kup " + buy;
                String gift = type == ValueType.PERCENT && value == 100 ? "gratis" : type == ValueType.PERCENT ? value + "% taniej" : money(value) + " taniej";
                yield condition + ", " + (buyAmount != null ? (get == 1 ? "1 szt. " : get + " szt. ") : (get == 1 ? "kolejny " : "kolejne " + get + " ")) + gift;
            }
            case FREE_SHIPPING -> "Darmowa dostawa";
        };
    }

    private static String label(Row c) {
        return label(c.kind(), c.valueType(), c.value(), c.buy(), c.buyAmount(), c.get());
    }

    static String money(long minor) {
        return money(minor, "PLN");
    }

    static String money(long minor, String currency) {
        String s = String.format(Locale.ROOT, "%d,%02d", minor / 100, minor % 100);
        return (s.endsWith(",00") ? s.substring(0, s.length() - 3) : s) + ("PLN".equals(currency) ? " zł" : " " + currency);
    }

    static String normalize(String typed) {
        if (typed == null) return null;
        String code = typed.strip().toUpperCase(Locale.ROOT).replace(' ', '-');
        return code.isEmpty() || code.length() > 40 ? null : code;
    }

    // ---------------------------------------------------------------- validation

    private record Valid(Method method, String code, String title, Kind kind, ValueType valueType, long value, Scope scope, Set<UUID> productIds,
            Set<UUID> categoryIds, Integer buy, Long buyAmount, Integer get, Scope getScope, Set<UUID> getProductIds, Set<UUID> getCategoryIds,
            Integer maxPerOrder, boolean excludeSale, Long minSubtotal, Integer minQuantity, Long freeShippingMax, Instant startsAt, Instant endsAt,
            Integer usageLimit, boolean oncePerCustomer, boolean active) {
    }

    private Valid validate(DiscountCodeInput in) {
        if (in == null) throw new BusinessRuleException("INVALID_DISCOUNT_CODE", "Uzupełnij rabat.");
        Method method = in.method() == null ? Method.CODE : in.method();
        String code = null;
        String title = in.title() == null || in.title().isBlank() ? null : in.title().strip();
        if (title != null && title.length() > 80) throw new BusinessRuleException("TITLE_TOO_LONG", "Nazwa rabatu: najwyżej 80 znaków.");
        if (method == Method.CODE) {
            code = normalize(in.code());
            if (code == null || !CODE.matcher(code).matches()) {
                throw new BusinessRuleException("INVALID_CODE", "Kod: 3–40 znaków — litery A–Z, cyfry, myślnik lub podkreślenie.");
            }
        } else if (title == null) {
            throw new BusinessRuleException("TITLE_REQUIRED", "Podaj nazwę rabatu — klienci zobaczą ją w koszyku.");
        }
        Kind kind = in.kind();
        if (kind == null) throw new BusinessRuleException("DISCOUNT_KIND_REQUIRED", "Wybierz rodzaj rabatu.");
        ValueType type = kind == Kind.FREE_SHIPPING ? null : in.valueType();
        long value = kind == Kind.FREE_SHIPPING ? 0 : in.value() == null ? 0 : in.value();
        if (kind != Kind.FREE_SHIPPING) {
            if (type == null) throw new BusinessRuleException("DISCOUNT_TYPE_REQUIRED", "Wybierz: procent czy kwota.");
            if (type == ValueType.PERCENT && (value < 1 || value > 100)) throw new BusinessRuleException("INVALID_DISCOUNT", "Rabat procentowy: od 1 do 100%.");
            if (type == ValueType.AMOUNT && (value < 1 || value > 100_000_000)) throw new BusinessRuleException("INVALID_DISCOUNT", "Podaj kwotę rabatu (od 0,01 zł).");
        }
        Integer buy = null, get = null, maxPerOrder = null;
        Long buyAmount = null;
        Scope getScope = Scope.ALL;
        if (kind == Kind.BUY_X_GET_Y) {
            get = in.getQuantity();
            if (get == null || get < 1 || get > 50) throw new BusinessRuleException("INVALID_QUANTITIES", "Podaj, ile sztuk klient otrzymuje (1–50).");
            if (in.buyAmountMinor() != null) {
                buyAmount = in.buyAmountMinor();
                if (buyAmount < 1 || buyAmount > 100_000_000) throw new BusinessRuleException("INVALID_QUANTITIES", "Podaj minimalną kwotę zakupu.");
            } else {
                buy = in.buyQuantity();
                if (buy == null || buy < 1 || buy > 50) throw new BusinessRuleException("INVALID_QUANTITIES", "Podaj, ile sztuk klient kupuje (1–50).");
            }
            getScope = in.getScope() == null ? Scope.ALL : in.getScope();
            maxPerOrder = in.maxPerOrder();
            if (maxPerOrder != null && (maxPerOrder < 1 || maxPerOrder > 100)) throw new BusinessRuleException("INVALID_MAX_PER_ORDER", "Maksymalna liczba użyć na zamówienie: od 1 do 100.");
        }
        Scope scope = kind == Kind.PRODUCTS || kind == Kind.BUY_X_GET_Y ? (in.scope() == null ? Scope.ALL : in.scope()) : Scope.ALL;
        Set<UUID> products = targets(scope == Scope.PRODUCTS, in.productIds(), "products", "produktów");
        Set<UUID> categories = targets(scope == Scope.CATEGORIES, in.categoryIds(), "categories", "kategorii");
        Set<UUID> getProducts = targets(kind == Kind.BUY_X_GET_Y && getScope == Scope.PRODUCTS, in.getProductIds(), "products", "produktów, które klient otrzymuje");
        Set<UUID> getCategories = targets(kind == Kind.BUY_X_GET_Y && getScope == Scope.CATEGORIES, in.getCategoryIds(), "categories", "kategorii, z których klient otrzymuje");
        Long min = in.minSubtotalMinor();
        if (min != null && (min < 1 || min > 100_000_000)) throw new BusinessRuleException("INVALID_MIN_SUBTOTAL", "Minimalna kwota zakupu: od 0,01 zł.");
        Integer minQuantity = in.minQuantity();
        if (minQuantity != null && (minQuantity < 1 || minQuantity > 1000)) throw new BusinessRuleException("INVALID_MIN_QUANTITY", "Minimalna liczba sztuk: od 1.");
        if (min != null && minQuantity != null) throw new BusinessRuleException("ONE_MINIMUM", "Wybierz jedno minimalne wymaganie: kwotę albo liczbę sztuk.");
        Long freeMax = kind == Kind.FREE_SHIPPING ? in.freeShippingMaxMinor() : null;
        if (freeMax != null && (freeMax < 1 || freeMax > 100_000_000)) throw new BusinessRuleException("INVALID_SHIPPING_MAX", "Podaj maksymalną stawkę wysyłki.");
        Instant start = warsaw(in.startsAt(), "Początek");
        Instant end = warsaw(in.endsAt(), "Koniec");
        if (start != null && end != null && !end.isAfter(start)) throw new BusinessRuleException("INVALID_WINDOW", "Data zakończenia musi być po dacie rozpoczęcia.");
        Integer limit = in.usageLimit();
        if (limit != null && (limit < 1 || limit > 1_000_000)) throw new BusinessRuleException("INVALID_USAGE_LIMIT", "Limit wykorzystań: od 1.");
        return new Valid(method, code, title, kind, type, value, scope, products, categories, buy, buyAmount, get, getScope, getProducts, getCategories,
                maxPerOrder, kind != Kind.FREE_SHIPPING && in.excludeSale(), min, minQuantity, freeMax, start, end, limit, in.oncePerCustomer(), in.active());
    }

    private Set<UUID> targets(boolean needed, List<UUID> list, String table, String what) {
        if (!needed) return Set.of();
        Set<UUID> ids = ids(list);
        int max = table.equals("products") ? 500 : 100;
        if (ids.isEmpty() || ids.size() > max) throw new BusinessRuleException("DISCOUNT_TARGETS_REQUIRED", "Wybierz od 1 do " + max + " " + what + ".");
        Integer found = jdbc.queryForObject("select count(*) from " + table + " where tenant_id = ? and id = any(?)", Integer.class,
                TenantContext.requireTenantId(), ids.toArray(UUID[]::new));
        if (found == null || found != ids.size()) {
            throw new BusinessRuleException(table.equals("products") ? "PRODUCT_NOT_FOUND" : "CATEGORY_NOT_FOUND", "Jeden z wybranych elementów nie istnieje.");
        }
        return ids;
    }

    private static Instant warsaw(String value, String what) {
        if (value == null || value.isBlank()) return null;
        try {
            return LocalDateTime.parse(value.strip()).atZone(WARSAW).toInstant();
        } catch (DateTimeParseException e) {
            throw new BusinessRuleException("INVALID_DATE", what + ": podaj datę i godzinę.");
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
        insert("discount_code_products", "product_id", tenant, id, v.productIds);
        insert("discount_code_categories", "category_id", tenant, id, v.categoryIds);
        insert("discount_code_get_products", "product_id", tenant, id, v.getProductIds);
        insert("discount_code_get_categories", "category_id", tenant, id, v.getCategoryIds);
    }

    private void insert(String table, String column, UUID tenant, UUID id, Set<UUID> targets) {
        if (targets.isEmpty()) return;
        jdbc.batchUpdate("insert into " + table + " (discount_code_id, " + column + ", tenant_id) values (?, ?, ?)",
                targets.stream().map(t -> new Object[] {id, t, tenant}).toList());
    }

    private Row require(UUID id, boolean lock) {
        return jdbc.query("select d.*, now() as db_now from discount_codes d where d.tenant_id = ? and d.id = ?" + (lock ? " for update" : ""),
                DiscountCodes::row, TenantContext.requireTenantId(), id).stream().findFirst()
                .orElseThrow(() -> new NotFoundException("Nie znaleziono rabatu."));
    }

    private static Row row(ResultSet rs, int i) throws SQLException {
        Timestamp s = rs.getTimestamp("starts_at"), e = rs.getTimestamp("ends_at");
        return new Row(rs.getObject("id", UUID.class), Method.valueOf(rs.getString("method")), rs.getString("code"), rs.getString("title"),
                Kind.valueOf(rs.getString("kind")), rs.getString("value_type") == null ? null : ValueType.valueOf(rs.getString("value_type")),
                rs.getLong("value"), Scope.valueOf(rs.getString("scope")), (Integer) rs.getObject("buy_quantity"),
                rs.getObject("buy_amount_minor") == null ? null : rs.getLong("buy_amount_minor"), (Integer) rs.getObject("get_quantity"),
                Scope.valueOf(rs.getString("get_scope")), (Integer) rs.getObject("max_per_order"), rs.getBoolean("exclude_sale"),
                rs.getObject("min_subtotal_minor") == null ? null : rs.getLong("min_subtotal_minor"), (Integer) rs.getObject("min_quantity"),
                rs.getObject("free_shipping_max_minor") == null ? null : rs.getLong("free_shipping_max_minor"),
                s == null ? null : s.toInstant(), e == null ? null : e.toInstant(), (Integer) rs.getObject("usage_limit"),
                rs.getBoolean("once_per_customer"), rs.getInt("used_count"), rs.getBoolean("active"), rs.getTimestamp("db_now").toInstant(),
                rs.getLong("version"), rs.getString("issued_to"), rs.getBoolean("unique_only"));
    }

    private Map<UUID, List<Ref>> refs(String table, String column, String joinTable, String order, UUID tenant, UUID[] ids) {
        Map<UUID, List<Ref>> out = new HashMap<>();
        jdbc.query("select x.discount_code_id, t.id, t.name from " + table + " x join " + joinTable + " t on t.id = x." + column
                + " where x.tenant_id = ? and x.discount_code_id = any(?) order by " + order, rs -> {
                    out.computeIfAbsent(rs.getObject(1, UUID.class), k -> new ArrayList<>()).add(new Ref(rs.getObject(2, UUID.class), rs.getString(3)));
                }, tenant, ids);
        return out;
    }

    private List<DiscountCodeView> views(List<Row> rows) {
        if (rows.isEmpty()) return List.of();
        UUID tenant = TenantContext.requireTenantId();
        UUID[] ids = rows.stream().map(Row::id).toArray(UUID[]::new);
        var products = refs("discount_code_products", "product_id", "products", "lower(t.name)", tenant, ids);
        var categories = refs("discount_code_categories", "category_id", "categories", "t.path", tenant, ids);
        var getProducts = refs("discount_code_get_products", "product_id", "products", "lower(t.name)", tenant, ids);
        var getCategories = refs("discount_code_get_categories", "category_id", "categories", "t.path", tenant, ids);
        Map<UUID, int[]> unique = new HashMap<>();
        jdbc.query("select discount_code_id, count(*), count(used_at) from discount_unique_codes where tenant_id = ? and discount_code_id = any(?) "
                + "group by discount_code_id", rs -> {
                    unique.put(rs.getObject(1, UUID.class), new int[] {rs.getInt(2), rs.getInt(3)});
                }, tenant, ids);
        return rows.stream().map(r -> new DiscountCodeView(r.id(), r.method(), r.code(), r.title(), r.kind(), r.valueType(), r.value(), r.scope(),
                products.getOrDefault(r.id(), List.of()), categories.getOrDefault(r.id(), List.of()), r.buy(), r.buyAmount(), r.get(), r.getScope(),
                getProducts.getOrDefault(r.id(), List.of()), getCategories.getOrDefault(r.id(), List.of()), r.maxPerOrder(), r.excludeSale(),
                r.minSubtotal(), r.minQuantity(), r.freeShippingMax(), r.startsAt(), r.endsAt(), r.usageLimit(), r.oncePerCustomer(), r.usedCount(),
                r.active(), r.status(), label(r), r.version(), r.uniqueOnly(), unique.getOrDefault(r.id(), new int[2])[0],
                unique.getOrDefault(r.id(), new int[2])[1])).toList();
    }
}
