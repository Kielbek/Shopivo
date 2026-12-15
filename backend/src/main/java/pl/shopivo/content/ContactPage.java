package pl.shopivo.content;

import java.time.LocalTime;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import java.util.regex.Pattern;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pl.shopivo.audit.AuditEntry;
import pl.shopivo.audit.AuditLog;
import pl.shopivo.shared.error.BusinessRuleException;
import pl.shopivo.shared.tenancy.TenantContext;
import pl.shopivo.stores.StoreSettingsView;
import pl.shopivo.stores.Stores;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

/**
 * The store's contact page (/kontakt): customer service's e-mail addresses and phone numbers (each with a label, e.g.
 * „Obsługa klienta”, „Sprzedaż hurtowa”), its opening hours, an intro and whether the contact form is shown. Until the
 * merchant saves it, the page is built from the store's settings (order e-mail and phone), so it is never empty.
 * A consumer must be able to reach an online shop by e-mail (ustawa o prawach konsumenta, art. 12), so one is required.
 */
@Service
public class ContactPage {

    public enum ChannelType { EMAIL, PHONE }

    public record Channel(ChannelType type, String label, String value, String note) {
    }

    /** One day of the week (1 = Monday … 7 = Sunday). */
    public record Day(int day, boolean open, String from, String to) {
    }

    public record View(boolean formEnabled, String title, String intro, List<Channel> channels, List<Day> hours, String hoursNote,
                       String responseTime, boolean showAddress, boolean saved) {
    }

    /** What the panel saves: missing switches mean on. */
    public record Input(Boolean formEnabled, String title, String intro, List<Channel> channels, List<Day> hours, String hoursNote,
                        String responseTime, Boolean showAddress) {
    }

    /** Opening hours as the store shows them: consecutive days with the same hours in one line („Pon–Pt”, „9:00–17:00”). */
    public record HoursLine(String days, String hours, boolean open) {
    }

    /** schema.org OpeningHoursSpecification of one group of days. */
    public record OpeningSpec(List<String> days, String opens, String closes) {
    }

    public record PublicView(String title, String intro, boolean formEnabled, List<Channel> channels, List<HoursLine> hours,
                             List<OpeningSpec> openingSpec, String hoursNote, String responseTime, String company, String address) {
    }

    static final int MAX_CHANNELS = 10;
    private static final Pattern EMAIL = Pattern.compile("^[^\\s@]+@[^\\s@]+\\.[^\\s@]{2,}$");
    private static final Pattern PHONE = Pattern.compile("^\\+?[0-9 ()-]{6,25}$");
    private static final String[] SHORT = {"Pon", "Wt", "Śr", "Czw", "Pt", "Sob", "Nd"};
    private static final String[] SCHEMA = {"Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"};

    private final JdbcTemplate jdbc;
    private final AuditLog auditLog;
    private final Stores stores;
    private final JsonMapper json;

    ContactPage(JdbcTemplate jdbc, AuditLog auditLog, Stores stores, JsonMapper json) {
        this.jdbc = jdbc;
        this.auditLog = auditLog;
        this.stores = stores;
        this.json = json;
    }

    @Transactional(readOnly = true)
    public View current() {
        return jdbc.query("""
                        select form_enabled, title, intro, channels::text, hours::text, hours_note, response_time, show_address
                        from contact_settings where tenant_id = ?""",
                (rs, i) -> new View(rs.getBoolean(1), rs.getString(2), rs.getString(3),
                        json.readValue(rs.getString(4), new TypeReference<List<Channel>>() { }),
                        json.readValue(rs.getString(5), new TypeReference<List<Day>>() { }),
                        rs.getString(6), rs.getString(7), rs.getBoolean(8), true),
                TenantContext.requireTenantId()).stream().findFirst().orElseGet(this::defaults);
    }

    /** Before the first save: the store's own order e-mail and phone, the form on, no hours (they are the merchant's to give). */
    private View defaults() {
        StoreSettingsView s = stores.currentSettings();
        List<Channel> channels = new ArrayList<>();
        if (s.orderEmail() != null && !s.orderEmail().isBlank()) channels.add(new Channel(ChannelType.EMAIL, "Obsługa klienta", s.orderEmail().strip(), null));
        if (s.phone() != null && !s.phone().isBlank()) channels.add(new Channel(ChannelType.PHONE, "Obsługa klienta", s.phone().strip(), null));
        return new View(true, null, null, channels, List.of(), null, null, true, false);
    }

