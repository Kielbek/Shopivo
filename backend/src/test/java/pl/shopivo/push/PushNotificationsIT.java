package pl.shopivo.push;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import java.math.BigInteger;
import java.nio.charset.StandardCharsets;
import java.security.KeyFactory;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.SecureRandom;
import java.security.Signature;
import java.security.interfaces.ECPublicKey;
import java.security.spec.ECGenParameterSpec;
import java.security.spec.ECPoint;
import java.security.spec.ECPublicKeySpec;
import java.time.Duration;
import java.util.Arrays;
import java.util.Base64;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import javax.crypto.Cipher;
import javax.crypto.KeyAgreement;
import javax.crypto.Mac;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletResponse;
import pl.shopivo.support.ApiClient;
import pl.shopivo.support.FakePushService;
import pl.shopivo.support.IntegrationTest;
import tools.jackson.databind.JsonNode;

/**
 * Devices with push notifications: only real push service addresses and browser keys are accepted, a sample notice and
 * a new storefront order reach the device encrypted for it (decrypted here as the browser would), and a device the
 * browser dropped is removed.
 */
class PushNotificationsIT extends IntegrationTest {

    private static final String PUSH = "/api/v1/account/push";

    /** A browser: its P-256 key pair and auth secret, as PushManager.subscribe() creates them. */
    private record Browser(KeyPair keys, byte[] auth, String endpointId) {

        static Browser create() throws Exception {
            KeyPairGenerator gen = KeyPairGenerator.getInstance("EC");
            gen.initialize(new ECGenParameterSpec("secp256r1"));
            byte[] auth = new byte[16];
            new SecureRandom().nextBytes(auth);
            return new Browser(gen.generateKeyPair(), auth, UUID.randomUUID().toString());
        }

        Map<String, Object> subscription(FakePushService service) {
            return Map.of("endpoint", service.endpoint(endpointId), "keys", Map.of("p256dh", b64(point((ECPublicKey) keys.getPublic())), "auth", b64(auth)));
        }

        /** RFC 8291 decryption with the browser's private key. */
        JsonNode decrypt(byte[] body) throws Exception {
            byte[] salt = Arrays.copyOfRange(body, 0, 16);
            int idLen = body[20] & 0xff;
            byte[] asPublic = Arrays.copyOfRange(body, 21, 21 + idLen);
            byte[] record = Arrays.copyOfRange(body, 21 + idLen, body.length);
            KeyAgreement ecdh = KeyAgreement.getInstance("ECDH");
            ecdh.init(keys.getPrivate());
            ecdh.doPhase(publicKey(asPublic, (ECPublicKey) keys.getPublic()), true);
            byte[] uaPublic = point((ECPublicKey) keys.getPublic());
            byte[] ikm = hmac(hmac(auth, ecdh.generateSecret()), concat("WebPush: info\0".getBytes(StandardCharsets.US_ASCII), uaPublic, asPublic, new byte[] {1}));
            byte[] prk = hmac(salt, ikm);
            byte[] cek = Arrays.copyOf(hmac(prk, "Content-Encoding: aes128gcm\0\1".getBytes(StandardCharsets.US_ASCII)), 16);
            byte[] nonce = Arrays.copyOf(hmac(prk, "Content-Encoding: nonce\0\1".getBytes(StandardCharsets.US_ASCII)), 12);
            Cipher aes = Cipher.getInstance("AES/GCM/NoPadding");
            aes.init(Cipher.DECRYPT_MODE, new SecretKeySpec(cek, "AES"), new GCMParameterSpec(128, nonce));
            byte[] plain = aes.doFinal(record);
            assertThat(plain[plain.length - 1]).isEqualTo((byte) 2);
            return JSON.readTree(new String(plain, 0, plain.length - 1, StandardCharsets.UTF_8));
        }
    }

    private static final tools.jackson.databind.json.JsonMapper JSON = tools.jackson.databind.json.JsonMapper.builder().build();

