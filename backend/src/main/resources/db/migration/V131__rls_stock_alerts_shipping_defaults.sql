-- Two store tables were created without row level security: back-in-stock requests (customers' e-mail addresses)
-- and the store's default parcel. The code always filters by store; this adds the database-level isolation every
-- other store table has. Background jobs already read them in the system context.
ALTER TABLE stock_alerts ENABLE ROW LEVEL SECURITY;
CREATE POLICY stock_alerts_isolation ON stock_alerts
    USING (app_bypass_rls() OR tenant_id = app_current_tenant())
    WITH CHECK (app_bypass_rls() OR tenant_id = app_current_tenant());

ALTER TABLE shipping_defaults ENABLE ROW LEVEL SECURITY;
CREATE POLICY shipping_defaults_isolation ON shipping_defaults
    USING (app_bypass_rls() OR tenant_id = app_current_tenant())
    WITH CHECK (app_bypass_rls() OR tenant_id = app_current_tenant());
