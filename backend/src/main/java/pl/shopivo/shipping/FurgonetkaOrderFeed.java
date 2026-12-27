package pl.shopivo.shipping;

import java.time.Instant;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;
import pl.shopivo.audit.AuditEntry;
import pl.shopivo.audit.AuditLog;
import pl.shopivo.catalog.CatalogLookup;
import pl.shopivo.orders.OrderModel.Address;
import pl.shopivo.orders.OrderModel.OrderItemView;
import pl.shopivo.orders.OrderModel.OrderStatus;
import pl.shopivo.orders.OrderModel.OrderView;
import pl.shopivo.orders.OrderModel.PaymentMethod;
import pl.shopivo.orders.OrderModel.PaymentStatus;
import pl.shopivo.orders.Orders;
import pl.shopivo.shared.config.ShopivoProperties;
import pl.shopivo.shared.crypto.SecretEncryptor;
import pl.shopivo.shared.crypto.Tokens;
import pl.shopivo.shared.error.BusinessRuleException;
import pl.shopivo.shared.error.NotFoundException;
import pl.shopivo.shared.tenancy.TenantContext;

/**
 * Furgonetka.pl "Własne" (own integration), following Furgonetka's "Wzór API integracji e-commerce": Furgonetka pulls
 * the store's orders to ship ({@code GET {url}/orders?datetime=…&limit=100}) and, after a label is made, posts the parcel
 * number back ({@code POST {url}/orders/{id}/tracking_number}). Each request carries the token the merchant generated
 * here in the {@code Authorization} header; the store is identified by the URL and the token is checked against its hash.
 */
@Service
public class FurgonetkaOrderFeed {

    static final int MAX_LIMIT = 100;
    /** First pull (no {@code datetime}): orders changed in the last 30 days. */
    static final long FIRST_PULL_DAYS = 30;
    /** Furgonetka's date format (ISO 8601 without offset), in Polish time. */
    static final ZoneId ZONE = ZoneId.of("Europe/Warsaw");
    private static final DateTimeFormatter LOCAL = DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm:ss");
    /** {@code service} values Furgonetka accepts. */
    static final Set<String> SERVICES = Set.of("dpd", "ups", "gls", "fedex", "inpost", "inpostkurier", "orlen", "poczta", "dhl", "dhlinternational");

    private final JdbcTemplate jdbc;
    private final TransactionTemplate tx;
    private final SecretEncryptor encryptor;
    private final Orders orders;
    private final CatalogLookup catalog;
    private final CarrierAccounts carriers;
    private final AuditLog auditLog;
    private final ShopivoProperties properties;

    FurgonetkaOrderFeed(JdbcTemplate jdbc, TransactionTemplate tx, SecretEncryptor encryptor, Orders orders, CatalogLookup catalog,
            CarrierAccounts carriers, AuditLog auditLog, ShopivoProperties properties) {
        this.jdbc = jdbc;
        this.tx = tx;
        this.encryptor = encryptor;
        this.orders = orders;
        this.catalog = catalog;
        this.carriers = carriers;
        this.auditLog = auditLog;
        this.properties = properties;
    }

    // ---- panel ------------------------------------------------------------------------------------------------------

    /** What the merchant pastes into Furgonetka ("Adres sklepu", "Token") and what Furgonetka last did. */
    public record Settings(boolean enabled, String url, String token, Instant createdAt, Instant lastPullAt, Integer lastPullCount,
            Instant lastTrackingAt) {
    }

    private static String aad(UUID tenant) {
        return "furgonetka-feed:" + tenant;
    }

    String url(UUID tenant) {
        String base = properties.publicApiUrl();
        while (base.endsWith("/")) base = base.substring(0, base.length() - 1);
        return base + "/api/v1/webhooks/furgonetka/" + tenant;
    }

    public Settings settings() {
        UUID tenant = TenantContext.requireTenantId();
        return tx.execute(s -> jdbc.query("select * from furgonetka_order_feeds where tenant_id = ?", (rs, i) -> new Settings(true, url(tenant),
                        encryptor.decrypt(rs.getString("token_encrypted"), aad(tenant)), instant(rs.getTimestamp("created_at")),
                        instant(rs.getTimestamp("last_pull_at")), (Integer) rs.getObject("last_pull_count"), instant(rs.getTimestamp("last_tracking_at"))),
                tenant).stream().findFirst().orElse(new Settings(false, url(tenant), null, null, null, null, null)));
    }

