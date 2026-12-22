package pl.shopivo.authentication.internal;

import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pl.shopivo.users.UserAccounts;

/** How an account can sign in: with a password and/or through linked external accounts (Google). */
@Service
public class SignInMethods {

    private final UserAccounts users;
    private final OAuthIdentityRepository identities;

    SignInMethods(UserAccounts users, OAuthIdentityRepository identities) {
        this.users = users;
        this.identities = identities;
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
}
