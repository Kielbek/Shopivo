package pl.shopivo.themes;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pl.shopivo.audit.AuditEntry;
import pl.shopivo.audit.AuditLog;
import pl.shopivo.media.Media;
import pl.shopivo.shared.error.BusinessRuleException;
import pl.shopivo.shared.error.ConflictException;
import pl.shopivo.shared.error.NotFoundException;
import pl.shopivo.shared.persistence.UuidV7;
import pl.shopivo.shared.tenancy.TenantContext;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;

/**
 * The store's customisation of its template package (engine v2): draft edited in the editor, published version shown
 * to visitors, and every earlier publication for going back. The active template is the theme's code (gallery choice);
 * draft and published documents carry independent template codes: saving a different draft cannot change the live look.
 */
@Service
public class TemplateDocs {

    /** Publications kept per store. */
    static final int KEEP_VERSIONS = 30;

    private final JdbcTemplate jdbc;
    private final JsonMapper json;
    private final TemplatePackages packages;
    private final Themes themes;
    private final ThemeImages images;
    private final AuditLog auditLog;

    TemplateDocs(JdbcTemplate jdbc, JsonMapper json, TemplatePackages packages, Themes themes, ThemeImages images, AuditLog auditLog) {
        this.jdbc = jdbc;
        this.json = json;
        this.packages = packages;
        this.themes = themes;
        this.images = images;
        this.auditLog = auditLog;
    }

    public record State(String code, JsonNode draft, JsonNode published, Instant publishedAt, boolean unpublishedChanges, long version) {
    }

    public record VersionView(UUID id, Instant createdAt) {
    }

    /** What the storefront renders: the template code and the store's document (empty = template defaults). */
    public record Storefront(String code, JsonNode doc) {
    }

    private record Row(String code, String draft, String publishedCode, String published, Instant publishedAt, long version) {
    }

    private Row row() {
        return jdbc.query("select template_code, draft_json, published_template_code, published_json, published_at, version from store_templates where tenant_id = ?",
                (rs, i) -> new Row(rs.getString(1), rs.getString(2), rs.getString(3), rs.getString(4),
                        rs.getTimestamp(5) == null ? null : rs.getTimestamp(5).toInstant(), rs.getLong(6)),
                TenantContext.requireTenantId()).stream().findFirst().orElse(null);
    }

    private ObjectNode empty() {
        return json.createObjectNode();
    }

    /** The template package the store's draft theme points at (every template is one). */
    private TemplatePackages.Package active() {
        String code = themes.state().draft().code();
        return packages.get(code).orElseThrow(() -> new BusinessRuleException("NOT_A_TEMPLATE_PACKAGE",
                "Nie znaleziono plików szablonu."));
    }

    @Transactional(readOnly = true)
    public State state() {
        TemplatePackages.Package pkg = active();
        Row r = row();
        JsonNode published = publishedFor(r, pkg.code());
        JsonNode draft = draftFor(r, pkg.code());
        boolean current = themes.storefront(false).code().equals(pkg.code());
        return new State(pkg.code(), draft, published, published == null ? null : r.publishedAt(),
                !current || published == null || !published.equals(draft), r == null ? -1 : r.version());
    }

    /** Published JSON is only compatible with the package it was published for. */
    private JsonNode publishedFor(Row r, String code) {
        return r != null && code.equalsIgnoreCase(r.publishedCode()) && r.published() != null ? json.readTree(r.published()) : null;
    }

    /** Returning to the live template starts from its published customization, not empty defaults. */
    private JsonNode draftFor(Row r, String code) {
        if (r != null && code.equalsIgnoreCase(r.code())) return json.readTree(r.draft());
        JsonNode published = publishedFor(r, code);
        return published == null ? empty() : published;
    }

    private TemplateDocValidator validator(TemplatePackages.Package pkg) {
        Set<UUID> library = images.list().stream().map(Media.ImageView::id).collect(Collectors.toSet());
        return new TemplateDocValidator(pkg, library, json);
    }

    @Transactional
    public State saveDraft(JsonNode doc, long version) {
        TemplatePackages.Package pkg = active();
        ObjectNode clean;
        try {
            clean = validator(pkg).validate(doc);
        } catch (IllegalArgumentException e) {
            throw new BusinessRuleException("INVALID_TEMPLATE_DOC", e.getMessage());
        }
        String text = json.writeValueAsString(clean);
        UUID tenant = TenantContext.requireTenantId();
        // Compare-and-set: two editors cannot overwrite each other's work unknowingly.
        int changed = version < 0
                ? jdbc.update("insert into store_templates (tenant_id, template_code, draft_json) values (?, ?, ?) on conflict (tenant_id) do nothing",
                        tenant, pkg.code(), text)
                : jdbc.update("update store_templates set template_code = ?, draft_json = ?, updated_at = now(), version = version + 1 "
                        + "where tenant_id = ? and version = ?", pkg.code(), text, tenant, version);
        if (changed == 0) throw new ConflictException("VERSION_CONFLICT", "Wygląd sklepu został w międzyczasie zmieniony w innym oknie. Odśwież stronę.");
        return state();
    }

