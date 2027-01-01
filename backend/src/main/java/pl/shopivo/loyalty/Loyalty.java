package pl.shopivo.loyalty;

import java.sql.Timestamp;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pl.shopivo.audit.AuditEntry;
import pl.shopivo.audit.AuditLog;
import pl.shopivo.orders.DiscountCodes;
import pl.shopivo.shared.error.BusinessRuleException;
import pl.shopivo.shared.error.NotFoundException;
import pl.shopivo.shared.persistence.UuidV7;
import pl.shopivo.shared.plan.PlanFeature;
import pl.shopivo.shared.plan.PlanFeatures;
import pl.shopivo.shared.tenancy.TenantContext;
import pl.shopivo.stores.StorePreferences;

/**
 * Points of a store's customers with an account. A paid order earns {@code pointsPerZloty} for each full złoty of
 * products after discounts (no delivery, no gift cards), available after {@code pendingDays}; canceling or editing the
 * order corrects them. {@code pointsPerReward} points buy {@code rewardMinor} off an order as a personal code.
 */
@Service
public class Loyalty implements pl.shopivo.accounts.OrderPoints {

    public static final int MAX_UNITS = 50;

    /** {@code inStore}: in-store sales by card; left out (clients from before it existed) = off. */
    public record Settings(boolean enabled, int pointsPerZloty, int pointsPerReward, long rewardMinor, int pendingDays, Boolean inStore) {
        public Settings {
            inStore = Boolean.TRUE.equals(inStore);
        }
    }

    public enum Kind { EARNED, REVOKED, REDEEMED, ADJUSTED, IN_STORE }

    public record Transaction(int points, Kind kind, Long orderNumber, UUID orderId, String code, String note, String actorName,
            Instant availableAt, Instant createdAt) {
    }

    public record Summary(int balance, int pending) {
    }

    /** A code the customer bought with points ({@code used}: already spent on an order). */
    public record RewardCode(String code, long amountMinor, boolean used, Instant createdAt) {
    }

    public record Member(UUID accountId, String email, String name, int balance, int pending, Instant lastActivity) {
    }

    public record MemberDetail(Member member, List<Transaction> transactions) {
    }

    /** What a signed-in customer sees in their account. */
    public record AccountView(boolean enabled, Settings settings, int balance, int pending, int redeemableUnits, List<Transaction> transactions,
            List<RewardCode> codes, String cardNumber) {
    }

    private final JdbcTemplate jdbc;
    private final DiscountCodes codes;
    private final PlanFeatures plan;
    private final StorePreferences preferences;
    private final AuditLog auditLog;

    Loyalty(JdbcTemplate jdbc, DiscountCodes codes, PlanFeatures plan, StorePreferences preferences, AuditLog auditLog) {
        this.jdbc = jdbc;
        this.codes = codes;
        this.plan = plan;
        this.preferences = preferences;
        this.auditLog = auditLog;
    }

    // ---------------------------------------------------------------- settings

    @Transactional(readOnly = true)
    public Settings settings() {
        return jdbc.query("select * from loyalty_settings where tenant_id = ?", (rs, i) -> new Settings(rs.getBoolean("enabled"),
                rs.getInt("points_per_zloty"), rs.getInt("points_per_reward"), rs.getLong("reward_minor"), rs.getInt("pending_days"), rs.getBoolean("in_store")),
                TenantContext.requireTenantId()).stream().findFirst().orElse(new Settings(false, 1, 100, 500, 14, false));
    }

    /** On only with the plan feature and customer accounts in the store. */
    @Transactional(readOnly = true)
    public boolean active() {
        UUID tenant = TenantContext.requireTenantId();
        return settings().enabled() && plan.enabled(tenant, PlanFeature.MARKETING_TOOLS)
                && preferences.current().checkout().accounts() != StorePreferences.AccountMode.DISABLED;
    }

