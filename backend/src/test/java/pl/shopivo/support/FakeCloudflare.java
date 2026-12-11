package pl.shopivo.support;

import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;

/**
 * Local stand-in for Cloudflare for SaaS custom hostnames (api.cloudflare.com/client/v4): POST, GET and DELETE on
 * {@code /zones/{zone}/custom_hostnames}, the response envelope {@code {success, errors, messages, result}}, a duplicate
 * hostname refused with error 1406. Tests move a hostname along with {@link #activate} and {@link #block}.
 */
public final class FakeCloudflare implements AutoCloseable {

    public static final String TOKEN = "cf-test-token";
    public static final String ZONE = "023e105f4ecef8ad9ca31a8372d0c353";

    private final HttpServer server;
    private final JsonMapper json = JsonMapper.builder().build();
    /** id → hostname state. */
    public final Map<String, ObjectNode> hostnames = new ConcurrentHashMap<>();

    public FakeCloudflare() throws IOException {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/", this::handle);
        server.start();
    }

    public String url() {
        return "http://127.0.0.1:" + server.getAddress().getPort() + "/client/v4";
    }

    public ObjectNode byHostname(String hostname) {
        return hostnames.values().stream().filter(h -> h.path("hostname").asString().equals(hostname)).findFirst().orElse(null);
    }

    /** The merchant's CNAME is in place: hostname and certificate active. */
    public void activate(String hostname) {
        ObjectNode h = byHostname(hostname);
        h.put("status", "active");
        ((ObjectNode) h.get("ssl")).put("status", "active");
        h.remove("ownership_verification");
        h.putArray("verification_errors");
    }

    public void block(String hostname) {
        byHostname(hostname).put("status", "blocked");
    }

    private void handle(HttpExchange ex) throws IOException {
        String path = ex.getRequestURI().getPath();
        String prefix = "/client/v4/zones/" + ZONE + "/custom_hostnames";
        if (!("Bearer " + TOKEN).equals(ex.getRequestHeaders().getFirst("Authorization"))) {
            send(ex, 403, envelope(false, null, 10000, "Authentication error"));
            return;
        }
        if (!path.startsWith(prefix)) {
            send(ex, 404, envelope(false, null, 7003, "Could not route to " + path));
            return;
        }
        String id = path.length() > prefix.length() + 1 ? path.substring(prefix.length() + 1) : null;
        switch (ex.getRequestMethod()) {
            case "POST" -> {
                JsonNode body = json.readTree(ex.getRequestBody().readAllBytes());
                String hostname = body.path("hostname").asString();
                if (byHostname(hostname) != null) {
                    send(ex, 409, envelope(false, null, 1406, "Duplicate custom hostname found."));
                    return;
                }
                ObjectNode h = json.createObjectNode();
                String newId = UUID.randomUUID().toString();
                h.put("id", newId).put("hostname", hostname).put("status", "pending").put("created_at", "2026-12-11T10:00:00Z");
                h.putObject("ssl").put("id", UUID.randomUUID().toString()).put("type", "dv").put("method", body.path("ssl").path("method").asString())
                        .put("status", "initializing");
                h.putObject("ownership_verification").put("type", "txt").put("name", "_cf-custom-hostname." + hostname)
                        .put("value", UUID.randomUUID().toString());
                h.putArray("verification_errors").add("custom hostname does not CNAME to this zone.");
                hostnames.put(newId, h);
                send(ex, 201, envelope(true, h, 0, null));
            }
            case "GET" -> {
                ObjectNode h = id == null ? null : hostnames.get(id);
                if (h == null) send(ex, 404, envelope(false, null, 1436, "The custom hostname was not found."));
                else send(ex, 200, envelope(true, h, 0, null));
            }
            case "DELETE" -> {
                if (id == null || hostnames.remove(id) == null) send(ex, 404, envelope(false, null, 1436, "The custom hostname was not found."));
                else send(ex, 200, envelope(true, json.createObjectNode().put("id", id), 0, null));
            }
            default -> send(ex, 405, envelope(false, null, 10000, "Method not allowed"));
        }
    }

    private ObjectNode envelope(boolean success, JsonNode result, int errorCode, String errorMessage) {
        ObjectNode e = json.createObjectNode().put("success", success);
        var errors = e.putArray("errors");
        if (!success) errors.addObject().put("code", errorCode).put("message", errorMessage);
        e.putArray("messages");
        if (result != null) e.set("result", result);
        else e.putNull("result");
        return e;
    }

    private void send(HttpExchange ex, int status, JsonNode body) throws IOException {
        byte[] bytes = json.writeValueAsString(body).getBytes(StandardCharsets.UTF_8);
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
