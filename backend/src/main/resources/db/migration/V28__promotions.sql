-- Timed promotions: a discount (percent or amount) on all products, chosen products or categories (with their
-- subcategories), valid from starts_at to ends_at. The promotional price is computed by the database at query time
-- (view variant_prices), so it starts and ends to the second for the catalogue, carts and orders alike.
-- When several promotions cover a variant, the lowest price wins (no stacking).
CREATE TABLE promotions
(
    id              uuid PRIMARY KEY,
    tenant_id       uuid         NOT NULL REFERENCES tenants (id) ON DELETE CASCADE,
    name            varchar(80)  NOT NULL,
    discount_type   varchar(10)  NOT NULL,
    -- PERCENT: whole percent 1-90; AMOUNT: minor units, in the same tax convention as the store's prices
    discount_value  bigint       NOT NULL,
    scope           varchar(12)  NOT NULL,
    starts_at       timestamptz  NOT NULL,
    ends_at         timestamptz  NOT NULL,
    created_at      timestamptz  NOT NULL DEFAULT now(),
    updated_at      timestamptz  NOT NULL DEFAULT now(),
    version         bigint       NOT NULL DEFAULT 0,
    CONSTRAINT promotions_window_ck CHECK (ends_at > starts_at),
    CONSTRAINT promotions_type_ck CHECK (discount_type IN ('PERCENT', 'AMOUNT')),
    CONSTRAINT promotions_value_ck CHECK ((discount_type = 'PERCENT' AND discount_value BETWEEN 1 AND 90)
        OR (discount_type = 'AMOUNT' AND discount_value BETWEEN 1 AND 100000000)),
    CONSTRAINT promotions_scope_ck CHECK (scope IN ('ALL', 'PRODUCTS', 'CATEGORIES'))
);
CREATE INDEX promotions_window_idx ON promotions (tenant_id, ends_at, starts_at);

CREATE TABLE promotion_products
(
    promotion_id uuid NOT NULL REFERENCES promotions (id) ON DELETE CASCADE,
    product_id   uuid NOT NULL REFERENCES products (id) ON DELETE CASCADE,
    tenant_id    uuid NOT NULL REFERENCES tenants (id) ON DELETE CASCADE,
    PRIMARY KEY (promotion_id, product_id)
);
CREATE INDEX promotion_products_product_idx ON promotion_products (tenant_id, product_id);

CREATE TABLE promotion_categories
(
    promotion_id uuid NOT NULL REFERENCES promotions (id) ON DELETE CASCADE,
    category_id  uuid NOT NULL REFERENCES categories (id) ON DELETE CASCADE,
    tenant_id    uuid NOT NULL REFERENCES tenants (id) ON DELETE CASCADE,
    PRIMARY KEY (promotion_id, category_id)
);

DO $$
DECLARE t text;
BEGIN
    FOREACH t IN ARRAY ARRAY['promotions', 'promotion_products', 'promotion_categories']
    LOOP
        EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
        EXECUTE format('CREATE POLICY %I ON %I USING (app_bypass_rls() OR tenant_id = app_current_tenant()) '
                       || 'WITH CHECK (app_bypass_rls() OR tenant_id = app_current_tenant())', t || '_isolation', t);
    END LOOP;
END
$$;

-- Price after a discount; NULL when the promotion would not lower it (an amount at or above the price never makes a
-- product free). Percent prices are rounded to the nearest grosz.
CREATE FUNCTION promotion_price(p_type varchar, p_value bigint, p_price bigint) RETURNS bigint
    LANGUAGE sql IMMUTABLE AS
$$
SELECT CASE
           WHEN p_type = 'PERCENT' AND round(p_price * (100 - p_value) / 100.0)::bigint < p_price
               THEN round(p_price * (100 - p_value) / 100.0)::bigint
           WHEN p_type = 'AMOUNT' AND p_value < p_price THEN p_price - p_value
           END
$$;

-- Does the promotion cover the product? Runs with the caller's rights, so row-level security applies.
CREATE FUNCTION promotion_covers(p_promotion uuid, p_scope varchar, p_product uuid) RETURNS boolean
    LANGUAGE sql STABLE AS
$$
SELECT p_scope = 'ALL'
    OR (p_scope = 'PRODUCTS' AND EXISTS (SELECT 1 FROM promotion_products pp
                                         WHERE pp.promotion_id = p_promotion AND pp.product_id = p_product))
    OR (p_scope = 'CATEGORIES' AND EXISTS (SELECT 1 FROM promotion_categories pc
                                           JOIN categories c ON c.id = pc.category_id
                                           JOIN product_categories x ON x.product_id = p_product
                                           JOIN categories c2 ON c2.id = x.category_id
                                           WHERE pc.promotion_id = p_promotion AND c2.path LIKE c.path || '%'))
$$;

-- Current selling price of every variant: base price, or the best running promotion. compare_at_minor is the
-- "before" price shown struck through (the variant's own compare-at price, or its base price during a promotion).
CREATE VIEW variant_prices WITH (security_invoker = true) AS
SELECT v.id                                                                      AS variant_id,
       v.tenant_id,
       v.product_id,
       v.price_minor                                                             AS base_price_minor,
       coalesce(b.price, v.price_minor)                                          AS price_minor,
       CASE WHEN b.price IS NULL THEN v.compare_at_minor
            ELSE coalesce(v.compare_at_minor, v.price_minor) END                 AS compare_at_minor,
       b.id                                                                      AS promotion_id,
       b.name                                                                    AS promotion_name,
       b.starts_at                                                               AS promotion_starts_at,
       b.ends_at                                                                 AS promotion_ends_at
FROM product_variants v
LEFT JOIN LATERAL (
    SELECT q.id, q.name, q.starts_at, q.ends_at, promotion_price(q.discount_type, q.discount_value, v.price_minor) AS price
    FROM promotions q
    WHERE q.tenant_id = v.tenant_id
      AND q.starts_at <= now() AND q.ends_at > now()
      AND promotion_price(q.discount_type, q.discount_value, v.price_minor) IS NOT NULL
      AND promotion_covers(q.id, q.scope, v.product_id)
    ORDER BY 5, q.starts_at, q.id
    LIMIT 1) b ON true;
