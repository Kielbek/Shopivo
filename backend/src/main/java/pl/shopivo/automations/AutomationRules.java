package pl.shopivo.automations;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pl.shopivo.audit.AuditEntry;
import pl.shopivo.audit.AuditLog;
import pl.shopivo.shared.error.BusinessRuleException;
import pl.shopivo.shared.error.ConflictException;
import pl.shopivo.shared.error.NotFoundException;
import pl.shopivo.shared.persistence.UuidV7;
import pl.shopivo.shared.tenancy.TenantContext;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

/** The store's automation rules: what the panel lists and edits, and what the runner reads for a trigger. */
@Service
public class AutomationRules {

    static final int MAX_RULES = 25;
    static final int MAX_CONDITIONS = 5;
    static final int MAX_ACTIONS = 5;

    public enum Trigger { ORDER_PLACED, ORDER_PAID }

    public enum ConditionType { ORDER_TOTAL_AT_LEAST, ORDER_TOTAL_BELOW, CUSTOMER_ORDER_COUNT_AT_LEAST, CUSTOMER_FIRST_ORDER, PAYMENT_METHOD, CONTAINS_PRODUCT }

    public enum ActionType { TAG_CUSTOMER, ORDER_NOTE, NOTIFY_TEAM, MARK_PROCESSING }

    private static final List<String> PAYMENT_METHODS = List.of("BANK_TRANSFER", "COD", "MANUAL", "ONLINE");

    /** Only the field its type needs is set; {@code productName} is filled in on read, for display. */
    public record Condition(ConditionType type, Long amountMinor, Integer count, String paymentMethod, UUID productId, String productName) {
    }

    /** {@code tag} for TAG_CUSTOMER, {@code text} for ORDER_NOTE (required) and NOTIFY_TEAM (optional message). */
    public record Action(ActionType type, String tag, String text) {
    }

    public record RuleInput(String name, Trigger trigger, List<Condition> conditions, List<Action> actions, Boolean enabled, Long version) {
    }

    public record Rule(UUID id, String name, Trigger trigger, List<Condition> conditions, List<Action> actions, boolean enabled,
            int runCount, Instant lastRunAt, long version) {
    }

    public record Run(UUID orderId, long orderNumber, Instant ranAt, String summary, boolean failed) {
    }

    private final JdbcTemplate jdbc;
    private final JsonMapper json;
    private final AuditLog auditLog;

    AutomationRules(JdbcTemplate jdbc, JsonMapper json, AuditLog auditLog) {
        this.jdbc = jdbc;
        this.json = json;
        this.auditLog = auditLog;
    }

    @Transactional(readOnly = true)
    public List<Rule> list() {
        return withProductNames(jdbc.query("select * from automation_rules where tenant_id = ? order by created_at",
                (rs, i) -> rule(rs), TenantContext.requireTenantId()));
    }

    @Transactional(readOnly = true)
    public Rule get(UUID id) {
        List<Rule> found = jdbc.query("select * from automation_rules where tenant_id = ? and id = ?", (rs, i) -> rule(rs),
                TenantContext.requireTenantId(), id);
        if (found.isEmpty()) throw new NotFoundException("Nie znaleziono reguły.");
        return withProductNames(found).getFirst();
    }

    /** Enabled rules of a trigger, oldest first (the order they run in). */
    @Transactional(readOnly = true)
    public List<Rule> enabledFor(Trigger trigger) {
        return jdbc.query("select * from automation_rules where tenant_id = ? and trigger = ? and enabled order by created_at",
                (rs, i) -> rule(rs), TenantContext.requireTenantId(), trigger.name());
    }

    @Transactional
    public Rule create(RuleInput in) {
        UUID tenant = TenantContext.requireTenantId();
        jdbc.query("select pg_advisory_xact_lock(hashtext(?))", rs -> { }, "automations:" + tenant);
        Integer count = jdbc.queryForObject("select count(*) from automation_rules where tenant_id = ?", Integer.class, tenant);
        if (count != null && count >= MAX_RULES) {
            throw new BusinessRuleException("TOO_MANY_RULES", "Sklep może mieć najwyżej " + MAX_RULES + " reguł. Usuń nieużywaną.");
        }
        Valid v = validate(in);
        UUID id = UuidV7.generate();
        jdbc.update("""
                insert into automation_rules (id, tenant_id, name, trigger, conditions, actions, enabled) values (?, ?, ?, ?, ?::jsonb, ?::jsonb, ?)
                """, id, tenant, v.name(), in.trigger().name(), json.writeValueAsString(v.conditions()), json.writeValueAsString(v.actions()),
                in.enabled() == null || in.enabled());
        auditLog.record(AuditEntry.tenant("automation.created", tenant, "automation", id));
        return get(id);
    }

