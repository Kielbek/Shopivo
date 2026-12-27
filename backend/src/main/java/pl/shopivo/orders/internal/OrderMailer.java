package pl.shopivo.orders.internal;

import java.text.NumberFormat;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;
import org.springframework.transaction.support.TransactionTemplate;
import pl.shopivo.email.EmailSender;
import pl.shopivo.email.EmailTemplates;
import pl.shopivo.orders.OrderEvents;
import pl.shopivo.orders.OrderModel.OrderView;
import pl.shopivo.orders.OrderModel.PaymentMethod;
import pl.shopivo.orders.OrderModel.PaymentStatus;
import pl.shopivo.orders.OrderModel.PaymentSettingsView;
import pl.shopivo.orders.Orders;
import pl.shopivo.orders.PaymentSettings;
import pl.shopivo.shared.config.ShopivoProperties;
import pl.shopivo.shared.tenancy.TenantContext;
import pl.shopivo.stores.StoreView;
import pl.shopivo.stores.Stores;

/** Order e-mails to the customer and the store, sent asynchronously after commit in the tenant's context. */
@Component
class OrderMailer {

    private final Orders orders;
    private final Stores stores;
    private final PaymentSettings payments;
    private final EmailTemplates templates;
    private final EmailSender sender;
    private final ShopivoProperties properties;
    private final TransactionTemplate tx;
    private final org.springframework.beans.factory.ObjectProvider<pl.shopivo.orders.ShippingCarriers> carriers;
    private final pl.shopivo.orders.Returns returnsRef;
    private final pl.shopivo.stores.StorePreferences preferences;
    private final org.springframework.jdbc.core.JdbcTemplate jdbc;

    private final pl.shopivo.stores.StoreEmailBranding branding;

    OrderMailer(Orders orders, Stores stores, PaymentSettings payments, EmailTemplates templates, EmailSender sender,
            ShopivoProperties properties, TransactionTemplate tx, org.springframework.beans.factory.ObjectProvider<pl.shopivo.orders.ShippingCarriers> carriers,
            pl.shopivo.orders.Returns returnsRef, pl.shopivo.stores.StorePreferences preferences,
            org.springframework.jdbc.core.JdbcTemplate jdbc, pl.shopivo.stores.StoreEmailBranding branding) {
        this.branding = branding;
        this.jdbc = jdbc;
        this.preferences = preferences;
        this.returnsRef = returnsRef;
        this.carriers = carriers;
        this.orders = orders;
        this.stores = stores;
        this.payments = payments;
        this.templates = templates;
        this.sender = sender;
        this.properties = properties;
        this.tx = tx;
    }

    record Data(OrderView order, StoreView store, String orderEmail, PaymentSettingsView payment, String prefix, OrderMailText text) {

        /** An amount in the order's currency, formatted for the customer's language. */
        String money(long minor) {
            return text.money(minor, order.currency());
        }

        /** The number customers see: the store's prefix + number (e.g. BW-1001). */
        String no() {
            return pl.shopivo.stores.StorePreferences.orderName(prefix, order.number());
        }
    }

    @Async
    @TransactionalEventListener
    void on(OrderEvents.OrderPlaced e) {
        Data d = load(e.tenantId(), e.orderId());
        OrderMailText t = d.text();
        List<String> lines = new ArrayList<>();
        lines.add(t.t("placed.thanks", "store", d.store().name()));
        if (d.order().pickupPoint() != null) {
            lines.add(t.t("placed.locker", "code", d.order().pickupPoint().code(), "address", d.order().pickupPoint().address()));
        }
        if (d.order().paymentMethod() == PaymentMethod.BANK_TRANSFER && d.payment().bankTransferEnabled()) {
            lines.add(transfer(d) + " " + t.t("transfer.cancel", "days", d.payment().unpaidCancelDays()));
        } else if (d.order().paymentMethod() == PaymentMethod.ONLINE && d.order().paymentStatus() != PaymentStatus.PAID) {
            lines.add(t.t("placed.online"));
        } else if (d.order().paymentMethod() == PaymentMethod.COD) {
            lines.add(t.t("cod", "amount", d.money(d.order().amountDueMinor())));
        } else if (d.order().paymentMethod() == PaymentMethod.GIFT_CARD) {
            lines.add(t.t("placed.giftcard"));
        }
        send(d, d.order().email(), t.t("placed.subject", "no", d.no()), t.t("placed.heading"), lines, true);
    }

