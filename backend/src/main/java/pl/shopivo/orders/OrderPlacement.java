package pl.shopivo.orders;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Pattern;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pl.shopivo.catalog.CatalogLookup;
import pl.shopivo.catalog.CatalogLookup.VariantSnapshot;
import pl.shopivo.catalog.Inventory;
import pl.shopivo.catalog.ProductStatus;
import pl.shopivo.catalog.ProductType;
import pl.shopivo.customers.Customers;
import pl.shopivo.orders.OrderModel.Address;
import pl.shopivo.orders.OrderModel.Billing;
import pl.shopivo.orders.OrderModel.PaymentMethod;
import pl.shopivo.orders.OrderModel.PaymentSettingsView;
import pl.shopivo.orders.OrderModel.ShippingMethodView;
import pl.shopivo.orders.OrderModel.ShippingType;
import pl.shopivo.orders.OrderModel.Source;
import pl.shopivo.shared.crypto.Tokens;
import pl.shopivo.shared.error.BusinessRuleException;
import pl.shopivo.shared.error.ConflictException;
import pl.shopivo.shared.persistence.UuidV7;
import pl.shopivo.shared.tenancy.TenantContext;
import pl.shopivo.shared.usage.UsageRecorder;
import pl.shopivo.stores.Stores;
import pl.shopivo.stores.TaxIds;
import tools.jackson.databind.json.JsonMapper;

/**
 * Turns lines + customer data into an order in one transaction: validates everything server-side (prices come from
 * the catalogue), reserves stock (row-level atomic updates — two customers cannot buy the last item twice), computes
 * totals with VAT, assigns the per-store number and updates the customer record.
 */
@Service
public class OrderPlacement {

    static final Pattern EMAIL = Pattern.compile("^[^@\\s]{1,64}@[^@\\s]+\\.[^@\\s]{2,}$");
    static final Pattern PHONE = Pattern.compile("^\\+?[0-9 ()-]{6,30}$");
    /** Shipping and the COD fee are taxed at the standard rate (simplification documented in ARCHITECTURE.md). */
    static final int SERVICE_VAT_BPS = 2300;

    private final JdbcTemplate jdbc;
    private final CatalogLookup catalog;
    private final Inventory inventory;
    private final ShippingMethods shippingMethods;
    private final PaymentSettings paymentSettings;
    private final Customers customers;
    private final Carts carts;
    private final Stores stores;
    private final List<UsageRecorder> usage;
    private final ApplicationEventPublisher events;
    private final JsonMapper json;
    private final pl.shopivo.content.LegalDocuments legal;
    private final List<OnlinePayments> online;
    private final org.springframework.beans.factory.ObjectProvider<ShippingCarriers> carriers;
    private final DiscountCodes codes;
    private final pl.shopivo.stores.StorePreferences preferences;
    private final pl.shopivo.customers.CustomerAccountLookup accountLookup;
    private final GiftCards giftCards;

    private final pl.shopivo.stores.StoreCurrencies currencies;
    private final pl.shopivo.stores.ExchangeRates rates;
    private final pl.shopivo.stores.OssVat oss;

    OrderPlacement(JdbcTemplate jdbc, CatalogLookup catalog, Inventory inventory, ShippingMethods shippingMethods,
            PaymentSettings paymentSettings, Customers customers, Carts carts, Stores stores, List<UsageRecorder> usage,
            ApplicationEventPublisher events, JsonMapper json, pl.shopivo.content.LegalDocuments legal,
            List<OnlinePayments> online, org.springframework.beans.factory.ObjectProvider<ShippingCarriers> carriers, DiscountCodes codes,
            pl.shopivo.stores.StorePreferences preferences, pl.shopivo.customers.CustomerAccountLookup accountLookup, GiftCards giftCards,
            pl.shopivo.stores.StoreCurrencies currencies, pl.shopivo.stores.ExchangeRates rates, pl.shopivo.stores.OssVat oss) {
        this.oss = oss;
        this.currencies = currencies;
        this.rates = rates;
        this.giftCards = giftCards;
        this.accountLookup = accountLookup;
        this.preferences = preferences;
        this.codes = codes;
        this.carriers = carriers;
        this.online = online;
        this.legal = legal;
        this.jdbc = jdbc;
        this.catalog = catalog;
        this.inventory = inventory;
        this.shippingMethods = shippingMethods;
        this.paymentSettings = paymentSettings;
        this.customers = customers;
        this.carts = carts;
        this.stores = stores;
        this.usage = usage;
        this.events = events;
        this.json = json;
    }

    public record LineInput(UUID variantId, int quantity) {
    }

