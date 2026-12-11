-- VAT invoices for paid subscription charges, issued from the platform operator's Fakturownia account (which also
-- sends them to KSeF when enabled there). One row per charge; a PENDING row is claimed before Fakturownia is called.
CREATE TABLE subscription_invoices
(
    charge_id   uuid PRIMARY KEY REFERENCES subscription_charges (id) ON DELETE CASCADE,
    tenant_id   uuid         NOT NULL REFERENCES tenants (id) ON DELETE CASCADE,
    status      varchar(10)  NOT NULL DEFAULT 'PENDING',
    external_id varchar(50),
    number      varchar(100),
    view_url    varchar(500),
    pdf_url     varchar(500),
    error       varchar(400),
    attempts    int          NOT NULL DEFAULT 0,
    created_at  timestamptz  NOT NULL DEFAULT now(),
    updated_at  timestamptz  NOT NULL DEFAULT now(),
    CONSTRAINT subscription_invoices_status_ck CHECK (status IN ('PENDING', 'ISSUED', 'FAILED'))
);
CREATE INDEX subscription_invoices_tenant_idx ON subscription_invoices (tenant_id);

ALTER TABLE subscription_invoices ENABLE ROW LEVEL SECURITY;
CREATE POLICY subscription_invoices_isolation ON subscription_invoices
    USING (app_bypass_rls() OR tenant_id = app_current_tenant())
    WITH CHECK (app_bypass_rls() OR tenant_id = app_current_tenant());