    /**
     * The merchant's copy is a separate listener, so each e-mail has its own outbox entry: when SMTP fails for one of
     * them, the retry sends only that one (the customer does not get the confirmation twice).
     */
    @Async
    @TransactionalEventListener
    void notifyMerchant(OrderEvents.OrderPlaced e) {
        Data d = load(e.tenantId(), e.orderId());
        String owner = d.orderEmail() != null ? d.orderEmail() : d.store().contactEmail();
        if (owner != null) {
            sendToMerchant(d, owner, "Nowe zamówienie nr " + d.no() + " — " + OrderMailText.of("pl").money(d.order().totalMinor(), d.order().currency()), "Nowe zamówienie nr " + d.no(),
                    List.of(d.order().firstName() + " " + d.order().lastName() + " (" + d.order().email() + ") złożył(a) zamówienie w sklepie " + d.store().name() + "."),
                    true, properties.appUrl() + "/sklep/" + e.tenantId() + "/zamowienia/" + e.orderId(), "Otwórz zamówienie");
        }
    }

    @Async
    @TransactionalEventListener
    void on(OrderEvents.OrderShipped e) {
        Data d = load(e.tenantId(), e.orderId());
        OrderMailText t = d.text();
        List<String> lines = new ArrayList<>();
        lines.add(d.order().shippingMethodName() == null ? t.t("shipped.line", "no", d.no())
                : t.t("shipped.lineVia", "no", d.no(), "method", d.order().shippingMethodName()));
        if (d.order().trackingNumber() != null) lines.add(t.t("shipped.tracking", "tracking", d.order().trackingNumber()));
        if (d.order().pickupPoint() != null) {
            lines.add(t.t("shipped.locker", "code", d.order().pickupPoint().code(), "address", d.order().pickupPoint().address()));
        }
        String trackingUrl = d.order().shippingCarrier() == null || d.order().trackingNumber() == null ? null
                : java.util.Optional.ofNullable(carriers.getIfAvailable())
                        .flatMap(c -> c.trackingUrl(d.order().shippingCarrier(), d.order().trackingNumber())).orElse(null);
        send(d, d.order().email(), t.t("shipped.subject", "no", d.no()), t.t("shipped.heading"), lines, false,
                trackingUrl, t.t("shipped.track"));
    }

    @Async
    @TransactionalEventListener
    void on(OrderEvents.OrderEdited e) {
        if (!e.notifyCustomer()) return;
        Data d = load(e.tenantId(), e.orderId());
        OrderMailText t = d.text();
        List<String> lines = new ArrayList<>();
        lines.add(t.t("edited.line", "store", d.store().name(), "no", d.no()));
        long diff = d.order().totalMinor() - e.previousTotalMinor();
        if (d.order().paymentStatus() == PaymentStatus.PAID && diff > 0) {
            lines.add(t.t("edited.more", "amount", d.money(diff)));
        } else if (d.order().paymentStatus() == PaymentStatus.PAID && diff < 0) {
            lines.add(t.t("edited.less", "amount", d.money(-diff)));
        } else if (d.order().paymentStatus() == PaymentStatus.UNPAID && d.order().paymentMethod() == PaymentMethod.BANK_TRANSFER
                && d.payment().bankTransferEnabled()) {
            lines.add(transfer(d));
        } else if (d.order().paymentStatus() == PaymentStatus.UNPAID && d.order().paymentMethod() == PaymentMethod.COD) {
            lines.add(t.t("cod", "amount", d.money(d.order().amountDueMinor())));
        }
        send(d, d.order().email(), t.t("edited.subject", "no", d.no()), t.t("edited.heading"), lines, true);
    }

    @Async
    @TransactionalEventListener
    void on(OrderEvents.OrderCanceled e) {
        if (!e.notifyCustomer()) return;
        Data d = load(e.tenantId(), e.orderId());
        OrderMailText t = d.text();
        List<String> lines = new ArrayList<>();
        lines.add(d.order().cancelReason() == null ? t.t("canceled.line", "no", d.no(), "store", d.store().name())
                : t.t("canceled.lineReason", "no", d.no(), "store", d.store().name(), "reason", d.order().cancelReason()));
        if (d.order().paymentStatus() == PaymentStatus.PAID) lines.add(t.t("canceled.refund"));
        send(d, d.order().email(), t.t("canceled.subject", "no", d.no()), t.t("canceled.heading"), lines, false);
    }

