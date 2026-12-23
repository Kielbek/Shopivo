-- Saved views of panel lists (filters under a name, as tabs above the table), shared by the store's team.
create table saved_views
(
    id         uuid primary key,
    tenant_id  uuid        not null references tenants (id) on delete cascade,
    list       varchar(20) not null check (list in ('ORDERS', 'PRODUCTS')),
    name       varchar(40) not null,
    filters    jsonb       not null default '{}',
    position   integer     not null default 0,
    created_by uuid,
    created_at timestamptz not null default now()
);
create unique index saved_views_name_idx on saved_views (tenant_id, list, lower(name));

alter table saved_views enable row level security;
create policy saved_views_isolation on saved_views
    using (app_bypass_rls() or tenant_id = app_current_tenant())
    with check (app_bypass_rls() or tenant_id = app_current_tenant());

-- The digital-download tables (V97) get the same tenant isolation as the rest of the schema.
alter table product_files enable row level security;
create policy product_files_isolation on product_files
    using (app_bypass_rls() or tenant_id = app_current_tenant())
    with check (app_bypass_rls() or tenant_id = app_current_tenant());
alter table order_downloads enable row level security;
create policy order_downloads_isolation on order_downloads
    using (app_bypass_rls() or tenant_id = app_current_tenant())
    with check (app_bypass_rls() or tenant_id = app_current_tenant());
alter table order_download_counts enable row level security;
create policy order_download_counts_isolation on order_download_counts
    using (app_bypass_rls() or tenant_id = app_current_tenant())
    with check (app_bypass_rls() or tenant_id = app_current_tenant());