    public record CustomerInput(String email, String phone, String firstName, String lastName, Address shippingAddress,
            Billing billing, UUID shippingMethodId, PaymentMethod paymentMethod, String customerNote, boolean termsAccepted,
            boolean marketingConsent, String pickupPointCode, Long expectedSubtotalMinor, Long expectedDiscountMinor, Boolean ageConfirmed,
            String giftMessage, Boolean giftWrap, Long expectedGiftCardMinor) {

        public CustomerInput(String email, String phone, String firstName, String lastName, Address shippingAddress, Billing billing,
                UUID shippingMethodId, PaymentMethod paymentMethod, String customerNote, boolean termsAccepted, boolean marketingConsent,
                String pickupPointCode, Long expectedSubtotalMinor, Long expectedDiscountMinor, Boolean ageConfirmed, String giftMessage,
                Boolean giftWrap) {
            this(email, phone, firstName, lastName, shippingAddress, billing, shippingMethodId, paymentMethod, customerNote, termsAccepted,
                    marketingConsent, pickupPointCode, expectedSubtotalMinor, expectedDiscountMinor, ageConfirmed, giftMessage, giftWrap, null);
        }

        public CustomerInput(String email, String phone, String firstName, String lastName, Address shippingAddress, Billing billing,
                UUID shippingMethodId, PaymentMethod paymentMethod, String customerNote, boolean termsAccepted, boolean marketingConsent,
                String pickupPointCode, Long expectedSubtotalMinor, Long expectedDiscountMinor, Boolean ageConfirmed, String giftMessage) {
            this(email, phone, firstName, lastName, shippingAddress, billing, shippingMethodId, paymentMethod, customerNote, termsAccepted,
                    marketingConsent, pickupPointCode, expectedSubtotalMinor, expectedDiscountMinor, ageConfirmed, giftMessage, null, null);
        }

        public CustomerInput(String email, String phone, String firstName, String lastName, Address shippingAddress, Billing billing,
                UUID shippingMethodId, PaymentMethod paymentMethod, String customerNote, boolean termsAccepted, boolean marketingConsent,
                String pickupPointCode, Long expectedSubtotalMinor, Long expectedDiscountMinor, Boolean ageConfirmed) {
            this(email, phone, firstName, lastName, shippingAddress, billing, shippingMethodId, paymentMethod, customerNote, termsAccepted,
                    marketingConsent, pickupPointCode, expectedSubtotalMinor, expectedDiscountMinor, ageConfirmed, null);
        }

        public CustomerInput(String email, String phone, String firstName, String lastName, Address shippingAddress, Billing billing,
                UUID shippingMethodId, PaymentMethod paymentMethod, String customerNote, boolean termsAccepted, boolean marketingConsent,
                String pickupPointCode, Long expectedSubtotalMinor, Long expectedDiscountMinor) {
            this(email, phone, firstName, lastName, shippingAddress, billing, shippingMethodId, paymentMethod, customerNote, termsAccepted,
                    marketingConsent, pickupPointCode, expectedSubtotalMinor, expectedDiscountMinor, null, null);
        }

        public CustomerInput(String email, String phone, String firstName, String lastName, Address shippingAddress, Billing billing,
                UUID shippingMethodId, PaymentMethod paymentMethod, String customerNote, boolean termsAccepted, boolean marketingConsent,
                String pickupPointCode) {
            this(email, phone, firstName, lastName, shippingAddress, billing, shippingMethodId, paymentMethod, customerNote, termsAccepted,
                    marketingConsent, pickupPointCode, null, null);
        }
    }

    /** {@code publicToken} is shown to the customer once (order status page); only its hash is stored. */
    public record Placed(UUID orderId, long number, String publicToken, long totalMinor, String currency, String remainingCartToken) {
        public Placed(UUID orderId, long number, String publicToken, long totalMinor, String currency) {
            this(orderId, number, publicToken, totalMinor, currency, null);
        }
    }

    /** Storefront checkout of a cart by a guest (converts it). */
    @Transactional
    public Placed checkout(String cartToken, CustomerInput customer) {
        return checkout(cartToken, customer, null);
    }

    /**
     * Storefront checkout of a cart (converts it). {@code accountSession}: the customer's storefront sign-in, if any — when
     * the store requires accounts (Sklep i zakupy → Koszyk i zamówienie) only a signed-in customer can order, with the
     * account's own e-mail.
     */
    @Transactional
    public Placed checkout(String cartToken, CustomerInput customer, String accountSession) {
        return checkout(cartToken, customer, accountSession, null);
    }

