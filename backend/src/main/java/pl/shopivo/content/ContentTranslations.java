package pl.shopivo.content;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pl.shopivo.audit.AuditEntry;
import pl.shopivo.audit.AuditLog;
import pl.shopivo.shared.error.BusinessRuleException;
import pl.shopivo.shared.error.NotFoundException;
import pl.shopivo.shared.tenancy.TenantContext;
import pl.shopivo.stores.StoreLanguages;

/**
 * The merchant's translations of pages (legal documents included), blog posts, FAQ questions and blog categories into
 * the store's extra languages. The address stays the same; an empty field falls back to the Polish text in the store
 * (shop_content_entries, shop_faq_items, shop_blog_categories). Short texts that are not content of their own (menu
 * items, the contact and FAQ headings) are translated as the merchant's phrases; {@link #phraseSuggestions} lists the
 * ones still missing.
 */
@Service
public class ContentTranslations {

    public record EntryText(String title, String excerpt, String body, String seoTitle, String seoDescription) {
        static final EntryText EMPTY = new EntryText(null, null, null, null, null);
    }

    /** A page or post on a language's list; translatedTitle null = not translated yet. */
    public record EntryRow(UUID id, ContentKind kind, LegalKey systemKey, String title, String status, String translatedTitle,
                           boolean translatedBody) {
    }

    public record FaqText(UUID id, String topic, String question, String answer, String translatedTopic, String translatedQuestion,
                          String translatedAnswer) {
    }

    public record FaqUpdate(UUID id, String topic, String question, String answer) {
    }

    public record BlogCategoryText(UUID id, String polishName, String name) {
    }

    public record BlogCategoryUpdate(UUID id, String name) {
    }

    /** A page or post counts once its title is translated; a question once its question is. */
    public record Progress(String language, int pages, int pagesTranslated, int posts, int postsTranslated, int faq, int faqTranslated) {
    }

    private final JdbcTemplate jdbc;
    private final AuditLog auditLog;
    private final Navigation navigation;
    private final ContactPage contactPage;
    private final Faq faq;

    ContentTranslations(JdbcTemplate jdbc, AuditLog auditLog, Navigation navigation, ContactPage contactPage, Faq faq) {
        this.jdbc = jdbc;
        this.auditLog = auditLog;
        this.navigation = navigation;
        this.contactPage = contactPage;
        this.faq = faq;
    }

    // ------------------------------------------------------------------------------------------------ pages and posts

    /** Translations of a page or post: language → texts, for every supported language (empty when none yet). */
    @Transactional(readOnly = true)
    public Map<String, EntryText> entry(UUID entryId) {
        UUID tenant = TenantContext.requireTenantId();
        requireEntry(tenant, entryId);
        Map<String, EntryText> out = new LinkedHashMap<>();
        StoreLanguages.SUPPORTED.forEach(l -> out.put(l, EntryText.EMPTY));
        jdbc.query("select language, title, excerpt, body, seo_title, seo_description from content_translations where tenant_id = ? and entry_id = ?",
                rs -> {
                    if (out.containsKey(rs.getString(1))) {
                        out.put(rs.getString(1), new EntryText(rs.getString(2), rs.getString(3), rs.getString(4), rs.getString(5), rs.getString(6)));
                    }
                }, tenant, entryId);
        return out;
    }

    @Transactional
    public Map<String, EntryText> saveEntry(UUID entryId, Map<String, EntryText> body) {
        UUID tenant = TenantContext.requireTenantId();
        String kind = requireEntry(tenant, entryId);
        for (var e : (body == null ? Map.<String, EntryText>of() : body).entrySet()) {
            String language = e.getKey();
            requireLanguage(language);
            EntryText t = e.getValue() == null ? EntryText.EMPTY : e.getValue();
            String title = clean(t.title(), 200, "Tytuł");
            String excerpt = clean(t.excerpt(), 300, "Zajawka");
            String text = clean(t.body(), 100_000, "Treść");
            String seoTitle = clean(t.seoTitle(), 200, "Tytuł SEO");
            String seoDescription = clean(t.seoDescription(), 320, "Opis SEO");
            if (title == null && (excerpt != null || text != null || seoTitle != null || seoDescription != null)) {
                // The store switches to the translation by its title: without it the rest would never show
                throw new BusinessRuleException("TRANSLATION_TITLE_REQUIRED", "Wpisz tytuł tłumaczenia — bez niego sklep pokaże wersję polską.");
            }
            if (title == null) {
                jdbc.update("delete from content_translations where tenant_id = ? and entry_id = ? and language = ?", tenant, entryId, language);
            } else {
                jdbc.update("""
                        insert into content_translations (entry_id, tenant_id, language, title, excerpt, body, seo_title, seo_description)
                        values (?, ?, ?, ?, ?, ?, ?, ?)
                        on conflict (entry_id, language) do update set title = excluded.title, excerpt = excluded.excerpt, body = excluded.body,
                            seo_title = excluded.seo_title, seo_description = excluded.seo_description, updated_at = now()""",
                        entryId, tenant, language, title, excerpt, text, seoTitle, seoDescription);
            }
        }
        auditLog.record(AuditEntry.tenant("content.translations_updated", tenant, "PAGE".equals(kind) ? "page" : "post", entryId));
        return entry(entryId);
    }

