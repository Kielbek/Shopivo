package pl.shopivo.loyalty.web;

import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.List;
import java.util.UUID;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import pl.shopivo.loyalty.Loyalty;
import pl.shopivo.shared.error.NotFoundException;
import pl.shopivo.shared.security.SecurityUtils;

/** The store's loyalty programme in the panel: settings, customers with points, corrections. */
@RestController
@RequestMapping("/api/v1/tenants/{tenantId}/loyalty")
@Tag(name = "Marketing")
class LoyaltyController {

    private final Loyalty loyalty;

    LoyaltyController(Loyalty loyalty) {
        this.loyalty = loyalty;
    }

    record AdjustRequest(int points, String note) {
    }

    @GetMapping("/settings")
    @PreAuthorize("@tenantAccess.can('CUSTOMERS_READ')")
    Loyalty.Settings settings(@PathVariable UUID tenantId) {
        return loyalty.settings();
    }

    @PutMapping("/settings")
    @PreAuthorize("@tenantAccess.can('MARKETING_WRITE')")
    Loyalty.Settings configure(@PathVariable UUID tenantId, @RequestBody Loyalty.Settings body) {
        return loyalty.configure(body);
    }

    @GetMapping("/members")
    @PreAuthorize("@tenantAccess.can('CUSTOMERS_READ')")
    List<Loyalty.Member> members(@PathVariable UUID tenantId, @RequestParam(required = false) String q) {
        return loyalty.members(q);
    }

    @GetMapping("/members/{accountId}")
    @PreAuthorize("@tenantAccess.can('CUSTOMERS_READ')")
    Loyalty.MemberDetail member(@PathVariable UUID tenantId, @PathVariable UUID accountId) {
        return loyalty.member(accountId);
    }

    /** The customer of an e-mail address (customer page in the panel); 404 without an account. */
    @GetMapping("/by-email")
    @PreAuthorize("@tenantAccess.can('CUSTOMERS_READ')")
    Loyalty.MemberDetail byEmail(@PathVariable UUID tenantId, @RequestParam String email) {
        Loyalty.MemberDetail d = loyalty.forEmail(email);
        if (d == null) throw new NotFoundException("Ten klient nie ma konta w sklepie.");
        return d;
    }

    record CardRequest(String card) {}
    record SaleRequest(long amountMinor, String receipt, int expectedPoints) {}

    @PostMapping("/card")
    @PreAuthorize("@tenantAccess.can('CUSTOMERS_READ')")
    Loyalty.MemberDetail card(@PathVariable UUID tenantId, @RequestBody CardRequest body) {
        return loyalty.byCard(body.card());
    }

    @PostMapping("/members/{accountId}/sales")
    @PreAuthorize("@tenantAccess.can('CUSTOMERS_WRITE') and @tenantAccess.can('CUSTOMERS_READ')")
    Loyalty.MemberDetail sale(@PathVariable UUID tenantId, @PathVariable UUID accountId, @RequestBody SaleRequest body) {
        return loyalty.sale(accountId, body.amountMinor(), body.receipt(), body.expectedPoints(), SecurityUtils.requireUser().id());
    }

    @PostMapping("/members/{accountId}/adjust")
    @PreAuthorize("@tenantAccess.can('CUSTOMERS_WRITE')")
    Loyalty.MemberDetail adjust(@PathVariable UUID tenantId, @PathVariable UUID accountId, @RequestBody AdjustRequest body) {
        return loyalty.adjust(accountId, body.points(), body.note(), SecurityUtils.requireUser().id());
    }
}
