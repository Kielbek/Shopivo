-- Invoices for store orders through the merchant's own invoicing account (Fakturownia): issued automatically when an
-- order is paid (cash on delivery: when completed) or by hand from the order.

CREATE TABLE invoicing_accounts
(
    tenant_id        uuid PRIMARY KEY REFERENCES tenants (id) ON DELETE CASCADE,
    provider         varchar(20)  NOT NULL,
    -- account address: https://<domain>.fakturownia.pl
    domain           varchar(63)  NOT NULL,
    -- the merchant's API token, AES-GCM (bound to the store); never returned
    token_encrypted  text         NOT NULL,
    -- AUTO: issued by itself; MANUAL: only with the button on the order
    mode             varchar(10)  NOT NULL DEFAULT 'AUTO',
    -- ALL: every order; COMPANY: only when the customer asked for a company invoice
    scope            varchar(10)  NOT NULL DEFAULT 'ALL',
    send_email       boolean      NOT NULL DEFAULT true,
    created_at       timestamptz  NOT NULL DEFAULT now(),
    updated_at       timestamptz  NOT NULL DEFAULT now(),
    version          bigint       NOT NULL DEFAULT 0,
    CONSTRAINT invoicing_accounts_provider_ck CHECK (provider IN ('FAKTUROWNIA')),
    CONSTRAINT invoicing_accounts_mode_ck CHECK (mode IN ('AUTO', 'MANUAL')),
    CONSTRAINT invoicing_accounts_scope_ck CHECK (scope IN ('ALL', 'COMPANY'))
);

CREATE TABLE order_invoices
(
    tenant_id    uuid         NOT NULL REFERENCES tenants (id) ON DELETE CASCADE,
    order_id     uuid         NOT NULL REFERENCES orders (id) ON DELETE CASCADE,
    provider     varchar(20)  NOT NULL,
    status       varchar(10)  NOT NULL,
    external_id  varchar(40),
    number       varchar(60),
    view_url     varchar(300),
    pdf_url      varchar(300),
    error        varchar(500),
    created_at   timestamptz  NOT NULL DEFAULT now(),
    updated_at   timestamptz  NOT NULL DEFAULT now(),
    PRIMARY KEY (tenant_id, order_id),
    CONSTRAINT order_invoices_status_ck CHECK (status IN ('ISSUED', 'FAILED'))
);

DO $$
DECLARE t text;
BEGIN
    FOREACH t IN ARRAY ARRAY['invoicing_accounts', 'order_invoices']
    LOOP
        EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
        EXECUTE format('CREATE POLICY %I ON %I USING (app_bypass_rls() OR tenant_id = app_current_tenant()) '
                       || 'WITH CHECK (app_bypass_rls() OR tenant_id = app_current_tenant())', t || '_isolation', t);
    END LOOP;
END
$$;
