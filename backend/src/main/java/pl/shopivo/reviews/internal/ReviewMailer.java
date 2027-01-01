package pl.shopivo.reviews.internal;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Async;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;
import org.springframework.transaction.support.TransactionTemplate;
import pl.shopivo.email.EmailSender;
import pl.shopivo.email.EmailTemplates;
import pl.shopivo.orders.OrderEvents;
import pl.shopivo.orders.OrderModel.OrderView;
import pl.shopivo.orders.Orders;
import pl.shopivo.shared.mail.MailText;
import pl.shopivo.reviews.Reviews;
import pl.shopivo.shared.config.ShopivoProperties;
import pl.shopivo.shared.tenancy.TenantContext;
import pl.shopivo.stores.StoreView;
import pl.shopivo.stores.Stores;

/** Review invitation after an order is completed, and a notice to the store about a review waiting for moderation. */
@Component
class ReviewMailer {

    private static final Logger log = LoggerFactory.getLogger(ReviewMailer.class);

    private final Reviews reviews;
    private final Orders orders;
    private final Stores stores;
    private final EmailTemplates templates;
    private final EmailSender sender;
    private final ShopivoProperties properties;
    private final TransactionTemplate tx;
    private final String urlTemplate;

    private final pl.shopivo.stores.StoreEmailBranding branding;

    ReviewMailer(Reviews reviews, Orders orders, Stores stores, EmailTemplates templates, EmailSender sender, ShopivoProperties properties,
            TransactionTemplate tx, @Value("${shopivo.storefront-url-template:https://{host}}") String urlTemplate, pl.shopivo.stores.StoreEmailBranding branding) {
        this.branding = branding;
        this.reviews = reviews;
        this.orders = orders;
        this.stores = stores;
        this.templates = templates;
        this.sender = sender;
        this.properties = properties;
        this.tx = tx;
        this.urlTemplate = urlTemplate;
    }

    record Invite(String token, OrderView order, StoreView store, String language) {
    }

    @Async
    @TransactionalEventListener
    void on(OrderEvents.OrderCompleted e) {
        // Stores that wait some days send it from the job below
        if (TenantContext.callInTenant(e.tenantId(), reviews::inviteDelayDays) > 0) return;
        invite(e.tenantId(), e.orderId());
    }

    /** Invitations of stores that send them some days after the order is completed (Sklep i zakupy → Zwroty i opinie). */
    @Scheduled(cron = "${shopivo.reviews.invite-cron:0 13 * * * *}")
    @SchedulerLock(name = "reviews.delayed-invitations", lockAtMostFor = "PT50M")
    void inviteDue() {
        for (Reviews.DueInvitation d : reviews.dueInvitations(500)) {
            try {
                invite(d.tenantId(), d.orderId());
            } catch (RuntimeException ex) {
                log.warn("Review invitation for order {} failed: {}", d.orderId(), ex.getClass().getSimpleName());
            }
        }
    }

    private void invite(java.util.UUID tenantId, java.util.UUID orderId) {
        Invite inv = TenantContext.callInTenant(tenantId, () -> tx.execute(s -> {
            OrderView order = orders.get(orderId);
            if (order.source() != pl.shopivo.orders.OrderModel.Source.STOREFRONT || !Reviews.isVerifiedPurchase(order)
                    || order.items().stream().allMatch(i -> i.productId() == null)) {
                return null;
            }
            String token = reviews.invite(orderId);
            return token == null ? null : new Invite(token, order, stores.current(), orders.language(orderId));
        }));
        if (inv == null) return;
        MailText t = MailText.of(inv.language());
        String link = urlTemplate.replace("{host}", inv.store().primaryHostname()) + t.path("/opinia") + "#t=" + inv.token();
        send(inv.order().email(), t.t("review.subject", "store", inv.store().name()), t.t("review.heading"),
                List.of(t.t("review.line1", "no", inv.order().number()), t.t("review.line2")),
                inv.store(), link, t.t("review.action"), t, inv.order());
    }

    @Async
    @TransactionalEventListener
    void on(Reviews.ReviewSubmitted e) {
        record Notice(StoreView store, String email, Reviews.ReviewView review) {
        }
        Notice n = TenantContext.callInTenant(e.tenantId(), () -> tx.execute(s -> new Notice(stores.current(),
                stores.currentSettings().orderEmail(), reviews.get(e.reviewId()))));
        // Only a text waiting for approval needs the merchant; the stars are already counted in the store
        if (n.review().status() != Reviews.Status.PENDING) return;
        String to = n.email() != null ? n.email() : n.store().contactEmail();
        if (to == null) return;
        send(to, "Opinia do moderacji (" + n.review().rating() + "/5)", "Opinia czeka na zatwierdzenie",
                List.of(n.review().authorName() + " — ocena " + n.review().rating() + "/5 dla produktu „" + n.review().productName() + "”.",
                        "Gwiazdki już liczą się do oceny produktu. Treść pojawi się w sklepie po zatwierdzeniu."),
                n.store(), properties.appUrl() + "/sklep/" + e.tenantId() + "/opinie", "Przejdź do opinii", null, null);
    }

    /** {@code customer} (the customer's language): the store's own message (store-branded); otherwise a platform notice to the merchant. */
    private void send(String to, String subject, String heading, List<String> lines, StoreView store, String actionUrl, String actionLabel,
            MailText customer, OrderView order) {
        String storeName = store.name();
        boolean toCustomer = customer != null;
        Map<String, Object> vars = toCustomer ? customer.into(new HashMap<>()) : new HashMap<>();
        vars.put("subject", subject);
        vars.put("heading", heading);
        vars.put("lines", lines);
        vars.put("storeName", storeName);
        if (toCustomer) {
            vars.putAll(branding.of(store));
            if (order != null) {
                vars.put("items", order.items().stream().filter(i -> i.productId() != null).map(i -> {
                    Map<String, Object> item = new HashMap<>();
                    item.put("name", i.name());
                    if (i.variantTitle() != null && !i.variantTitle().isBlank()) item.put("variant", i.variantTitle());
                    String image = branding.absolute(store, i.imageUrl());
                    if (image != null) item.put("image", image);
                    return item;
                }).toList());
            }
        } else {
            vars.put("footnote", "Powiadomienie dotyczy sklepu " + storeName + ".");
            vars.put("illustration", "message");
        }
        vars.put("actionUrl", actionUrl);
        vars.put("actionLabel", actionLabel);
        sender.send(templates.render("order-notice", to, vars));
    }

}
