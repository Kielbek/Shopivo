package pl.shopivo.catalog;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pl.shopivo.audit.AuditEntry;
import pl.shopivo.audit.AuditLog;
import pl.shopivo.shared.error.ApiException;
import pl.shopivo.shared.error.BusinessRuleException;
import pl.shopivo.shared.tenancy.TenantContext;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

/**
 * Prices and stock of many products at once (product list → selection). Every change is first shown as a preview
 * (before → after for each variant); applying it uses the same calculation. Prices go into the price history (Omnibus),
 * stock changes are recorded as stock movements like a manual change, one variant at a time.
 */
@Service
public class BulkEdits {

    public static final int MAX_PRODUCTS = 200;

    public enum PriceMode { PERCENT, AMOUNT, SET }

    /** NONE: to the grosz; END_99: nearest x,99 zł; WHOLE: nearest whole złoty. */
    public enum Rounding { NONE, END_99, WHOLE }

    public enum StockMode { ADD, SET }

    /**
     * {@code percent} for PERCENT (e.g. -20 = 20% less), {@code amountMinor} for AMOUNT (signed) and SET. With
     * {@code showPrevious} a lowered price keeps the old one as „cena przed obniżką” (crossed out in the store).
     */
    /** {@code endsAt}: optional end of a markdown, Polish local time "YYYY-MM-DDTHH:mm"; then the old price comes back by itself. */
    public record PriceChange(PriceMode mode, Double percent, Long amountMinor, Rounding rounding, boolean showPrevious, String endsAt) {
        public PriceChange(PriceMode mode, Double percent, Long amountMinor, Rounding rounding, boolean showPrevious) {
            this(mode, percent, amountMinor, rounding, showPrevious, null);
        }
    }

    /** A variant on a markdown with an end. */
    public record MarkdownEnd(UUID variantId, Instant endsAt, long restorePriceMinor) {
    }

    static final java.time.Duration MAX_MARKDOWN = java.time.Duration.ofDays(366);

    public record StockChange(StockMode mode, int quantity) {
    }

    public record PriceRow(UUID productId, String productName, UUID variantId, String variantTitle, String sku,
            long priceMinor, Long compareAtMinor, long newPriceMinor, Long newCompareAtMinor) {
    }

    public record StockRow(UUID productId, String productName, UUID variantId, String variantTitle, String sku,
            boolean tracked, Integer onHand, Integer newOnHand) {
    }

    /** {@code changed}: variants whose value changes; {@code skipped}: variants left alone (e.g. stock not tracked). */
    public record Result<T>(List<T> rows, int changed, int skipped, boolean applied) {
    }

    private final JdbcTemplate jdbc;
    private final PriceHistory prices;
    private final Inventory inventory;
    private final AuditLog auditLog;
    private final JsonMapper json;

    BulkEdits(JdbcTemplate jdbc, PriceHistory prices, Inventory inventory, AuditLog auditLog, JsonMapper json) {
        this.jdbc = jdbc;
        this.prices = prices;
        this.inventory = inventory;
        this.auditLog = auditLog;
        this.json = json;
    }

    private record Variant(UUID productId, String productName, UUID id, String title, String sku, long price, Long compareAt,
            boolean tracked, Integer onHand, int reserved) {
    }

    // ------------------------------------------------------------------------------------------------ prices

    @Transactional
    public Result<PriceRow> prices(List<UUID> productIds, PriceChange change, boolean apply) {
        return prices(productIds, null, change, apply);
    }

