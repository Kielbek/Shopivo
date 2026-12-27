-- Webhooks of a store: Shopivo POSTs a short JSON event to the merchant's HTTPS address, signed with the endpoint's
-- secret (HMAC-SHA256). The secret is kept encrypted (it is needed to sign). Deliveries are retried with back-off
-- and kept for 30 days.
CREATE TABLE webhook_endpoints (
    id           uuid          PRIMARY KEY,
    tenant_id    uuid          NOT NULL REFERENCES tenants (id) ON DELETE CASCADE,
    url          varchar(500)  NOT NULL,
    description  varchar(120),
    events       text[]        NOT NULL,
    secret_enc   text          NOT NULL,
    enabled      boolean       NOT NULL DEFAULT true,
    created_by   uuid          REFERENCES users (id),
    created_at   timestamptz   NOT NULL DEFAULT now(),
    updated_at   timestamptz   NOT NULL DEFAULT now()
);

CREATE INDEX webhook_endpoints_tenant_idx ON webhook_endpoints (tenant_id, created_at);

CREATE TABLE webhook_deliveries (
    id               uuid          PRIMARY KEY,
    tenant_id        uuid          NOT NULL REFERENCES tenants (id) ON DELETE CASCADE,
    endpoint_id      uuid          NOT NULL REFERENCES webhook_endpoints (id) ON DELETE CASCADE,
    event_type       varchar(40)   NOT NULL,
    payload          text          NOT NULL,
    status           varchar(12)   NOT NULL DEFAULT 'PENDING',
    attempts         integer       NOT NULL DEFAULT 0,
    next_attempt_at  timestamptz   NOT NULL DEFAULT now(),
    last_status      integer,
    last_error       varchar(300),
    duration_ms      integer,
    created_at       timestamptz   NOT NULL DEFAULT now(),
    delivered_at     timestamptz,
    CONSTRAINT webhook_deliveries_status_ck CHECK (status IN ('PENDING', 'DELIVERED', 'FAILED'))
);

CREATE INDEX webhook_deliveries_due_idx ON webhook_deliveries (next_attempt_at) WHERE status = 'PENDING';
CREATE INDEX webhook_deliveries_endpoint_idx ON webhook_deliveries (tenant_id, endpoint_id, created_at DESC);

DO $$
DECLARE t text;
BEGIN
    FOREACH t IN ARRAY ARRAY['webhook_endpoints', 'webhook_deliveries'] LOOP
        EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
        EXECUTE format('CREATE POLICY %I ON %I USING (app_bypass_rls() OR tenant_id = app_current_tenant())
                        WITH CHECK (app_bypass_rls() OR tenant_id = app_current_tenant())', t || '_isolation', t);
    END LOOP;
END $$;
