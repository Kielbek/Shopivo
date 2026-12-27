package pl.shopivo.stores;

import pl.shopivo.shared.cache.RequestMemo;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Pattern;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pl.shopivo.audit.AuditEntry;
import pl.shopivo.audit.AuditLog;
import pl.shopivo.shared.error.BusinessRuleException;
import pl.shopivo.shared.tenancy.TenantContext;

/**
 * How the current store sells (Ustawienia → Sklep i zakupy): product lists, cart and checkout, returns and reviews.
 * A store without a row behaves exactly as before these settings existed ({@link #DEFAULTS}). Each settings page saves
 * only its own group, so two people editing different pages do not overwrite each other.
 */
@Service
public class StorePreferences {

    public enum SoldOut { SHOW, LAST, HIDE }

    public enum ListSort { NEWEST, BESTSELLERS, PRICE_ASC, PRICE_DESC, NAME }

    public enum PhoneField { REQUIRED, OPTIONAL, HIDDEN }

    public enum SaleBadge { PERCENT, AMOUNT, TEXT, OFF }

    public enum ReviewSort { NEWEST, HIGHEST, LOWEST }

    /** Customer accounts in the storefront: optional (guests can order), required to order, or switched off. */
    public enum AccountMode { OPTIONAL, REQUIRED, DISABLED }

    public record Catalog(SoldOut soldOut, ListSort defaultSort, int pageSize, int newBadgeDays, int lowStockBadge, boolean showStockCount,
            SaleBadge saleBadge, Boolean cardRatings, Integer soldCountMin, Boolean shareButtons, Boolean boughtTogether, Boolean backInStock) {

        public Catalog(SoldOut soldOut, ListSort defaultSort, int pageSize, int newBadgeDays, int lowStockBadge, boolean showStockCount,
                SaleBadge saleBadge, Boolean cardRatings, Integer soldCountMin, Boolean shareButtons, Boolean boughtTogether) {
            this(soldOut, defaultSort, pageSize, newBadgeDays, lowStockBadge, showStockCount, saleBadge, cardRatings, soldCountMin, shareButtons,
                    boughtTogether, null);
        }

        /** „Powiadom mnie, gdy wróci” on sold-out products; on unless switched off (older clients do not send it). */
        public boolean notifyWhenBack() {
            return !Boolean.FALSE.equals(backInStock);
        }

        public Catalog(SoldOut soldOut, ListSort defaultSort, int pageSize, int newBadgeDays, int lowStockBadge, boolean showStockCount,
                SaleBadge saleBadge, Boolean cardRatings, Integer soldCountMin, Boolean shareButtons) {
            this(soldOut, defaultSort, pageSize, newBadgeDays, lowStockBadge, showStockCount, saleBadge, cardRatings, soldCountMin, shareButtons, null);
        }

        /** „Często kupowane razem” on the product page; off unless switched on. */
        public boolean together() {
            return Boolean.TRUE.equals(boughtTogether);
        }

        public Catalog(SoldOut soldOut, ListSort defaultSort, int pageSize, int newBadgeDays, int lowStockBadge, boolean showStockCount,
                SaleBadge saleBadge, Boolean cardRatings, Integer soldCountMin) {
            this(soldOut, defaultSort, pageSize, newBadgeDays, lowStockBadge, showStockCount, saleBadge, cardRatings, soldCountMin, null);
        }

        /** „Udostępnij” links on the product page; off unless switched on. */
        public boolean sharing() {
            return Boolean.TRUE.equals(shareButtons);
        }

        public Catalog(SoldOut soldOut, ListSort defaultSort, int pageSize, int newBadgeDays, int lowStockBadge, boolean showStockCount,
                SaleBadge saleBadge, Boolean cardRatings) {
            this(soldOut, defaultSort, pageSize, newBadgeDays, lowStockBadge, showStockCount, saleBadge, cardRatings, null);
        }

        /** „Zamówiono N razy w ostatnich 30 dniach” from this many orders; 0 = not shown. */
        public int soldCountFrom() {
            return soldCountMin == null ? 0 : soldCountMin;
        }

        /** Stars on product cards; on unless switched off (older clients do not send it). */
        public boolean ratingsOnCards() {
            return !Boolean.FALSE.equals(cardRatings);
        }
    }

