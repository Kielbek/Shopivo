package pl.shopivo.orders;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pl.shopivo.catalog.CatalogLookup;
import pl.shopivo.catalog.CatalogLookup.VariantSnapshot;
import pl.shopivo.catalog.ProductStatus;
import pl.shopivo.catalog.ProductType;
import pl.shopivo.orders.OrderModel.CartLine;
import pl.shopivo.orders.OrderModel.CartView;
import pl.shopivo.shared.crypto.Tokens;
import pl.shopivo.shared.error.BusinessRuleException;
import pl.shopivo.shared.error.NotFoundException;
import pl.shopivo.shared.persistence.UuidV7;
import pl.shopivo.shared.tenancy.TenantContext;
import pl.shopivo.stores.Stores;

/**
 * Storefront carts. A cart is addressed by a random token held by the browser (only its hash is stored); prices and
 * availability are always read from the catalogue, never from the client.
 */
@Service
public class Carts {

    static final int MAX_LINES = 100;
    static final int MAX_QUANTITY = 999;

    private final JdbcTemplate jdbc;
    private final CatalogLookup catalog;
    private final Stores stores;
    private final pl.shopivo.catalog.PublicCatalog cards;

    private final DiscountCodes codes;

    private final pl.shopivo.stores.StorePreferences preferences;
    private final GiftCards giftCards;
    private final pl.shopivo.stores.StoreCurrencies currencies;

    Carts(JdbcTemplate jdbc, CatalogLookup catalog, Stores stores, pl.shopivo.catalog.PublicCatalog cards, DiscountCodes codes,
            pl.shopivo.stores.StorePreferences preferences, GiftCards giftCards, pl.shopivo.stores.StoreCurrencies currencies) {
        this.currencies = currencies;
        this.giftCards = giftCards;
        this.preferences = preferences;
        this.codes = codes;
        this.cards = cards;
        this.jdbc = jdbc;
        this.catalog = catalog;
        this.stores = stores;
    }

    public record NewCart(String token, CartView cart) {
    }

    record CartRow(UUID id, String status, UUID orderId) {
    }

    /** Applies a discount code typed by the customer; refused (not stored) when it does not apply to this cart. */
    @Transactional
    public CartView applyCode(String token, String typed) {
        CartRow cart = lockForChange(token);
        // One field for both: a gift card code has its own form (16 characters) and is tried first
        if (GiftCards.looksLikeCode(typed)) {
            UUID card = giftCards.find(typed);
            if (card != null) {
                boolean buysCards = Boolean.TRUE.equals(jdbc.queryForObject("""
                        select exists(select 1 from cart_items ci join product_variants v on v.id = ci.variant_id join products p on p.id = v.product_id
                        where ci.cart_id = ? and ci.selected and p.gift_card)""", Boolean.class, cart.id()));
                if (buysCards) throw new BusinessRuleException("GIFT_CARD_FOR_GIFT_CARD", "Karty podarunkowej nie można kupić inną kartą podarunkową.");
                GiftCards.CartCard c = giftCards.forCart(card);
                if (c.problem() != null) throw new BusinessRuleException("GIFT_CARD_NOT_USABLE", c.problem());
                jdbc.update("update carts set gift_card_id = ?, updated_at = now() where id = ? and tenant_id = ?", card, cart.id(), TenantContext.requireTenantId());
                return view(cart.id());
            }
        }
        // The store switched the code field off (Sklep i zakupy → Koszyk i zamówienie)
        if (!preferences.current().checkout().discountCodes()) {
            throw new BusinessRuleException("DISCOUNT_CODES_OFF", "Ten sklep nie przyjmuje kodów rabatowych.");
        }
        // After a plan downgrade the store's codes stop working; the customer sees the same message as for a wrong code.
        DiscountCodes.Found found = codes.inPlan() ? codes.find(typed) : null;
        if (found == null) throw new BusinessRuleException("DISCOUNT_CODE_NOT_FOUND", "Nie ma takiego kodu rabatowego. Sprawdź pisownię.");
        DiscountCodes.Result r = codes.evaluate(found.codeId(), found.uniqueId(), discountLines(cart.id()), null);
        if (!r.ok()) throw new BusinessRuleException("DISCOUNT_CODE_NOT_APPLICABLE", r.problem());
        jdbc.update("update carts set discount_code_id = ?, discount_unique_code_id = ?, updated_at = now() where id = ? and tenant_id = ?",
                found.codeId(), found.uniqueId(), cart.id(), TenantContext.requireTenantId());
        return view(cart.id());
    }

