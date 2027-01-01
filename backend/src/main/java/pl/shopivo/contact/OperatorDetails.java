package pl.shopivo.contact;

import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Pattern;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;
import pl.shopivo.audit.AuditEntry;
import pl.shopivo.audit.AuditLog;
import pl.shopivo.shared.error.BusinessRuleException;
import pl.shopivo.shared.tenancy.TenantContext;

/**
 * Who runs the platform and the providers it entrusts data to (hosting, e-mail delivery): shown on the contact page and
 * in the terms, privacy and cookie policies. Edited by the platform admin; until the first save the configuration
 * ({@code shopivo.operator.*}) is used. A missing value is {@code null} and the pages show it as missing.
 */
@Service
public class OperatorDetails {

    public record Operator(String name, String address, String taxId, String registry, String email, String hostingProvider,
            String mailProvider) {
    }

    /** {@code source}: PANEL after a save in the admin panel, CONFIG while the configuration is used. */
    public record State(Operator operator, String source, Instant savedAt, Operator config) {
    }

    private static final Pattern EMAIL = Pattern.compile("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$");
    private static final Pattern TAX_ID = Pattern.compile("^[A-Z]{0,2}[0-9 -]{8,16}$");

    private final JdbcTemplate jdbc;
    private final TransactionTemplate tx;
    private final AuditLog auditLog;
    private final Operator config;

    OperatorDetails(JdbcTemplate jdbc, TransactionTemplate tx, AuditLog auditLog,
            @Value("${shopivo.operator.name:}") String name, @Value("${shopivo.operator.address:}") String address,
            @Value("${shopivo.operator.tax-id:}") String taxId, @Value("${shopivo.operator.registry:}") String registry,
            @Value("${shopivo.operator.email:}") String email, @Value("${shopivo.operator.hosting-provider:}") String hostingProvider,
            @Value("${shopivo.operator.mail-provider:}") String mailProvider) {
        this.jdbc = jdbc;
        this.tx = tx;
        this.auditLog = auditLog;
        this.config = new Operator(blank(name), blank(address), blank(taxId), blank(registry), blank(email),
                blank(hostingProvider), blank(mailProvider));
    }

    /** What the public pages show. */
    public Operator current() {
        return state().operator();
    }

    public State state() {
        return TenantContext.callAsSystem(() -> jdbc.queryForObject(
                "select name, address, tax_id, registry, email, hosting_provider, mail_provider, saved_at from platform_operator where id = 1",
                (rs, i) -> {
                    var saved = rs.getTimestamp("saved_at");
                    if (saved == null) return new State(config, "CONFIG", null, config);
                    return new State(new Operator(rs.getString("name"), rs.getString("address"), rs.getString("tax_id"),
                            rs.getString("registry"), rs.getString("email"), rs.getString("hosting_provider"),
                            rs.getString("mail_provider")), "PANEL", saved.toInstant(), config);
                }));
    }

    public State save(Operator in, UUID actor) {
        Operator o = new Operator(limit(in.name(), 200, "Nazwa"), limit(in.address(), 300, "Adres"), limit(in.taxId(), 20, "NIP"),
                limit(in.registry(), 300, "Rejestr"), limit(in.email(), 254, "E-mail"), limit(in.hostingProvider(), 300, "Dostawca hostingu"),
                limit(in.mailProvider(), 300, "Dostawca poczty"));
        if (o.email() != null && !EMAIL.matcher(o.email()).matches()) {
            throw new BusinessRuleException("INVALID_EMAIL", "Podaj poprawny adres e-mail.");
        }
        if (o.taxId() != null && !TAX_ID.matcher(o.taxId().toUpperCase()).matches()) {
            throw new BusinessRuleException("INVALID_TAX_ID", "Podaj poprawny NIP (same cyfry, opcjonalnie z prefiksem kraju).");
        }
        TenantContext.runAsSystem(() -> tx.executeWithoutResult(s -> {
            jdbc.update("""
                    update platform_operator set name = ?, address = ?, tax_id = ?, registry = ?, email = ?, hosting_provider = ?,
                        mail_provider = ?, saved_at = now(), updated_by = ? where id = 1""",
                    o.name(), o.address(), o.taxId(), o.registry(), o.email(), o.hostingProvider(), o.mailProvider(), actor);
            auditLog.record(AuditEntry.platform("platform.operator.changed", "platform", "operator"));
        }));
        return state();
    }

    /** Back to the configuration values. */
    public State reset(UUID actor) {
        TenantContext.runAsSystem(() -> tx.executeWithoutResult(s -> {
            jdbc.update("""
                    update platform_operator set name = null, address = null, tax_id = null, registry = null, email = null,
                        hosting_provider = null, mail_provider = null, saved_at = null, updated_by = ? where id = 1""", actor);
            auditLog.record(AuditEntry.platform("platform.operator.reset", "platform", "operator").with(Map.of("source", "config")));
        }));
        return state();
    }

    private static String limit(String v, int max, String label) {
        String t = blank(v);
        if (t != null && t.length() > max) throw new BusinessRuleException("TOO_LONG", label + ": maksymalnie " + max + " znaków.");
        return t;
    }

    private static String blank(String v) {
        return v == null || v.isBlank() ? null : v.strip();
    }
}