    public record Checkout(Long minOrderMinor, Integer maxQuantity, PhoneField phoneField, boolean companyField, boolean noteField,
            String orderPrefix, Boolean discountField, Boolean marketingConsent, AccountMode customerAccounts,
            Boolean ordersPaused, String pauseMessage, java.time.LocalDate ordersResumeOn, Integer dispatchDays, String dispatchCutoff,
            Boolean ageGate, Boolean giftNote, Long giftNoteFeeMinor, Boolean giftWrap, Long giftWrapFeeMinor, Boolean cartSuggestions) {

        public Checkout(Long minOrderMinor, Integer maxQuantity, PhoneField phoneField, boolean companyField, boolean noteField,
                String orderPrefix, Boolean discountField, Boolean marketingConsent, AccountMode customerAccounts,
                Boolean ordersPaused, String pauseMessage, java.time.LocalDate ordersResumeOn, Integer dispatchDays, String dispatchCutoff,
                Boolean ageGate, Boolean giftNote, Long giftNoteFeeMinor, Boolean giftWrap, Long giftWrapFeeMinor) {
            this(minOrderMinor, maxQuantity, phoneField, companyField, noteField, orderPrefix, discountField, marketingConsent,
                    customerAccounts, ordersPaused, pauseMessage, ordersResumeOn, dispatchDays, dispatchCutoff, ageGate, giftNote,
                    giftNoteFeeMinor, giftWrap, giftWrapFeeMinor, null);
        }

        /** „Pasuje do Twojego koszyka” suggestions in the cart; off unless switched on. */
        public boolean suggestions() {
            return Boolean.TRUE.equals(cartSuggestions);
        }

        public Checkout(Long minOrderMinor, Integer maxQuantity, PhoneField phoneField, boolean companyField, boolean noteField,
                String orderPrefix, Boolean discountField, Boolean marketingConsent, AccountMode customerAccounts,
                Boolean ordersPaused, String pauseMessage, java.time.LocalDate ordersResumeOn, Integer dispatchDays, String dispatchCutoff,
                Boolean ageGate, Boolean giftNote, Long giftNoteFeeMinor) {
            this(minOrderMinor, maxQuantity, phoneField, companyField, noteField, orderPrefix, discountField, marketingConsent,
                    customerAccounts, ordersPaused, pauseMessage, ordersResumeOn, dispatchDays, dispatchCutoff, ageGate, giftNote,
                    giftNoteFeeMinor, null, null);
        }

        /** „Zapakuj na prezent” in the checkout; off unless switched on. */
        public boolean giftWrapping() {
            return Boolean.TRUE.equals(giftWrap);
        }

        /** The price of gift wrapping, gross (0 = free). */
        public long wrapFee() {
            return giftWrapFeeMinor == null ? 0 : giftWrapFeeMinor;
        }

        public Checkout(Long minOrderMinor, Integer maxQuantity, PhoneField phoneField, boolean companyField, boolean noteField,
                String orderPrefix, Boolean discountField, Boolean marketingConsent, AccountMode customerAccounts,
                Boolean ordersPaused, String pauseMessage, java.time.LocalDate ordersResumeOn, Integer dispatchDays, String dispatchCutoff,
                Boolean ageGate, Boolean giftNote) {
            this(minOrderMinor, maxQuantity, phoneField, companyField, noteField, orderPrefix, discountField, marketingConsent,
                    customerAccounts, ordersPaused, pauseMessage, ordersResumeOn, dispatchDays, dispatchCutoff, ageGate, giftNote, null);
        }

        /** The price of the gift note, gross (0 = free). */
        public long giftFee() {
            return giftNoteFeeMinor == null ? 0 : giftNoteFeeMinor;
        }

        public Checkout(Long minOrderMinor, Integer maxQuantity, PhoneField phoneField, boolean companyField, boolean noteField,
                String orderPrefix, Boolean discountField, Boolean marketingConsent, AccountMode customerAccounts,
                Boolean ordersPaused, String pauseMessage, java.time.LocalDate ordersResumeOn, Integer dispatchDays, String dispatchCutoff,
                Boolean ageGate) {
            this(minOrderMinor, maxQuantity, phoneField, companyField, noteField, orderPrefix, discountField, marketingConsent,
                    customerAccounts, ordersPaused, pauseMessage, ordersResumeOn, dispatchDays, dispatchCutoff, ageGate, null);
        }

        /** „Dodaj liścik do prezentu” in the checkout; off unless switched on. */
        public boolean giftMessages() {
            return Boolean.TRUE.equals(giftNote);
        }

        public Checkout(Long minOrderMinor, Integer maxQuantity, PhoneField phoneField, boolean companyField, boolean noteField,
                String orderPrefix, Boolean discountField, Boolean marketingConsent, AccountMode customerAccounts,
                Boolean ordersPaused, String pauseMessage, java.time.LocalDate ordersResumeOn, Integer dispatchDays, String dispatchCutoff) {
            this(minOrderMinor, maxQuantity, phoneField, companyField, noteField, orderPrefix, discountField, marketingConsent,
                    customerAccounts, ordersPaused, pauseMessage, ordersResumeOn, dispatchDays, dispatchCutoff, null);
        }

        /** 18+ store: visitors confirm their age before entering and every order carries the customer's statement. */
        public boolean adultsOnly() {
            return Boolean.TRUE.equals(ageGate);
        }

        public Checkout(Long minOrderMinor, Integer maxQuantity, PhoneField phoneField, boolean companyField, boolean noteField,
                String orderPrefix, Boolean discountField, Boolean marketingConsent, AccountMode customerAccounts,
                Boolean ordersPaused, String pauseMessage, java.time.LocalDate ordersResumeOn) {
            this(minOrderMinor, maxQuantity, phoneField, companyField, noteField, orderPrefix, discountField, marketingConsent,
                    customerAccounts, ordersPaused, pauseMessage, ordersResumeOn, null, null);
        }

        /** Orders placed until this hour (Polish time) count as placed today; 14:00 unless set. */
        public String cutoff() {
            return dispatchCutoff == null || dispatchCutoff.isBlank() ? "14:00" : dispatchCutoff;
        }

        public Checkout(Long minOrderMinor, Integer maxQuantity, PhoneField phoneField, boolean companyField, boolean noteField,
                String orderPrefix, Boolean discountField, Boolean marketingConsent) {
            this(minOrderMinor, maxQuantity, phoneField, companyField, noteField, orderPrefix, discountField, marketingConsent, null);
        }

        public Checkout(Long minOrderMinor, Integer maxQuantity, PhoneField phoneField, boolean companyField, boolean noteField,
                String orderPrefix, Boolean discountField, Boolean marketingConsent, AccountMode customerAccounts) {
            this(minOrderMinor, maxQuantity, phoneField, companyField, noteField, orderPrefix, discountField, marketingConsent,
                    customerAccounts, null, null, null);
        }

        /** The store takes no orders today (Polish date): paused and the resume date, if any, has not come yet. */
        public boolean pausedOn(java.time.LocalDate today) {
            return Boolean.TRUE.equals(ordersPaused) && (ordersResumeOn == null || today.isBefore(ordersResumeOn));
        }

        /** How customer accounts work; optional unless set (older clients do not send it). */
        public AccountMode accounts() {
            return customerAccounts == null ? AccountMode.OPTIONAL : customerAccounts;
        }

        /** The discount code field in the cart and checkout; on unless switched off. */
        public boolean discountCodes() {
            return !Boolean.FALSE.equals(discountField);
        }

        /** The newsletter consent box in the checkout; on unless switched off. */
        public boolean consentBox() {
            return !Boolean.FALSE.equals(marketingConsent);
        }
    }

