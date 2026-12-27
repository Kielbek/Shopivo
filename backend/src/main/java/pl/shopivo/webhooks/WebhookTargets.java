package pl.shopivo.webhooks;

import java.net.InetAddress;
import java.net.URI;
import java.net.UnknownHostException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import pl.shopivo.shared.error.BusinessRuleException;

/**
 * Which addresses a webhook may go to: public HTTPS hosts only — never loopback, private networks, link-local
 * (cloud metadata) or other internal ranges. Checked when the address is saved and again before every delivery
 * (the name may point elsewhere later). Local development and tests may allow internal addresses.
 */
@Component
public class WebhookTargets {

    private final boolean allowInternal;

    WebhookTargets(@Value("${shopivo.webhooks.allow-internal-targets:false}") boolean allowInternal) {
        this.allowInternal = allowInternal;
    }

    /** The normalised address, or BusinessRuleException WEBHOOK_URL with a reason the merchant can act on. */
    public URI validate(String url) {
        URI uri;
        try {
            uri = URI.create(url == null ? "" : url.trim()).normalize();
        } catch (IllegalArgumentException e) {
            throw invalid("To nie jest poprawny adres URL.");
        }
        if (uri.getHost() == null || uri.getRawUserInfo() != null || uri.getRawFragment() != null) {
            throw invalid("Podaj pełny adres, np. https://twoja-firma.pl/webhooks/shopivo.");
        }
        if (uri.toString().length() > 500) throw invalid("Adres może mieć najwyżej 500 znaków.");
        boolean https = "https".equalsIgnoreCase(uri.getScheme());
        if (!https && !(allowInternal && "http".equalsIgnoreCase(uri.getScheme()))) throw invalid("Adres musi zaczynać się od https://.");
        if (!allowInternal) checkPublic(uri.getHost());
        return uri;
    }

    /** Before sending: the host must still resolve to public addresses only. */
    void checkBeforeSending(URI uri) {
        if (!allowInternal) checkPublic(uri.getHost());
    }

    private static void checkPublic(String host) {
        InetAddress[] addresses;
        try {
            addresses = InetAddress.getAllByName(host);
        } catch (UnknownHostException e) {
            throw invalid("Nie znaleziono serwera " + host + ".");
        }
        for (InetAddress a : addresses) {
            if (internal(a)) throw invalid("Adres prowadzi do sieci wewnętrznej — webhooki wysyłamy tylko na publiczne serwery.");
        }
    }

    static boolean internal(InetAddress a) {
        if (a.isAnyLocalAddress() || a.isLoopbackAddress() || a.isLinkLocalAddress() || a.isSiteLocalAddress() || a.isMulticastAddress()) return true;
        byte[] b = a.getAddress();
        if (b.length == 4) {
            int first = b[0] & 0xff, second = b[1] & 0xff;
            return first == 0 || (first == 100 && second >= 64 && second <= 127) // carrier-grade NAT
                    || (first == 192 && second == 0 && (b[2] & 0xff) == 0) || (first == 198 && (second == 18 || second == 19)) || first >= 240;
        }
        return (b[0] & 0xfe) == 0xfc; // unique local fc00::/7
    }

    private static BusinessRuleException invalid(String message) {
        return new BusinessRuleException("WEBHOOK_URL", message);
    }
}
