package pl.shopivo.push.internal;

import java.io.ByteArrayOutputStream;
import java.math.BigInteger;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.AlgorithmParameters;
import java.security.GeneralSecurityException;
import java.security.KeyFactory;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.SecureRandom;
import java.security.Signature;
import java.security.interfaces.ECPrivateKey;
import java.security.interfaces.ECPublicKey;
import java.security.spec.ECGenParameterSpec;
import java.security.spec.ECParameterSpec;
import java.security.spec.ECPoint;
import java.security.spec.ECPrivateKeySpec;
import java.security.spec.ECPublicKeySpec;
import java.util.Arrays;
import java.util.Base64;
import javax.crypto.Cipher;
import javax.crypto.KeyAgreement;
import javax.crypto.Mac;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;

/**
 * Message encryption for Web Push (RFC 8291, "aes128gcm" content coding of RFC 8188) and the VAPID token (RFC 8292),
 * on the JDK's own P-256, ECDH, HMAC-SHA-256, AES-GCM and ES256. Checked against the reference implementation
 * (http_ece) in {@code WebPushCryptoTest}.
 */
public final class WebPushCrypto {

    private static final SecureRandom RANDOM = new SecureRandom();
    private static final int RECORD_SIZE = 4096;
    static final ECParameterSpec P256;

    static {
        try {
            AlgorithmParameters params = AlgorithmParameters.getInstance("EC");
            params.init(new ECGenParameterSpec("secp256r1"));
            P256 = params.getParameterSpec(ECParameterSpec.class);
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException(e);
        }
    }

    private WebPushCrypto() {
    }

    /** VAPID / application server keys: base64url raw public point (65 bytes) and private scalar (32 bytes). */
    public record Keys(ECPublicKey publicKey, ECPrivateKey privateKey) {

        public String publicKeyBase64() {
            return b64(point(publicKey));
        }

        public static Keys parse(String publicKey, String privateKey) {
            try {
                ECPublicKey pub = WebPushCrypto.publicKey(unb64(publicKey));
                byte[] d = unb64(privateKey);
                if (d.length != 32) throw new IllegalArgumentException("VAPID private key must be 32 bytes");
                ECPrivateKey priv = (ECPrivateKey) KeyFactory.getInstance("EC")
                        .generatePrivate(new ECPrivateKeySpec(new BigInteger(1, d), P256));
                return new Keys(pub, priv);
            } catch (GeneralSecurityException e) {
                throw new IllegalArgumentException("Invalid VAPID key", e);
            }
        }

        public static Keys generate() {
            KeyPair pair = newPair();
            return new Keys((ECPublicKey) pair.getPublic(), (ECPrivateKey) pair.getPrivate());
        }
    }

    /** The body to POST to the push service: header (salt, record size, sender key) and one encrypted record. */
    public static byte[] encrypt(byte[] plaintext, String userPublicKey, String authSecret) {
        KeyPair sender = newPair();
        byte[] salt = new byte[16];
        RANDOM.nextBytes(salt);
        return encrypt(plaintext, unb64(userPublicKey), unb64(authSecret), (ECPublicKey) sender.getPublic(),
                (ECPrivateKey) sender.getPrivate(), salt);
    }

    static byte[] encrypt(byte[] plaintext, byte[] uaPublic, byte[] auth, ECPublicKey asPublic, ECPrivateKey asPrivate, byte[] salt) {
        if (plaintext.length > RECORD_SIZE - 17 - 86) throw new IllegalArgumentException("Push message too long");
        if (auth.length != 16) throw new IllegalArgumentException("Auth secret must be 16 bytes");
        try {
            KeyAgreement ecdh = KeyAgreement.getInstance("ECDH");
            ecdh.init(asPrivate);
            ecdh.doPhase(publicKey(uaPublic), true);
            byte[] ecdhSecret = ecdh.generateSecret();
            byte[] asPoint = point(asPublic);

            // RFC 8291 §3.4: IKM from the ECDH secret and the auth secret, then RFC 8188 key and nonce from the salt.
            byte[] keyInfo = concat("WebPush: info".getBytes(StandardCharsets.US_ASCII), new byte[] {0}, uaPublic, asPoint);
            byte[] ikm = expand(hmac(auth, ecdhSecret), keyInfo, 32);
            byte[] prk = hmac(salt, ikm);
            byte[] cek = expand(prk, concat("Content-Encoding: aes128gcm".getBytes(StandardCharsets.US_ASCII), new byte[] {0}), 16);
            byte[] nonce = expand(prk, concat("Content-Encoding: nonce".getBytes(StandardCharsets.US_ASCII), new byte[] {0}), 12);

            Cipher aes = Cipher.getInstance("AES/GCM/NoPadding");
            aes.init(Cipher.ENCRYPT_MODE, new SecretKeySpec(cek, "AES"), new GCMParameterSpec(128, nonce));
            byte[] record = aes.doFinal(concat(plaintext, new byte[] {2})); // 0x02: last (and only) record

            ByteBuffer header = ByteBuffer.allocate(16 + 4 + 1 + asPoint.length);
            header.put(salt).putInt(RECORD_SIZE).put((byte) asPoint.length).put(asPoint);
            return concat(header.array(), record);
        } catch (GeneralSecurityException e) {
            throw new IllegalArgumentException("Could not encrypt the push message", e);
        }
    }