    @Async
    @TransactionalEventListener
    void on(pl.shopivo.orders.Returns.ReturnChanged e) {
        var r = TenantContext.callInTenant(e.tenantId(), () -> tx.execute(s -> returnsRef.get(e.returnId())));
        Data d = load(e.tenantId(), r.orderId());
        OrderMailText t = d.text();
        boolean withdrawal = r.kind() == pl.shopivo.orders.Returns.Kind.WITHDRAWAL;
        String label = t.t(withdrawal ? "return.withdrawal" : "return.complaint", "number", r.number());
        String inline = t.t(withdrawal ? "return.withdrawal.inline" : "return.complaint.inline", "number", r.number());
        List<String> lines = new ArrayList<>();
        List<Map<String, Object>> returned = new ArrayList<>();
        switch (e.status()) {
            case REQUESTED -> {
                lines.add(t.t(withdrawal ? "return.requested" : "return.requestedComplaint", "case", inline, "order", r.orderNumber()));
                // The returned products, with their photos from the order (like in the order e-mail)
                for (var i : r.items()) {
                    Map<String, Object> item = new HashMap<>();
                    item.put("name", i.name());
                    if (i.variantTitle() != null && !i.variantTitle().isBlank()) item.put("variant", i.variantTitle());
                    item.put("quantity", t.t("qty", "n", i.quantity()));
                    d.order().items().stream().filter(o -> o.id().equals(i.orderItemId()) && o.imageUrl() != null)
                            .findFirst().map(o -> branding.absolute(d.store(), o.imageUrl())).ifPresent(img -> item.put("image", img));
                    returned.add(item);
                }
                if (withdrawal) lines.add(t.t("return.sendBack"));
            }
            case ACCEPTED -> {
                lines.add(t.t("return.accepted", "case", inline, "order", r.orderNumber()));
                if (r.merchantNote() != null) lines.add(t.t("return.note", "note", r.merchantNote()));
            }
            case REJECTED -> {
                lines.add(t.t("return.rejected", "case", inline, "order", r.orderNumber()));
                if (r.merchantNote() != null) lines.add(t.t("return.reason", "note", r.merchantNote()));
                lines.add(t.t("return.questions"));
            }
            case COMPLETED -> {
                lines.add(t.t("return.completed", "case", inline, "order", r.orderNumber()));
                if (r.closingNote() != null) lines.add(t.t("return.note", "note", r.closingNote()));
            }
        }
        String status = t.t("status." + e.status().name());
        Map<String, Object> vars = vars(d, t, label + " — " + status, status, lines, false, null, null);
        vars.putAll(branding.of(d.store()));
        vars.put("t", t.all());
        vars.put("lang", t.language());
        vars.put("preheader", lines.isEmpty() ? status : lines.get(0));
        if (!returned.isEmpty()) vars.put("items", returned);
        sender.send(templates.render("order-notice", r.customerEmail(), vars));
    }

    /** New return/complaint: the merchant's notice, a separate listener for the same reason as {@link #notifyMerchant}. */
    @Async
    @TransactionalEventListener
    void notifyMerchant(pl.shopivo.orders.Returns.ReturnChanged e) {
        if (e.status() != pl.shopivo.orders.Returns.Status.REQUESTED) return;
        var r = TenantContext.callInTenant(e.tenantId(), () -> tx.execute(s -> returnsRef.get(e.returnId())));
        Data d = load(e.tenantId(), r.orderId());
        String owner = d.orderEmail() != null ? d.orderEmail() : d.store().contactEmail();
        if (owner == null) return;
        String what = r.kind() == pl.shopivo.orders.Returns.Kind.WITHDRAWAL ? "zwrot" : "reklamację";
        String label = (r.kind() == pl.shopivo.orders.Returns.Kind.WITHDRAWAL ? "Zwrot" : "Reklamacja") + " nr " + r.number();
        sendToMerchant(d, owner, "Nowe zgłoszenie: " + label + " (zamówienie nr " + r.orderNumber() + ")", "Klient zgłosił " + what,
                List.of(r.customerEmail() + " zgłosił(a) " + what + " do zamówienia nr " + r.orderNumber() + " w sklepie " + d.store().name() + "."),
                false, properties.appUrl() + "/sklep/" + e.tenantId() + "/zwroty?sprawa=" + e.returnId(), "Rozpatrz zgłoszenie");
    }

