package pl.shopivo.marketplaces;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Pattern;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;
import pl.shopivo.audit.AuditEntry;
import pl.shopivo.audit.AuditLog;
import pl.shopivo.catalog.Inventory;
import pl.shopivo.catalog.MovementReason;
import pl.shopivo.marketplaces.internal.BaseLinkerClient;
import pl.shopivo.marketplaces.internal.BaseLinkerClient.BaseLinkerException;
import pl.shopivo.shared.crypto.SecretEncryptor;
import pl.shopivo.shared.error.BusinessRuleException;
import pl.shopivo.shared.error.ConflictException;
import pl.shopivo.shared.error.NotFoundException;
import pl.shopivo.shared.tenancy.TenantContext;
import pl.shopivo.stores.Stores;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;

/**
 * BaseLinker on the merchant's own account (their API token, stored encrypted). One synchronisation:
 * <ol>
 *   <li><b>marketplace sales</b> — confirmed BaseLinker orders since the last run lower the Shopivo stock of the linked
 *   variants (each order line once);</li>
 *   <li><b>products</b> — active, released products are added to (or updated in) the chosen BaseLinker catalogue: name,
 *   description, SKU, EAN, VAT, weight, pictures; a product with options becomes a parent with variants. Only products
 *   that changed since the last run are sent again (rate limit: 100 requests a minute);</li>
 *   <li><b>prices and stock</b> of every linked variant, in bulk — the price customers pay in the store (promotions
 *   included, gross) into the chosen price group, the free stock into the chosen warehouse.</li>
 * </ol>
 */
@Service
public class BaseLinker {

    /** Product writes per run (the API allows 100 requests a minute); the rest follows in the next run. */
    static final int PRODUCT_WRITES_PER_RUN = 60;
    static final int ORDER_PAGES_PER_RUN = 5;

    private final JdbcTemplate jdbc;
    private final TransactionTemplate tx;
    private final BaseLinkerClient api;
    private final SecretEncryptor encryptor;
    private final Inventory inventory;
    private final Stores stores;
    private final AuditLog auditLog;
    private final JsonMapper json;
    private final pl.shopivo.media.Media media;
    private final String urlTemplate;
    /** Owner type of product pictures in the media library. */
    private static final String PRODUCT_IMAGES = "PRODUCT";

    BaseLinker(JdbcTemplate jdbc, TransactionTemplate tx, BaseLinkerClient api, SecretEncryptor encryptor, Inventory inventory, Stores stores,
            AuditLog auditLog, JsonMapper json, pl.shopivo.media.Media media, @Value("${shopivo.storefront-url-template:https://{host}}") String urlTemplate) {
        this.jdbc = jdbc;
        this.tx = tx;
        this.api = api;
        this.encryptor = encryptor;
        this.inventory = inventory;
        this.stores = stores;
        this.auditLog = auditLog;
        this.json = json;
        this.media = media;
        this.urlTemplate = urlTemplate;
    }

    public record Settings(boolean connected, Long inventoryId, Long priceGroupId, String warehouseId, boolean enabled, Instant lastSyncAt,
            String lastSyncStatus, String lastSyncMessage, int linkedProducts, int marketplaceSales, long version) {
    }

    public record Option(String id, String name) {
    }

    /** A BaseLinker catalogue with the price groups and warehouses it has (names from the account). */
    public record Catalogue(long id, String name, boolean isDefault, List<Option> priceGroups, List<Option> warehouses) {
    }

    public record SyncResult(String status, String message, int productsWritten, int productsPending, int variantsUpdated, int salesApplied) {
    }

    private record Account(String token, Long inventoryId, Long priceGroupId, String warehouseId, boolean enabled, Long ordersFrom, long version) {
    }

    private static String aad(UUID tenant) {
        return "baselinker:" + tenant;
    }

