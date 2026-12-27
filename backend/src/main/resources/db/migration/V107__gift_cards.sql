-- Gift cards: a code with a balance, spent at checkout in one or more orders. Issued by the merchant in the panel or
-- bought in the store (a digital product marked as a gift card). Every change of the balance is a transaction row.

CREATE TABLE gift_cards
(
    id               uuid         PRIMARY KEY,
    tenant_id        uuid         NOT NULL REFERENCES tenants (id) ON DELETE CASCADE,
    -- looked up by the SHA-256 of the normalised code; the code itself only encrypted (sent again on request)
    code_hash        varchar(64)  NOT NULL,
    code_encrypted   text         NOT NULL,
    last4            varchar(4)   NOT NULL,
    initial_minor    bigint       NOT NULL,
    balance_minor    bigint       NOT NULL,
    currency         varchar(3)   NOT NULL,
    expires_at       timestamptz,
    disabled_at      timestamptz,
    recipient_email  varchar(320),
    recipient_name   varchar(100),
    message          varchar(500),
    source           varchar(10)  NOT NULL,
    -- bought in the store: the order and its line
    order_id         uuid         REFERENCES orders (id) ON DELETE SET NULL,
    order_item_id    uuid,
    sent_at          timestamptz,
    created_by       uuid,
    created_at       timestamptz  NOT NULL DEFAULT now(),
    updated_at       timestamptz  NOT NULL DEFAULT now(),
    CONSTRAINT gift_cards_code_uk UNIQUE (tenant_id, code_hash),
    CONSTRAINT gift_cards_amount_ck CHECK (initial_minor > 0 AND balance_minor >= 0),
    CONSTRAINT gift_cards_source_ck CHECK (source IN ('MANUAL', 'ORDER'))
);

CREATE INDEX gift_cards_tenant_idx ON gift_cards (tenant_id, created_at DESC);
CREATE INDEX gift_cards_order_idx ON gift_cards (order_id) WHERE order_id IS NOT NULL;

CREATE TABLE gift_card_transactions
(
    id            uuid         PRIMARY KEY,
    tenant_id     uuid         NOT NULL REFERENCES tenants (id) ON DELETE CASCADE,
    gift_card_id  uuid         NOT NULL REFERENCES gift_cards (id) ON DELETE CASCADE,
    -- positive: money onto the card (issue, refund, correction up); negative: spent or corrected down
    amount_minor  bigint       NOT NULL,
    kind          varchar(12)  NOT NULL,
    order_id      uuid         REFERENCES orders (id) ON DELETE SET NULL,
    note          varchar(300),
    actor_user_id uuid,
    created_at    timestamptz  NOT NULL DEFAULT now(),
    CONSTRAINT gift_card_tx_kind_ck CHECK (kind IN ('ISSUED', 'REDEEMED', 'REFUNDED', 'ADJUSTED'))
);

CREATE INDEX gift_card_tx_card_idx ON gift_card_transactions (gift_card_id, created_at);
CREATE INDEX gift_card_tx_tenant_idx ON gift_card_transactions (tenant_id);

ALTER TABLE gift_cards ENABLE ROW LEVEL SECURITY;
CREATE POLICY gift_cards_isolation ON gift_cards
    USING (app_bypass_rls() OR tenant_id = app_current_tenant())
    WITH CHECK (app_bypass_rls() OR tenant_id = app_current_tenant());
ALTER TABLE gift_card_transactions ENABLE ROW LEVEL SECURITY;
CREATE POLICY gift_card_tx_isolation ON gift_card_transactions
    USING (app_bypass_rls() OR tenant_id = app_current_tenant())
    WITH CHECK (app_bypass_rls() OR tenant_id = app_current_tenant());

-- The card the customer typed at checkout (one per cart)
ALTER TABLE carts ADD COLUMN gift_card_id uuid REFERENCES gift_cards (id) ON DELETE SET NULL;

-- What a card paid: the rest (total − gift card) is what the customer pays by the chosen method
ALTER TABLE orders
    ADD COLUMN gift_card_id    uuid REFERENCES gift_cards (id) ON DELETE SET NULL,
    ADD COLUMN gift_card_minor bigint NOT NULL DEFAULT 0,
    ADD CONSTRAINT orders_gift_card_ck CHECK (gift_card_minor >= 0 AND gift_card_minor <= total_minor);

-- Paid in full with a gift card
ALTER TABLE orders DROP CONSTRAINT orders_payment_method_ck;
ALTER TABLE orders ADD CONSTRAINT orders_payment_method_ck CHECK (payment_method IN ('BANK_TRANSFER', 'COD', 'MANUAL', 'ONLINE', 'GIFT_CARD'));

-- A digital product sold as a gift card: each piece bought becomes a card worth the variant's price
ALTER TABLE products ADD COLUMN gift_card boolean NOT NULL DEFAULT false;
