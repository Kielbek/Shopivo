package pl.shopivo.orders.web;

import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.transaction.support.TransactionTemplate;
import pl.shopivo.orders.Carts;
import pl.shopivo.orders.OrderModel.CartView;
import pl.shopivo.orders.OrderModel.OrderConfirmation;
import pl.shopivo.orders.OrderModel.PaymentMethod;
import pl.shopivo.orders.OrderModel.ShippingMethodView;
import pl.shopivo.orders.OnlinePayments;
import pl.shopivo.orders.OrderModel;
import pl.shopivo.orders.OrderPlacement;
import pl.shopivo.orders.Orders;
import pl.shopivo.orders.PaymentSettings;
import pl.shopivo.orders.ShippingMethods;
import pl.shopivo.shared.ratelimit.RateLimiter;
import pl.shopivo.shared.tenancy.TenantContext;
import pl.shopivo.stores.StorefrontTenants;

/**
 * Public cart and checkout API used by the storefront. The store comes from the Host header; the cart is addressed by
 * the secret token in {@code X-Cart-Token} (header, so it never appears in URLs or logs). No session/CSRF: the API holds
 * no ambient credentials.
 */
@RestController
@RequestMapping("/api/v1/storefront")
@Tag(name = "Storefront")
class StorefrontCheckoutController {

    private final StorefrontTenants storefront;
    private final Carts carts;
    private final OrderPlacement placement;
    private final Orders orders;
    private final ShippingMethods shipping;
    private final PaymentSettings payments;
    private final RateLimiter rateLimiter;
    private final pl.shopivo.shared.captcha.Captcha captcha;
    private final List<OnlinePayments> online;
    private final List<pl.shopivo.orders.ShippingCarriers> carriers;
    private final TransactionTemplate tx;

    private final pl.shopivo.stores.StoreCurrencies currencies;

    StorefrontCheckoutController(StorefrontTenants storefront, Carts carts, OrderPlacement placement, Orders orders,
            ShippingMethods shipping, PaymentSettings payments, RateLimiter rateLimiter, pl.shopivo.shared.captcha.Captcha captcha, TransactionTemplate tx,
            List<OnlinePayments> online, List<pl.shopivo.orders.ShippingCarriers> carriers, pl.shopivo.stores.StoreCurrencies currencies) {
        this.currencies = currencies;
        this.online = online;
        this.carriers = carriers;
        this.storefront = storefront;
        this.carts = carts;
        this.placement = placement;
        this.orders = orders;
        this.shipping = shipping;
        this.payments = payments;
        this.rateLimiter = rateLimiter;
        this.captcha = captcha;
        this.tx = tx;
    }

    /** {@code source}: the recommendation the product was picked from (SIMILAR, TOGETHER, CART, FOR_YOU, RECENT), if any. */
    record ItemRequest(@NotNull UUID variantId, @Min(1) @Max(999) int quantity,
            @jakarta.validation.constraints.Pattern(regexp = "SIMILAR|TOGETHER|CART|FOR_YOU|RECENT") String source) {
    }

    record QuantityRequest(@Min(0) @Max(999) int quantity) {
    }

    /**
     * {@code brand}: operator whose logo the storefront shows (online payments); {@code accepts}: payment means the operator
     * takes for sure (logos next to it). Both null/empty for offline methods.
     */
    record PaymentOption(PaymentMethod method, String label, long feeMinor, String brand, List<String> accepts) {

        PaymentOption(PaymentMethod method, String label, long feeMinor) {
            this(method, label, feeMinor, null, List.of());
        }
    }

    /** Payment means every supported operator accepts (cards everywhere; BLIK at the Polish operators). */
    private static List<String> accepts(String operator) {
        return switch (operator) {
            case "przelewy24", "payu", "tpay" -> List.of("blik", "visa", "mastercard");
            case "stripe" -> List.of("visa", "mastercard");
            default -> List.of();
        };
    }

    /** {@code countries}: where the active methods deliver (the checkout's country list), Poland first. */
    record CheckoutOptions(List<ShippingMethodView> shippingMethods, List<PaymentOption> paymentMethods, List<Country> countries) {
    }

    record Country(String code, String name) {
    }

