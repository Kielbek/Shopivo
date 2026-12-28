-- A markdown with an end: when it ends the variant goes back to the price it had before (and its "price before"), unless
-- someone changed the price in the meantime, which wins.
CREATE TABLE variant_markdowns
(
    variant_id               uuid PRIMARY KEY REFERENCES product_variants (id) ON DELETE CASCADE,
    tenant_id                uuid        NOT NULL REFERENCES tenants (id) ON DELETE CASCADE,
    product_id               uuid        NOT NULL REFERENCES products (id) ON DELETE CASCADE,
    sale_price_minor         bigint      NOT NULL,
    restore_price_minor      bigint      NOT NULL,
    restore_compare_at_minor bigint,
    ends_at                  timestamptz NOT NULL,
    created_at               timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX variant_markdowns_due_idx ON variant_markdowns (ends_at);
CREATE INDEX variant_markdowns_product_idx ON variant_markdowns (tenant_id, product_id);

ALTER TABLE variant_markdowns ENABLE ROW LEVEL SECURITY;
CREATE POLICY variant_markdowns_isolation ON variant_markdowns
    USING (app_bypass_rls() OR tenant_id = app_current_tenant())
    WITH CHECK (app_bypass_rls() OR tenant_id = app_current_tenant());
