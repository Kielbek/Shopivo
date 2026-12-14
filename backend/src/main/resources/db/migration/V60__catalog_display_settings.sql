-- How the storefront lists sold-out products: SHOW (as any other), LAST (after the available ones), HIDE (not in lists;
-- the product page itself still opens, e.g. from an old link). No row = SHOW.
CREATE TABLE catalog_display_settings (
    tenant_id   uuid PRIMARY KEY REFERENCES tenants (id) ON DELETE CASCADE,
    sold_out    text NOT NULL DEFAULT 'SHOW' CHECK (sold_out IN ('SHOW', 'LAST', 'HIDE')),
    updated_at  timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE catalog_display_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY catalog_display_settings_isolation ON catalog_display_settings
    USING (app_bypass_rls() OR tenant_id = app_current_tenant())
    WITH CHECK (app_bypass_rls() OR tenant_id = app_current_tenant());
