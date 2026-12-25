-- Existing RLS-protected rows keep the tenant boundary. All rules are opt-in.
alter table store_settings
    add column accept_paid boolean not null default false,
    add column ship_on_scan boolean not null default false,
    add column reminder_hours integer not null default 0,
    add column reminders_since timestamptz,
    add column stale_days integer not null default 0,
    add column vip_minor bigint not null default 0,
    add column workflow_version bigint not null default 0;
alter table orders
    add column packed_at timestamptz,
    add column reminder_state varchar(16),
    add column parcel_count integer not null default 1,
    add column fulfilment_tag varchar(32);
alter table shipments add column parcel_no integer not null default 1,
    add column status_changed_at timestamptz not null default now();
create index orders_unpaid_reminder_idx on orders (tenant_id,created_at)
    where status='NEW' and payment_status='UNPAID' and payment_method='BANK_TRANSFER' and reminder_state is null;

alter table products add column delivery_key text;
alter table order_items add column delivery_key text, add column delivery_status varchar(16),
    add column is_digital boolean;
create index pending_downloads_idx on order_items(tenant_id,order_id) where delivery_status='WAITING';

alter table shipments add column alerted_for_status_at timestamptz;
create index orders_packing_idx on orders(tenant_id,created_at desc) where status='PROCESSING' and packed_at is null;