    /** Turns the integration on with a new token (a previous token stops working at once). */
    public Settings generateToken(UUID actor) {
        UUID tenant = TenantContext.requireTenantId();
        String token = Tokens.newToken();
        tx.executeWithoutResult(s -> {
            jdbc.update("""
                    insert into furgonetka_order_feeds (tenant_id, token_hash, token_encrypted) values (?, ?, ?)
                    on conflict (tenant_id) do update set token_hash = excluded.token_hash, token_encrypted = excluded.token_encrypted,
                      created_at = now()
                    """, tenant, Tokens.sha256(token), encryptor.encrypt(token, aad(tenant)));
            auditLog.record(AuditEntry.tenant("furgonetka.feed.token", tenant, "integration", "furgonetka-feed"));
        });
        return settings();
    }

    public void disable(UUID actor) {
        UUID tenant = TenantContext.requireTenantId();
        tx.executeWithoutResult(s -> {
            if (jdbc.update("delete from furgonetka_order_feeds where tenant_id = ?", tenant) == 0) {
                throw new NotFoundException("Integracja „Własne” z Furgonetką nie jest włączona.");
            }
            auditLog.record(AuditEntry.tenant("furgonetka.feed.disabled", tenant, "integration", "furgonetka-feed"));
        });
    }

    // ---- Furgonetka requests (run in the store's tenant context) -----------------------------------------------------

    /** Wrong or missing token, or the integration is off. */
    public static class Unauthorized extends RuntimeException {
        Unauthorized() {
            super("Unauthorized");
        }
    }

    /** Checks the {@code Authorization} header: the token itself, also accepted as "Bearer …" / "Token …". */
    void authorize(String authorization) {
        String given = authorization == null ? "" : authorization.strip();
        int space = given.indexOf(' ');
        if (space > 0 && given.substring(0, space).matches("(?i)bearer|token")) given = given.substring(space + 1).strip();
        if (given.isEmpty() || given.length() > 200) throw new Unauthorized();
        String hash = jdbc.query("select token_hash from furgonetka_order_feeds where tenant_id = ?", (rs, i) -> rs.getString(1),
                TenantContext.requireTenantId()).stream().findFirst().orElse(null);
        if (hash == null || !Tokens.constantTimeEquals(hash, Tokens.sha256(given))) throw new Unauthorized();
    }

    /** {@code GET /orders}: orders to ship changed after {@code datetime}, oldest first, at most {@code limit}. */
    public List<Map<String, Object>> orders(String authorization, String datetime, Integer limit) {
        return tx.execute(s -> pull(authorization, datetime, limit));
    }

    private List<Map<String, Object>> pull(String authorization, String datetime, Integer limit) {
        authorize(authorization);
        int max = limit == null || limit < 1 ? MAX_LIMIT : Math.min(limit, MAX_LIMIT);
        Instant from = datetime == null || datetime.isBlank() ? Instant.now().minus(FIRST_PULL_DAYS, ChronoUnit.DAYS)
                : parse(datetime).plusSeconds(1); // "newer than": dates are exchanged with seconds precision
        // only seconds that are over: a later change can never land in a second already handed out
        Instant to = Instant.now().truncatedTo(ChronoUnit.SECONDS);
        List<Orders.ShippableChange> changes = new ArrayList<>(orders.shippableChangedSince(from, to, max + 1));
        if (changes.size() > max) {
            // a page must not end in the middle of a second: the next request starts after the last second returned
            long cut = seconds(changes.get(max - 1).changedAt());
            if (seconds(changes.get(max).changedAt()) == cut) {
                List<Orders.ShippableChange> whole = changes.subList(0, max).stream().filter(c -> seconds(c.changedAt()) < cut).toList();
                changes = new ArrayList<>(whole.isEmpty() ? changes.subList(0, max) : whole);
            } else {
                changes = new ArrayList<>(changes.subList(0, max));
            }
        }
        List<OrderView> views = changes.stream().map(c -> orders.get(c.id())).toList();
        Map<UUID, CatalogLookup.VariantSnapshot> variants = catalog.variants(views.stream().flatMap(o -> o.items().stream())
                .map(OrderItemView::variantId).filter(java.util.Objects::nonNull).collect(Collectors.toSet()));
        List<Map<String, Object>> out = new ArrayList<>();
        for (int i = 0; i < views.size(); i++) out.add(order(views.get(i), changes.get(i).changedAt(), variants));
        jdbc.update("update furgonetka_order_feeds set last_pull_at = now(), last_pull_count = ? where tenant_id = ?", out.size(),
                TenantContext.requireTenantId());
        return out;
    }

    /** {@code POST /orders/{id}/tracking_number}: the parcel number goes to the order (and its history). */
    public void trackingNumber(String authorization, String sourceOrderId, String number, String courierService) {
        tx.executeWithoutResult(s -> track(authorization, sourceOrderId, number, courierService));
    }

