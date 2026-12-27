package pl.shopivo.downloads;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Pattern;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.support.TransactionTemplate;
import pl.shopivo.audit.AuditEntry;
import pl.shopivo.audit.AuditLog;
import pl.shopivo.catalog.ProductRemoval;
import pl.shopivo.email.EmailMessage;
import pl.shopivo.email.EmailSender;
import pl.shopivo.email.EmailTemplates;
import pl.shopivo.media.Media;
import pl.shopivo.media.MediaQuotaPolicy;
import pl.shopivo.media.ObjectStorage;
import pl.shopivo.media.StorageUsage;
import pl.shopivo.orders.Orders;
import pl.shopivo.shared.crypto.Tokens;
import pl.shopivo.shared.error.ApiException;
import pl.shopivo.shared.error.BusinessRuleException;
import pl.shopivo.shared.error.NotFoundException;
import pl.shopivo.shared.persistence.UuidV7;
import pl.shopivo.shared.tenancy.TenantContext;
import pl.shopivo.stores.StoreView;
import pl.shopivo.stores.Stores;

/**
 * Files of digital products and their delivery. A file is streamed to object storage first and recorded in a short
 * transaction afterwards (count and storage limit re-checked under a per-store lock). Once an order is paid the buyer
 * gets an e-mail with one link per file: the link carries a random token (only its SHA-256 is stored), works for
 * {@link #VALID} and allows {@link #DOWNLOAD_LIMIT} downloads of each file. Sending a fresh link replaces the token and
 * starts the counts again.
 */
@Service
public class DigitalFiles implements StorageUsage, ProductRemoval {

    private static final Logger log = LoggerFactory.getLogger(DigitalFiles.class);
    public static final int MAX_FILES = 10;
    public static final long MAX_BYTES = 500L * 1024 * 1024;
    public static final Duration VALID = Duration.ofDays(30);
    public static final int DOWNLOAD_LIMIT = 5;
    private static final Pattern CONTENT_TYPE = Pattern.compile("^[\\w.+-]{1,60}/[\\w.+-]{1,60}$");
    private static final ZoneId ZONE = ZoneId.of("Europe/Warsaw");
    private static final DateTimeFormatter DATE = DateTimeFormatter.ofPattern("d MMMM yyyy", Locale.forLanguageTag("pl-PL"));

    private final JdbcTemplate jdbc;
    private final ObjectStorage storage;
    private final Media media;
    private final List<MediaQuotaPolicy> quota;
    private final TransactionTemplate tx;
    private final Orders orders;
    private final Stores stores;
    private final EmailTemplates templates;
    private final EmailSender sender;
    private final AuditLog auditLog;
    private final String urlTemplate;

    private final pl.shopivo.stores.StoreEmailBranding branding;

    DigitalFiles(JdbcTemplate jdbc, ObjectStorage storage, Media media, List<MediaQuotaPolicy> quota, TransactionTemplate tx,
            Orders orders, Stores stores, EmailTemplates templates, EmailSender sender, AuditLog auditLog,
            @Value("${shopivo.storefront-url-template:https://{host}}") String urlTemplate, pl.shopivo.stores.StoreEmailBranding branding) {
        this.branding = branding;
        this.jdbc = jdbc;
        this.storage = storage;
        this.media = media;
        this.quota = quota;
        this.tx = tx;
        this.orders = orders;
        this.stores = stores;
        this.templates = templates;
        this.sender = sender;
        this.auditLog = auditLog;
        this.urlTemplate = urlTemplate;
    }

    public record FileView(UUID id, String name, String contentType, long sizeBytes, Instant createdAt) {
    }

    /** Delivery of an order's files: {@code sentAt} null until the link went out. */
    public record Delivery(Instant sentAt, Instant expiresAt, boolean expired, int limit, List<FileDownloads> files) {
    }

    public record FileDownloads(UUID id, String name, long sizeBytes, int downloads) {
    }

    /** A file the visitor may download now (the count is already taken). */
    public record Download(String name, long sizeBytes, String storageKey) {
    }

    // ------------------------------------------------------------------------------------------------ panel: files

    @Transactional(readOnly = true)
    public List<FileView> list(UUID productId) {
        UUID tenant = TenantContext.requireTenantId();
        requireProduct(tenant, productId, false);
        return files(tenant, productId);
    }

