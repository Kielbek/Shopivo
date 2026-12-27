-- Sales digest e-mails: each team member chooses for themselves (per store) a daily or weekly summary. No row = off.
create table store_digests
(
    tenant_id    uuid        not null references tenants (id) on delete cascade,
    user_id      uuid        not null references users (id) on delete cascade,
    frequency    varchar(10) not null check (frequency in ('DAILY', 'WEEKLY')),
    last_sent_at timestamptz,
    created_at   timestamptz not null default now(),
    updated_at   timestamptz not null default now(),
    primary key (tenant_id, user_id)
);

alter table store_digests enable row level security;
create policy store_digests_isolation on store_digests using (app_bypass_rls() or tenant_id = app_current_tenant())
    with check (app_bypass_rls() or tenant_id = app_current_tenant());