    @Test
    void devicesGetEncryptedNoticesOfNewStorefrontOrders() throws Exception {
        ApiClient owner = registeredUser(uniqueEmail("push"));
        var config = owner.get(PUSH + "/config").json();
        assertThat(config.get("enabled").asBoolean()).isTrue();
        String vapidKey = config.get("publicKey").asString();
        assertThat(Base64.getUrlDecoder().decode(vapidKey)).hasSize(65);

        // Only push services and browser keys
        Browser phone = Browser.create();
        Map<String, Object> sub = phone.subscription(PUSH_SERVICE());
        assertThat(owner.post(PUSH + "/devices", Map.of("endpoint", "https://attacker.example.com/x", "keys", sub.get("keys"))).code())
                .isEqualTo("INVALID_PUSH_ENDPOINT");
        assertThat(owner.post(PUSH + "/devices", Map.of("endpoint", "http://169.254.169.254/latest", "keys", sub.get("keys"))).code())
                .isEqualTo("INVALID_PUSH_ENDPOINT");
        assertThat(owner.post(PUSH + "/devices", Map.of("endpoint", sub.get("endpoint"), "keys", Map.of("p256dh", "AAAA", "auth", "AQID"))).code())
                .isEqualTo("INVALID_PUSH_KEYS");
        assertThat(client().post(PUSH + "/devices", sub).status()).isIn(401, 403);

        var created = owner.post(PUSH + "/devices", sub);
        assertThat(created.status()).as(created.body()).isEqualTo(201);
        String device = created.json().get("id").asString();
        assertThat(owner.post(PUSH + "/devices", sub).json().get("id").asString()).isEqualTo(device); // same browser again
        var devices = owner.get(PUSH + "/devices").json();
        assertThat(devices).hasSize(1);
        assertThat(devices.get(0).has("endpoint")).isFalse();

        // Sample notice: encrypted for this browser, VAPID-signed for the push service's origin
        assertThat(owner.post(PUSH + "/devices/" + device + "/test", null).status()).isEqualTo(204);
        FakePushService.Delivery sample = PUSH_SERVICE().to(phone.endpointId()).getFirst();
        assertThat(sample.headers()).containsEntry("content-encoding", "aes128gcm").containsEntry("ttl", "86400");
        assertVapid(sample.headers().get("authorization"), vapidKey, PUSH_SERVICE().origin());
        assertThat(new String(sample.body(), StandardCharsets.ISO_8859_1)).doesNotContain("Powiadomienia");
        JsonNode note = phone.decrypt(sample.body());
        assertThat(note.get("title").asString()).isEqualTo("Powiadomienia działają");
        assertThat(owner.get(PUSH + "/devices").json().get(0).get("lastUsedAt").isNull()).isFalse();

        // Someone else's device is not theirs to test or remove
        ApiClient stranger = registeredUser(uniqueEmail("obcy"));
        assertThat(stranger.post(PUSH + "/devices/" + device + "/test", null).status()).isEqualTo(404);
        assertThat(stranger.delete(PUSH + "/devices/" + device).status()).isEqualTo(404);
        // Knowing the endpoint is not enough to take the device over: the keys must be that browser's
        Browser intruder = Browser.create();
        assertThat(stranger.post(PUSH + "/devices", Map.of("endpoint", sub.get("endpoint"), "keys", intruder.subscription(PUSH_SERVICE()).get("keys"))).code())
                .isEqualTo("INVALID_PUSH_KEYS");
        assertThat(owner.get(PUSH + "/devices").json()).hasSize(1);

        // A store: an order entered in the panel sends nothing, one placed by a customer reaches the device
        String slug = uniqueSlug("push");
        String t = createStore(owner, "Pracownia Push", slug);
        String host = slug + ".shopivo.test";
        String variant = owner.post("/api/v1/tenants/" + t + "/products", Map.of("name", "Kubek", "status", "ACTIVE", "version", 0,
                "variants", List.of(Map.of("optionValues", Map.of(), "sku", "K-1", "priceMinor", 12_000, "trackInventory", false,
                        "allowBackorder", false, "initialStock", 0)))).json().get("variants").get(0).get("id").asString();
        owner.post("/api/v1/tenants/" + t + "/shipping-methods", Map.of("name", "Kurier", "type", "COURIER", "priceMinor", 1500, "active", true, "version", 0));
        owner.put("/api/v1/tenants/" + t + "/payment-settings", Map.of("bankTransferEnabled", false, "codEnabled", true, "codFeeMinor", 0,
                "unpaidCancelDays", 7, "version", -1));
        publishStore(owner, t);
        String shipping = sf("GET", host, "/checkout/options", Map.of(), null).get("shippingMethods").get(0).get("id").asString();
        int before = PUSH_SERVICE().to(phone.endpointId()).size();

        Map<String, Object> address = Map.of("name", "Ola Nowak", "line1", "ul. Polna 1", "postalCode", "00-001", "city", "Warszawa", "countryCode", "PL");
        Map<String, Object> customer = new HashMap<>(Map.of("email", "ola@example.com", "firstName", "Ola", "lastName", "Nowak", "paymentMethod", "COD",
                "shippingMethodId", shipping, "termsAccepted", false, "marketingConsent", false, "shippingAddress", address));
        var manual = owner.post("/api/v1/tenants/" + t + "/orders", Map.of("lines", List.of(Map.of("variantId", variant, "quantity", 1)), "customer", customer));
        assertThat(manual.status()).as(manual.body()).isEqualTo(201);

        String cart = sf("POST", host, "/cart", Map.of(), null).get("token").asString();
        sf("POST", host, "/cart/items", Map.of("X-Cart-Token", cart), Map.of("variantId", variant, "quantity", 1));
        JsonNode placed = sf("POST", host, "/checkout", Map.of("X-Cart-Token", cart), Map.of("email", "ola@example.com", "phone", "600100200",
                "firstName", "Ola", "lastName", "Nowak", "paymentMethod", "COD", "shippingMethodId", shipping, "termsAccepted", true,
                "marketingConsent", false, "shippingAddress", address));
        long number = placed.get("number").asLong();

        await().atMost(Duration.ofSeconds(10)).until(() -> PUSH_SERVICE().to(phone.endpointId()).size() > before);
        Thread.sleep(500);
        List<FakePushService.Delivery> after = PUSH_SERVICE().to(phone.endpointId());
        assertThat(after).hasSize(before + 1); // only the customer's order
        JsonNode order = phone.decrypt(after.getLast().body());
        assertThat(order.get("title").asString()).isEqualTo("Nowe zamówienie nr " + number);
        assertThat(order.get("body").asString()).isEqualTo("Pracownia Push · 135,00 zł");
        assertThat(order.get("url").asString()).startsWith("/sklep/" + t + "/zamowienia/");
        assertThat(order.get("tag").asString()).startsWith("order-");

        // The browser dropped the subscription: the device goes away
        PUSH_SERVICE().gone(phone.endpointId());
        assertThat(owner.post(PUSH + "/devices/" + device + "/test", null).code()).isEqualTo("PUSH_EXPIRED");
        assertThat(owner.get(PUSH + "/devices").json()).isEmpty();

        // Removing a device
        Browser laptop = Browser.create();
        String second = owner.post(PUSH + "/devices", laptop.subscription(PUSH_SERVICE())).json().get("id").asString();
        assertThat(owner.delete(PUSH + "/devices/" + second).status()).isEqualTo(204);
        assertThat(owner.get(PUSH + "/devices").json()).isEmpty();
    }