    @Transactional
    public Placed checkout(String cartToken, CustomerInput customer, String accountSession, String expectedLines) {
        var checkoutPrefs = preferences.current().checkout();
        if (checkoutPrefs.pausedOn(java.time.LocalDate.now(pl.shopivo.stores.StorePreferences.WARSAW))) {
            throw new BusinessRuleException("ORDERS_PAUSED", checkoutPrefs.pauseMessage() != null ? checkoutPrefs.pauseMessage()
                    : "Sklep ma przerwę w przyjmowaniu zamówień. Spróbuj ponownie później.");
        }
        if (preferences.current().checkout().accounts() == pl.shopivo.stores.StorePreferences.AccountMode.REQUIRED) {
            String email = accountLookup.signedInEmail(accountSession).orElseThrow(() ->
                    new BusinessRuleException("ACCOUNT_REQUIRED", "Zaloguj się lub załóż konto, aby złożyć zamówienie."));
            if (customer.email() == null || !email.equalsIgnoreCase(customer.email().strip())) {
                throw new BusinessRuleException("ACCOUNT_EMAIL_MISMATCH", "Zamówienie składasz z konta " + email + " — użyj tego adresu e-mail.");
            }
        }
        Carts.CartRow cart = carts.lockOpen(cartToken);
        if (!"OPEN".equals(cart.status())) {
            throw new ConflictException("CART_ALREADY_ORDERED", "To zamówienie zostało już złożone.");
        }
        var items = carts.items(cart.id());
        var selected = items.stream().filter(Carts.Item::selected).toList();
        if (selected.isEmpty()) throw new BusinessRuleException("EMPTY_CART", "Wybierz produkty do zamówienia.");
        if (expectedLines != null && !expectedLines.equals(selected.stream()
                .map(i -> i.variantId() + ":" + i.quantity()).sorted().collect(java.util.stream.Collectors.joining(",")))) {
            throw new ConflictException("CART_CHANGED", "Wybór produktów się zmienił. Sprawdź koszyk przed zamówieniem.");
        }
        List<LineInput> lines = selected.stream().map(i -> new LineInput(i.variantId(), i.quantity())).toList();
        if (!customer.termsAccepted()) {
            throw new BusinessRuleException("TERMS_REQUIRED", "Zaakceptuj regulamin sklepu.");
        }
        if (customer.paymentMethod() == PaymentMethod.MANUAL) {
            throw new BusinessRuleException("PAYMENT_METHOD_UNAVAILABLE", "Wybierz metodę płatności.");
        }
        // Gift message: only when the store offers it (Sklep i zakupy); the merchant prints it with the packing slip
        String gift = checkoutPrefs.giftMessages() && customer.giftMessage() != null && !customer.giftMessage().isBlank()
                ? customer.giftMessage().strip() : null;
        if (gift != null && gift.length() > 300) {
            throw new BusinessRuleException("GIFT_MESSAGE_TOO_LONG", "Liścik do prezentu może mieć do 300 znaków.");
        }
        boolean adultsOnly = checkoutPrefs.adultsOnly();
        if (adultsOnly && !Boolean.TRUE.equals(customer.ageConfirmed())) {
            throw new BusinessRuleException("AGE_CONFIRMATION_REQUIRED", "Potwierdź, że masz ukończone 18 lat.");
        }
        // the store's price of the note (0 = free), charged only when the customer writes one
        // gift wrapping: only when the store offers it, at the store's price (0 = free)
        boolean wrap = checkoutPrefs.giftWrapping() && Boolean.TRUE.equals(customer.giftWrap());
        Placed placed = place(Source.STOREFRONT, lines, customer, null, true, carts.codeOf(cart.id()), carts.uniqueCodeOf(cart.id()), gift, gift == null ? 0 : checkoutPrefs.giftFee(),
                wrap, wrap ? checkoutPrefs.wrapFee() : 0, carts.giftCardOf(cart.id()));
        if (adultsOnly) {
            // The statement the store may need to show (alcohol, tobacco): when and that the customer made it
            UUID tenant = TenantContext.requireTenantId();
            jdbc.update("update orders set age_confirmed_at = now() where id = ? and tenant_id = ?", placed.orderId(), tenant);
            Orders.event(jdbc, tenant, placed.orderId(), "AGE_CONFIRMED", "Klient oświadczył, że ma ukończone 18 lat", true, null);
        }
        String remaining = selected.size() < items.size() ? carts.moveRemaining(cart.id()) : null;
        carts.markConverted(cart.id(), placed.orderId());
        return new Placed(placed.orderId(), placed.number(), placed.publicToken(), placed.totalMinor(), placed.currency(), remaining);
    }

