-- Furgonetka.pl "Własne" (own) integration: Furgonetka pulls the store's orders to ship (GET …/orders) and posts back
-- tracking numbers (POST …/orders/{id}/tracking_number). Requests carry a token the store generates in the panel:
-- the hash authenticates, the encrypted copy is shown again to the merchant.
CREATE TABLE furgonetka_order_feeds
(
    tenant_id        uuid PRIMARY KEY REFERENCES tenants (id) ON DELETE CASCADE,
    token_hash       varchar(64) NOT NULL,
    token_encrypted  text        NOT NULL,
    created_at       timestamptz NOT NULL DEFAULT now(),
    last_pull_at     timestamptz,
    last_pull_count  integer,
    last_tracking_at timestamptz
);

ALTER TABLE furgonetka_order_feeds ENABLE ROW LEVEL SECURITY;
CREATE POLICY furgonetka_order_feeds_isolation ON furgonetka_order_feeds
    USING (app_bypass_rls() OR tenant_id = app_current_tenant())
    WITH CHECK (app_bypass_rls() OR tenant_id = app_current_tenant());

-- Pulling orders by last change.
CREATE INDEX IF NOT EXISTS orders_tenant_updated ON orders (tenant_id, updated_at);
