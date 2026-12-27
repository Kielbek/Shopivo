package pl.shopivo.orders.web;

import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import pl.shopivo.orders.GiftCards;
import pl.shopivo.orders.GiftCards.Detail;
import pl.shopivo.orders.GiftCards.GiftCardView;
import pl.shopivo.orders.GiftCards.IssueInput;
import pl.shopivo.orders.GiftCards.Issued;
import pl.shopivo.shared.plan.PlanFeature;
import pl.shopivo.shared.plan.RequiresPlanFeature;
import pl.shopivo.shared.security.SecurityUtils;

/**
 * Gift cards of a store (panel "Promocje → Karty podarunkowe"). Issuing needs the marketing tools of the plan; looking
 * them up does not (cards already given out keep working after a downgrade). The tenant comes from the verified membership.
 */
@RestController
@RequestMapping("/api/v1/tenants/{tenantId}/gift-cards")
@Tag(name = "Orders")
class GiftCardsController {

    private final GiftCards giftCards;

    GiftCardsController(GiftCards giftCards) {
        this.giftCards = giftCards;
    }

    record AdjustRequest(long deltaMinor, @Size(max = 300) String note) {
    }

    record ExpiryRequest(LocalDate expiresOn) {
    }

    record SendRequest(@Size(max = 320) String email) {
    }

    @GetMapping
    @PreAuthorize("@tenantAccess.can('ORDERS_READ')")
    List<GiftCardView> list(@PathVariable UUID tenantId, @RequestParam(required = false) String q,
            @RequestParam(required = false) GiftCards.Status status) {
        return giftCards.list(q, status);
    }

    @GetMapping("/{id}")
    @PreAuthorize("@tenantAccess.can('ORDERS_READ')")
    Detail get(@PathVariable UUID tenantId, @PathVariable UUID id) {
        return giftCards.detail(id);
    }

    @PostMapping
    @PreAuthorize("@tenantAccess.can('ORDERS_WRITE')")
    @RequiresPlanFeature(PlanFeature.MARKETING_TOOLS)
    @ResponseStatus(HttpStatus.CREATED)
    Issued issue(@PathVariable UUID tenantId, @RequestBody IssueInput input) {
        return giftCards.issue(input, SecurityUtils.requireUser().id());
    }

    @PostMapping("/{id}/adjust")
    @PreAuthorize("@tenantAccess.can('ORDERS_WRITE')")
    Detail adjust(@PathVariable UUID tenantId, @PathVariable UUID id, @RequestBody AdjustRequest body) {
        return giftCards.adjust(id, body.deltaMinor(), body.note(), SecurityUtils.requireUser().id());
    }

    @PostMapping("/{id}/disable")
    @PreAuthorize("@tenantAccess.can('ORDERS_WRITE')")
    Detail disable(@PathVariable UUID tenantId, @PathVariable UUID id) {
        return giftCards.setDisabled(id, true);
    }

    @PostMapping("/{id}/enable")
    @PreAuthorize("@tenantAccess.can('ORDERS_WRITE')")
    Detail enable(@PathVariable UUID tenantId, @PathVariable UUID id) {
        return giftCards.setDisabled(id, false);
    }

    @PutMapping("/{id}/expiry")
    @PreAuthorize("@tenantAccess.can('ORDERS_WRITE')")
    Detail expiry(@PathVariable UUID tenantId, @PathVariable UUID id, @RequestBody ExpiryRequest body) {
        return giftCards.setExpiry(id, body.expiresOn());
    }

    @PostMapping("/{id}/send")
    @PreAuthorize("@tenantAccess.can('ORDERS_WRITE')")
    Detail send(@PathVariable UUID tenantId, @PathVariable UUID id, @RequestBody(required = false) SendRequest body) {
        return giftCards.resend(id, body == null ? null : body.email());
    }

    /** Cards bought with an order (order detail). */
    @GetMapping("/by-order/{orderId}")
    @PreAuthorize("@tenantAccess.can('ORDERS_READ')")
    List<GiftCardView> ofOrder(@PathVariable UUID tenantId, @PathVariable UUID orderId) {
        return giftCards.ofOrder(orderId);
    }
}
