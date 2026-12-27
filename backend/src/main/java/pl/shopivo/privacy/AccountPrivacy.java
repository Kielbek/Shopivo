package pl.shopivo.privacy;

import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;
import pl.shopivo.audit.AuditEntry;
import pl.shopivo.audit.AuditLog;
import pl.shopivo.contact.ContactMessages;
import pl.shopivo.shared.error.BusinessRuleException;
import pl.shopivo.shared.ratelimit.RateLimiter;
import pl.shopivo.shared.tenancy.TenantContext;
import pl.shopivo.users.UserAccounts;
import pl.shopivo.users.UserCredentials;
import pl.shopivo.users.UserView;

/**
 * GDPR for the merchant's platform account (art. 15/20 copy of data, art. 17 erasure).
 * <p>
 * Erasure is immediate for team members and for owners whose stores have another owner. The sole owner of a store
 * cannot erase the account by themselves — the store, its subscription and accounting records must be closed first —
 * so they send a request that lands in the platform's inbox (topic PRIVACY) and is handled by staff.
 */
@Service
public class AccountPrivacy {

    public record OwnedStore(UUID tenantId, String name) {
    }

    /** What the panel needs before offering deletion. */
    public record DeletionStatus(boolean hasPassword, List<OwnedStore> soleOwnerOf) {
    }

    private final JdbcTemplate jdbc;
    private final UserAccounts users;
    private final PasswordEncoder passwords;
    private final ContactMessages contact;
    private final AuditLog audit;
    private final RateLimiter rateLimiter;
    private final TransactionTemplate tx;

    AccountPrivacy(JdbcTemplate jdbc, UserAccounts users, PasswordEncoder passwords, ContactMessages contact, AuditLog audit,
            RateLimiter rateLimiter, TransactionTemplate tx) {
        this.tx = tx;
        this.jdbc = jdbc;
        this.users = users;
        this.passwords = passwords;
        this.contact = contact;
        this.audit = audit;
        this.rateLimiter = rateLimiter;
    }

    /** Everything the platform keeps about the person (not the stores' business data). */
    public Map<String, Object> export(UUID userId) {
        return TenantContext.callAsSystem(() -> tx.execute(st -> {
            Map<String, Object> out = new LinkedHashMap<>();
            out.put("generatedAt", Instant.now().toString());
            out.put("scope", "Dane osobowe konta w Sklepoo. Dane sklepów (produkty, zamówienia, klienci sklepu) eksportujesz w panelu sklepu.");
            out.put("account", jdbc.queryForMap("""
                    select email::text as email, first_name as "firstName", last_name as "lastName", locale, status,
                           created_at as "createdAt", email_verified_at as "emailVerifiedAt", last_login_at as "lastLoginAt",
                           terms_accepted_at as "termsAcceptedAt", terms_version as "termsVersion", mfa_enabled as "twoFactorEnabled",
                           (password_hash is not null) as "hasPassword"
                    from users where id = ?
                    """, userId));
            out.put("signInProviders", jdbc.queryForList("""
                    select provider, email::text as email, created_at as "linkedAt" from user_oauth_identities where user_id = ? order by created_at
                    """, userId));
            out.put("profilePhoto", jdbc.query("""
                    select source, updated_at, image from user_avatars where user_id = ?
                    """, rs -> rs.next() ? Map.of("source", rs.getString(1), "updatedAt", rs.getTimestamp(2).toInstant().toString(),
                    "image", "data:image/jpeg;base64," + java.util.Base64.getEncoder().encodeToString(rs.getBytes(3))) : null, userId));
            out.put("stores", jdbc.queryForList("""
                    select t.name as "store", m.role, m.status, m.created_at as "since" from tenant_memberships m join tenants t on t.id = m.tenant_id
                    where m.user_id = ? order by m.created_at
                    """, userId));
            out.put("sessions", jdbc.queryForList("""
                    select created_at as "createdAt", last_seen_at as "lastSeenAt", revoked_at as "endedAt", ip_address as "ipAddress",
                           user_agent as "device" from user_sessions where user_id = ? order by created_at desc limit 200
                    """, userId));
            out.put("activity", jdbc.queryForList("""
                    select a.created_at as "at", a.action, t.name as "store", a.ip_address as "ipAddress" from audit_logs a
                    left join tenants t on t.id = a.tenant_id where a.actor_user_id = ? order by a.created_at desc limit 1000
                    """, userId));
            audit.record(AuditEntry.platform("account.data_exported", "user", userId));
            return readable(out);
        }));
    }

