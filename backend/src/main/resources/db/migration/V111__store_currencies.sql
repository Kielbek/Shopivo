-- Selling in more than one currency. The store keeps its main currency (prices, reports, codes, gift cards); extra
-- currencies get prices the merchant sets per variant and per shipping method. A storefront request names the
-- customer's currency (session setting app.currency) and variant_prices answers in it: a variant without a price in
-- that currency is not sold in it. Orders keep the NBP mid rate of the last business day before the order, for VAT.

CREATE TABLE store_currencies
(
    tenant_id  uuid        NOT NULL REFERENCES tenants (id) ON DELETE CASCADE,
    currency   varchar(3)  NOT NULL,
    position   integer     NOT NULL DEFAULT 0,
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (tenant_id, currency),
    CONSTRAINT store_currencies_code_ck CHECK (currency ~ '^[A-Z]{3}$')
);

CREATE TABLE variant_currency_prices
(
    variant_id       uuid        NOT NULL REFERENCES product_variants (id) ON DELETE CASCADE,
    tenant_id        uuid        NOT NULL REFERENCES tenants (id) ON DELETE CASCADE,
    currency         varchar(3)  NOT NULL,
    price_minor      bigint      NOT NULL,
    compare_at_minor bigint,
    updated_at       timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (variant_id, currency),
    CONSTRAINT variant_currency_prices_ck CHECK (price_minor >= 0 AND (compare_at_minor IS NULL OR compare_at_minor >= 0))
);
CREATE INDEX variant_currency_prices_tenant_idx ON variant_currency_prices (tenant_id, currency);

CREATE TABLE shipping_method_currency_prices
(
    method_id   uuid        NOT NULL REFERENCES shipping_methods (id) ON DELETE CASCADE,
    tenant_id   uuid        NOT NULL REFERENCES tenants (id) ON DELETE CASCADE,
    currency    varchar(3)  NOT NULL,
    price_minor bigint      NOT NULL CHECK (price_minor >= 0),
    PRIMARY KEY (method_id, currency)
);

DO $$
DECLARE t text;
BEGIN
    FOREACH t IN ARRAY ARRAY['store_currencies', 'variant_currency_prices', 'shipping_method_currency_prices'] LOOP
        EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
        EXECUTE format('CREATE POLICY %I ON %I USING (app_bypass_rls() OR tenant_id = app_current_tenant())
                        WITH CHECK (app_bypass_rls() OR tenant_id = app_current_tenant())', t || '_isolation', t);
    END LOOP;
END $$;

-- NBP table A mid rates (PLN for one unit of the currency). Public data, shared by all stores.
CREATE TABLE exchange_rates
(
    currency       varchar(3)    NOT NULL,
    effective_date date          NOT NULL,
    mid            numeric(14, 6) NOT NULL CHECK (mid > 0),
    table_no       varchar(30)   NOT NULL,
    fetched_at     timestamptz   NOT NULL DEFAULT now(),
    PRIMARY KEY (currency, effective_date)
);

-- The rate the order's amounts convert to PLN with (art. 31a ustawy o VAT: NBP mid rate of the last business day
-- before the tax point). Null for orders in PLN and until the rate is known.
ALTER TABLE orders
    ADD COLUMN exchange_rate       numeric(14, 6),
    ADD COLUMN exchange_rate_date  date,
    ADD COLUMN exchange_rate_table varchar(30),
    -- order amounts × main_rate = the store's main currency (statistics, loyalty points); 1 for orders in the main
    -- currency, null while the rate of an extra currency is not known yet (left out of revenue until filled in)
    ADD COLUMN main_rate           numeric(18, 8) DEFAULT 1;

-- Omnibus history per currency: null = the store's main currency.
ALTER TABLE variant_price_history ADD COLUMN currency varchar(3);
DROP INDEX variant_price_history_idx;
CREATE INDEX variant_price_history_idx ON variant_price_history (tenant_id, variant_id, currency, valid_from DESC);

-- The customer's currency for this request, null = the store's main currency.
CREATE FUNCTION app_currency() RETURNS varchar
    LANGUAGE sql STABLE AS
$$
SELECT nullif(current_setting('app.currency', true), '')
$$;

-- Prices as the customer sees them: in app_currency() when it is an extra currency of the store (the merchant's own
-- price; no price = not sold in it), else in the main currency. Percentage promotions apply in every currency,
-- amount promotions only in the main one (their amount is in that currency).
CREATE OR REPLACE VIEW variant_prices WITH (security_invoker = true) AS
SELECT v.id                                                                      AS variant_id,
       v.tenant_id,
       v.product_id,
       c.price                                                                   AS base_price_minor,
       coalesce(b.price, c.price)                                                AS price_minor,
       CASE WHEN b.price IS NULL THEN c.compare_at
            ELSE coalesce(c.compare_at, c.price) END                             AS compare_at_minor,
       b.id                                                                      AS promotion_id,
       b.name                                                                    AS promotion_name,
       b.starts_at                                                               AS promotion_starts_at,
       b.ends_at                                                                 AS promotion_ends_at,
       c.currency                                                                AS currency
FROM product_variants v
CROSS JOIN LATERAL (
    SELECT v.price_minor AS price, v.compare_at_minor AS compare_at, v.currency, false AS foreign_currency
    WHERE app_currency() IS NULL OR app_currency() = v.currency
    UNION ALL
    SELECT cp.price_minor, cp.compare_at_minor, cp.currency, true
    FROM variant_currency_prices cp
    WHERE app_currency() IS NOT NULL AND app_currency() <> v.currency
      AND cp.variant_id = v.id AND cp.currency = app_currency()) c
LEFT JOIN LATERAL (
    SELECT q.id, q.name, q.starts_at, q.ends_at,
           promotion_price(q.discount_type, promotion_value(q.id, q.scope, q.discount_value, v.product_id), c.price) AS price
    FROM promotions q
    WHERE q.tenant_id = v.tenant_id
      AND q.starts_at <= now() AND q.ends_at > now()
      AND (NOT c.foreign_currency OR q.discount_type = 'PERCENT')
      AND promotion_covers(q.id, q.scope, v.product_id)
      AND promotion_price(q.discount_type, promotion_value(q.id, q.scope, q.discount_value, v.product_id), c.price) IS NOT NULL
    ORDER BY 5, q.starts_at, q.id
    LIMIT 1) b ON true;

-- The storefront's cached responses depend on these (prices and delivery in the customer's currency, the currency
-- switch): changes bump the store's cache version like any catalogue change (see V90).
DO $$
DECLARE tbl text;
BEGIN
    FOREACH tbl IN ARRAY ARRAY['store_currencies', 'variant_currency_prices', 'shipping_method_currency_prices'] LOOP
        execute format('create trigger store_change_ins after insert on %I referencing new table as changed_rows '
            || 'for each statement execute function notify_store_change()', tbl);
        execute format('create trigger store_change_upd after update on %I referencing new table as changed_rows '
            || 'for each statement execute function notify_store_change()', tbl);
        execute format('create trigger store_change_del after delete on %I referencing old table as changed_rows '
            || 'for each statement execute function notify_store_change()', tbl);
    END LOOP;
END $$;
