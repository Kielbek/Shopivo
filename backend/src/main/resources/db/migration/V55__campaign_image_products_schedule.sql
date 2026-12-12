-- Newsletter campaigns: a main photo, up to 4 product cards and sending at a planned time.
ALTER TABLE newsletter_campaigns
    ADD COLUMN image_id     uuid,
    ADD COLUMN product_ids  uuid[] NOT NULL DEFAULT '{}',
    ADD COLUMN scheduled_at timestamptz;

ALTER TABLE newsletter_campaigns DROP CONSTRAINT newsletter_campaigns_status_ck;
ALTER TABLE newsletter_campaigns ADD CONSTRAINT newsletter_campaigns_status_ck
    CHECK (status IN ('DRAFT', 'SCHEDULED', 'SENDING', 'SENT', 'CANCELED'));
CREATE INDEX newsletter_campaigns_scheduled_idx ON newsletter_campaigns (scheduled_at) WHERE status = 'SCHEDULED';

ALTER TABLE media_assets DROP CONSTRAINT media_assets_owner_ck;
ALTER TABLE media_assets ADD CONSTRAINT media_assets_owner_ck CHECK (owner_type IN ('PRODUCT', 'THEME', 'CATEGORY', 'POST', 'CAMPAIGN'));
