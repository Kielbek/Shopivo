package pl.shopivo.stores;

import java.time.Duration;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import pl.shopivo.audit.AuditEntry;
import pl.shopivo.audit.AuditLog;
import pl.shopivo.shared.error.BusinessRuleException;
import pl.shopivo.shared.error.NotFoundException;
import pl.shopivo.shared.tenancy.LanguageContext;
import pl.shopivo.shared.tenancy.TenantContext;

/**
 * The languages a store sells in. Polish is the store's own language; an extra language is offered at /en/… with the
 * template's built-in translation and the merchant's translations of products, categories and phrases.
 */
@Service
public class StoreLanguages {

    /** Languages with a built-in translation of the templates (templates/_shared/locales). */
    public static final List<String> SUPPORTED = List.of("en", "de", "cs", "sk", "uk");
    /** Native names, for the language switch in the store. */
    public static final Map<String, String> NAMES = Map.of("pl", "Polski", "en", "English", "de", "Deutsch", "cs", "Čeština",
            "sk", "Slovenčina", "uk", "Українська");
    static final int MAX_PHRASES = 2000;

    /** A language the store added; a hidden one is seen only in the panel's preview. */
    public record Language(String code, String name, boolean published) {
    }

    /** extra: every added language (hidden ones too), in the store's order. */
    public record LanguageSettings(String main, List<Language> languages, List<String> extra, List<String> supported) {
    }

    public record Phrase(String source, String target) {
    }

    private final JdbcTemplate jdbc;
    private final AuditLog auditLog;
    /** Published extra languages of a store (the storefront's view). */
    private final com.github.benmanes.caffeine.cache.Cache<UUID, List<String>> offered =
            com.github.benmanes.caffeine.cache.Caffeine.newBuilder().expireAfterWrite(Duration.ofSeconds(30)).maximumSize(50_000).build();

    StoreLanguages(JdbcTemplate jdbc, AuditLog auditLog) {
        this.jdbc = jdbc;
        this.auditLog = auditLog;
    }

    public LanguageSettings settings() {
        List<Language> list = languages();
        return new LanguageSettings("pl", list, list.stream().map(Language::code).toList(), SUPPORTED);
    }

    private List<Language> languages() {
        return jdbc.query("select language, published from store_languages where tenant_id = ? order by position, language",
                (rs, i) -> new Language(rs.getString(1), NAMES.getOrDefault(rs.getString(1), rs.getString(1)), rs.getBoolean(2)),
                TenantContext.requireTenantId());
    }

    /** Every extra language of the current store (hidden ones too), in the order the store lists them. */
    public List<String> extra() {
        return languages().stream().map(Language::code).toList();
    }

    private List<String> published() {
        return languages().stream().filter(Language::published).map(Language::code).toList();
    }

    /** Languages the storefront offers, Polish first: the published ones, in a preview also the hidden ones. */
    public List<String> offered(boolean preview) {
        List<String> out = new ArrayList<>();
        out.add("pl");
        out.addAll(preview ? extra() : published());
        return out;
    }

    /** The customer's language of this request: an extra language, or "pl". */
    public String current() {
        return LanguageContext.current().orElse("pl");
    }

    /** Adds a language, hidden until the merchant publishes it. */
    @Transactional
    public LanguageSettings add(String language) {
        UUID tenant = TenantContext.requireTenantId();
        String code = normalize(language);
        requireSupported(code);
        Integer next = jdbc.queryForObject("select coalesce(max(position) + 1, 0) from store_languages where tenant_id = ?", Integer.class, tenant);
        int inserted = jdbc.update("insert into store_languages (tenant_id, language, position, published) values (?, ?, ?, false)"
                + " on conflict (tenant_id, language) do nothing", tenant, code, next);
        if (inserted == 0) throw new BusinessRuleException("LANGUAGE_EXISTS", "Ten język jest już dodany.");
        auditLog.record(AuditEntry.tenant("store.language_added", tenant, "store", tenant).with(Map.of("language", code)));
        return settings();
    }

    /** Shows the language to customers (published) or hides it again. */
    @Transactional
    public LanguageSettings publish(String language, boolean published) {
        UUID tenant = TenantContext.requireTenantId();
        String code = normalize(language);
        int n = jdbc.update("update store_languages set published = ? where tenant_id = ? and language = ? and published <> ?",
                published, tenant, code, published);
        if (n == 0 && !extra().contains(code)) throw new NotFoundException("Sklep nie ma tego języka.");
        invalidateAfterCommit(tenant);
        if (n > 0) {
            auditLog.record(AuditEntry.tenant(published ? "store.language_published" : "store.language_hidden", tenant, "store", tenant)
                    .with(Map.of("language", code)));
        }
        return settings();
    }

