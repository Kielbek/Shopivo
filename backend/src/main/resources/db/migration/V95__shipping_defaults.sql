-- Default parcel of a store: prefills the shipment form, is used for shipments created in bulk from the order list
-- and, when auto_create is on, for the shipment created by itself once an order is paid (or placed with cash on
-- delivery). Not part of the store's public data: no store_change triggers (listed in StorefrontResponseCacheIT).
CREATE TABLE shipping_defaults
(
    tenant_id       uuid        PRIMARY KEY REFERENCES tenants (id) ON DELETE CASCADE,
    auto_create     boolean     NOT NULL DEFAULT false,
    locker_template varchar(10) NOT NULL DEFAULT 'small',
    weight_grams    integer     NOT NULL DEFAULT 1000,
    length_mm       integer     NOT NULL DEFAULT 300,
    width_mm        integer     NOT NULL DEFAULT 200,
    height_mm       integer     NOT NULL DEFAULT 100,
    sending_method  varchar(20) NOT NULL DEFAULT 'PARCEL_LOCKER',
    updated_at      timestamptz NOT NULL DEFAULT now(),
    version         bigint      NOT NULL DEFAULT 0,
    CONSTRAINT shipping_defaults_template_ck CHECK (locker_template IN ('small', 'medium', 'large')),
    CONSTRAINT shipping_defaults_weight_ck CHECK (weight_grams BETWEEN 1 AND 30000),
    CONSTRAINT shipping_defaults_dims_ck CHECK (length_mm BETWEEN 10 AND 3000 AND width_mm BETWEEN 10 AND 3000 AND height_mm BETWEEN 10 AND 3000),
    CONSTRAINT shipping_defaults_sending_ck CHECK (sending_method IN ('PARCEL_LOCKER', 'COURIER_PICKUP'))
);