    private Account account() {
        UUID tenant = TenantContext.requireTenantId();
        return jdbc.query("select * from baselinker_accounts where tenant_id = ?", (rs, i) -> new Account(
                encryptor.decrypt(rs.getString("token_encrypted"), aad(tenant)),
                (Long) rs.getObject("inventory_id"), (Long) rs.getObject("price_group_id"), rs.getString("warehouse_id"),
                rs.getBoolean("enabled"), (Long) rs.getObject("orders_from"), rs.getLong("version")), tenant).stream().findFirst().orElse(null);
    }

    private Account requireAccount() {
        Account a = account();
        if (a == null) throw new NotFoundException("BaseLinker nie jest połączony.");
        return a;
    }

    public Settings settings() {
        UUID tenant = TenantContext.requireTenantId();
        var row = jdbc.queryForList("select * from baselinker_accounts where tenant_id = ?", tenant);
        if (row.isEmpty()) return new Settings(false, null, null, null, false, null, null, null, 0, 0, -1);
        var r = row.getFirst();
        Integer linked = jdbc.queryForObject("select count(*) from baselinker_products where tenant_id = ? and variant_id is not null", Integer.class, tenant);
        Integer sales = jdbc.queryForObject("select count(distinct bl_order_id) from baselinker_order_lines where tenant_id = ? and applied", Integer.class, tenant);
        java.sql.Timestamp at = (java.sql.Timestamp) r.get("last_sync_at");
        return new Settings(true, (Long) r.get("inventory_id"), (Long) r.get("price_group_id"), (String) r.get("warehouse_id"),
                (Boolean) r.get("enabled"), at == null ? null : at.toInstant(), (String) r.get("last_sync_status"), (String) r.get("last_sync_message"),
                linked == null ? 0 : linked, sales == null ? 0 : sales, ((Number) r.get("version")).longValue());
    }

    private static final Pattern TOKEN = Pattern.compile("^[A-Za-z0-9-]{8,200}$");

    /**
     * Saves the token after checking it against the API. Marketplace sales are counted from now on (earlier orders were
     * already handled outside Shopivo).
     */
    public List<Catalogue> connect(String token, UUID actor) {
        String t = token == null ? "" : token.strip();
        if (!TOKEN.matcher(t).matches()) throw new BusinessRuleException("INVALID_TOKEN", "Wklej token API z BaseLinkera (Moje konto → API).");
        List<Catalogue> catalogues = catalogues(t);
        UUID tenant = TenantContext.requireTenantId();
        tx.executeWithoutResult(s -> {
            jdbc.update("""
                    insert into baselinker_accounts (tenant_id, token_encrypted, orders_from) values (?, ?, ?)
                    on conflict (tenant_id) do update set token_encrypted = excluded.token_encrypted, updated_at = now(), version = baselinker_accounts.version + 1
                    """, tenant, encryptor.encrypt(t, aad(tenant)), Instant.now().getEpochSecond());
            auditLog.record(AuditEntry.tenant("baselinker.connected", tenant, "integration", "baselinker"));
        });
        return catalogues;
    }

    public List<Catalogue> catalogues() {
        return catalogues(requireAccount().token());
    }

    private List<Catalogue> catalogues(String token) {
        JsonNode inv = call(token, "getInventories", api.params());
        Map<String, String> groupNames = new HashMap<>();
        call(token, "getInventoryPriceGroups", api.params()).path("price_groups")
                .forEach(g -> groupNames.put(g.path("price_group_id").asString(), g.path("name").asString() + " (" + g.path("currency").asString("") + ")"));
        Map<String, String> warehouseNames = new HashMap<>();
        call(token, "getInventoryWarehouses", api.params()).path("warehouses").forEach(w -> {
            if ("bl".equals(w.path("warehouse_type").asString())) warehouseNames.put("bl_" + w.path("warehouse_id").asString(), w.path("name").asString());
        });
        List<Catalogue> out = new ArrayList<>();
        for (JsonNode c : inv.path("inventories")) {
            List<Option> groups = new ArrayList<>();
            c.path("price_groups").forEach(g -> groups.add(new Option(g.asString(), groupNames.getOrDefault(g.asString(), "Grupa " + g.asString()))));
            // stock can be written only to BaseLinker's own warehouses (bl_…)
            List<Option> warehouses = new ArrayList<>();
            c.path("warehouses").forEach(w -> {
                if (w.asString().startsWith("bl_")) warehouses.add(new Option(w.asString(), warehouseNames.getOrDefault(w.asString(), w.asString())));
            });
            out.add(new Catalogue(c.path("inventory_id").asLong(), c.path("name").asString(), c.path("is_default").asBoolean(), groups, warehouses));
        }
        return out;
    }