    /** Order entered by the merchant (phone/e-mail sale). */
    @Transactional
    public Placed manual(List<LineInput> lines, CustomerInput customer, UUID actor) {
        return place(Source.PANEL, lines, customer, actor, false, null, null, null, 0, false, 0, null);
    }

    private Placed place(Source source, List<LineInput> rawLines, CustomerInput c, UUID actor, boolean storefront, UUID codeId, UUID uniqueCodeId,
            String gift, long giftFee, boolean wrap, long wrapFee, UUID giftCardId) {
        UUID tenant = TenantContext.requireTenantId();
        Map<UUID, Integer> lines = new LinkedHashMap<>();
        for (LineInput l : rawLines == null ? List.<LineInput>of() : rawLines) {
            if (l.variantId() == null || l.quantity() < 1 || l.quantity() > Carts.MAX_QUANTITY) {
                throw new BusinessRuleException("INVALID_QUANTITY", "Nieprawidłowa ilość.");
            }
            lines.merge(l.variantId(), l.quantity(), Integer::sum);
        }
        if (lines.isEmpty()) throw new BusinessRuleException("EMPTY_ORDER", "Zamówienie nie zawiera produktów.");
        if (lines.size() > Carts.MAX_LINES) throw new BusinessRuleException("TOO_MANY_LINES", "Za dużo pozycji w zamówieniu.");

        String email = require(c.email(), 320, "Podaj adres e-mail.").toLowerCase();
        if (!EMAIL.matcher(email).matches()) throw new BusinessRuleException("INVALID_EMAIL", "Nieprawidłowy adres e-mail.");
        String firstName = require(c.firstName(), 100, "Podaj imię.");
        String lastName = require(c.lastName(), 100, "Podaj nazwisko.");
        // The store's checkout fields (Ustawienia → Sklep i zakupy); orders entered in the panel are not limited by them
        var form = preferences.current().checkout();
        String phone = c.phone() == null || c.phone().isBlank() ? null : c.phone().trim();
        if (storefront && form.phoneField() == pl.shopivo.stores.StorePreferences.PhoneField.HIDDEN) phone = null;
        if (storefront && phone == null && form.phoneField() == pl.shopivo.stores.StorePreferences.PhoneField.REQUIRED) {
            throw new BusinessRuleException("PHONE_REQUIRED", "Podaj numer telefonu — kurier skontaktuje się w sprawie dostawy.");
        }
        if (phone != null && !PHONE.matcher(phone).matches()) throw new BusinessRuleException("INVALID_PHONE", "Nieprawidłowy numer telefonu.");
        if (storefront && form.maxQuantity() != null && lines.values().stream().anyMatch(q -> q > form.maxQuantity())) {
            throw Carts.quantityLimit(form.maxQuantity());
        }
        String note = !storefront || form.noteField() ? c.customerNote() : null;
        note = note == null || note.isBlank() ? null : note.strip();
        if (note != null && note.length() > 1000) throw new BusinessRuleException("NOTE_TOO_LONG", "Uwagi mogą mieć najwyżej 1000 znaków.");

        Map<UUID, VariantSnapshot> variants = catalog.variants(lines.keySet());
        boolean grossPrices = stores.currentSettings().pricesIncludeTax();
        boolean physical = false;
        for (UUID id : lines.keySet()) {
            VariantSnapshot v = variants.get(id);
            if (v == null || v.status() == ProductStatus.ARCHIVED || (storefront && v.status() != ProductStatus.ACTIVE)) {
                throw new BusinessRuleException("PRODUCT_UNAVAILABLE", "Jeden z produktów nie jest już dostępny.");
            }
            if (storefront && !v.released()) throw Carts.notReleased(v);
            physical |= v.type() == ProductType.PHYSICAL;
        }

        Address address = physical ? validateAddress(c.shippingAddress(), "dostawy") : null;
        Billing billing = storefront && !form.companyField() ? null : validateBilling(c.billing());
        // VAT OSS: a consumer's parcel to another EU country carries that country's VAT (the gross price stays the same)
        String taxCountry = address != null ? address.countryCode()
                : billing != null && billing.address() != null ? billing.address().countryCode() : null;
        var taxation = oss.taxation(taxCountry,
                billing != null && billing.taxId() != null && !billing.taxId().isBlank());
        int serviceVat = taxation.rate(SERVICE_VAT_BPS);
        ShippingMethodView method = null;
        if (physical) {
            if (c.shippingMethodId() == null) throw new BusinessRuleException("SHIPPING_REQUIRED", "Wybierz sposób dostawy.");
            method = shippingMethods.get(c.shippingMethodId());
            if (!method.active() || method.type() == ShippingType.DIGITAL) {
                throw new BusinessRuleException("SHIPPING_UNAVAILABLE", "Wybrany sposób dostawy jest niedostępny.");
            }
            if (address != null && !method.deliversTo(address.countryCode())) {
                throw new BusinessRuleException("SHIPPING_COUNTRY_UNAVAILABLE", "Wybrany sposób dostawy nie obejmuje kraju: "
                        + ShippingCountries.name(address.countryCode()) + ". Wybierz inny.");
            }
        }
        OrderModel.PickupPoint pickupPoint = null;
        String pointCode = c.pickupPointCode() == null ? "" : c.pickupPointCode().strip().toUpperCase(java.util.Locale.ROOT);
        // Required at checkout; optional for orders entered in the panel (the merchant may add it when shipping).
        if (method != null && method.requiresPickupPoint() && (storefront || !pointCode.isEmpty())) {
            String code = pointCode;
            if (code.isEmpty()) throw new BusinessRuleException("PICKUP_POINT_REQUIRED", "Wybierz paczkomat.");
            ShippingCarriers sc = carriers.getIfAvailable();
            if (sc == null) throw new BusinessRuleException("SHIPPING_UNAVAILABLE", "Wybrany sposób dostawy jest niedostępny.");
            pickupPoint = sc.pickupPoint(method.carrier(), code);
        }
        PaymentMethod payment = c.paymentMethod();
        PaymentSettingsView settings = paymentSettings.current();
        if (payment == null) throw new BusinessRuleException("PAYMENT_REQUIRED", "Wybierz metodę płatności.");
        if (storefront && (payment == PaymentMethod.BANK_TRANSFER && !settings.bankTransferEnabled()
                || payment == PaymentMethod.COD && (!settings.codEnabled() || !physical)
                || payment == PaymentMethod.ONLINE && online.stream().noneMatch(o -> o.activeOperatorName().isPresent()))) {
            throw new BusinessRuleException("PAYMENT_METHOD_UNAVAILABLE", "Wybrana metoda płatności jest niedostępna.");
        }
        // In an extra currency: no cash on delivery (couriers collect złoty), online only where the operator takes the currency
        if (storefront && currencies.foreign() && (payment == PaymentMethod.COD
                || payment == PaymentMethod.ONLINE && online.stream().noneMatch(o -> o.supportsCurrency(currencies.current())))) {
            throw new BusinessRuleException("PAYMENT_METHOD_UNAVAILABLE", "Ta metoda płatności nie jest dostępna przy płatności w " + currencies.current() + ".");
        }

        // Discount code from the cart: computed again now, from current prices, with the customer's e-mail (once per customer)
        // (or, without a code, the store's best automatic discount — only for orders from the store)
        DiscountCodes.Result discount = null;
        if (storefront) {
            List<DiscountCodes.Line> dl = lines.entrySet().stream().filter(e -> !variants.get(e.getKey()).giftCard())
                    .map(e -> Carts.line(variants.get(e.getKey()), e.getValue(), grossPrices)).toList();
            discount = codes.best(codeId, uniqueCodeId, dl, email);
            if (discount != null && !discount.ok()) {
                throw new ConflictException("DISCOUNT_CODE_INVALID", discount.problem() + " Usuń kod albo zmień koszyk i złóż zamówienie ponownie.");
            }
            if (discount != null) codes.use(discount.codeId());
        }
        Map<UUID, Long> lineDiscounts = discount == null ? Map.of() : discount.perVariant();

        // Reserve stock line by line (atomic conditional updates).
        UUID orderId = UuidV7.generate();
        long subtotal = 0;
        long tax = 0;
        List<Object[]> items = new ArrayList<>();
        int position = 0;
        for (var e : lines.entrySet()) {
            VariantSnapshot v = variants.get(e.getKey());
            int qty = e.getValue();
            boolean reserved;
            try {
                reserved = v.trackInventory() && inventory.reserve(v.variantId(), qty, v.allowBackorder());
            } catch (BusinessRuleException ex) {
                throw new BusinessRuleException("INSUFFICIENT_STOCK", v.available() == null || v.available() <= 0
                        ? "Produkt „" + v.productName() + "” jest już niedostępny."
                        : "Dostępnych jest tylko " + v.available() + " szt. produktu „" + v.productName() + "”.",
                        Map.of("variantId", v.variantId(), "available", Math.max(v.available() == null ? 0 : v.available(), 0)));
            }
            long unit = grossUnitPrice(v, grossPrices);
            long lineTotal = unit * qty;
            subtotal += lineTotal;
            long lineDiscount = Math.min(lineTotal, lineDiscounts.getOrDefault(v.variantId(), 0L));
            int vat = taxation.rate(v.vatRateBps());
            tax += includedVat(lineTotal - lineDiscount, vat);
            items.add(new Object[] {UuidV7.generate(), tenant, orderId, v.productId(), v.variantId(), v.productName(),
                    v.variantTitle().isEmpty() ? null : v.variantTitle(), v.sku(), qty, unit, vat, lineTotal,
                    reserved ? qty : 0, position++, lineDiscount});
        }
        // The customer confirms the prices shown at checkout: if they changed meanwhile (e.g. a timed promotion ended),
        // nothing is ordered (the stock reservations above roll back) and the checkout shows the new prices.
        if (storefront && c.expectedSubtotalMinor() != null && c.expectedSubtotalMinor() != subtotal) {
            throw new ConflictException("PRICES_CHANGED", "Ceny w koszyku zmieniły się (np. skończyła się promocja). Sprawdź nową kwotę i złóż zamówienie ponownie.");
        }
        if (storefront && form.minOrderMinor() != null && subtotal < form.minOrderMinor()) {
            throw new BusinessRuleException("MIN_ORDER", "Minimalna wartość zamówienia w tym sklepie to "
                    + money(form.minOrderMinor(), currencies.current()) + ". Dodaj produkty do koszyka.", java.util.Map.of("minMinor", form.minOrderMinor()));
        }
        long discountTotal = lineDiscounts.values().stream().mapToLong(Long::longValue).sum();
        long shipping = method == null ? 0 : ShippingMethods.priceFor(method, subtotal);
        if (discount != null && discount.freeFor(shipping)) shipping = 0;
        // The discount the customer saw at checkout (an automatic one may not apply to this e-mail, a limit may run out)
        if (storefront && c.expectedDiscountMinor() != null && c.expectedDiscountMinor() != discountTotal) {
            throw new ConflictException("PRICES_CHANGED", "Rabat w koszyku zmienił się. Sprawdź nową kwotę i złóż zamówienie ponownie.");
        }
        long fee = payment == PaymentMethod.COD ? settings.codFeeMinor() : 0;
        tax += includedVat(shipping, serviceVat) + includedVat(fee, serviceVat) + includedVat(giftFee, serviceVat)
                + includedVat(wrapFee, serviceVat);
        long total = subtotal - discountTotal + shipping + fee + giftFee + wrapFee;
        String currency = storefront ? currencies.current() : currencies.main();

        // Gift card typed at checkout: when its balance covers the order, the order is paid with it (no other method, no COD
        // fee); otherwise its balance is taken and the rest is paid by the chosen method.
        long giftCardAmount = 0;
        if (giftCardId != null && lines.keySet().stream().anyMatch(v -> variants.get(v).giftCard())) {
            throw new BusinessRuleException("GIFT_CARD_FOR_GIFT_CARD", "Karty podarunkowej nie można kupić inną kartą podarunkową. Usuń kartę z koszyka.");
        }
        if (giftCardId != null) {
            long balance = giftCards.lockForOrder(giftCardId, currency);
            long withoutFee = total - fee;
            if (balance >= withoutFee) {
                payment = PaymentMethod.GIFT_CARD;
                tax -= includedVat(fee, serviceVat);
                total = withoutFee;
                fee = 0;
            }
            giftCardAmount = Math.min(balance, total);
            if (storefront && c.expectedGiftCardMinor() != null && c.expectedGiftCardMinor() != giftCardAmount) {
                throw new ConflictException("PRICES_CHANGED", "Saldo karty podarunkowej zmieniło się. Sprawdź nową kwotę i złóż zamówienie ponownie.");
            }
        }
        if (payment == PaymentMethod.GIFT_CARD && giftCardAmount < total) {
            throw new BusinessRuleException("PAYMENT_REQUIRED", "Karta podarunkowa nie pokrywa całego zamówienia. Wybierz metodę płatności.");
        }

        // Consent only from the store's own checkbox: a store without it (Sklep i zakupy) records none
        boolean consent = c.marketingConsent() && (!storefront || preferences.current().checkout().consentBox());
        UUID customerId = customers.upsertFromOrder(email, firstName, lastName, phone, consent, address == null ? null
                : new Customers.Address(address.company(), address.line1(), address.line2(), address.postalCode(), address.city(), address.countryCode()));
        long number = nextNumber(tenant);
        String token = Tokens.newToken();
        Instant now = Instant.now();
        jdbc.update("""
                insert into orders (id, tenant_id, number, public_token_hash, source, status, payment_status, payment_method, customer_id,
                    email, phone, first_name, last_name, shipping_address_json, billing_json, shipping_method_id, shipping_method_name,
                    shipping_minor, payment_fee_minor, subtotal_minor, total_minor, tax_minor, currency, customer_note, terms_accepted_at,
                    terms_revision_id, created_at, updated_at, pickup_point_json, shipping_carrier, discount_minor, discount_code, discount_code_id)
                values (?, ?, ?, ?, ?, 'NEW', 'UNPAID', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """, orderId, tenant, number, Tokens.sha256(token), source.name(), payment.name(), customerId, email, phone, firstName,
                lastName, address == null ? null : json.writeValueAsString(address), billing == null ? null : json.writeValueAsString(billing),
                method == null ? null : method.id(), method == null ? null : method.name(), shipping, fee, subtotal, total, tax, currency,
                note, storefront ? Timestamp.from(now) : null,
                storefront ? legal.currentRevision(pl.shopivo.content.LegalKey.TERMS).orElse(null) : null, Timestamp.from(now), Timestamp.from(now),
                pickupPoint == null ? null : json.writeValueAsString(pickupPoint), method == null ? null : method.carrier(), discountTotal,
                discount == null ? null : discount.name(), discount == null ? null : discount.codeId());
        // A single-use code is taken by this order (another order that took it meanwhile wins: this one is refused)
        if (discount != null && uniqueCodeId != null && discount.codeId().equals(codeId)) codes.useUnique(uniqueCodeId, orderId);
        jdbc.batchUpdate("""
                insert into order_items (id, tenant_id, order_id, product_id, variant_id, name, variant_title, sku, quantity,
                    unit_price_minor, vat_rate_bps, line_total_minor, reserved_qty, position, discount_minor)
                values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """, items);
        // Purchase cost at the time of sale (statistics: profit must not change when the cost is edited later)
        jdbc.update("""
                update order_items i set unit_cost_minor = v.cost_minor from product_variants v
                where i.order_id = ? and i.tenant_id = ? and v.id = i.variant_id and v.tenant_id = i.tenant_id""", orderId, tenant);
        if (gift != null) {
            jdbc.update("update orders set gift_message = ?, gift_fee_minor = ? where id = ? and tenant_id = ?", gift, giftFee, orderId, tenant);
        }
        if (taxation.oss()) {
            jdbc.update("update orders set vat_country = ?, oss = true, service_vat_bps = ? where id = ? and tenant_id = ?", taxation.country(),
                    serviceVat, orderId, tenant);
        }
        if (wrap) {
            jdbc.update("update orders set gift_wrap = true, gift_wrap_fee_minor = ? where id = ? and tenant_id = ?", wrapFee, orderId, tenant);
        }
        // The customer's language in the store: the messages about the order are written in it (null = Polish)
        String language = storefront ? pl.shopivo.shared.tenancy.LanguageContext.current().orElse(null) : null;
        if (language != null) {
            jdbc.update("update orders set language = ? where id = ? and tenant_id = ?", language, orderId, tenant);
        }
        Orders.event(jdbc, tenant, orderId, "CREATED", source == Source.PANEL ? "Zamówienie dodane w panelu" : "Zamówienie złożone w sklepie",
                false, actor);
        boolean paidWithCard = false;
        if (giftCardAmount > 0) {
            String last4 = giftCards.spend(giftCardId, giftCardAmount, orderId);
            paidWithCard = giftCardAmount == total;
            jdbc.update("update orders set gift_card_id = ?, gift_card_minor = ?" + (paidWithCard ? ", payment_status = 'PAID', paid_at = now(), paid_minor = total_minor" : "")
                    + " where id = ? and tenant_id = ?", giftCardId, giftCardAmount, orderId, tenant);
            Orders.event(jdbc, tenant, orderId, "PAYMENT", paidWithCard
                    ? "Opłacono kartą podarunkową ···· " + last4 + " (" + money(giftCardAmount, currency) + ")"
                    : "Kartą podarunkową ···· " + last4 + " zapłacono " + money(giftCardAmount, currency) + ", do zapłaty " + money(total - giftCardAmount, currency),
                    false, actor);
        }
        if (!currency.equals(currencies.main())) {
            jdbc.update("update orders set main_rate = ? where id = ? and tenant_id = ?",
                    rates.factor(currency, currencies.main()).orElse(null), orderId, tenant);
        }
        if (!"PLN".equals(currency)) {
            // VAT in złoty: the NBP mid rate of the last business day before the sale (art. 31a ustawy o VAT); when not
            // fetched yet, the daily job fills it in once it is
            rates.forTaxPoint(currency, java.time.LocalDate.now(java.time.ZoneId.of("Europe/Warsaw"))).ifPresent(r -> jdbc.update(
                    "update orders set exchange_rate = ?, exchange_rate_date = ?, exchange_rate_table = ? where id = ? and tenant_id = ?",
                    r.mid(), r.effectiveDate(), r.tableNo(), orderId, tenant));
        }
        // the customer's total spent is kept in the store's main currency
        customers.recordOrder(customerId, 1, rates.convert(total, currency, currencies.main()).orElse(0L), now);
        usage.forEach(u -> u.record(tenant, "orders", 1));
        events.publishEvent(new OrderEvents.OrderPlaced(tenant, orderId));
        if (paidWithCard) events.publishEvent(new OrderEvents.OrderPaid(tenant, orderId));
        return new Placed(orderId, number, token, total, currency);
    }

