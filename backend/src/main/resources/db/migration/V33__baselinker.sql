-- BaseLinker (Base.com) on the merchant's own account: Shopivo is the source of products (catalogue, prices, stock);
-- BaseLinker lists them on marketplaces (Allegro, Amazon…), and what sells there lowers the stock in Shopivo.

CREATE TABLE baselinker_accounts
(
    tenant_id        uuid PRIMARY KEY REFERENCES tenants (id) ON DELETE CASCADE,
    -- the merchant's API token, AES-GCM (bound to the store); never returned
    token_encrypted  text         NOT NULL,
    inventory_id     bigint,
    price_group_id   bigint,
    warehouse_id     varchar(40),
    enabled          boolean      NOT NULL DEFAULT false,
    -- marketplace orders: confirmation time (unix) of the last one taken into account
    orders_from      bigint,
    last_sync_at     timestamptz,
    last_sync_status varchar(10),
    last_sync_message varchar(500),
    created_at       timestamptz  NOT NULL DEFAULT now(),
    updated_at       timestamptz  NOT NULL DEFAULT now(),
    version          bigint       NOT NULL DEFAULT 0,
    CONSTRAINT baselinker_accounts_status_ck CHECK (last_sync_status IS NULL OR last_sync_status IN ('OK', 'WARNING', 'ERROR'))
);

-- A Shopivo product (with options) or variant ↔ its product in the BaseLinker catalogue
CREATE TABLE baselinker_products
(
    tenant_id      uuid        NOT NULL REFERENCES tenants (id) ON DELETE CASCADE,
    -- variant_id null: the parent product of a product with options
    product_id     uuid        NOT NULL REFERENCES products (id) ON DELETE CASCADE,
    variant_id     uuid REFERENCES product_variants (id) ON DELETE CASCADE,
    bl_product_id  bigint      NOT NULL,
    synced_at      timestamptz NOT NULL DEFAULT now(),
    data_hash      varchar(64)
);
CREATE UNIQUE INDEX baselinker_products_variant_uq ON baselinker_products (tenant_id, variant_id) WHERE variant_id IS NOT NULL;
CREATE UNIQUE INDEX baselinker_products_parent_uq ON baselinker_products (tenant_id, product_id) WHERE variant_id IS NULL;
CREATE UNIQUE INDEX baselinker_products_bl_uq ON baselinker_products (tenant_id, bl_product_id);

-- Marketplace order lines already taken off the stock (each once)
CREATE TABLE baselinker_order_lines
(
    tenant_id           uuid        NOT NULL REFERENCES tenants (id) ON DELETE CASCADE,
    bl_order_id         bigint      NOT NULL,
    bl_order_product_id bigint      NOT NULL,
    variant_id          uuid REFERENCES product_variants (id) ON DELETE SET NULL,
    quantity            integer     NOT NULL,
    order_source        varchar(30),
    applied             boolean     NOT NULL,
    created_at          timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (tenant_id, bl_order_id, bl_order_product_id)
);

DO $$
DECLARE t text;
BEGIN
    FOREACH t IN ARRAY ARRAY['baselinker_accounts', 'baselinker_products', 'baselinker_order_lines']
    LOOP
        EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
        EXECUTE format('CREATE POLICY %I ON %I USING (app_bypass_rls() OR tenant_id = app_current_tenant()) '
                       || 'WITH CHECK (app_bypass_rls() OR tenant_id = app_current_tenant())', t || '_isolation', t);
    END LOOP;
END
$$;
