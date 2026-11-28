-- Discount codes typed by customers at checkout. Four kinds:
--   PRODUCTS      percent or amount off each eligible item (all products, chosen products or categories)
--   ORDER         percent or amount off the whole order (products' value)
--   BUY_X_GET_Y   in every group of X + Y eligible items, the Y cheapest get value_percent off (100 = free)
--   FREE_SHIPPING delivery for free
-- Options: minimum order value, validity window, total usage limit, once per customer (by e-mail), skip products already
-- reduced. Codes are stored upper-case, unique in a store. Automatic product discounts are timed promotions (V28).
CREATE TABLE discount_codes
(
    id                 uuid PRIMARY KEY,
    tenant_id          uuid         NOT NULL REFERENCES tenants (id) ON DELETE CASCADE,
    code               varchar(40)  NOT NULL,
    kind               varchar(15)  NOT NULL,
    -- PERCENT or AMOUNT (PRODUCTS, ORDER); PERCENT (BUY_X_GET_Y); NULL (FREE_SHIPPING)
    value_type         varchar(10),
    -- whole percent 1-100, or minor units; 0 for FREE_SHIPPING
    value              bigint       NOT NULL,
    scope              varchar(12)  NOT NULL DEFAULT 'ALL',
    buy_quantity       integer,
    get_quantity       integer,
    exclude_sale       boolean      NOT NULL DEFAULT false,
    min_subtotal_minor bigint,
    starts_at          timestamptz,
    ends_at            timestamptz,
    usage_limit        integer,
    once_per_customer  boolean      NOT NULL DEFAULT false,
    -- orders that used the code and were not canceled
    used_count         integer      NOT NULL DEFAULT 0,
    active             boolean      NOT NULL DEFAULT true,
    created_at         timestamptz  NOT NULL DEFAULT now(),
    updated_at         timestamptz  NOT NULL DEFAULT now(),
    version            bigint       NOT NULL DEFAULT 0,
    CONSTRAINT discount_codes_kind_ck CHECK (kind IN ('PRODUCTS', 'ORDER', 'BUY_X_GET_Y', 'FREE_SHIPPING')),
    CONSTRAINT discount_codes_value_ck CHECK (
        (kind IN ('PRODUCTS', 'ORDER') AND ((value_type = 'PERCENT' AND value BETWEEN 1 AND 100) OR (value_type = 'AMOUNT' AND value BETWEEN 1 AND 100000000)))
        OR (kind = 'BUY_X_GET_Y' AND value_type = 'PERCENT' AND value BETWEEN 1 AND 100 AND buy_quantity BETWEEN 1 AND 50 AND get_quantity BETWEEN 1 AND 50)
        OR (kind = 'FREE_SHIPPING' AND value_type IS NULL AND value = 0)),
    CONSTRAINT discount_codes_scope_ck CHECK (scope IN ('ALL', 'PRODUCTS', 'CATEGORIES')),
    CONSTRAINT discount_codes_code_ck CHECK (code ~ '^[A-Z0-9][A-Z0-9_-]{2,39}$'),
    CONSTRAINT discount_codes_window_ck CHECK (starts_at IS NULL OR ends_at IS NULL OR ends_at > starts_at),
    CONSTRAINT discount_codes_usage_ck CHECK (used_count >= 0 AND (usage_limit IS NULL OR usage_limit > 0)),
    CONSTRAINT discount_codes_min_ck CHECK (min_subtotal_minor IS NULL OR min_subtotal_minor > 0)
);
CREATE UNIQUE INDEX discount_codes_code_uk ON discount_codes (tenant_id, code);

CREATE TABLE discount_code_products
(
    discount_code_id uuid NOT NULL REFERENCES discount_codes (id) ON DELETE CASCADE,
    product_id       uuid NOT NULL REFERENCES products (id) ON DELETE CASCADE,
    tenant_id        uuid NOT NULL REFERENCES tenants (id) ON DELETE CASCADE,
    PRIMARY KEY (discount_code_id, product_id)
);

CREATE TABLE discount_code_categories
(
    discount_code_id uuid NOT NULL REFERENCES discount_codes (id) ON DELETE CASCADE,
    category_id      uuid NOT NULL REFERENCES categories (id) ON DELETE CASCADE,
    tenant_id        uuid NOT NULL REFERENCES tenants (id) ON DELETE CASCADE,
    PRIMARY KEY (discount_code_id, category_id)
);

-- The code a customer applied to the cart (checked again at checkout).
ALTER TABLE carts ADD COLUMN discount_code_id uuid REFERENCES discount_codes (id) ON DELETE SET NULL;

-- The code an order used; its discount is spread over the lines (VAT is computed on what the customer pays).
ALTER TABLE orders ADD COLUMN discount_code varchar(40);
ALTER TABLE orders ADD COLUMN discount_code_id uuid REFERENCES discount_codes (id) ON DELETE SET NULL;
CREATE INDEX orders_discount_code_idx ON orders (tenant_id, discount_code_id) WHERE discount_code_id IS NOT NULL;
ALTER TABLE order_items ADD COLUMN discount_minor bigint NOT NULL DEFAULT 0;
ALTER TABLE order_items ADD CONSTRAINT order_items_discount_ck CHECK (discount_minor >= 0 AND discount_minor <= line_total_minor);

DO $$
DECLARE t text;
BEGIN
    FOREACH t IN ARRAY ARRAY['discount_codes', 'discount_code_products', 'discount_code_categories']
    LOOP
        EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
        EXECUTE format('CREATE POLICY %I ON %I USING (app_bypass_rls() OR tenant_id = app_current_tenant()) '
                       || 'WITH CHECK (app_bypass_rls() OR tenant_id = app_current_tenant())', t || '_isolation', t);
    END LOOP;
END
$$;