    @Transactional
    public Settings configure(Settings in) {
        UUID tenant = TenantContext.requireTenantId();
        if (in.pointsPerZloty() < 1 || in.pointsPerZloty() > 100) throw rule("Za 1 zł można dać od 1 do 100 punktów.");
        if (in.pointsPerReward() < 10 || in.pointsPerReward() > 100_000) throw rule("Liczba punktów na nagrodę: od 10 do 100 000.");
        if (in.rewardMinor() < 100 || in.rewardMinor() > 100_000) throw rule("Wartość nagrody: od 1 zł do 1000 zł.");
        if (in.pendingDays() < 0 || in.pendingDays() > 60) throw rule("Okres oczekiwania: od 0 do 60 dni.");
        if (in.enabled()) {
            plan.require(tenant, PlanFeature.MARKETING_TOOLS);
            if (preferences.current().checkout().accounts() == StorePreferences.AccountMode.DISABLED) {
                throw new BusinessRuleException("LOYALTY_NEEDS_ACCOUNTS",
                        "Punkty zbierają klienci z kontem. Włącz konta klientów w Ustawieniach → Sklep i zakupy.");
            }
        }
        jdbc.update("""
                insert into loyalty_settings (tenant_id, enabled, points_per_zloty, points_per_reward, reward_minor, pending_days, in_store)
                values (?, ?, ?, ?, ?, ?, ?)
                on conflict (tenant_id) do update set enabled = excluded.enabled, points_per_zloty = excluded.points_per_zloty,
                    points_per_reward = excluded.points_per_reward, reward_minor = excluded.reward_minor, pending_days = excluded.pending_days,
                    in_store = excluded.in_store, updated_at = now()""", tenant, in.enabled(), in.pointsPerZloty(), in.pointsPerReward(), in.rewardMinor(), in.pendingDays(), in.inStore());
        Map<String, Object> details = new LinkedHashMap<>();
        details.put("inStore", in.inStore());
        details.put("enabled", in.enabled());
        details.put("pointsPerZloty", in.pointsPerZloty());
        details.put("pointsPerReward", in.pointsPerReward());
        details.put("rewardMinor", in.rewardMinor());
        details.put("pendingDays", in.pendingDays());
        auditLog.record(AuditEntry.tenant("loyalty.configured", tenant, "loyalty", null).with(details));
        return settings();
    }

    // ---------------------------------------------------------------- earning

    /**
     * Brings the points of an order in line with it: what a paid, not canceled order earns now minus what it already
     * gave. Called when the order is paid, canceled or edited; running it again changes nothing. The programme must be
     * on when the order is paid; later corrections happen even if it was switched off since.
     */
    @Transactional
    public int syncOrder(UUID orderId) {
        UUID tenant = TenantContext.requireTenantId();
        List<Map<String, Object>> rows = jdbc.queryForList("""
                select o.email, o.status, o.payment_status, o.subtotal_minor, o.discount_minor, coalesce(o.main_rate, 0) as main_rate,
                       coalesce((select sum(oi.line_total_minor) from order_items oi join products p on p.id = oi.product_id
                                 where oi.tenant_id = o.tenant_id and oi.order_id = o.id and p.gift_card), 0) as cards_minor
                from orders o where o.tenant_id = ? and o.id = ?""", tenant, orderId);
        if (rows.isEmpty()) return 0;
        Map<String, Object> o = rows.getFirst();
        UUID account = jdbc.query("select id from customer_accounts where tenant_id = ? and email = lower(?) and email_verified_at is not null for update",
                (rs, i) -> rs.getObject(1, UUID.class), tenant, o.get("email")).stream().findFirst().orElse(null);
        if (account == null) return 0;
        Integer given = jdbc.queryForObject("""
                select coalesce(sum(points), 0) from loyalty_transactions
                where tenant_id = ? and order_id = ? and kind in ('EARNED', 'REVOKED')""", Integer.class, tenant, orderId);
        boolean had = Boolean.TRUE.equals(jdbc.queryForObject("""
                select exists(select 1 from loyalty_transactions where tenant_id = ? and order_id = ? and kind = 'EARNED')""",
                Boolean.class, tenant, orderId));
        Settings s = settings();
        boolean counts = "PAID".equals(o.get("payment_status")) && !"CANCELED".equals(o.get("status"));
        if (!had && (!counts || !active())) return 0;
        long base = ((Number) o.get("subtotal_minor")).longValue() - ((Number) o.get("discount_minor")).longValue()
                - ((Number) o.get("cards_minor")).longValue();
        // points are per unit of the store's main currency: an order in an extra currency counts at its rate
        base = new java.math.BigDecimal(base).multiply(new java.math.BigDecimal(o.get("main_rate").toString()))
                .setScale(0, java.math.RoundingMode.DOWN).longValue();
        int target = counts ? (int) Math.min(Integer.MAX_VALUE / 2, Math.max(0, base) / 100 * s.pointsPerZloty()) : 0;
        int delta = target - (given == null ? 0 : given);
        if (delta == 0) return 0;
        Instant available = delta > 0 ? Instant.now().plus(s.pendingDays(), ChronoUnit.DAYS) : Instant.now();
        jdbc.update("""
                insert into loyalty_transactions (id, tenant_id, account_id, points, kind, order_id, available_at)
                values (?, ?, ?, ?, ?, ?, ?)""", UuidV7.generate(), tenant, account, delta, delta > 0 ? "EARNED" : "REVOKED", orderId,
                Timestamp.from(available));
        return delta;
    }