    /** Pages (legal documents first) and posts with their translation in a language, untranslated first. */
    @Transactional(readOnly = true)
    public List<EntryRow> entries(String language) {
        requireLanguage(language);
        return jdbc.query("""
                select e.id, e.kind, e.system_key, e.title, e.status, t.title as t_title, t.body is not null as t_body
                from content_entries e left join content_translations t on t.entry_id = e.id and t.language = ?
                where e.tenant_id = ?
                order by e.kind, (e.system_key is null), (t.title is null) desc, lower(e.title), e.id
                limit 1000""",
                (rs, i) -> new EntryRow(rs.getObject("id", UUID.class), ContentKind.valueOf(rs.getString("kind")),
                        rs.getString("system_key") == null ? null : LegalKey.valueOf(rs.getString("system_key")), rs.getString("title"),
                        rs.getString("status"), rs.getString("t_title"), rs.getBoolean("t_body")),
                language, TenantContext.requireTenantId());
    }

    // ------------------------------------------------------------------------------------------------ FAQ

    @Transactional(readOnly = true)
    public List<FaqText> faq(String language) {
        requireLanguage(language);
        return jdbc.query("""
                select f.id, f.topic, f.question, f.answer, t.topic as t_topic, t.question as t_question, t.answer as t_answer
                from faq_items f left join faq_item_translations t on t.item_id = f.id and t.language = ?
                where f.tenant_id = ? order by f.position, f.created_at""",
                (rs, i) -> new FaqText(rs.getObject("id", UUID.class), rs.getString("topic"), rs.getString("question"), rs.getString("answer"),
                        rs.getString("t_topic"), rs.getString("t_question"), rs.getString("t_answer")),
                language, TenantContext.requireTenantId());
    }

    @Transactional
    public List<FaqText> saveFaq(String language, List<FaqUpdate> updates) {
        requireLanguage(language);
        UUID tenant = TenantContext.requireTenantId();
        for (FaqUpdate u : updates == null ? List.<FaqUpdate>of() : updates) {
            if (u == null || u.id() == null) continue;
            Integer found = jdbc.queryForObject("select count(*) from faq_items where tenant_id = ? and id = ?", Integer.class, tenant, u.id());
            if (found == null || found == 0) throw new NotFoundException("Nie znaleziono pytania.");
            String topic = clean(u.topic(), 60, "Temat");
            String question = clean(u.question(), 200, "Pytanie");
            String answer = clean(u.answer(), 4000, "Odpowiedź");
            if (question == null && answer == null && topic == null) {
                jdbc.update("delete from faq_item_translations where tenant_id = ? and item_id = ? and language = ?", tenant, u.id(), language);
            } else {
                jdbc.update("""
                        insert into faq_item_translations (item_id, tenant_id, language, topic, question, answer) values (?, ?, ?, ?, ?, ?)
                        on conflict (item_id, language) do update set topic = excluded.topic, question = excluded.question,
                            answer = excluded.answer, updated_at = now()""",
                        u.id(), tenant, language, topic, question, answer);
            }
        }
        auditLog.record(AuditEntry.tenant("content.faq.translations_updated", tenant, "store", tenant).with(Map.of("language", language)));
        return faq(language);
    }

    // ------------------------------------------------------------------------------------------------ blog categories

    @Transactional(readOnly = true)
    public List<BlogCategoryText> blogCategories(String language) {
        requireLanguage(language);
        return jdbc.query("""
                select c.id, c.name, t.name as t_name from blog_categories c
                left join blog_category_translations t on t.category_id = c.id and t.language = ?
                where c.tenant_id = ? order by c.position, c.name""",
                (rs, i) -> new BlogCategoryText(rs.getObject("id", UUID.class), rs.getString("name"), rs.getString("t_name")),
                language, TenantContext.requireTenantId());
    }

