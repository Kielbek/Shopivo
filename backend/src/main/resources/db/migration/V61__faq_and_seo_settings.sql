-- FAQ of the store: questions and answers grouped by topic, shown at /faq (with FAQPage structured data) when switched
-- on. No settings row = on; the page exists only once at least one question is visible.
CREATE TABLE faq_settings (
    tenant_id   uuid PRIMARY KEY REFERENCES tenants (id) ON DELETE CASCADE,
    enabled     boolean NOT NULL DEFAULT true,
    title       text CHECK (title IS NULL OR length(title) <= 80),
    intro       text CHECK (intro IS NULL OR length(intro) <= 300),
    updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE faq_items (
    id          uuid PRIMARY KEY,
    tenant_id   uuid NOT NULL REFERENCES tenants (id) ON DELETE CASCADE,
    topic       text NOT NULL CHECK (length(topic) BETWEEN 1 AND 60),
    question    text NOT NULL CHECK (length(question) BETWEEN 3 AND 200),
    answer      text NOT NULL CHECK (length(answer) BETWEEN 1 AND 4000),
    visible     boolean NOT NULL DEFAULT true,
    position    integer NOT NULL DEFAULT 0,
    created_at  timestamptz NOT NULL DEFAULT now(),
    updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX faq_items_tenant_position ON faq_items (tenant_id, position);

-- Search engines: site ownership for Google Search Console (meta tag token or HTML file name) and Bing Webmaster Tools.
CREATE TABLE seo_settings (
    tenant_id           uuid PRIMARY KEY REFERENCES tenants (id) ON DELETE CASCADE,
    google_verification text CHECK (google_verification IS NULL OR google_verification ~ '^[A-Za-z0-9_-]{10,100}$'),
    google_html_file    text CHECK (google_html_file IS NULL OR google_html_file ~ '^google[a-f0-9]{8,32}\.html$'),
    bing_verification   text CHECK (bing_verification IS NULL OR bing_verification ~ '^[A-Za-z0-9]{8,64}$'),
    updated_at          timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE faq_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY faq_settings_isolation ON faq_settings
    USING (app_bypass_rls() OR tenant_id = app_current_tenant())
    WITH CHECK (app_bypass_rls() OR tenant_id = app_current_tenant());
ALTER TABLE faq_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY faq_items_isolation ON faq_items
    USING (app_bypass_rls() OR tenant_id = app_current_tenant())
    WITH CHECK (app_bypass_rls() OR tenant_id = app_current_tenant());
ALTER TABLE seo_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY seo_settings_isolation ON seo_settings
    USING (app_bypass_rls() OR tenant_id = app_current_tenant())
    WITH CHECK (app_bypass_rls() OR tenant_id = app_current_tenant());