    // ---------------------------------------------------------------- customer

    @Transactional(readOnly = true)
    public Integer orderPoints(UUID accountId, UUID orderId) {
        if (!active()) return null;
        return jdbc.queryForObject("""
                select sum(points) from loyalty_transactions where tenant_id = ? and account_id = ?
                  and order_id = ? and kind in ('EARNED','REVOKED')
                """, Integer.class, TenantContext.requireTenantId(), accountId, orderId);
    }

    @Transactional(readOnly = true)
    public AccountView account(UUID accountId) {
        Settings s = settings();
        boolean on = active();
        Summary sum = summary(accountId);
        int units = on ? Math.min(MAX_UNITS, Math.max(0, sum.balance()) / s.pointsPerReward()) : 0;
        List<RewardCode> rewardCodes = jdbc.query("""
                select d.code, d.value, d.used_count > 0 as used, d.created_at from loyalty_transactions t
                join discount_codes d on d.id = t.discount_code_id
                where t.tenant_id = ? and t.account_id = ? and t.kind = 'REDEEMED' order by t.created_at desc limit 20""",
                (rs, i) -> new RewardCode(rs.getString("code"), rs.getLong("value"), rs.getBoolean("used"), rs.getTimestamp("created_at").toInstant()),
                TenantContext.requireTenantId(), accountId);
        String card = on && s.inStore() ? jdbc.queryForObject(
                "select loyalty_card from customer_accounts where tenant_id = ? and id = ?",
                String.class, TenantContext.requireTenantId(), accountId) : null;
        return new AccountView(on, s, sum.balance(), sum.pending(), units, transactions(accountId, 30), rewardCodes, card);
    }

    /** {@code units} rewards for {@code units × pointsPerReward} points: one personal code worth {@code units × rewardMinor}. */
    @Transactional
    public RewardCode redeem(UUID accountId, int units) {
        UUID tenant = TenantContext.requireTenantId();
        if (!active()) throw new BusinessRuleException("LOYALTY_OFF", "Program lojalnościowy jest teraz wyłączony.");
        String email = jdbc.query("select email from customer_accounts where tenant_id = ? and id = ? and email_verified_at is not null for update",
                (rs, i) -> rs.getString(1), tenant, accountId).stream().findFirst()
                .orElseThrow(() -> new BusinessRuleException("EMAIL_NOT_VERIFIED", "Potwierdź adres e-mail, aby wymieniać punkty."));
        Settings s = settings();
        if (units < 1 || units > MAX_UNITS) throw rule("Wybierz liczbę nagród od 1 do " + MAX_UNITS + ".");
        int cost = units * s.pointsPerReward();
        int balance = summary(accountId).balance();
        if (cost > balance) {
            throw new BusinessRuleException("LOYALTY_NOT_ENOUGH", "Masz " + balance + " pkt, a ta nagroda kosztuje " + cost + " pkt.");
        }
        long amount = (long) units * s.rewardMinor();
        DiscountCodes.IssuedCode code = codes.issuePersonalAmount("PKT", email, amount, null);
        jdbc.update("""
                insert into loyalty_transactions (id, tenant_id, account_id, points, kind, discount_code_id) values (?, ?, ?, ?, 'REDEEMED', ?)""",
                UuidV7.generate(), tenant, accountId, -cost, code.id());
        auditLog.record(AuditEntry.tenant("loyalty.redeemed", tenant, "customer_account", accountId).with(Map.of("points", cost, "amountMinor", amount)));
        return new RewardCode(code.code(), amount, false, Instant.now());
    }

