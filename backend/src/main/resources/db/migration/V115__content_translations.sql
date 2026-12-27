-- Pages (with the legal documents), blog posts, FAQ questions and blog categories in the store's extra languages.
-- The address (slug) stays the same; /de/strona/regulamin shows the German text where there is one, the Polish text
-- otherwise. The storefront reads the shop_* views, which pick the translation by the request's language (app_language()).
-- An order remembers the customer's language, so the messages about it are written in that language.

CREATE TABLE content_translations
(
    entry_id        uuid         NOT NULL REFERENCES content_entries (id) ON DELETE CASCADE,
    tenant_id       uuid         NOT NULL REFERENCES tenants (id) ON DELETE CASCADE,
    language        varchar(5)   NOT NULL,
    title           varchar(200),
    excerpt         varchar(300),
    body            text,
    seo_title       varchar(200),
    seo_description varchar(320),
    updated_at      timestamptz  NOT NULL DEFAULT now(),
    PRIMARY KEY (entry_id, language),
    CONSTRAINT content_translations_body_len_ck CHECK (body IS NULL OR length(body) <= 100000)
);
CREATE INDEX content_translations_tenant_idx ON content_translations (tenant_id, language);

CREATE TABLE faq_item_translations
(
    item_id    uuid        NOT NULL REFERENCES faq_items (id) ON DELETE CASCADE,
    tenant_id  uuid        NOT NULL REFERENCES tenants (id) ON DELETE CASCADE,
    language   varchar(5)  NOT NULL,
    topic      text CHECK (topic IS NULL OR length(topic) <= 60),
    question   text CHECK (question IS NULL OR length(question) <= 200),
    answer     text CHECK (answer IS NULL OR length(answer) <= 4000),
    updated_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (item_id, language)
);
CREATE INDEX faq_item_translations_tenant_idx ON faq_item_translations (tenant_id, language);

CREATE TABLE blog_category_translations
(
    category_id uuid        NOT NULL REFERENCES blog_categories (id) ON DELETE CASCADE,
    tenant_id   uuid        NOT NULL REFERENCES tenants (id) ON DELETE CASCADE,
    language    varchar(5)  NOT NULL,
    name        varchar(60) NOT NULL,
    updated_at  timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (category_id, language)
);

DO $$
DECLARE t text;
BEGIN
    FOREACH t IN ARRAY ARRAY['content_translations', 'faq_item_translations', 'blog_category_translations'] LOOP
        EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
        EXECUTE format('CREATE POLICY %I ON %I USING (app_bypass_rls() OR tenant_id = app_current_tenant())
                        WITH CHECK (app_bypass_rls() OR tenant_id = app_current_tenant())', t || '_isolation', t);
        EXECUTE format('create trigger store_change_ins after insert on %I referencing new table as changed_rows '
            || 'for each statement execute function notify_store_change()', t);
        EXECUTE format('create trigger store_change_upd after update on %I referencing new table as changed_rows '
            || 'for each statement execute function notify_store_change()', t);
        EXECUTE format('create trigger store_change_del after delete on %I referencing old table as changed_rows '
            || 'for each statement execute function notify_store_change()', t);
    END LOOP;
END $$;

-- Content as the storefront shows it. A translated title without a translated SEO title uses the translated title
-- (the Polish SEO title would show a Polish headline in search results).
CREATE VIEW shop_content_entries WITH (security_invoker = true) AS
SELECT e.id, e.tenant_id, e.kind, e.system_key, e.slug,
       coalesce(nullif(t.title, ''), e.title) AS title,
       CASE WHEN t.title IS NOT NULL AND t.title <> '' THEN nullif(t.excerpt, '') ELSE e.excerpt END AS excerpt,
       CASE WHEN t.body IS NOT NULL AND t.body <> '' THEN t.body ELSE e.body END AS body,
       e.status, e.show_in_footer,
       coalesce(nullif(t.seo_title, ''), CASE WHEN t.title IS NULL OR t.title = '' THEN e.seo_title END) AS seo_title,
       coalesce(nullif(t.seo_description, ''), CASE WHEN t.title IS NULL OR t.title = '' THEN e.seo_description END) AS seo_description,
       e.published_at, e.published_revision, e.created_at, e.updated_at, e.version,
       e.cover_image_id, e.category_id, e.author_name, e.tags, e.related_product_ids, e.scheduled_at
FROM content_entries e
LEFT JOIN content_translations t ON app_language() IS NOT NULL AND t.entry_id = e.id AND t.language = app_language();

CREATE VIEW shop_faq_items WITH (security_invoker = true) AS
SELECT f.id, f.tenant_id,
       coalesce(nullif(t.topic, ''), f.topic) AS topic,
       coalesce(nullif(t.question, ''), f.question) AS question,
       CASE WHEN t.answer IS NOT NULL AND t.answer <> '' THEN t.answer ELSE f.answer END AS answer,
       f.visible, f.position, f.created_at, f.updated_at
FROM faq_items f
LEFT JOIN faq_item_translations t ON app_language() IS NOT NULL AND t.item_id = f.id AND t.language = app_language();

CREATE VIEW shop_blog_categories WITH (security_invoker = true) AS
SELECT c.id, c.tenant_id, coalesce(nullif(t.name, ''), c.name) AS name, c.slug, c.position, c.created_at
FROM blog_categories c
LEFT JOIN blog_category_translations t ON app_language() IS NOT NULL AND t.category_id = c.id AND t.language = app_language();

ALTER TABLE orders ADD COLUMN language varchar(5) CHECK (language IS NULL OR language ~ '^[a-z]{2}$');
