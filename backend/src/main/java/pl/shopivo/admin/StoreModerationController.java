package pl.shopivo.admin;

import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import pl.shopivo.shared.security.SecurityUtils;

/** "Moderacja": the queue of stores to look at, and notes and decisions on a store's card. Staff only. */
@RestController
@RequestMapping("/api/v1/admin")
@Tag(name = "Admin: moderacja sklepów")
class StoreModerationController {

    record NoteRequest(String body) {
    }

    record DecisionRequest(StoreModeration.Kind kind, String body) {
    }

    private final StoreModeration moderation;

    StoreModerationController(StoreModeration moderation) {
        this.moderation = moderation;
    }

    @GetMapping("/moderation")
    StoreModeration.Queue queue() {
        return moderation.queue();
    }

    @GetMapping("/tenants/{tenantId}/moderation")
    StoreModeration.StoreModerationView store(@PathVariable UUID tenantId) {
        return moderation.of(tenantId);
    }

    @PostMapping("/tenants/{tenantId}/moderation/notes")
    @ResponseStatus(HttpStatus.CREATED)
    StoreModeration.Event note(@PathVariable UUID tenantId, @RequestBody NoteRequest request) {
        return moderation.note(tenantId, request.body(), SecurityUtils.requireUser().id());
    }

    @PostMapping("/tenants/{tenantId}/moderation/decisions")
    @PreAuthorize("hasRole('PLATFORM_ADMIN')")
    @ResponseStatus(HttpStatus.CREATED)
    StoreModeration.Event decide(@PathVariable UUID tenantId, @RequestBody DecisionRequest request) {
        return moderation.decide(tenantId, request.kind(), request.body(), SecurityUtils.requireUser().id());
    }
}