    private Data load(java.util.UUID tenantId, java.util.UUID orderId) {
        return TenantContext.callInTenant(tenantId, () -> tx.execute(s ->
                new Data(orders.get(orderId), stores.current(), stores.currentSettings().orderEmail(), payments.current(),
                        preferences.current().checkout().orderPrefix(), OrderMailText.of(language(orderId)))));
    }

    /** The language the customer placed the order in (null = Polish). */
    private String language(java.util.UUID orderId) {
        return jdbc.query("select language from orders where id = ? and tenant_id = ?", (rs, i) -> rs.getString(1), orderId,
                TenantContext.requireTenantId()).stream().filter(java.util.Objects::nonNull).findFirst().orElse(null);
    }

    /** The bank transfer instruction: amount, account, recipient and the reference. */
    private static String transfer(Data d) {
        OrderMailText t = d.text();
        return t.t("transfer", "amount", d.money(d.order().amountDueMinor()), "iban", formatIban(d.payment().bankAccountNumber()),
                "holder", d.payment().bankAccountHolder(), "title", t.t("transfer.title", "no", d.no()));
    }

    private void send(Data d, String to, String subject, String heading, List<String> lines, boolean withItems) {
        send(d, to, subject, heading, lines, withItems, null, null);
    }

    /** A message from the store to its customer: branded with the store's name. */
    private void send(Data d, String to, String subject, String heading, List<String> lines, boolean withItems, String actionUrl, String actionLabel) {
        Map<String, Object> vars = vars(d, d.text(), subject, heading, lines, withItems, actionUrl, actionLabel);
        vars.putAll(branding.of(d.store()));
        vars.put("t", d.text().all());
        if (withItems) vars.put("info", info(d));
        vars.put("lang", d.text().language());
        vars.put("preheader", lines.isEmpty() ? heading : lines.get(0));
        sender.send(templates.render("order-notice", to, vars));
    }

    /** A platform notification to the merchant about their store (Sklepo-branded, links to the panel). */
    private void sendToMerchant(Data d, String to, String subject, String heading, List<String> lines, boolean withItems, String actionUrl, String actionLabel) {
        Map<String, Object> vars = vars(d, OrderMailText.of("pl"), subject, heading, lines, withItems, actionUrl, actionLabel);
        // Illustration of a Sklepoo notice: a return request or a new order
        vars.put("illustration", actionUrl != null && actionUrl.contains("/zwroty") ? "return" : "order");
        vars.put("footnote", "Powiadomienie dotyczy sklepu " + d.store().name() + ". Adres dla powiadomień o zamówieniach zmienisz w ustawieniach sklepu.");
        sender.send(templates.render("order-notice", to, vars));
    }

