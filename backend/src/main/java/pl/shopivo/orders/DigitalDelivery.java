package pl.shopivo.orders;

import java.util.UUID;
import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;
import pl.shopivo.media.ObjectStorage;
import pl.shopivo.shared.error.BusinessRuleException;
import pl.shopivo.shared.tenancy.TenantContext;

/** One immutable PDF per digital product. Never expose the private storage key to a browser. */
@Service
public class DigitalDelivery {
    private final ObjectStorage storage;
    private final JdbcTemplate db;
    private final TransactionTemplate tx;
    private final JavaMailSender mail;
    private final String from;

    public DigitalDelivery(ObjectStorage storage, JdbcTemplate db, TransactionTemplate tx, JavaMailSender mail,
            @Value("${shopivo.mail.from}") String from) {
        this.storage=storage;
        this.db=db;
        this.tx=tx;
        this.mail=mail;
        this.from=from;
    }

    public boolean enabled(UUID id) {
        UUID tenant=TenantContext.requireTenantId();
        return tx.execute(s->db.query("select delivery_key is not null from products where tenant_id=? and id=? and type='DIGITAL'",
            (rs,i)->rs.getBoolean(1),tenant,id).stream().findFirst().orElseThrow(() ->
            new BusinessRuleException("DIGITAL_PRODUCT","Najpierw zapisz produkt cyfrowy.")));
    }

    public void configure(UUID id, byte[] pdf) {
        var tenant=TenantContext.requireTenantId();
        enabled(id);
        String key=null;
        if (pdf!=null) {
            if (pdf.length>5_000_000 || pdf.length<5 || !new String(pdf,0,5,java.nio.charset.StandardCharsets.US_ASCII).equals("%PDF-"))
                throw new BusinessRuleException("PDF_REQUIRED","Wybierz PDF do 5 MB.");
            try (var doc=org.apache.pdfbox.Loader.loadPDF(pdf)) {
                if (doc.isEncrypted() || doc.getNumberOfPages()==0) throw new java.io.IOException();
            } catch(java.io.IOException e) {
                throw new BusinessRuleException("INVALID_PDF","Wybierz prawidłowy PDF bez hasła.");
            }
            key="private-orders/"+tenant+"/"+id+"/"+UUID.randomUUID()+".pdf";
            storage.put(key,pdf,"application/pdf");
        }
        String next=key;
        try {
            tx.executeWithoutResult(s->{
                if (db.update("update products set delivery_key=? where tenant_id=? and id=? and type='DIGITAL'",next,tenant,id)!=1)
                    throw new BusinessRuleException("DIGITAL_PRODUCT","Zapisz produkt cyfrowy.");
            });
        } catch(RuntimeException e) {
            if(next!=null)storage.delete(next);
            throw e;
        }
    }

    record Job(UUID tenant, UUID order, UUID line) {}
    record FileMail(String key,String email,long number,String name,String language) {}

    @Scheduled(cron="0 * * * * *")
    @SchedulerLock(name="orders.deliver.pdf",lockAtMostFor="PT12M")
    public void run() {
        var jobs=TenantContext.callAsSystem(()->tx.execute(s->db.query("""
            select i.tenant_id,i.order_id,i.id from order_items i join orders o on o.id=i.order_id and o.tenant_id=i.tenant_id
            where i.delivery_status='WAITING' and o.payment_status='PAID' and o.status<>'CANCELED'
            order by o.paid_at limit 50
            """,(rs,i)->new Job(rs.getObject(1,UUID.class),rs.getObject(2,UUID.class),rs.getObject(3,UUID.class)))));
        for(var j:jobs) TenantContext.runInTenant(j.tenant(),()->send(j));
    }

    private void send(Job job) {
        var claimed=tx.execute(s->db.query("""
            update order_items i set delivery_status='SENDING' from orders o
            where i.id=? and i.tenant_id=? and i.delivery_status='WAITING' and i.order_id=o.id and i.tenant_id=o.tenant_id
            and o.status<>'CANCELED' and o.payment_status='PAID' returning i.delivery_key,o.email,o.number,i.name,o.language
            """,(rs,i)->new FileMail(rs.getString(1),rs.getString(2),rs.getLong(3),rs.getString(4),rs.getString(5)),job.line(),job.tenant()));
        if(claimed.isEmpty())return;
        var file=claimed.getFirst();
        boolean sent;
        try {
            var bytes=storage.get(file.key()).orElseThrow();
            var message=mail.createMimeMessage();
            var helper=new MimeMessageHelper(message,true,"UTF-8");
            helper.setFrom(from);
            helper.setTo(file.email());
            var t=pl.shopivo.shared.mail.MailText.of(file.language());
            helper.setSubject(t.t("pdf.subject","no",file.number()));
            helper.setText(t.t("pdf.text","name",file.name()));
            helper.addAttachment(t.t("pdf.file","no",file.number()),new ByteArrayResource(bytes),"application/pdf");
            mail.send(message);
            sent=true;
        } catch(jakarta.mail.MessagingException | RuntimeException e) { sent=false; }
        boolean ok=sent;
        tx.executeWithoutResult(s->{
            db.update("update order_items set delivery_status=? where tenant_id=? and id=?",ok?"SENT":"FAILED",job.tenant(),job.line());
            Orders.event(db,job.tenant(),job.order(),"NOTE",(ok?"Wysłano PDF: ":"Sprawdź wysyłkę PDF: ")+file.name(),true,null);
        });
    }

    public void retry(UUID id, UUID actor) {
        UUID tenant=TenantContext.requireTenantId();
        tx.executeWithoutResult(s->{
            int n=db.update("""
                update order_items i set delivery_status='WAITING' from orders o
                where i.tenant_id=? and i.order_id=? and o.id=i.order_id and o.tenant_id=i.tenant_id
                and i.delivery_status='FAILED' and o.status<>'CANCELED' and o.payment_status='PAID'
                """,tenant,id);
            if(n==0) throw new BusinessRuleException("NO_FAILED_FILE","Nie ma plików do ponowienia.");
            Orders.event(db,tenant,id,"NOTE","Zlecono ponowną wysyłkę PDF",true,actor);
        });
    }
}
