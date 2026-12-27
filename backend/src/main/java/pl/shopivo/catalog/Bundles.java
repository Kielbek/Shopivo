package pl.shopivo.catalog;

import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.Collection;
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
import pl.shopivo.shared.tenancy.TenantContext;

/**
 * Product bundles ("zestaw 3 kubków"): a product with one variant made of other products' variants, sold at its own price.
 * <ul>
 * <li>Its stock is derived: the number of full sets the available components make, kept in a {@code derived} stock row by a
 * database trigger whenever a component's stock changes (so the storefront, checkout and marketplaces read it like any
 * other stock).</li>
 * <li>Selling it reserves, writes off, releases and returns the components ({@link Inventory} expands bundle lines).</li>
 * <li>No nesting (a bundle is not a component), no digital products, and the composition does not change while open orders
 * hold reserved stock of the bundle — their reservations were made on the components as they were.</li>
 * </ul>
 */
@Service
public class Bundles implements ProductRemoval {

    public static final int MAX_COMPONENTS = 20;
    /** Stock of a bundle whose components are all untracked. */
    static final int UNLIMITED = Inventory.MAX_QUANTITY;

    public record ComponentInput(UUID variantId, int quantity) {
    }

    /**
     * One component as the panel shows it. {@code available}: the component's free stock, null when untracked;
     * {@code status}: the component product's status (an archived component still counts, the panel warns).
     */
    public record ComponentView(UUID variantId, UUID productId, String productName, String variantTitle, String sku, int quantity,
            long priceMinor, Integer available, ProductStatus status) {
    }

    /** {@code available}: full sets in stock, null when no component is tracked (unlimited). */
    public record BundleView(List<ComponentView> components, long componentsPriceMinor, Integer available) {
    }

    /** A component on the storefront product page; {@code slug} only when the component product is on sale itself. */
    public record PublicItem(String name, String slug, String variantTitle, int quantity) {
    }

    private final JdbcTemplate jdbc;
    private final Inventory inventory;
    private final AuditLog auditLog;

    Bundles(JdbcTemplate jdbc, Inventory inventory, AuditLog auditLog) {
        this.jdbc = jdbc;
        this.inventory = inventory;
        this.auditLog = auditLog;
    }

    @Transactional(readOnly = true)
    public BundleView get(UUID productId) {
        UUID variant = onlyVariant(productId, false);
        return view(variant);
    }

