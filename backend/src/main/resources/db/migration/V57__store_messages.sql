-- Messages customers send through the contact form of a store (the "Kontakt" page), and the store's replies.
-- Read and answered in the merchant panel ("Wiadomości"); a reply is e-mailed to the customer.
CREATE TABLE store_messages
(
    id           uuid PRIMARY KEY,
    tenant_id    uuid          NOT NULL REFERENCES tenants (id) ON DELETE CASCADE,
    name         varchar(120)  NOT NULL,
    email        varchar(320)  NOT NULL,
    phone        varchar(40),
    order_number varchar(40),
    subject      varchar(160),
    message      varchar(5000) NOT NULL,
    created_at   timestamptz   NOT NULL DEFAULT now(),
    read_at      timestamptz,
    replied_at   timestamptz,
    archived_at  timestamptz
);

CREATE INDEX store_messages_tenant_created ON store_messages (tenant_id, created_at DESC);
CREATE INDEX store_messages_tenant_open ON store_messages (tenant_id) WHERE archived_at IS NULL AND replied_at IS NULL;

CREATE TABLE store_message_replies
(
    id         uuid PRIMARY KEY,
    tenant_id  uuid          NOT NULL REFERENCES tenants (id) ON DELETE CASCADE,
    message_id uuid          NOT NULL REFERENCES store_messages (id) ON DELETE CASCADE,
    body       varchar(5000) NOT NULL,
    sent_by    uuid          REFERENCES users (id) ON DELETE SET NULL,
    created_at timestamptz   NOT NULL DEFAULT now()
);

CREATE INDEX store_message_replies_message ON store_message_replies (message_id, created_at);

ALTER TABLE store_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY store_messages_isolation ON store_messages
    USING (app_bypass_rls() OR tenant_id = app_current_tenant())
    WITH CHECK (app_bypass_rls() OR tenant_id = app_current_tenant());

ALTER TABLE store_message_replies ENABLE ROW LEVEL SECURITY;
CREATE POLICY store_message_replies_isolation ON store_message_replies
    USING (app_bypass_rls() OR tenant_id = app_current_tenant())
    WITH CHECK (app_bypass_rls() OR tenant_id = app_current_tenant());
