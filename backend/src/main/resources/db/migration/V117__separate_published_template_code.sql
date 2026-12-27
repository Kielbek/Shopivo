-- A draft may point at a new theme while customers still use the published one.
ALTER TABLE store_templates ADD COLUMN published_template_code varchar(40);

-- Recover the owner of the saved published document. An exact historic publication
-- is the strongest evidence; otherwise the current live theme owns quick-section changes.
-- The live fallback for stores without a published theme has always been VELMIRA.
UPDATE store_templates st
SET published_template_code = COALESCE(
    (SELECT v.template_code FROM store_template_versions v
     WHERE v.tenant_id = st.tenant_id AND v.doc_json = st.published_json
     ORDER BY v.created_at DESC LIMIT 1),
    (SELECT t.published_json::jsonb ->> 'code' FROM store_themes t WHERE t.tenant_id = st.tenant_id),
    'VELMIRA'
)
WHERE st.published_json IS NOT NULL;

ALTER TABLE store_templates ADD CONSTRAINT store_templates_published_pair
    CHECK ((published_json IS NULL) = (published_template_code IS NULL));
