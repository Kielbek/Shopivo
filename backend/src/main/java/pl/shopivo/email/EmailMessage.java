package pl.shopivo.email;

import java.util.Objects;

/** One e-mail. {@code replyTo} is optional (null: replies go to the sender address). */
public record EmailMessage(String to, String subject, String htmlBody, String textBody, String replyTo) {

    public EmailMessage {
        Objects.requireNonNull(to, "to");
        Objects.requireNonNull(subject, "subject");
        Objects.requireNonNull(htmlBody, "htmlBody");
    }

    public EmailMessage(String to, String subject, String htmlBody, String textBody) {
        this(to, subject, htmlBody, textBody, null);
    }

    public EmailMessage withReplyTo(String address) {
        return new EmailMessage(to, subject, htmlBody, textBody, address);
    }
}
