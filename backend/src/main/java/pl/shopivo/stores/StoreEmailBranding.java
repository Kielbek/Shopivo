package pl.shopivo.stores;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * The store's identity in the e-mails it sends to its customers (order notices, newsletter, carts, codes, gift cards,
 * account messages): its name, its icon (Ustawienia → Ogólne → Ikona sklepu, as a PNG/JPEG — mail clients do not show
 * SVG or data URIs), its address and contact e-mail. Every store e-mail puts these into the shared layout, so they all
 * look the same.
 */
@Component
public class StoreEmailBranding {

    private final List<StoreIcons> icons;
    private final String urlTemplate;

    StoreEmailBranding(List<StoreIcons> icons, @Value("${shopivo.storefront-url-template:https://{host}}") String urlTemplate) {
        this.icons = icons;
        this.urlTemplate = urlTemplate;
    }

    /** The storefront's base address, e.g. https://sklep.pl (null when the store has no address yet). */
    public String storeUrl(StoreView store) {
        return store.primaryHostname() == null ? null : urlTemplate.replace("{host}", store.primaryHostname());
    }

    /** A store path (e.g. a product photo from the media API) as an absolute address mail clients can load. */
    public String absolute(StoreView store, String url) {
        if (url == null || url.isBlank() || url.startsWith("http")) return url == null || url.isBlank() ? null : url;
        String base = storeUrl(store);
        return base == null || !url.startsWith("/") ? null : base + url;
    }

    /** Layout variables: {@code brand}, {@code brandIcon}, {@code storeUrl}, {@code storeHost}, {@code storeEmail}. */
    public Map<String, Object> of(StoreView store) {
        Map<String, Object> vars = new HashMap<>();
        vars.put("brand", store.name());
        String icon = null;
        for (StoreIcons i : icons) {
            icon = i.emailIconOf(store.tenantId());
            if (icon != null) break;
        }
        String absoluteIcon = absolute(store, icon);
        if (absoluteIcon != null) vars.put("brandIcon", absoluteIcon);
        String url = storeUrl(store);
        if (url != null) {
            vars.put("storeUrl", url);
            vars.put("storeHost", store.primaryHostname());
        }
        if (store.contactEmail() != null && !store.contactEmail().isBlank()) vars.put("storeEmail", store.contactEmail());
        return vars;
    }
}
