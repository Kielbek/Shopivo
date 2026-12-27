-- Simple "when → if → then" rules of a store: a trigger (order placed / paid), conditions (all must match) and actions.
create table automation_rules
(
    id          uuid primary key,
    tenant_id   uuid         not null references tenants (id) on delete cascade,
    name        varchar(80)  not null,
    trigger     varchar(20)  not null check (trigger in ('ORDER_PLACED', 'ORDER_PAID')),
    conditions  jsonb        not null default '[]'::jsonb,
    actions     jsonb        not null,
    enabled     boolean      not null default true,
    run_count   integer      not null default 0,
    last_run_at timestamptz,
    created_at  timestamptz  not null default now(),
    updated_at  timestamptz  not null default now(),
    version     bigint       not null default 0
);
create index automation_rules_trigger_idx on automation_rules (tenant_id, trigger) where enabled;

-- One run per rule and order: the history shown in the panel, and the guard against running twice.
create table automation_runs
(
    id        uuid primary key,
    tenant_id uuid         not null references tenants (id) on delete cascade,
    rule_id   uuid         not null references automation_rules (id) on delete cascade,
    order_id  uuid         not null references orders (id) on delete cascade,
    ran_at    timestamptz  not null default now(),
    summary   varchar(500) not null default '',
    failed    boolean      not null default false,
    constraint automation_runs_uk unique (rule_id, order_id)
);
create index automation_runs_rule_idx on automation_runs (tenant_id, rule_id, ran_at desc);

alter table automation_rules enable row level security;
create policy automation_rules_isolation on automation_rules using (app_bypass_rls() or tenant_id = app_current_tenant())
    with check (app_bypass_rls() or tenant_id = app_current_tenant());
alter table automation_runs enable row level security;
create policy automation_runs_isolation on automation_runs using (app_bypass_rls() or tenant_id = app_current_tenant())
    with check (app_bypass_rls() or tenant_id = app_current_tenant());
