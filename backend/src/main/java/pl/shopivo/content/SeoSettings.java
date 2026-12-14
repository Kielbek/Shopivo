package pl.shopivo.content;

import java.util.Map;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pl.shopivo.audit.AuditEntry;
import pl.shopivo.audit.AuditLog;
import pl.shopivo.shared.error.BusinessRuleException;
import pl.shopivo.shared.tenancy.TenantContext;

/**
 * Proof that the merchant owns the store's address, for Google Search Console and Bing Webmaster Tools: a meta tag in
 * every page's head (`google-site-verification`, `msvalidate.01`) and/or Google's HTML file (`googleXXXX.html`) served at
 * the store's root. The merchant may paste the whole tag Google shows (`<meta name=… content=…>`) or just its value.
 */
@Service
public class SeoSettings {

    public record View(String googleVerification, String googleHtmlFile, String bingVerification) {
    }

    /** What the storefront puts in the head of the live store. */
    public record Verification(String google, String bing) {
        public boolean any() {
            return google != null || bing != null;
        }
    }

    static final Pattern GOOGLE_TOKEN = Pattern.compile("^[A-Za-z0-9_-]{10,100}$");
    static final Pattern GOOGLE_FILE = Pattern.compile("^google[a-f0-9]{8,32}\\.html$");
    static final Pattern BING_TOKEN = Pattern.compile("^[A-Za-z0-9]{8,64}$");
    private static final Pattern CONTENT_ATTR = Pattern.compile("content\\s*=\\s*[\"']([^\"']*)[\"']", Pattern.CASE_INSENSITIVE);
    private static final Pattern FILE_IN_TEXT = Pattern.compile("(google[a-f0-9]{8,32}\\.html)");

    private final JdbcTemplate jdbc;
    private final AuditLog auditLog;

    SeoSettings(JdbcTemplate jdbc, AuditLog auditLog) {
        this.jdbc = jdbc;
        this.auditLog = auditLog;
    }

    @Transactional(readOnly = true)
    public View current() {
        return jdbc.query("select google_verification, google_html_file, bing_verification from seo_settings where tenant_id = ?",
                        (rs, i) -> new View(rs.getString(1), rs.getString(2), rs.getString(3)), TenantContext.requireTenantId())
                .stream().findFirst().orElse(new View(null, null, null));
    }

    @Transactional
    public View save(View in) {
        UUID tenant = TenantContext.requireTenantId();
        String google = token(in.googleVerification(), GOOGLE_TOKEN, "GOOGLE_TOKEN_INVALID",
                "To nie wygląda na kod weryfikacyjny Google. Wklej cały tag <meta name=\"google-site-verification\" …> albo samą wartość content.");
        String file = htmlFile(in.googleHtmlFile());
        String bing = token(in.bingVerification(), BING_TOKEN, "BING_TOKEN_INVALID",
                "To nie wygląda na kod Bing. Wklej cały tag <meta name=\"msvalidate.01\" …> albo samą wartość content.");
        jdbc.update("""
                insert into seo_settings (tenant_id, google_verification, google_html_file, bing_verification) values (?, ?, ?, ?)
                on conflict (tenant_id) do update set google_verification = excluded.google_verification,
                    google_html_file = excluded.google_html_file, bing_verification = excluded.bing_verification, updated_at = now()
                """, tenant, google, file, bing);
        auditLog.record(AuditEntry.tenant("content.seo.settings.updated", tenant, "seo_settings", null)
                .with(Map.of("google", String.valueOf(google != null), "googleFile", String.valueOf(file != null), "bing", String.valueOf(bing != null))));
        return current();
    }

    /** Meta tags for the store's head. */
    @Transactional(readOnly = true)
    public Verification verification() {
        View v = current();
        return new Verification(v.googleVerification(), v.bingVerification());
    }

    /** True when `file` is the Google verification file this store registered. */
    @Transactional(readOnly = true)
    public boolean isGoogleFile(String file) {
        return file != null && file.equals(current().googleHtmlFile());
    }

    /** Accepts the whole meta tag or only its value. */
    static String token(String raw, Pattern format, String code, String message) {
        if (raw == null || raw.isBlank()) return null;
        String v = raw.strip();
        if (v.contains("<") || v.toLowerCase(java.util.Locale.ROOT).contains("content")) {
            Matcher m = CONTENT_ATTR.matcher(v);
            if (!m.find()) throw new BusinessRuleException(code, message);
            v = m.group(1).strip();
        }
        if (!format.matcher(v).matches()) throw new BusinessRuleException(code, message);
        return v;
    }

    /** Accepts the file name (`google1a2b….html`) or the file's content (`google-site-verification: google1a2b….html`). */
    static String htmlFile(String raw) {
        if (raw == null || raw.isBlank()) return null;
        Matcher m = FILE_IN_TEXT.matcher(raw.strip().toLowerCase(java.util.Locale.ROOT));
        if (!m.find() || !GOOGLE_FILE.matcher(m.group(1)).matches()) {
            throw new BusinessRuleException("GOOGLE_FILE_INVALID", "Plik weryfikacyjny Google ma nazwę w postaci google1234abcd….html — wybierz plik pobrany z Search Console.");
        }
        return m.group(1);
    }
}
