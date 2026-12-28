-- Store moderation by the platform team: internal notes and review decisions (looks fine / warning sent to the owners /
-- suspended). Never shown to the store, so row level security lets only the system context (platform staff) see it.
CREATE TABLE store_moderation_events
(
    id         uuid PRIMARY KEY,
    tenant_id  uuid          NOT NULL REFERENCES tenants (id) ON DELETE CASCADE,
    kind       varchar(20)   NOT NULL,
    body       varchar(2000),
    signals    varchar(30)[] NOT NULL DEFAULT '{}',
    created_by uuid          REFERENCES users (id) ON DELETE SET NULL,
    created_at timestamptz   NOT NULL DEFAULT now(),
    CONSTRAINT store_moderation_events_kind_ck CHECK (kind IN ('NOTE', 'OK', 'WARNING', 'SUSPENDED'))
);
CREATE INDEX store_moderation_events_tenant_idx ON store_moderation_events (tenant_id, created_at DESC);

ALTER TABLE store_moderation_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY store_moderation_events_staff_only ON store_moderation_events
    USING (app_bypass_rls())
    WITH CHECK (app_bypass_rls());
