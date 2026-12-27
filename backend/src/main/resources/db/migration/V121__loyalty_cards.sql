ALTER TABLE loyalty_settings ADD COLUMN in_store boolean NOT NULL DEFAULT false;
ALTER TABLE customer_accounts ADD COLUMN loyalty_card varchar(16) NOT NULL
    DEFAULT upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 16));
CREATE UNIQUE INDEX customer_loyalty_card_idx ON customer_accounts(tenant_id, loyalty_card);

ALTER TABLE loyalty_transactions DROP CONSTRAINT loyalty_transactions_kind_ck,
    ADD COLUMN receipt varchar(64),
    ADD COLUMN purchase_minor bigint,
    ADD CONSTRAINT loyalty_transactions_kind_ck CHECK (kind IN ('EARNED','REVOKED','REDEEMED','ADJUSTED','IN_STORE')),
    ADD CONSTRAINT loyalty_sale_ck CHECK (kind <> 'IN_STORE' OR (receipt IS NOT NULL AND purchase_minor IS NOT NULL AND purchase_minor >= 100));
CREATE UNIQUE INDEX loyalty_receipt_idx ON loyalty_transactions(tenant_id, receipt);
