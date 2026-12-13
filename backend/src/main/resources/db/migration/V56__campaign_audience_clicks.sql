-- Campaign recipients chosen by group, and clicks on the links of sent campaigns (for results and order attribution).
ALTER TABLE newsletter_campaigns
    ADD COLUMN audience             varchar(20) NOT NULL DEFAULT 'ALL',
    ADD COLUMN audience_category_id uuid,
    ADD CONSTRAINT newsletter_campaigns_audience_ck CHECK (audience IN ('ALL', 'CUSTOMERS', 'NON_CUSTOMERS', 'CATEGORY_BUYERS')),
    ADD CONSTRAINT newsletter_campaigns_audience_category_ck CHECK ((audience = 'CATEGORY_BUYERS') = (audience_category_id IS NOT NULL));

-- One row per recipient and link; repeated clicks only raise the counter.
CREATE TABLE newsletter_clicks
(
    tenant_id      uuid          NOT NULL REFERENCES tenants (id) ON DELETE CASCADE,
    campaign_id    uuid          NOT NULL REFERENCES newsletter_campaigns (id) ON DELETE CASCADE,
    subscriber_id  uuid          NOT NULL,
    url            varchar(1000) NOT NULL,
    clicks         integer       NOT NULL DEFAULT 1,
    first_at       timestamptz   NOT NULL DEFAULT now(),
    last_at        timestamptz   NOT NULL DEFAULT now(),
    PRIMARY KEY (campaign_id, subscriber_id, url)
);
CREATE INDEX newsletter_clicks_tenant_idx ON newsletter_clicks (tenant_id, campaign_id);

ALTER TABLE newsletter_clicks ENABLE ROW LEVEL SECURITY;
CREATE POLICY newsletter_clicks_isolation ON newsletter_clicks USING (app_bypass_rls() OR tenant_id = app_current_tenant())
    WITH CHECK (app_bypass_rls() OR tenant_id = app_current_tenant());

-- Attribution looks orders up by e-mail address
CREATE INDEX IF NOT EXISTS orders_tenant_email_idx ON orders (tenant_id, lower(email), created_at);
