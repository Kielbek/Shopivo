-- A promotion on chosen products can give each product its own discount (−5% on one, −30% on another); the
-- promotion's discount_value is the default for products without one. Same unit as the promotion's discount_type.
ALTER TABLE promotion_products ADD COLUMN discount_value bigint;
ALTER TABLE promotion_products ADD CONSTRAINT promotion_products_value_ck
    CHECK (discount_value IS NULL OR discount_value BETWEEN 1 AND 100000000);

-- The occasion a promotion was made for (black_week, valentines, ...): the panel's calendar and its promotional
-- graphic. Purely descriptive; it does not change prices.
ALTER TABLE promotions ADD COLUMN occasion varchar(30);
ALTER TABLE promotions ADD CONSTRAINT promotions_occasion_ck CHECK (occasion IS NULL OR occasion ~ '^[a-z0-9_]{1,30}$');

-- Discount the promotion gives this product: its own value, or the promotion's default.
CREATE FUNCTION promotion_value(p_promotion uuid, p_scope varchar, p_value bigint, p_product uuid) RETURNS bigint
    LANGUAGE sql STABLE AS
$$
SELECT CASE WHEN p_scope = 'PRODUCTS'
                THEN coalesce((SELECT pp.discount_value FROM promotion_products pp
                               WHERE pp.promotion_id = p_promotion AND pp.product_id = p_product), p_value)
            ELSE p_value END
$$;

CREATE OR REPLACE VIEW variant_prices WITH (security_invoker = true) AS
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
    SELECT q.id, q.name, q.starts_at, q.ends_at,
           promotion_price(q.discount_type, promotion_value(q.id, q.scope, q.discount_value, v.product_id), v.price_minor) AS price
    FROM promotions q
    WHERE q.tenant_id = v.tenant_id
      AND q.starts_at <= now() AND q.ends_at > now()
      AND promotion_covers(q.id, q.scope, v.product_id)
      AND promotion_price(q.discount_type, promotion_value(q.id, q.scope, q.discount_value, v.product_id), v.price_minor) IS NOT NULL
    ORDER BY 5, q.starts_at, q.id
    LIMIT 1) b ON true;