    /** Catalogue, price group and warehouse the store writes to; checked against the account. */
    public Settings configure(long inventoryId, long priceGroupId, String warehouseId, boolean enabled, long version, UUID actor) {
        Account a = requireAccount();
        Catalogue c = catalogues(a.token()).stream().filter(x -> x.id() == inventoryId).findFirst()
                .orElseThrow(() -> new BusinessRuleException("INVALID_CATALOGUE", "Wybierz katalog z Twojego BaseLinkera."));
        if (c.priceGroups().stream().noneMatch(g -> g.id().equals(String.valueOf(priceGroupId)))) {
            throw new BusinessRuleException("INVALID_PRICE_GROUP", "Wybierz grupę cenową tego katalogu.");
        }
        if (c.warehouses().stream().noneMatch(w -> w.id().equals(warehouseId))) {
            throw new BusinessRuleException("INVALID_WAREHOUSE", "Wybierz magazyn tego katalogu.");
        }
        UUID tenant = TenantContext.requireTenantId();
        boolean changedCatalogue = a.inventoryId() != null && a.inventoryId() != inventoryId;
        tx.executeWithoutResult(s -> {
            int n = jdbc.update("""
                    update baselinker_accounts set inventory_id = ?, price_group_id = ?, warehouse_id = ?, enabled = ?, updated_at = now(),
                    version = version + 1 where tenant_id = ? and version = ?
                    """, inventoryId, priceGroupId, warehouseId, enabled, tenant, version);
            if (n == 0) throw new ConflictException("VERSION_CONFLICT", "Ustawienia BaseLinkera zmieniono w innym oknie. Odśwież stronę.");
            // another catalogue: its products are new there
            if (changedCatalogue) jdbc.update("delete from baselinker_products where tenant_id = ?", tenant);
            auditLog.record(AuditEntry.tenant("baselinker.configured", tenant, "integration", "baselinker")
                    .with(Map.of("enabled", enabled)));
        });
        return settings();
    }

    public void disconnect(UUID actor) {
        UUID tenant = TenantContext.requireTenantId();
        tx.executeWithoutResult(s -> {
            jdbc.update("delete from baselinker_products where tenant_id = ?", tenant);
            if (jdbc.update("delete from baselinker_accounts where tenant_id = ?", tenant) == 0) throw new NotFoundException("BaseLinker nie jest połączony.");
            auditLog.record(AuditEntry.tenant("baselinker.disconnected", tenant, "integration", "baselinker"));
        });
    }

    private JsonNode call(String token, String method, ObjectNode params) {
        try {
            return api.call(token, method, params);
        } catch (BaseLinkerException e) {
            throw new BusinessRuleException("BASELINKER_" + e.code(), e.getMessage());
        }
    }

    // ---- synchronisation --------------------------------------------------------------------------------------------

