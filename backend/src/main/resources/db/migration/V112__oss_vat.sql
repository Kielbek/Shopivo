-- VAT OSS (procedura unijna): when the store turns it on, consumer sales shipped to another EU country are taxed at that
-- country's rate (the gross price stays the same, the VAT inside it changes). Orders keep the country and the rates
-- they were taxed with; the quarterly report and the 42 000 zł threshold counter read them.

ALTER TABLE stores
    ADD COLUMN oss_enabled boolean NOT NULL DEFAULT false;

-- The merchant's rates for a country, over the built-in standard rates: standard_bps replaces the standard rate,
-- reduced_bps is used for products with a reduced Polish rate (5% / 8%); without it they get the standard rate.
CREATE TABLE store_oss_rates
(
    tenant_id    uuid        NOT NULL REFERENCES tenants (id) ON DELETE CASCADE,
    country      varchar(2)  NOT NULL,
    standard_bps integer,
    reduced_bps  integer,
    updated_at   timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (tenant_id, country),
    CONSTRAINT store_oss_rates_ck CHECK (country ~ '^[A-Z]{2}$'
        AND (standard_bps IS NULL OR standard_bps BETWEEN 0 AND 3000)
        AND (reduced_bps IS NULL OR reduced_bps BETWEEN 0 AND 3000))
);
ALTER TABLE store_oss_rates ENABLE ROW LEVEL SECURITY;
CREATE POLICY store_oss_rates_isolation ON store_oss_rates USING (app_bypass_rls() OR tenant_id = app_current_tenant())
    WITH CHECK (app_bypass_rls() OR tenant_id = app_current_tenant());

-- vat_country: the country whose VAT the order carries (null = Polish VAT); oss: taxed under OSS; service_vat_bps:
-- the rate of delivery and fees in that country (items keep theirs in order_items.vat_rate_bps).
ALTER TABLE orders
    ADD COLUMN vat_country     varchar(2),
    ADD COLUMN oss             boolean NOT NULL DEFAULT false,
    ADD COLUMN service_vat_bps integer;
CREATE INDEX orders_oss_idx ON orders (tenant_id, created_at) WHERE oss;
