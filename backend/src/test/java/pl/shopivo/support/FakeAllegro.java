package pl.shopivo.support;

import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.atomic.AtomicLong;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.ObjectNode;

/**
 * Local stand-in for Allegro (auth: /auth/oauth/token with Basic client credentials; REST API with Bearer token and
 * application/vnd.allegro.public.v1+json), answering with the shapes of the official OpenAPI (developer.allegro.pl):
 * /me, /order/event-stats, /order/events, POST and PATCH /sale/product-offers. Its product catalogue knows one GTIN.
 */
public final class FakeAllegro implements AutoCloseable {

    public static final String CLIENT_ID = "shopivo-allegro-app";
    public static final String CLIENT_SECRET = "shopivo-allegro-secret";
    public static final String CODE = "allegro-auth-code-1";
    public static final String KNOWN_GTIN = "5901234123457";
    public static final String LOGIN = "sklep_testowy";

    public record Call(String method, String path, JsonNode body) {
    }

    private final HttpServer server;
    private final JsonMapper json = JsonMapper.builder().build();
    private final AtomicLong offers = new AtomicLong(7770273700L);
    private final AtomicLong eventIds = new AtomicLong(1000);
    public final List<Call> calls = new CopyOnWriteArrayList<>();
    public final Map<String, JsonNode> offerState = new ConcurrentHashMap<>();
    public final List<ObjectNode> events = new CopyOnWriteArrayList<>();
    public volatile String accessToken = "allegro-access-1";

    public FakeAllegro() throws IOException {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/", this::handle);
        server.start();
    }

    public String url() {
        return "http://127.0.0.1:" + server.getAddress().getPort();
    }

    public List<Call> calls(String method, String pathPrefix) {
        return calls.stream().filter(c -> c.method().equals(method) && c.path().startsWith(pathPrefix)).toList();
    }

    public void reset() {
        calls.clear();
        offerState.clear();
        events.clear();
    }

    /** A paid order (READY_FOR_PROCESSING) with one line of an offer. */
    public void addSale(String offerId, int quantity) {
        String id = String.valueOf(eventIds.incrementAndGet());
        ObjectNode e = json.createObjectNode().put("id", id).put("type", "READY_FOR_PROCESSING").put("occurredAt", "2026-11-29T10:00:00.000Z");
        ObjectNode order = e.putObject("order");
        order.putObject("seller").put("id", "1");
        order.putObject("buyer").put("id", "2").put("login", "kupujacy");
        order.putObject("checkoutForm").put("id", "cf-" + id);
        order.putArray("lineItems").addObject().put("id", "li-" + id).put("quantity", quantity).putObject("offer").put("id", offerId).put("name", "x");
        events.add(e);
    }

    private void handle(HttpExchange ex) throws IOException {
        String path = ex.getRequestURI().getPath();
        String query = ex.getRequestURI().getRawQuery();
        String body = new String(ex.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
        JsonNode parsed = body.isBlank() || !body.startsWith("{") ? null : json.readTree(body);
        calls.add(new Call(ex.getRequestMethod(), path + (query == null ? "" : "?" + query), parsed));
        if (path.equals("/auth/oauth/token")) {
            String expected = "Basic " + Base64.getEncoder().encodeToString((CLIENT_ID + ":" + CLIENT_SECRET).getBytes(StandardCharsets.UTF_8));
            Map<String, String> form = new LinkedHashMap<>();
            for (String part : body.split("&")) {
                String[] kv = part.split("=", 2);
                if (kv.length == 2) form.put(kv[0], URLDecoder.decode(kv[1], StandardCharsets.UTF_8));
            }
            boolean ok = expected.equals(ex.getRequestHeaders().getFirst("Authorization"))
                    && ("authorization_code".equals(form.get("grant_type")) ? CODE.equals(form.get("code")) : "refresh_token".equals(form.get("grant_type")));
            if (!ok) {
                send(ex, 400, json.createObjectNode().put("error", "invalid_grant"));
                return;
            }
            send(ex, 200, json.createObjectNode().put("access_token", accessToken).put("token_type", "bearer").put("refresh_token", "allegro-refresh-1")
                    .put("expires_in", 43199).put("scope", "allegro:api:sale:offers:write").put("allegro_api", true));
            return;
        }
        if (!("Bearer " + accessToken).equals(ex.getRequestHeaders().getFirst("Authorization"))) {
            send(ex, 401, json.createObjectNode().put("error", "unauthorized").put("error_description", "Full authentication is required to access this resource"));
            return;
        }
        if (path.equals("/me")) {
            send(ex, 200, json.createObjectNode().put("id", "43214321").put("login", LOGIN));
        } else if (path.equals("/order/event-stats")) {
            send(ex, 200, json.createObjectNode().set("latestEvent", json.createObjectNode().put("id", String.valueOf(eventIds.get())).put("occurredAt", "2026-11-29T09:00:00.000Z")));
        } else if (path.equals("/order/events")) {
            long from = 0;
            if (query != null) for (String part : query.split("&")) if (part.startsWith("from=")) from = Long.parseLong(URLDecoder.decode(part.substring(5), StandardCharsets.UTF_8));
            ObjectNode r = json.createObjectNode();
            ArrayNode list = r.putArray("events");
            for (ObjectNode e : events) if (Long.parseLong(e.get("id").asString()) > from) list.add(e);
            send(ex, 200, r);
        } else if (path.equals("/sale/product-offers") && ex.getRequestMethod().equals("POST")) {
            JsonNode product = parsed.path("productSet").path(0).path("product");
            if (!KNOWN_GTIN.equals(product.path("id").asString()) || !"GTIN".equals(product.path("idType").asString())) {
                ObjectNode err = json.createObjectNode();
                err.putArray("errors").addObject().put("code", "ProductNotFoundException").put("message", "Product not found")
                        .put("userMessage", "Nie znaleźliśmy produktu o podanym numerze GTIN.").put("path", "productSet[0].product.id");
                send(ex, 422, err);
                return;
            }
            String id = String.valueOf(offers.incrementAndGet());
            ObjectNode offer = ((ObjectNode) parsed.deepCopy()).put("id", id);
            offerState.put(id, offer);
            send(ex, 201, offer);
        } else if (path.startsWith("/sale/product-offers/") && ex.getRequestMethod().equals("PATCH")) {
            String id = path.substring("/sale/product-offers/".length());
            ObjectNode offer = (ObjectNode) offerState.get(id);
            if (offer == null) {
                send(ex, 404, json.createObjectNode());
                return;
            }
            parsed.properties().forEach(e -> offer.set(e.getKey(), e.getValue()));
            send(ex, 200, offer);
        } else {
            send(ex, 404, json.createObjectNode());
        }
    }

    private void send(HttpExchange ex, int status, JsonNode body) throws IOException {
        byte[] bytes = json.writeValueAsString(body).getBytes(StandardCharsets.UTF_8);
        ex.getResponseHeaders().add("Content-Type", status < 300 && !ex.getRequestURI().getPath().startsWith("/auth") ? "application/vnd.allegro.public.v1+json" : "application/json");
        ex.sendResponseHeaders(status, bytes.length);
        try (var os = ex.getResponseBody()) {
            os.write(bytes);
        }
    }

    @Override
    public void close() {
        server.stop(0);
    }
}