    @Transactional
    public View save(Input in) {
        boolean form = in.formEnabled() == null || in.formEnabled();
        boolean showAddress = in.showAddress() == null || in.showAddress();
        UUID tenant = TenantContext.requireTenantId();
        List<Channel> channels = channels(in.channels());
        List<Day> hours = hours(in.hours());
        String title = text(in.title(), 80, "Tytuł strony");
        String intro = text(in.intro(), 1000, "Wstęp");
        String hoursNote = text(in.hoursNote(), 300, "Uwagi do godzin");
        String responseTime = text(in.responseTime(), 120, "Czas odpowiedzi");
        jdbc.update("""
                insert into contact_settings (tenant_id, form_enabled, title, intro, channels, hours, hours_note, response_time, show_address)
                values (?, ?, ?, ?, ?::jsonb, ?::jsonb, ?, ?, ?)
                on conflict (tenant_id) do update set form_enabled = excluded.form_enabled, title = excluded.title, intro = excluded.intro,
                    channels = excluded.channels, hours = excluded.hours, hours_note = excluded.hours_note,
                    response_time = excluded.response_time, show_address = excluded.show_address, updated_at = now()
                """, tenant, form, title, intro, json.writeValueAsString(channels), json.writeValueAsString(hours),
                hoursNote, responseTime, showAddress);
        auditLog.record(AuditEntry.tenant("content.contact.updated", tenant, "contact_settings", null)
                .with(Map.of("channels", channels.size(), "form", form)));
        return current();
    }

    /** The page as the store shows it. */
    @Transactional(readOnly = true)
    public PublicView published() {
        View v = current();
        StoreSettingsView s = stores.currentSettings();
        String address = null;
        String company = null;
        if (v.showAddress()) {
            String street = join(", ", s.addressLine1(), s.addressLine2());
            String city = join(" ", s.postalCode(), s.city());
            address = join(", ", street, city);
            company = blank(s.legalCompanyName()) ? null : s.legalCompanyName().strip();
        }
        return publicView(v.title() == null ? "Kontakt" : v.title(), v.intro(), v.formEnabled(), v.channels(), v.hours(), v.hoursNote(),
                v.responseTime(), company, blank(address) ? null : address);
    }

    /** The template preview's contact page: an example, marked as such by its reserved example.com address. */
    public static PublicView demo() {
        List<Day> hours = new ArrayList<>();
        for (int d = 1; d <= 7; d++) hours.add(d <= 5 ? new Day(d, true, "09:00", "17:00") : new Day(d, false, null, null));
        return publicView("Kontakt", "Masz pytanie o produkt, zamówienie albo zwrot? Napisz lub zadzwoń — chętnie pomożemy.", true,
                List.of(new Channel(ChannelType.EMAIL, "Obsługa klienta", "sklep@example.com", null)), hours,
                "Wiadomości z weekendu odczytujemy w poniedziałek.", null, null, null);
    }

    private static PublicView publicView(String title, String intro, boolean form, List<Channel> channels, List<Day> hours, String hoursNote,
                                         String responseTime, String company, String address) {
        List<HoursLine> lines = new ArrayList<>();
        List<OpeningSpec> specs = new ArrayList<>();
        int i = 0;
        while (i < hours.size()) {
            Day first = hours.get(i);
            int j = i;
            while (j + 1 < hours.size() && same(hours.get(j + 1), first) && hours.get(j + 1).day() == hours.get(j).day() + 1) j++;
            Day last = hours.get(j);
            String days = first.day() == last.day() ? SHORT[first.day() - 1] : SHORT[first.day() - 1] + "–" + SHORT[last.day() - 1];
            lines.add(new HoursLine(days, first.open() ? clock(first.from()) + "–" + clock(first.to()) : "nieczynne", first.open()));
            if (first.open()) {
                List<String> names = new ArrayList<>();
                for (int d = first.day(); d <= last.day(); d++) names.add(SCHEMA[d - 1]);
                specs.add(new OpeningSpec(names, first.from(), first.to()));
            }
            i = j + 1;
        }
        return new PublicView(title, intro, form, channels, lines, specs, hoursNote, responseTime, company, address);
    }