    @Transactional
    public Rule update(UUID id, RuleInput in) {
        UUID tenant = TenantContext.requireTenantId();
        get(id);
        Valid v = validate(in);
        int updated = jdbc.update("""
                update automation_rules set name = ?, trigger = ?, conditions = ?::jsonb, actions = ?::jsonb, enabled = coalesce(?, enabled),
                    updated_at = now(), version = version + 1
                where tenant_id = ? and id = ? and version = ?
                """, v.name(), in.trigger().name(), json.writeValueAsString(v.conditions()), json.writeValueAsString(v.actions()), in.enabled(),
                tenant, id, in.version() == null ? -1 : in.version());
        if (updated == 0) throw conflict();
        auditLog.record(AuditEntry.tenant("automation.updated", tenant, "automation", id));
        return get(id);
    }

    @Transactional
    public Rule setEnabled(UUID id, boolean enabled) {
        UUID tenant = TenantContext.requireTenantId();
        if (jdbc.update("update automation_rules set enabled = ?, updated_at = now(), version = version + 1 where tenant_id = ? and id = ?",
                enabled, tenant, id) == 0) {
            throw new NotFoundException("Nie znaleziono reguły.");
        }
        auditLog.record(AuditEntry.tenant(enabled ? "automation.enabled" : "automation.disabled", tenant, "automation", id));
        return get(id);
    }

    @Transactional
    public void delete(UUID id) {
        UUID tenant = TenantContext.requireTenantId();
        if (jdbc.update("delete from automation_rules where tenant_id = ? and id = ?", tenant, id) == 0) {
            throw new NotFoundException("Nie znaleziono reguły.");
        }
        auditLog.record(AuditEntry.tenant("automation.deleted", tenant, "automation", id));
    }

    @Transactional(readOnly = true)
    public List<Run> runs(UUID id) {
        get(id);
        return jdbc.query("""
                select r.order_id, o.number, r.ran_at, r.summary, r.failed from automation_runs r join orders o on o.id = r.order_id
                where r.tenant_id = ? and r.rule_id = ? order by r.ran_at desc limit 20
                """, (rs, i) -> new Run(rs.getObject(1, UUID.class), rs.getLong(2), rs.getTimestamp(3).toInstant(), rs.getString(4), rs.getBoolean(5)),
                TenantContext.requireTenantId(), id);
    }

    // ------------------------------------------------------------------------------------------------ runs (runner)

    /** Claims the rule's run for this order; false when it already ran for it. */
    public boolean claim(UUID ruleId, UUID orderId) {
        return jdbc.update("""
                insert into automation_runs (id, tenant_id, rule_id, order_id) values (?, ?, ?, ?) on conflict (rule_id, order_id) do nothing
                """, UuidV7.generate(), TenantContext.requireTenantId(), ruleId, orderId) > 0;
    }

    public void finish(UUID ruleId, UUID orderId, String summary, boolean failed) {
        UUID tenant = TenantContext.requireTenantId();
        String text = summary.length() > 500 ? summary.substring(0, 500) : summary;
        jdbc.update("update automation_runs set summary = ?, failed = ? where tenant_id = ? and rule_id = ? and order_id = ?",
                text, failed, tenant, ruleId, orderId);
        jdbc.update("update automation_rules set run_count = run_count + 1, last_run_at = ? where tenant_id = ? and id = ?",
                Timestamp.from(Instant.now()), tenant, ruleId);
    }

    // ------------------------------------------------------------------------------------------------ validation

    private record Valid(String name, List<Condition> conditions, List<Action> actions) {
    }

    private Valid validate(RuleInput in) {
        String name = in.name() == null ? "" : in.name().strip();
        if (name.isEmpty()) throw new BusinessRuleException("NAME_REQUIRED", "Nadaj regule nazwę.");
        if (name.length() > 80) throw new BusinessRuleException("NAME_TOO_LONG", "Nazwa może mieć najwyżej 80 znaków.");
        if (in.trigger() == null) throw new BusinessRuleException("TRIGGER_REQUIRED", "Wybierz, kiedy reguła ma działać.");
        List<Condition> conditions = in.conditions() == null ? List.of() : in.conditions();
        if (conditions.size() > MAX_CONDITIONS) throw new BusinessRuleException("TOO_MANY_CONDITIONS", "Reguła może mieć najwyżej " + MAX_CONDITIONS + " warunków.");
        List<Action> actions = in.actions() == null ? List.of() : in.actions();
        if (actions.isEmpty()) throw new BusinessRuleException("ACTION_REQUIRED", "Dodaj co najmniej jedną akcję.");
        if (actions.size() > MAX_ACTIONS) throw new BusinessRuleException("TOO_MANY_ACTIONS", "Reguła może mieć najwyżej " + MAX_ACTIONS + " akcji.");
        List<Condition> cleanConditions = new ArrayList<>();
        for (Condition c : conditions) cleanConditions.add(condition(c));
        List<Action> cleanActions = new ArrayList<>();
        for (Action a : actions) cleanActions.add(action(a));
        return new Valid(name, cleanConditions, cleanActions);
    }

