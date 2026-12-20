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
 * <p>The sales version is the same for order data (orders, payments, refunds, returns), which the storefront does not
 * show; panel reports are cached under both ({@link TenantReports}).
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

    /** "epoch.version.salesVersion" of the store; throws when Redis is unavailable. */
    public String withSales(UUID tenantId) {
        List<String> values = redis.opsForValue().multiGet(List.of(EPOCH, key(tenantId), salesKey(tenantId)));
        StringBuilder out = new StringBuilder();
        for (int i = 0; i < 3; i++) {
            String v = values == null || values.get(i) == null ? "0" : values.get(i);
            out.append(i == 0 ? "" : ".").append(v);
        }
        return out.toString();
    }

    public void bump(Collection<UUID> tenantIds) {
        incr(tenantIds.stream().map(StoreVersions::key).toList());
    }

    public void bumpSales(Collection<UUID> tenantIds) {
        incr(tenantIds.stream().map(StoreVersions::salesKey).toList());
    }

    private void incr(List<String> keys) {
        if (keys.isEmpty()) return;
        redis.executePipelined((org.springframework.data.redis.core.RedisCallback<Object>) connection -> {
            for (String k : keys) connection.stringCommands().incr(k.getBytes(java.nio.charset.StandardCharsets.UTF_8));
            return null;
        });
    }

    public void bumpAll() {
        redis.opsForValue().increment(EPOCH);
    }

    private static String key(UUID tenantId) {
        return "sf:ver:" + tenantId;
    }

    private static String salesKey(UUID tenantId) {
        return "sf:sales:" + tenantId;
    }
}
