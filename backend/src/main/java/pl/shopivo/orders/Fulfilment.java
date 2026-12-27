package pl.shopivo.orders;

import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.context.event.EventListener;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pl.shopivo.shared.error.BusinessRuleException;
import pl.shopivo.shared.error.ConflictException;
import pl.shopivo.shared.tenancy.TenantContext;

@Service
@Transactional
public class Fulfilment {
    private final JdbcTemplate db;
    private final Orders orders;

    public Fulfilment(JdbcTemplate db, Orders orders) {
        this.db = db;
        this.orders = orders;
    }

    public record Rules(boolean acceptPaid, boolean shipOnScan, int reminderHours, int staleDays, long vipMinor, long version) {}
    public record Line(UUID id, String ean, Integer grams, Integer length, Integer width, Integer height, boolean digital, String delivery) {}
    public record Plan(List<Line> lines, Instant packedAt, int parcels, String tag, String reminder, boolean delayed) {}

    static final String DELAYED = """
        exists (select 1 from shipments s join store_settings f on f.tenant_id=s.tenant_id
          where s.order_id=o.id and s.tenant_id=o.tenant_id and f.stale_days>0
          and s.status in ('PENDING','READY','IN_TRANSIT','READY_FOR_PICKUP')
          and s.status_changed_at < now() - make_interval(days => f.stale_days))
        """;

    public Rules rules() {
        return db.queryForObject("""
            select accept_paid,ship_on_scan,reminder_hours,stale_days,vip_minor,workflow_version
            from store_settings where tenant_id=?
            """, (rs,i) -> new Rules(rs.getBoolean(1),rs.getBoolean(2),rs.getInt(3),rs.getInt(4),rs.getLong(5),rs.getLong(6)),
            TenantContext.requireTenantId());
    }

    public Rules save(Rules r) {
        if (r.reminderHours()<0 || r.reminderHours()>168 || r.staleDays()<0 || r.staleDays()>30
                || r.vipMinor()<0 || r.vipMinor()>1000000000L) {
            throw new BusinessRuleException("RULE_RANGE","Sprawdź zakresy wartości.");
        }
        if (db.update("""
            update store_settings set reminders_since=case when reminder_hours=0 then now() else reminders_since end,accept_paid=?,ship_on_scan=?,reminder_hours=?,stale_days=?,vip_minor=?,
              workflow_version=workflow_version+1 where tenant_id=? and workflow_version=?
            """, r.acceptPaid(), r.shipOnScan(), r.reminderHours(), r.staleDays(), r.vipMinor(),
            TenantContext.requireTenantId(),r.version())!=1) throw conflict();
        return rules();
    }

    private ConflictException conflict() {
        return new ConflictException("VERSION_CONFLICT","Dane uległy zmianie. Odśwież widok.");
    }

    public Plan plan(UUID id) {
        UUID tenant = TenantContext.requireTenantId();
        var lines = db.query("""
            select i.id,v.ean,v.weight_grams,v.length_mm,v.width_mm,v.height_mm,coalesce(i.is_digital,p.type='DIGITAL',false),i.delivery_status
            from order_items i left join product_variants v on v.id=i.variant_id and v.tenant_id=i.tenant_id
            left join products p on p.id=i.product_id and p.tenant_id=i.tenant_id
            where i.order_id=? and i.tenant_id=?
            """, (rs,i) -> new Line(rs.getObject(1,UUID.class),rs.getString(2),rs.getObject(3,Integer.class),
                rs.getObject(4,Integer.class),rs.getObject(5,Integer.class),rs.getObject(6,Integer.class),rs.getBoolean(7),rs.getString(8)),id,tenant);
        return db.query("select packed_at,parcel_count,fulfilment_tag,reminder_state," + DELAYED
            + " from orders o where o.id=? and o.tenant_id=?", (rs,i) -> new Plan(lines,
            rs.getTimestamp(1)==null ? null : rs.getTimestamp(1).toInstant(),rs.getInt(2),rs.getString(3),rs.getString(4),
            rs.getBoolean(5)),id,tenant).stream().findFirst().orElseThrow(() ->
            new pl.shopivo.shared.error.NotFoundException("Nie znaleziono zamówienia."));
    }

