package pl.shopivo.shared.cache;

import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Component;

/**
 * The version of each store's public data, kept in Redis and shared by all backend nodes. Cached storefront responses
 * are stored under it; a change of the store's data (see {@link StoreChangeListener}) moves it on, so old entries are
 * never read again and expire on their own. The epoch moves every store on at once (used when changes may have been
 * missed, e.g. after the listener lost its database connection).
 *
 * <p>The keys have no expiry: a version that disappeared and started again from 0 could meet entries stored under 0.
 */
@Component
public class StoreVersions {

    static final String EPOCH = "sf:epoch";

    private final StringRedisTemplate redis;

    StoreVersions(StringRedisTemplate redis) {
        this.redis = redis;
    }

    /** "epoch.version" of the store; throws when Redis is unavailable (callers then skip the cache). */
    public String current(UUID tenantId) {
        List<String> values = redis.opsForValue().multiGet(List.of(EPOCH, key(tenantId)));
        String epoch = values == null || values.get(0) == null ? "0" : values.get(0);
        String version = values == null || values.get(1) == null ? "0" : values.get(1);
        return epoch + "." + version;
    }

    public void bump(Collection<UUID> tenantIds) {
        if (tenantIds.isEmpty()) return;
        redis.executePipelined((org.springframework.data.redis.core.RedisCallback<Object>) connection -> {
            for (UUID id : tenantIds) connection.stringCommands().incr(key(id).getBytes(java.nio.charset.StandardCharsets.UTF_8));
            return null;
        });
    }

    public void bumpAll() {
        redis.opsForValue().increment(EPOCH);
    }

    private static String key(UUID tenantId) {
        return "sf:ver:" + tenantId;
    }
}
