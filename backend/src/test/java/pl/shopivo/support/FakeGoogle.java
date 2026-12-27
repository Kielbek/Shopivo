package pl.shopivo.support;

import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.math.BigInteger;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.Signature;
import java.security.interfaces.RSAPublicKey;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CopyOnWriteArrayList;

/**
 * Local stand-in for Google's OAuth endpoints: the token endpoint answers an authorization code with an RS256-signed ID
 * token whose claims the test sets ({@link #next}); {@code /jwks} publishes the signing key and {@code /userinfo} returns
 * the same claims. Records every token request (form fields) for assertions.
 */
public final class FakeGoogle {

    public final List<Map<String, String>> calls = new CopyOnWriteArrayList<>();
    /** Claims (JSON object text) of the next ID token; null = Google answers invalid_grant. */
    public volatile String next;
    /** Paths of profile-photo downloads ({@code /photo...}); the photo is a 300 × 200 orange PNG. */
    public final List<String> photoRequests = new CopyOnWriteArrayList<>();
    private final HttpServer server;
    private final KeyPair keys;

    public FakeGoogle() throws IOException {
        try {
            KeyPairGenerator generator = KeyPairGenerator.getInstance("RSA");
            generator.initialize(2048);
            keys = generator.generateKeyPair();
        } catch (java.security.GeneralSecurityException e) {
            throw new IllegalStateException(e);
        }
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/token", this::handle);
        server.createContext("/jwks", ex -> respond(ex, 200, jwks()));
        server.createContext("/photo", ex -> {
            photoRequests.add(ex.getRequestURI().getPath());
            byte[] png = photo();
            ex.getResponseHeaders().add("Content-Type", "image/png");
            ex.sendResponseHeaders(200, png.length);
            ex.getResponseBody().write(png);
            ex.close();
        });
        server.createContext("/userinfo", ex -> respond(ex, next == null ? 401 : 200, next == null ? "{}" : next));
        server.start();
    }

    private String base() {
        return "http://127.0.0.1:" + server.getAddress().getPort();
    }

    /** A profile-photo URL in Google's form (size suffix "=s96-c"). */
    public String photoUrl(String name) {
        return base() + "/photo/" + name + "=s96-c";
    }

    private static byte[] photo() {
        java.awt.image.BufferedImage image = new java.awt.image.BufferedImage(300, 200, java.awt.image.BufferedImage.TYPE_INT_RGB);
        java.awt.Graphics2D g = image.createGraphics();
        g.setColor(new java.awt.Color(0xF0, 0x80, 0x10));
        g.fillRect(0, 0, 300, 200);
        g.dispose();
        try (java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream()) {
            javax.imageio.ImageIO.write(image, "png", out);
            return out.toByteArray();
        } catch (IOException e) {
            throw new IllegalStateException(e);
        }
    }

    public String tokenUrl() {
        return base() + "/token";
    }

    public String jwksUrl() {
        return base() + "/jwks";
    }

    public String userInfoUrl() {
        return base() + "/userinfo";
    }

    private String jwks() {
        RSAPublicKey key = (RSAPublicKey) keys.getPublic();
        Base64.Encoder b64 = Base64.getUrlEncoder().withoutPadding();
        return "{\"keys\":[{\"kty\":\"RSA\",\"kid\":\"test\",\"use\":\"sig\",\"alg\":\"RS256\",\"n\":\""
                + b64.encodeToString(unsigned(key.getModulus())) + "\",\"e\":\"" + b64.encodeToString(unsigned(key.getPublicExponent())) + "\"}]}";
    }

    private static byte[] unsigned(BigInteger value) {
        byte[] bytes = value.toByteArray();
        return bytes[0] == 0 ? java.util.Arrays.copyOfRange(bytes, 1, bytes.length) : bytes;
    }

    private String sign(String signingInput) {
        try {
            Signature rsa = Signature.getInstance("SHA256withRSA");
            rsa.initSign(keys.getPrivate());
            rsa.update(signingInput.getBytes(StandardCharsets.UTF_8));
            return Base64.getUrlEncoder().withoutPadding().encodeToString(rsa.sign());
        } catch (java.security.GeneralSecurityException e) {
            throw new IllegalStateException(e);
        }
    }

    private static void respond(HttpExchange ex, int status, String body) throws IOException {
        byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
        ex.getResponseHeaders().add("Content-Type", "application/json");
        ex.sendResponseHeaders(status, bytes.length);
        ex.getResponseBody().write(bytes);
        ex.close();
    }

    private void handle(HttpExchange ex) throws IOException {
        Map<String, String> form = new LinkedHashMap<>();
        for (String part : new String(ex.getRequestBody().readAllBytes(), StandardCharsets.UTF_8).split("&")) {
            String[] kv = part.split("=", 2);
            if (kv.length == 2) form.put(URLDecoder.decode(kv[0], StandardCharsets.UTF_8), URLDecoder.decode(kv[1], StandardCharsets.UTF_8));
        }
        calls.add(form);
        String claims = next;
        int status = claims == null ? 400 : 200;
        String body;
        if (claims == null) {
            body = "{\"error\":\"invalid_grant\"}";
        } else {
            Base64.Encoder b64 = Base64.getUrlEncoder().withoutPadding();
            String signingInput = b64.encodeToString("{\"alg\":\"RS256\",\"kid\":\"test\",\"typ\":\"JWT\"}".getBytes(StandardCharsets.UTF_8)) + "."
                    + b64.encodeToString(claims.getBytes(StandardCharsets.UTF_8));
            String jwt = signingInput + "." + sign(signingInput);
            body = "{\"access_token\":\"ya29.fake\",\"expires_in\":3599,\"token_type\":\"Bearer\",\"id_token\":\"" + jwt + "\"}";
        }
        byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
        ex.getResponseHeaders().add("Content-Type", "application/json");
        ex.sendResponseHeaders(status, bytes.length);
        ex.getResponseBody().write(bytes);
        ex.close();
    }
}
