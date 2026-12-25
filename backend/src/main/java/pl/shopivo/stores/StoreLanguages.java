package pl.shopivo.stores;

import java.time.Duration;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pl.shopivo.audit.AuditEntry;
import pl.shopivo.audit.AuditLog;
import pl.shopivo.shared.error.BusinessRuleException;
import pl.shopivo.shared.tenancy.LanguageContext;
import pl.shopivo.shared.tenancy.TenantContext;

/**
 * The languages a store sells in. Polish is the store's own language; an extra language is offered at /en/… with the
 * template's built-in translation and the merchant's translations of products, categories and phrases.
 */
@Service
public class StoreLanguages {

    /** Languages with a built-in translation of the templates (templates/_shared/locales). */
    public static final List<String> SUPPORTED = List.of("en");
    /** Native names, for the language switch in the store. */
    public static final Map<String, String> NAMES = Map.of("pl", "Polski", "en", "English", "de", "Deutsch", "cs", "Čeština",
            "sk", "Slovenčina", "uk", "Українська");
    static final int MAX_PHRASES = 2000;

    public record LanguageSettings(String main, List<String> extra, List<String> supported) {
    }

    public record Phrase(String source, String target) {
    }

    private final JdbcTemplate jdbc;
    private final AuditLog auditLog;
    private final com.github.benmanes.caffeine.cache.Cache<UUID, List<String>> offered =
            com.github.benmanes.caffeine.cache.Caffeine.newBuilder().expireAfterWrite(Duration.ofSeconds(30)).maximumSize(50_000).build();

    StoreLanguages(JdbcTemplate jdbc, AuditLog auditLog) {
        this.jdbc = jdbc;
        this.auditLog = auditLog;
    }

    public LanguageSettings settings() {
        return new LanguageSettings("pl", extra(), SUPPORTED);
    }

    /** Extra languages of the current store, in the order the store lists them. */
    public List<String> extra() {
        return jdbc.queryForList("select language from store_languages where tenant_id = ? order by position, language", String.class,
                TenantContext.requireTenantId());
    }

    /** Languages the storefront offers: Polish first. */
    public List<String> offered() {
        List<String> out = new ArrayList<>();
        out.add("pl");
        out.addAll(extra());
        return out;
    }

    /** The customer's language of this request: an extra language, or "pl". */
    public String current() {
        return LanguageContext.current().orElse("pl");
    }

    @Transactional
    public LanguageSettings update(List<String> languages) {
        UUID tenant = TenantContext.requireTenantId();
        LinkedHashSet<String> wanted = new LinkedHashSet<>();
        for (String l : languages == null ? List.<String>of() : languages) {
            String code = l == null ? "" : l.strip().toLowerCase(Locale.ROOT);
            if (!SUPPORTED.contains(code)) throw new BusinessRuleException("LANGUAGE_NOT_SUPPORTED", "Ten język nie jest jeszcze dostępny: " + l + ".");
            wanted.add(code);
        }
        List<String> before = extra();
        jdbc.update("delete from store_languages where tenant_id = ?", tenant);
        int position = 0;
        for (String code : wanted) {
            jdbc.update("insert into store_languages (tenant_id, language, position) values (?, ?, ?)", tenant, code, position++);
        }
        offered.invalidate(tenant);
        if (!before.equals(List.copyOf(wanted))) {
            auditLog.record(AuditEntry.tenant("store.languages_updated", tenant, "store", tenant).with(Map.of("languages", List.copyOf(wanted))));
        }
        return settings();
    }

    /** Binds the requested language when the store offers it; anything else means Polish. */
    public void bindRequested(UUID tenant, String requested) {
        LanguageContext.clear();
        if (requested == null || requested.isBlank()) return;
        String code = requested.strip().toLowerCase(Locale.ROOT);
        if ("pl".equals(code)) return;
        List<String> extras = offered.get(tenant, id -> TenantContext.callInTenant(id, this::extra));
        if (extras.contains(code)) LanguageContext.bind(code);
    }

    public List<Phrase> phrases(String language) {
        requireExtraOrSupported(language);
        return jdbc.query("select source, target from store_text_translations where tenant_id = ? and language = ? order by lower(source)",
                (rs, i) -> new Phrase(rs.getString(1), rs.getString(2)), TenantContext.requireTenantId(), language);
    }

    /** The merchant's phrases for the language of this request (empty for Polish). */
    public Map<String, String> currentPhrases() {
        String language = LanguageContext.current().orElse(null);
        if (language == null) return Map.of();
        Map<String, String> out = new LinkedHashMap<>();
        jdbc.query("select source, target from store_text_translations where tenant_id = ? and language = ?",
                rs -> {
                    out.put(rs.getString(1), rs.getString(2));
                }, TenantContext.requireTenantId(), language);
        return out;
    }

    /** Replaces all phrases of a language. */
    @Transactional
    public List<Phrase> savePhrases(String language, List<Phrase> phrases) {
        requireExtraOrSupported(language);
        UUID tenant = TenantContext.requireTenantId();
        Map<String, String> clean = new LinkedHashMap<>();
        for (Phrase p : phrases == null ? List.<Phrase>of() : phrases) {
            String source = p == null || p.source() == null ? "" : p.source().strip().replaceAll("\\s+", " ");
            String target = p == null || p.target() == null ? "" : p.target().strip();
            if (source.isEmpty() && target.isEmpty()) continue;
            if (source.isEmpty() || target.isEmpty()) throw new BusinessRuleException("PHRASE_INCOMPLETE", "Uzupełnij tekst i jego tłumaczenie albo usuń wiersz.");
            if (source.length() > 500 || target.length() > 1000) throw new BusinessRuleException("PHRASE_TOO_LONG", "Tekst może mieć najwyżej 500 znaków, tłumaczenie 1000.");
            clean.put(source, target);
        }
        if (clean.size() > MAX_PHRASES) throw new BusinessRuleException("TOO_MANY_PHRASES", "Najwyżej " + MAX_PHRASES + " tłumaczeń tekstów na język.");
        jdbc.update("delete from store_text_translations where tenant_id = ? and language = ?", tenant, language);
        clean.forEach((s, t) -> jdbc.update("insert into store_text_translations (tenant_id, language, source, target) values (?, ?, ?, ?)",
                tenant, language, s, t));
        auditLog.record(AuditEntry.tenant("store.phrases_updated", tenant, "store", tenant).with(Map.of("language", language, "count", clean.size())));
        return phrases(language);
    }

    private static void requireExtraOrSupported(String language) {
        if (!SUPPORTED.contains(language)) throw new BusinessRuleException("LANGUAGE_NOT_SUPPORTED", "Ten język nie jest jeszcze dostępny.");
    }
}
