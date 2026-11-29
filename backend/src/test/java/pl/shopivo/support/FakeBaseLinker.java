package pl.shopivo.support;

import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.atomic.AtomicLong;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.ObjectNode;

/**
 * Local stand-in for the BaseLinker API (POST connector.php, form fields method + parameters, X-BLToken header), answering
 * with the shapes of the official documentation (api.baselinker.com, 2026-11). Keeps the catalogue it is sent and the
 * orders a test puts in, and records every call.
 */
public final class FakeBaseLinker implements AutoCloseable {

    public static final String TOKEN = "3001234-3005678-ABCDEFGHIJKLMNOP";
    public static final long INVENTORY = 307;
    public static final long PRICE_GROUP = 105;
    public static final String WAREHOUSE = "bl_206";

    public record Call(String method, JsonNode parameters) {
    }

    private final HttpServer server;
    private final JsonMapper json = JsonMapper.builder().build();
    private final AtomicLong ids = new AtomicLong(2600);
    public final List<Call> calls = new CopyOnWriteArrayList<>();
    /** BaseLinker product id → the last addInventoryProduct parameters for it. */
    public final Map<Long, JsonNode> products = new java.util.concurrent.ConcurrentHashMap<>();
    public final Map<Long, JsonNode> prices = new java.util.concurrent.ConcurrentHashMap<>();
    public final Map<Long, JsonNode> stock = new java.util.concurrent.ConcurrentHashMap<>();
    public final List<ObjectNode> orders = new CopyOnWriteArrayList<>();

    public FakeBaseLinker() throws IOException {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/connector.php", this::handle);
        server.start();
    }

    public String url() {
        return "http://127.0.0.1:" + server.getAddress().getPort() + "/connector.php";
    }

    public List<Call> calls(String method) {
        return calls.stream().filter(c -> c.method().equals(method)).toList();
    }

    public void reset() {
        calls.clear();
        products.clear();
        prices.clear();
        stock.clear();
        orders.clear();
    }

    /** A confirmed marketplace order with one line of a catalogue product (as getOrders returns it). */
    public void addOrder(long orderId, long confirmed, String source, long productId, String variantId, int quantity) {
        ObjectNode o = json.createObjectNode().put("order_id", orderId).put("order_source", source).put("date_confirmed", confirmed)
                .put("confirmed", true).put("currency", "PLN");
        o.putArray("products").addObject().put("storage", "db").put("storage_id", INVENTORY).put("order_product_id", orderId * 10)
                .put("product_id", String.valueOf(productId)).put("variant_id", variantId).put("name", "x").put("quantity", quantity)
                .put("price_brutto", 10.0);
        orders.add(o);
    }

    private void handle(HttpExchange ex) throws IOException {
        Map<String, String> form = new LinkedHashMap<>();
        for (String part : new String(ex.getRequestBody().readAllBytes(), StandardCharsets.UTF_8).split("&")) {
            String[] kv = part.split("=", 2);
            if (kv.length == 2) form.put(URLDecoder.decode(kv[0], StandardCharsets.UTF_8), URLDecoder.decode(kv[1], StandardCharsets.UTF_8));
        }
        String method = form.getOrDefault("method", "");
        JsonNode p = json.readTree(form.getOrDefault("parameters", "{}"));
        calls.add(new Call(method, p));
        ObjectNode r = json.createObjectNode();
        if (!TOKEN.equals(ex.getRequestHeaders().getFirst("X-BLToken"))) {
            r.put("status", "ERROR").put("error_code", "ERROR_BAD_TOKEN").put("error_message", "Invalid user token");
            send(ex, r);
            return;
        }
        r.put("status", "SUCCESS");
        switch (method) {
            case "getInventories" -> {
                ObjectNode inv = r.putArray("inventories").addObject().put("inventory_id", INVENTORY).put("name", "Default")
                        .put("description", "Default catalog").put("default_language", "pl").put("default_price_group", PRICE_GROUP)
                        .put("default_warehouse", WAREHOUSE).put("reservations", false).put("is_default", true);
                inv.putArray("languages").add("pl");
                inv.putArray("price_groups").add(PRICE_GROUP);
                inv.putArray("warehouses").add(WAREHOUSE).add("shop_2334");
            }
            case "getInventoryPriceGroups" -> r.putArray("price_groups").addObject().put("price_group_id", PRICE_GROUP).put("name", "Standard")
                    .put("currency", "PLN").put("is_default", true);
            case "getInventoryWarehouses" -> {
                ArrayNode w = r.putArray("warehouses");
                w.addObject().put("warehouse_type", "bl").put("warehouse_id", 206).put("name", "Magazyn główny").put("is_default", true);
                w.addObject().put("warehouse_type", "shop").put("warehouse_id", 2334).put("name", "Sklep").put("is_default", false);
            }
            case "addInventoryProduct" -> {
                if (p.path("inventory_id").asLong() != INVENTORY) {
                    r.put("status", "ERROR").put("error_code", "ERROR_INVENTORY_NOT_FOUND").put("error_message", "Inventory not found");
                    break;
                }
                long id = p.has("product_id") ? p.get("product_id").asLong() : ids.incrementAndGet();
                products.put(id, p);
                r.put("product_id", id);
                r.putObject("warnings");
            }
            case "updateInventoryProductsPrices" -> {
                p.path("products").properties().forEach(e -> prices.put(Long.parseLong(e.getKey()), e.getValue()));
                r.put("counter", p.path("products").size()).putObject("warnings");
            }
            case "updateInventoryProductsStock" -> {
                p.path("products").properties().forEach(e -> stock.put(Long.parseLong(e.getKey()), e.getValue()));
                r.put("counter", p.path("products").size()).putObject("warnings");
            }
            case "getOrders" -> {
                long from = p.path("date_confirmed_from").asLong(0);
                List<ObjectNode> found = new ArrayList<>();
                for (ObjectNode o : orders) if (o.path("date_confirmed").asLong() >= from) found.add(o);
                found.sort(java.util.Comparator.comparingLong(o -> o.path("date_confirmed").asLong()));
                ArrayNode list = r.putArray("orders");
                found.stream().limit(100).forEach(list::add);
            }
            default -> r.put("status", "ERROR").put("error_code", "ERROR_UNKNOWN_METHOD").put("error_message", "Unknown method");
        }
        send(ex, r);
    }

    private void send(HttpExchange ex, JsonNode body) throws IOException {
        byte[] bytes = json.writeValueAsString(body).getBytes(StandardCharsets.UTF_8);
        ex.getResponseHeaders().add("Content-Type", "application/json");
        ex.sendResponseHeaders(200, bytes.length);
        try (var os = ex.getResponseBody()) {
            os.write(bytes);
        }
    }

    @Override
    public void close() {
        server.stop(0);
    }
}
