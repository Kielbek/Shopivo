package pl.shopivo.newsletter;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Base64;
import java.util.Locale;
import java.util.Optional;
import java.util.UUID;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.stereotype.Component;
import pl.shopivo.shared.config.ShopivoProperties;

/**
 * Unsubscribe links of marketing e-mails (campaigns, cart reminders): {@code base64url(email).hmac}, signed with a key
 * derived from the platform encryption keys and bound to the store. Stateless, so every e-mail can carry one without
 * storing per-recipient tokens; it only ever allows unsubscribing that address from that store.
 */
@Component
public class MarketingTokens {

    private final byte[] key;

    MarketingTokens(ShopivoProperties properties) {
        String material = properties.security() == null || properties.security().encryption() == null
                ? null : properties.security().encryption().keys();
        if (material == null || material.isBlank()) {
            throw new IllegalStateException("shopivo.security.encryption.keys must be configured (unsubscribe links)");
        }
        try {
            this.key = MessageDigest.getInstance("SHA-256").digest(("shopivo-marketing-unsubscribe:" + material).getBytes(StandardCharsets.UTF_8));
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    public String issue(UUID tenantId, String email) {
        String e = email.toLowerCase(Locale.ROOT);
        String encoded = Base64.getUrlEncoder().withoutPadding().encodeToString(e.getBytes(StandardCharsets.UTF_8));
        return encoded + "." + sign(tenantId + "|" + e);
    }

    /** The address the token was issued for, if it is genuine and for this store. */
    public Optional<String> verify(UUID tenantId, String token) {
        if (token == null || token.length() > 800) return Optional.empty();
        int dot = token.lastIndexOf('.');
        if (dot <= 0) return Optional.empty();
        try {
            String email = new String(Base64.getUrlDecoder().decode(token.substring(0, dot)), StandardCharsets.UTF_8);
            boolean ok = MessageDigest.isEqual(sign(tenantId + "|" + email).getBytes(StandardCharsets.US_ASCII),
                    token.substring(dot + 1).getBytes(StandardCharsets.US_ASCII));
            return ok ? Optional.of(email) : Optional.empty();
        } catch (IllegalArgumentException e) {
            return Optional.empty();
        }
    }

    /** Signature of a tracked link in a campaign e-mail, so the click endpoint only ever redirects to links we wrote. */
    public String signLink(UUID tenantId, UUID campaignId, UUID subscriberId, String url) {
        return sign("click|" + tenantId + "|" + campaignId + "|" + subscriberId + "|" + url).substring(0, 22);
    }

    public boolean linkValid(UUID tenantId, UUID campaignId, UUID subscriberId, String url, String signature) {
        return signature != null && MessageDigest.isEqual(signLink(tenantId, campaignId, subscriberId, url).getBytes(StandardCharsets.US_ASCII),
                signature.getBytes(StandardCharsets.US_ASCII));
    }

    private String sign(String payload) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(key, "HmacSHA256"));
            return Base64.getUrlEncoder().withoutPadding().encodeToString(mac.doFinal(payload.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }
}
