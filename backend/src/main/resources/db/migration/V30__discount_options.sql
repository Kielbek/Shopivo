-- Discounts, part 2:
--  * method: CODE (typed at checkout) or AUTOMATIC (applied to every cart that qualifies, shown by its title);
--  * minimum requirement by number of items (besides the minimum amount);
--  * buy X get Y: the "buy" items (scope + discount_code_products/categories) and the "get" items (get_scope +
--    discount_code_get_products/categories) may differ; the condition is a quantity or an amount of "buy" items; the
--    "get" items are discounted by a percent (100 = free) or an amount off each; max_per_order caps the applications;
--  * free delivery only for shipping rates up to a price (free_shipping_max_minor).
ALTER TABLE discount_codes ADD COLUMN method varchar(10) NOT NULL DEFAULT 'CODE';
ALTER TABLE discount_codes ADD COLUMN title varchar(80);
ALTER TABLE discount_codes ALTER COLUMN code DROP NOT NULL;
ALTER TABLE discount_codes ADD COLUMN min_quantity integer;
ALTER TABLE discount_codes ADD COLUMN buy_amount_minor bigint;
ALTER TABLE discount_codes ADD COLUMN get_scope varchar(12) NOT NULL DEFAULT 'ALL';
ALTER TABLE discount_codes ADD COLUMN max_per_order integer;
ALTER TABLE discount_codes ADD COLUMN free_shipping_max_minor bigint;

ALTER TABLE discount_codes DROP CONSTRAINT discount_codes_code_ck;
ALTER TABLE discount_codes ADD CONSTRAINT discount_codes_code_ck CHECK (
    (method = 'CODE' AND code ~ '^[A-Z0-9][A-Z0-9_-]{2,39}$')
    OR (method = 'AUTOMATIC' AND code IS NULL AND title IS NOT NULL AND length(btrim(title)) > 0));
ALTER TABLE discount_codes ADD CONSTRAINT discount_codes_method_ck CHECK (method IN ('CODE', 'AUTOMATIC'));
ALTER TABLE discount_codes DROP CONSTRAINT discount_codes_value_ck;
ALTER TABLE discount_codes ADD CONSTRAINT discount_codes_value_ck CHECK (
    (kind IN ('PRODUCTS', 'ORDER') AND ((value_type = 'PERCENT' AND value BETWEEN 1 AND 100) OR (value_type = 'AMOUNT' AND value BETWEEN 1 AND 100000000)))
    OR (kind = 'BUY_X_GET_Y' AND ((value_type = 'PERCENT' AND value BETWEEN 1 AND 100) OR (value_type = 'AMOUNT' AND value BETWEEN 1 AND 100000000))
        AND get_quantity BETWEEN 1 AND 50
        AND ((buy_quantity BETWEEN 1 AND 50 AND buy_amount_minor IS NULL) OR (buy_quantity IS NULL AND buy_amount_minor BETWEEN 1 AND 100000000)))
    OR (kind = 'FREE_SHIPPING' AND value_type IS NULL AND value = 0));
ALTER TABLE discount_codes ADD CONSTRAINT discount_codes_get_scope_ck CHECK (get_scope IN ('ALL', 'PRODUCTS', 'CATEGORIES'));
ALTER TABLE discount_codes ADD CONSTRAINT discount_codes_options_ck CHECK (
    (min_quantity IS NULL OR min_quantity BETWEEN 1 AND 1000)
    AND (max_per_order IS NULL OR max_per_order BETWEEN 1 AND 100)
    AND (free_shipping_max_minor IS NULL OR free_shipping_max_minor > 0));
CREATE INDEX discount_codes_automatic_idx ON discount_codes (tenant_id) WHERE method = 'AUTOMATIC' AND active;

CREATE TABLE discount_code_get_products
(
    discount_code_id uuid NOT NULL REFERENCES discount_codes (id) ON DELETE CASCADE,
    product_id       uuid NOT NULL REFERENCES products (id) ON DELETE CASCADE,
    tenant_id        uuid NOT NULL REFERENCES tenants (id) ON DELETE CASCADE,
    PRIMARY KEY (discount_code_id, product_id)
);
CREATE TABLE discount_code_get_categories
(
    discount_code_id uuid NOT NULL REFERENCES discount_codes (id) ON DELETE CASCADE,
    category_id      uuid NOT NULL REFERENCES categories (id) ON DELETE CASCADE,
    tenant_id        uuid NOT NULL REFERENCES tenants (id) ON DELETE CASCADE,
    PRIMARY KEY (discount_code_id, category_id)
);

-- An automatic discount is recorded on the order by its title.
ALTER TABLE orders ALTER COLUMN discount_code TYPE varchar(80);

DO $$
DECLARE t text;
BEGIN
    FOREACH t IN ARRAY ARRAY['discount_code_get_products', 'discount_code_get_categories']
    LOOP
        EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
        EXECUTE format('CREATE POLICY %I ON %I USING (app_bypass_rls() OR tenant_id = app_current_tenant()) '
                       || 'WITH CHECK (app_bypass_rls() OR tenant_id = app_current_tenant())', t || '_isolation', t);
    END LOOP;
END
$$;
