package pl.shopivo.content;

import java.time.Instant;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pl.shopivo.audit.AuditEntry;
import pl.shopivo.audit.AuditLog;
import pl.shopivo.shared.error.BusinessRuleException;
import pl.shopivo.shared.error.NotFoundException;
import pl.shopivo.shared.persistence.UuidV7;
import pl.shopivo.shared.tenancy.TenantContext;

/**
 * The store's FAQ: questions and answers grouped by topic, shown at /faq when switched on (like the blog). The page
 * exists only while at least one question is visible; it carries FAQPage structured data and is listed in the sitemap.
 * Answers use the same formatting as pages (Markdown subset, rendered safely by the storefront).
 */
@Service
public class Faq {

    static final int MAX_ITEMS = 200;

    public record Settings(boolean enabled, String title, String intro) {
    }

    public record Item(UUID id, String topic, String question, String answer, boolean visible, int position, Instant updatedAt) {
    }

    public record ItemInput(String topic, String question, String answer, Boolean visible) {
    }

    /** A ready question the merchant can add with one click and then adjust. */
    public record Suggestion(String topic, String question, String answer) {
    }

    public record PublicItem(UUID id, String topic, String question, String answer) {
    }

    public record PublicFaq(String title, String intro, List<PublicItem> items, Instant updatedAt) {
    }

    private final JdbcTemplate jdbc;
    private final AuditLog auditLog;

    Faq(JdbcTemplate jdbc, AuditLog auditLog) {
        this.jdbc = jdbc;
        this.auditLog = auditLog;
    }

    // ------------------------------------------------------------------------------------------------ settings

    @Transactional(readOnly = true)
    public Settings settings() {
        return jdbc.query("select enabled, title, intro from faq_settings where tenant_id = ?",
                (rs, i) -> new Settings(rs.getBoolean(1), rs.getString(2), rs.getString(3)), TenantContext.requireTenantId())
                .stream().findFirst().orElse(new Settings(true, null, null));
    }

    @Transactional
    public Settings saveSettings(Settings in) {
        UUID tenant = TenantContext.requireTenantId();
        if (in.enabled() && !Boolean.TRUE.equals(jdbc.queryForObject(
                "select exists(select 1 from shop_faq_items where tenant_id = ? and visible)", Boolean.class, tenant)))
            throw new BusinessRuleException("FAQ_EMPTY", "Dodaj co najmniej jedno widoczne pytanie, zanim włączysz FAQ.");
        String title = optional(in.title(), 80, "Tytuł strony FAQ");
        String intro = optional(in.intro(), 300, "Wstęp");
        jdbc.update("""
                insert into faq_settings (tenant_id, enabled, title, intro) values (?, ?, ?, ?)
                on conflict (tenant_id) do update set enabled = excluded.enabled, title = excluded.title, intro = excluded.intro,
                    updated_at = now()
                """, tenant, in.enabled(), title, intro);
        auditLog.record(AuditEntry.tenant("content.faq.settings.updated", tenant, "faq_settings", null)
                .with(Map.of("enabled", String.valueOf(in.enabled()))));
        return settings();
    }

    // ------------------------------------------------------------------------------------------------ questions

    @Transactional(readOnly = true)
    public List<Item> list() {
        return jdbc.query("select id, topic, question, answer, visible, position, updated_at from faq_items where tenant_id = ? "
                        + "order by position, created_at", (rs, i) -> new Item(rs.getObject(1, UUID.class), rs.getString(2), rs.getString(3),
                        rs.getString(4), rs.getBoolean(5), rs.getInt(6), Content.instant(rs, "updated_at")),
                TenantContext.requireTenantId());
    }

    @Transactional
    public Item create(ItemInput in) {
        UUID tenant = TenantContext.requireTenantId();
        Integer count = jdbc.queryForObject("select count(*) from faq_items where tenant_id = ?", Integer.class, tenant);
        if (count != null && count >= MAX_ITEMS) throw new BusinessRuleException("TOO_MANY_QUESTIONS", "FAQ może mieć najwyżej " + MAX_ITEMS + " pytań.");
        UUID id = UuidV7.generate();
        Integer next = jdbc.queryForObject("select coalesce(max(position), -1) + 1 from faq_items where tenant_id = ?", Integer.class, tenant);
        jdbc.update("insert into faq_items (id, tenant_id, topic, question, answer, visible, position) values (?, ?, ?, ?, ?, ?, ?)",
                id, tenant, topic(in.topic()), question(in.question()), answer(in.answer()), in.visible() == null || in.visible(), next);
        auditLog.record(AuditEntry.tenant("content.faq.item.created", tenant, "faq_item", id));
        return get(id);
    }

    /** Adds several ready questions at once (the panel's „Dodaj gotowe pytania”), skipping ones already in the FAQ. */
    @Transactional
    public List<Item> addSuggestions(List<Integer> indexes) {
        List<Suggestion> all = suggestions();
        var have = new HashSet<String>();
        for (Item i : list()) have.add(i.question().strip().toLowerCase(java.util.Locale.ROOT));
        for (Integer index : indexes == null ? List.<Integer>of() : indexes) {
            if (index == null || index < 0 || index >= all.size()) throw new BusinessRuleException("UNKNOWN_SUGGESTION", "Nie ma takiego gotowego pytania.");
            Suggestion s = all.get(index);
            if (have.add(s.question().toLowerCase(java.util.Locale.ROOT))) create(new ItemInput(s.topic(), s.question(), s.answer(), true));
        }
        return list();
    }