    public record Aftersale(int returnDays, boolean reviewsEnabled, int reviewsAutoMin, Integer reviewInviteDays, ReviewSort reviewsSort,
            Integer autoCompleteDays) {

        public Aftersale(int returnDays, boolean reviewsEnabled, int reviewsAutoMin, Integer reviewInviteDays, ReviewSort reviewsSort) {
            this(returnDays, reviewsEnabled, reviewsAutoMin, reviewInviteDays, reviewsSort, null);
        }

        /** Days after shipping when a shipped order completes by itself (0 = off). */
        public int completeAfterDays() {
            return autoCompleteDays == null ? 0 : autoCompleteDays;
        }

        /** Days after completion when the review invitation goes out (0 = right away). */
        public int inviteDays() {
            return reviewInviteDays == null ? 0 : reviewInviteDays;
        }

        public ReviewSort sort() {
            return reviewsSort == null ? ReviewSort.NEWEST : reviewsSort;
        }
    }

    public record View(Catalog catalog, Checkout checkout, Aftersale aftersale) {
    }

    public static final int STATUTORY_RETURN_DAYS = 14;

    public static final View DEFAULTS = new View(new Catalog(SoldOut.SHOW, ListSort.NEWEST, 12, 0, 3, false, SaleBadge.PERCENT, true, 0, false, false, true),
            new Checkout(null, null, PhoneField.OPTIONAL, true, true, "", true, true, AccountMode.OPTIONAL, false, null, null, null, "14:00", false, false, 0L, false, 0L, false),
            new Aftersale(STATUTORY_RETURN_DAYS, true, 0, 0, ReviewSort.NEWEST, 0));

