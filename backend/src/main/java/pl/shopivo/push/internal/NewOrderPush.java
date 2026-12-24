package pl.shopivo.push.internal;

import java.text.NumberFormat;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;
import pl.shopivo.orders.OrderEvents;
import pl.shopivo.orders.OrderModel.OrderView;
import pl.shopivo.orders.OrderModel.Source;
import pl.shopivo.orders.Orders;
import pl.shopivo.push.PushNotifications;
import pl.shopivo.shared.tenancy.TenantContext;
import pl.shopivo.stores.Stores;
import pl.shopivo.tenants.StorePermission;
import pl.shopivo.tenants.StoreRole;

/**
 * A customer placed an order in the store: a notice on the devices of every active team member who may see orders.
 * Orders the team enters in the panel themselves are left out.
 */
@Component
class NewOrderPush {

    private static final Logger log = LoggerFactory.getLogger(NewOrderPush.class);
    private static final Locale PL = Locale.forLanguageTag("pl-PL");

    private final PushNotifications push;
    private final Orders orders;
    private final Stores stores;
    private final JdbcTemplate jdbc;

    NewOrderPush(PushNotifications push, Orders orders, Stores stores, JdbcTemplate jdbc) {
        this.push = push;
        this.orders = orders;
        this.stores = stores;
        this.jdbc = jdbc;
    }

    @Async
    @TransactionalEventListener
    void onPlaced(OrderEvents.OrderPlaced e) {
        if (!push.config().enabled()) return;
        try {
            TenantContext.runInTenant(e.tenantId(), () -> notify(e.tenantId(), e.orderId()));
        } catch (RuntimeException ex) {
            log.warn("New order push not sent: {}", ex.getClass().getSimpleName());
        }
    }

    private void notify(UUID tenant, UUID orderId) {
        OrderView order = orders.get(orderId);
        if (order.source() != Source.STOREFRONT) return;
        List<UUID> team = jdbc.query("""
                select u.id, m.role from tenant_memberships m join users u on u.id = m.user_id
                where m.tenant_id = ? and m.status = 'ACTIVE' and u.status = 'ACTIVE'
                """, (rs, i) -> StoreRole.valueOf(rs.getString(2)).has(StorePermission.ORDERS_READ) ? rs.getObject(1, UUID.class) : null, tenant)
                .stream().filter(Objects::nonNull).distinct().toList();
        push.sendToUsers(team, new PushNotifications.Message(
                "Nowe zamówienie nr " + order.number(),
                stores.current().name() + " · " + money(order.totalMinor(), order.currency()),
                "/sklep/" + tenant + "/zamowienia/" + order.id(),
                "order-" + order.id()));
    }

    private static String money(long minor, String currency) {
        NumberFormat f = NumberFormat.getNumberInstance(PL);
        f.setMinimumFractionDigits(2);
        f.setMaximumFractionDigits(2);
        return f.format(minor / 100.0) + ("PLN".equals(currency) ? " zł" : " " + currency);
    }
}
