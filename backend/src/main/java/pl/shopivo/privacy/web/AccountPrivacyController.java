package pl.shopivo.privacy.web;

import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.constraints.Size;
import java.util.Map;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import pl.shopivo.privacy.AccountPrivacy;
import pl.shopivo.shared.security.SecurityUtils;

@RestController
@RequestMapping("/api/v1/account/privacy")
@Tag(name = "Account")
class AccountPrivacyController {

    private final AccountPrivacy privacy;

    AccountPrivacyController(AccountPrivacy privacy) {
        this.privacy = privacy;
    }

    record Confirmation(@Size(max = 128) String password, @Size(max = 320) String email, @Size(max = 1000) String note) {
    }

    @GetMapping("/export")
    ResponseEntity<Map<String, Object>> export() {
        return ResponseEntity.ok().header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"sklepoo-moje-dane.json\"")
                .header(HttpHeaders.CACHE_CONTROL, "no-store").contentType(MediaType.APPLICATION_JSON)
                .body(privacy.export(SecurityUtils.requireUser().id()));
    }

    @GetMapping("/deletion")
    AccountPrivacy.DeletionStatus deletion() {
        return privacy.status(SecurityUtils.requireUser().id());
    }

    @PostMapping("/delete")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void delete(@RequestBody Confirmation body) {
        privacy.delete(SecurityUtils.requireUser().id(), body.password(), body.email());
    }

    @PostMapping("/deletion-request")
    @ResponseStatus(HttpStatus.ACCEPTED)
    void request(@RequestBody Confirmation body) {
        privacy.requestDeletion(SecurityUtils.requireUser().id(), body.password(), body.email(), body.note());
    }
}
