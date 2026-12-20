package pl.shopivo.maintenance;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;
import pl.shopivo.shared.error.ProblemDetails;
import tools.jackson.databind.json.JsonMapper;

/**
 * While maintenance is on, refuses writes to the API with 503 and {@code Retry-After}. Still allowed: the admin API
 * (to turn it off), signing in and out, payment operators' webhooks (a payment must not be lost) and the store's visit
 * beacon. Reading is never refused.
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE + 30)
class MaintenanceFilter extends OncePerRequestFilter {

    private final Maintenance maintenance;
    private final JsonMapper jsonMapper;

    MaintenanceFilter(Maintenance maintenance, JsonMapper jsonMapper) {
        this.maintenance = maintenance;
        this.jsonMapper = jsonMapper;
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        String m = request.getMethod();
        return "GET".equals(m) || "HEAD".equals(m) || "OPTIONS".equals(m) || !request.getRequestURI().startsWith("/api/")
                || allowed(request.getRequestURI());
    }

    static boolean allowed(String path) {
        return path.startsWith("/api/v1/admin/") || path.equals("/api/v1/admin") || path.startsWith("/api/v1/auth/")
                || path.startsWith("/api/v1/webhooks/") || path.equals("/api/v1/storefront/visits");
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        Maintenance.State state = maintenance.state();
        if (!state.enabled()) {
            chain.doFilter(request, response);
            return;
        }
        response.setStatus(HttpStatus.SERVICE_UNAVAILABLE.value());
        response.setHeader("Retry-After", String.valueOf(maintenance.retryAfterSeconds(state)));
        response.setContentType(MediaType.APPLICATION_PROBLEM_JSON_VALUE);
        response.setCharacterEncoding("UTF-8");
        jsonMapper.writeValue(response.getOutputStream(), ProblemDetails.of(HttpStatus.SERVICE_UNAVAILABLE, "MAINTENANCE", maintenance.refusal(state)));
    }
}
