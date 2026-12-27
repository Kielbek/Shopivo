package pl.shopivo.support;

import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;

/**
 * Local stand-ins for the public tax registers, in their answer formats:
 * <ul>
 *     <li>MF "Wykaz podatników VAT": {@code GET /mf/api/search/nip/{nip}?date=…} → {@code {"result":{"subject":{…}|null}}};</li>
 *     <li>EU VIES REST: {@code GET /vies/ms/{country}/vat/{number}} → {@code {"isValid":…,"userError":…,"name":…,"address":…}}.</li>
 * </ul>
 * Known numbers: NIP {@link #NIP_FOUND} is a VAT payer, any other valid NIP is not on the list; VAT DE{@link #DE_VALID}
 * is valid; country FR answers MS_UNAVAILABLE.
 */
public final class FakeTaxRegistry implements AutoCloseable {

    public static final String NIP_FOUND = "5260250274";
    public static final String DE_VALID = "123456789";

    private final HttpServer server;
    public final List<String> calls = new CopyOnWriteArrayList<>();

    public FakeTaxRegistry() throws IOException {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/", this::handle);
        server.start();
    }

    public String mfUrl() {
        return "http://127.0.0.1:" + server.getAddress().getPort() + "/mf";
    }

    public String viesUrl() {
        return "http://127.0.0.1:" + server.getAddress().getPort() + "/vies";
    }

    private void handle(HttpExchange ex) throws IOException {
        String path = ex.getRequestURI().getPath();
        calls.add(path + (ex.getRequestURI().getQuery() == null ? "" : "?" + ex.getRequestURI().getQuery()));
        if (path.startsWith("/mf/api/search/nip/")) {
            String nip = path.substring("/mf/api/search/nip/".length());
            if (ex.getRequestURI().getQuery() == null || !ex.getRequestURI().getQuery().startsWith("date=")) {
                send(ex, 400, "{\"code\":\"WL-103\",\"message\":\"Pole 'date' nie może być puste.\"}");
            } else if (NIP_FOUND.equals(nip)) {
                send(ex, 200, """
                        {"result":{"subject":{"name":"PRZYKŁADOWA FIRMA HANDLOWA SPÓŁKA Z OGRANICZONĄ ODPOWIEDZIALNOŚCIĄ","nip":"%s",
                        "statusVat":"Czynny","regon":"000000000","pesel":null,"krs":"0000000000","residenceAddress":null,
                        "workingAddress":"UL. ŚWIĘTOKRZYSKA 12/4, 00-916 WARSZAWA","accountNumbers":[]},
                        "requestId":"test-1","requestDateTime":"20-12-2026 12:00:00"}}
                        """.formatted(nip));
            } else {
                send(ex, 200, "{\"result\":{\"subject\":null,\"requestId\":\"test-2\",\"requestDateTime\":\"20-12-2026 12:00:00\"}}");
            }
        } else if (path.startsWith("/vies/ms/")) {
            String[] p = path.substring("/vies/ms/".length()).split("/vat/");
            if ("FR".equals(p[0])) {
                send(ex, 200, "{\"isValid\":false,\"userError\":\"MS_UNAVAILABLE\"}");
            } else if ("DE".equals(p[0]) && DE_VALID.equals(p[1])) {
                send(ex, 200, "{\"isValid\":true,\"requestDate\":\"2026-12-20T12:00:00.000Z\",\"userError\":\"VALID\",\"name\":\"---\",\"address\":\"---\",\"vatNumber\":\"" + p[1] + "\"}");
            } else {
                send(ex, 200, "{\"isValid\":false,\"userError\":\"INVALID\",\"name\":\"---\",\"address\":\"---\",\"vatNumber\":\"" + p[1] + "\"}");
            }
        } else {
            send(ex, 404, "{}");
        }
    }

    private static void send(HttpExchange ex, int status, String body) throws IOException {
        byte[] b = body.getBytes(StandardCharsets.UTF_8);
        ex.getResponseHeaders().add("Content-Type", "application/json");
        ex.sendResponseHeaders(status, b.length);
        ex.getResponseBody().write(b);
        ex.close();
    }

    @Override
    public void close() {
        server.stop(0);
    }
}