    /** One run for the current store (also from "Synchronizuj teraz"); the outcome is stored for the panel. */
    public SyncResult sync() {
        Account a = requireAccount();
        if (a.inventoryId() == null || a.priceGroupId() == null || a.warehouseId() == null) {
            throw new BusinessRuleException("BASELINKER_NOT_CONFIGURED", "Wybierz katalog, grupę cenową i magazyn BaseLinkera.");
        }
        SyncResult result;
        try {
            int sales = applyMarketplaceSales(a);
            int[] products = pushProducts(a);
            int variants = pushPricesAndStock(a);
            String status = products[1] > 0 ? "WARNING" : "OK";
            String message = products[1] > 0
                    ? "Wysłano część produktów (" + products[0] + "), kolejne " + products[1] + " w następnej synchronizacji."
                    : "Produkty, ceny i stany są aktualne.";
            result = new SyncResult(status, message, products[0], products[1], variants, sales);
        } catch (BaseLinkerException e) {
            result = new SyncResult("ERROR", e.getMessage(), 0, 0, 0, 0);
        }
        SyncResult r = result;
        jdbc.update("update baselinker_accounts set last_sync_at = now(), last_sync_status = ?, last_sync_message = ? where tenant_id = ?",
                r.status(), r.message(), TenantContext.requireTenantId());
        return r;
    }

    /** Stores with the synchronisation switched on (run by the scheduler, each in its own tenant context). */
    public List<UUID> enabledStores() {
        return TenantContext.callAsSystem(() -> tx.execute(s -> jdbc.query(
                "select tenant_id from baselinker_accounts where enabled and inventory_id is not null order by last_sync_at nulls first limit 500",
                (rs, i) -> rs.getObject(1, UUID.class))));
    }

    /** Confirmed marketplace orders since the last run: their lines lower the stock of linked variants, once each. */
    private int applyMarketplaceSales(Account a) {
        UUID tenant = TenantContext.requireTenantId();
        Map<Long, UUID> byBlId = new HashMap<>();
        jdbc.query("select bl_product_id, variant_id from baselinker_products where tenant_id = ? and variant_id is not null",
                rs -> {
                    byBlId.put(rs.getLong(1), rs.getObject(2, UUID.class));
                }, tenant);
        long from = a.ordersFrom() == null ? Instant.now().getEpochSecond() : a.ordersFrom();
        int applied = 0;
        for (int page = 0; page < ORDER_PAGES_PER_RUN; page++) {
            ObjectNode p = api.params().put("date_confirmed_from", from + 1).put("get_unconfirmed_orders", false);
            JsonNode orders = api.call(a.token(), "getOrders", p).path("orders");
            long last = from;
            for (JsonNode o : orders) {
                long orderId = o.path("order_id").asLong();
                String source = o.path("order_source").asString("");
                for (JsonNode line : o.path("products")) {
                    UUID variant = variantOf(line, a.inventoryId(), byBlId);
                    int qty = line.path("quantity").asInt(0);
                    if (variant == null || qty <= 0) continue;
                    if (applySale(tenant, orderId, line.path("order_product_id").asLong(), variant, qty, source)) applied++;
                }
                last = Math.max(last, o.path("date_confirmed").asLong(from));
            }
            from = last;
            jdbc.update("update baselinker_accounts set orders_from = ? where tenant_id = ?", from, tenant);
            if (orders.size() < 100) break;
        }
        return applied;
    }

    /** The Shopivo variant behind an order line: a product of the synced catalogue (the variant id when it is one). */
    private static UUID variantOf(JsonNode line, long inventoryId, Map<Long, UUID> byBlId) {
        if (!"db".equals(line.path("storage").asString("")) || line.path("storage_id").asLong(-1) != inventoryId) return null;
        String variant = line.path("variant_id").asString("");
        String product = line.path("product_id").asString("");
        String id = !variant.isBlank() && !"0".equals(variant) ? variant : product;
        try {
            return byBlId.get(Long.parseLong(id));
        } catch (NumberFormatException e) {
            return null;
        }
    }

