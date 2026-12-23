package pl.shopivo.catalog;

import java.util.UUID;

/** Extension point: other modules clean up (or refuse) before a product is deleted, inside the same transaction. */
public interface ProductRemoval {

    void beforeDelete(UUID productId);
}
