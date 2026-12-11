-- Analytics and advertising tags of a store (GA4, Google Tag Manager, Meta Pixel). Only public identifiers: the
-- storefront loads the tags after the visitor's consent (Consent Mode v2), never before.
CREATE TABLE store_tracking
(
    tenant_id      uuid        PRIMARY KEY REFERENCES tenants (id) ON DELETE CASCADE,
    ga4_id         varchar(20),
    gtm_id         varchar(20),
    meta_pixel_id  varchar(20),
    updated_at     timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT store_tracking_ga4_ck CHECK (ga4_id IS NULL OR ga4_id ~ '^G-[A-Z0-9]{4,16}$'),
    CONSTRAINT store_tracking_gtm_ck CHECK (gtm_id IS NULL OR gtm_id ~ '^GTM-[A-Z0-9]{4,12}$'),
    CONSTRAINT store_tracking_pixel_ck CHECK (meta_pixel_id IS NULL OR meta_pixel_id ~ '^[0-9]{8,20}$')
);

ALTER TABLE store_tracking ENABLE ROW LEVEL SECURITY;
CREATE POLICY store_tracking_isolation ON store_tracking USING (app_bypass_rls() OR tenant_id = app_current_tenant())
    WITH CHECK (app_bypass_rls() OR tenant_id = app_current_tenant());
