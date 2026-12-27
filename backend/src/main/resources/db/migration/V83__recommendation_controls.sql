-- Merchant control over recommendations: hand-picked related products and products never recommended.

-- Related products chosen by the merchant ("Może Ci się spodobać" on the product page, cart suggestions), in order.
CREATE TABLE product_related
(
    tenant_id  uuid     NOT NULL REFERENCES tenants (id) ON DELETE CASCADE,
    product_id uuid     NOT NULL REFERENCES products (id) ON DELETE CASCADE,
    related_id uuid     NOT NULL REFERENCES products (id) ON DELETE CASCADE,
    position   smallint NOT NULL,
    PRIMARY KEY (product_id, related_id),
    CONSTRAINT product_related_self_ck CHECK (product_id <> related_id)
);
CREATE INDEX product_related_tenant_idx ON product_related (tenant_id, product_id, position);

ALTER TABLE product_related ENABLE ROW LEVEL SECURITY;
CREATE POLICY product_related_isolation ON product_related
    USING (app_bypass_rls() OR tenant_id = app_current_tenant())
    WITH CHECK (app_bypass_rls() OR tenant_id = app_current_tenant());

-- Products the store never shows in recommendation lists (bestsellers, deals, similar, cart suggestions...).
CREATE TABLE recommendation_exclusions
(
    tenant_id  uuid        NOT NULL REFERENCES tenants (id) ON DELETE CASCADE,
    product_id uuid        NOT NULL REFERENCES products (id) ON DELETE CASCADE,
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (product_id)
);
CREATE INDEX recommendation_exclusions_tenant_idx ON recommendation_exclusions (tenant_id);

ALTER TABLE recommendation_exclusions ENABLE ROW LEVEL SECURITY;
CREATE POLICY recommendation_exclusions_isolation ON recommendation_exclusions
    USING (app_bypass_rls() OR tenant_id = app_current_tenant())
    WITH CHECK (app_bypass_rls() OR tenant_id = app_current_tenant());
