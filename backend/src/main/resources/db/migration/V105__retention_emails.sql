-- Automatic marketing e-mails: a code for the first purchase in the newsletter welcome (with a reminder before it
-- expires) and "we miss you" to customers who stopped ordering.

-- Personal codes: issued by an automation for one e-mail address, used once, hidden from the panel's code list.
ALTER TABLE discount_codes
    ADD COLUMN issued_by varchar(16),
    ADD COLUMN issued_to varchar(320),
    ADD CONSTRAINT discount_codes_issued_ck CHECK ((issued_by IS NULL) = (issued_to IS NULL)
        AND (issued_by IS NULL OR issued_by IN ('WELCOME', 'WINBACK')));

CREATE INDEX discount_codes_issued_idx ON discount_codes (tenant_id, issued_by) WHERE issued_by IS NOT NULL;

CREATE TABLE retention_settings
(
    tenant_id          uuid        PRIMARY KEY REFERENCES tenants (id) ON DELETE CASCADE,
    welcome_enabled    boolean     NOT NULL DEFAULT false,
    welcome_percent    integer     NOT NULL DEFAULT 10,
    welcome_valid_days integer     NOT NULL DEFAULT 14,
    welcome_reminder   boolean     NOT NULL DEFAULT true,
    winback_enabled    boolean     NOT NULL DEFAULT false,
    winback_days       integer     NOT NULL DEFAULT 90,
    winback_percent    integer     NOT NULL DEFAULT 10,
    winback_valid_days integer     NOT NULL DEFAULT 14,
    updated_at         timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT retention_welcome_ck CHECK (welcome_percent BETWEEN 1 AND 50 AND welcome_valid_days BETWEEN 7 AND 60),
    CONSTRAINT retention_winback_ck CHECK (winback_days BETWEEN 30 AND 365 AND winback_percent BETWEEN 0 AND 50
        AND winback_valid_days BETWEEN 7 AND 60)
);

-- What went out to whom: the welcome code once per address, a reminder once per code, "we miss you" once per pause.
CREATE TABLE retention_emails
(
    id               uuid         PRIMARY KEY,
    tenant_id        uuid         NOT NULL REFERENCES tenants (id) ON DELETE CASCADE,
    kind             varchar(20)  NOT NULL,
    email            varchar(320) NOT NULL,
    discount_code_id uuid         REFERENCES discount_codes (id) ON DELETE SET NULL,
    -- looked at but not sent (no consent any more, already ordered): not considered again, not counted as sent
    skipped          boolean      NOT NULL DEFAULT false,
    sent_at          timestamptz  NOT NULL DEFAULT now(),
    CONSTRAINT retention_emails_kind_ck CHECK (kind IN ('WELCOME', 'WELCOME_REMINDER', 'WINBACK'))
);

CREATE INDEX retention_emails_email_idx ON retention_emails (tenant_id, kind, email, sent_at);
CREATE INDEX retention_emails_sent_idx ON retention_emails (tenant_id, sent_at);
CREATE INDEX retention_emails_code_idx ON retention_emails (discount_code_id);

DO $$
DECLARE t text;
BEGIN
    FOREACH t IN ARRAY ARRAY['retention_settings', 'retention_emails'] LOOP
        EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
        EXECUTE format('CREATE POLICY %I ON %I USING (app_bypass_rls() OR tenant_id = app_current_tenant())
                        WITH CHECK (app_bypass_rls() OR tenant_id = app_current_tenant())', t || '_isolation', t);
    END LOOP;
END $$;
