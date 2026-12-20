-- The store icon may be SVG code (cleaned on the server). The PNG made from it in the panel stays in image_id as a fallback
-- (iPhone home screen, browsers without SVG icons); an SVG-only icon has no image.
ALTER TABLE store_favicons ADD COLUMN svg text;
ALTER TABLE store_favicons ALTER COLUMN image_id DROP NOT NULL;
ALTER TABLE store_favicons ADD CONSTRAINT store_favicons_some_ck CHECK (image_id IS NOT NULL OR svg IS NOT NULL);
ALTER TABLE store_favicons ADD CONSTRAINT store_favicons_svg_len_ck CHECK (svg IS NULL OR length(svg) <= 60000);