    record CheckoutResult(long number, String orderToken, long totalMinor, String currency, String remainingCartToken) {
    }

    @PostMapping("/cart")
    @ResponseStatus(HttpStatus.CREATED)
    Carts.NewCart createCart(HttpServletRequest request) {
        UUID tenant = storefront.resolveForSale(request);
        rateLimiter.consume("cart-create:" + request.getRemoteAddr(), 30, Duration.ofMinutes(1));
        return inTenant(tenant, carts::create);
    }

    @GetMapping("/cart")
    CartView cart(HttpServletRequest request, @RequestHeader("X-Cart-Token") String token) {
        return inTenant(storefront.resolvePublished(request), () -> carts.view(token));
    }

    record Selection(@NotNull @jakarta.validation.constraints.Size(max = 100) List<@NotNull UUID> variantIds) {}

    @PatchMapping("/cart/selection")
    CartView select(HttpServletRequest request, @RequestHeader("X-Cart-Token") String token, @Valid @RequestBody Selection body) {
        return inTenant(storefront.resolvePublished(request), () -> carts.select(token, body.variantIds()));
    }

    @PostMapping("/cart/items")
    CartView addItem(HttpServletRequest request, @RequestHeader("X-Cart-Token") String token, @Valid @RequestBody ItemRequest item) {
        return inTenant(storefront.resolveForSale(request), () -> carts.add(token, item.variantId(), item.quantity(), item.source()));
    }

    record CodeRequest(@jakarta.validation.constraints.NotBlank @jakarta.validation.constraints.Size(max = 60) String code) {
    }

    /** Applies a discount code; limited per address (codes must not be guessable by trying). */
    @PostMapping("/cart/discount")
    CartView applyCode(HttpServletRequest request, @RequestHeader("X-Cart-Token") String token, @Valid @RequestBody CodeRequest body) {
        UUID tenant = storefront.resolveForSale(request);
        rateLimiter.consume("discount-code:" + request.getRemoteAddr(), 20, Duration.ofMinutes(10));
        return inTenant(tenant, () -> carts.applyCode(token, body.code()));
    }

    @org.springframework.web.bind.annotation.DeleteMapping("/cart/discount")
    CartView removeCode(HttpServletRequest request, @RequestHeader("X-Cart-Token") String token) {
        return inTenant(storefront.resolvePublished(request), () -> carts.removeCode(token));
    }

    /** The gift card is typed into the same field as a discount code (POST /cart/discount); this removes it. */
    @org.springframework.web.bind.annotation.DeleteMapping("/cart/gift-card")
    CartView removeGiftCard(HttpServletRequest request, @RequestHeader("X-Cart-Token") String token) {
        return inTenant(storefront.resolvePublished(request), () -> carts.removeGiftCard(token));
    }

    @PatchMapping("/cart/items/{variantId}")
    CartView updateItem(HttpServletRequest request, @RequestHeader("X-Cart-Token") String token, @PathVariable UUID variantId,
            @Valid @RequestBody QuantityRequest body) {
        return inTenant(storefront.resolveForSale(request), () -> carts.update(token, variantId, body.quantity()));
    }

    @GetMapping("/checkout/options")
    CheckoutOptions options(HttpServletRequest request) {
        return inTenant(storefront.resolveForSale(request), () -> {
            var settings = payments.current();
            List<PaymentOption> methods = new ArrayList<>();
            if (settings.bankTransferEnabled()) methods.add(new PaymentOption(PaymentMethod.BANK_TRANSFER, "Przelew tradycyjny", 0));
            // In an extra currency (Carts / OrderPlacement apply the same): no cash on delivery, online only where the operator takes it
            String currency = currencies.current();
            boolean foreign = currencies.foreign();
            if (settings.codEnabled() && !foreign) methods.add(new PaymentOption(PaymentMethod.COD, "Za pobraniem", settings.codFeeMinor()));
            online.stream().filter(o -> o.activeOperatorName().isPresent() && (!foreign || o.supportsCurrency(currency))).findFirst().ifPresent(o -> {
                String brand = o.activeOperatorId().orElse(null);
                methods.add(0, new PaymentOption(PaymentMethod.ONLINE, "Płatność online (" + o.activeOperatorName().orElseThrow() + ")", 0,
                        brand, brand == null ? List.of() : accepts(brand)));
            });
            List<ShippingMethodView> shippingMethods = shipping.list(true).stream()
                    .map(m -> m.carrier() == null ? m : m.withBrand(carriers.stream().flatMap(c -> c.brand(m.carrier()).stream()).findFirst().orElse(null)))
                    .toList();
            var served = shippingMethods.stream().flatMap(m -> m.countries().stream()).collect(java.util.stream.Collectors.toSet());
            List<Country> countries = pl.shopivo.orders.ShippingCountries.CODES.stream().filter(served::contains)
                    .map(c -> new Country(c, pl.shopivo.orders.ShippingCountries.name(c))).toList();
            return new CheckoutOptions(shippingMethods, methods, countries);
        });
    }

