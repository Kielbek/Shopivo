package pl.shopivo.stores;

import java.util.Collection;
import java.util.Map;
import java.util.UUID;

/** Supplies each store's icon (data URI or image URL) for the user's store list; implemented by the module that keeps the icon. */
public interface StoreIcons {

    Map<UUID, String> iconsOf(Collection<UUID> tenantIds);

    /** The icon as an image path for e-mails (PNG/JPEG, no SVG), or null when the store has no image icon. */
    default String emailIconOf(UUID tenantId) {
        return null;
    }
}
