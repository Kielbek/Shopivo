package pl.shopivo.support;

import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.atomic.AtomicLong;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;

/**
 * Local stand-in for the Fakturownia API (github.com/fakturownia/api): accounts addressed by path
 * ({@code /<domain>/invoices.json}) instead of subdomain, Bearer token, invoice creation with {@code oid_unique}
 * (a second invoice with the same oid → 422 {"code":"error","message":{…}}), send_by_email. Records the calls.
 */
public final class FakeFakturownia implements AutoCloseable {

    public static final String DOMAIN = "mojafirma";
    public static final String TOKEN = "fakturownia-token-123/MOJAFIRMA";

    public record Call(String method, String path, JsonNode body) {
    }

    private final HttpServer server;
    private final JsonMapper json = JsonMapper.builder().build();
    private final AtomicLong ids = new AtomicLong(100);
    public final List<Call> calls = new CopyOnWriteArrayList<>();
    public final Map<String, JsonNode> byOid = new ConcurrentHashMap<>();

    public FakeFakturownia() throws IOException {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/", this::handle);
        server.start();
    }

    /** For shopivo.fakturownia.url-template. */
    public String urlTemplate() {
        return "http://127.0.0.1:" + server.getAddress().getPort() + "/{domain}";
    }

    public List<Call> calls(String pathSuffix) {
        return calls.stream().filter(c -> c.path().endsWith(pathSuffix)).toList();
    }

    public void reset() {
        calls.clear();
        byOid.clear();
    }

    private void handle(HttpExchange ex) throws IOException {
        String path = ex.getRequestURI().getPath();
        String body = new String(ex.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
        JsonNode parsed = body.isBlank() ? null : json.readTree(body);
        calls.add(new Call(ex.getRequestMethod(), path, parsed));
        if (!path.startsWith("/" + DOMAIN + "/")) {
            send(ex, 404, json.createObjectNode().put("code", "error").put("message", "Not found"));
            return;
        }
        if (!("Bearer " + TOKEN).equals(ex.getRequestHeaders().getFirst("Authorization"))) {
            send(ex, 401, json.createObjectNode().put("code", "error").put("message", "You must be logged in to gain access to the site"));
            return;
        }
        String route = path.substring(DOMAIN.length() + 1);
        if (route.equals("/invoices.json") && ex.getRequestMethod().equals("GET")) {
            sendRaw(ex, 200, "[]");
        } else if (route.equals("/invoices.json") && ex.getRequestMethod().equals("POST")) {
            JsonNode inv = parsed.path("invoice");
            String oid = inv.path("oid").asString("");
            if ("yes".equals(inv.path("oid_unique").asString()) && byOid.containsKey(oid)) {
                ObjectNode err = json.createObjectNode().put("code", "error");
                err.putObject("message").putArray("oid").add("jest już zajęte");
                send(ex, 422, err);
                return;
            }
            if (!inv.path("positions").isArray() || inv.path("positions").isEmpty()) {
                ObjectNode err = json.createObjectNode().put("code", "error");
                err.putObject("message").putArray("positions").add("nie może być puste");
                send(ex, 422, err);
                return;
            }
            long id = ids.incrementAndGet();
            ObjectNode out = ((ObjectNode) inv.deepCopy()).put("id", id).put("number", "FV " + id + "/2026").put("token", "TOK" + id + "abcdef");
            byOid.put(oid, out);
            send(ex, 201, out);
        } else if (route.matches("/invoices/\\d+/send_by_email\\.json")) {
            send(ex, 200, json.createObjectNode().put("status", "ok"));
        } else {
            send(ex, 404, json.createObjectNode().put("code", "error").put("message", "Not found"));
        }
    }

    private void send(HttpExchange ex, int status, JsonNode body) throws IOException {
        sendRaw(ex, status, json.writeValueAsString(body));
    }

    private void sendRaw(HttpExchange ex, int status, String body) throws IOException {
        byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
        ex.getResponseHeaders().add("Content-Type", "application/json");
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
