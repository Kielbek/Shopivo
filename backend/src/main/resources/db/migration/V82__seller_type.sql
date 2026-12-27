-- Who sells: a private person (unregistered activity, no NIP), a business registered in Poland (NIP) or a business
-- from another country (its own tax / VAT number). Decides which seller data are required and how documents name it.
ALTER TABLE store_settings
    ADD COLUMN seller_type varchar(20) NOT NULL DEFAULT 'BUSINESS_PL'
        CONSTRAINT store_settings_seller_type_ck CHECK (seller_type IN ('PRIVATE', 'BUSINESS_PL', 'BUSINESS_FOREIGN'));
UPDATE store_settings SET seller_type = 'BUSINESS_FOREIGN' WHERE country_code <> 'PL';

-- The last check of the store's tax number in a public register (MF "Biała lista" for a Polish NIP, EU VIES for an
-- EU VAT number). One row per store; the settings show it only while it is about the number saved there.
CREATE TABLE store_tax_checks
(
    tenant_id          uuid PRIMARY KEY REFERENCES tenants (id) ON DELETE CASCADE,
    country_code       varchar(2)  NOT NULL,
    tax_number         varchar(20) NOT NULL,
    source             varchar(10) NOT NULL CONSTRAINT store_tax_checks_source_ck CHECK (source IN ('MF', 'VIES')),
    found              boolean     NOT NULL,
    registered_name    varchar(500),
    registered_address varchar(500),
    status             varchar(60),
    checked_at         timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE store_tax_checks ENABLE ROW LEVEL SECURITY;
CREATE POLICY store_tax_checks_isolation ON store_tax_checks
    USING (app_bypass_rls() OR tenant_id = app_current_tenant())
    WITH CHECK (app_bypass_rls() OR tenant_id = app_current_tenant());