    /** As above, limited to the given variants of those products when {@code variantIds} is not empty (repricing one size). */
    @Transactional
    public Result<PriceRow> prices(List<UUID> productIds, List<UUID> variantIds, PriceChange change, boolean apply) {
        validate(change);
        Instant endsAt = endsAt(change);
        UUID tenant = TenantContext.requireTenantId();
        List<Variant> variants = load(tenant, productIds, apply);
        if (variantIds != null && !variantIds.isEmpty()) {
            java.util.Set<UUID> only = new java.util.HashSet<>(variantIds);
            variants = variants.stream().filter(v -> only.contains(v.id())).toList();
            if (variants.isEmpty()) throw new BusinessRuleException("NOTHING_SELECTED", "Zaznacz warianty do zmiany ceny.");
        }
        List<PriceRow> rows = new ArrayList<>();
        int changed = 0;
        for (Variant v : variants) {
            long next = newPrice(v.price(), change);
            if (next < 1 || next > Products.MAX_PRICE) {
                throw new BusinessRuleException("INVALID_PRICE", "„" + label(v) + "”: nowa cena byłaby " + (next < 1 ? "zerowa lub ujemna." : "za wysoka."));
            }
            Long compareAt = v.compareAt();
            if (change.showPrevious() && next < v.price()) {
                compareAt = compareAt != null && compareAt > next ? compareAt : v.price();
            } else if (compareAt != null && compareAt <= next) {
                compareAt = null; // a "price before" no higher than the price would be misleading
            }
            rows.add(new PriceRow(v.productId(), v.productName(), v.id(), v.title(), v.sku(), v.price(), v.compareAt(), next, compareAt));
            if (next != v.price() || !java.util.Objects.equals(compareAt, v.compareAt())) changed++;
        }
        if (endsAt != null && rows.stream().noneMatch(r -> r.newPriceMinor() < r.priceMinor())) {
            throw new BusinessRuleException("NOT_A_MARKDOWN", "Datę końca można ustawić tylko przy obniżce ceny.");
        }
        if (apply && changed > 0) {
            Instant now = Instant.now();
            Timestamp ts = Timestamp.from(now);
            LinkedHashSet<UUID> touched = new LinkedHashSet<>();
            for (PriceRow r : rows) {
                if (r.newPriceMinor() == r.priceMinor() && java.util.Objects.equals(r.newCompareAtMinor(), r.compareAtMinor())) continue;
                jdbc.update("""
                        update product_variants set price_minor = ?, compare_at_minor = ?, updated_at = ?, version = version + 1
                        where id = ? and tenant_id = ?""", r.newPriceMinor(), r.newCompareAtMinor(), ts, r.variantId(), tenant);
                prices.record(r.variantId(), r.newPriceMinor(), now);
                touched.add(r.productId());
            }
            for (PriceRow r : rows) {
                if (endsAt != null && r.newPriceMinor() < r.priceMinor()) {
                    // A markdown on top of a running one still ends at the price from before the first.
                    jdbc.update("""
                            insert into variant_markdowns (variant_id, tenant_id, product_id, sale_price_minor, restore_price_minor,
                                restore_compare_at_minor, ends_at) values (?, ?, ?, ?, ?, ?, ?)
                            on conflict (variant_id) do update set sale_price_minor = excluded.sale_price_minor, ends_at = excluded.ends_at""",
                            r.variantId(), tenant, r.productId(), r.newPriceMinor(), r.priceMinor(), r.compareAtMinor(), Timestamp.from(endsAt));
                } else if (r.newPriceMinor() != r.priceMinor()) {
                    jdbc.update("delete from variant_markdowns where variant_id = ? and tenant_id = ?", r.variantId(), tenant);
                }
            }
            touch(tenant, touched, ts);
            auditLog.record(AuditEntry.tenant("catalog.product.bulk_price", tenant, "product", null)
                    .with(Map.of("mode", change.mode().name(), "products", touched.size(), "variants", changed)));
        }
        return new Result<>(rows, changed, 0, apply && changed > 0);
    }

    private static Instant endsAt(PriceChange c) {
        if (c.endsAt() == null || c.endsAt().isBlank()) return null;
        if (c.mode() == PriceMode.PERCENT && c.percent() > 0 || c.mode() == PriceMode.AMOUNT && c.amountMinor() > 0) {
            throw new BusinessRuleException("NOT_A_MARKDOWN", "Datę końca można ustawić tylko przy obniżce ceny.");
        }
        Instant at;
        try {
            at = java.time.LocalDateTime.parse(c.endsAt().strip()).atZone(Products.WARSAW).toInstant();
        } catch (java.time.format.DateTimeParseException e) {
            throw new BusinessRuleException("INVALID_END", "Podaj dzień i godzinę końca przeceny.");
        }
        Instant now = Instant.now();
        if (!at.isAfter(now)) throw new BusinessRuleException("INVALID_END", "Koniec przeceny musi być w przyszłości.");
        if (at.isAfter(now.plus(MAX_MARKDOWN))) throw new BusinessRuleException("INVALID_END", "Przecena może trwać najwyżej rok.");
        return at;
    }

    /** Markdowns with an end on the product's variants (the editor shows when the price comes back). */
    public List<MarkdownEnd> markdownEnds(UUID productId) {
        UUID tenant = TenantContext.requireTenantId();
        // Only those still at the markdown price: a price set by hand since then ends the markdown.
        return jdbc.query("""
                select m.variant_id, m.ends_at, m.restore_price_minor from variant_markdowns m
                join product_variants v on v.id = m.variant_id and v.tenant_id = m.tenant_id and v.price_minor = m.sale_price_minor
                where m.tenant_id = ? and m.product_id = ? order by m.ends_at""",
                (rs, n) -> new MarkdownEnd(rs.getObject(1, UUID.class), rs.getTimestamp(2).toInstant(), rs.getLong(3)), tenant, productId);
    }