    @Transactional
    public CartView removeGiftCard(String token) {
        CartRow cart = lockForChange(token);
        jdbc.update("update carts set gift_card_id = null, updated_at = now() where id = ? and tenant_id = ?", cart.id(), TenantContext.requireTenantId());
        return view(cart.id());
    }

    /** The gift card typed at checkout (null = none). */
    UUID giftCardOf(UUID cartId) {
        List<UUID> ids = jdbc.queryForList("select gift_card_id from carts where id = ? and tenant_id = ?", UUID.class, cartId, TenantContext.requireTenantId());
        return ids.isEmpty() ? null : ids.getFirst();
    }

    @Transactional
    public CartView removeCode(String token) {
        CartRow cart = lockForChange(token);
        jdbc.update("update carts set discount_code_id = null, discount_unique_code_id = null, updated_at = now() where id = ? and tenant_id = ?", cart.id(),
                TenantContext.requireTenantId());
        return view(cart.id());
    }

    /** The code applied to a cart (null = none, also while the store does not take codes). */
    UUID codeOf(UUID cartId) {
        if (!preferences.current().checkout().discountCodes()) return null;
        List<UUID> ids = jdbc.queryForList("select discount_code_id from carts where id = ? and tenant_id = ?", UUID.class,
                cartId, TenantContext.requireTenantId());
        return ids.isEmpty() ? null : ids.getFirst();
    }

    /** The single-use code typed into the cart (null = none, or the discount's own code). */
    UUID uniqueCodeOf(UUID cartId) {
        List<UUID> ids = jdbc.queryForList("select discount_unique_code_id from carts where id = ? and tenant_id = ?", UUID.class,
                cartId, TenantContext.requireTenantId());
        return ids.isEmpty() ? null : ids.getFirst();
    }

    /** Available cart lines at current prices (timed promotions included), as discount codes see them. */
    List<DiscountCodes.Line> discountLines(UUID cartId) {
        return discountLines(items(cartId));
    }

    private List<DiscountCodes.Line> discountLines(List<Item> all) {
        List<Item> items = all.stream().filter(Item::selected).toList();
        Map<UUID, VariantSnapshot> variants = catalog.variants(items.stream().map(Item::variantId).toList());
        boolean grossPrices = stores.currentSettings().pricesIncludeTax();
        List<DiscountCodes.Line> out = new ArrayList<>();
        for (Item item : items) {
            VariantSnapshot v = variants.get(item.variantId());
            if (v == null || v.status() != ProductStatus.ACTIVE || !v.released() || !v.canSell(item.quantity())) continue;
            if (v.giftCard()) continue; // a gift card is sold at its value: no discount on it
            out.add(line(v, item.quantity(), grossPrices));
        }
        return out;
    }

    static DiscountCodes.Line line(VariantSnapshot v, int quantity, boolean grossPrices) {
        return new DiscountCodes.Line(v.variantId(), v.productId(), quantity, OrderPlacement.grossUnitPrice(v, grossPrices),
                v.compareAtMinor() != null && v.compareAtMinor() > v.priceMinor());
    }

    record Item(UUID variantId, int quantity, boolean selected) {
    }

    @Transactional
    public NewCart create() {
        String token = Tokens.newToken();
        String currency = currencies.current();
        jdbc.update("insert into carts (id, tenant_id, token_hash, currency) values (?, ?, ?, ?)", UuidV7.generate(),
                TenantContext.requireTenantId(), Tokens.sha256(token), currency);
        return new NewCart(token, new CartView(currency, List.of(), 0, 0, false));
    }

    /** A cart by id (for the reminder e-mail; the id never leaves the server). */
    CartView viewById(UUID cartId) {
        return view(cartId);
    }

    @Transactional(readOnly = true)
    public CartView view(String token) {
        return view(open(token).id());
    }

    /** The store's limit of pieces of one product in an order (Ustawienia → Sklep i zakupy → Koszyk i zamówienie). */
    void checkLimit(int quantity) {
        Integer max = preferences.current().checkout().maxQuantity();
        if (max != null && quantity > max) throw quantityLimit(max);
    }