    private boolean applySale(UUID tenant, long orderId, long orderProductId, UUID variant, int qty, String source) {
        return Boolean.TRUE.equals(tx.execute(s -> {
            int inserted = jdbc.update("""
                    insert into baselinker_order_lines (tenant_id, bl_order_id, bl_order_product_id, variant_id, quantity, order_source, applied)
                    values (?, ?, ?, ?, ?, ?, false) on conflict do nothing
                    """, tenant, orderId, orderProductId, variant, qty, source.length() > 30 ? source.substring(0, 30) : source);
            if (inserted == 0) return false;
            if (inventory.level(variant).isEmpty()) return false; // untracked stock: nothing to lower
            try {
                inventory.change(variant, -qty, MovementReason.SALE, "Sprzedaż przez BaseLinker" + (source.isBlank() ? "" : " (" + source + ")"),
                        "BL-" + orderId, null);
            } catch (BusinessRuleException e) {
                // not enough free stock (already reserved by store orders): recorded, shown as a warning
                return false;
            }
            jdbc.update("update baselinker_order_lines set applied = true where tenant_id = ? and bl_order_id = ? and bl_order_product_id = ?",
                    tenant, orderId, orderProductId);
            return true;
        }));
    }

    private record Variant(UUID id, String title, Map<String, String> options, String sku, String ean, long price, int vatBps,
            boolean track, Integer stock, Integer weightGrams) {
    }

    private record Product(UUID id, String name, String description, String brand, int vatBps, List<Variant> variants, List<String> images,
            boolean withOptions) {
    }

    /** Adds or updates (when changed) the store's products in the catalogue; returns {written, still pending}. */
    private int[] pushProducts(Account a) {
        UUID tenant = TenantContext.requireTenantId();
        List<Product> products = products();
        Map<String, Long> links = new HashMap<>();
        Map<String, String> hashes = new HashMap<>();
        jdbc.query("select product_id, variant_id, bl_product_id, data_hash from baselinker_products where tenant_id = ?", rs -> {
            String key = rs.getString(1) + "|" + (rs.getString(2) == null ? "" : rs.getString(2));
            links.put(key, rs.getLong(3));
            hashes.put(key, rs.getString(4));
        }, tenant);
        int written = 0;
        int pending = 0;
        for (Product p : products) {
            String hash = hash(p);
            String parentKey = p.id() + "|" + (p.withOptions() ? "" : p.variants().getFirst().id());
            boolean upToDate = hash.equals(hashes.get(parentKey)) && p.variants().stream().allMatch(v -> links.containsKey(p.id() + "|" + v.id()));
            if (upToDate) continue;
            int calls = 1 + (p.withOptions() ? p.variants().size() : 0);
            if (written + calls > PRODUCT_WRITES_PER_RUN) {
                pending++;
                continue;
            }
            written += calls;
            writeProduct(a, p, hash, links);
        }
        return new int[] {written, pending};
    }

    private void writeProduct(Account a, Product p, String hash, Map<String, Long> links) {
        UUID tenant = TenantContext.requireTenantId();
        if (!p.withOptions()) {
            Variant v = p.variants().getFirst();
            ObjectNode body = productBody(a, p, v, null, links.get(p.id() + "|" + v.id()), p.name());
            long id = api.call(a.token(), "addInventoryProduct", body).path("product_id").asLong();
            link(tenant, p.id(), v.id(), id, hash);
            return;
        }
        ObjectNode parent = productBody(a, p, null, null, links.get(p.id() + "|"), p.name());
        long parentId = api.call(a.token(), "addInventoryProduct", parent).path("product_id").asLong();
        link(tenant, p.id(), null, parentId, hash);
        for (Variant v : p.variants()) {
            ObjectNode child = productBody(a, p, v, parentId, links.get(p.id() + "|" + v.id()), p.name() + " - " + v.title());
            long id = api.call(a.token(), "addInventoryProduct", child).path("product_id").asLong();
            link(tenant, p.id(), v.id(), id, hash);
        }
    }

