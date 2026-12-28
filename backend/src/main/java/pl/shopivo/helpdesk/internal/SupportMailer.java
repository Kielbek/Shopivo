package pl.shopivo.helpdesk.internal;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;
import pl.shopivo.email.EmailSender;
import pl.shopivo.email.EmailTemplates;
import pl.shopivo.shared.config.ShopivoProperties;
import pl.shopivo.helpdesk.SupportTickets.StaffAnswered;
import pl.shopivo.helpdesk.SupportTickets.StoreWrote;

/**
 * E-mails about support tickets: a store's message goes to the platform's support address
 * ({@code shopivo.support.recipient}, by default the contact address); a staff answer goes to the ticket's author. The
 * conversation itself stays in the panels: the e-mails link there.
 */
@Component
class SupportMailer {

    private static final Logger log = LoggerFactory.getLogger(SupportMailer.class);

    private final EmailTemplates templates;
    private final EmailSender sender;
    private final ShopivoProperties properties;
    private final String recipient;
    private final String adminUrl;

    SupportMailer(EmailTemplates templates, EmailSender sender, ShopivoProperties properties,
            @Value("${shopivo.support.recipient:${shopivo.contact.recipient:}}") String recipient,
            @Value("${shopivo.admin-url:}") String adminUrl) {
        this.templates = templates;
        this.sender = sender;
        this.properties = properties;
        this.recipient = recipient == null ? "" : recipient.strip();
        this.adminUrl = adminUrl == null ? "" : adminUrl.replaceAll("/+$", "");
    }

    @Async
    @TransactionalEventListener
    void on(StoreWrote e) {
        if (recipient.isEmpty()) {
            return;
        }
        Map<String, Object> vars = new HashMap<>();
        vars.put("subject", (e.isNew() ? "Nowe zgłoszenie #" : "Odpowiedź w zgłoszeniu #") + e.number() + ": " + e.subject());
        vars.put("heading", e.isNew() ? "Nowe zgłoszenie od sklepu" : "Sklep odpowiedział w zgłoszeniu");
        List<String> lines = new ArrayList<>();
        lines.add("Sklep: " + e.storeName() + (e.authorName() == null ? "" : " (" + e.authorName() + ")"));
        lines.add("Temat: " + e.subject());
        lines.addAll(List.of(e.body().split("\\R")));
        vars.put("lines", lines);
        vars.put("illustration", "message");
        if (!adminUrl.isEmpty()) {
            vars.put("actionUrl", adminUrl + "/zgloszenia/" + e.ticketId());
            vars.put("actionLabel", "Odpowiedz w panelu administracyjnym");
        }
        send(vars, recipient, e.ticketId());
    }

    @Async
    @TransactionalEventListener
    void on(StaffAnswered e) {
        Map<String, Object> vars = new HashMap<>();
        vars.put("subject", "Odpowiedź na zgłoszenie #" + e.number() + ": " + e.subject());
        vars.put("heading", "Zespół Sklepoo odpowiedział na Twoje zgłoszenie");
        List<String> lines = new ArrayList<>();
        if (e.toFirstName() != null) {
            lines.add("Cześć " + e.toFirstName() + ",");
        }
        lines.add("w zgłoszeniu „" + e.subject() + "” (sklep " + e.storeName() + ") pojawiła się odpowiedź:");
        lines.addAll(List.of(e.body().split("\\R")));
        lines.add("Jeśli sprawa nie jest rozwiązana, odpowiedz w panelu sklepu — nie na tego e-maila.");
        vars.put("lines", lines);
        vars.put("illustration", "message");
        vars.put("actionUrl", properties.appUrl() + "/sklep/" + e.tenantId() + "/pomoc/" + e.ticketId());
        vars.put("actionLabel", "Otwórz zgłoszenie");
        send(vars, e.toEmail(), e.ticketId());
    }

    private void send(Map<String, Object> vars, String to, Object ticketId) {
        try {
            sender.send(templates.render("order-notice", to, vars));
        } catch (RuntimeException ex) {
            // The ticket is stored; both sides see it in their panels. No personal data in the log.
            log.warn("Support ticket {} e-mail could not be sent: {}", ticketId, ex.getClass().getSimpleName());
        }
    }
}
