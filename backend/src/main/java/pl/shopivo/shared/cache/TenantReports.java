package pl.shopivo.shared.cache;

import java.time.Duration;
import java.util.List;
import java.util.UUID;
import java.util.function.Supplier;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Component;
import pl.shopivo.shared.tenancy.TenantContext;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

/**
 * Panel report figures (overview, Analytics) of the current store, kept in Redis under the store's version and sales
 * version ({@link StoreVersions#withSales}): a new or changed order, payment, refund or return moves the sales version
 * on, so the next request computes fresh figures. What no trigger sees (carts, visits, the passing of time) is bounded
 * by the time to live the caller picks.
 *
 * <p>Call it only after the caller's permission and plan checks: the entry is shared by everyone in the store.
 * Without Redis the figures are computed every time.
 */
@Component
public class TenantReports {

    private static final Logger log = LoggerFactory.getLogger(TenantReports.class);

    private final StringRedisTemplate redis;
    private final StoreVersions versions;
    private final JsonMapper json;
    private final boolean enabled;
    private volatile long lastWarning;

    TenantReports(StringRedisTemplate redis, StoreVersions versions, JsonMapper json,
            @Value("${shopivo.storefront-cache.enabled:true}") boolean enabled) {
        this.redis = redis;
        this.versions = versions;
        this.json = json;
        this.enabled = enabled;
    }

    /**
     * @param name   the report, e.g. "summary"
     * @param params everything the figures depend on besides the store (dates, limits; "today" for rolling periods)
     */
    public <T> T get(String name, List<?> params, Duration ttl, TypeReference<T> type, Supplier<T> load) {
        if (!enabled) return load.get();
        UUID tenant = TenantContext.requireTenantId();
        String key;
        String cached;
        try {
            key = "rp:" + tenant + ":" + versions.withSales(tenant) + ":" + name + ":"
                    + params.stream().map(String::valueOf).collect(Collectors.joining(","));
            cached = redis.opsForValue().get(key);
        } catch (RuntimeException e) {
            warn(e);
            return load.get();
        }
        if (cached != null) {
            try {
                return json.readValue(cached, type);
            } catch (RuntimeException e) {
                warn(e); // e.g. a record changed shape in a new release: compute it again below
            }
        }
        T value = load.get();
        try {
            redis.opsForValue().set(key, json.writeValueAsString(value), ttl);
        } catch (RuntimeException e) {
            warn(e);
        }
        return value;
    }

    private void warn(RuntimeException e) {
        long now = System.currentTimeMillis();
        if (now - lastWarning > 10_000) {
            lastWarning = now;
            log.warn("Report cache unavailable, computing from the database: {}", e.toString());
        }
    }
}
