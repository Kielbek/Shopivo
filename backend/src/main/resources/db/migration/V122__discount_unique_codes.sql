-- Single-use codes of a discount (e.g. 100 different codes printed on cards): each works once, with the discount's
-- conditions. unique_only = the discount's own shared code is not accepted, only these.
ALTER TABLE discount_codes ADD COLUMN unique_only boolean NOT NULL DEFAULT false;

CREATE TABLE discount_unique_codes
(
    id               uuid        PRIMARY KEY,
    tenant_id        uuid        NOT NULL REFERENCES tenants (id) ON DELETE CASCADE,
    discount_code_id uuid        NOT NULL REFERENCES discount_codes (id) ON DELETE CASCADE,
    code             varchar(40) NOT NULL,
    used_at          timestamptz,
    order_id         uuid        REFERENCES orders (id) ON DELETE SET NULL,
    created_at       timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT discount_unique_codes_code_ck CHECK (code ~ '^[A-Z0-9][A-Z0-9_-]{2,39}$'),
    CONSTRAINT discount_unique_codes_used_ck CHECK (order_id IS NULL OR used_at IS NOT NULL)
);
CREATE UNIQUE INDEX discount_unique_codes_code_idx ON discount_unique_codes (tenant_id, code);
CREATE INDEX discount_unique_codes_discount_idx ON discount_unique_codes (tenant_id, discount_code_id, used_at);
CREATE INDEX discount_unique_codes_order_idx ON discount_unique_codes (order_id) WHERE order_id IS NOT NULL;

-- Which single-use code the cart carries (with discount_code_id = its discount)
ALTER TABLE carts ADD COLUMN discount_unique_code_id uuid REFERENCES discount_unique_codes (id) ON DELETE SET NULL;

ALTER TABLE discount_unique_codes ENABLE ROW LEVEL SECURITY;
CREATE POLICY discount_unique_codes_isolation ON discount_unique_codes
    USING (app_bypass_rls() OR tenant_id = app_current_tenant())
    WITH CHECK (app_bypass_rls() OR tenant_id = app_current_tenant());
