package pl.shopivo.contact;

import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pl.shopivo.shared.error.BusinessRuleException;
import pl.shopivo.shared.error.NotFoundException;
import pl.shopivo.shared.persistence.UuidV7;

/** Messages from the contact form on Sklepo's website. Platform level: no tenant. */
@Service
public class ContactMessages {

    public enum Topic {
        OFFER("Oferta i cennik"), SUPPORT("Pomoc techniczna"), MIGRATION("Migracja sklepu"), PARTNERSHIP("Współpraca"), PRIVACY("Dane osobowe (RODO)"), OTHER("Inny temat");

        public final String label;

        Topic(String label) {
            this.label = label;
        }
    }

    public record NewMessage(String name, String email, Topic topic, String message) {
    }

    public record Message(UUID id, String name, String email, Topic topic, String message, Instant createdAt, Instant handledAt) {
    }

    /** Published after the message is stored; the mailer forwards it to the platform's address after commit. */
    public record Received(UUID id, String name, String email, Topic topic, String message) {
    }

    private static final RowMapper<Message> ROW = (rs, i) -> new Message(rs.getObject("id", UUID.class), rs.getString("name"),
            rs.getString("email"), Topic.valueOf(rs.getString("topic")), rs.getString("message"), rs.getTimestamp("created_at").toInstant(),
            rs.getTimestamp("handled_at") == null ? null : rs.getTimestamp("handled_at").toInstant());

    private final JdbcTemplate jdbc;
    private final ApplicationEventPublisher events;

    ContactMessages(JdbcTemplate jdbc, ApplicationEventPublisher events) {
        this.jdbc = jdbc;
        this.events = events;
    }

    @Transactional
    public UUID submit(NewMessage m) {
        String name = oneLine(m.name());
        if (name.isEmpty() || name.length() > 120) {
            throw new BusinessRuleException("INVALID_NAME", "Podaj imię i nazwisko (do 120 znaków).");
        }
        String email = m.email() == null ? "" : m.email().strip().toLowerCase(Locale.ROOT);
        if (email.length() > 320 || !email.matches("^[^\\s@]+@[^\\s@]+\\.[^\\s@]{2,}$")) {
            throw new BusinessRuleException("INVALID_EMAIL", "Podaj prawidłowy adres e-mail.");
        }
        String text = m.message() == null ? "" : m.message().strip();
        if (text.length() < 10 || text.length() > 5000) {
            throw new BusinessRuleException("INVALID_MESSAGE", "Wiadomość powinna mieć od 10 do 5000 znaków.");
        }
        Topic topic = m.topic() == null ? Topic.OTHER : m.topic();
        UUID id = UuidV7.generate();
        jdbc.update("insert into contact_messages (id, name, email, topic, message) values (?, ?, ?, ?, ?)", id, name, email, topic.name(), text);
        events.publishEvent(new Received(id, name, email, topic, text));
        return id;
    }

    @Transactional(readOnly = true)
    public Page<Message> list(Boolean handled, Pageable page) {
        String where = handled == null ? "" : handled ? " where handled_at is not null" : " where handled_at is null";
        Long total = jdbc.queryForObject("select count(*) from contact_messages" + where, Long.class);
        List<Message> items = jdbc.query("select * from contact_messages" + where + " order by created_at desc limit ? offset ?", ROW,
                page.getPageSize(), page.getOffset());
        return new PageImpl<>(items, page, total == null ? 0 : total);
    }

    @Transactional(readOnly = true)
    public long unhandled() {
        Long n = jdbc.queryForObject("select count(*) from contact_messages where handled_at is null", Long.class);
        return n == null ? 0 : n;
    }

    @Transactional
    public void setHandled(UUID id, boolean handled, UUID by) {
        int n = handled
                ? jdbc.update("update contact_messages set handled_at = coalesce(handled_at, now()), handled_by = coalesce(handled_by, ?) where id = ?", by, id)
                : jdbc.update("update contact_messages set handled_at = null, handled_by = null where id = ?", id);
        if (n == 0) {
            throw new NotFoundException("Nie znaleziono wiadomości.");
        }
    }

    /** Line breaks and control characters out: the name goes into an e-mail subject. */
    static String oneLine(String s) {
        return s == null ? "" : s.replaceAll("[\\p{Cntrl}\\u2028\\u2029]+", " ").strip();
    }
}
