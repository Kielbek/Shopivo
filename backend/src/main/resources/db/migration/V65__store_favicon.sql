-- The store's browser icon (favicon): an image from the store's own image library (Wygląd → obrazy sklepu).
-- No row = no icon of the store's own (the browser shows its default).
CREATE TABLE store_favicons (
    tenant_id  uuid PRIMARY KEY REFERENCES tenants (id) ON DELETE CASCADE,
    image_id   uuid NOT NULL,
    updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE store_favicons ENABLE ROW LEVEL SECURITY;
CREATE POLICY store_favicons_isolation ON store_favicons
    USING (app_bypass_rls() OR tenant_id = app_current_tenant())
    WITH CHECK (app_bypass_rls() OR tenant_id = app_current_tenant());