    static String money(long minor, String currency) {
        java.text.NumberFormat f = java.text.NumberFormat.getNumberInstance(java.util.Locale.forLanguageTag("pl-PL"));
        f.setMinimumFractionDigits(2);
        f.setMaximumFractionDigits(2);
        return f.format(minor / 100.0) + ("PLN".equals(currency) ? " zł" : " " + currency);
    }

    private long nextNumber(UUID tenant) {
        Long n = jdbc.queryForObject("""
                insert into tenant_counters (tenant_id, name, value) values (?, 'order', 1001)
                on conflict (tenant_id, name) do update set value = tenant_counters.value + 1 returning value
                """, Long.class, tenant);
        return n == null ? 1001 : n;
    }

    static Address validateAddress(Address a, String what) {
        if (a == null) throw new BusinessRuleException("ADDRESS_REQUIRED", "Podaj adres " + what + ".");
        String country = a.countryCode() == null || a.countryCode().isBlank() ? "PL" : a.countryCode().trim().toUpperCase();
        if (!country.matches("[A-Z]{2}")) throw new BusinessRuleException("INVALID_COUNTRY", "Nieprawidłowy kraj.");
        String postal = ShippingCountries.normalizePostal(require(a.postalCode(), 12, "Podaj kod pocztowy."));
        ShippingCountries.checkPostal(country, postal);
        String phone = a.phone() == null || a.phone().isBlank() ? null : a.phone().trim();
        if (phone != null && !PHONE.matcher(phone).matches()) throw new BusinessRuleException("INVALID_PHONE", "Nieprawidłowy numer telefonu.");
        return new Address(require(a.name(), 200, "Podaj odbiorcę przesyłki."), opt(a.company(), 200),
                require(a.line1(), 200, "Podaj ulicę i numer."), opt(a.line2(), 200), postal, require(a.city(), 100, "Podaj miejscowość."),
                country, phone);
    }