    /**
     * Stores a file of a digital product. Not transactional: the body is copied to a temporary file (at most
     * {@link #MAX_BYTES}) and uploaded before the short transaction that records it.
     */
    public FileView upload(UUID productId, String rawName, String rawContentType, InputStream body) {
        if (TransactionSynchronizationManager.isActualTransactionActive()) {
            throw new IllegalStateException("DigitalFiles.upload must be called outside a transaction");
        }
        UUID tenant = TenantContext.requireTenantId();
        String name = cleanName(rawName);
        String contentType = rawContentType != null && CONTENT_TYPE.matcher(rawContentType.strip()).matches()
                ? rawContentType.strip().toLowerCase(Locale.ROOT) : "application/octet-stream";
        tx.executeWithoutResult(s -> {
            requireProduct(tenant, productId, true);
            checkCount(tenant, productId);
        });
        Path tmp = null;
        UUID id = UuidV7.generate();
        String key = "files/" + tenant + "/" + id;
        boolean stored = false;
        try {
            tmp = Files.createTempFile("shopivo-file", ".bin");
            long size = copyLimited(body, tmp);
            if (size == 0) throw new BusinessRuleException("EMPTY_FILE", "Plik jest pusty.");
            storage.putFile(key, tmp, contentType);
            stored = true;
            FileView view = tx.execute(s -> {
                requireProduct(tenant, productId, true);
                jdbc.query("select pg_advisory_xact_lock(hashtextextended(?, 0))", rs -> { }, "media:" + tenant);
                checkCount(tenant, productId);
                long used = media.usedBytes();
                quota.forEach(q -> q.checkCanStore(tenant, used, size));
                Integer position = jdbc.queryForObject("select coalesce(max(position) + 1, 0) from product_files where tenant_id = ? and product_id = ?",
                        Integer.class, tenant, productId);
                jdbc.update("""
                        insert into product_files (id, tenant_id, product_id, file_name, content_type, size_bytes, storage_key, position)
                        values (?, ?, ?, ?, ?, ?, ?, ?)""", id, tenant, productId, name, contentType, size, key, position);
                auditLog.record(AuditEntry.tenant("product.file.added", tenant, "product", productId));
                return new FileView(id, name, contentType, size, Instant.now());
            });
            stored = false; // committed: keep the object
            return view;
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        } finally {
            if (stored) deleteQuietly(key);
            if (tmp != null) {
                try {
                    Files.deleteIfExists(tmp);
                } catch (IOException ignored) {
                    // temporary directory is cleaned by the system
                }
            }
        }
    }