    private Condition condition(Condition c) {
        if (c == null || c.type() == null) throw new BusinessRuleException("INVALID_CONDITION", "Wybierz rodzaj warunku.");
        return switch (c.type()) {
            case ORDER_TOTAL_AT_LEAST, ORDER_TOTAL_BELOW -> {
                if (c.amountMinor() == null || c.amountMinor() <= 0 || c.amountMinor() > 100_000_000_00L) {
                    throw new BusinessRuleException("INVALID_AMOUNT", "Podaj kwotę większą od zera.");
                }
                yield new Condition(c.type(), c.amountMinor(), null, null, null, null);
            }
            case CUSTOMER_ORDER_COUNT_AT_LEAST -> {
                if (c.count() == null || c.count() < 2 || c.count() > 1000) {
                    throw new BusinessRuleException("INVALID_COUNT", "Podaj liczbę zamówień od 2 do 1000.");
                }
                yield new Condition(c.type(), null, c.count(), null, null, null);
            }
            case CUSTOMER_FIRST_ORDER -> new Condition(c.type(), null, null, null, null, null);
            case PAYMENT_METHOD -> {
                if (c.paymentMethod() == null || !PAYMENT_METHODS.contains(c.paymentMethod())) {
                    throw new BusinessRuleException("INVALID_PAYMENT_METHOD", "Wybierz sposób płatności.");
                }
                yield new Condition(c.type(), null, null, c.paymentMethod(), null, null);
            }
            case CONTAINS_PRODUCT -> {
                Integer found = c.productId() == null ? Integer.valueOf(0) : jdbc.queryForObject(
                        "select count(*) from products where tenant_id = ? and id = ?", Integer.class, TenantContext.requireTenantId(), c.productId());
                if (found == null || found == 0) throw new BusinessRuleException("INVALID_PRODUCT", "Wybierz produkt.");
                yield new Condition(c.type(), null, null, null, c.productId(), null);
            }
        };
    }

    private static Action action(Action a) {
        if (a == null || a.type() == null) throw new BusinessRuleException("INVALID_ACTION", "Wybierz rodzaj akcji.");
        String text = a.text() == null ? "" : a.text().strip();
        return switch (a.type()) {
            case TAG_CUSTOMER -> {
                String tag = a.tag() == null ? "" : a.tag().strip().replaceAll("\\s+", " ");
                if (tag.isEmpty()) throw new BusinessRuleException("TAG_REQUIRED", "Podaj tag klienta.");
                if (tag.length() > 40) throw new BusinessRuleException("TAG_TOO_LONG", "Tag może mieć najwyżej 40 znaków.");
                yield new Action(a.type(), tag, null);
            }
            case ORDER_NOTE -> {
                if (text.isEmpty()) throw new BusinessRuleException("NOTE_REQUIRED", "Wpisz treść notatki.");
                if (text.length() > 500) throw new BusinessRuleException("NOTE_TOO_LONG", "Notatka może mieć najwyżej 500 znaków.");
                yield new Action(a.type(), null, text);
            }
            case NOTIFY_TEAM -> {
                if (text.length() > 500) throw new BusinessRuleException("MESSAGE_TOO_LONG", "Wiadomość może mieć najwyżej 500 znaków.");
                yield new Action(a.type(), null, text.isEmpty() ? null : text);
            }
            case MARK_PROCESSING -> new Action(a.type(), null, null);
        };
    }

    private static ConflictException conflict() {
        return new ConflictException("VERSION_CONFLICT", "Reguła została w międzyczasie zmieniona. Odśwież stronę.");
    }

    // ------------------------------------------------------------------------------------------------ mapping

    private Rule rule(java.sql.ResultSet rs) throws java.sql.SQLException {
        Timestamp last = rs.getTimestamp("last_run_at");
        return new Rule(rs.getObject("id", UUID.class), rs.getString("name"), Trigger.valueOf(rs.getString("trigger")),
                json.readValue(rs.getString("conditions"), new TypeReference<List<Condition>>() { }),
                json.readValue(rs.getString("actions"), new TypeReference<List<Action>>() { }),
                rs.getBoolean("enabled"), rs.getInt("run_count"), last == null ? null : last.toInstant(), rs.getLong("version"));
    }

    private List<Rule> withProductNames(List<Rule> rules) {
        List<UUID> ids = rules.stream().flatMap(r -> r.conditions().stream()).map(Condition::productId).filter(java.util.Objects::nonNull).distinct().toList();
        if (ids.isEmpty()) return rules;
        Map<UUID, String> names = new HashMap<>();
        jdbc.query("select id, name from products where tenant_id = ? and id = any(?)",
                rs -> { names.put(rs.getObject(1, UUID.class), rs.getString(2)); }, TenantContext.requireTenantId(), ids.toArray(UUID[]::new));
        return rules.stream().map(r -> new Rule(r.id(), r.name(), r.trigger(), r.conditions().stream()
                .map(c -> c.productId() == null ? c : new Condition(c.type(), c.amountMinor(), c.count(), c.paymentMethod(), c.productId(),
                        names.getOrDefault(c.productId(), "Usunięty produkt")))
                .toList(), r.actions(), r.enabled(), r.runCount(), r.lastRunAt(), r.version())).toList();
    }
}