    /**
     * Removes a language from the store. Its translations stay saved: adding the language again brings them back.
     */
    @Transactional
    public LanguageSettings remove(String language) {
        UUID tenant = TenantContext.requireTenantId();
        String code = normalize(language);
        if (jdbc.update("delete from store_languages where tenant_id = ? and language = ?", tenant, code) == 0) {
            throw new NotFoundException("Sklep nie ma tego języka.");
        }
        invalidateAfterCommit(tenant);
        auditLog.record(AuditEntry.tenant("store.language_removed", tenant, "store", tenant).with(Map.of("language", code)));
        return settings();
    }

    // A concurrent storefront request must not repopulate the cache with pre-commit visibility.
    private void invalidateAfterCommit(UUID tenant) {
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCommit() {
                offered.invalidate(tenant);
            }
        });
    }

    private static String normalize(String language) {
        return language == null ? "" : language.strip().toLowerCase(Locale.ROOT);
    }

    /** Binds the requested language when the store offers it; anything else means Polish. */
    public void bindRequested(UUID tenant, String requested, boolean preview) {
        LanguageContext.clear();
        if (requested == null || requested.isBlank()) return;
        String code = normalize(requested);
        if ("pl".equals(code)) return;
        List<String> extras = preview ? TenantContext.callInTenant(tenant, this::extra)
                : offered.get(tenant, id -> TenantContext.callInTenant(id, this::published));
        if (extras.contains(code)) LanguageContext.bind(code);
    }

    public List<Phrase> phrases(String language) {
        requireSupported(language);
        return jdbc.query("select source, target from store_text_translations where tenant_id = ? and language = ? order by lower(source), source",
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
    public List<Phrase> savePhrases(String language, List<Phrase> phrases, List<Phrase> original) {
        requireSupported(language);
        UUID tenant = TenantContext.requireTenantId();
        Map<String, String> clean = new LinkedHashMap<>();
        if (phrases == null) throw new BusinessRuleException("PHRASES_REQUIRED", "Prześlij listę tłumaczeń.");
        if (phrases.size() > MAX_PHRASES) throw new BusinessRuleException("TOO_MANY_PHRASES", "Najwyżej " + MAX_PHRASES + " tłumaczeń tekstów na język.");
        for (Phrase p : phrases) {
            if (p == null) throw new BusinessRuleException("PHRASE_INCOMPLETE", "Brak tekstu w wierszu.");
            String source = p.source() == null ? "" : p.source().replaceAll("(?U)\\s+", " ").strip();
            String target = p.target() == null ? "" : p.target().strip();
            if (source.isEmpty() && target.isEmpty()) continue;
            if (source.isEmpty() || target.isEmpty()) throw new BusinessRuleException("PHRASE_INCOMPLETE", "Uzupełnij tekst i jego tłumaczenie albo usuń wiersz.");
            if (source.length() > 500 || target.length() > 1000) throw new BusinessRuleException("PHRASE_TOO_LONG", "Tekst może mieć najwyżej 500 znaków, tłumaczenie 1000.");
            if (clean.putIfAbsent(source, target) != null) {
                throw new BusinessRuleException("PHRASE_DUPLICATE", "Ten sam polski tekst występuje w kilku wierszach.");
            }
        }
        // Serialize replacements per tenant and language, including the first save of an empty dictionary.
        if (jdbc.queryForList("select language from store_languages where tenant_id = ? and language = ? for update",
                String.class, tenant, language).isEmpty()) {
            throw new NotFoundException("Sklep nie ma tego języka.");
        }
        List<Phrase> current = phrases(language);
        if (original != null && !original.equals(current)) {
            throw new BusinessRuleException("PHRASES_CHANGED", "Teksty zmieniono w innej sesji. Skopiuj swoje zmiany i wczytaj aktualną wersję.");
        }
        List<Object[]> removed = new ArrayList<>();
        for (Phrase old : current) {
            if (!clean.containsKey(old.source())) removed.add(new Object[]{tenant, language, old.source()});
            else if (old.target().equals(clean.get(old.source()))) clean.remove(old.source());
        }
        if (!removed.isEmpty()) {
            jdbc.batchUpdate("delete from store_text_translations where tenant_id = ? and language = ? and source = ?", removed);
        }
        if (!clean.isEmpty()) {
            List<Object[]> changed = new ArrayList<>();
            clean.forEach((source, target) -> changed.add(new Object[]{tenant, language, source, target}));
            jdbc.batchUpdate("insert into store_text_translations (tenant_id, language, source, target) values (?, ?, ?, ?)"
                    + " on conflict (tenant_id, language, source) do update set target = excluded.target, updated_at = now()", changed);
        }
        List<Phrase> result = phrases(language);
        auditLog.record(AuditEntry.tenant("store.phrases_updated", tenant, "store", tenant).with(Map.of("language", language, "count", result.size())));
        return result;
    }

    private static void requireSupported(String language) {
        if (!SUPPORTED.contains(language)) throw new BusinessRuleException("LANGUAGE_NOT_SUPPORTED", "Ten język nie jest jeszcze dostępny.");
    }
}