    private Map<String, Object> vars(Data d, OrderMailText t, String subject, String heading, List<String> lines, boolean withItems, String actionUrl, String actionLabel) {
        Map<String, Object> vars = new HashMap<>();
        if (actionUrl != null) {
            vars.put("actionUrl", actionUrl);
            vars.put("actionLabel", actionLabel);
        }
        vars.put("subject", subject);
        vars.put("heading", heading);
        vars.put("lines", lines);
        vars.put("storeName", d.store().name());
        if (withItems) {
            String currency = d.order().currency();
            vars.put("items", d.order().items().stream().map(i -> {
                Map<String, Object> item = new HashMap<>();
                item.put("name", i.name());
                if (i.variantTitle() != null && !i.variantTitle().isBlank()) item.put("variant", i.variantTitle());
                item.put("quantity", t.t("qty", "n", i.quantity()));
                item.put("total", t.money(i.lineTotalMinor(), currency));
                String image = branding.absolute(d.store(), i.imageUrl());
                if (image != null) item.put("image", image);
                return item;
            }).toList());
            List<Map<String, String>> totals = new ArrayList<>();
            totals.add(Map.of("label", t.t("total.products"), "value", t.money(d.order().subtotalMinor(), currency)));
            if (d.order().discountMinor() > 0) totals.add(Map.of("label", d.order().discountCode() == null ? t.t("total.discount")
                    : t.t("total.discountCode", "code", d.order().discountCode()), "value", "−" + t.money(d.order().discountMinor(), currency)));
            if (d.order().shippingMethodName() != null) totals.add(Map.of("label", t.t("total.shipping", "method", d.order().shippingMethodName()),
                    "value", t.money(d.order().shippingMinor(), currency)));
            if (d.order().paymentFeeMinor() > 0) totals.add(Map.of("label", t.t("total.codFee"), "value", t.money(d.order().paymentFeeMinor(), currency)));
            if (d.order().giftFeeMinor() > 0) totals.add(Map.of("label", t.t("total.giftNote"), "value", t.money(d.order().giftFeeMinor(), currency)));
            if (d.order().giftWrap()) totals.add(Map.of("label", t.t("total.giftWrap"), "value",
                    d.order().giftWrapFeeMinor() > 0 ? t.money(d.order().giftWrapFeeMinor(), currency) : t.t("total.free")));
            totals.add(Map.of("label", t.t("total.total", "tax", t.money(d.order().taxMinor(), currency)), "value", t.money(d.order().totalMinor(), currency)));
            if (d.order().giftCardMinor() > 0) {
                totals.add(Map.of("label", t.t("total.giftCard"), "value", "−" + t.money(d.order().giftCardMinor(), currency)));
                totals.add(Map.of("label", t.t("total.due"), "value", t.money(d.order().amountDueMinor(), currency)));
            }
            vars.put("totals", totals);
        }
        return vars;
    }

    /** Order number, date, delivery (address or pickup point) and payment, shown under the customer's order summary. */
    private static List<Map<String, Object>> info(Data d) {
        OrderMailText t = d.text();
        OrderView o = d.order();
        List<Map<String, Object>> info = new ArrayList<>();
        java.time.ZoneId zone;
        try {
            zone = java.time.ZoneId.of(d.store().timezone() == null ? "Europe/Warsaw" : d.store().timezone());
        } catch (java.time.DateTimeException e) {
            zone = java.time.ZoneId.of("Europe/Warsaw");
        }
        String date = java.time.format.DateTimeFormatter.ofLocalizedDate(java.time.format.FormatStyle.LONG)
                .withLocale(java.util.Locale.forLanguageTag(t.language())).format(o.createdAt().atZone(zone));
        info.add(Map.of("label", t.t("info.order"), "lines", List.of(d.no(), date)));
        List<String> delivery = new ArrayList<>();
        if (o.shippingMethodName() != null) delivery.add(o.shippingMethodName());
        if (o.pickupPoint() != null) {
            delivery.add(o.pickupPoint().code() + (o.pickupPoint().name() == null ? "" : " · " + o.pickupPoint().name()));
            if (o.pickupPoint().address() != null) delivery.add(o.pickupPoint().address());
        } else if (o.shippingAddress() != null) {
            var a = o.shippingAddress();
            if (a.name() != null) delivery.add(a.name());
            if (a.company() != null && !a.company().isBlank()) delivery.add(a.company());
            if (a.line1() != null) delivery.add(a.line1() + (a.line2() == null || a.line2().isBlank() ? "" : ", " + a.line2()));
            if (a.city() != null) delivery.add(((a.postalCode() == null ? "" : a.postalCode() + " ") + a.city())
                    + (a.countryCode() == null || "PL".equals(a.countryCode()) ? "" : ", " + a.countryCode()));
        }
        if (!delivery.isEmpty()) info.add(Map.of("label", t.t("info.delivery"), "lines", delivery));
        info.add(Map.of("label", t.t("info.payment"), "lines", List.of(t.t("pay." + o.paymentMethod().name()))));
        return info;
    }

    static String formatIban(String iban) {
        if (iban == null) return "";
        String digits = iban.startsWith("PL") ? iban.substring(2) : iban;
        return digits.replaceAll("(.{2})(.{4})(.{4})(.{4})(.{4})(.{4})(.{4})", "$1 $2 $3 $4 $5 $6 $7");
    }
}
