-- Public data of a store (catalogue, prices, stock, settings, content, template) is cached in Redis under the store's
-- version. Every change of a store's table sends the store's id on the 'store_changed' channel after commit; the
-- backend listens and moves the store's version on, so the next storefront request reads fresh data.
-- Statement-level triggers with transition tables: one notification per store per statement (PostgreSQL also drops
-- duplicates within a transaction), no row locks, nothing extra for the writer to wait on.

create or replace function notify_store_change() returns trigger
    language plpgsql
as $$
declare
    t uuid;
begin
    for t in select distinct tenant_id from changed_rows where tenant_id is not null loop
        perform pg_notify('store_changed', t::text);
    end loop;
    return null;
end
$$;

-- Tables whose rows never appear in the store's public data, written often (carts, visits, orders, customers' own
-- data, logs). Everything else with tenant_id gets the triggers. StorefrontResponseCacheIT fails when a new tenant table
-- has neither: in the new table's migration, create the three store_change_* triggers as below, or justify leaving
-- it out in the test's list.
do $$
declare
    tbl text;
    excluded text[] := array[
        'allegro_order_lines', 'audit_logs', 'baselinker_order_lines', 'cart_items', 'carts', 'content_revisions',
        'coupon_redemptions', 'customer_account_tokens', 'customer_accounts', 'customer_addresses', 'customer_oauth_states',
        'customer_sessions', 'customer_wishlist', 'customers', 'furgonetka_order_feeds', 'inventory_movements',
        'marketing_opt_outs', 'newsletter_campaigns', 'newsletter_clicks', 'newsletter_deliveries', 'newsletter_subscribers',
        'order_events', 'order_invoices', 'order_items', 'order_payments', 'order_refunds', 'orders', 'return_request_items',
        'return_requests', 'review_invitations', 'shipments', 'store_message_replies', 'store_messages',
        'store_payment_events', 'store_product_views', 'store_rec_stats', 'store_searches', 'store_tax_checks',
        'store_template_versions', 'store_visit_orders', 'store_visitors', 'subscription_charges', 'subscription_events',
        'subscription_invoices', 'tenant_counters', 'tenant_invitations', 'tenant_usage'];
begin
    for tbl in
        select c.table_name from information_schema.columns c
        join information_schema.tables t on t.table_schema = c.table_schema and t.table_name = c.table_name
        where c.table_schema = 'public' and c.column_name = 'tenant_id' and t.table_type = 'BASE TABLE'
          and c.table_name <> all (excluded)
    loop
        execute format('create trigger store_change_ins after insert on %I referencing new table as changed_rows '
            || 'for each statement execute function notify_store_change()', tbl);
        execute format('create trigger store_change_upd after update on %I referencing new table as changed_rows '
            || 'for each statement execute function notify_store_change()', tbl);
        execute format('create trigger store_change_del after delete on %I referencing old table as changed_rows '
            || 'for each statement execute function notify_store_change()', tbl);
    end loop;
end
$$;
