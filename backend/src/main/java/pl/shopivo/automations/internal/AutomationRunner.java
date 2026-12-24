package pl.shopivo.automations.internal;

import java.sql.Timestamp;
import java.text.NumberFormat;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;
import pl.shopivo.automations.AutomationRules;
import pl.shopivo.automations.AutomationRules.Action;
import pl.shopivo.automations.AutomationRules.Condition;
import pl.shopivo.automations.AutomationRules.Rule;
import pl.shopivo.automations.AutomationRules.Trigger;
import pl.shopivo.customers.Customers;
import pl.shopivo.email.EmailSender;
import pl.shopivo.email.EmailTemplates;
import pl.shopivo.orders.OrderEvents;
import pl.shopivo.orders.OrderModel.OrderStatus;
import pl.shopivo.orders.OrderModel.OrderView;
import pl.shopivo.orders.Orders;
import pl.shopivo.shared.config.ShopivoProperties;
import pl.shopivo.shared.tenancy.TenantContext;
import pl.shopivo.stores.StoreView;
import pl.shopivo.stores.Stores;
import pl.shopivo.tenants.StorePermission;
import pl.shopivo.tenants.StoreRole;

/**
 * Runs the store's rules after an order is placed or paid (after its transaction commits). A rule runs at most once
 * per order; each action is tried on its own, and what happened is written to the order's timeline and the rule's history.
 */
@Component
class AutomationRunner {

    private static final Logger log = LoggerFactory.getLogger(AutomationRunner.class);
    private static final Locale PL = Locale.forLanguageTag("pl-PL");

    private final AutomationRules rules;
    private final Orders orders;
    private final Customers customers;
    private final Stores stores;
    private final JdbcTemplate jdbc;
    private final EmailTemplates templates;
    private final EmailSender sender;
    private final ShopivoProperties properties;

    AutomationRunner(AutomationRules rules, Orders orders, Customers customers, Stores stores, JdbcTemplate jdbc, EmailTemplates templates,
            EmailSender sender, ShopivoProperties properties) {
        this.rules = rules;
        this.orders = orders;
        this.customers = customers;
        this.stores = stores;
        this.jdbc = jdbc;
        this.templates = templates;
        this.sender = sender;
        this.properties = properties;
    }

    @Async
    @TransactionalEventListener
    void onPlaced(OrderEvents.OrderPlaced e) {
        safely(e.tenantId(), e.orderId(), Trigger.ORDER_PLACED);
    }

    @Async
    @TransactionalEventListener
    void onPaid(OrderEvents.OrderPaid e) {
        safely(e.tenantId(), e.orderId(), Trigger.ORDER_PAID);
    }

    private void safely(UUID tenant, UUID orderId, Trigger trigger) {
        try {
            TenantContext.runInTenant(tenant, () -> run(trigger, orderId));
        } catch (RuntimeException ex) {
            log.warn("Automations not run for an order: {}", ex.getClass().getSimpleName());
        }
    }

    void run(Trigger trigger, UUID orderId) {
        List<Rule> due = rules.enabledFor(trigger);
        if (due.isEmpty()) return;
        for (Rule rule : due) {
            OrderView order = orders.get(orderId); // fresh for every rule: an earlier one may have changed it
            if (!matches(rule, order) || !rules.claim(rule.id(), orderId)) continue;
            List<String> done = new ArrayList<>();
            boolean failed = false;
            for (Action action : rule.actions()) {
                try {
                    done.add(perform(rule, action, orderId));
                } catch (RuntimeException ex) {
                    failed = true;
                    done.add(failure(action));
                    log.warn("Automation action {} failed: {}", action.type(), ex.getClass().getSimpleName());
                }
            }
            String summary = String.join(", ", done);
            rules.finish(rule.id(), orderId, summary, failed);
            orders.recordAutomation(orderId, "Automatyzacja „" + rule.name() + "”: " + summary);
        }
    }

    // ------------------------------------------------------------------------------------------------ conditions

    private boolean matches(Rule rule, OrderView order) {
        for (Condition c : rule.conditions()) {
            boolean ok = switch (c.type()) {
                case ORDER_TOTAL_AT_LEAST -> order.totalMinor() >= c.amountMinor();
                case ORDER_TOTAL_BELOW -> order.totalMinor() < c.amountMinor();
                case CUSTOMER_ORDER_COUNT_AT_LEAST -> customerOrders(order) >= c.count();
                case CUSTOMER_FIRST_ORDER -> customerOrders(order) == 1;
                case PAYMENT_METHOD -> order.paymentMethod().name().equals(c.paymentMethod());
                case CONTAINS_PRODUCT -> order.items().stream().anyMatch(i -> c.productId().equals(i.productId()));
            };
            if (!ok) return false;
        }
        return true;
    }

