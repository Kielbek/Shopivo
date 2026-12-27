package pl.shopivo.media;

import java.io.InputStream;
import java.nio.file.Path;
import java.util.Optional;

/** Minimal object storage used for media (S3 / R2 / MinIO in production, local directory in development and tests). */
public interface ObjectStorage {

    void put(String key, byte[] content, String contentType);

    Optional<byte[]> get(String key);

    void delete(String key);

    /** Stores a (possibly large) file from disk without loading it into memory. */
    void putFile(String key, Path file, String contentType);

    /** Opens an object for streaming; the caller closes the stream. */
    Optional<InputStream> open(String key);
}
