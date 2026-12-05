package pl.shopivo.blog.web;

import io.swagger.v3.oas.annotations.tags.Tag;
import java.time.Duration;
import java.util.List;
import java.util.UUID;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import pl.shopivo.blog.PlatformArticles;
import pl.shopivo.shared.security.SecurityUtils;

@RestController
@Tag(name = "Platform blog")
class BlogController {

    private final PlatformArticles articles;

    BlogController(PlatformArticles articles) {
        this.articles = articles;
    }

    // ------------------------------------------------------------------------------------------------ public

    @GetMapping("/api/v1/blog")
    ResponseEntity<List<PlatformArticles.Summary>> published() {
        return ResponseEntity.ok().cacheControl(CacheControl.maxAge(Duration.ofMinutes(1))).body(articles.published());
    }

    @GetMapping("/api/v1/blog/{slug}")
    ResponseEntity<PlatformArticles.Article> article(@PathVariable String slug) {
        return ResponseEntity.ok().cacheControl(CacheControl.maxAge(Duration.ofMinutes(1))).body(articles.publishedBySlug(slug));
    }

    // ------------------------------------------------------------------------------------------------ platform staff

    @GetMapping("/api/v1/admin/blog")
    List<PlatformArticles.Summary> all() {
        return articles.all();
    }

    @GetMapping("/api/v1/admin/blog/{id}")
    PlatformArticles.Article get(@PathVariable UUID id) {
        return articles.get(id);
    }

    @PostMapping("/api/v1/admin/blog")
    @PreAuthorize("hasRole('PLATFORM_ADMIN')")
    @ResponseStatus(HttpStatus.CREATED)
    PlatformArticles.Article create(@RequestBody PlatformArticles.Input body) {
        return articles.create(body, SecurityUtils.requireUser().id());
    }

    @PutMapping("/api/v1/admin/blog/{id}")
    @PreAuthorize("hasRole('PLATFORM_ADMIN')")
    PlatformArticles.Article update(@PathVariable UUID id, @RequestBody PlatformArticles.Input body) {
        return articles.update(id, body, SecurityUtils.requireUser().id());
    }

    @DeleteMapping("/api/v1/admin/blog/{id}")
    @PreAuthorize("hasRole('PLATFORM_ADMIN')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void delete(@PathVariable UUID id) {
        articles.delete(id);
    }
}