    /** The customer's orders up to and including this one (canceled ones not counted). */
    private long customerOrders(OrderView order) {
        UUID tenant = TenantContext.requireTenantId();
        Long n = order.customerId() != null
                ? jdbc.queryForObject("select count(*) from orders where tenant_id = ? and customer_id = ? and status <> 'CANCELED' and created_at <= ?",
                        Long.class, tenant, order.customerId(), Timestamp.from(order.createdAt()))
                : jdbc.queryForObject("select count(*) from orders where tenant_id = ? and lower(email) = lower(?) and status <> 'CANCELED' and created_at <= ?",
                        Long.class, tenant, order.email(), Timestamp.from(order.createdAt()));
        return n == null ? 0 : n;
    }

    // ------------------------------------------------------------------------------------------------ actions

    private String perform(Rule rule, Action action, UUID orderId) {
        OrderView order = orders.get(orderId);
        return switch (action.type()) {
            case TAG_CUSTOMER -> {
                if (order.customerId() == null) yield "tag „" + action.tag() + "” pominięty (zamówienie bez klienta)";
                customers.addTag(List.of(order.customerId()), action.tag());
                yield "tag klienta „" + action.tag() + "”";
            }
            case ORDER_NOTE -> {
                orders.addNote(orderId, action.text(), null);
                yield "notatka w zamówieniu";
            }
            case MARK_PROCESSING -> {
                if (order.status() != OrderStatus.NEW) yield "przyjęcie do realizacji pominięte (zamówienie nie jest nowe)";
                orders.changeStatus(orderId, OrderStatus.PROCESSING, null, null, order.version(), null);
                yield "przyjęte do realizacji";
            }
            case NOTIFY_TEAM -> {
                int sent = notifyTeam(rule, action, order);
                yield sent == 0 ? "e-mail do zespołu pominięty (nikt nie ma dostępu do zamówień)" : "e-mail do zespołu (" + sent + " " + people(sent) + ")";
            }
        };
    }

    private static String failure(Action action) {
        return switch (action.type()) {
            case TAG_CUSTOMER -> "nie udało się dodać tagu „" + action.tag() + "”";
            case ORDER_NOTE -> "nie udało się dodać notatki";
            case MARK_PROCESSING -> "nie udało się przyjąć do realizacji";
            case NOTIFY_TEAM -> "nie udało się wysłać e-maila do zespołu";
        };
    }

    /** To every active team member whose role may see orders. */
    private int notifyTeam(Rule rule, Action action, OrderView order) {
        UUID tenant = TenantContext.requireTenantId();
        List<String> to = jdbc.query("""
                select u.email, m.role from tenant_memberships m join users u on u.id = m.user_id
                where m.tenant_id = ? and m.status = 'ACTIVE' and u.status = 'ACTIVE' order by m.created_at
                """, (rs, i) -> StoreRole.valueOf(rs.getString(2)).has(StorePermission.ORDERS_READ) ? rs.getString(1) : null, tenant)
                .stream().filter(java.util.Objects::nonNull).distinct().toList();
        if (to.isEmpty()) return 0;
        StoreView store = stores.current();
        String customer = ((order.firstName() == null ? "" : order.firstName()) + " " + (order.lastName() == null ? "" : order.lastName())).strip();
        List<String> lines = new ArrayList<>();
        if (action.text() != null) lines.add(action.text());
        lines.add("Zamówienie nr " + order.number() + " · " + money(order.totalMinor(), order.currency())
                + (customer.isEmpty() ? "" : " · " + customer));
        Map<String, Object> vars = new HashMap<>();
        vars.put("subject", rule.name() + ": zamówienie nr " + order.number());
        vars.put("heading", rule.name());
        vars.put("lines", lines);
        vars.put("storeName", store.name());
        vars.put("actionUrl", properties.appUrl() + "/sklep/" + tenant + "/zamowienia/" + order.id());
        vars.put("actionLabel", "Otwórz zamówienie");
        vars.put("footnote", "Wiadomość wysłała automatyzacja „" + rule.name() + "” w sklepie " + store.name()
                + ". Zmienisz ją w panelu, w Automatyzacjach.");
        for (String email : to) sender.send(templates.render("order-notice", email, vars));
        return to.size();
    }

    private static String people(int n) {
        if (n == 1) return "osoba";
        int last = n % 10, lastTwo = n % 100;
        return last >= 2 && last <= 4 && (lastTwo < 12 || lastTwo > 14) ? "osoby" : "osób";
    }

    private static String money(long minor, String currency) {
        NumberFormat f = NumberFormat.getNumberInstance(PL);
        f.setMinimumFractionDigits(2);
        f.setMaximumFractionDigits(2);
        return f.format(minor / 100.0) + ("PLN".equals(currency) ? " zł" : " " + currency);
    }
}