    private static boolean same(Day a, Day b) {
        return a.open() == b.open() && (!a.open() || (Objects.equals(a.from(), b.from()) && Objects.equals(a.to(), b.to())));
    }

    /** 09:00 → 9:00 */
    private static String clock(String hhmm) {
        return hhmm.startsWith("0") ? hhmm.substring(1) : hhmm;
    }

    // ------------------------------------------------------------------------------------------------ validation

    private static List<Channel> channels(List<Channel> in) {
        List<Channel> out = new ArrayList<>();
        var seen = new HashSet<String>();
        for (Channel c : in == null ? List.<Channel>of() : in) {
            if (c == null || c.type() == null) throw new BusinessRuleException("CHANNEL_INVALID", "Wybierz rodzaj kontaktu: e-mail albo telefon.");
            String value = c.value() == null ? "" : c.value().strip();
            if (value.isEmpty()) continue;
            if (c.type() == ChannelType.EMAIL && (value.length() > 254 || !EMAIL.matcher(value).matches())) {
                throw new BusinessRuleException("EMAIL_INVALID", "„" + value + "” nie wygląda na adres e-mail.");
            }
            if (c.type() == ChannelType.PHONE && (!PHONE.matcher(value).matches() || value.replaceAll("\\D", "").length() < 6)) {
                throw new BusinessRuleException("PHONE_INVALID", "„" + value + "” nie wygląda na numer telefonu.");
            }
            if (!seen.add(c.type() + ":" + value.toLowerCase(java.util.Locale.ROOT))) continue;
            out.add(new Channel(c.type(), text(c.label(), 60, "Opis kontaktu"), value, text(c.note(), 120, "Dopisek")));
        }
        if (out.size() > MAX_CHANNELS) throw new BusinessRuleException("TOO_MANY_CHANNELS", "Podaj najwyżej " + MAX_CHANNELS + " kontaktów.");
        if (out.stream().noneMatch(c -> c.type() == ChannelType.EMAIL)) {
            throw new BusinessRuleException("EMAIL_REQUIRED", "Podaj co najmniej jeden adres e-mail — sklep internetowy musi go udostępniać klientom.");
        }
        return out;
    }

    /** Either no hours at all or all seven days, each closed or open from–to. */
    private static List<Day> hours(List<Day> in) {
        if (in == null || in.isEmpty()) return List.of();
        if (in.size() != 7) throw new BusinessRuleException("HOURS_INVALID", "Godziny obsługi podaj dla wszystkich dni tygodnia.");
        List<Day> out = new ArrayList<>();
        var days = new HashSet<Integer>();
        for (Day d : in) {
            if (d == null || d.day() < 1 || d.day() > 7 || !days.add(d.day())) throw new BusinessRuleException("HOURS_INVALID", "Nieprawidłowe dni tygodnia.");
            if (!d.open()) {
                out.add(new Day(d.day(), false, null, null));
                continue;
            }
            try {
                LocalTime from = LocalTime.parse(d.from()), to = LocalTime.parse(d.to());
                if (!from.isBefore(to)) throw new BusinessRuleException("HOURS_INVALID", SHORT[d.day() - 1] + ": godzina zamknięcia musi być po godzinie otwarcia.");
                out.add(new Day(d.day(), true, from.toString(), to.toString()));
            } catch (DateTimeParseException | NullPointerException e) {
                throw new BusinessRuleException("HOURS_INVALID", SHORT[d.day() - 1] + ": podaj godziny w formacie 09:00.");
            }
        }
        out.sort((a, b) -> Integer.compare(a.day(), b.day()));
        return out;
    }

    private static String text(String s, int max, String label) {
        if (s == null || s.isBlank()) return null;
        String t = s.strip();
        if (t.length() > max) throw new BusinessRuleException("TOO_LONG", label + ": najwyżej " + max + " znaków.");
        return t;
    }

    private static boolean blank(String s) {
        return s == null || s.isBlank();
    }

    private static String join(String sep, String... parts) {
        List<String> kept = new ArrayList<>();
        for (String p : parts) if (!blank(p)) kept.add(p.strip());
        return String.join(sep, kept);
    }
}