    @Transactional
    public void delete(UUID productId, UUID fileId) {
        UUID tenant = TenantContext.requireTenantId();
        requireProduct(tenant, productId, true);
        List<String> keys = jdbc.queryForList("delete from product_files where id = ? and tenant_id = ? and product_id = ? returning storage_key",
                String.class, fileId, tenant, productId);
        if (keys.isEmpty()) throw new NotFoundException("Nie znaleziono pliku.");
        auditLog.record(AuditEntry.tenant("product.file.removed", tenant, "product", productId));
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCommit() {
                deleteQuietly(keys.getFirst());
            }
        });
    }

    /** A product whose files buyers can still download is archived, not deleted; otherwise its files go with it. */
    @Override
    public void beforeDelete(UUID productId) {
        UUID tenant = TenantContext.requireTenantId();
        Integer active = jdbc.queryForObject("""
                select count(*) from order_downloads d
                where d.tenant_id = ? and d.expires_at > now()
                  and exists (select 1 from order_items i where i.order_id = d.order_id and i.tenant_id = d.tenant_id and i.product_id = ?)
                  and exists (select 1 from product_files f where f.tenant_id = d.tenant_id and f.product_id = ?)""",
                Integer.class, tenant, productId, productId);
        if (active != null && active > 0) {
            throw new BusinessRuleException("PRODUCT_HAS_DOWNLOADS",
                    "Klienci mogą jeszcze pobierać pliki tego produktu. Zarchiwizuj go zamiast usuwać.");
        }
        List<String> keys = jdbc.queryForList("delete from product_files where tenant_id = ? and product_id = ? returning storage_key",
                String.class, tenant, productId);
        if (keys.isEmpty()) return;
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCommit() {
                keys.forEach(k -> deleteQuietly(k));
            }
        });
    }

    @Override
    public long usedBytes(UUID tenantId) {
        Long used = jdbc.queryForObject("select coalesce(sum(size_bytes), 0) from product_files where tenant_id = ?", Long.class, tenantId);
        return used == null ? 0 : used;
    }

    // ------------------------------------------------------------------------------------------------ delivery

    /** The order's files and their downloads; null when the order has no files to deliver. */
    @Transactional(readOnly = true)
    public Delivery delivery(UUID orderId) {
        UUID tenant = TenantContext.requireTenantId();
        Map<String, Object> order = order(tenant, orderId);
        List<FileDownloads> files = jdbc.query("""
                select f.id, f.file_name, f.size_bytes, coalesce(c.downloads, 0) as downloads
                from product_files f
                left join order_download_counts c on c.order_id = ? and c.file_id = f.id
                where f.tenant_id = ? and f.product_id in (select product_id from order_items where order_id = ? and tenant_id = ?)
                order by f.product_id, f.position""",
                (rs, i) -> new FileDownloads(rs.getObject("id", UUID.class), rs.getString("file_name"), rs.getLong("size_bytes"),
                        rs.getInt("downloads")), orderId, tenant, orderId, tenant);
        if (files.isEmpty() || order == null) return null;
        List<Map<String, Object>> d = jdbc.queryForList("select expires_at, sent_at from order_downloads where order_id = ? and tenant_id = ?",
                orderId, tenant);
        if (d.isEmpty()) return new Delivery(null, null, false, DOWNLOAD_LIMIT, files);
        Instant expires = ((Timestamp) d.getFirst().get("expires_at")).toInstant();
        Timestamp sent = (Timestamp) d.getFirst().get("sent_at");
        return new Delivery(sent == null ? null : sent.toInstant(), expires, expires.isBefore(Instant.now()), DOWNLOAD_LIMIT, files);
    }

    /** After payment (event listener): sends the link once; an order without files is left alone. */
    public void deliverAfterPayment(UUID orderId) {
        EmailMessage message = tx.execute(s -> {
            UUID tenant = TenantContext.requireTenantId();
            Integer sent = jdbc.queryForObject("select count(*) from order_downloads where order_id = ? and tenant_id = ?", Integer.class,
                    orderId, tenant);
            if (sent != null && sent > 0) return null;
            return issue(orderId, null, false);
        });
        if (message != null) sender.send(message);
    }

    /** Panel: a fresh link (new token, counts from zero, valid again for 30 days), e-mailed to the buyer. */
    public Delivery resend(UUID orderId, UUID actor) {
        EmailMessage message = tx.execute(s -> issue(orderId, actor, true));
        if (message == null) throw new BusinessRuleException("NO_FILES", "Produkty z tego zamówienia nie mają plików do pobrania.");
        sender.send(message);
        return tx.execute(s -> delivery(orderId));
    }

    private EmailMessage issue(UUID orderId, UUID actor, boolean manual) {
        UUID tenant = TenantContext.requireTenantId();
        Map<String, Object> order = jdbc.queryForList("""
                select number, email, status, payment_status from orders where id = ? and tenant_id = ? for update""", orderId, tenant)
                .stream().findFirst().orElseThrow(() -> new NotFoundException("Nie znaleziono zamówienia."));
        if (!"PAID".equals(order.get("payment_status")) || "CANCELED".equals(order.get("status"))) {
            if (manual) throw new BusinessRuleException("NOT_PAID", "Link wyślemy po opłaceniu zamówienia.");
            return null;
        }
        List<Map<String, Object>> files = jdbc.queryForList("""
                select f.id, f.file_name, f.size_bytes from product_files f
                where f.tenant_id = ? and f.product_id in (select product_id from order_items where order_id = ? and tenant_id = ?)
                order by f.product_id, f.position""", tenant, orderId, tenant);
        if (files.isEmpty()) return null;
        String email = (String) order.get("email");
        if (email == null || email.isBlank()) {
            if (manual) throw new BusinessRuleException("NO_EMAIL", "Zamówienie nie ma adresu e-mail.");
            return null;
        }
        String token = Tokens.newToken();
        Instant expires = Instant.now().plus(VALID);
        jdbc.update("delete from order_download_counts where order_id = ? and tenant_id = ?", orderId, tenant);
        jdbc.update("""
                insert into order_downloads (order_id, tenant_id, token_hash, expires_at, sent_at) values (?, ?, ?, ?, now())
                on conflict (order_id) do update set token_hash = excluded.token_hash, expires_at = excluded.expires_at,
                    sent_at = now(), created_at = now()""", orderId, tenant, Tokens.sha256(token), Timestamp.from(expires));
        String until = DATE.format(expires.atZone(ZONE));
        orders.recordEvent(orderId, "DOWNLOADS", (manual ? "Wysłano nowy link do pobrania plików" : "Wysłano link do pobrania plików")
                + " (ważny do " + until + ")", false, actor);
        auditLog.record(AuditEntry.tenant(manual ? "order.downloads.resent" : "order.downloads.sent", tenant, "order", orderId));
        return email(stores.current(), email, ((Number) order.get("number")).longValue(), token, until, files);
    }

    EmailMessage email(StoreView store, String to, long number, String token, String until, List<Map<String, Object>> files) {
        String base = urlTemplate.replace("{host}", store.primaryHostname());
        List<Map<String, String>> links = new ArrayList<>();
        for (Map<String, Object> f : files) {
            links.add(Map.of("name", (String) f.get("file_name"), "size", size(((Number) f.get("size_bytes")).longValue()),
                    "url", base + "/pobierz/" + token + "/" + f.get("id")));
        }
        Map<String, Object> vars = new HashMap<>();
        vars.put("subject", "Pliki z zamówienia nr " + number + " są gotowe do pobrania");
        vars.putAll(branding.of(store));
        vars.put("preheader", "Dziękujemy za zakupy w sklepie " + store.name() + ". Twoje pliki czekają.");
        vars.put("heading", "Twoje pliki są gotowe");
        vars.put("lines", List.of("Dziękujemy za zamówienie nr " + number + ". Płatność dotarła, więc możesz pobrać zakupione pliki."));
        vars.put("files", links);
        vars.put("footnote", "Linki działają do " + until + " i pozwalają pobrać każdy plik " + DOWNLOAD_LIMIT
                + " razy. Zapisz pliki na swoim urządzeniu. Jeśli coś nie działa, odpowiedz na tę wiadomość.");
        EmailMessage message = templates.render("downloads", to, vars);
        return store.contactEmail() != null ? message.withReplyTo(store.contactEmail()) : message;
    }

    // ------------------------------------------------------------------------------------------------ storefront

    /** Checks the link and takes one download of the file; throws {@link ApiException} with a message for the buyer. */
    @Transactional
    public Download take(String token, UUID fileId) {
        UUID tenant = TenantContext.requireTenantId();
        if (token == null || token.length() < 20 || token.length() > 100) throw new NotFoundException("Ten link jest nieprawidłowy.");
        Map<String, Object> d = jdbc.queryForList("""
                select d.order_id, d.expires_at, o.status, o.payment_status from order_downloads d join orders o on o.id = d.order_id
                where d.token_hash = ? and d.tenant_id = ?""", Tokens.sha256(token), tenant).stream().findFirst()
                .orElseThrow(() -> new NotFoundException("Ten link jest nieprawidłowy albo został zastąpiony nowym. Sprawdź najnowszą wiadomość ze sklepu."));
        UUID orderId = (UUID) d.get("order_id");
        if ("CANCELED".equals(d.get("status")) || !"PAID".equals(d.get("payment_status"))) {
            throw new ApiException(HttpStatus.GONE, "ORDER_NOT_ACTIVE", "Zamówienie zostało anulowane albo zwrócone, więc pliki nie są już dostępne.");
        }
        if (((Timestamp) d.get("expires_at")).toInstant().isBefore(Instant.now())) {
            throw new ApiException(HttpStatus.GONE, "LINK_EXPIRED", "Ten link wygasł. Napisz do sklepu, a otrzymasz nowy.");
        }
        Map<String, Object> f = jdbc.queryForList("""
                select file_name, size_bytes, storage_key from product_files
                where id = ? and tenant_id = ? and product_id in (select product_id from order_items where order_id = ? and tenant_id = ?)""",
                fileId, tenant, orderId, tenant).stream().findFirst()
                .orElseThrow(() -> new NotFoundException("Ten plik nie jest już dostępny. Napisz do sklepu."));
        List<Integer> taken = jdbc.queryForList("""
                insert into order_download_counts (order_id, file_id, tenant_id, downloads, last_at) values (?, ?, ?, 1, now())
                on conflict (order_id, file_id) do update set downloads = order_download_counts.downloads + 1, last_at = now()
                where order_download_counts.downloads < ?
                returning downloads""", Integer.class, orderId, fileId, tenant, DOWNLOAD_LIMIT);
        if (taken.isEmpty()) {
            throw new ApiException(HttpStatus.GONE, "DOWNLOAD_LIMIT", "Ten plik pobrano już " + DOWNLOAD_LIMIT
                    + " razy. Napisz do sklepu, a otrzymasz nowy link.");
        }
        return new Download((String) f.get("file_name"), ((Number) f.get("size_bytes")).longValue(), (String) f.get("storage_key"));
    }

    public java.util.Optional<InputStream> open(Download download) {
        return storage.open(download.storageKey());
    }

    // ------------------------------------------------------------------------------------------------ helpers

    private void requireProduct(UUID tenant, UUID productId, boolean forUpdate) {
        List<String> type = jdbc.queryForList("select type from products where id = ? and tenant_id = ?" + (forUpdate ? " for update" : ""),
                String.class, productId, tenant);
        if (type.isEmpty()) throw new NotFoundException("Nie znaleziono produktu.");
        if (forUpdate && !"DIGITAL".equals(type.getFirst())) {
            throw new BusinessRuleException("NOT_DIGITAL", "Pliki można dodać tylko do produktu cyfrowego.");
        }
    }

    private void checkCount(UUID tenant, UUID productId) {
        Integer n = jdbc.queryForObject("select count(*) from product_files where tenant_id = ? and product_id = ?", Integer.class, tenant, productId);
        if (n != null && n >= MAX_FILES) {
            throw new BusinessRuleException("TOO_MANY_FILES", "Produkt może mieć najwyżej " + MAX_FILES + " plików.");
        }
    }

    private List<FileView> files(UUID tenant, UUID productId) {
        return jdbc.query("""
                select id, file_name, content_type, size_bytes, created_at from product_files
                where tenant_id = ? and product_id = ? order by position, created_at""",
                (rs, i) -> new FileView(rs.getObject("id", UUID.class), rs.getString("file_name"), rs.getString("content_type"),
                        rs.getLong("size_bytes"), rs.getTimestamp("created_at").toInstant()), tenant, productId);
    }

    private Map<String, Object> order(UUID tenant, UUID orderId) {
        return jdbc.queryForList("select id from orders where id = ? and tenant_id = ?", orderId, tenant).stream().findFirst()
                .orElseThrow(() -> new NotFoundException("Nie znaleziono zamówienia."));
    }

    static long copyLimited(InputStream in, Path target) throws IOException {
        long total = 0;
        byte[] buffer = new byte[64 * 1024];
        try (OutputStream out = Files.newOutputStream(target)) {
            int n;
            while ((n = in.read(buffer)) != -1) {
                total += n;
                if (total > MAX_BYTES) {
                    throw new ApiException(HttpStatus.CONTENT_TOO_LARGE, "FILE_TOO_LARGE", "Plik może mieć najwyżej 500 MB.");
                }
                out.write(buffer, 0, n);
            }
        }
        return total;
    }

    /** File name for display and download: no folders, no control characters, at most 200 characters. */
    static String cleanName(String raw) {
        String name = raw == null ? "" : raw;
        name = name.substring(Math.max(name.lastIndexOf('/'), name.lastIndexOf('\\')) + 1);
        name = name.replaceAll("[\\p{Cntrl}\"<>|*?:]", "").strip();
        if (name.length() > 200) {
            int dot = name.lastIndexOf('.');
            String ext = dot > 0 && name.length() - dot <= 12 ? name.substring(dot) : "";
            name = name.substring(0, 200 - ext.length()) + ext;
        }
        if (name.isBlank() || name.equals(".") || name.equals("..")) throw new BusinessRuleException("INVALID_FILE_NAME", "Podaj nazwę pliku.");
        return name;
    }

    static String size(long bytes) {
        if (bytes < 1024) return bytes + " B";
        if (bytes < 1024 * 1024) return String.format(Locale.forLanguageTag("pl-PL"), "%.0f KB", bytes / 1024.0);
        if (bytes < 1024L * 1024 * 1024) return String.format(Locale.forLanguageTag("pl-PL"), "%.1f MB", bytes / 1024.0 / 1024);
        return String.format(Locale.forLanguageTag("pl-PL"), "%.2f GB", bytes / 1024.0 / 1024 / 1024);
    }

    private void deleteQuietly(String key) {
        try {
            storage.delete(key);
        } catch (RuntimeException e) {
            log.warn("Could not remove stored file: {}", e.getClass().getSimpleName());
        }
    }
}
