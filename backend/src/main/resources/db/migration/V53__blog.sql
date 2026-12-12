-- =====================================================================================
-- V53 — a professional blog: categories, cover photo, photos in the text, author, tags,
-- related products and scheduled publication of posts.
-- =====================================================================================

CREATE TABLE blog_categories
(
    id          uuid PRIMARY KEY,
    tenant_id   uuid         NOT NULL REFERENCES tenants (id) ON DELETE CASCADE,
    name        varchar(60)  NOT NULL,
    slug        varchar(80)  NOT NULL,
    position    integer      NOT NULL DEFAULT 0,
    created_at  timestamptz  NOT NULL DEFAULT now(),
    CONSTRAINT blog_categories_slug_uk UNIQUE (tenant_id, slug)
);
CREATE INDEX blog_categories_tenant_idx ON blog_categories (tenant_id, position);

ALTER TABLE blog_categories ENABLE ROW LEVEL SECURITY;
CREATE POLICY blog_categories_isolation ON blog_categories
    USING (app_bypass_rls() OR tenant_id = app_current_tenant())
    WITH CHECK (app_bypass_rls() OR tenant_id = app_current_tenant());

ALTER TABLE content_entries
    ADD COLUMN cover_image_id      uuid,
    ADD COLUMN category_id         uuid REFERENCES blog_categories (id) ON DELETE SET NULL,
    ADD COLUMN author_name         varchar(80),
    ADD COLUMN tags                text[]       NOT NULL DEFAULT '{}',
    ADD COLUMN related_product_ids uuid[]       NOT NULL DEFAULT '{}',
    -- A SCHEDULED post goes live by itself at this moment (the storefront shows it from then on; a job then marks it PUBLISHED).
    ADD COLUMN scheduled_at        timestamptz;

ALTER TABLE content_entries DROP CONSTRAINT content_entries_status_ck;
ALTER TABLE content_entries ADD CONSTRAINT content_entries_status_ck CHECK (status IN ('DRAFT', 'SCHEDULED', 'PUBLISHED'));
ALTER TABLE content_entries ADD CONSTRAINT content_entries_scheduled_ck
    CHECK (status <> 'SCHEDULED' OR (kind = 'POST' AND scheduled_at IS NOT NULL));
ALTER TABLE content_entries ADD CONSTRAINT content_entries_tags_ck CHECK (cardinality(tags) <= 10);
ALTER TABLE content_entries ADD CONSTRAINT content_entries_related_ck CHECK (cardinality(related_product_ids) <= 8);

CREATE INDEX content_entries_scheduled_idx ON content_entries (scheduled_at) WHERE status = 'SCHEDULED';
CREATE INDEX content_entries_category_idx ON content_entries (tenant_id, category_id) WHERE kind = 'POST';

-- Photos of a blog post (cover and photos in the text) live in the media library like product photos.
ALTER TABLE media_assets DROP CONSTRAINT media_assets_owner_ck;
ALTER TABLE media_assets ADD CONSTRAINT media_assets_owner_ck CHECK (owner_type IN ('PRODUCT', 'THEME', 'CATEGORY', 'POST'));