    @Transactional
    public Item update(UUID id, ItemInput in) {
        UUID tenant = TenantContext.requireTenantId();
        int n = jdbc.update("update faq_items set topic = ?, question = ?, answer = ?, visible = ?, updated_at = now() where id = ? and tenant_id = ?",
                topic(in.topic()), question(in.question()), answer(in.answer()), in.visible() == null || in.visible(), id, tenant);
        if (n == 0) throw new NotFoundException("Nie znaleziono pytania.");
        auditLog.record(AuditEntry.tenant("content.faq.item.updated", tenant, "faq_item", id));
        return get(id);
    }

    @Transactional
    public void delete(UUID id) {
        UUID tenant = TenantContext.requireTenantId();
        if (jdbc.update("delete from faq_items where id = ? and tenant_id = ?", id, tenant) == 0) throw new NotFoundException("Nie znaleziono pytania.");
        auditLog.record(AuditEntry.tenant("content.faq.item.deleted", tenant, "faq_item", id));
    }

    /** New order of all questions (drag and drop in the panel). */
    @Transactional
    public List<Item> reorder(List<UUID> ids) {
        UUID tenant = TenantContext.requireTenantId();
        List<Item> current = list();
        if (ids == null || ids.size() != current.size() || !new HashSet<>(ids).equals(new HashSet<>(current.stream().map(Item::id).toList()))) {
            throw new BusinessRuleException("INVALID_ORDER", "Kolejność musi zawierać wszystkie pytania.");
        }
        for (int i = 0; i < ids.size(); i++) jdbc.update("update faq_items set position = ? where id = ? and tenant_id = ?", i, ids.get(i), tenant);
        return list();
    }

    private Item get(UUID id) {
        return list().stream().filter(i -> i.id().equals(id)).findFirst().orElseThrow(NotFoundException::new);
    }

    // ------------------------------------------------------------------------------------------------ storefront

    /** The FAQ as the store shows it, or empty when it is switched off or has no visible question. */
    @Transactional(readOnly = true)
    public Optional<PublicFaq> published() {
        Settings s = settings();
        if (!s.enabled()) return Optional.empty();
        List<PublicItem> items = new ArrayList<>();
        Instant[] updated = {null};
        jdbc.query("select id, topic, question, answer, updated_at from shop_faq_items where tenant_id = ? and visible order by position, created_at",
                rs -> {
                    items.add(new PublicItem(rs.getObject(1, UUID.class), rs.getString(2), rs.getString(3), rs.getString(4)));
                    Instant u = Content.instant(rs, "updated_at");
                    if (updated[0] == null || (u != null && u.isAfter(updated[0]))) updated[0] = u;
                }, TenantContext.requireTenantId());
        if (items.isEmpty()) return Optional.empty();
        return Optional.of(new PublicFaq(s.title() == null ? "Najczęstsze pytania" : s.title(), s.intro(), items, updated[0]));
    }

    /** The template preview's FAQ: the ready questions. */
    public static PublicFaq demo() {
        List<PublicItem> items = new ArrayList<>();
        int i = 0;
        for (Suggestion s : suggestions()) items.add(new PublicItem(new UUID(0, ++i), s.topic(), s.question(), s.answer()));
        return new PublicFaq("Najczęstsze pytania", "Wszystko, co warto wiedzieć przed zakupem i po złożeniu zamówienia.", items, null);
    }

    // ------------------------------------------------------------------------------------------------ ready questions

