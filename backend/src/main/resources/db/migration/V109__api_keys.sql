-- API keys of a store: own integrations call the panel API with "Authorization: Bearer shpk_…".
-- Only the SHA-256 of the key is stored; the key itself is shown once. A key acts as the member who created it,
-- with at most the listed permissions (never more than that member's role), and stops working when revoked or
-- when its creator leaves the store.
CREATE TABLE tenant_api_keys (
    id            uuid         PRIMARY KEY,
    tenant_id     uuid         NOT NULL REFERENCES tenants (id) ON DELETE CASCADE,
    name          varchar(80)  NOT NULL,
    prefix        varchar(16)  NOT NULL,
    token_hash    char(64)     NOT NULL UNIQUE,
    scopes        text[]       NOT NULL,
    created_by    uuid         NOT NULL REFERENCES users (id),
    created_at    timestamptz  NOT NULL DEFAULT now(),
    last_used_at  timestamptz,
    revoked_at    timestamptz,
    revoked_by    uuid         REFERENCES users (id),
    CONSTRAINT tenant_api_keys_name_ck CHECK (length(trim(name)) > 0)
);

CREATE INDEX tenant_api_keys_tenant_idx ON tenant_api_keys (tenant_id, created_at);

ALTER TABLE tenant_api_keys ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_api_keys_isolation ON tenant_api_keys USING (app_bypass_rls() OR tenant_id = app_current_tenant())
    WITH CHECK (app_bypass_rls() OR tenant_id = app_current_tenant());
