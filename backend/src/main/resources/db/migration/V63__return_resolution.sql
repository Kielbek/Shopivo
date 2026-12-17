-- Keep instructions separate from the final letter. Never infer a payout for historical cases.
ALTER TABLE return_requests
    ADD COLUMN closing_note varchar(2000),
    ADD COLUMN resolution varchar(20),
    ADD COLUMN disposition varchar(20),
    ADD COLUMN settlement_reference varchar(140),
    ADD COLUMN settled_value_minor bigint;
CREATE INDEX order_refunds_confirmed_idx ON order_refunds (tenant_id, order_id, status);
