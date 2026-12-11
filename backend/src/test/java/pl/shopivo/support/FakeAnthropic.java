package pl.shopivo.support;

import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;

/**
 * Local stand-in for the Claude Messages API ({@code POST /v1/messages}) answering with the documented response shape.
 * A product named "ODMOWA" gets a refusal, "BLAD" a 400 error; everything else a short description.
 */
public final class FakeAnthropic implements AutoCloseable {

    public static final String API_KEY = "sk-ant-test-shopivo";

    public record Call(String body, String apiKey, String beta) {
    }

    private final HttpServer server;
    public final List<Call> calls = new CopyOnWriteArrayList<>();

    public FakeAnthropic() throws IOException {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/v1/messages", this::handle);
        server.start();
    }

    public String url() {
        return "http://127.0.0.1:" + server.getAddress().getPort();
    }

    private void handle(HttpExchange ex) throws IOException {
        String body = new String(ex.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
        var h = ex.getRequestHeaders();
        String auth = h.getFirst("Authorization");
        String key = h.getFirst("x-api-key") != null ? h.getFirst("x-api-key") : auth != null && auth.startsWith("Bearer ") ? auth.substring(7) : null;
        calls.add(new Call(body, key, h.getFirst("anthropic-beta")));
        int status = 200;
        String response;
        if (!API_KEY.equals(key)) {
            status = 401;
            response = "{\"type\":\"error\",\"error\":{\"type\":\"authentication_error\",\"message\":\"invalid x-api-key\"}}";
        } else if (body.contains("Nazwa: BLAD")) {
            status = 400;
            response = "{\"type\":\"error\",\"error\":{\"type\":\"invalid_request_error\",\"message\":\"bad request\"}}";
        } else {
            boolean refuse = body.contains("Nazwa: ODMOWA");
            String text = refuse ? "" : "Lekki kubek z porcelany.\\n\\n- pojemność 300 ml\\n- można myć w zmywarce";
            response = "{\"id\":\"msg_test\",\"type\":\"message\",\"role\":\"assistant\",\"model\":\"claude-opus-5-5\",\"content\":"
                    + (refuse ? "[]" : "[{\"type\":\"text\",\"text\":\"" + text + "\"}]")
                    + ",\"stop_reason\":\"" + (refuse ? "refusal" : "end_turn") + "\",\"stop_sequence\":null,"
                    + "\"usage\":{\"input_tokens\":120,\"output_tokens\":40}}";
        }
        byte[] bytes = response.getBytes(StandardCharsets.UTF_8);
        ex.getResponseHeaders().add("Content-Type", "application/json");
        ex.sendResponseHeaders(status, bytes.length);
        ex.getResponseBody().write(bytes);
        ex.close();
    }

    @Override
    public void close() {
        server.stop(0);
    }
}
