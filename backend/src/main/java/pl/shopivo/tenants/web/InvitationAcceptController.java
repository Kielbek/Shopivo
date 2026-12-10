package pl.shopivo.tenants.web;

import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;
import pl.shopivo.shared.security.SecurityUtils;
import pl.shopivo.tenants.IncomingInvitation;
import pl.shopivo.tenants.TenantInvitations;

@RestController
@Tag(name = "Team")
class InvitationAcceptController {

    private final TenantInvitations invitations;

    InvitationAcceptController(TenantInvitations invitations) {
        this.invitations = invitations;
    }

    record AcceptRequest(@NotBlank @Size(max = 100) String token) {
    }

    record AcceptResponse(UUID tenantId) {
    }

    @PostMapping("/api/v1/invitations/accept")
    AcceptResponse accept(@Valid @RequestBody AcceptRequest request) {
        return new AcceptResponse(invitations.accept(request.token(), SecurityUtils.requireUser()));
    }

    /** Pending invitations addressed to the logged-in user's e-mail (the panel's notifications). */
    @GetMapping("/api/v1/invitations/mine")
    List<IncomingInvitation> mine() {
        return invitations.incoming(SecurityUtils.requireUser());
    }

    @PostMapping("/api/v1/invitations/{id}/accept")
    AcceptResponse acceptById(@PathVariable UUID id) {
        return new AcceptResponse(invitations.accept(id, SecurityUtils.requireUser()));
    }

    @PostMapping("/api/v1/invitations/{id}/decline")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void decline(@PathVariable UUID id) {
        invitations.decline(id, SecurityUtils.requireUser());
    }
}
