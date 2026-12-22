package pl.shopivo.shared.config;

import java.util.List;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.converter.HttpMessageConverter;
import org.springframework.http.converter.json.AbstractJackson2HttpMessageConverter;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

/**
 * The API speaks JSON through Jackson 3 only. Jackson 2 is on the classpath solely as an internal dependency of the
 * Anthropic SDK, and Spring MVC registers a Jackson 2 converter for it as well, asking it about every response it
 * writes. On Java 21 that converter's synchronized serializer cache pins virtual threads: with a few parallel
 * requests after start-up all carrier threads ended up blocked on it and the whole backend stopped answering
 * (seen twice in dev; thread dumps showed every request handler waiting in Jackson 2's SerializerCache). Removing
 * the converter takes that lock off the request path; nothing used it, as Jackson 3 answers first.
 */
@Configuration(proxyBeanMethods = false)
class JsonConverters implements WebMvcConfigurer {

    @Override
    public void extendMessageConverters(List<HttpMessageConverter<?>> converters) {
        converters.removeIf(AbstractJackson2HttpMessageConverter.class::isInstance);
    }
}
