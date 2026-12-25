package pl.shopivo.shared.web;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;
import pl.shopivo.shared.tenancy.CurrencyContext;

/** The customer's currency and language live for one request only (it is bound when the storefront resolves the store). */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE)
public class CurrencyContextFilter extends OncePerRequestFilter {

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        CurrencyContext.clear();
        pl.shopivo.shared.tenancy.LanguageContext.clear();
        try {
            chain.doFilter(request, response);
        } finally {
            CurrencyContext.clear();
            pl.shopivo.shared.tenancy.LanguageContext.clear();
        }
    }
}
