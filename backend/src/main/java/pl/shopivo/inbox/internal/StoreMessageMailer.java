package pl.shopivo.inbox.internal;

import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;
import org.springframework.transaction.support.TransactionTemplate;
import pl.shopivo.email.EmailSender;
import pl.shopivo.email.EmailTemplates;
import pl.shopivo.inbox.StoreMessages;
import pl.shopivo.shared.config.ShopivoProperties;
import pl.shopivo.shared.tenancy.TenantContext;
import pl.shopivo.stores.StoreView;
import pl.shopivo.stores.Stores;

/**
 * E-mails of the store inbox, sent after commit: the store is told about a new message (with the customer as
 * Reply-To), the customer receives the store's reply (from the store's name, Reply-To: the store's contact address).
 * Failures are logged without personal data; the messages stay in the panel either way.
 */
@Component
class StoreMessageMailer {

    private static final Logger log = LoggerFactory.getLogger(StoreMessageMailer.class);
    private static final DateTimeFormatter WHEN = DateTimeFormatter.ofPattern("d.MM.yyyy, HH:mm", Locale.forLanguageTag("pl-PL"));

    private final Stores stores;
    private final EmailTemplates templates;
    private final EmailSender sender;
    private final ShopivoProperties properties;
    private final TransactionTemplate tx;

    StoreMessageMailer(Stores stores, EmailTemplates templates, EmailSender sender, ShopivoProperties properties, TransactionTemplate tx) {
        this.stores = stores;
        this.templates = templates;
        this.sender = sender;
        this.properties = properties;
        this.tx = tx;
    }

    private record Store(StoreView view, String notifyTo, String timezone) {
    }

    private Store load(java.util.UUID tenantId) {
        return TenantContext.callInTenant(tenantId, () -> tx.execute(s -> {
            StoreView v = stores.current();
            String orderEmail = stores.currentSettings().orderEmail();
            return new Store(v, orderEmail != null ? orderEmail : v.contactEmail(), v.timezone());
        }));
    }

    @Async
    @TransactionalEventListener
    void on(StoreMessages.Received m) {
        try {
            Store store = load(m.tenantId());
            if (store.notifyTo() == null) return;
            Map<String, Object> vars = new HashMap<>();
            String topic = m.subject() == null ? "Nowa wiadomość" : m.subject();
            vars.put("subject", "Wiadomość od klienta: " + topic + " — " + m.name());
            vars.put("heading", "Nowa wiadomość z formularza kontaktowego");
            List<String> lines = new ArrayList<>();
            lines.add("Od: " + m.name() + " <" + m.email() + ">");
            if (m.subject() != null) lines.add("Temat: " + m.subject());
            lines.addAll(List.of(m.message().split("\\R")));
            lines.add("Odpowiedz w panelu sklepu — klient dostanie odpowiedź e-mailem, a cała rozmowa zostanie w historii.");
            vars.put("lines", lines);
            vars.put("storeName", store.view().name());
            vars.put("actionUrl", properties.appUrl() + "/sklep/" + m.tenantId() + "/wiadomosci/" + m.id());
            vars.put("actionLabel", "Odpowiedz w panelu");
            vars.put("footnote", "Powiadomienie dotyczy sklepu " + store.view().name() + ". Adres dla powiadomień zmienisz w ustawieniach sklepu.");
            sender.send(templates.render("order-notice", store.notifyTo(), vars).withReplyTo(m.email()));
        } catch (RuntimeException e) {
            log.warn("Store message {} notification could not be sent: {}", m.id(), e.getClass().getSimpleName());
        }
    }

    @Async
    @TransactionalEventListener
    void on(StoreMessages.Replied r) {
        try {
            Store store = load(r.tenantId());
            String name = store.view().name();
            Map<String, Object> vars = new HashMap<>();
            vars.put("subject", "Re: " + (r.subject() == null ? "Twoja wiadomość do sklepu " + name : r.subject()));
            vars.put("heading", "Odpowiedź ze sklepu " + name);
            List<String> lines = new ArrayList<>(List.of(r.body().split("\\R")));
            ZoneId zone = zone(store.timezone());
            lines.add("— — —");
            lines.add("Twoja wiadomość z " + WHEN.format(r.originalAt().atZone(zone)) + ":");
            String original = r.originalMessage();
            lines.addAll(List.of((original.length() > 1500 ? original.substring(0, 1499) + "…" : original).split("\\R")));
            vars.put("lines", lines);
            vars.put("brand", name);
            vars.put("storeName", name);
            vars.put("preheader", r.body().length() > 120 ? r.body().substring(0, 119) + "…" : r.body());
            vars.put("footnote", "Aby odpowiedzieć sklepowi, odpowiedz na tę wiadomość.");
            var mail = templates.render("order-notice", r.to(), vars);
            sender.send(store.view().contactEmail() == null ? mail : mail.withReplyTo(store.view().contactEmail()));
        } catch (RuntimeException e) {
            log.warn("Reply {} to store message {} could not be sent: {}", r.replyId(), r.messageId(), e.getClass().getSimpleName());
        }
    }

    private static ZoneId zone(String id) {
        try {
            return id == null ? ZoneId.of("Europe/Warsaw") : ZoneId.of(id);
        } catch (RuntimeException e) {
            return ZoneId.of("Europe/Warsaw");
        }
    }
}