    /** Ends a markdown now: the price before it comes back. */
    @Transactional
    public int endMarkdown(UUID productId) {
        UUID tenant = TenantContext.requireTenantId();
        List<UUID> ids = jdbc.queryForList("select variant_id from variant_markdowns where tenant_id = ? and product_id = ?", UUID.class, tenant, productId);
        int n = 0;
        for (UUID id : ids) n += restore(tenant, id, Instant.now(), false) ? 1 : 0;
        return n;
    }

    /**
     * Back to the price from before the markdown, only while the variant still has the markdown price (a price someone set
     * in the meantime wins). The markdown row goes either way.
     */
    @Transactional
    public boolean restore(UUID tenant, UUID variantId, Instant now, boolean scheduled) {
        var due = jdbc.query("""
                delete from variant_markdowns where variant_id = ? and tenant_id = ?
                returning product_id, sale_price_minor, restore_price_minor, restore_compare_at_minor""",
                (rs, n) -> new Object[] { rs.getObject(1, UUID.class), rs.getLong(2), rs.getLong(3), rs.getObject(4) }, variantId, tenant);
        if (due.isEmpty()) return false;
        Object[] d = due.getFirst();
        UUID productId = (UUID) d[0];
        long sale = (Long) d[1];
        long restorePrice = (Long) d[2];
        Long restoreCompare = d[3] == null ? null : ((Number) d[3]).longValue();
        if (restoreCompare != null && restoreCompare <= restorePrice) restoreCompare = null;
        Timestamp ts = Timestamp.from(now);
        int updated = jdbc.update("""
                update product_variants set price_minor = ?, compare_at_minor = ?, updated_at = ?, version = version + 1
                where id = ? and tenant_id = ? and price_minor = ?""", restorePrice, restoreCompare, ts, variantId, tenant, sale);
        if (updated == 0) return false;
        prices.record(variantId, restorePrice, now);
        touch(tenant, List.of(productId), ts);
        AuditEntry entry = AuditEntry.tenant("catalog.product.markdown_ended", tenant, "product", productId)
                .with(Map.of("variant", variantId.toString()));
        if (scheduled) auditLog.recordSystem(entry); else auditLog.record(entry);
        return true;
    }

    static long newPrice(long price, PriceChange c) {
        double raw = switch (c.mode()) {
            case PERCENT -> price * (1 + c.percent() / 100.0);
            case AMOUNT -> price + c.amountMinor();
            case SET -> c.amountMinor();
        };
        long p = Math.round(raw);
        return switch (c.rounding() == null ? Rounding.NONE : c.rounding()) {
            case NONE -> p;
            case WHOLE -> Math.round(p / 100.0) * 100;
            case END_99 -> Math.max(99, Math.round(p / 100.0) * 100 - 1);
        };
    }

    private static void validate(PriceChange c) {
        if (c == null || c.mode() == null) throw new BusinessRuleException("INVALID_CHANGE", "Wybierz rodzaj zmiany.");
        switch (c.mode()) {
            case PERCENT -> {
                if (c.percent() == null || c.percent().isNaN() || c.percent() <= -100 || c.percent() > 1000 || c.percent() == 0) {
                    throw new BusinessRuleException("INVALID_PERCENT", "Podaj procent od -99 do 1000 (bez zera).");
                }
            }
            case AMOUNT -> {
                if (c.amountMinor() == null || c.amountMinor() == 0 || Math.abs(c.amountMinor()) > Products.MAX_PRICE) {
                    throw new BusinessRuleException("INVALID_AMOUNT", "Podaj kwotę zmiany.");
                }
            }
            case SET -> {
                if (c.amountMinor() == null || c.amountMinor() < 1 || c.amountMinor() > Products.MAX_PRICE) {
                    throw new BusinessRuleException("INVALID_AMOUNT", "Podaj nową cenę.");
                }
            }
        }
    }

    // ------------------------------------------------------------------------------------------------ stock

