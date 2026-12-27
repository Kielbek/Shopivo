package pl.shopivo.media;

import java.util.UUID;

/** Extension point: other files of a store kept in object storage (e.g. digital product files) count towards its plan limit. */
public interface StorageUsage {

    long usedBytes(UUID tenantId);
}
