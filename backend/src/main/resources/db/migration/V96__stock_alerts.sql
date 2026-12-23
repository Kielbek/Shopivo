-- „Powiadom mnie, gdy wróci”: a shopper leaves an e-mail at a sold-out variant; one e-mail goes out when it can be bought
-- again, then the request is closed. Not marketing: no consent text, nothing else is ever sent from it. Sent requests are
-- deleted after 30 days, unsent ones after 180 (job), and with the customer's data on an erasure request.
create table stock_alerts
(
    id          uuid primary key,
    tenant_id   uuid        not null references tenants (id) on delete cascade,
    variant_id  uuid        not null references product_variants (id) on delete cascade,
    email       varchar(254) not null,
    created_at  timestamptz not null default now(),
    notified_at timestamptz,
    constraint stock_alerts_email_ck check (email = lower(email) and position('@' in email) > 1)
);
-- one open request per address and variant
create unique index stock_alerts_open_uk on stock_alerts (tenant_id, variant_id, email) where notified_at is null;
create index stock_alerts_open_idx on stock_alerts (variant_id) where notified_at is null;
create index stock_alerts_tenant_idx on stock_alerts (tenant_id, created_at);

-- Sklep i zakupy → Katalog: the form on sold-out products, on unless the merchant switches it off
alter table store_preferences add column back_in_stock boolean not null default true;
