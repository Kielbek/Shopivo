package pl.shopivo.storefront;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Duration;
import java.util.HexFormat;
import java.util.UUID;
import java.util.regex.Pattern;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.http.HttpHeaders;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;
import org.springframework.web.util.ContentCachingResponseWrapper;
import pl.shopivo.shared.cache.StoreVersions;
import pl.shopivo.stores.StorefrontTenants;

/**
 * Keeps public storefront responses (store, template, categories, product lists and pages, content, collections) in
 * Redis for a short time, under the store's version ({@link StoreVersions}). Any committed change of the store's data
 * moves the version on, so the next request reads fresh data; the TTL only covers what no write announces (a
 * promotion or a blog post whose start time passes) and missed notifications — the same 30 s the responses already
 * allow shared caches ({@code Cache-Control: public, max-age=30}).
 *
 * <p>Only what the controller itself marked public is kept: previews ({@code no-store}), errors and anything personal
 * (cart, checkout, account, "for you" lists) never are. The store is still resolved on every request, so the per-IP
 * limit, the availability checks and usage counting stay as they are. Without Redis requests go straight through.
 */
@Component
@ConditionalOnProperty(name = "shopivo.storefront-cache.enabled", havingValue = "true", matchIfMissing = true)
class StorefrontResponseCache extends OncePerRequestFilter {

    static final Duration TTL = Duration.ofSeconds(30);
    private static final int MAX_BODY = 512 * 1024;
    private static final Logger log = LoggerFactory.getLogger(StorefrontResponseCache.class);
    private static final Pattern CACHEABLE = Pattern.compile("/api/v1/storefront/(template|store|categories|brands|products"
            + "|products/[^/]+|products/[^/]+/(reviews|similar|bought-together)|reviews/latest|promotions/[^/]+|pages/[^/]+|posts"
            + "|posts/[^/]+|blog-categories|faq|contact|collections/[^/]+)");

    private final StorefrontTenants tenants;
    private final StoreVersions versions;
    private final StringRedisTemplate redis;
    private volatile long lastWarning;

    StorefrontResponseCache(StorefrontTenants tenants, StoreVersions versions, StringRedisTemplate redis) {
        this.tenants = tenants;
        this.versions = versions;
        this.redis = redis;
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        return !"GET".equals(request.getMethod()) || !CACHEABLE.matcher(request.getRequestURI()).matches()
                || request.getHeader("X-Store-Preview") != null
                // free-text search: almost every query is different, keeping them would only fill Redis
                || request.getParameter("q") != null;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        UUID tenant;
        try {
            tenant = tenants.resolve(request);
        } catch (RuntimeException e) {
            chain.doFilter(request, response); // the controller answers with the same error
            return;
        }
        // After the subscription ended the controllers refuse what sells: nothing is served from (or kept in) the cache
        if (tenants.mode(request) != pl.shopivo.stores.StorefrontAvailabilityPolicy.Mode.OPEN) {
            chain.doFilter(request, response);
            return;
        }
        String key;
        String hit;
        try {
            key = "sf:r:" + tenant + ":" + versions.current(tenant) + ":" + pl.shopivo.shared.tenancy.CurrencyContext.current().orElse("-") + ":"
                    + pl.shopivo.shared.tenancy.LanguageContext.current().orElse("-") + ":" + hash(request);
            hit = redis.opsForValue().get(key);
        } catch (RuntimeException e) {
            warn(e);
            chain.doFilter(request, response);
            return;
        }
        if (hit != null && write(hit, response)) return;

        ContentCachingResponseWrapper wrapper = new ContentCachingResponseWrapper(response);
        wrapper.setHeader("X-Cache", "MISS");
        chain.doFilter(request, wrapper);
        String cacheControl = wrapper.getHeader(HttpHeaders.CACHE_CONTROL);
        String type = wrapper.getContentType();
        if (wrapper.getStatus() == 200 && cacheControl != null && cacheControl.contains("public") && type != null
                && type.startsWith("application/json") && wrapper.getContentSize() <= MAX_BODY) {
            String body = new String(wrapper.getContentAsByteArray(), StandardCharsets.UTF_8);
            try {
                redis.opsForValue().set(key, type + "\n" + cacheControl + "\n" + body, TTL);
            } catch (RuntimeException e) {
                warn(e);
            }
        }
        wrapper.copyBodyToResponse();
    }

    /** Writes a stored response: content type and Cache-Control on the first two lines, then the JSON body. */
    private static boolean write(String stored, HttpServletResponse response) throws IOException {
        int a = stored.indexOf('\n');
        int b = a < 0 ? -1 : stored.indexOf('\n', a + 1);
        if (b < 0) return false;
        byte[] body = stored.substring(b + 1).getBytes(StandardCharsets.UTF_8);
        response.setStatus(200);
        response.setContentType(stored.substring(0, a));
        response.setHeader(HttpHeaders.CACHE_CONTROL, stored.substring(a + 1, b));
        response.setHeader(HttpHeaders.VARY, "X-Store-Preview, X-Shop-Currency, X-Shop-Language");
        response.setHeader("X-Cache", "HIT");
        response.setContentLength(body.length);
        response.getOutputStream().write(body);
        return true;
    }

    private static String hash(HttpServletRequest request) {
        String target = request.getRequestURI() + "?" + (request.getQueryString() == null ? "" : request.getQueryString());
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(target.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest, 0, 16);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    private void warn(RuntimeException e) {
        long now = System.currentTimeMillis();
        if (now - lastWarning > 10_000) {
            lastWarning = now;
            log.warn("Storefront response cache unavailable, serving from the database: {}", e.toString());
        }
    }
}