    private ObjectNode productBody(Account a, Product p, Variant v, Long parentId, Long existingId, String name) {
        ObjectNode b = api.params().put("inventory_id", a.inventoryId());
        if (existingId != null) b.put("product_id", existingId);
        if (parentId != null) b.put("parent_id", parentId);
        b.put("tax_rate", p.vatBps() / 100.0);
        ObjectNode text = b.putObject("text_fields");
        text.put("name", name.length() > 200 ? name.substring(0, 200) : name);
        if (v == null || parentId == null) text.put("description", p.description());
        if (p.brand() != null) text.putObject("features").put("Marka", p.brand());
        if (v != null) {
            if (v.sku() != null) b.put("sku", v.sku());
            if (v.ean() != null) b.put("ean", v.ean());
            if (v.weightGrams() != null) b.put("weight", Math.round(v.weightGrams() / 10.0) / 100.0);
            b.putObject("prices").put(String.valueOf(a.priceGroupId()), v.price() / 100.0);
            if (v.track()) b.putObject("stock").put(a.warehouseId(), Math.max(0, v.stock() == null ? 0 : v.stock()));
            if (parentId != null && !v.options().isEmpty()) {
                ObjectNode features = text.putObject("features");
                v.options().forEach(features::put);
            }
        }
        if (parentId == null && !p.images().isEmpty()) {
            ObjectNode images = b.putObject("images");
            for (int i = 0; i < Math.min(16, p.images().size()); i++) images.put(String.valueOf(i), "url:" + p.images().get(i));
        }
        return b;
    }

    private void link(UUID tenant, UUID productId, UUID variantId, long blId, String hash) {
        tx.executeWithoutResult(s -> {
            if (variantId == null) {
                jdbc.update("delete from baselinker_products where tenant_id = ? and product_id = ? and variant_id is null", tenant, productId);
            } else {
                jdbc.update("delete from baselinker_products where tenant_id = ? and variant_id = ?", tenant, variantId);
            }
            jdbc.update("delete from baselinker_products where tenant_id = ? and bl_product_id = ?", tenant, blId);
            jdbc.update("insert into baselinker_products (tenant_id, product_id, variant_id, bl_product_id, data_hash) values (?, ?, ?, ?, ?)",
                    tenant, productId, variantId, blId, hash);
        });
    }

    /** Prices (what customers pay now) and free stock of every linked variant, in bulk. */
    private int pushPricesAndStock(Account a) {
        UUID tenant = TenantContext.requireTenantId();
        Map<UUID, Variant> variants = new HashMap<>();
        products().forEach(p -> p.variants().forEach(v -> variants.put(v.id(), v)));
        Map<Long, UUID> byBl = new LinkedHashMap<>();
        jdbc.query("select bl_product_id, variant_id from baselinker_products where tenant_id = ? and variant_id is not null order by bl_product_id",
                rs -> {
                    byBl.put(rs.getLong(1), rs.getObject(2, UUID.class));
                }, tenant);
        int updated = 0;
        List<Map.Entry<Long, UUID>> entries = new ArrayList<>(byBl.entrySet());
        for (int from = 0; from < entries.size(); from += 1000) {
            ObjectNode prices = api.params().put("inventory_id", a.inventoryId());
            ObjectNode stock = api.params().put("inventory_id", a.inventoryId());
            ObjectNode pp = prices.putObject("products");
            ObjectNode sp = stock.putObject("products");
            for (var e : entries.subList(from, Math.min(entries.size(), from + 1000))) {
                Variant v = variants.get(e.getValue());
                if (v == null) continue; // product no longer active: left as it is in BaseLinker
                pp.putObject(String.valueOf(e.getKey())).put(String.valueOf(a.priceGroupId()), v.price() / 100.0);
                if (v.track()) sp.putObject(String.valueOf(e.getKey())).put(a.warehouseId(), Math.max(0, v.stock() == null ? 0 : v.stock()));
                updated++;
            }
            if (!pp.isEmpty()) api.call(a.token(), "updateInventoryProductsPrices", prices);
            if (!sp.isEmpty()) api.call(a.token(), "updateInventoryProductsStock", stock);
        }
        return updated;
    }

