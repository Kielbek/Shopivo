-- The old storefront engine is gone (stage 6): a store's theme row keeps only the chosen template's code. Colours,
-- fonts and sections of the old engine are dropped; the look lives in store_templates. Stores on a retired
-- template (Véra and the 2026-11-27 ones) move to the closest current template, the rest to Velmira.
CREATE FUNCTION pg_temp.current_template(code text) RETURNS text LANGUAGE sql IMMUTABLE AS $$
    SELECT CASE
        WHEN code IN ('BAWILOO', 'VELMIRA', 'LULLORA', 'NORDIVO') THEN code
        WHEN code = 'TOYS' THEN 'BAWILOO'
        WHEN code = 'HOME' THEN 'NORDIVO'
        ELSE 'VELMIRA'
    END
$$;

UPDATE store_themes
SET draft_json     = json_build_object('code', pg_temp.current_template(draft_json::jsonb ->> 'code'))::text,
    published_json = CASE WHEN published_json IS NULL THEN NULL
                          ELSE json_build_object('code', pg_temp.current_template(published_json::jsonb ->> 'code'))::text END;
