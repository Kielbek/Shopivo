package pl.shopivo.support;

import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;

/**
 * Local stand-in for a browser push service (FCM, Mozilla autopush…): accepts POST /push/{id}, records the headers and
 * the encrypted body, answers 201 Created, or 410 Gone for ids marked as unsubscribed.
 */
public final class FakePushService implements AutoCloseable {

    public record Delivery(String path, Map<String, String> headers, byte[] body) {
    }

    private final HttpServer server;
    public final List<Delivery> deliveries = new CopyOnWriteArrayList<>();
    private final Map<String, Integer> statusByPath = new ConcurrentHashMap<>();

    public FakePushService() throws IOException {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/", this::handle);
        server.start();
    }

    /** An endpoint a browser would get from its push service. */
    public String endpoint(String id) {
        return origin() + "/push/" + id;
    }

    public String origin() {
        return "http://127.0.0.1:" + server.getAddress().getPort();
    }

    /** The browser dropped this subscription: the service answers 410 Gone. */
    public void gone(String id) {
        statusByPath.put("/push/" + id, 410);
    }

    public List<Delivery> to(String id) {
        return deliveries.stream().filter(d -> d.path().equals("/push/" + id)).toList();
    }

    private void handle(HttpExchange ex) throws IOException {
        String path = ex.getRequestURI().getPath();
        Map<String, String> headers = new ConcurrentHashMap<>();
        ex.getRequestHeaders().forEach((k, v) -> headers.put(k.toLowerCase(), String.join(",", v)));
        byte[] body = ex.getRequestBody().readAllBytes();
        int status = statusByPath.getOrDefault(path, 201);
        if (status == 201) deliveries.add(new Delivery(path, headers, body));
        ex.sendResponseHeaders(status, -1);
        ex.close();
    }

    @Override
    public void close() {
        server.stop(0);
    }
}
