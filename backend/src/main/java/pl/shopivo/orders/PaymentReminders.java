package pl.shopivo.orders;

import java.util.UUID;
import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;
import pl.shopivo.shared.tenancy.TenantContext;

@Component
public class PaymentReminders {
    private final JdbcTemplate db;
    private final TransactionTemplate tx;
    private final JavaMailSender mail;
    private final String from;

    public PaymentReminders(JdbcTemplate db, TransactionTemplate tx, JavaMailSender mail,
            @Value("${shopivo.mail.from}") String from) {
        this.db=db;
        this.tx=tx;
        this.mail=mail;
        this.from=from;
    }

    record Due(UUID tenant, UUID id) {}
    record Recipient(String email,long number,String store) {}
    static final String ELIGIBLE = """
        o.status='NEW' and o.payment_method='BANK_TRANSFER' and o.payment_status='UNPAID'
        and o.source='STOREFRONT' and o.reminder_state is null and f.tenant_id=o.tenant_id and f.reminder_hours>0
        and o.created_at>=f.reminders_since and o.created_at<now()-make_interval(hours=>f.reminder_hours)
        and o.created_at>now()-make_interval(days=>coalesce((select unpaid_cancel_days from store_payment_settings
          where tenant_id=o.tenant_id),7))
        """;

    @Scheduled(cron="0 */15 * * * *")
    @SchedulerLock(name="orders.transfer.reminder",lockAtMostFor="PT12M")
    public void run() {
        var due=TenantContext.callAsSystem(()->tx.execute(s->db.query(
            "select o.tenant_id,o.id from orders o,store_settings f where "+ELIGIBLE+" order by o.created_at limit 100",
            (rs,i)->new Due(rs.getObject(1,UUID.class),rs.getObject(2,UUID.class)))));
        for (var d:due) TenantContext.runInTenant(d.tenant(),()->send(d));
    }

    // Claim once before contacting SMTP. An ambiguous delivery must not cause repeated reminders.
    private void send(Due d) {
        var result=tx.execute(s->db.query("""
            update orders o set reminder_state='SENDING' from store_settings f, stores st
            where o.id=? and o.tenant_id=? and st.tenant_id=o.tenant_id and
            """+ELIGIBLE+" returning o.email,o.number,st.name",
            (rs,i)->new Recipient(rs.getString(1),rs.getLong(2),rs.getString(3)),d.id(),d.tenant()));
        if (result.isEmpty()) return;
        var r=result.getFirst();
        var message=new SimpleMailMessage();
        message.setFrom(from);
        message.setTo(r.email());
        message.setSubject("Przypomnienie o przelewie za zamówienie #"+r.number());
        message.setText(r.store()+" — czekamy na przelew za zamówienie #"+r.number()
            +". Dane do przelewu znajdziesz w potwierdzeniu zamówienia. Jeśli przelew już wysłano, pomiń tę wiadomość.");
        boolean sent;
        try { mail.send(message); sent=true; }
        catch (org.springframework.mail.MailException e) { sent=false; }
        boolean ok=sent;
        tx.executeWithoutResult(s->{
            db.update("update orders set reminder_state=? where id=? and tenant_id=?",ok?"SENT":"FAILED",d.id(),d.tenant());
            Orders.event(db,d.tenant(),d.id(),"NOTE",ok?"Wysłano przypomnienie o przelewie":"Nie udało się potwierdzić wysłania przypomnienia",true,null);
        });
    }

    record Delay(UUID tenant, UUID shipment) {}
    record Alert(UUID orderId, long number, int days, String email) {}

    static final String STALE = """
        f.tenant_id=o.tenant_id and x.tenant_id=o.tenant_id and x.order_id=o.id and f.stale_days>0
        and f.order_email is not null and not x.sandbox and o.status in ('PROCESSING','SHIPPED')
        and x.status in ('READY','PENDING','IN_TRANSIT','READY_FOR_PICKUP')
        and x.status_changed_at<now()-make_interval(days=>f.stale_days)
        and x.alerted_for_status_at is distinct from x.status_changed_at
        """;

    @Scheduled(cron="0 13 * * * *")
    @SchedulerLock(name="orders.shipment.stale",lockAtMostFor="PT12M")
    public void alertDelays() {
        var due=TenantContext.callAsSystem(()->tx.execute(s->db.query(
            "select x.tenant_id,x.id from orders o,store_settings f,shipments x where "+STALE+" order by x.status_changed_at limit 100",
            (rs,i)->new Delay(rs.getObject(1,UUID.class),rs.getObject(2,UUID.class)))));
        for(var d:due) TenantContext.runInTenant(d.tenant(),()->alert(d));
    }

    private void alert(Delay d) {
        var result=tx.execute(s->db.query("""
            update shipments x set alerted_for_status_at=x.status_changed_at from orders o, store_settings f
            where x.tenant_id=? and x.id=? and
            """+STALE+" returning o.id,o.number,f.stale_days,f.order_email",
            (rs,i)->new Alert(rs.getObject(1,UUID.class),rs.getLong(2),rs.getInt(3),rs.getString(4)),d.tenant(),d.shipment()));
        if(result.isEmpty())return;
        var a=result.getFirst();
        var message=new SimpleMailMessage();
        message.setFrom(from);
        message.setTo(a.email());
        message.setSubject("Sprawdź przesyłkę do zamówienia #"+a.number());
        message.setText("Liczba dni bez zmiany statusu przesyłki: co najmniej "+a.days()
                +". Sprawdź zamówienie w panelu i skontaktuj się z przewoźnikiem.");
        boolean sent;
        try { mail.send(message); sent=true; }
        catch (org.springframework.mail.MailException e) { sent=false; }
        boolean ok=sent;
        tx.executeWithoutResult(s->Orders.event(db,d.tenant(),a.orderId(),"NOTE",
                ok?"Wysłano ostrzeżenie o opóźnieniu do sklepu":"Nie udało się potwierdzić wysłania ostrzeżenia do sklepu",true,null));
    }
}
