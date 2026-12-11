package pl.shopivo.newsletter;

import java.time.Instant;
import java.util.Locale;
import java.util.UUID;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pl.shopivo.audit.AuditEntry;
import pl.shopivo.audit.AuditLog;
import pl.shopivo.shared.marketing.MarketingOptOut;
import pl.shopivo.shared.tenancy.TenantContext;

/**
 * Who a store may send marketing e-mails to: confirmed newsletter subscribers, or someone who ticked the marketing
 * consent at checkout after their last "unsubscribe". Unsubscribing from any marketing e-mail opts the address out of
 * all of them (newsletter, cart reminders, the customer's marketing consent).
 */
@Service
public class MarketingConsents {

    private final JdbcTemplate jdbc;
    private final MarketingTokens tokens;
    private final ApplicationEventPublisher events;
    private final AuditLog auditLog;

    MarketingConsents(JdbcTemplate jdbc, MarketingTokens tokens, ApplicationEventPublisher events, AuditLog auditLog) {
        this.jdbc = jdbc;
        this.tokens = tokens;
        this.events = events;
        this.auditLog = auditLog;
    }

    /** Link token for the "unsubscribe" link and the List-Unsubscribe header of a marketing e-mail to {@code email}. */
    public String unsubscribeToken(String email) {
        return tokens.issue(TenantContext.requireTenantId(), email);
    }

    @Transactional(readOnly = true)
    public boolean mayEmail(String email, boolean checkoutConsent, Instant consentAt) {
        UUID tenant = TenantContext.requireTenantId();
        String e = email.toLowerCase(Locale.ROOT);
        Boolean subscribed = jdbc.queryForObject(
                "select exists (select 1 from newsletter_subscribers where tenant_id = ? and email = ? and status = 'CONFIRMED')",
                Boolean.class, tenant, e);
        if (Boolean.TRUE.equals(subscribed)) return true;
        if (!checkoutConsent || consentAt == null) return false;
        Boolean optedOutLater = jdbc.queryForObject(
                "select exists (select 1 from marketing_opt_outs where tenant_id = ? and email = ? and created_at >= ?)",
                Boolean.class, tenant, e, java.sql.Timestamp.from(consentAt));
        return !Boolean.TRUE.equals(optedOutLater);
    }

    /** A signed unsubscribe link was used. Returns false for a token that is not genuine (nothing happens then). */
    @Transactional
    public boolean optOut(String token) {
        UUID tenant = TenantContext.requireTenantId();
        String email = tokens.verify(tenant, token).orElse(null);
        if (email == null) return false;
        jdbc.update("""
                insert into marketing_opt_outs (tenant_id, email) values (?, ?)
                on conflict (tenant_id, email) do update set created_at = now()
                """, tenant, email);
        jdbc.update("""
                update newsletter_subscribers set status = 'UNSUBSCRIBED', unsubscribed_at = now()
                where tenant_id = ? and email = ? and status in ('CONFIRMED', 'PENDING')
                """, tenant, email);
        events.publishEvent(new MarketingOptOut(tenant, email));
        auditLog.record(AuditEntry.tenant("marketing.unsubscribed", tenant, "newsletter", null));
        return true;
    }
}
