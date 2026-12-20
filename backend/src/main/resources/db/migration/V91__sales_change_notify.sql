-- Panel reports (overview, Analytics) are cached in Redis under the store's sales version, which the backend moves on
-- when it hears 'sales_changed' (pl.shopivo.shared.cache.StoreChangeListener). Same mechanism as V90, for the order
-- data that V90 leaves out on purpose (the storefront does not show it). Carts are left out: they change with every
-- visit, and the report entries that count them live only a minute.
create or replace function notify_sales_change() returns trigger
    language plpgsql as
$$
declare
    t uuid;
begin
    for t in select distinct tenant_id from changed_rows where tenant_id is not null loop
        perform pg_notify('sales_changed', t::text);
    end loop;
    return null;
end;
$$;

do
$$
declare
    tbl text;
begin
    foreach tbl in array array ['orders', 'order_items', 'order_payments', 'order_refunds', 'return_requests'] loop
        execute format('create trigger sales_change_ins after insert on %I referencing new table as changed_rows '
                       'for each statement execute function notify_sales_change()', tbl);
        execute format('create trigger sales_change_upd after update on %I referencing new table as changed_rows '
                       'for each statement execute function notify_sales_change()', tbl);
        execute format('create trigger sales_change_del after delete on %I referencing old table as changed_rows '
                       'for each statement execute function notify_sales_change()', tbl);
    end loop;
end;
$$;