    @Transactional
    public Result<StockRow> stock(List<UUID> productIds, StockChange change, boolean apply, UUID actor) {
        if (change == null || change.mode() == null) throw new BusinessRuleException("INVALID_CHANGE", "Wybierz rodzaj zmiany.");
        if (change.mode() == StockMode.SET && change.quantity() < 0 || Math.abs((long) change.quantity()) > 1_000_000
                || change.mode() == StockMode.ADD && change.quantity() == 0) {
            throw new BusinessRuleException("INVALID_QUANTITY", "Podaj prawidłową ilość.");
        }
        UUID tenant = TenantContext.requireTenantId();
        List<Variant> variants = load(tenant, productIds, apply);
        List<StockRow> rows = new ArrayList<>();
        int changed = 0;
        int skipped = 0;
        for (Variant v : variants) {
            if (!v.tracked() || v.onHand() == null) {
                rows.add(new StockRow(v.productId(), v.productName(), v.id(), v.title(), v.sku(), false, null, null));
                skipped++;
                continue;
            }
            int next = change.mode() == StockMode.SET ? change.quantity() : v.onHand() + change.quantity();
            if (next < 0) {
                throw new BusinessRuleException("NEGATIVE_STOCK", "„" + label(v) + "”: stan spadłby poniżej zera (jest " + v.onHand() + ").");
            }
            if (next < v.reserved()) {
                throw new BusinessRuleException("BELOW_RESERVED", "„" + label(v) + "”: " + v.reserved()
                        + " szt. jest zarezerwowanych przez zamówienia, stan nie może być niższy.");
            }
            rows.add(new StockRow(v.productId(), v.productName(), v.id(), v.title(), v.sku(), true, v.onHand(), next));
            if (next != v.onHand()) changed++;
        }
        if (apply && changed > 0) {
            for (StockRow r : rows) {
                if (!r.tracked() || r.newOnHand().equals(r.onHand())) continue;
                try {
                    if (change.mode() == StockMode.SET) {
                        inventory.adjust(r.variantId(), Inventory.Mode.SET, change.quantity(), MovementReason.CORRECTION, "Zmiana zbiorcza", actor);
                    } else {
                        inventory.adjust(r.variantId(), Inventory.Mode.DELTA, change.quantity(),
                                change.quantity() > 0 ? MovementReason.RECEIPT : MovementReason.ADJUSTMENT, "Zmiana zbiorcza", actor);
                    }
                } catch (ApiException e) {
                    throw new BusinessRuleException(e.code(), "„" + label(r.productName(), r.variantTitle()) + "”: " + e.getMessage());
                }
            }
            auditLog.record(AuditEntry.tenant("catalog.product.bulk_stock", tenant, "product", null)
                    .with(Map.of("mode", change.mode().name(), "variants", changed)));
        }
        return new Result<>(rows, changed, skipped, apply && changed > 0);
    }

    // ------------------------------------------------------------------------------------------------ helpers

    private List<Variant> load(UUID tenant, List<UUID> productIds, boolean lock) {
        if (productIds == null || productIds.isEmpty()) throw new BusinessRuleException("NOTHING_SELECTED", "Zaznacz produkty.");
        List<UUID> ids = new ArrayList<>(new LinkedHashSet<>(productIds));
        if (ids.size() > MAX_PRODUCTS) {
            throw new BusinessRuleException("TOO_MANY", "Jednorazowo można zmienić najwyżej " + MAX_PRODUCTS + " produktów.");
        }
        String in = String.join(",", java.util.Collections.nCopies(ids.size(), "?"));
        List<Object> args = new ArrayList<>();
        args.add(tenant);
        args.addAll(ids);
        if (lock) jdbc.query("select id from products where tenant_id = ? and id in (" + in + ") order by id for update", rs -> { }, args.toArray());
        return jdbc.query("""
                select p.id as product_id, p.name, v.id, v.option_values_json, v.sku, v.price_minor, v.compare_at_minor,
                       v.track_inventory, i.on_hand, i.reserved
                from products p join product_variants v on v.product_id = p.id and v.tenant_id = p.tenant_id
                left join inventory_items i on i.variant_id = v.id and i.tenant_id = v.tenant_id
                where p.tenant_id = ? and p.id in (%s)
                order by p.name, p.id, v.position""".formatted(in),
                (rs, n) -> new Variant(rs.getObject("product_id", UUID.class), rs.getString("name"), rs.getObject("id", UUID.class),
                        title(rs.getString("option_values_json")), rs.getString("sku"), rs.getLong("price_minor"),
                        (Long) rs.getObject("compare_at_minor"), rs.getBoolean("track_inventory"), (Integer) rs.getObject("on_hand"), rs.getInt("reserved")),
                args.toArray());
    }

    private void touch(UUID tenant, java.util.Collection<UUID> productIds, Timestamp ts) {
        for (UUID id : productIds) {
            jdbc.update("update products set updated_at = ?, version = version + 1 where id = ? and tenant_id = ?", ts, id, tenant);
        }
    }

    private String title(String optionValuesJson) {
        if (optionValuesJson == null || optionValuesJson.isBlank()) return "";
        Map<String, String> values = json.readValue(optionValuesJson, new TypeReference<LinkedHashMap<String, String>>() { });
        return String.join(" · ", values.values());
    }

    private static String label(Variant v) {
        return label(v.productName(), v.title());
    }

    private static String label(String product, String variant) {
        return variant == null || variant.isBlank() ? product : product + " (" + variant + ")";
    }
}
