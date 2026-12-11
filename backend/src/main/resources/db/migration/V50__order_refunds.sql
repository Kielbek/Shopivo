-- Refunds sent to the payment operator from the panel. A PENDING row reserves the amount while the operator is called,
-- so two clicks cannot refund more than was paid; its id is the operator idempotency key.
CREATE TABLE order_refunds
(
    id                 uuid PRIMARY KEY,
    tenant_id          uuid         NOT NULL REFERENCES tenants (id) ON DELETE CASCADE,
    order_id           uuid         NOT NULL,
    payment_id         uuid         NOT NULL REFERENCES order_payments (id) ON DELETE CASCADE,
    provider_id        varchar(30)  NOT NULL,
    amount_minor       bigint       NOT NULL CHECK (amount_minor > 0),
    currency           varchar(3)   NOT NULL,
    status             varchar(12)  NOT NULL DEFAULT 'PENDING',
    provider_refund_id varchar(200),
    error              varchar(300),
    created_by         uuid,
    created_at         timestamptz  NOT NULL DEFAULT now(),
    updated_at         timestamptz  NOT NULL DEFAULT now(),
    CONSTRAINT order_refunds_status_ck CHECK (status IN ('PENDING', 'PROCESSING', 'SUCCEEDED', 'FAILED'))
);
CREATE INDEX order_refunds_order_idx ON order_refunds (tenant_id, order_id);

ALTER TABLE order_refunds ENABLE ROW LEVEL SECURITY;
CREATE POLICY order_refunds_isolation ON order_refunds USING (app_bypass_rls() OR tenant_id = app_current_tenant())
    WITH CHECK (app_bypass_rls() OR tenant_id = app_current_tenant());