    static BusinessRuleException quantityLimit(int max) {
        return new BusinessRuleException("QUANTITY_LIMIT", "W jednym zamówieniu możesz kupić najwyżej " + max + " szt. tego produktu.",
                java.util.Map.of("max", max));
    }

    @Transactional
    public CartView add(String token, UUID variantId, int quantity) {
        return add(token, variantId, quantity, null);
    }

    /**
     * Adds a line; {@code source} says which recommendation it came from (SIMILAR, TOGETHER, CART, FOR_YOU, RECENT) or null. A line keeps
     * the first source it got, so adding more of it later from the product page does not erase where it came from.
     */
    @Transactional
    public CartView add(String token, UUID variantId, int quantity, String source) {
        CartRow cart = lockForChange(token);
        if (quantity < 1 || quantity > MAX_QUANTITY) throw new BusinessRuleException("INVALID_QUANTITY", "Nieprawidłowa ilość.");
        int current = items(cart.id()).stream().filter(i -> i.variantId().equals(variantId)).mapToInt(Item::quantity).findFirst().orElse(0);
        if (current == 0 && items(cart.id()).size() >= MAX_LINES) {
            throw new BusinessRuleException("CART_FULL", "Koszyk może zawierać najwyżej " + MAX_LINES + " pozycji.");
        }
        checkLimit(current + quantity);
        setQuantity(cart, variantId, Math.min(current + quantity, MAX_QUANTITY), source);
        return view(cart.id());
    }

    @Transactional
    public CartView update(String token, UUID variantId, int quantity) {
        CartRow cart = lockForChange(token);
        if (quantity < 0 || quantity > MAX_QUANTITY) throw new BusinessRuleException("INVALID_QUANTITY", "Nieprawidłowa ilość.");
        if (quantity == 0) {
            jdbc.update("delete from cart_items where cart_id = ? and variant_id = ? and tenant_id = ?", cart.id(), variantId,
                    TenantContext.requireTenantId());
            touch(cart.id());
        } else {
            checkLimit(quantity);
            setQuantity(cart, variantId, quantity, null);
        }
        return view(cart.id());
    }

    private void setQuantity(CartRow cart, UUID variantId, int quantity, String source) {
        VariantSnapshot v = catalog.variants(List.of(variantId)).get(variantId);
        if (v == null || v.status() != ProductStatus.ACTIVE) {
            throw new NotFoundException("Ten produkt nie jest dostępny.");
        }
        if (!v.released()) throw notReleased(v);
        if (!v.canSell(quantity)) {
            throw new BusinessRuleException("INSUFFICIENT_STOCK", v.available() == null || v.available() <= 0
                    ? "Produkt „" + v.productName() + "” jest niedostępny."
                    : "Dostępnych jest tylko " + v.available() + " szt. produktu „" + v.productName() + "”.",
                    Map.of("available", Math.max(v.available() == null ? 0 : v.available(), 0)));
        }
        jdbc.update("""
                insert into cart_items (cart_id, tenant_id, variant_id, quantity, source) values (?, ?, ?, ?, ?)
                on conflict (cart_id, variant_id) do update set quantity = excluded.quantity, source = coalesce(cart_items.source, excluded.source)
                """, cart.id(), TenantContext.requireTenantId(), variantId, quantity, source);
        touch(cart.id());
    }

    /** Locks an open cart for checkout. */
    @Transactional
    CartRow lockOpen(String token) {
        List<CartRow> rows = jdbc.query("select id, status, order_id from carts where token_hash = ? and tenant_id = ? for update",
                (rs, i) -> new CartRow(rs.getObject(1, UUID.class), rs.getString(2), rs.getObject(3, UUID.class)),
                Tokens.sha256(token == null ? "" : token), TenantContext.requireTenantId());
        if (rows.isEmpty()) throw new NotFoundException("Nie znaleziono koszyka.");
        return rows.getFirst();
    }

    List<Item> items(UUID cartId) {
        return jdbc.query("select variant_id, quantity, selected from cart_items where cart_id = ? and tenant_id = ? order by added_at",
                (rs, i) -> new Item(rs.getObject(1, UUID.class), rs.getInt(2), rs.getBoolean(3)), cartId, TenantContext.requireTenantId());
    }

    private CartRow lockForChange(String token) {
        CartRow row = lockOpen(token);
        if (!"OPEN".equals(row.status())) throw new NotFoundException("Nie znaleziono koszyka.");
        return row;
    }