    private static final java.util.Set<Integer> PAGE_SIZES = java.util.Set.of(12, 24, 36, 48);
    /** The stores sell in Poland: "today" for the order pause is the Polish date. */
    public static final java.time.ZoneId WARSAW = java.time.ZoneId.of("Europe/Warsaw");
    private static final java.util.Set<Integer> INVITE_DAYS = java.util.Set.of(0, 3, 7, 14, 30);
    private static final java.util.Set<Integer> AUTO_COMPLETE_DAYS = java.util.Set.of(0, 3, 7, 14, 21, 30);
    private static final java.util.Set<Integer> SOLD_COUNT_MIN = java.util.Set.of(0, 3, 5, 10, 25);
    private static final java.util.Set<Integer> DISPATCH_DAYS = java.util.Set.of(0, 1, 2, 3, 5, 7, 10, 14);
    private static final Pattern CUTOFF = Pattern.compile("([01][0-9]|2[0-3]):[0-5][0-9]");
    private static final Pattern PREFIX = Pattern.compile("[A-Z0-9]{0,6}-?");

    private final JdbcTemplate jdbc;
    private final AuditLog auditLog;

    private final org.springframework.beans.factory.ObjectProvider<StoreCurrencies> currencies;

    StorePreferences(JdbcTemplate jdbc, AuditLog auditLog, org.springframework.beans.factory.ObjectProvider<StoreCurrencies> currencies) {
        this.currencies = currencies;
        this.jdbc = jdbc;
        this.auditLog = auditLog;
    }

    @Transactional(readOnly = true)
    public View current() {
        View v = RequestMemo.get("store-preferences", this::load);
        return pl.shopivo.shared.tenancy.CurrencyContext.current().isPresent() ? inCustomerCurrency(v) : v;
    }

    /**
     * The customer pays in an extra currency: the minimum order and the paid gift options are the same amounts at the
     * NBP rate (rounded up to a whole unit). Without a rate the minimum does not apply and a paid option is not offered.
     */
    private View inCustomerCurrency(View v) {
        StoreCurrencies currencies = this.currencies.getObject();
        Checkout c = v.checkout();
        Long min = currencies.thresholdOrNull(c.minOrderMinor());
        Long note = currencies.thresholdOrNull(c.giftFee());
        Long wrap = currencies.thresholdOrNull(c.wrapFee());
        Checkout converted = new Checkout(min, c.maxQuantity(), c.phoneField(), c.companyField(), c.noteField(), c.orderPrefix(),
                c.discountField(), c.marketingConsent(), c.customerAccounts(), c.ordersPaused(), c.pauseMessage(), c.ordersResumeOn(),
                c.dispatchDays(), c.dispatchCutoff(), c.ageGate(), Boolean.TRUE.equals(c.giftNote()) && note != null, note == null ? 0L : note,
                Boolean.TRUE.equals(c.giftWrap()) && wrap != null, wrap == null ? 0L : wrap, c.cartSuggestions());
        return new View(v.catalog(), converted, v.aftersale());
    }

