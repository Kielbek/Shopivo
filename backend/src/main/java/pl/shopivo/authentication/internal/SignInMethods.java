package pl.shopivo.authentication.internal;

import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pl.shopivo.audit.AuditEntry;
import pl.shopivo.audit.AuditLog;
import pl.shopivo.shared.error.BusinessRuleException;
import pl.shopivo.users.UserAccounts;

/** How an account can sign in: with a password and/or through linked external accounts (Google). */
@Service
public class SignInMethods {

    private final UserAccounts users;
    private final OAuthIdentityRepository identities;
    private final AuditLog auditLog;

    SignInMethods(UserAccounts users, OAuthIdentityRepository identities, AuditLog auditLog) {
        this.users = users;
        this.identities = identities;
        this.auditLog = auditLog;
    }

    public record Linked(String provider, String email, Instant connectedAt) {
    }

    public record View(boolean password, List<Linked> providers) {
    }

    @Transactional(readOnly = true)
    public View of(UUID userId) {
        boolean password = users.credentialsById(userId).passwordHash() != null;
        List<Linked> linked = identities.findByUserIdOrderByCreatedAt(userId).stream()
                .map(i -> new Linked(i.getProvider(), i.getEmail(), i.getCreatedAt()))
                .toList();
        return new View(password, linked);
    }

    /** Disconnects the provider; only with a password, so the account never loses its last way in. */
    @Transactional
    public void unlink(UUID userId, String provider) {
        if (users.credentialsById(userId).passwordHash() == null) {
            throw new BusinessRuleException("LAST_SIGN_IN_METHOD",
                    "Najpierw ustaw hasło — inaczej nie będzie można zalogować się na to konto.");
        }
        var linked = identities.findByUserIdOrderByCreatedAt(userId).stream()
                .filter(i -> i.getProvider().equals(provider)).toList();
        if (!linked.isEmpty()) {
            identities.deleteAll(linked);
            auditLog.record(AuditEntry.platform("auth.oauth.unlinked", "user", userId).with(java.util.Map.of("provider", provider)));
        }
    }
}