    @Transactional
    public CartView select(String token, List<UUID> variantIds) {
        UUID id = lockForChange(token).id();
        var selected = new java.util.HashSet<>(variantIds);
        var all = items(id);
        if (!all.stream().map(Item::variantId).toList().containsAll(selected)) {
            throw new BusinessRuleException("CART_CHANGED", "Koszyk się zmienił. Odśwież stronę.");
        }
        var changes = all.stream().filter(i -> i.selected() != selected.contains(i.variantId())).toList();
        if (!changes.isEmpty()) {
            UUID tenant = TenantContext.requireTenantId();
            jdbc.batchUpdate("update cart_items set selected = ? where cart_id = ? and tenant_id = ? and variant_id = ?",
                    changes, MAX_LINES, (ps, item) -> {
                        ps.setBoolean(1, selected.contains(item.variantId()));
                        ps.setObject(2, id);
                        ps.setObject(3, tenant);
                        ps.setObject(4, item.variantId());
                    });
            touch(id);
        }
        return view(id);
    }

    // Within the locked checkout transaction. The original token stays converted to prevent duplicate orders.
    String moveRemaining(UUID cartId) {
        UUID tenant = TenantContext.requireTenantId();
        String token = Tokens.newToken();
        UUID next = UuidV7.generate();
        jdbc.update("insert into carts (id, tenant_id, token_hash, currency) values (?, ?, ?, ?)",
                next, tenant, Tokens.sha256(token), currencies.current());
        jdbc.update("update cart_items set cart_id = ?, selected = true where cart_id = ? and tenant_id = ? and not selected",
                next, cartId, tenant);
        return token;
    }

    void markConverted(UUID cartId, UUID orderId) {
        // Which order lines came from recommendations (for "Sprzedaż z poleceń")
        jdbc.update("""
                update order_items oi set source = ci.source from cart_items ci
                where ci.cart_id = ? and ci.tenant_id = ? and ci.source is not null and oi.order_id = ? and oi.tenant_id = ci.tenant_id
                  and oi.variant_id = ci.variant_id
                """, cartId, TenantContext.requireTenantId(), orderId);
        jdbc.update("update carts set status = 'CONVERTED', order_id = ?, updated_at = now() where id = ? and tenant_id = ?",
                orderId, cartId, TenantContext.requireTenantId());
    }

    private CartRow open(String token) {
        List<CartRow> rows = jdbc.query("select id, status, order_id from carts where token_hash = ? and tenant_id = ?",
                (rs, i) -> new CartRow(rs.getObject(1, UUID.class), rs.getString(2), rs.getObject(3, UUID.class)),
                Tokens.sha256(token == null ? "" : token), TenantContext.requireTenantId());
        if (rows.isEmpty() || !"OPEN".equals(rows.getFirst().status())) {
            throw new NotFoundException("Nie znaleziono koszyka.");
        }
        return rows.getFirst();
    }

    /** Also records the currency the customer shops in now (the storefront may switch it; prices follow). */
    private void touch(UUID cartId) {
        jdbc.update("update carts set updated_at = now(), currency = ? where id = ?", currencies.current(), cartId);
    }