    private void track(String authorization, String sourceOrderId, String number, String courierService) {
        authorize(authorization);
        long orderNumber;
        try {
            orderNumber = Long.parseLong(sourceOrderId == null ? "" : sourceOrderId.strip());
        } catch (NumberFormatException e) {
            throw new NotFoundException("Nie znaleziono zamówienia.");
        }
        String tracking = number == null ? "" : number.strip();
        if (!tracking.matches("[A-Za-z0-9-]{4,80}")) throw new BusinessRuleException("INVALID_TRACKING_NUMBER", "Nieprawidłowy numer przesyłki.");
        UUID id = orders.idByNumber(orderNumber).orElseThrow(() -> new NotFoundException("Nie znaleziono zamówienia."));
        OrderView order = orders.get(id);
        if (!tracking.equals(order.trackingNumber())) {
            String courier = courierService == null ? "" : courierService.strip().toLowerCase(Locale.ROOT);
            String name = "Furgonetka" + (SERVICES.contains(courier) ? " (" + courierName(courier) + ")" : "");
            orders.recordShipment(id, name, tracking);
        }
        jdbc.update("update furgonetka_order_feeds set last_tracking_at = now() where tenant_id = ?", TenantContext.requireTenantId());
    }

    // ---- mapping ----------------------------------------------------------------------------------------------------

    private Map<String, Object> order(OrderView o, Instant changedAt, Map<UUID, CatalogLookup.VariantSnapshot> variants) {
        Map<String, Object> m = new LinkedHashMap<>();
        boolean paid = o.paymentStatus() == PaymentStatus.PAID || o.paymentStatus() == PaymentStatus.REFUNDED;
        boolean cod = o.paymentMethod() == PaymentMethod.COD && !paid;
        m.put("sourceOrderId", String.valueOf(o.number()));
        m.put("sourceClientId", null);
        m.put("datetimeOrder", format(o.createdAt()));
        m.put("sourceDatetimeChange", format(changedAt));
        String service = service(o);
        m.put("service", service);
        m.put("serviceDescription", cut(o.shippingMethodName(), 100));
        m.put("status", status(o.status()));
        m.put("totalPrice", money(o.totalMinor()));
        m.put("shippingCost", money(o.shippingMinor()));
        m.put("shippingMethodId", null);
        m.put("shippingTaxRate", 23); // shipping is taxed at the standard rate (OrderPlacement.SERVICE_VAT_BPS)
        m.put("totalPaid", paid ? money(o.totalMinor()) : o.giftCardMinor() > 0 ? money(o.giftCardMinor()) : 0);
        m.put("codAmount", cod ? money(o.amountDueMinor()) : 0);
        List<Map<String, Object>> products = new ArrayList<>();
        long weightGrams = 0;
        boolean allWeighed = !o.items().isEmpty();
        for (OrderItemView item : o.items()) {
            CatalogLookup.VariantSnapshot v = item.variantId() == null ? null : variants.get(item.variantId());
            Integer grams = v == null ? null : v.weightGrams();
            if (grams == null) allWeighed = false;
            else weightGrams += (long) grams * item.quantity();
            products.add(product(item, grams));
        }
        m.put("totalWeight", allWeighed ? kilograms(weightGrams) : null);
        m.put("point", o.pickupPoint() == null ? null : o.pickupPoint().code());
        m.put("comment", cut(o.customerNote(), 1000));
        m.put("shippingAddress", shippingAddress(o));
        m.put("invoiceAddress", invoiceAddress(o));
        m.put("products", products);
        m.put("paymentDatetime", o.paidAt() == null ? null : format(o.paidAt()));
        return m;
    }

    /** Furgonetka's courier code of the order's carrier; null when the carrier is not one of them (the merchant picks). */
    private String service(OrderView o) {
        String ref = o.shippingCarrier();
        if (ref == null || ref.isBlank()) return null;
        String brand = carriers.brand(ref).orElse(ref.contains(":") ? "" : ref).toLowerCase(Locale.ROOT);
        if ("inpost".equals(brand) && o.pickupPoint() == null) brand = "inpostkurier";
        return SERVICES.contains(brand) ? brand : null;
    }

    private static Map<String, Object> product(OrderItemView item, Integer grams) {
        Map<String, Object> p = new LinkedHashMap<>();
        p.put("sourceProductId", String.valueOf(item.variantId() != null ? item.variantId() : item.productId() != null ? item.productId() : item.id()));
        String name = item.variantTitle() == null || item.variantTitle().isBlank() ? item.name() : item.name() + " – " + item.variantTitle();
        p.put("name", cut(name, 200));
        p.put("priceGross", money(item.unitPriceMinor()));
        p.put("taxRate", item.vatRateBps() / 100.0);
        p.put("weight", grams == null ? null : kilograms(grams));
        p.put("quantity", item.quantity());
        p.put("sku", cut(item.sku(), 64));
        p.put("imageUrl", item.imageUrl() != null && item.imageUrl().length() <= 128 && item.imageUrl().startsWith("http") ? item.imageUrl() : null);
        p.put("unit", "szt.");
        return p;
    }

