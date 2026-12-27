package pl.shopivo.stores;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;
import pl.shopivo.audit.AuditEntry;
import pl.shopivo.audit.AuditLog;
import pl.shopivo.shared.error.BusinessRuleException;
import pl.shopivo.shared.tenancy.TenantContext;
import pl.shopivo.stores.StoreSettingsView.TaxCheck;
import pl.shopivo.stores.internal.TaxRegistryClient;

/**
 * Checking the seller's tax number in a public register: a Polish NIP in the MF list of VAT payers, an EU VAT number
 * in VIES. The answer is kept (one per store) so the settings can show "checked on …" for the saved number, and is
 * returned with the address split into fields the merchant can copy into the form. The register is called outside any
 * transaction; a failed call changes nothing.
 */
@Service
public class StoreTaxChecks {

    /** The register's answer, with the address split for the form (null parts when it could not be split). */
    public record Result(TaxCheck check, String countryCode, String taxNumber, String addressLine1, String postalCode, String city) {
    }

    private static final Pattern PL_ADDRESS = Pattern.compile("^(.+?),\\s*(\\d{2}-\\d{3})\\s+(.+)$");

    private final TaxRegistryClient registry;
    private final JdbcTemplate jdbc;
    private final TransactionTemplate tx;
    private final AuditLog auditLog;

    StoreTaxChecks(TaxRegistryClient registry, JdbcTemplate jdbc, TransactionTemplate tx, AuditLog auditLog) {
        this.registry = registry;
        this.jdbc = jdbc;
        this.tx = tx;
        this.auditLog = auditLog;
    }

    /** Checks a number (as typed) for a country: PL → MF list of VAT payers, another EU country → VIES. */
    public Result check(String countryCode, String rawNumber) {
        UUID tenant = TenantContext.requireTenantId();
        String country = countryCode == null ? "PL" : countryCode.strip().toUpperCase(Locale.ROOT);
        String number;
        TaxRegistryClient.Answer answer;
        String source;
        if ("PL".equals(country)) {
            if (!TaxIds.isValidNip(rawNumber)) throw new BusinessRuleException("INVALID_TAX_ID", "Nieprawidłowy numer NIP.");
            number = TaxIds.normalizeNip(rawNumber);
            source = "MF";
            answer = registry.polishVatPayer(number);
        } else if (TaxIds.EU.contains(country)) {
            number = TaxIds.normalizeForeign(country, rawNumber);
            if (number == null || !number.matches("[A-Z0-9]{2,14}")) {
                throw new BusinessRuleException("INVALID_TAX_ID", "Wpisz numer VAT tego kraju (litery i cyfry, bez spacji).");
            }
            source = "VIES";
            answer = registry.euVatNumber(country, number);
        } else {
            throw new BusinessRuleException("TAX_REGISTRY_NOT_AVAILABLE",
                    "Numerów z tego kraju nie da się sprawdzić w publicznym rejestrze — wpisz go dokładnie jak w dokumentach firmy.");
        }
        TaxCheck check = new TaxCheck(source, answer.found(), answer.name(), answer.address(), answer.status(), Instant.now());
        tx.executeWithoutResult(s -> {
            jdbc.update("""
                    insert into store_tax_checks (tenant_id, country_code, tax_number, source, found, registered_name, registered_address, status, checked_at)
                    values (?, ?, ?, ?, ?, ?, ?, ?, ?)
                    on conflict (tenant_id) do update set country_code = excluded.country_code, tax_number = excluded.tax_number,
                        source = excluded.source, found = excluded.found, registered_name = excluded.registered_name,
                        registered_address = excluded.registered_address, status = excluded.status, checked_at = excluded.checked_at
                    """, tenant, country, number, source, check.found(), cut(check.name()), cut(check.address()), cut60(check.status()),
                    Timestamp.from(check.checkedAt()));
            auditLog.record(AuditEntry.tenant("store.tax_id.checked", tenant, "store", tenant)
                    .with(Map.of("source", source, "found", check.found())));
        });
        String line1 = null, postal = null, city = null;
        if (check.address() != null && "MF".equals(source)) {
            Matcher m = PL_ADDRESS.matcher(check.address());
            if (m.matches()) {
                line1 = titleCase(m.group(1));
                postal = m.group(2);
                city = titleCase(m.group(3));
            }
        }
        return new Result(check, country, number, line1, postal, city);
    }

    /** The kept check, if it is about this number in this country (null otherwise). */
    public TaxCheck forNumber(String countryCode, String taxNumber) {
        if (taxNumber == null) return null;
        UUID tenant = TenantContext.requireTenantId();
        return jdbc.query("""
                        select source, found, registered_name, registered_address, status, checked_at from store_tax_checks
                        where tenant_id = ? and country_code = ? and tax_number = ?
                        """,
                (rs, i) -> new TaxCheck(rs.getString(1), rs.getBoolean(2), rs.getString(3), rs.getString(4), rs.getString(5),
                        rs.getTimestamp(6).toInstant()),
                tenant, countryCode, taxNumber).stream().findFirst().orElse(null);
    }

    /** "UL. KWIATOWA 5/2" → "ul. Kwiatowa 5/2", "WARSZAWA" → "Warszawa" (the MF list writes addresses in capitals). */
    static String titleCase(String s) {
        StringBuilder out = new StringBuilder();
        for (String w : s.toLowerCase(Locale.forLanguageTag("pl")).split(" ")) {
            if (!out.isEmpty()) out.append(' ');
            if (w.isEmpty()) continue;
            if (w.matches("(ul|al|pl|os|rondo)\\.?")) out.append(w);
            else out.append(capitalizeParts(w));
        }
        return out.toString();
    }

    private static String capitalizeParts(String w) {
        StringBuilder b = new StringBuilder(w.length());
        boolean up = true;
        for (char c : w.toCharArray()) {
            b.append(up ? Character.toUpperCase(c) : c);
            up = c == '-';
        }
        return b.toString();
    }

    private static String cut(String s) {
        return s == null ? null : s.length() > 500 ? s.substring(0, 500) : s;
    }

    private static String cut60(String s) {
        return s == null ? null : s.length() > 60 ? s.substring(0, 60) : s;
    }
}
