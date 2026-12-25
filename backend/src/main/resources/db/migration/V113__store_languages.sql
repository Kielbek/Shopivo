-- Selling in more than one language. The store's own texts stay Polish; an extra language gets the merchant's
-- translations of products, categories and phrases (section texts, menu, labels). A storefront request names the
-- customer's language (session setting app.language); shop_products and shop_categories answer with the translated
-- name and description where there is one, the Polish text otherwise. The template's own texts are translated by the
-- storefront engine (templates/_shared/locales).

CREATE TABLE store_languages
(
    tenant_id  uuid        NOT NULL REFERENCES tenants (id) ON DELETE CASCADE,
    language   varchar(5)  NOT NULL,
    position   integer     NOT NULL DEFAULT 0,
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (tenant_id, language),
    CONSTRAINT store_languages_code_ck CHECK (language ~ '^[a-z]{2}$')
);

CREATE TABLE product_translations
(
    product_id      uuid         NOT NULL REFERENCES products (id) ON DELETE CASCADE,
    tenant_id       uuid         NOT NULL REFERENCES tenants (id) ON DELETE CASCADE,
    language        varchar(5)   NOT NULL,
    name            varchar(200),
    description     text,
    seo_title       varchar(200),
    seo_description varchar(500),
    updated_at      timestamptz  NOT NULL DEFAULT now(),
    PRIMARY KEY (product_id, language)
);
CREATE INDEX product_translations_tenant_idx ON product_translations (tenant_id, language);

CREATE TABLE category_translations
(
    category_id     uuid         NOT NULL REFERENCES categories (id) ON DELETE CASCADE,
    tenant_id       uuid         NOT NULL REFERENCES tenants (id) ON DELETE CASCADE,
    language        varchar(5)   NOT NULL,
    name            varchar(200),
    description     text,
    updated_at      timestamptz  NOT NULL DEFAULT now(),
    PRIMARY KEY (category_id, language)
);
CREATE INDEX category_translations_tenant_idx ON category_translations (tenant_id, language);

-- The merchant's own phrases: a text exactly as it appears on the page (a section heading, a menu item) and its
-- translation. They take precedence over the template's built-in translations.
CREATE TABLE store_text_translations
(
    tenant_id  uuid          NOT NULL REFERENCES tenants (id) ON DELETE CASCADE,
    language   varchar(5)    NOT NULL,
    source     varchar(500)  NOT NULL,
    target     varchar(1000) NOT NULL,
    updated_at timestamptz   NOT NULL DEFAULT now(),
    PRIMARY KEY (tenant_id, language, source)
);

DO $$
DECLARE t text;
BEGIN
    FOREACH t IN ARRAY ARRAY['store_languages', 'product_translations', 'category_translations', 'store_text_translations'] LOOP
        EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
        EXECUTE format('CREATE POLICY %I ON %I USING (app_bypass_rls() OR tenant_id = app_current_tenant())
                        WITH CHECK (app_bypass_rls() OR tenant_id = app_current_tenant())', t || '_isolation', t);
        -- the storefront's cached responses show them (see V90)
        EXECUTE format('create trigger store_change_ins after insert on %I referencing new table as changed_rows '
            || 'for each statement execute function notify_store_change()', t);
        EXECUTE format('create trigger store_change_upd after update on %I referencing new table as changed_rows '
            || 'for each statement execute function notify_store_change()', t);
        EXECUTE format('create trigger store_change_del after delete on %I referencing old table as changed_rows '
            || 'for each statement execute function notify_store_change()', t);
    END LOOP;
END $$;

-- The customer's language for this request, null = Polish.
CREATE FUNCTION app_language() RETURNS varchar
    LANGUAGE sql STABLE AS
$$
SELECT nullif(current_setting('app.language', true), '')
$$;

-- Products and categories as the storefront shows them. A column added to products or categories later must be added
-- here too when the storefront reads it (the views list their columns).
CREATE VIEW shop_products WITH (security_invoker = true) AS
SELECT p.id, p.tenant_id, coalesce(nullif(t.name, ''), p.name) AS name, p.slug,
       CASE WHEN t.description IS NOT NULL AND t.description <> '' THEN t.description ELSE p.description END AS description,
       p.status, p.type, p.brand_id, p.vat_rate_bps, p.options_json,
       coalesce(nullif(t.seo_title, ''), CASE WHEN t.name IS NULL OR t.name = '' THEN p.seo_title END) AS seo_title,
       coalesce(nullif(t.seo_description, ''), CASE WHEN t.description IS NULL OR t.description = '' THEN p.seo_description END) AS seo_description,
       p.published_at, p.created_at, p.updated_at, p.version, p.release_at, p.release_preview, p.gift_card
FROM products p
LEFT JOIN product_translations t ON app_language() IS NOT NULL AND t.product_id = p.id AND t.language = app_language();

CREATE VIEW shop_categories WITH (security_invoker = true) AS
SELECT c.id, c.tenant_id, c.parent_id, coalesce(nullif(t.name, ''), c.name) AS name, c.slug,
       CASE WHEN t.description IS NOT NULL AND t.description <> '' THEN t.description ELSE c.description END AS description,
       c.position, c.path, c.depth, c.visible,
       CASE WHEN t.name IS NULL OR t.name = '' THEN c.seo_title END AS seo_title,
       CASE WHEN t.description IS NULL OR t.description = '' THEN c.seo_description END AS seo_description,
       c.created_at, c.updated_at, c.version
FROM categories c
LEFT JOIN category_translations t ON app_language() IS NOT NULL AND t.category_id = c.id AND t.language = app_language();