    private View load() {
        return jdbc.query("select * from store_preferences where tenant_id = ?", (rs, i) -> new View(
                new Catalog(SoldOut.valueOf(rs.getString("sold_out")), ListSort.valueOf(rs.getString("default_sort")), rs.getInt("page_size"),
                        rs.getInt("new_badge_days"), rs.getInt("low_stock_badge"), rs.getBoolean("show_stock_count"),
                        SaleBadge.valueOf(rs.getString("sale_badge")), rs.getBoolean("card_ratings"), rs.getInt("sold_count_min"),
                        rs.getBoolean("share_buttons"), rs.getBoolean("bought_together"), rs.getBoolean("back_in_stock")),
                new Checkout(rs.getObject("min_order_minor", Long.class), rs.getObject("max_quantity", Integer.class),
                        PhoneField.valueOf(rs.getString("phone_field")), rs.getBoolean("company_field"), rs.getBoolean("note_field"),
                        rs.getString("order_prefix"), rs.getBoolean("discount_field"), rs.getBoolean("marketing_consent"),
                        AccountMode.valueOf(rs.getString("customer_accounts")), rs.getBoolean("orders_paused"), rs.getString("pause_message"),
                        rs.getObject("orders_resume_on", java.time.LocalDate.class), rs.getObject("dispatch_days", Integer.class),
                        rs.getString("dispatch_cutoff"), rs.getBoolean("age_gate"),
                        rs.getBoolean("gift_note"), rs.getLong("gift_note_fee_minor"),
                        rs.getBoolean("gift_wrap"), rs.getLong("gift_wrap_fee_minor"), rs.getBoolean("cart_suggestions")),
                new Aftersale(rs.getInt("return_days"), rs.getBoolean("reviews_enabled"), rs.getInt("reviews_auto_min"),
                        rs.getInt("review_invite_days"), ReviewSort.valueOf(rs.getString("reviews_sort")), rs.getInt("auto_complete_days"))),
                TenantContext.requireTenantId()).stream().findFirst().orElse(DEFAULTS);
    }

    @Transactional
    public View saveCatalog(Catalog in) {
        if (in == null || in.soldOut() == null) throw new BusinessRuleException("INVALID_SOLD_OUT", "Wybierz, jak pokazywać wyprzedane produkty.");
        if (in.defaultSort() == null) throw new BusinessRuleException("INVALID_SORT", "Wybierz domyślną kolejność produktów.");
        if (!PAGE_SIZES.contains(in.pageSize())) throw new BusinessRuleException("INVALID_PAGE_SIZE", "Na stronie może być 12, 24, 36 lub 48 produktów.");
        if (in.newBadgeDays() < 0 || in.newBadgeDays() > 90) throw new BusinessRuleException("INVALID_NEW_BADGE", "Etykieta „Nowość” może trwać do 90 dni.");
        if (in.lowStockBadge() < 0 || in.lowStockBadge() > 20) throw new BusinessRuleException("INVALID_LOW_STOCK", "Próg „Ostatnie sztuki” to od 1 do 20 sztuk.");
        if (in.saleBadge() == null) throw new BusinessRuleException("INVALID_SALE_BADGE", "Wybierz wygląd etykiety promocji.");
        if (!SOLD_COUNT_MIN.contains(in.soldCountFrom())) throw new BusinessRuleException("INVALID_SOLD_COUNT", "Wybierz próg z listy.");
        upsert("""
                sold_out = ?, default_sort = ?, page_size = ?, new_badge_days = ?, low_stock_badge = ?, show_stock_count = ?, sale_badge = ?,
                card_ratings = ?, sold_count_min = ?, share_buttons = ?, bought_together = ?, back_in_stock = ?""",
                in.soldOut().name(), in.defaultSort().name(), in.pageSize(), in.newBadgeDays(), in.lowStockBadge(), in.showStockCount(),
                in.saleBadge().name(), in.ratingsOnCards(), in.soldCountFrom(), in.sharing(), in.together(), in.notifyWhenBack());
        audit("store.preferences.catalog", Map.ofEntries(Map.entry("soldOut", in.soldOut().name()), Map.entry("defaultSort", in.defaultSort().name()),
                Map.entry("pageSize", in.pageSize()), Map.entry("newBadgeDays", in.newBadgeDays()), Map.entry("lowStockBadge", in.lowStockBadge()),
                Map.entry("showStockCount", in.showStockCount()), Map.entry("saleBadge", in.saleBadge().name()),
                Map.entry("cardRatings", in.ratingsOnCards()), Map.entry("soldCountMin", in.soldCountFrom()), Map.entry("shareButtons", in.sharing()), Map.entry("boughtTogether", in.together()),
                Map.entry("backInStock", in.notifyWhenBack())));
        RequestMemo.clear();
        return current();
    }