    /** Dates as ISO-8601 text, so the file reads the same everywhere. */
    @SuppressWarnings("unchecked")
    private static <T> T readable(T value) {
        if (value instanceof java.sql.Timestamp ts) return (T) ts.toInstant().toString();
        if (value instanceof Map<?, ?> m) {
            Map<Object, Object> copy = new LinkedHashMap<>();
            m.forEach((k, v) -> copy.put(k, readable(v)));
            return (T) copy;
        }
        if (value instanceof List<?> l) return (T) l.stream().map(AccountPrivacy::readable).toList();
        return value;
    }

    public DeletionStatus status(UUID userId) {
        UserCredentials c = users.credentialsById(userId);
        return new DeletionStatus(c.passwordHash() != null, TenantContext.callAsSystem(() -> soleOwnerOf(userId)));
    }

    /** Erases the account now; refused while the person is the only owner of an open store. */
    public void delete(UUID userId, String password, String confirmEmail) {
        verify(userId, password, confirmEmail);
        TenantContext.runAsSystem(() -> tx.executeWithoutResult(st -> {
            if (!soleOwnerOf(userId).isEmpty()) {
                throw new BusinessRuleException("SOLE_STORE_OWNER",
                        "Jesteś jedynym właścicielem sklepu. Wyślij wniosek o usunięcie konta — zamkniemy sklep i usuniemy dane w ciągu 30 dni.");
            }
            jdbc.update("delete from tenant_memberships where user_id = ?", userId);
            jdbc.update("delete from user_tokens where user_id = ?", userId);
            jdbc.update("delete from user_mfa_totp where user_id = ?", userId);
            jdbc.update("delete from user_recovery_codes where user_id = ?", userId);
            jdbc.update("delete from user_oauth_identities where user_id = ?", userId);
            jdbc.update("delete from user_avatars where user_id = ?", userId);
            jdbc.update("update user_sessions set ip_address = null, user_agent = null where user_id = ?", userId);
            users.anonymize(userId);
            audit.record(AuditEntry.platform("account.deleted", "user", userId));
        }));
    }

    /** For sole owners: a deletion request for the platform team (also closes the stores). */
    public void requestDeletion(UUID userId, String password, String confirmEmail, String note) {
        verify(userId, password, confirmEmail);
        rateLimiter.consume("account-deletion-request:" + userId, 3, java.time.Duration.ofDays(1));
        UserView u = users.getById(userId);
        List<OwnedStore> stores = TenantContext.callAsSystem(() -> soleOwnerOf(userId));
        StringBuilder text = new StringBuilder("Wniosek o usunięcie konta (art. 17 RODO) złożony w panelu przez zalogowanego użytkownika.\n")
                .append("Id konta: ").append(userId).append('\n').append("Sklepy, których jest jedynym właścicielem:\n");
        stores.forEach(s -> text.append("- ").append(s.name()).append(" (").append(s.tenantId()).append(")\n"));
        if (note != null && !note.isBlank()) text.append("\nUwagi: ").append(note.strip(), 0, Math.min(note.strip().length(), 1000));
        contact.submit(new ContactMessages.NewMessage((u.firstName() + " " + u.lastName()).strip(), u.email(), ContactMessages.Topic.PRIVACY,
                text.toString()));
        audit.record(AuditEntry.platform("account.deletion_requested", "user", userId));
    }

    private void verify(UUID userId, String password, String confirmEmail) {
        rateLimiter.consume("account-privacy-verify:" + userId, 10, java.time.Duration.ofHours(1));
        UserCredentials c = users.credentialsById(userId);
        boolean ok = c.passwordHash() != null
                ? password != null && passwords.matches(password, c.passwordHash())
                : confirmEmail != null && confirmEmail.strip().equalsIgnoreCase(c.email());
        if (!ok) {
            throw new BusinessRuleException("CONFIRMATION_FAILED", c.passwordHash() != null ? "Nieprawidłowe hasło." : "Wpisz adres e-mail swojego konta.");
        }
    }

    /** Must run in the system context (memberships of all stores). */
    private List<OwnedStore> soleOwnerOf(UUID userId) {
        return jdbc.query("""
                select t.id, t.name from tenant_memberships m join tenants t on t.id = m.tenant_id
                where m.user_id = ? and m.role = 'OWNER' and m.status = 'ACTIVE' and t.status <> 'CLOSED'
                  and not exists (select 1 from tenant_memberships o where o.tenant_id = m.tenant_id and o.user_id <> m.user_id
                                  and o.role = 'OWNER' and o.status = 'ACTIVE')
                order by t.name
                """, (rs, i) -> new OwnedStore(rs.getObject(1, UUID.class), rs.getString(2)), userId);
    }
}
