-- Support tickets: a merchant's team writes to the platform staff from the merchant panel ("Pomoc"), staff answer in the
-- admin panel ("Zgłoszenia"). OPEN waits for staff, ANSWERED waits for the merchant, CLOSED is done (a new message reopens it).
CREATE SEQUENCE support_ticket_number_seq START 1001;

CREATE TABLE support_tickets
(
    id              uuid PRIMARY KEY,
    tenant_id       uuid         NOT NULL REFERENCES tenants (id) ON DELETE CASCADE,
    number          bigint       NOT NULL DEFAULT nextval('support_ticket_number_seq') UNIQUE,
    subject         varchar(160) NOT NULL,
    category        varchar(20)  NOT NULL,
    status          varchar(10)  NOT NULL DEFAULT 'OPEN',
    created_by      uuid         REFERENCES users (id) ON DELETE SET NULL,
    created_at      timestamptz  NOT NULL DEFAULT now(),
    last_message_at timestamptz  NOT NULL DEFAULT now(),
    closed_at       timestamptz,
    CONSTRAINT support_tickets_status_ck CHECK (status IN ('OPEN', 'ANSWERED', 'CLOSED')),
    CONSTRAINT support_tickets_category_ck CHECK (category IN ('ACCOUNT', 'BILLING', 'STORE', 'PAYMENTS', 'SHIPPING', 'INTEGRATIONS', 'OTHER'))
);
CREATE INDEX support_tickets_tenant_idx ON support_tickets (tenant_id, last_message_at DESC);
CREATE INDEX support_tickets_status_idx ON support_tickets (status, last_message_at DESC);

CREATE TABLE support_ticket_messages
(
    id         uuid PRIMARY KEY,
    tenant_id  uuid          NOT NULL REFERENCES tenants (id) ON DELETE CASCADE,
    ticket_id  uuid          NOT NULL REFERENCES support_tickets (id) ON DELETE CASCADE,
    from_staff boolean       NOT NULL,
    author_id  uuid          REFERENCES users (id) ON DELETE SET NULL,
    body       varchar(5000) NOT NULL,
    created_at timestamptz   NOT NULL DEFAULT now()
);
CREATE INDEX support_ticket_messages_ticket_idx ON support_ticket_messages (ticket_id, created_at);

ALTER TABLE support_tickets ENABLE ROW LEVEL SECURITY;
CREATE POLICY support_tickets_isolation ON support_tickets
    USING (app_bypass_rls() OR tenant_id = app_current_tenant())
    WITH CHECK (app_bypass_rls() OR tenant_id = app_current_tenant());

ALTER TABLE support_ticket_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY support_ticket_messages_isolation ON support_ticket_messages
    USING (app_bypass_rls() OR tenant_id = app_current_tenant())
    WITH CHECK (app_bypass_rls() OR tenant_id = app_current_tenant());