    @Transactional
    public View saveCheckout(Checkout in) {
        if (in == null || in.phoneField() == null) throw new BusinessRuleException("INVALID_PHONE_FIELD", "Wybierz, czy telefon jest wymagany.");
        if (in.minOrderMinor() != null && (in.minOrderMinor() < 1 || in.minOrderMinor() > 100_000_000L)) {
            throw new BusinessRuleException("INVALID_MIN_ORDER", "Minimalna wartość zamówienia musi być większa od zera.");
        }
        if (in.maxQuantity() != null && (in.maxQuantity() < 1 || in.maxQuantity() > 999)) {
            throw new BusinessRuleException("INVALID_MAX_QUANTITY", "Limit sztuk to od 1 do 999.");
        }
        String prefix = in.orderPrefix() == null ? "" : in.orderPrefix().strip().toUpperCase(java.util.Locale.ROOT);
        if (!PREFIX.matcher(prefix).matches()) {
            throw new BusinessRuleException("INVALID_ORDER_PREFIX", "Prefiks to do 6 liter lub cyfr, opcjonalnie zakończonych myślnikiem (np. BW-).");
        }
        String pauseMessage = in.pauseMessage() == null || in.pauseMessage().isBlank() ? null : in.pauseMessage().strip();
        if (pauseMessage != null && pauseMessage.length() > 200) {
            throw new BusinessRuleException("INVALID_PAUSE_MESSAGE", "Komunikat o przerwie może mieć do 200 znaków.");
        }
        boolean paused = Boolean.TRUE.equals(in.ordersPaused());
        java.time.LocalDate resumeOn = paused ? in.ordersResumeOn() : null;
        if (resumeOn != null && !resumeOn.isAfter(java.time.LocalDate.now(WARSAW))) {
            throw new BusinessRuleException("INVALID_RESUME_DATE", "Data wznowienia zamówień musi być w przyszłości.");
        }
        if (in.dispatchDays() != null && !DISPATCH_DAYS.contains(in.dispatchDays())) {
            throw new BusinessRuleException("INVALID_DISPATCH_DAYS", "Wybierz czas wysyłki z listy.");
        }
        if (!CUTOFF.matcher(in.cutoff()).matches()) {
            throw new BusinessRuleException("INVALID_DISPATCH_CUTOFF", "Podaj godzinę w formacie GG:MM, np. 14:00.");
        }
        if (in.giftFee() < 0 || in.giftFee() > 1_000_000) {
            throw new BusinessRuleException("INVALID_GIFT_FEE", "Cena liściku nie może być ujemna ani większa niż 10 000 zł.");
        }
        if (in.wrapFee() < 0 || in.wrapFee() > 1_000_000) {
            throw new BusinessRuleException("INVALID_GIFT_WRAP_FEE", "Cena pakowania nie może być ujemna ani większa niż 10 000 zł.");
        }
        upsert("""
                min_order_minor = ?, max_quantity = ?, phone_field = ?, company_field = ?, note_field = ?, order_prefix = ?,
                discount_field = ?, marketing_consent = ?, customer_accounts = ?, orders_paused = ?, pause_message = ?, orders_resume_on = ?,
                dispatch_days = ?, dispatch_cutoff = ?, age_gate = ?, gift_note = ?, gift_note_fee_minor = ?,
                gift_wrap = ?, gift_wrap_fee_minor = ?, cart_suggestions = ?""",
                in.minOrderMinor(), in.maxQuantity(), in.phoneField().name(), in.companyField(), in.noteField(), prefix,
                in.discountCodes(), in.consentBox(), in.accounts().name(), paused, pauseMessage, resumeOn, in.dispatchDays(), in.cutoff(), in.adultsOnly(), in.giftMessages(), in.giftFee(),
                in.giftWrapping(), in.wrapFee(), in.suggestions());
        java.util.Map<String, Object> details = new java.util.HashMap<>();
        details.put("minOrderMinor", in.minOrderMinor());
        details.put("maxQuantity", in.maxQuantity());
        details.put("phoneField", in.phoneField().name());
        details.put("companyField", in.companyField());
        details.put("noteField", in.noteField());
        details.put("orderPrefix", prefix);
        details.put("discountField", in.discountCodes());
        details.put("marketingConsent", in.consentBox());
        details.put("customerAccounts", in.accounts().name());
        details.put("ordersPaused", paused);
        details.put("ordersResumeOn", resumeOn == null ? "" : resumeOn.toString());
        details.put("dispatchDays", in.dispatchDays() == null ? "" : in.dispatchDays());
        details.put("dispatchCutoff", in.cutoff());
        details.put("ageGate", in.adultsOnly());
        details.put("giftNote", in.giftMessages());
        details.put("giftNoteFeeMinor", in.giftFee());
        details.put("giftWrap", in.giftWrapping());
        details.put("giftWrapFeeMinor", in.wrapFee());
        details.put("cartSuggestions", in.suggestions());
        audit("store.preferences.checkout", details);
        RequestMemo.clear();
        return current();
    }

