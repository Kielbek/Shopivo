package pl.shopivo.contact.web;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import pl.shopivo.contact.OperatorDetails;
import pl.shopivo.shared.security.SecurityUtils;

/** Operator data in the admin panel: platform staff read it, only the platform admin changes it. */
@RestController
@RequestMapping("/api/v1/admin/operator")
class AdminOperatorController {

    private final OperatorDetails operator;

    AdminOperatorController(OperatorDetails operator) {
        this.operator = operator;
    }

    @GetMapping
    OperatorDetails.State state() {
        return operator.state();
    }

    @PutMapping
    @PreAuthorize("hasRole('PLATFORM_ADMIN')")
    OperatorDetails.State save(@RequestBody OperatorDetails.Operator body) {
        return operator.save(body, SecurityUtils.requireUser().id());
    }

    @DeleteMapping
    @PreAuthorize("hasRole('PLATFORM_ADMIN')")
    OperatorDetails.State reset() {
        return operator.reset(SecurityUtils.requireUser().id());
    }
}
