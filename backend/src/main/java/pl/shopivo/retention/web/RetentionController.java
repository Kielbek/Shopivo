package pl.shopivo.retention.web;

import java.util.UUID;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import pl.shopivo.retention.RetentionEmails;

/** Settings of the store's automatic marketing e-mails (welcome code, "we miss you"). */
@RestController
@RequestMapping("/api/v1/tenants/{tenantId}/marketing/retention")
class RetentionController {

    private final RetentionEmails emails;

    RetentionController(RetentionEmails emails) {
        this.emails = emails;
    }

    @GetMapping
    @PreAuthorize("@tenantAccess.can('MARKETING_WRITE')")
    RetentionEmails.Settings settings(@PathVariable UUID tenantId) {
        return emails.settings();
    }

    @PutMapping
    @PreAuthorize("@tenantAccess.can('MARKETING_WRITE')")
    RetentionEmails.Settings configure(@PathVariable UUID tenantId, @RequestBody RetentionEmails.Input body) {
        return emails.configure(body);
    }
}
