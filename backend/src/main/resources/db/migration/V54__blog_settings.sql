-- Whether the store shows its blog. No row = on (stores that already had a blog keep it).
CREATE TABLE blog_settings (
    tenant_id   uuid PRIMARY KEY REFERENCES tenants (id) ON DELETE CASCADE,
    enabled     boolean NOT NULL DEFAULT true,
    updated_at  timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE blog_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY blog_settings_isolation ON blog_settings
    USING (app_bypass_rls() OR tenant_id = app_current_tenant())
    WITH CHECK (app_bypass_rls() OR tenant_id = app_current_tenant());