    /**
     * Questions most stores answer. The answers describe how the platform works (guest checkout, order status in the
     * account, returns from the order page, 14 days to withdraw for consumers) and send the customer to the store's own
     * terms for its details — no prices, times or company data are made up.
     */
    public static List<Suggestion> suggestions() {
        return List.of(
                new Suggestion("Zamówienia", "Czy muszę mieć konto, aby złożyć zamówienie?",
                        "Nie. Zamówienie złożysz jako gość — wystarczy adres e-mail. Konto pozwala śledzić zamówienia, zapisać adresy i szybciej kupować kolejnym razem."),
                new Suggestion("Zamówienia", "Gdzie sprawdzę status zamówienia?",
                        "Po złożeniu zamówienia wysyłamy potwierdzenie na Twój adres e-mail, a o każdej zmianie statusu informujemy osobną wiadomością. Jeśli masz konto, status zobaczysz w zakładce Moje konto → Zamówienia."),
                new Suggestion("Zamówienia", "Czy mogę zmienić lub anulować zamówienie?",
                        "Skontaktuj się z nami jak najszybciej, podając numer zamówienia. Jeśli zamówienie nie zostało jeszcze wysłane, postaramy się wprowadzić zmiany."),
                new Suggestion("Zamówienia", "Jak użyć kodu rabatowego?",
                        "Kod wpiszesz w koszyku lub przy składaniu zamówienia, w polu „Masz kod rabatowy?”. Rabat zobaczysz od razu w podsumowaniu."),
                new Suggestion("Dostawa", "Jakie są metody i koszty dostawy?",
                        "Dostępne metody dostawy i ich koszt zobaczysz przy składaniu zamówienia — przed płatnością. Szczegóły znajdziesz też na stronie „Dostawa i zwroty”."),
                new Suggestion("Dostawa", "Kiedy otrzymam przesyłkę?",
                        "Czas realizacji zależy od wybranej metody dostawy. Gdy wyślemy paczkę, dostaniesz e-mail z numerem przesyłki, dzięki któremu sprawdzisz, gdzie jest."),
                new Suggestion("Dostawa", "Czy mogę odebrać zamówienie w punkcie lub paczkomacie?",
                        "Jeśli taka metoda jest dostępna, wybierzesz ją przy składaniu zamówienia i wskażesz punkt odbioru na mapie lub z listy."),
                new Suggestion("Płatności", "Jakie formy płatności są dostępne?",
                        "Dostępne metody płatności zobaczysz w ostatnim kroku składania zamówienia. Płatności online są obsługiwane przez zewnętrznego, bezpiecznego operatora."),
                new Suggestion("Płatności", "Czy otrzymam fakturę?",
                        "Tak. Jeśli potrzebujesz faktury na firmę, zaznacz tę opcję przy składaniu zamówienia i podaj dane firmy z numerem NIP."),
                new Suggestion("Płatności", "Co zrobić, gdy płatność się nie powiodła?",
                        "Zamówienie zostaje zapisane. Do płatności możesz wrócić z linku w e-mailu z potwierdzeniem zamówienia albo skontaktować się z nami."),
                new Suggestion("Zwroty i reklamacje", "Jak zwrócić produkt?",
                        "Jako konsument możesz odstąpić od umowy w ciągu 14 dni od otrzymania produktu bez podawania przyczyny. Zwrot zgłosisz na stronie zamówienia (Moje konto → Zamówienia) lub kontaktując się z nami. Szczegóły znajdziesz w regulaminie sklepu."),
                new Suggestion("Zwroty i reklamacje", "Kiedy otrzymam zwrot pieniędzy?",
                        "Zwrot pieniędzy następuje najpóźniej w ciągu 14 dni od otrzymania Twojego oświadczenia o odstąpieniu od umowy, tą samą metodą, którą zapłaciłeś — chyba że ustalimy inaczej. Możemy wstrzymać zwrot do czasu otrzymania produktu."),
                new Suggestion("Zwroty i reklamacje", "Jak złożyć reklamację?",
                        "Reklamację zgłosisz na stronie zamówienia (Moje konto → Zamówienia) lub kontaktując się z nami. Opisz problem i, jeśli to możliwe, dołącz zdjęcia. Odpowiemy w ciągu 14 dni."),
                new Suggestion("Konto", "Jak założyć konto?",
                        "Kliknij „Moje konto”, a potem „Załóż konto”. Konto możesz też założyć po złożeniu zamówienia jako gość."),
                new Suggestion("Konto", "Nie pamiętam hasła — co zrobić?",
                        "Na stronie logowania kliknij „Nie pamiętasz hasła?” i podaj adres e-mail. Wyślemy link do ustawienia nowego hasła."),
                new Suggestion("Konto", "Jak zapisać się do newslettera lub z niego wypisać?",
                        "Zapiszesz się formularzem newslettera w sklepie — potwierdzisz zapis linkiem z e-maila. Wypisać się możesz w każdej chwili linkiem w stopce każdej wiadomości."));
    }

    // ------------------------------------------------------------------------------------------------ validation

    private static String topic(String v) {
        String t = v == null ? "" : v.strip();
        if (t.isEmpty()) throw new BusinessRuleException("TOPIC_REQUIRED", "Podaj temat pytania (np. Dostawa).");
        if (t.length() > 60) throw new BusinessRuleException("TOO_LONG", "Temat: najwyżej 60 znaków.");
        return t;
    }

    private static String question(String v) {
        String q = v == null ? "" : v.strip();
        if (q.length() < 3) throw new BusinessRuleException("QUESTION_REQUIRED", "Wpisz pytanie.");
        if (q.length() > 200) throw new BusinessRuleException("TOO_LONG", "Pytanie: najwyżej 200 znaków.");
        return q;
    }

    private static String answer(String v) {
        String a = v == null ? "" : v.strip();
        if (a.isEmpty()) throw new BusinessRuleException("ANSWER_REQUIRED", "Wpisz odpowiedź.");
        if (a.length() > 4000) throw new BusinessRuleException("TOO_LONG", "Odpowiedź: najwyżej 4000 znaków.");
        return a;
    }

    private static String optional(String v, int max, String label) {
        if (v == null || v.isBlank()) return null;
        String s = v.strip();
        if (s.length() > max) throw new BusinessRuleException("TOO_LONG", label + ": najwyżej " + max + " znaków.");
        return s;
    }
}