    // ---------------------------------------------------------------- panel

    @Transactional(readOnly = true)
    public List<Member> members(String query) {
        String q = query == null || query.isBlank() ? null : "%" + query.strip().toLowerCase().replace("%", "\\%").replace("_", "\\_") + "%";
        return jdbc.query("""
                select a.id, a.email, a.first_name, a.last_name,
                       coalesce(sum(t.points) filter (where t.available_at <= now()), 0) as balance,
                       coalesce(sum(t.points) filter (where t.available_at > now()), 0) as pending,
                       max(t.created_at) as last_activity
                from loyalty_transactions t join customer_accounts a on a.id = t.account_id
                where t.tenant_id = ? and (?::text is null or a.email like ? or lower(a.first_name || ' ' || a.last_name) like ?)
                group by a.id, a.email, a.first_name, a.last_name
                order by balance desc, last_activity desc limit 200""", (rs, i) -> member(rs), TenantContext.requireTenantId(), q, q, q);
    }

    @Transactional(readOnly = true)
    public MemberDetail member(UUID accountId) {
        return new MemberDetail(memberRow(accountId), transactions(accountId, 100));
    }

    @Transactional(readOnly = true)
    public MemberDetail byCard(String card) {
        if (!active() || !settings().inStore()) throw rule("Obsługa kart jest wyłączona.");
        UUID id = jdbc.query("select id from customer_accounts where tenant_id = ? and loyalty_card = ?",
                (rs, i) -> rs.getObject(1, UUID.class), TenantContext.requireTenantId(), card)
                .stream().findFirst().orElseThrow(() -> new NotFoundException("Nie znaleziono tej karty w sklepie."));
        return member(id);
    }

    @Transactional
    public MemberDetail sale(UUID accountId, long amountMinor, String receipt, int expectedPoints, UUID actor) {
        UUID tenant = TenantContext.requireTenantId();
        Settings s = settings();
        if (!s.inStore() || !active()) throw rule("Sprzedaż stacjonarna jest wyłączona.");
        String ref = receipt == null ? "" : receipt.strip().toUpperCase(java.util.Locale.ROOT);
        if (!ref.matches("[A-Z0-9][A-Z0-9./_-]{0,63}")) throw rule("Podaj poprawny numer paragonu.");
        if (amountMinor < 100 || amountMinor > 100_000_000) throw rule("Podaj kwotę od 1 do 1 000 000 zł.");
        int points = (int) (amountMinor / 100) * s.pointsPerZloty();
        if (points != expectedPoints) throw rule("Przelicznik się zmienił. Odśwież stronę przed naliczeniem punktów.");
        memberRow(accountId);
        int added = jdbc.update("""
                insert into loyalty_transactions (id, tenant_id, account_id, points, kind, receipt, purchase_minor, actor_user_id, available_at)
                values (?, ?, ?, ?, 'IN_STORE', ?, ?, ?, now() + ? * interval '1 day')
                on conflict (tenant_id, receipt) do nothing""",
                UuidV7.generate(), tenant, accountId, points, ref, amountMinor, actor, s.pendingDays());
        if (added == 0) throw rule("Za ten paragon przyznano już punkty.");
        auditLog.record(AuditEntry.tenant("loyalty.sale", tenant, "customer_account", accountId)
                .with(Map.of("points", points, "receipt", ref, "amountMinor", amountMinor)));
        return member(accountId);
    }