    @Transactional
    public List<BlogCategoryText> saveBlogCategories(String language, List<BlogCategoryUpdate> updates) {
        requireLanguage(language);
        UUID tenant = TenantContext.requireTenantId();
        for (BlogCategoryUpdate u : updates == null ? List.<BlogCategoryUpdate>of() : updates) {
            if (u == null || u.id() == null) continue;
            Integer found = jdbc.queryForObject("select count(*) from blog_categories where tenant_id = ? and id = ?", Integer.class, tenant, u.id());
            if (found == null || found == 0) throw new NotFoundException("Nie znaleziono kategorii bloga.");
            String name = clean(u.name(), 60, "Nazwa");
            if (name == null) {
                jdbc.update("delete from blog_category_translations where tenant_id = ? and category_id = ? and language = ?", tenant, u.id(), language);
            } else {
                jdbc.update("""
                        insert into blog_category_translations (category_id, tenant_id, language, name) values (?, ?, ?, ?)
                        on conflict (category_id, language) do update set name = excluded.name, updated_at = now()""",
                        u.id(), tenant, language, name);
            }
        }
        auditLog.record(AuditEntry.tenant("content.blog_categories.translations_updated", tenant, "store", tenant).with(Map.of("language", language)));
        return blogCategories(language);
    }

    // ------------------------------------------------------------------------------------------------ progress, phrases

    @Transactional(readOnly = true)
    public Progress progress(String language) {
        requireLanguage(language);
        UUID tenant = TenantContext.requireTenantId();
        return jdbc.queryForObject("""
                select count(*) filter (where e.kind = 'PAGE'), count(t.title) filter (where e.kind = 'PAGE'),
                       count(*) filter (where e.kind = 'POST'), count(t.title) filter (where e.kind = 'POST'),
                       (select count(*) from faq_items f where f.tenant_id = ?),
                       (select count(*) from faq_items f join faq_item_translations ft on ft.item_id = f.id and ft.language = ?
                         where f.tenant_id = ? and ft.question is not null)
                from content_entries e left join content_translations t on t.entry_id = e.id and t.language = ?
                where e.tenant_id = ?""",
                (rs, i) -> new Progress(language, rs.getInt(1), rs.getInt(2), rs.getInt(3), rs.getInt(4), rs.getInt(5), rs.getInt(6)),
                tenant, language, tenant, language, tenant);
    }

    /**
     * The store's own short texts that are shown in the store but have no translation in this language yet: menu items,
     * the contact page's heading, introduction, contact labels and notes, the FAQ heading and introduction.
     */
    @Transactional(readOnly = true)
    public List<String> phraseSuggestions(String language) {
        requireLanguage(language);
        Set<String> texts = new LinkedHashSet<>();
        navigation.menu().forEach(i -> add(texts, i.label()));
        ContactPage.View contact = contactPage.current();
        if (contact.saved()) {
            add(texts, contact.title());
            add(texts, contact.intro());
            add(texts, contact.hoursNote());
            add(texts, contact.responseTime());
            for (ContactPage.Channel c : contact.channels() == null ? List.<ContactPage.Channel>of() : contact.channels()) {
                add(texts, c.label());
                add(texts, c.note());
            }
        }
        Faq.Settings settings = faq.settings();
        if (settings.enabled()) {
            add(texts, settings.title());
            add(texts, settings.intro());
        }
        if (texts.isEmpty()) return List.of();
        Set<String> done = new java.util.HashSet<>(jdbc.queryForList(
                "select source from store_text_translations where tenant_id = ? and language = ?", String.class,
                TenantContext.requireTenantId(), language));
        List<String> out = new ArrayList<>();
        for (String t : texts) if (!done.contains(t)) out.add(t);
        return out;
    }

    private static void add(Set<String> texts, String value) {
        if (value == null) return;
        String v = value.strip();
        if (!v.isEmpty() && v.length() <= 500) texts.add(v);
    }

    private String requireEntry(UUID tenant, UUID entryId) {
        // Under RLS: an entry of another store is not found (the foreign key alone would not stop it)
        return jdbc.query("select kind from content_entries where tenant_id = ? and id = ?", (rs, i) -> rs.getString(1), tenant, entryId)
                .stream().findFirst().orElseThrow(() -> new NotFoundException("Nie znaleziono strony ani wpisu."));
    }

    private static void requireLanguage(String language) {
        if (!StoreLanguages.SUPPORTED.contains(language)) throw new BusinessRuleException("LANGUAGE_NOT_SUPPORTED", "Ten język nie jest jeszcze dostępny.");
    }

    private static String clean(String value, int max, String what) {
        if (value == null || value.isBlank()) return null;
        String v = value.strip();
        if (v.length() > max) throw new BusinessRuleException("TRANSLATION_TOO_LONG", what + " może mieć najwyżej " + max + " znaków.");
        return v;
    }
}
