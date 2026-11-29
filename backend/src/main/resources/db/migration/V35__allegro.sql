-- Allegro on the merchant's own account (OAuth through Shopivo's single Allegro application): offers from store
-- products (matched to Allegro's product catalogue by EAN), prices and stock kept in sync, sales lower the stock.

CREATE TABLE allegro_accounts
(
    tenant_id         uuid PRIMARY KEY REFERENCES tenants (id) ON DELETE CASCADE,
    -- access and refresh token, AES-GCM (bound to the store); never returned
    tokens_encrypted  text         NOT NULL,
    sandbox           boolean      NOT NULL,
    seller_login      varchar(100),
    enabled           boolean      NOT NULL DEFAULT true,
    -- order event log: the last event already handled
    events_from       varchar(64),
    last_sync_at      timestamptz,
    last_sync_status  varchar(10),
    last_sync_message varchar(500),
    created_at        timestamptz  NOT NULL DEFAULT now(),
    updated_at        timestamptz  NOT NULL DEFAULT now(),
    version           bigint       NOT NULL DEFAULT 0,
    CONSTRAINT allegro_accounts_status_ck CHECK (last_sync_status IS NULL OR last_sync_status IN ('OK', 'WARNING', 'ERROR'))
);

CREATE TABLE allegro_offers
(
    tenant_id     uuid         NOT NULL REFERENCES tenants (id) ON DELETE CASCADE,
    variant_id    uuid         NOT NULL REFERENCES product_variants (id) ON DELETE CASCADE,
    product_id    uuid         NOT NULL REFERENCES products (id) ON DELETE CASCADE,
    offer_id      varchar(30),
    -- LISTED: offer exists on Allegro; FAILED: Allegro refused it (error says why)
    status        varchar(10)  NOT NULL,
    error         varchar(500),
    synced_price  bigint,
    synced_stock  integer,
    created_at    timestamptz  NOT NULL DEFAULT now(),
    updated_at    timestamptz  NOT NULL DEFAULT now(),
    PRIMARY KEY (tenant_id, variant_id),
    CONSTRAINT allegro_offers_status_ck CHECK (status IN ('LISTED', 'FAILED'))
);
CREATE UNIQUE INDEX allegro_offers_offer_uq ON allegro_offers (tenant_id, offer_id) WHERE offer_id IS NOT NULL;

-- Allegro order lines already taken off the stock (each once)
CREATE TABLE allegro_order_lines
(
    tenant_id        uuid        NOT NULL REFERENCES tenants (id) ON DELETE CASCADE,
    line_item_id     varchar(64) NOT NULL,
    checkout_form_id varchar(64),
    variant_id       uuid REFERENCES product_variants (id) ON DELETE SET NULL,
    quantity         integer     NOT NULL,
    applied          boolean     NOT NULL,
    created_at       timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (tenant_id, line_item_id)
);

DO $$
DECLARE t text;
BEGIN
    FOREACH t IN ARRAY ARRAY['allegro_accounts', 'allegro_offers', 'allegro_order_lines']
    LOOP
        EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
        EXECUTE format('CREATE POLICY %I ON %I USING (app_bypass_rls() OR tenant_id = app_current_tenant()) '
                       || 'WITH CHECK (app_bypass_rls() OR tenant_id = app_current_tenant())', t || '_isolation', t);
    END LOOP;
END
$$;