    /** Sets the bundle's composition; an empty list turns the product back into a normal one (stock 0, to be set by hand). */
    @Transactional
    public BundleView set(UUID productId, List<ComponentInput> input) {
        UUID tenant = TenantContext.requireTenantId();
        List<ComponentInput> components = input == null ? List.of() : input;
        UUID bundle = onlyVariant(productId, true);
        if (components.size() > MAX_COMPONENTS) {
            throw new BusinessRuleException("TOO_MANY_COMPONENTS", "Zestaw może mieć najwyżej " + MAX_COMPONENTS + " składników.");
        }
        Boolean isComponent = jdbc.queryForObject("select exists (select 1 from bundle_components where component_variant_id = ?)", Boolean.class, bundle);
        if (Boolean.TRUE.equals(isComponent) && !components.isEmpty()) {
            throw new BusinessRuleException("BUNDLE_IN_BUNDLE", "Ten produkt jest składnikiem innego zestawu, więc sam nie może być zestawem.");
        }
        Set<UUID> seen = new HashSet<>();
        for (ComponentInput c : components) {
            if (c.variantId() == null || !seen.add(c.variantId())) {
                throw new BusinessRuleException("DUPLICATE_COMPONENT", "Każdy produkt dodaj do zestawu raz i ustaw jego ilość.");
            }
            if (c.quantity() < 1 || c.quantity() > 100) throw new BusinessRuleException("INVALID_QUANTITY", "Ilość składnika: od 1 do 100.");
        }
        if (!components.isEmpty()) {
            record Candidate(UUID id, UUID productId, String type, boolean bundle) {
            }
            Map<UUID, Candidate> found = new HashMap<>();
            jdbc.query("""
                    select v.id, v.product_id, p.type, exists (select 1 from bundle_components b where b.bundle_variant_id = v.id)
                    from product_variants v join products p on p.id = v.product_id where v.tenant_id = ? and v.id = any(?)
                    """, rs -> {
                        found.put(rs.getObject(1, UUID.class), new Candidate(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class),
                                rs.getString(3), rs.getBoolean(4)));
                    }, tenant, seen.toArray(UUID[]::new));
            for (ComponentInput c : components) {
                Candidate v = found.get(c.variantId());
                if (v == null) throw new NotFoundException("Nie znaleziono produktu wybranego do zestawu.");
                if (v.productId().equals(productId)) throw new BusinessRuleException("BUNDLE_SELF", "Zestaw nie może zawierać samego siebie.");
                if (v.bundle()) throw new BusinessRuleException("BUNDLE_IN_BUNDLE", "Zestaw nie może zawierać innego zestawu.");
                if (!"PHYSICAL".equals(v.type())) throw new BusinessRuleException("BUNDLE_DIGITAL", "Do zestawu można dodać tylko produkty fizyczne.");
            }
        }
        List<ComponentView> before = view(bundle).components();
        if (!sameComposition(before, components)) {
            // Open orders reserved the components as they were; changing them now would release or write off the wrong ones
            Boolean open = jdbc.queryForObject("select exists (select 1 from order_items where tenant_id = ? and variant_id = ? and reserved_qty > 0)",
                    Boolean.class, tenant, bundle);
            Integer ownReserved = jdbc.query("select reserved from inventory_items where variant_id = ? and tenant_id = ? and not derived",
                    (rs, i) -> rs.getInt(1), bundle, tenant).stream().findFirst().orElse(0);
            if (Boolean.TRUE.equals(open) || ownReserved > 0) {
                throw new ConflictException("BUNDLE_HAS_OPEN_ORDERS",
                        "Ten produkt ma zarezerwowane sztuki w otwartych zamówieniach. Zrealizuj je lub anuluj, zanim zmienisz skład zestawu.");
            }
        }
        jdbc.update("delete from bundle_components where tenant_id = ? and bundle_variant_id = ?", tenant, bundle);
        int position = 0;
        for (ComponentInput c : components) {
            jdbc.update("insert into bundle_components (tenant_id, bundle_variant_id, component_variant_id, quantity, position) values (?, ?, ?, ?, ?)",
                    tenant, bundle, c.variantId(), c.quantity(), position++);
        }
        if (components.isEmpty()) {
            // Back to a normal product: the stock is counted by hand again, starting from zero
            jdbc.update("update inventory_items set derived = false, on_hand = 0, reserved = 0, updated_at = now() where variant_id = ? and tenant_id = ? and derived",
                    bundle, tenant);
        } else {
            jdbc.update("update product_variants set track_inventory = true, updated_at = now() where id = ? and tenant_id = ?", bundle, tenant);
            jdbc.update("""
                    insert into inventory_items (variant_id, tenant_id, on_hand, derived) values (?, ?, bundle_available(?), true)
                    on conflict (variant_id) do update set on_hand = bundle_available(excluded.variant_id), reserved = 0, derived = true, updated_at = now()
                    """, bundle, tenant, bundle);
        }
        auditLog.record(AuditEntry.tenant("catalog.bundle.updated", tenant, "product", productId).with(Map.of("components", components.size())));
        return view(bundle);
    }

    /** Components of the products' bundles for the storefront (empty for products that are not bundles). */
    @Transactional(readOnly = true)
    public List<PublicItem> publicItems(UUID productId) {
        return jdbc.query("""
                select p.name, case when p.status = 'ACTIVE' and (p.release_at is null or p.release_at <= now()) then p.slug end as slug,
                       cv.option_values_json, bc.quantity
                from bundle_components bc
                join product_variants bv on bv.id = bc.bundle_variant_id
                join product_variants cv on cv.id = bc.component_variant_id
                join products p on p.id = cv.product_id
                where bc.tenant_id = ? and bv.product_id = ? order by bc.position
                """, (rs, i) -> new PublicItem(rs.getString(1), rs.getString(2), title(rs.getString(3)), rs.getInt(4)),
                TenantContext.requireTenantId(), productId);
    }

    /** One part to pack for one set of a bundle (order detail, packing slip). */
    public record PackPart(String name, String variantTitle, String sku, int quantity) {
    }

    /** What goes into one set of each of these variants that is a bundle; variants that are not bundles are absent. */
    @Transactional(readOnly = true)
    public Map<UUID, List<PackPart>> packParts(Collection<UUID> variantIds) {
        if (variantIds.isEmpty()) return Map.of();
        Map<UUID, List<PackPart>> out = new LinkedHashMap<>();
        jdbc.query("""
                select bc.bundle_variant_id, p.name, cv.option_values_json, cv.sku, bc.quantity
                from bundle_components bc
                join product_variants cv on cv.id = bc.component_variant_id
                join products p on p.id = cv.product_id
                where bc.tenant_id = ? and bc.bundle_variant_id = any(?) order by bc.bundle_variant_id, bc.position
                """, rs -> {
            out.computeIfAbsent(rs.getObject(1, UUID.class), k -> new ArrayList<>())
                    .add(new PackPart(rs.getString(2), title(rs.getString(3)), rs.getString(4), rs.getInt(5)));
        }, TenantContext.requireTenantId(), variantIds.toArray(UUID[]::new));
        return out;
    }

    /** A component cannot disappear from under its bundles: the merchant removes it from them first. */
    @Override
    public void beforeDelete(UUID productId) {
        List<String> names = jdbc.queryForList("""
                select distinct bp.name from bundle_components bc
                join product_variants cv on cv.id = bc.component_variant_id
                join product_variants bv on bv.id = bc.bundle_variant_id join products bp on bp.id = bv.product_id
                where bc.tenant_id = ? and cv.product_id = ? order by bp.name
                """, String.class, TenantContext.requireTenantId(), productId);
        if (!names.isEmpty()) {
            throw new ConflictException("PRODUCT_IN_BUNDLE", "Produkt jest składnikiem zestawu: " + String.join(", ", names)
                    + ". Usuń go najpierw z zestawu.");
        }
    }

    private UUID onlyVariant(UUID productId, boolean forChange) {
        record P(String type, int variants, UUID variant) {
        }
        P p = jdbc.query("""
                select p.type, (select count(*) from product_variants v where v.product_id = p.id)::int,
                       (select v.id from product_variants v where v.product_id = p.id order by v.position limit 1)
                from products p where p.tenant_id = ? and p.id = ?
                """, (rs, i) -> new P(rs.getString(1), rs.getInt(2), rs.getObject(3, UUID.class)), TenantContext.requireTenantId(), productId)
                .stream().findFirst().orElseThrow(() -> new NotFoundException("Nie znaleziono produktu."));
        if (forChange && !"PHYSICAL".equals(p.type())) throw new BusinessRuleException("BUNDLE_DIGITAL", "Zestaw może być tylko produktem fizycznym.");
        if (forChange && p.variants() != 1) {
            throw new BusinessRuleException("BUNDLE_ONE_VARIANT", "Zestaw może mieć tylko jeden wariant. Usuń opcje produktu, a warianty utwórz jako osobne zestawy.");
        }
        return p.variant();
    }

    private BundleView view(UUID bundle) {
        if (bundle == null) return new BundleView(List.of(), 0, null);
        List<ComponentView> components = jdbc.query("""
                select cv.id, p.id as product_id, p.name, cv.option_values_json, cv.sku, bc.quantity, cv.price_minor,
                       case when i.variant_id is null then null else greatest(i.on_hand - i.reserved, 0) end as available, p.status
                from bundle_components bc
                join product_variants cv on cv.id = bc.component_variant_id
                join products p on p.id = cv.product_id
                left join inventory_items i on i.variant_id = cv.id
                where bc.tenant_id = ? and bc.bundle_variant_id = ? order by bc.position
                """, (rs, i) -> new ComponentView(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class), rs.getString(3), title(rs.getString(4)),
                rs.getString(5), rs.getInt(6), rs.getLong(7), rs.getObject(8) == null ? null : rs.getInt(8),
                ProductStatus.valueOf(rs.getString(9))), TenantContext.requireTenantId(), bundle);
        if (components.isEmpty()) return new BundleView(List.of(), 0, null);
        long price = components.stream().mapToLong(c -> c.priceMinor() * c.quantity()).sum();
        Integer available = null;
        for (ComponentView c : components) {
            if (c.available() == null) continue;
            int sets = c.available() / c.quantity();
            available = available == null ? sets : Math.min(available, sets);
        }
        return new BundleView(components, price, available);
    }

    private static boolean sameComposition(List<ComponentView> before, List<ComponentInput> after) {
        if (before.size() != after.size()) return false;
        Map<UUID, Integer> b = new HashMap<>();
        before.forEach(c -> b.put(c.variantId(), c.quantity()));
        return after.stream().allMatch(c -> Integer.valueOf(c.quantity()).equals(b.get(c.variantId())));
    }

    private String title(String optionValuesJson) {
        return inventory.variantTitle(optionValuesJson);
    }
}
