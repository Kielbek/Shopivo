package pl.shopivo.shared.cache;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.SQLException;
import java.sql.Statement;
import java.time.Duration;
import java.util.HashSet;
import java.util.Set;
import java.util.UUID;
import org.postgresql.PGConnection;
import org.postgresql.PGNotification;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.SmartLifecycle;
import org.springframework.stereotype.Component;

/**
 * Listens on PostgreSQL's 'store_changed' and 'sales_changed' channels (database triggers send a store's id after every
 * committed change of its data, migrations V90 and V91) and moves that store's version or sales version on in Redis, so
 * cached storefront responses and panel reports are not used any more. Every backend node listens; several bumps for one change are harmless.
 *
 * <p>A notification can be missed while the connection is down or Redis is unavailable; the listener then moves every
 * store on (epoch). Entries also expire after a short time, so a miss never shows old data for long.
 *
 * <p>Uses its own connection outside the pool (LISTEN keeps it for good) with the application's credentials.
 */
@Component
@ConditionalOnProperty(name = "shopivo.storefront-cache.enabled", havingValue = "true", matchIfMissing = true)
class StoreChangeListener implements SmartLifecycle {

    private static final Logger log = LoggerFactory.getLogger(StoreChangeListener.class);
    private static final Duration POLL = Duration.ofSeconds(10);

    private final StoreVersions versions;
    private final String url;
    private final String user;
    private final String password;
    private volatile boolean running;
    private volatile Thread thread;
    private volatile Connection connection;

    StoreChangeListener(StoreVersions versions, @Value("${spring.datasource.url}") String url,
            @Value("${spring.datasource.username}") String user, @Value("${spring.datasource.password:}") String password) {
        this.versions = versions;
        this.url = url;
        this.user = user;
        this.password = password;
    }

    @Override
    public void start() {
        running = true;
        thread = Thread.ofPlatform().daemon().name("store-change-listener").start(this::run);
    }

    @Override
    public void stop() {
        running = false;
        Thread t = thread;
        if (t != null) t.interrupt();
        closeQuietly();
    }

    @Override
    public boolean isRunning() {
        return running;
    }

    private void run() {
        long backoff = 1_000;
        boolean everyStore = true; // nothing heard yet: entries from before this start may be stale
        while (running) {
            try {
                connection = DriverManager.getConnection(url, user, password);
                try (Statement s = connection.createStatement()) {
                    s.execute("LISTEN store_changed");
                    s.execute("LISTEN sales_changed");
                }
                PGConnection pg = connection.unwrap(PGConnection.class);
                backoff = 1_000;
                while (running) {
                    if (everyStore) {
                        try {
                            versions.bumpAll();
                            everyStore = false;
                        } catch (RuntimeException e) {
                            log.warn("Could not move every store version on in Redis ({}); will retry", e.toString());
                        }
                    }
                    PGNotification[] received = pg.getNotifications((int) POLL.toMillis());
                    if (received == null || received.length == 0) {
                        // also notices a dead connection, which waiting for notifications alone would not
                        try (Statement s = connection.createStatement()) {
                            s.execute("select 1");
                        }
                        continue;
                    }
                    Set<UUID> stores = new HashSet<>();
                    Set<UUID> sales = new HashSet<>();
                    for (PGNotification n : received) {
                        try {
                            UUID id = UUID.fromString(n.getParameter());
                            ("sales_changed".equals(n.getName()) ? sales : stores).add(id);
                        } catch (IllegalArgumentException ignored) {
                            // not a store id: nothing to move on
                        }
                    }
                    try {
                        versions.bump(stores);
                        versions.bumpSales(sales);
                    } catch (RuntimeException e) {
                        log.warn("Could not move store versions on in Redis ({}); every store will be moved on", e.toString());
                        everyStore = true;
                    }
                }
            } catch (SQLException | RuntimeException e) {
                if (!running) break;
                everyStore = true;
                log.warn("Store change listener lost its database connection ({}); retrying in {} ms", e.toString(), backoff);
                closeQuietly();
                try {
                    Thread.sleep(backoff);
                } catch (InterruptedException ie) {
                    Thread.currentThread().interrupt();
                    break;
                }
                backoff = Math.min(backoff * 2, 30_000);
            }
        }
        closeQuietly();
    }

    private void closeQuietly() {
        Connection c = connection;
        connection = null;
        if (c == null) return;
        try {
            c.close();
        } catch (SQLException ignored) {
            // closing anyway
        }
    }
}
