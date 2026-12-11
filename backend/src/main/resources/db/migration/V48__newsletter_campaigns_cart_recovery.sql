-- Newsletter campaigns sent from the panel to confirmed subscribers, one delivery row per recipient (a queue the
-- background sender works through, resumable after a restart).
CREATE TABLE newsletter_campaigns
(
    id               uuid PRIMARY KEY,
    tenant_id        uuid         NOT NULL REFERENCES tenants (id) ON DELETE CASCADE,
    subject          varchar(150) NOT NULL,
    preheader        varchar(200),
    heading          varchar(150),
    body             text         NOT NULL,
    button_label     varchar(60),
    button_url       varchar(500),
    status           varchar(20)  NOT NULL DEFAULT 'DRAFT',
    recipients_count integer      NOT NULL DEFAULT 0,
    sent_count       integer      NOT NULL DEFAULT 0,
    failed_count     integer      NOT NULL DEFAULT 0,
    created_by       uuid,
    created_at       timestamptz  NOT NULL DEFAULT now(),
    updated_at       timestamptz  NOT NULL DEFAULT now(),
    sending_at       timestamptz,
    sent_at          timestamptz,
    version          bigint       NOT NULL DEFAULT 0,
    CONSTRAINT newsletter_campaigns_status_ck CHECK (status IN ('DRAFT', 'SENDING', 'SENT', 'CANCELED'))
);
CREATE INDEX newsletter_campaigns_tenant_idx ON newsletter_campaigns (tenant_id, created_at DESC);

CREATE TABLE newsletter_deliveries
(
    campaign_id   uuid         NOT NULL REFERENCES newsletter_campaigns (id) ON DELETE CASCADE,
    subscriber_id uuid         NOT NULL,
    tenant_id     uuid         NOT NULL REFERENCES tenants (id) ON DELETE CASCADE,
    email         varchar(320) NOT NULL,
    status        varchar(20)  NOT NULL DEFAULT 'PENDING',
    sent_at       timestamptz,
    PRIMARY KEY (campaign_id, subscriber_id),
    CONSTRAINT newsletter_deliveries_status_ck CHECK (status IN ('PENDING', 'SENT', 'FAILED', 'SKIPPED'))
);
CREATE INDEX newsletter_deliveries_pending_idx ON newsletter_deliveries (campaign_id) WHERE status = 'PENDING';

-- Addresses that clicked "unsubscribe" in a store's marketing e-mail (newsletter or cart reminder): no more marketing
-- e-mails from that store until a new consent is given.
CREATE TABLE marketing_opt_outs
(
    tenant_id  uuid         NOT NULL REFERENCES tenants (id) ON DELETE CASCADE,
    email      varchar(320) NOT NULL,
    created_at timestamptz  NOT NULL DEFAULT now(),
    PRIMARY KEY (tenant_id, email)
);

-- Abandoned carts: the contact typed at checkout (and whether the marketing consent box was ticked), the reminder
-- sent, and a one-use link that restores the cart in another browser.
ALTER TABLE carts
    ADD COLUMN contact_email        varchar(320),
    ADD COLUMN contact_consent      boolean NOT NULL DEFAULT false,
    ADD COLUMN contact_at           timestamptz,
    ADD COLUMN reminder_sent_at     timestamptz,
    ADD COLUMN recovery_token_hash  varchar(64),
    ADD COLUMN recovered_from       uuid;
CREATE INDEX carts_reminder_idx ON carts (updated_at) WHERE status = 'OPEN' AND contact_email IS NOT NULL AND reminder_sent_at IS NULL;
CREATE UNIQUE INDEX carts_recovery_token_uk ON carts (recovery_token_hash) WHERE recovery_token_hash IS NOT NULL;

CREATE TABLE cart_recovery_settings
(
    tenant_id   uuid        PRIMARY KEY REFERENCES tenants (id) ON DELETE CASCADE,
    enabled     boolean     NOT NULL DEFAULT false,
    delay_hours integer     NOT NULL DEFAULT 3,
    updated_at  timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT cart_recovery_delay_ck CHECK (delay_hours BETWEEN 1 AND 72)
);

DO $$
DECLARE t text;
BEGIN
    FOREACH t IN ARRAY ARRAY['newsletter_campaigns', 'newsletter_deliveries', 'marketing_opt_outs', 'cart_recovery_settings'] LOOP
        EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
        EXECUTE format('CREATE POLICY %I ON %I USING (app_bypass_rls() OR tenant_id = app_current_tenant())
                        WITH CHECK (app_bypass_rls() OR tenant_id = app_current_tenant())', t || '_isolation', t);
    END LOOP;
END $$;
