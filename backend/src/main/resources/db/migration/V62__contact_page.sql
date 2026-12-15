-- The store's contact page (/kontakt): ways to reach customer service (several e-mails and phones, each with a label),
-- opening hours of customer service, an intro and whether the contact form is shown. No row = defaults built from the
-- store's settings (order e-mail and phone).
CREATE TABLE contact_settings (
    tenant_id      uuid PRIMARY KEY REFERENCES tenants (id) ON DELETE CASCADE,
    form_enabled   boolean NOT NULL DEFAULT true,
    title          text CHECK (title IS NULL OR length(title) <= 80),
    intro          text CHECK (intro IS NULL OR length(intro) <= 1000),
    channels       jsonb NOT NULL DEFAULT '[]'::jsonb,
    hours          jsonb NOT NULL DEFAULT '[]'::jsonb,
    hours_note     text CHECK (hours_note IS NULL OR length(hours_note) <= 300),
    response_time  text CHECK (response_time IS NULL OR length(response_time) <= 120),
    show_address   boolean NOT NULL DEFAULT true,
    updated_at     timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE contact_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY contact_settings_isolation ON contact_settings
    USING (app_bypass_rls() OR tenant_id = app_current_tenant())
    WITH CHECK (app_bypass_rls() OR tenant_id = app_current_tenant());
