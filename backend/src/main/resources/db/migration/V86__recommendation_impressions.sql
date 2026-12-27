-- How often each kind of recommendation was shown to a visitor and clicked, per store and day (for CTR in
-- Statystyki → Produkty). Only counters: no visitor, address or product. Kinds as in V84.
CREATE TABLE store_rec_stats
(
    tenant_id uuid        NOT NULL REFERENCES tenants (id) ON DELETE CASCADE,
    day       date        NOT NULL,
    source    varchar(20) NOT NULL CONSTRAINT store_rec_stats_source_ck CHECK (source IN ('SIMILAR', 'TOGETHER', 'CART')),
    views     int         NOT NULL DEFAULT 0,
    clicks    int         NOT NULL DEFAULT 0,
    PRIMARY KEY (tenant_id, day, source)
);

ALTER TABLE store_rec_stats ENABLE ROW LEVEL SECURITY;
CREATE POLICY store_rec_stats_isolation ON store_rec_stats
    USING (app_bypass_rls() OR tenant_id = app_current_tenant())
    WITH CHECK (app_bypass_rls() OR tenant_id = app_current_tenant());
