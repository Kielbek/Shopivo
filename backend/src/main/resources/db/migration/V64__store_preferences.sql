-- How the store sells (Ustawienia → Sklep i zakupy): product lists, cart and checkout, returns and reviews.
-- No row = the defaults below, i.e. how every store behaved before these settings existed.
-- Replaces catalog_display_settings (its only column, sold_out, moves here).
CREATE TABLE store_preferences (
    tenant_id             uuid PRIMARY KEY REFERENCES tenants (id) ON DELETE CASCADE,
    -- Product lists
    sold_out              text NOT NULL DEFAULT 'SHOW' CHECK (sold_out IN ('SHOW', 'LAST', 'HIDE')),
    default_sort          text NOT NULL DEFAULT 'NEWEST' CHECK (default_sort IN ('NEWEST', 'BESTSELLERS', 'PRICE_ASC', 'PRICE_DESC', 'NAME')),
    page_size             int  NOT NULL DEFAULT 12 CHECK (page_size IN (12, 24, 36, 48)),
    -- "Nowość" label for products published in the last N days (0 = off)
    new_badge_days        int  NOT NULL DEFAULT 0 CHECK (new_badge_days BETWEEN 0 AND 90),
    -- "Ostatnie sztuki" label when at most N pieces are left (0 = off)
    low_stock_badge       int  NOT NULL DEFAULT 3 CHECK (low_stock_badge BETWEEN 0 AND 20),
    -- product page: "Zostały 2 szt." under the price when few pieces are left
    show_stock_count      boolean NOT NULL DEFAULT false,
    -- label on discounted products: -20% / -10 zł / "Promocja" / none
    sale_badge            text NOT NULL DEFAULT 'PERCENT' CHECK (sale_badge IN ('PERCENT', 'AMOUNT', 'TEXT', 'OFF')),
    -- Cart and checkout
    min_order_minor       bigint CHECK (min_order_minor IS NULL OR min_order_minor BETWEEN 1 AND 100000000),
    max_quantity          int  CHECK (max_quantity IS NULL OR max_quantity BETWEEN 1 AND 999),
    phone_field           text NOT NULL DEFAULT 'OPTIONAL' CHECK (phone_field IN ('REQUIRED', 'OPTIONAL', 'HIDDEN')),
    company_field         boolean NOT NULL DEFAULT true,
    note_field            boolean NOT NULL DEFAULT true,
    order_prefix          text NOT NULL DEFAULT '' CHECK (order_prefix ~ '^[A-Z0-9]{0,6}-?$'),
    -- Returns and reviews (the statutory withdrawal period is 14 days; a store may give more)
    return_days           int  NOT NULL DEFAULT 14 CHECK (return_days BETWEEN 14 AND 365),
    reviews_enabled       boolean NOT NULL DEFAULT true,
    -- reviews with at least this many stars are published without moderation (0 = every review waits for approval)
    reviews_auto_min      int  NOT NULL DEFAULT 0 CHECK (reviews_auto_min BETWEEN 0 AND 5),
    updated_at            timestamptz NOT NULL DEFAULT now()
);

INSERT INTO store_preferences (tenant_id, sold_out, updated_at)
SELECT tenant_id, sold_out, updated_at FROM catalog_display_settings;

DROP TABLE catalog_display_settings;

ALTER TABLE store_preferences ENABLE ROW LEVEL SECURITY;
CREATE POLICY store_preferences_isolation ON store_preferences
    USING (app_bypass_rls() OR tenant_id = app_current_tenant())
    WITH CHECK (app_bypass_rls() OR tenant_id = app_current_tenant());
