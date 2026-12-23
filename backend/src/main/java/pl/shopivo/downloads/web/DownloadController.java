package pl.shopivo.downloads.web;

import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.util.HtmlUtils;
import pl.shopivo.downloads.DigitalFiles;
import pl.shopivo.shared.error.ApiException;
import pl.shopivo.shared.ratelimit.RateLimiter;
import pl.shopivo.shared.tenancy.TenantContext;
import pl.shopivo.stores.StorefrontTenants;

/**
 * The buyer's download link (opened from the e-mail, through the store's address). Streams the file as an attachment;
 * when the link cannot be used, a short page explains why. The store does not need to be published: bought files stay
 * available while the store is paused.
 */
@RestController
@Tag(name = "Storefront downloads")
class DownloadController {

    private final DigitalFiles files;
    private final StorefrontTenants storefront;
    private final RateLimiter rateLimiter;

    DownloadController(DigitalFiles files, StorefrontTenants storefront, RateLimiter rateLimiter) {
        this.files = files;
        this.storefront = storefront;
        this.rateLimiter = rateLimiter;
    }

    @GetMapping("/api/v1/storefront/downloads/{token}/{fileId}")
    void download(@PathVariable String token, @PathVariable UUID fileId, HttpServletRequest request, HttpServletResponse response)
            throws IOException {
        UUID tenant = storefront.resolve(request);
        DigitalFiles.Download d;
        try {
            rateLimiter.consume("download-ip:" + request.getRemoteAddr(), 30, Duration.ofMinutes(10));
            d = TenantContext.callInTenant(tenant, () -> files.take(token, fileId));
        } catch (ApiException e) {
            page(response, e.status(), e.getMessage());
            return;
        }
        InputStream in = files.open(d).orElse(null);
        if (in == null) {
            page(response, HttpStatus.NOT_FOUND, "Ten plik nie jest już dostępny. Napisz do sklepu.");
            return;
        }
        try (in; OutputStream out = response.getOutputStream()) {
            response.setStatus(200);
            response.setContentType("application/octet-stream");
            response.setContentLengthLong(d.sizeBytes());
            response.setHeader("Content-Disposition", "attachment; filename=\"" + d.name().replaceAll("[^\\x20-\\x7E]|\"", "_")
                    + "\"; filename*=UTF-8''" + URLEncoder.encode(d.name(), StandardCharsets.UTF_8).replace("+", "%20"));
            response.setHeader("Cache-Control", "private, no-store");
            response.setHeader("X-Content-Type-Options", "nosniff");
            in.transferTo(out);
        }
    }

    private static void page(HttpServletResponse response, HttpStatus status, String message) throws IOException {
        response.setStatus(status.value());
        response.setContentType("text/html;charset=UTF-8");
        response.setHeader("Cache-Control", "no-store");
        response.setHeader("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'");
        response.getWriter().write("""
                <!doctype html><html lang="pl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
                <meta name="robots" content="noindex"><title>Pobieranie pliku</title>
                <style>body{margin:0;font:16px/1.6 system-ui,-apple-system,'Segoe UI',sans-serif;color:#1d1d1b;background:#f7f7f5}
                main{max-width:480px;margin:18vh auto 0;padding:0 24px}h1{font-size:22px;margin:0 0 8px}p{margin:0 0 20px;color:#55554f}
                a{color:#1d1d1b}</style></head><body><main><h1>Nie można pobrać pliku</h1><p>%s</p><p><a href="/">Przejdź do sklepu</a></p></main></body></html>
                """.formatted(HtmlUtils.htmlEscape(message)));
    }
}