    private CartView view(UUID cartId) {
        List<Item> items = items(cartId);
        Map<UUID, VariantSnapshot> variants = catalog.variants(items.stream().map(Item::variantId).toList());
        boolean grossPrices = stores.currentSettings().pricesIncludeTax();
        List<CartLine> lines = new ArrayList<>();
        long subtotal = 0;
        int count = 0;
        boolean ready = items.stream().anyMatch(Item::selected);
        boolean requiresShipping = false;
        String currency = currencies.current();
        Map<UUID, String[]> unpriced = unpriced(items.stream().map(Item::variantId).filter(id -> !variants.containsKey(id)).toList());
        Map<UUID, pl.shopivo.catalog.PublicCatalog.ProductCard> shown = new java.util.HashMap<>();
        for (var c : cards.cards(variants.values().stream().map(VariantSnapshot::productId).distinct().toList())) shown.put(c.id(), c);
        for (Item item : items) {
            VariantSnapshot v = variants.get(item.variantId());
            if (v == null) {
                if (item.selected()) ready = false;
                // No price in the customer's currency: shown as unavailable, never sold at a guessed price
                String[] u = unpriced.get(item.variantId());
                if (u != null) {
                    lines.add(new CartLine(item.variantId(), UUID.fromString(u[0]), u[1], u[2], u[3], item.quantity(), 0, null, 0, false, null, u[4], null, null));
                }
                continue;
            }
            requiresShipping |= item.selected() && v.type() == ProductType.PHYSICAL;
            boolean available = v.status() == ProductStatus.ACTIVE && v.released() && v.canSell(item.quantity());
            long unit = OrderPlacement.grossUnitPrice(v, grossPrices);
            long line = unit * item.quantity();
            // the name in the customer's language (the product card comes from the storefront catalogue)
            String name = shown.containsKey(v.productId()) ? shown.get(v.productId()).name() : v.productName();
            lines.add(new CartLine(v.variantId(), v.productId(), name, v.variantTitle(), v.sku(), item.quantity(), unit,
                    v.compareAtMinor() == null ? null : OrderPlacement.grossCompareAt(v, grossPrices), line, available,
                    v.trackInventory() && !v.allowBackorder() ? v.available() : null,
                    shown.containsKey(v.productId()) ? shown.get(v.productId()).slug() : null,
                    shown.containsKey(v.productId()) ? shown.get(v.productId()).imageUrl() : null,
                    shown.containsKey(v.productId()) ? shown.get(v.productId()).imageColor() : null));
            if (available) {
                if (item.selected()) subtotal += line;
                count += item.quantity();
            } else if (item.selected()) {
                ready = false;
            }
        }
        OrderModel.CartDiscount discount = null;
        // The typed code, or else the automatic discount that gives the most
        DiscountCodes.Result r = codes.best(codeOf(cartId), uniqueCodeOf(cartId), discountLines(items), null);
        if (r != null && r.name() != null) {
            discount = new OrderModel.CartDiscount(r.code(), r.label(), r.discountMinor(), r.freeShipping(), r.problem(), r.automatic(), r.name(),
                    r.freeShippingMaxMinor());
        }
        var checkout = preferences.current().checkout();
        Long minOrder = checkout.minOrderMinor(); // already in the customer's currency
        Long missing = minOrder != null && !lines.isEmpty() && subtotal < minOrder ? minOrder - subtotal : null;
        if (missing != null) ready = false;
        GiftCards.CartCard card = giftCards.forCart(giftCardOf(cartId));
        OrderModel.CartGiftCard giftCard = card == null ? null : new OrderModel.CartGiftCard(card.last4(), card.balanceMinor(), card.problem());
        return new CartView(currency, lines, count, subtotal, ready, discount, missing, checkout.maxQuantity(), giftCard,
                card != null || (!currencies.foreign() && giftCards.anyActive()), requiresShipping,
                items.stream().filter(i -> !i.selected()).map(Item::variantId).toList());
    }

    /** Variants of the cart without a price in the customer's currency: product id, name, variant title, sku, slug. */
    private Map<UUID, String[]> unpriced(List<UUID> ids) {
        Map<UUID, String[]> out = new java.util.HashMap<>();
        if (ids.isEmpty()) return out;
        jdbc.query("""
                select v.id, p.id as product_id, p.name, v.option_values_json, v.sku, p.slug from product_variants v join products p on p.id = v.product_id
                where v.tenant_id = ? and v.id = any(?)
                """, rs -> {
                    out.put(rs.getObject(1, UUID.class), new String[] {rs.getString(2), rs.getString(3), catalog.variantTitle(rs.getString(4)), rs.getString(5),
                            rs.getString(6)});
                }, TenantContext.requireTenantId(), ids.toArray(UUID[]::new));
        return out;
    }

    private static final java.time.format.DateTimeFormatter RELEASE_LABEL =
            java.time.format.DateTimeFormatter.ofPattern("d MMMM yyyy, HH:mm", java.util.Locale.forLanguageTag("pl-PL")).withZone(java.time.ZoneId.of("Europe/Warsaw"));

    /** A drop that has not started yet: the time comes from the server's clock, not the customer's. */
    static BusinessRuleException notReleased(VariantSnapshot v) {
        return new BusinessRuleException("PRODUCT_NOT_RELEASED", "„" + v.productName() + "” będzie dostępny od " + RELEASE_LABEL.format(v.releaseAt()) + ".",
                Map.of("releaseAt", v.releaseAt().toString()));
    }
}