    /** {@code Authorization: vapid t=<JWT>, k=<public key>} for one push service origin. */
    public static String vapidAuthorization(Keys keys, String audience, String subject, long expiresAtEpochSecond) {
        String header = b64("{\"typ\":\"JWT\",\"alg\":\"ES256\"}".getBytes(StandardCharsets.UTF_8));
        String claims = b64(("{\"aud\":\"" + json(audience) + "\",\"exp\":" + expiresAtEpochSecond + ",\"sub\":\"" + json(subject) + "\"}")
                .getBytes(StandardCharsets.UTF_8));
        try {
            Signature es256 = Signature.getInstance("SHA256withECDSAinP1363Format");
            es256.initSign(keys.privateKey());
            es256.update((header + "." + claims).getBytes(StandardCharsets.US_ASCII));
            return "vapid t=" + header + "." + claims + "." + b64(es256.sign()) + ", k=" + keys.publicKeyBase64();
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("Could not sign the VAPID token", e);
        }
    }

    /** True when the value is a P-256 public point and a 16-byte secret, as browsers send them. */
    public static boolean validKeys(String userPublicKey, String authSecret) {
        try {
            publicKey(unb64(userPublicKey));
            return unb64(authSecret).length == 16;
        } catch (RuntimeException | GeneralSecurityException e) {
            return false;
        }
    }

    // ----------------------------------------------------------------------------------------------- helpers

    private static KeyPair newPair() {
        try {
            KeyPairGenerator gen = KeyPairGenerator.getInstance("EC");
            gen.initialize(new ECGenParameterSpec("secp256r1"), RANDOM);
            return gen.generateKeyPair();
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException(e);
        }
    }

    static ECPublicKey publicKey(byte[] point) throws GeneralSecurityException {
        if (point.length != 65 || point[0] != 4) throw new GeneralSecurityException("Not an uncompressed P-256 point");
        ECPoint w = new ECPoint(new BigInteger(1, Arrays.copyOfRange(point, 1, 33)), new BigInteger(1, Arrays.copyOfRange(point, 33, 65)));
        return (ECPublicKey) KeyFactory.getInstance("EC").generatePublic(new ECPublicKeySpec(w, P256));
    }

    static byte[] point(ECPublicKey key) {
        byte[] out = new byte[65];
        out[0] = 4;
        copyUnsigned(key.getW().getAffineX(), out, 1);
        copyUnsigned(key.getW().getAffineY(), out, 33);
        return out;
    }

    private static void copyUnsigned(BigInteger v, byte[] out, int offset) {
        byte[] b = v.toByteArray();
        int start = Math.max(0, b.length - 32);
        System.arraycopy(b, start, out, offset + 32 - (b.length - start), b.length - start);
    }

    private static byte[] hmac(byte[] key, byte[] data) throws GeneralSecurityException {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(key, "HmacSHA256"));
        return mac.doFinal(data);
    }

    /** HKDF-Expand for at most one block (every length here is at most 32). */
    private static byte[] expand(byte[] prk, byte[] info, int length) throws GeneralSecurityException {
        return Arrays.copyOf(hmac(prk, concat(info, new byte[] {1})), length);
    }

    private static byte[] concat(byte[]... parts) {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        for (byte[] p : parts) out.writeBytes(p);
        return out.toByteArray();
    }

    private static String json(String s) {
        return s.replace("\\", "\\\\").replace("\"", "\\\"");
    }

    static String b64(byte[] b) {
        return Base64.getUrlEncoder().withoutPadding().encodeToString(b);
    }

    static byte[] unb64(String s) {
        return Base64.getUrlDecoder().decode(s.trim().replace('+', '-').replace('/', '_').replace("=", ""));
    }
}