    /** Publishes the draft (and the theme choice itself, so visitors see this template), keeping the previous look. */
    @Transactional
    public State publish(UUID userId) {
        TemplatePackages.Package pkg = active();
        UUID tenant = TenantContext.requireTenantId();
        Row r = row();
        if (r == null || !r.code().equals(pkg.code())) {
            saveDraft(draftFor(r, pkg.code()), r == null ? -1 : r.version());
        }
        jdbc.update("update store_templates set published_template_code = template_code, published_json = draft_json, published_at = now(), version = version + 1 where tenant_id = ?", tenant);
        jdbc.update("insert into store_template_versions (id, tenant_id, template_code, doc_json, created_by) "
                + "select ?, tenant_id, template_code, draft_json, ? from store_templates where tenant_id = ?", UuidV7.generate(), userId, tenant);
        jdbc.update("""
                delete from store_template_versions where tenant_id = ? and id not in (
                    select id from store_template_versions where tenant_id = ? order by created_at desc limit ?)
                """, tenant, tenant, KEEP_VERSIONS);
        themes.publish();
        auditLog.record(AuditEntry.tenant("template.published", tenant, "template", null).with(Map.of("template", pkg.code())));
        return state();
    }

    @Transactional(readOnly = true)
    public List<VersionView> versions() {
        String code = active().code();
        return jdbc.query("select id, created_at from store_template_versions where tenant_id = ? and template_code = ? order by created_at desc",
                (rs, i) -> new VersionView(rs.getObject(1, UUID.class), rs.getTimestamp(2).toInstant()), TenantContext.requireTenantId(), code);
    }

    /** An earlier publication becomes the draft again (checked against today's schemas); publishing makes it live. */
    @Transactional
    public State restore(UUID versionId, long version) {
        String code = active().code();
        String doc = jdbc.query("select doc_json from store_template_versions where id = ? and tenant_id = ? and template_code = ?",
                (rs, i) -> rs.getString(1), versionId, TenantContext.requireTenantId(), code).stream().findFirst()
                .orElseThrow(NotFoundException::new);
        return saveDraft(json.readTree(doc), version);
    }

    @Transactional(readOnly = true)
    public Storefront storefront(boolean preview) {
        String code = themes.storefront(preview).code();
        if (!packages.has(code)) return new Storefront(code, empty());
        Row r = row();
        JsonNode doc = preview ? draftFor(r, code) : publishedFor(r, code);
        return new Storefront(code, doc == null ? empty() : doc);
    }

    // ---- "Show it in the store?": sections switched on and off from the panel's other screens -------------------------

    /**
     * Sections a merchant can show in one click after setting something up elsewhere in the panel: the campaign banner of
     * a promotion (a strip above the header, on every page), the free-shipping bar (above the header) and the countdown
     * to a product's release (on the home page, under the first section).
     */
    public enum QuickKind { PROMOTION, FREE_SHIPPING, DROP }

    /** {@code live}: the store's customers see the change already (false when the store's template is not yet published). */
    public record QuickState(boolean shown, boolean live) {
    }

    private record Quick(String sectionId, String type, String place, int position, ObjectNode settings) {
    }

    private Quick quick(QuickKind kind, String ref) {
        ObjectNode settings = json.createObjectNode();
        return switch (kind) {
            case PROMOTION -> {
                UUID id;
                try {
                    id = UUID.fromString(ref == null ? "" : ref.strip());
                } catch (IllegalArgumentException e) {
                    throw new BusinessRuleException("INVALID_REFERENCE", "Nieprawidłowa promocja.");
                }
                settings.put("promotion", id.toString()).put("layout", "strip");
                yield new Quick("promo-" + id.toString().replace("-", "").substring(20), "campaign-banner", "header", 0, settings);
            }
            case FREE_SHIPPING -> new Quick("free-shipping", "free-shipping-bar", "header", 0, settings);
            case DROP -> {
                String slug = ref == null ? "" : ref.strip();
                if (!slug.matches("^[a-z0-9]+(-[a-z0-9]+)*$") || slug.length() > 200) {
                    throw new BusinessRuleException("INVALID_REFERENCE", "Nieprawidłowy produkt.");
                }
                settings.put("product", slug);
                yield new Quick("drop-" + Integer.toHexString(slug.hashCode()), "countdown", "index", 1, settings);
            }
        };
    }

    /** Whether the section is in the store as customers see it (or in the draft when nothing is published yet). */
    @Transactional(readOnly = true)
    public QuickState quickState(QuickKind kind, String ref) {
        Quick q = quick(kind, ref);
        TemplatePackages.Package pkg = active();
        Row r = row();
        boolean live = isLive(pkg);
        // Customers' view when the template is live (nothing published yet = the template's defaults), else the draft
        JsonNode doc = live ? publishedFor(r, pkg.code()) : draftFor(r, pkg.code());
        return new QuickState(contains(placeOf(pkg, doc == null ? empty() : doc, q.place()), q.sectionId()), live);
    }