    private static Billing validateBilling(Billing b) {
        if (b == null || !b.invoice()) return null;
        String nip = TaxIds.normalizeNip(b.taxId());
        if (!TaxIds.isValidNip(nip)) throw new BusinessRuleException("INVALID_NIP", "Nieprawidłowy NIP.");
        return new Billing(true, require(b.companyName(), 200, "Podaj nazwę firmy."), nip,
                b.address() == null ? null : validateAddress(b.address(), "do faktury"));
    }

    static long grossUnitPrice(VariantSnapshot v, boolean pricesIncludeTax) {
        return pricesIncludeTax ? v.priceMinor() : Math.round(v.priceMinor() * (10_000 + v.vatRateBps()) / 10_000.0);
    }

    static long grossCompareAt(VariantSnapshot v, boolean pricesIncludeTax) {
        long c = v.compareAtMinor();
        return pricesIncludeTax ? c : Math.round(c * (10_000 + v.vatRateBps()) / 10_000.0);
    }

    /** VAT contained in a gross amount (rounded per line). */
    static long includedVat(long gross, int rateBps) {
        return rateBps == 0 ? 0 : Math.round(gross * rateBps / (double) (10_000 + rateBps));
    }

    private static String require(String value, int max, String message) {
        if (value == null || value.isBlank()) throw new BusinessRuleException("FIELD_REQUIRED", message);
        String v = value.trim();
        if (v.length() > max) throw new BusinessRuleException("TOO_LONG", "Wartość jest za długa.");
        return v;
    }

    private static String opt(String value, int max) {
        if (value == null || value.isBlank()) return null;
        String v = value.trim();
        return v.length() > max ? v.substring(0, max) : v;
    }
}