    /** Active, released products with their variants, prices customers pay now (gross) and free stock. */
    private List<Product> products() {
        UUID tenant = TenantContext.requireTenantId();
        boolean gross = stores.currentSettings().pricesIncludeTax();
        String base = urlTemplate.replace("{host}", stores.current().primaryHostname());
        record Row(UUID productId, String name, String description, String brand, int vat, String options, UUID variantId, String values,
                String sku, String ean, long price, boolean track, Integer stock, Integer weight) {
        }
        List<Row> rows = jdbc.query("""
                select p.id as product_id, p.name, p.description, b.name as brand, p.vat_rate_bps, p.options_json, v.id as variant_id,
                       v.option_values_json, v.sku, v.ean, vp.price_minor as sell_price, v.track_inventory, i.on_hand - i.reserved as avail, v.weight_grams
                from products p
                join product_variants v on v.product_id = p.id
                join variant_prices vp on vp.variant_id = v.id
                left join inventory_items i on i.variant_id = v.id
                left join brands b on b.id = p.brand_id
                where p.tenant_id = ? and p.status = 'ACTIVE' and (p.release_at is null or p.release_at <= now())
                order by p.updated_at desc, p.id, v.position limit 20000
                """, (rs, i) -> new Row(rs.getObject("product_id", UUID.class), rs.getString("name"), rs.getString("description"),
                rs.getString("brand"), rs.getInt("vat_rate_bps"), rs.getString("options_json"), rs.getObject("variant_id", UUID.class),
                rs.getString("option_values_json"), rs.getString("sku"), rs.getString("ean"), rs.getLong("sell_price"),
                rs.getBoolean("track_inventory"), rs.getObject("avail") == null ? null : rs.getInt("avail"),
                rs.getObject("weight_grams") == null ? null : rs.getInt("weight_grams")), tenant);
        Map<UUID, List<String>> images = new HashMap<>();
        List<UUID> ids = rows.stream().map(Row::productId).distinct().toList();
        if (!ids.isEmpty()) {
            media.list(PRODUCT_IMAGES, ids).forEach((owner, list) -> images.put(owner, list.stream()
                    .map(im -> im.urls().get("w1200")).filter(u -> u != null).map(u -> base + u).toList()));
        }
        Map<UUID, Product> out = new LinkedHashMap<>();
        for (Row r : rows) {
            Map<String, String> values = json.readValue(r.values(), new TypeReference<LinkedHashMap<String, String>>() { });
            long price = gross ? r.price() : Math.round(r.price() * (10_000 + r.vat()) / 10_000.0);
            Variant v = new Variant(r.variantId(), String.join(" / ", values.values()), values, r.sku(), r.ean(), price, r.vat(), r.track(),
                    r.stock(), r.weight());
            out.computeIfAbsent(r.productId(), k -> new Product(r.productId(), r.name(), plain(r.description()), r.brand(), r.vat(),
                    new ArrayList<>(), images.getOrDefault(r.productId(), List.of()), !"[]".equals(r.options().strip()))).variants().add(v);
        }
        return List.copyOf(out.values());
    }

    private static String plain(String markdown) {
        if (markdown == null) return "";
        return markdown.replaceAll("\\[([^\\]]*)]\\([^)]*\\)", "$1").replaceAll("(?m)(\\*\\*|\\*|^#{1,6}\\s+)", "").strip();
    }

    /** Fingerprint of what is sent as product data (prices and stock go separately, in bulk). */
    private String hash(Product p) {
        StringBuilder s = new StringBuilder(p.name()).append('|').append(p.description()).append('|').append(p.brand()).append('|')
                .append(p.vatBps()).append('|').append(p.images());
        for (Variant v : p.variants()) s.append('|').append(v.id()).append(v.title()).append(v.sku()).append(v.ean()).append(v.weightGrams()).append(v.track());
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(s.toString().getBytes(StandardCharsets.UTF_8)));
        } catch (java.security.NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