    /** Merchant's correction ({@code points} ± with a reason), e.g. after a return or as a gesture. Available at once. */
    @Transactional
    public MemberDetail adjust(UUID accountId, int points, String note, UUID actor) {
        UUID tenant = TenantContext.requireTenantId();
        if (points == 0 || Math.abs(points) > 1_000_000) throw rule("Podaj liczbę punktów różną od zera.");
        String reason = note == null ? "" : note.strip();
        if (reason.isEmpty()) throw new BusinessRuleException("NOTE_REQUIRED", "Podaj powód korekty — zobaczy go klient w historii punktów.");
        if (reason.length() > 300) throw rule("Powód może mieć najwyżej 300 znaków.");
        Integer exists = jdbc.queryForObject("select count(*) from customer_accounts where tenant_id = ? and id = ?", Integer.class, tenant, accountId);
        if (exists == null || exists == 0) throw new NotFoundException("Nie znaleziono konta klienta.");
        jdbc.update("""
                insert into loyalty_transactions (id, tenant_id, account_id, points, kind, note, actor_user_id) values (?, ?, ?, ?, 'ADJUSTED', ?, ?)""",
                UuidV7.generate(), tenant, accountId, points, reason, actor);
        auditLog.record(AuditEntry.tenant("loyalty.adjusted", tenant, "customer_account", accountId).with(Map.of("points", points)));
        return member(accountId);
    }

    /** The customer of an e-mail address (panel's customer page): null without an account in the store. */
    @Transactional(readOnly = true)
    public MemberDetail forEmail(String email) {
        UUID account = jdbc.query("select id from customer_accounts where tenant_id = ? and email = lower(?)", (rs, i) -> rs.getObject(1, UUID.class),
                TenantContext.requireTenantId(), email).stream().findFirst().orElse(null);
        return account == null ? null : member(account);
    }

    // ---------------------------------------------------------------- helpers

    Summary summary(UUID accountId) {
        return jdbc.queryForObject("""
                select coalesce(sum(points) filter (where available_at <= now()), 0) as balance,
                       coalesce(sum(points) filter (where available_at > now()), 0) as pending
                from loyalty_transactions where tenant_id = ? and account_id = ?""",
                (rs, i) -> new Summary(rs.getInt("balance"), rs.getInt("pending")), TenantContext.requireTenantId(), accountId);
    }

    private Member memberRow(UUID accountId) {
        return jdbc.query("""
                select a.id, a.email, a.first_name, a.last_name,
                       coalesce((select sum(points) from loyalty_transactions t where t.tenant_id = a.tenant_id and t.account_id = a.id and t.available_at <= now()), 0) as balance,
                       coalesce((select sum(points) from loyalty_transactions t where t.tenant_id = a.tenant_id and t.account_id = a.id and t.available_at > now()), 0) as pending,
                       (select max(created_at) from loyalty_transactions t where t.tenant_id = a.tenant_id and t.account_id = a.id) as last_activity
                from customer_accounts a where a.tenant_id = ? and a.id = ?""", (rs, i) -> member(rs), TenantContext.requireTenantId(), accountId)
                .stream().findFirst().orElseThrow(() -> new NotFoundException("Nie znaleziono konta klienta."));
    }

    private static Member member(java.sql.ResultSet rs) throws java.sql.SQLException {
        Timestamp last = rs.getTimestamp("last_activity");
        String name = (rs.getString("first_name") + " " + rs.getString("last_name")).strip();
        return new Member(rs.getObject("id", UUID.class), rs.getString("email"), name, rs.getInt("balance"), rs.getInt("pending"),
                last == null ? null : last.toInstant());
    }

    private List<Transaction> transactions(UUID accountId, int limit) {
        return jdbc.query("""
                select t.points, t.kind, o.number, t.order_id, d.code,
                       case when t.kind = 'IN_STORE' then 'Paragon ' || t.receipt else t.note end as note,
                       nullif(trim(coalesce(u.first_name, '') || ' ' || coalesce(u.last_name, '')), '') as actor, t.available_at, t.created_at
                from loyalty_transactions t
                left join orders o on o.id = t.order_id
                left join discount_codes d on d.id = t.discount_code_id
                left join users u on u.id = t.actor_user_id
                where t.tenant_id = ? and t.account_id = ? order by t.created_at desc, t.id desc limit ?""",
                (rs, i) -> new Transaction(rs.getInt("points"), Kind.valueOf(rs.getString("kind")), (Long) rs.getObject("number"),
                        rs.getObject("order_id", UUID.class), rs.getString("code"), rs.getString("note"), rs.getString("actor"),
                        rs.getTimestamp("available_at").toInstant(), rs.getTimestamp("created_at").toInstant()),
                TenantContext.requireTenantId(), accountId, limit);
    }

    private static BusinessRuleException rule(String message) {
        return new BusinessRuleException("INVALID_LOYALTY", message);
    }
}
