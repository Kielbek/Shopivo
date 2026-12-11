package pl.shopivo.email;

import java.util.Map;
import java.util.Objects;

/**
 * One e-mail. {@code replyTo} is optional (null: replies go to the sender address). {@code headers} carries extra MIME
 * headers, e.g. {@code List-Unsubscribe} on marketing e-mails (RFC 8058 one-click unsubscribe).
 */
public record EmailMessage(String to, String subject, String htmlBody, String textBody, String replyTo, Map<String, String> headers) {

    public EmailMessage {
        Objects.requireNonNull(to, "to");
        Objects.requireNonNull(subject, "subject");
        Objects.requireNonNull(htmlBody, "htmlBody");
        headers = headers == null ? Map.of() : Map.copyOf(headers);
    }

    public EmailMessage(String to, String subject, String htmlBody, String textBody, String replyTo) {
        this(to, subject, htmlBody, textBody, replyTo, Map.of());
    }

    public EmailMessage(String to, String subject, String htmlBody, String textBody) {
        this(to, subject, htmlBody, textBody, null, Map.of());
    }

    public EmailMessage withReplyTo(String address) {
        return new EmailMessage(to, subject, htmlBody, textBody, address, headers);
    }

    public EmailMessage withHeaders(Map<String, String> extra) {
        Map<String, String> all = new java.util.LinkedHashMap<>(headers);
        all.putAll(extra);
        return new EmailMessage(to, subject, htmlBody, textBody, replyTo, all);
    }
}
