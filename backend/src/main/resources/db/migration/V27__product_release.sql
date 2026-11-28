-- Product drops: a product can go on sale at a set moment. Before it, nobody can add it to a cart or order it (checked
-- on the server); the store either shows it as an announcement with a countdown (release_preview) or hides it.
ALTER TABLE products ADD COLUMN release_at timestamptz;
ALTER TABLE products ADD COLUMN release_preview boolean NOT NULL DEFAULT true;
CREATE INDEX products_release_at ON products (tenant_id, release_at) WHERE release_at IS NOT NULL;
