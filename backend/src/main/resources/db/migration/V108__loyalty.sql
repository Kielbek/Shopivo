-- Loyalty programme of a store: customers with an account collect points for paid orders (after a waiting period, for
-- returns) and exchange them in their account for a personal one-off discount code of a fixed amount.

CREATE TABLE loyalty_settings
(
    tenant_id         uuid        PRIMARY KEY REFERENCES tenants (id) ON DELETE CASCADE,
    enabled           boolean     NOT NULL DEFAULT false,
    points_per_zloty  integer     NOT NULL DEFAULT 1,
    points_per_reward integer     NOT NULL DEFAULT 100,
    reward_minor      bigint      NOT NULL DEFAULT 500,
    pending_days      integer     NOT NULL DEFAULT 14,
    updated_at        timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT loyalty_settings_ck CHECK (points_per_zloty BETWEEN 1 AND 100 AND points_per_reward BETWEEN 10 AND 100000
        AND reward_minor BETWEEN 100 AND 100000 AND pending_days BETWEEN 0 AND 60)
);

-- Every change of a customer's points. The balance is the sum of the rows already available (available_at <= now()).
CREATE TABLE loyalty_transactions
(
    id               uuid PRIMARY KEY,
    tenant_id        uuid         NOT NULL REFERENCES tenants (id) ON DELETE CASCADE,
    account_id       uuid         NOT NULL REFERENCES customer_accounts (id) ON DELETE CASCADE,
    points           integer      NOT NULL,
    kind             varchar(16)  NOT NULL,
    order_id         uuid         REFERENCES orders (id) ON DELETE SET NULL,
    discount_code_id uuid         REFERENCES discount_codes (id) ON DELETE SET NULL,
    note             varchar(300),
    actor_user_id    uuid,
    available_at     timestamptz  NOT NULL DEFAULT now(),
    created_at       timestamptz  NOT NULL DEFAULT now(),
    CONSTRAINT loyalty_transactions_kind_ck CHECK (kind IN ('EARNED', 'REVOKED', 'REDEEMED', 'ADJUSTED')),
    CONSTRAINT loyalty_transactions_points_ck CHECK (points <> 0)
);

CREATE INDEX loyalty_transactions_account_idx ON loyalty_transactions (tenant_id, account_id, created_at);
CREATE INDEX loyalty_transactions_order_idx ON loyalty_transactions (tenant_id, order_id) WHERE order_id IS NOT NULL;

DO $$
DECLARE t text;
BEGIN
    FOREACH t IN ARRAY ARRAY['loyalty_settings', 'loyalty_transactions'] LOOP
        EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
        EXECUTE format('CREATE POLICY %I ON %I USING (app_bypass_rls() OR tenant_id = app_current_tenant())
                        WITH CHECK (app_bypass_rls() OR tenant_id = app_current_tenant())', t || '_isolation', t);
    END LOOP;
END $$;

-- Codes bought with points are personal codes too.
ALTER TABLE discount_codes DROP CONSTRAINT discount_codes_issued_ck;
ALTER TABLE discount_codes ADD CONSTRAINT discount_codes_issued_ck CHECK ((issued_by IS NULL) = (issued_to IS NULL)
    AND (issued_by IS NULL OR issued_by IN ('WELCOME', 'WINBACK', 'LOYALTY')));