    public Plan pack(UUID id, long version, int parcels, java.util.Map<UUID,Integer> counts, UUID actor) {
        UUID tenant = TenantContext.requireTenantId();
        var order = orders.get(id);
        if (parcels<1 || parcels>10 || (parcels>1 && (order.shippingCarrier()==null ||
                order.paymentMethod()==OrderModel.PaymentMethod.COD || order.paymentStatus()!=OrderModel.PaymentStatus.PAID))) {
            throw new BusinessRuleException("PARCEL_COUNT","Podział wymaga opłaconego zamówienia z przewoźnikiem bez pobrania.");
        }
        var digital = plan(id).lines().stream().filter(Line::digital).map(Line::id).toList();
        var items = order.items().stream().filter(i -> !digital.contains(i.id())).toList();
        if (counts==null || items.isEmpty() || items.stream().anyMatch(i -> !Integer.valueOf(i.quantity()).equals(counts.get(i.id()))))
            throw new BusinessRuleException("INCOMPLETE","Sprawdź ilości produktów.");
        if (db.update("""
            update orders set packed_at=now(),parcel_count=?,version=version+1,updated_at=now()
            where id=? and tenant_id=? and version=? and status='PROCESSING' and packed_at is null
            and (payment_status='PAID' or (payment_method='COD' and payment_status='UNPAID'))
            and (?=1 or not exists(select 1 from shipments where order_id=? and tenant_id=? and status not in ('FAILED','CANCELED')))
            """,parcels,id,tenant,version,parcels,id,tenant)!=1) throw conflict();
        Orders.event(db,tenant,id,"NOTE","Spakowano zamówienie. Liczba paczek: "+parcels,true,actor);
        return plan(id);
    }

    @EventListener
    public void paid(OrderEvents.OrderPaid event) {
        if (db.update("""
            update orders o set status='PROCESSING', updated_at=now(),version=version+1
            where o.id=? and o.tenant_id=? and o.status='NEW' and o.payment_status='PAID'
            and exists(select 1 from store_settings f where f.tenant_id=o.tenant_id and f.accept_paid)
            """,event.orderId(),event.tenantId())==1)
            Orders.event(db,event.tenantId(),event.orderId(),"STATUS","Automatycznie przyjęto po wpłacie",false,null);
    }

    @EventListener
    public void placed(OrderEvents.OrderPlaced event) {
        db.update("""
            update order_items i set is_digital=(p.type='DIGITAL'),
              delivery_key=case when p.type='DIGITAL' then p.delivery_key end,
              delivery_status=case when p.type='DIGITAL' and p.delivery_key is not null then 'WAITING' end
            from products p where p.id=i.product_id and p.tenant_id=i.tenant_id and i.order_id=? and i.tenant_id=?
            """,event.orderId(),event.tenantId());
        if (db.update("""
            update orders o set fulfilment_tag='VIP' from store_settings f where o.id=? and o.tenant_id=?
            and f.tenant_id=o.tenant_id and f.vip_minor>0 and o.total_minor>=f.vip_minor
            """,event.orderId(),event.tenantId())==1)
            Orders.event(db,event.tenantId(),event.orderId(),"NOTE","Automatycznie dodano tag VIP",true,null);
    }

    public Plan tag(UUID id, String tag, UUID actor) {
        var value = tag==null ? "" : tag.strip();
        if (value.length()>32) throw new BusinessRuleException("TAG_LENGTH","Tag może mieć do 32 znaków.");
        UUID tenant=TenantContext.requireTenantId();
        if (db.update("update orders set fulfilment_tag=nullif(?,'') where id=? and tenant_id=?",value,id,tenant)==1)
            Orders.event(db,tenant,id,"NOTE",value.isEmpty()?"Usunięto tag":"Tag: "+value,true,actor);
        return plan(id);
    }
}