    @Transactional
    public View saveAftersale(Aftersale in) {
        if (in == null || in.returnDays() < STATUTORY_RETURN_DAYS || in.returnDays() > 365) {
            throw new BusinessRuleException("INVALID_RETURN_DAYS", "Termin zwrotu to od 14 (minimum ustawowe) do 365 dni.");
        }
        if (in.reviewsAutoMin() < 0 || in.reviewsAutoMin() > 5) throw new BusinessRuleException("INVALID_REVIEWS_AUTO", "Wybierz od 1 do 5 gwiazdek albo ręczną akceptację.");
        if (!INVITE_DAYS.contains(in.inviteDays())) {
            throw new BusinessRuleException("INVALID_REVIEW_INVITE_DAYS", "Zaproszenie do opinii można wysłać od razu albo po 3, 7, 14 lub 30 dniach.");
        }
        if (!AUTO_COMPLETE_DAYS.contains(in.completeAfterDays())) {
            throw new BusinessRuleException("INVALID_AUTO_COMPLETE_DAYS", "Automatyczna realizacja może nastąpić po 3, 7, 14, 21 lub 30 dniach od wysyłki.");
        }
        upsert("return_days = ?, reviews_enabled = ?, reviews_auto_min = ?, review_invite_days = ?, reviews_sort = ?, auto_complete_days = ?",
                in.returnDays(), in.reviewsEnabled(), in.reviewsAutoMin(), in.inviteDays(), in.sort().name(), in.completeAfterDays());
        audit("store.preferences.aftersale", Map.of("returnDays", in.returnDays(), "reviewsEnabled", in.reviewsEnabled(),
                "reviewsAutoMin", in.reviewsAutoMin(), "reviewInviteDays", in.inviteDays(), "reviewsSort", in.sort().name(),
                "autoCompleteDays", in.completeAfterDays()));
        RequestMemo.clear();
        return current();
    }

    /** "BW-" + 1001 → "BW-1001"; the store's own prefix in front of the order number (shown after "#"). */
    public static String orderName(String prefix, long number) {
        return (prefix == null ? "" : prefix) + number;
    }

    private void upsert(String assignments, Object... values) {
        UUID tenant = TenantContext.requireTenantId();
        jdbc.update("insert into store_preferences (tenant_id) values (?) on conflict (tenant_id) do nothing", tenant);
        Object[] args = new Object[values.length + 1];
        System.arraycopy(values, 0, args, 0, values.length);
        args[values.length] = tenant;
        jdbc.update("update store_preferences set " + assignments + ", updated_at = now() where tenant_id = ?", args);
        RequestMemo.clear();
    }

    private void audit(String action, Map<String, ?> details) {
        UUID tenant = TenantContext.requireTenantId();
        Map<String, Object> clean = new java.util.HashMap<>();
        details.forEach((k, v) -> clean.put(k, v == null ? "" : v));
        auditLog.record(AuditEntry.tenant(action, tenant, "store_preferences", null).with(clean));
    }
}
