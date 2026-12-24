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

    OrderMailer(Orders orders, Stores stores, PaymentSettings payments, EmailTemplates templates, EmailSender sender,
            ShopivoProperties properties, TransactionTemplate tx, org.springframework.beans.factory.ObjectProvider<pl.shopivo.orders.ShippingCarriers> carriers,
            pl.shopivo.orders.Returns returnsRef, pl.shopivo.stores.StorePreferences preferences) {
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

    record Data(OrderView order, StoreView store, String orderEmail, PaymentSettingsView payment, String prefix) {

        /** The number customers see: the store's prefix + number (e.g. BW-1001). */
        String no() {
            return pl.shopivo.stores.StorePreferences.orderName(prefix, order.number());
        }
    }

    @Async
    @TransactionalEventListener
    void on(OrderEvents.OrderPlaced e) {
        Data d = load(e.tenantId(), e.orderId());
        List<String> lines = new ArrayList<>();
        lines.add("Dziękujemy za zamówienie w sklepie " + d.store().name() + ". Poniżej jego podsumowanie.");
        if (d.order().pickupPoint() != null) {
            lines.add("Dostawa do paczkomatu " + d.order().pickupPoint().code() + ": " + d.order().pickupPoint().address() + ".");
        }
        if (d.order().paymentMethod() == PaymentMethod.BANK_TRANSFER && d.payment().bankTransferEnabled()) {
            lines.add("Prosimy o przelew " + money(d.order().amountDueMinor()) + " na rachunek " + formatIban(d.payment().bankAccountNumber())
                    + " (odbiorca: " + d.payment().bankAccountHolder() + "), tytuł: „Zamówienie " + d.no() + "”. "
                    + "Nieopłacone zamówienie zostanie anulowane po " + d.payment().unpaidCancelDays() + " dniach.");
        } else if (d.order().paymentMethod() == PaymentMethod.ONLINE && d.order().paymentStatus() != PaymentStatus.PAID) {
            lines.add("Wybrałeś(-aś) płatność online. Jeśli płatność nie została dokończona, nieopłacone zamówienie zostanie anulowane"
                    + " po 24 godzinach. Jeśli masz konto w sklepie, zapłacisz też z poziomu „Moje konto”.");
        } else if (d.order().paymentMethod() == PaymentMethod.COD) {
            lines.add("Zapłacisz przy odbiorze przesyłki: " + money(d.order().amountDueMinor()) + ".");
        } else if (d.order().paymentMethod() == PaymentMethod.GIFT_CARD) {
            lines.add("Zamówienie zostało w całości opłacone kartą podarunkową.");
        }
        send(d, d.order().email(), "Potwierdzenie zamówienia nr " + d.no(), "Przyjęliśmy Twoje zamówienie", lines, true);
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
            sendToMerchant(d, owner, "Nowe zamówienie nr " + d.no() + " — " + money(d.order().totalMinor()), "Nowe zamówienie nr " + d.no(),
                    List.of(d.order().firstName() + " " + d.order().lastName() + " (" + d.order().email() + ") złożył(a) zamówienie w sklepie " + d.store().name() + "."),
                    true, properties.appUrl() + "/sklep/" + e.tenantId() + "/zamowienia/" + e.orderId(), "Otwórz zamówienie");
        }
    }

    @Async
    @TransactionalEventListener
    void on(OrderEvents.OrderShipped e) {
        Data d = load(e.tenantId(), e.orderId());
        List<String> lines = new ArrayList<>();
        lines.add("Zamówienie nr " + d.no() + " zostało wysłane" + (d.order().shippingMethodName() == null ? "." : " (" + d.order().shippingMethodName() + ")."));
        if (d.order().trackingNumber() != null) lines.add("Numer przesyłki: " + d.order().trackingNumber());
        if (d.order().pickupPoint() != null) {
            lines.add("Odbiór w paczkomacie " + d.order().pickupPoint().code() + " (" + d.order().pickupPoint().address() + ").");
        }
        String trackingUrl = d.order().shippingCarrier() == null || d.order().trackingNumber() == null ? null
                : java.util.Optional.ofNullable(carriers.getIfAvailable())
                        .flatMap(c -> c.trackingUrl(d.order().shippingCarrier(), d.order().trackingNumber())).orElse(null);
        send(d, d.order().email(), "Zamówienie nr " + d.no() + " zostało wysłane", "Twoja paczka jest w drodze", lines, false,
                trackingUrl, "Śledź przesyłkę");
    }

    @Async
    @TransactionalEventListener
    void on(OrderEvents.OrderEdited e) {
        if (!e.notifyCustomer()) return;
        Data d = load(e.tenantId(), e.orderId());
        List<String> lines = new ArrayList<>();
        lines.add("Sklep " + d.store().name() + " zmienił Twoje zamówienie nr " + d.no() + ". Poniżej jego aktualne podsumowanie.");
        long diff = d.order().totalMinor() - e.previousTotalMinor();
        if (d.order().paymentStatus() == PaymentStatus.PAID && diff > 0) {
            lines.add("Nowa kwota jest wyższa o " + money(diff) + ". Sklep skontaktuje się z Tobą w sprawie dopłaty.");
        } else if (d.order().paymentStatus() == PaymentStatus.PAID && diff < 0) {
            lines.add("Nowa kwota jest niższa o " + money(-diff) + ". Sklep zwróci Ci różnicę.");
        } else if (d.order().paymentStatus() == PaymentStatus.UNPAID && d.order().paymentMethod() == PaymentMethod.BANK_TRANSFER
                && d.payment().bankTransferEnabled()) {
            lines.add("Prosimy o przelew " + money(d.order().amountDueMinor()) + " na rachunek " + formatIban(d.payment().bankAccountNumber())
                    + " (odbiorca: " + d.payment().bankAccountHolder() + "), tytuł: „Zamówienie " + d.no() + "”.");
        } else if (d.order().paymentStatus() == PaymentStatus.UNPAID && d.order().paymentMethod() == PaymentMethod.COD) {
            lines.add("Zapłacisz przy odbiorze przesyłki: " + money(d.order().amountDueMinor()) + ".");
        }
        send(d, d.order().email(), "Zmiana w zamówieniu nr " + d.no(), "Zamówienie zostało zmienione", lines, true);
    }

    @Async
    @TransactionalEventListener
    void on(OrderEvents.OrderCanceled e) {
        if (!e.notifyCustomer()) return;
        Data d = load(e.tenantId(), e.orderId());
        List<String> lines = new ArrayList<>();
        lines.add("Zamówienie nr " + d.no() + " w sklepie " + d.store().name() + " zostało anulowane"
                + (d.order().cancelReason() == null ? "." : ": " + d.order().cancelReason() + "."));
        if (d.order().paymentStatus() == PaymentStatus.PAID) lines.add("Zwrot płatności zostanie zrealizowany przez sklep.");
        send(d, d.order().email(), "Zamówienie nr " + d.no() + " zostało anulowane", "Zamówienie anulowane", lines, false);
    }

    @Async
    @TransactionalEventListener
    void on(pl.shopivo.orders.Returns.ReturnChanged e) {
        var r = TenantContext.callInTenant(e.tenantId(), () -> tx.execute(s -> returnsRef.get(e.returnId())));
        Data d = load(e.tenantId(), r.orderId());
        String what = r.kind() == pl.shopivo.orders.Returns.Kind.WITHDRAWAL ? "zwrot" : "reklamację";
        String label = (r.kind() == pl.shopivo.orders.Returns.Kind.WITHDRAWAL ? "Zwrot" : "Reklamacja") + " nr " + r.number();
        List<String> lines = new ArrayList<>();
        switch (e.status()) {
            case REQUESTED -> {
                lines.add("Otrzymaliśmy Twoje zgłoszenie (" + label.toLowerCase() + ") do zamówienia nr " + r.orderNumber() + ". Odpowiemy najszybciej, jak to możliwe"
                        + (r.kind() == pl.shopivo.orders.Returns.Kind.COMPLAINT ? " — na reklamację odpowiadamy w ciągu 14 dni." : "."));
                r.items().forEach(i -> lines.add("• " + i.name() + (i.variantTitle() == null ? "" : " — " + i.variantTitle()) + " × " + i.quantity()));
                if (r.kind() == pl.shopivo.orders.Returns.Kind.WITHDRAWAL) {
                    lines.add("Odeślij produkty w ciągu 14 dni od zgłoszenia. Zwrot pieniędzy nastąpi po otrzymaniu przesyłki.");
                }
            }
            case ACCEPTED -> {
                lines.add("Przyjęliśmy zgłoszenie: " + label.toLowerCase() + " do zamówienia nr " + r.orderNumber() + ".");
                if (r.merchantNote() != null) lines.add("Wiadomość od sklepu: " + r.merchantNote());
            }
            case REJECTED -> {
                lines.add("Niestety nie możemy przyjąć zgłoszenia (" + label.toLowerCase() + ") do zamówienia nr " + r.orderNumber() + ".");
                if (r.merchantNote() != null) lines.add("Uzasadnienie: " + r.merchantNote());
                lines.add("Jeśli masz pytania, odpowiedz na tę wiadomość lub skontaktuj się ze sklepem.");
            }
            case COMPLETED -> {
                lines.add("Zakończyliśmy obsługę zgłoszenia (" + label.toLowerCase() + ") do zamówienia nr " + r.orderNumber() + ".");
                if (r.closingNote() != null) lines.add("Wiadomość od sklepu: " + r.closingNote());
            }
        }
        send(d, r.customerEmail(), label + " — " + statusText(e.status()), statusText(e.status()), lines, false);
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

    private static String statusText(pl.shopivo.orders.Returns.Status s) {
        return switch (s) {
            case REQUESTED -> "Przyjęliśmy zgłoszenie";
            case ACCEPTED -> "Zgłoszenie zaakceptowane";
            case REJECTED -> "Zgłoszenie odrzucone";
            case COMPLETED -> "Zgłoszenie zakończone";
        };
    }

    private Data load(java.util.UUID tenantId, java.util.UUID orderId) {
        return TenantContext.callInTenant(tenantId, () -> tx.execute(s ->
                new Data(orders.get(orderId), stores.current(), stores.currentSettings().orderEmail(), payments.current(),
                        preferences.current().checkout().orderPrefix())));
    }

    private void send(Data d, String to, String subject, String heading, List<String> lines, boolean withItems) {
        send(d, to, subject, heading, lines, withItems, null, null);
    }

    /** A message from the store to its customer: branded with the store's name. */
    private void send(Data d, String to, String subject, String heading, List<String> lines, boolean withItems, String actionUrl, String actionLabel) {
        Map<String, Object> vars = vars(d, subject, heading, lines, withItems, actionUrl, actionLabel);
        vars.put("brand", d.store().name());
        vars.put("preheader", lines.isEmpty() ? heading : lines.get(0));
        sender.send(templates.render("order-notice", to, vars));
    }

    /** A platform notification to the merchant about their store (Sklepo-branded, links to the panel). */
    private void sendToMerchant(Data d, String to, String subject, String heading, List<String> lines, boolean withItems, String actionUrl, String actionLabel) {
        Map<String, Object> vars = vars(d, subject, heading, lines, withItems, actionUrl, actionLabel);
        vars.put("footnote", "Powiadomienie dotyczy sklepu " + d.store().name() + ". Adres dla powiadomień o zamówieniach zmienisz w ustawieniach sklepu.");
        sender.send(templates.render("order-notice", to, vars));
    }

    private Map<String, Object> vars(Data d, String subject, String heading, List<String> lines, boolean withItems, String actionUrl, String actionLabel) {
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
            vars.put("items", d.order().items().stream().map(i -> Map.of(
                    "name", i.name() + (i.variantTitle() == null ? "" : " — " + i.variantTitle()),
                    "quantity", i.quantity(), "total", money(i.lineTotalMinor()))).toList());
            List<Map<String, String>> totals = new ArrayList<>();
            totals.add(Map.of("label", "Produkty", "value", money(d.order().subtotalMinor())));
            if (d.order().shippingMethodName() != null) totals.add(Map.of("label", "Dostawa: " + d.order().shippingMethodName(), "value", money(d.order().shippingMinor())));
            if (d.order().paymentFeeMinor() > 0) totals.add(Map.of("label", "Opłata za pobranie", "value", money(d.order().paymentFeeMinor())));
            if (d.order().giftFeeMinor() > 0) totals.add(Map.of("label", "Liścik do prezentu", "value", money(d.order().giftFeeMinor())));
            if (d.order().giftWrap()) totals.add(Map.of("label", "Pakowanie na prezent", "value",
                    d.order().giftWrapFeeMinor() > 0 ? money(d.order().giftWrapFeeMinor()) : "bezpłatnie"));
            totals.add(Map.of("label", "Razem (w tym VAT " + money(d.order().taxMinor()) + ")", "value", money(d.order().totalMinor())));
            if (d.order().giftCardMinor() > 0) {
                totals.add(Map.of("label", "Karta podarunkowa", "value", "−" + money(d.order().giftCardMinor())));
                if (d.order().amountDueMinor() > 0) totals.add(Map.of("label", "Do zapłaty", "value", money(d.order().amountDueMinor())));
            }
            vars.put("totals", totals);
        }
        return vars;
    }

    static String money(long minor) {
        NumberFormat f = NumberFormat.getNumberInstance(Locale.forLanguageTag("pl-PL"));
        f.setMinimumFractionDigits(2);
        f.setMaximumFractionDigits(2);
        return f.format(minor / 100.0) + " zł";
    }

    static String formatIban(String iban) {
        if (iban == null) return "";
        String digits = iban.startsWith("PL") ? iban.substring(2) : iban;
        return digits.replaceAll("(.{2})(.{4})(.{4})(.{4})(.{4})(.{4})(.{4})", "$1 $2 $3 $4 $5 $6 $7");
    }
}
