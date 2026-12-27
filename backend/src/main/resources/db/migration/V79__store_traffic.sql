-- =====================================================================================
-- V79 — Statystyki → Ruch i konwersja: the store's own visit counting, without cookies and without personal data.
--
-- A visitor is a 16-byte hash of (daily salt, store, IP address, browser). The salt of a day is random, kept only for
-- two days and then deleted, so a hash cannot be traced back to an address and the same person is a new visitor the
-- next day (visits are counted per day). IP addresses and browser strings are never stored.
-- =====================================================================================

CREATE TABLE visit_salts
(
    day  date PRIMARY KEY,
    salt bytea NOT NULL
);

-- One row per visitor and day (store's time zone): where they came from, what they did
CREATE TABLE store_visitors
(
    tenant_id      uuid        NOT NULL REFERENCES tenants (id) ON DELETE CASCADE,
    day            date        NOT NULL,
    visitor        bytea       NOT NULL,
    source         varchar(20) NOT NULL,
    source_name    varchar(80),
    campaign       varchar(120),
    landing        varchar(300) NOT NULL,
    device         varchar(10) NOT NULL,
    pages          int         NOT NULL DEFAULT 0,
    saw_product    boolean     NOT NULL DEFAULT false,
    added_cart     boolean     NOT NULL DEFAULT false,
    began_checkout boolean     NOT NULL DEFAULT false,
    ordered        boolean     NOT NULL DEFAULT false,
    first_at       timestamptz NOT NULL DEFAULT now(),
    last_at        timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (tenant_id, day, visitor),
    CONSTRAINT store_visitors_source_ck CHECK (source IN ('DIRECT', 'SEARCH', 'SOCIAL', 'EMAIL', 'ADS', 'REFERRAL')),
    CONSTRAINT store_visitors_device_ck CHECK (device IN ('DESKTOP', 'MOBILE', 'TABLET'))
);

-- Product page views and add-to-cart clicks per product and day
CREATE TABLE store_product_views
(
    tenant_id  uuid NOT NULL REFERENCES tenants (id) ON DELETE CASCADE,
    day        date NOT NULL,
    product_id uuid NOT NULL REFERENCES products (id) ON DELETE CASCADE,
    views      int  NOT NULL DEFAULT 0,
    adds       int  NOT NULL DEFAULT 0,
    PRIMARY KEY (tenant_id, day, product_id)
);

-- What customers typed into the store's search (lower-cased, trimmed) and how often nothing was found
CREATE TABLE store_searches
(
    tenant_id    uuid         NOT NULL REFERENCES tenants (id) ON DELETE CASCADE,
    day          date         NOT NULL,
    term         varchar(100) NOT NULL,
    searches     int          NOT NULL DEFAULT 0,
    zero_results int          NOT NULL DEFAULT 0,
    PRIMARY KEY (tenant_id, day, term)
);

-- Orders placed in the storefront with the source of the visit that ended in them (one row per order)
CREATE TABLE store_visit_orders
(
    order_id    uuid PRIMARY KEY REFERENCES orders (id) ON DELETE CASCADE,
    tenant_id   uuid        NOT NULL REFERENCES tenants (id) ON DELETE CASCADE,
    day         date        NOT NULL,
    source      varchar(20) NOT NULL,
    source_name varchar(80),
    campaign    varchar(120),
    device      varchar(10) NOT NULL
);

CREATE INDEX store_visit_orders_tenant_day_idx ON store_visit_orders (tenant_id, day);
CREATE INDEX store_visitors_day_idx ON store_visitors (day);

DO
$$
    DECLARE
        t text;
    BEGIN
        FOREACH t IN ARRAY ARRAY ['store_visitors', 'store_product_views', 'store_searches', 'store_visit_orders']
            LOOP
                EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
                EXECUTE format('CREATE POLICY %I ON %I USING (app_bypass_rls() OR tenant_id = app_current_tenant()) '
                                   || 'WITH CHECK (app_bypass_rls() OR tenant_id = app_current_tenant())', t || '_isolation', t);
            END LOOP;
    END
$$;