    @PostMapping("/checkout")
    @ResponseStatus(HttpStatus.CREATED)
    CheckoutResult checkout(HttpServletRequest request, @RequestHeader("X-Cart-Token") String token,
            @RequestBody OrderPlacement.CustomerInput input) {
        UUID tenant = storefront.resolveForSale(request);
        rateLimiter.consume("checkout:" + request.getRemoteAddr(), 10, Duration.ofMinutes(10));
        captcha.verify(request.getHeader("X-Captcha-Token"), request.getRemoteAddr());
        String session = null;
        if (request.getCookies() != null) {
            for (var c : request.getCookies()) if ("shopivo_customer".equals(c.getName())) session = c.getValue();
        }
        String accountSession = session;
        var placed = inTenant(tenant, () -> placement.checkout(token, input, accountSession, request.getHeader("X-Cart-Lines")));
        return new CheckoutResult(placed.number(), placed.publicToken(), placed.totalMinor(), placed.currency(), placed.remainingCartToken());
    }

    record PaymentRedirect(String redirectUrl) {
    }

    /** Starts (or retries) the online payment of an unpaid order; the customer is sent to the operator's page. */
    @PostMapping("/orders/pay")
    PaymentRedirect pay(HttpServletRequest request, @RequestHeader("X-Order-Token") String token) {
        UUID tenant = storefront.resolvePublished(request);
        rateLimiter.consume("order-pay:" + request.getRemoteAddr(), 20, Duration.ofMinutes(10));
        return TenantContext.callInTenant(tenant, () -> {
            OrderModel.OrderView order = tx.execute(s -> orders.byToken(token));
            if (order.paymentMethod() != PaymentMethod.ONLINE) {
                throw new pl.shopivo.shared.error.BusinessRuleException("NOT_ONLINE", "To zamówienie nie jest opłacane online.");
            }
            if (order.paymentStatus() != OrderModel.PaymentStatus.UNPAID || order.status() == OrderModel.OrderStatus.CANCELED) {
                throw new pl.shopivo.shared.error.BusinessRuleException("NOT_PAYABLE",
                        order.paymentStatus() == OrderModel.PaymentStatus.PAID ? "Zamówienie jest już opłacone." : "Zamówienie zostało anulowane.");
            }
            OnlinePayments provider = online.stream().filter(o -> o.activeOperatorName().isPresent()).findFirst()
                    .orElseThrow(() -> new pl.shopivo.shared.error.BusinessRuleException("PAYMENT_METHOD_UNAVAILABLE",
                            "Płatności online są chwilowo niedostępne. Skontaktuj się ze sklepem."));
            // No transaction around the operator call (network); the provider records the attempt itself.
            return new PaymentRedirect(provider.start(order, request.getRemoteAddr()));
        });
    }

    @GetMapping("/orders/status")
    OrderConfirmation order(HttpServletRequest request, @RequestHeader("X-Order-Token") String token) {
        UUID tenant = storefront.resolvePublished(request);
        // Back from the operator: if its notification has not arrived (yet), ask the operator directly.
        TenantContext.runInTenant(tenant, () -> {
            OrderModel.OrderView o = tx.execute(s -> orders.byToken(token));
            online.forEach(p -> p.refresh(o));
        });
        return inTenant(tenant, () -> orders.confirmation(token));
    }

    private <T> T inTenant(UUID tenant, java.util.function.Supplier<T> action) {
        return TenantContext.callInTenant(tenant, () -> tx.execute(s -> action.get()));
    }
}