    /**
     * Shows or hides the section at once — in the published look (when this template is the live one) and in the draft,
     * so the editor and the next publication keep it. Other unpublished changes in the draft stay unpublished.
     */
    @Transactional
    public QuickState setQuick(QuickKind kind, String ref, boolean show) {
        Quick q = quick(kind, ref);
        TemplatePackages.Package pkg = active();
        if (!pkg.sections().containsKey(q.type())) throw new BusinessRuleException("SECTION_NOT_AVAILABLE", "Ten szablon nie ma tej sekcji.");
        UUID tenant = TenantContext.requireTenantId();
        Row r = row();
        boolean live = isLive(pkg);
        TemplateDocValidator validator = validator(pkg);
        String draft = write(validator, apply(pkg, draftFor(r, pkg.code()), q, show));
        JsonNode liveDoc = publishedFor(r, pkg.code());
        String published = !live ? (r == null ? null : r.published())
                : write(validator, apply(pkg, liveDoc == null ? empty() : liveDoc, q, show));
        String publishedCode = live ? pkg.code() : r == null ? null : r.publishedCode();
        if (r == null) {
            int changed = jdbc.update("insert into store_templates (tenant_id, template_code, draft_json, published_template_code, published_json, published_at) values (?, ?, ?, ?, ?, "
                    + (published == null ? "null" : "now()") + ") on conflict (tenant_id) do nothing", tenant, pkg.code(), draft, publishedCode, published);
            if (changed == 0) throw new ConflictException("VERSION_CONFLICT", "Wygląd sklepu został w międzyczasie zmieniony w innym oknie. Odśwież stronę.");
        } else {
            // Bumping the version makes an open editor reload instead of overwriting this change.
            int changed = jdbc.update("update store_templates set template_code = ?, draft_json = ?, published_template_code = ?, published_json = ?, published_at = case when ? then now() else published_at end, "
                    + "updated_at = now(), version = version + 1 where tenant_id = ? and version = ?", pkg.code(), draft, publishedCode, published, live, tenant, r.version());
            if (changed == 0) throw new ConflictException("VERSION_CONFLICT", "Wygląd sklepu został w międzyczasie zmieniony w innym oknie. Odśwież stronę.");
        }
        auditLog.record(AuditEntry.tenant(show ? "template.section_shown" : "template.section_hidden", tenant, "template", null)
                .with(Map.of("section", q.type())));
        return new QuickState(show, live);
    }

    /** The store's live template is this one (its look can change at once). */
    private boolean isLive(TemplatePackages.Package pkg) {
        return themes.storefront(false).code().equals(pkg.code());
    }

    private String write(TemplateDocValidator validator, ObjectNode doc) {
        try {
            return json.writeValueAsString(validator.validate(doc));
        } catch (IllegalArgumentException e) {
            throw new BusinessRuleException("INVALID_TEMPLATE_DOC", e.getMessage());
        }
    }

    /** The page or group as the store shows it: the merchant's version, otherwise the template's default. */
    private JsonNode placeOf(TemplatePackages.Package pkg, JsonNode doc, String place) {
        JsonNode own = TemplatePackages.GROUPS.contains(place) ? doc.path("groups").path(place) : doc.path("pages").path(place);
        return own.isObject() ? own : pkg.defaults().get(place);
    }

    private static boolean contains(JsonNode place, String id) {
        return place != null && place.path("sections").has(id);
    }

    private ObjectNode apply(TemplatePackages.Package pkg, JsonNode doc, Quick q, boolean show) {
        ObjectNode out = doc.isObject() ? (ObjectNode) doc.deepCopy() : empty();
        ObjectNode place = (ObjectNode) placeOf(pkg, out, q.place()).deepCopy();
        ObjectNode sections = (ObjectNode) place.path("sections");
        tools.jackson.databind.node.ArrayNode order = (tools.jackson.databind.node.ArrayNode) place.path("order");
        boolean present = sections.has(q.sectionId());
        if (show == present) {
            // Already as asked; a hidden one ("Ukryj" in the editor) is shown again
            if (show) ((ObjectNode) sections.get(q.sectionId())).remove("disabled");
        } else if (show) {
            ObjectNode s = sections.putObject(q.sectionId());
            s.put("type", q.type());
            s.set("settings", q.settings());
            order.insert(Math.min(q.position(), order.size()), q.sectionId());
        } else {
            sections.remove(q.sectionId());
            for (int i = order.size() - 1; i >= 0; i--) if (order.get(i).asString("").equals(q.sectionId())) order.remove(i);
        }
        if (TemplatePackages.GROUPS.contains(q.place())) {
            (out.has("groups") ? (ObjectNode) out.get("groups") : out.putObject("groups")).set(q.place(), place);
        } else {
            (out.has("pages") ? (ObjectNode) out.get("pages") : out.putObject("pages")).set(q.place(), place);
        }
        return out;
    }
}
