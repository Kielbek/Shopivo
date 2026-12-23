package pl.shopivo.shipping;

import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pl.shopivo.audit.AuditEntry;
import pl.shopivo.audit.AuditLog;
import pl.shopivo.orders.OrderModel.ShippingType;
import pl.shopivo.shared.error.BusinessRuleException;
import pl.shopivo.shared.tenancy.TenantContext;
import pl.shopivo.shipping.CarrierModels.ParcelSpec;
import pl.shopivo.shipping.CarrierModels.SendingMethod;

/**
 * The store's default parcel: prefills the shipment form, sizes shipments created in bulk and, with {@code autoCreate},
 * the shipment created by itself when an order is paid (or placed with cash on delivery). A store without a saved row
 * gets the column defaults: auto-creation off, locker size A, 1 kg, 30 × 20 × 10 cm, dropped off at a parcel locker.
 */
@Service
public class ShippingDefaults {

    private final JdbcTemplate jdbc;
    private final AuditLog auditLog;

    ShippingDefaults(JdbcTemplate jdbc, AuditLog auditLog) {
        this.jdbc = jdbc;
        this.auditLog = auditLog;
    }

    public record View(boolean autoCreate, String lockerTemplate, int weightGrams, int lengthMm, int widthMm, int heightMm,
            SendingMethod sendingMethod) {

        static final View DEFAULT = new View(false, "small", 1000, 300, 200, 100, SendingMethod.PARCEL_LOCKER);

        /** The shipment input for an order delivered to a parcel locker or by courier. */
        public Shipments.CreateInput input(boolean locker) {
            return locker ? new Shipments.CreateInput(lockerTemplate, null, null, null, null, sendingMethod)
                    : new Shipments.CreateInput(null, weightGrams, lengthMm, widthMm, heightMm, sendingMethod);
        }
    }

    @Transactional(readOnly = true)
    public View get() {
        return jdbc.query("select * from shipping_defaults where tenant_id = ?", (rs, i) -> new View(rs.getBoolean("auto_create"),
                rs.getString("locker_template"), rs.getInt("weight_grams"), rs.getInt("length_mm"), rs.getInt("width_mm"),
                rs.getInt("height_mm"), SendingMethod.valueOf(rs.getString("sending_method"))), TenantContext.requireTenantId())
                .stream().findFirst().orElse(View.DEFAULT);
    }

    @Transactional
    public View save(View in) {
        UUID tenant = TenantContext.requireTenantId();
        String template = in.lockerTemplate() == null ? "" : in.lockerTemplate().strip().toLowerCase(java.util.Locale.ROOT);
        Shipments.validate(ShippingType.PARCEL_LOCKER, new ParcelSpec(template, null, null, null, null));
        Shipments.validate(ShippingType.COURIER, new ParcelSpec(null, in.weightGrams(), in.lengthMm(), in.widthMm(), in.heightMm()));
        if (in.sendingMethod() == null) throw new BusinessRuleException("INVALID_SENDING", "Wybierz sposób nadania.");
        jdbc.update("""
                insert into shipping_defaults (tenant_id, auto_create, locker_template, weight_grams, length_mm, width_mm, height_mm, sending_method)
                values (?, ?, ?, ?, ?, ?, ?, ?)
                on conflict (tenant_id) do update set auto_create = excluded.auto_create, locker_template = excluded.locker_template,
                    weight_grams = excluded.weight_grams, length_mm = excluded.length_mm, width_mm = excluded.width_mm,
                    height_mm = excluded.height_mm, sending_method = excluded.sending_method, updated_at = now(),
                    version = shipping_defaults.version + 1
                """, tenant, in.autoCreate(), template, in.weightGrams(), in.lengthMm(), in.widthMm(), in.heightMm(), in.sendingMethod().name());
        auditLog.record(AuditEntry.tenant("shipping.defaults.saved", tenant, "shipping", null).with(Map.<String, Object>of("autoCreate", in.autoCreate())));
        return get();
    }
}