    @Test
    void sampleNoticesAreLimited() throws Exception {
        ApiClient user = registeredUser(uniqueEmail("push-limit"));
        String device = user.post(PUSH + "/devices", Browser.create().subscription(PUSH_SERVICE())).json().get("id").asString();
        for (int i = 0; i < 10; i++) {
            assertThat(user.post(PUSH + "/devices/" + device + "/test", null).status()).isEqualTo(204);
        }
        assertThat(user.post(PUSH + "/devices/" + device + "/test", null).status()).isEqualTo(429);
    }

    private static FakePushService PUSH_SERVICE() {
        return IntegrationTest.PUSH;
    }

    private static void assertVapid(String header, String vapidKey, String audience) throws Exception {
        assertThat(header).startsWith("vapid t=").endsWith(", k=" + vapidKey);
        String[] jwt = header.substring(8, header.indexOf(", k=")).split("\\.");
        JsonNode claims = JSON.readTree(Base64.getUrlDecoder().decode(jwt[1]));
        assertThat(claims.get("aud").asString()).isEqualTo(audience);
        assertThat(claims.get("exp").asLong()).isGreaterThan(System.currentTimeMillis() / 1000);
        byte[] raw = Base64.getUrlDecoder().decode(vapidKey);
        Signature es256 = Signature.getInstance("SHA256withECDSAinP1363Format");
        es256.initVerify(publicKey(raw, null));
        es256.update((jwt[0] + "." + jwt[1]).getBytes(StandardCharsets.US_ASCII));
        assertThat(es256.verify(Base64.getUrlDecoder().decode(jwt[2]))).isTrue();
    }