    private static Map<String, Object> shippingAddress(OrderView o) {
        Address a = o.shippingAddress();
        Map<String, Object> m = new LinkedHashMap<>();
        String fullName = a != null && a.name() != null && !a.name().isBlank() ? a.name().strip() : (o.firstName() + " " + o.lastName()).strip();
        String[] names = splitName(fullName);
        m.put("company", a == null ? null : cut(a.company(), 100));
        m.put("name", cut(names[0], 100));
        m.put("surname", cut(names[1], 100));
        putAddress(m, a, o);
        return m;
    }

    private static Map<String, Object> invoiceAddress(OrderView o) {
        if (o.billing() == null || !o.billing().invoice()) return null;
        Address a = o.billing().address() != null ? o.billing().address() : o.shippingAddress();
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("company", cut(o.billing().companyName(), 100));
        if (o.billing().companyName() == null || o.billing().companyName().isBlank()) {
            String[] names = splitName((o.firstName() + " " + o.lastName()).strip());
            m.put("name", cut(names[0], 100));
            m.put("surname", cut(names[1], 100));
        }
        putAddress(m, a, o);
        m.put("nip", o.billing().taxId());
        return m;
    }

    private static void putAddress(Map<String, Object> m, Address a, OrderView o) {
        String street = a == null ? "" : (nz(a.line1()) + (a.line2() == null || a.line2().isBlank() ? "" : " " + a.line2().strip())).strip();
        m.put("street", cut(street, 255));
        m.put("city", a == null ? "" : cut(nz(a.city()), 100));
        m.put("postcode", a == null ? "" : nz(a.postalCode()));
        m.put("countryCode", a == null || a.countryCode() == null ? "PL" : a.countryCode().toUpperCase(Locale.ROOT));
        String phone = a != null && a.phone() != null && !a.phone().isBlank() ? a.phone() : o.phone();
        m.put("phone", cut(nz(phone), 20));
        m.put("email", cut(o.email(), 100));
    }

    /** "Anna Maria Nowak" → ["Anna Maria", "Nowak"]. */
    static String[] splitName(String full) {
        String s = full == null ? "" : full.strip();
        int i = s.lastIndexOf(' ');
        return i < 0 ? new String[] {s, ""} : new String[] {s.substring(0, i).strip(), s.substring(i + 1)};
    }

    static String status(OrderStatus s) {
        return switch (s) {
            case NEW -> "Nowe";
            case PROCESSING -> "W realizacji";
            case SHIPPED -> "Wysłane";
            case COMPLETED -> "Zrealizowane";
            case CANCELED -> "Anulowane";
        };
    }

    private static String courierName(String service) {
        return switch (service) {
            case "inpost" -> "InPost Paczkomat";
            case "inpostkurier" -> "InPost Kurier";
            case "orlen" -> "ORLEN Paczka";
            case "poczta" -> "Poczta Polska";
            case "dhlinternational" -> "DHL International";
            default -> service.toUpperCase(Locale.ROOT);
        };
    }

    /** ISO 8601 with or without offset (without = Polish time), or a date alone. */
    static Instant parse(String value) {
        String v = value.strip();
        try {
            return OffsetDateTime.parse(v).toInstant();
        } catch (DateTimeParseException ignored) {
            // no offset
        }
        try {
            return LocalDateTime.parse(v.replace(' ', 'T')).atZone(ZONE).toInstant();
        } catch (DateTimeParseException ignored) {
            // date only
        }
        try {
            return java.time.LocalDate.parse(v).atStartOfDay(ZONE).toInstant();
        } catch (DateTimeParseException e) {
            throw new BusinessRuleException("INVALID_DATETIME", "Nieprawidłowa data (oczekiwany format ISO 8601).");
        }
    }

    static String format(Instant at) {
        return LocalDateTime.ofInstant(at, ZONE).format(LOCAL);
    }

    private static long seconds(Instant at) {
        return at.getEpochSecond();
    }

    private static double money(long minor) {
        return minor / 100.0;
    }

    private static double kilograms(long grams) {
        return Math.round(grams / 10.0) / 100.0;
    }

    private static String cut(String s, int max) {
        if (s == null) return null;
        String t = s.strip();
        return t.length() > max ? t.substring(0, max) : t;
    }

    private static String nz(String s) {
        return s == null ? "" : s.strip();
    }

    private static Instant instant(java.sql.Timestamp t) {
        return t == null ? null : t.toInstant();
    }
}
