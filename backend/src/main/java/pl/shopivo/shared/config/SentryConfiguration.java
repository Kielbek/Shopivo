package pl.shopivo.shared.config;

import io.sentry.SentryOptions;
import io.sentry.protocol.Request;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * Keeps personal and secret data out of error reports even if the SDK defaults change: the request is reduced to its
 * method and path (no query string with tokens, no headers, cookies or body) and the user to nothing.
 */
@Configuration(proxyBeanMethods = false)
class SentryConfiguration {

    @Bean
    SentryOptions.BeforeSendCallback shopivoSentryScrubber() {
        return (event, hint) -> {
            Request request = event.getRequest();
            if (request != null) {
                Request clean = new Request();
                clean.setMethod(request.getMethod());
                String url = request.getUrl();
                clean.setUrl(url == null ? null : url.replaceAll("\\?.*$", ""));
                event.setRequest(clean);
            }
            event.setUser(null);
            event.setServerName(null);
            return event;
        };
    }

    @Bean
    SentryOptions.BeforeBreadcrumbCallback shopivoSentryBreadcrumbs() {
        // Breadcrumbs come from log lines (already free of personal data) and HTTP calls; drop URLs with query strings
        return (breadcrumb, hint) -> {
            Object url = breadcrumb.getData("url");
            if (url instanceof String s && s.contains("?")) breadcrumb.setData("url", s.substring(0, s.indexOf('?')));
            return breadcrumb;
        };
    }
}