    private JsonNode sf(String method, String host, String path, Map<String, String> headers, Object body) throws Exception {
        var b = ("GET".equals(method) ? get("/api/v1/storefront" + path) : post("/api/v1/storefront" + path)).header("Host", host);
        headers.forEach(b::header);
        if (body != null) b.contentType(MediaType.APPLICATION_JSON).content(jsonMapper.writeValueAsString(body));
        MockHttpServletResponse r = mvc.perform(b.with(req -> {
            req.setRemoteAddr("198.25.0." + (int) (Math.random() * 250 + 1));
            return req;
        })).andReturn().getResponse();
        String c = r.getContentAsString(StandardCharsets.UTF_8);
        assertThat(r.getStatus()).as(path + ": " + c).isBetween(200, 299);
        return c.isBlank() ? null : jsonMapper.readTree(c);
    }

    private static ECPublicKey publicKey(byte[] point, ECPublicKey sameCurve) throws Exception {
        var params = sameCurve != null ? sameCurve.getParams() : curve();
        ECPoint w = new ECPoint(new BigInteger(1, Arrays.copyOfRange(point, 1, 33)), new BigInteger(1, Arrays.copyOfRange(point, 33, 65)));
        return (ECPublicKey) KeyFactory.getInstance("EC").generatePublic(new ECPublicKeySpec(w, params));
    }

    private static java.security.spec.ECParameterSpec curve() throws Exception {
        var p = java.security.AlgorithmParameters.getInstance("EC");
        p.init(new ECGenParameterSpec("secp256r1"));
        return p.getParameterSpec(java.security.spec.ECParameterSpec.class);
    }

    private static byte[] point(ECPublicKey key) {
        byte[] out = new byte[65];
        out[0] = 4;
        put(key.getW().getAffineX(), out, 1);
        put(key.getW().getAffineY(), out, 33);
        return out;
    }

    private static void put(BigInteger v, byte[] out, int off) {
        byte[] b = v.toByteArray();
        int start = Math.max(0, b.length - 32);
        System.arraycopy(b, start, out, off + 32 - (b.length - start), b.length - start);
    }

    private static byte[] hmac(byte[] key, byte[] data) throws Exception {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(key, "HmacSHA256"));
        return mac.doFinal(data);
    }

    private static byte[] concat(byte[]... parts) {
        var out = new java.io.ByteArrayOutputStream();
        for (byte[] p : parts) out.writeBytes(p);
        return out.toByteArray();
    }

    private static String b64(byte[] b) {
        return Base64.getUrlEncoder().withoutPadding().encodeToString(b);
    }
}
