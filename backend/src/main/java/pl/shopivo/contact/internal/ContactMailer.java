package pl.shopivo.contact.internal;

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
import pl.shopivo.contact.ContactMessages.Received;
import pl.shopivo.email.EmailSender;
import pl.shopivo.email.EmailTemplates;

/**
 * Forwards a contact form message to the platform's address ({@code shopivo.contact.recipient}), with the sender as
 * Reply-To. Without an address the message is only in the admin panel.
 */
@Component
class ContactMailer {

    private static final Logger log = LoggerFactory.getLogger(ContactMailer.class);

    private final EmailTemplates templates;
    private final EmailSender sender;
    private final String recipient;
    private final String adminUrl;

    ContactMailer(EmailTemplates templates, EmailSender sender, @Value("${shopivo.contact.recipient:}") String recipient,
            @Value("${shopivo.admin-url:}") String adminUrl) {
        this.templates = templates;
        this.sender = sender;
        this.recipient = recipient == null ? "" : recipient.strip();
        this.adminUrl = adminUrl == null ? "" : adminUrl.replaceAll("/+$", "");
    }

    @Async
    @TransactionalEventListener
    void on(Received m) {
        if (recipient.isEmpty()) {
            return;
        }
        Map<String, Object> vars = new HashMap<>();
        vars.put("subject", "Formularz kontaktowy: " + m.topic().label + " — " + m.name());
        vars.put("heading", "Nowa wiadomość z formularza kontaktowego");
        List<String> lines = new ArrayList<>();
        lines.add("Od: " + m.name() + " <" + m.email() + ">");
        lines.add("Temat: " + m.topic().label);
        lines.addAll(List.of(m.message().split("\\R")));
        lines.add("Odpowiedz na tę wiadomość, aby napisać bezpośrednio do nadawcy.");
        vars.put("lines", lines);
        vars.put("illustration", "message");
        if (!adminUrl.isEmpty()) {
            vars.put("actionUrl", adminUrl + "/wiadomosci");
            vars.put("actionLabel", "Otwórz w panelu administracyjnym");
        }
        try {
            sender.send(templates.render("order-notice", recipient, vars).withReplyTo(m.email()));
        } catch (RuntimeException e) {
            // The message is stored; staff see it in the admin panel. No personal data in the log.
            log.warn("Contact message {} could not be forwarded by e-mail: {}", m.id(), e.getClass().getSimpleName());
        }
    }
}
