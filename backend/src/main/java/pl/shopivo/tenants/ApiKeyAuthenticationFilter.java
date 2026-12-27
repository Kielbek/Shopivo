package pl.shopivo.tenants;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.slf4j.MDC;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ProblemDetail;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;
import pl.shopivo.shared.error.ProblemDetails;
import pl.shopivo.shared.security.CurrentUser;
import pl.shopivo.shared.tenancy.TenantContext;
import pl.shopivo.users.UserAccounts;
import pl.shopivo.users.UserCredentials;
import pl.shopivo.users.UserStatus;
import tools.jackson.databind.json.JsonMapper;

/**
 * Authenticates {@code Authorization: Bearer shpk_…} on {@code /api/v1/tenants/{tenantId}/**}. The key must belong to
 * the store in the path, and its creator must still be an active member; the request then runs as that member with
 * the key's permissions ({@link TenantAccessFilter} narrows the role). A key never reaches the team, billing, API keys
 * or webhook settings, and the session cookie is ignored when a key is sent.
 */
public class ApiKeyAuthenticationFilter extends OncePerRequestFilter {

    public static final String SCOPES_ATTRIBUTE = ApiKeyAuthenticationFilter.class.getName() + ".scopes";
    private static final Pattern TENANT_PATH = Pattern.compile("^/api/v1/tenants/([0-9a-fA-F-]{36})(/.*)?$");
    private static final List<String> PANEL_ONLY = List.of("/api-keys", "/webhooks", "/members", "/invitations", "/subscription", "/audit-logs");

    private final ApiKeys keys;
    private final TenantMemberships memberships;
    private final UserAccounts users;
    private final JsonMapper jsonMapper;

    public ApiKeyAuthenticationFilter(ApiKeys keys, TenantMemberships memberships, UserAccounts users, JsonMapper jsonMapper) {
        this.keys = keys;
        this.memberships = memberships;
        this.users = users;
        this.jsonMapper = jsonMapper;
    }

    /** True for requests carrying an API key — they hold no ambient credentials, so CSRF does not apply. */
    public static boolean hasApiKey(HttpServletRequest request) {
        String header = request.getHeader("Authorization");
        return header != null && header.startsWith("Bearer " + ApiKeys.TOKEN_PREFIX);
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        return !hasApiKey(request);
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        SecurityContextHolder.clearContext();
        Matcher m = TENANT_PATH.matcher(request.getRequestURI());
        if (!m.matches()) {
            problem(response, HttpStatus.FORBIDDEN, "API_KEY_PATH", "Klucz API działa tylko z adresami sklepu: /api/v1/tenants/{id}/…");
            return;
        }
        String rest = m.group(2) == null ? "" : m.group(2);
        if (PANEL_ONLY.stream().anyMatch(p -> rest.equals(p) || rest.startsWith(p + "/"))) {
            problem(response, HttpStatus.FORBIDDEN, "API_KEY_PANEL_ONLY", "To ustawienie można zmienić tylko w panelu, nie kluczem API.");
            return;
        }
        UUID tenantId = UUID.fromString(m.group(1));
        String token = request.getHeader("Authorization").substring("Bearer ".length()).trim();
        Optional<ApiKeys.Resolved> key = keys.resolve(tenantId, token);
        // Membership rows are visible to their own user (RLS): check as the key's creator.
        key.ifPresent(k -> TenantContext.bindUser(k.createdBy()));
        Optional<UserCredentials> creator = key.map(k -> users.credentialsById(k.createdBy()))
                .filter(u -> u.status() == UserStatus.ACTIVE)
                .filter(u -> memberships.findActiveMembership(u.id(), tenantId).isPresent());
        if (key.isEmpty() || creator.isEmpty()) {
            problem(response, HttpStatus.UNAUTHORIZED, "INVALID_API_KEY", "Klucz API jest nieprawidłowy albo został odwołany.");
            return;
        }
        if (!keys.planAllows(tenantId)) {
            problem(response, HttpStatus.PAYMENT_REQUIRED, "FEATURE_NOT_IN_PLAN", "API sklepu nie jest dostępne w obecnym planie.");
            return;
        }
        keys.touch(key.get());
        CurrentUser principal = new CurrentUser(creator.get().id(), creator.get().email(), null, null, false);
        SecurityContext context = SecurityContextHolder.createEmptyContext();
        context.setAuthentication(UsernamePasswordAuthenticationToken.authenticated(principal, null,
                List.of(new SimpleGrantedAuthority("ROLE_USER"), new SimpleGrantedAuthority("ROLE_API_KEY"))));
        SecurityContextHolder.setContext(context);
        request.setAttribute(SCOPES_ATTRIBUTE, key.get().scopes());
        TenantContext.bindUser(principal.id());
        MDC.put("userId", principal.id().toString());
        MDC.put("apiKeyId", key.get().id().toString());
        try {
            chain.doFilter(request, response);
        } finally {
            MDC.remove("apiKeyId");
        }
    }

    private void problem(HttpServletResponse response, HttpStatus status, String code, String detail) throws IOException {
        ProblemDetail problem = ProblemDetails.of(status, code, detail);
        response.setStatus(status.value());
        response.setContentType(MediaType.APPLICATION_PROBLEM_JSON_VALUE);
        response.setCharacterEncoding("UTF-8");
        jsonMapper.writeValue(response.getOutputStream(), problem);
    }
}
