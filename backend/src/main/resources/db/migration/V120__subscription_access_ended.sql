-- When the store lost full access (trial over, unpaid period after the grace days, cancellation). The storefront then
-- stops taking new orders but keeps serving customers of past orders for a limited time (shopivo.billing.after-sales-period).
alter table subscriptions add column if not exists access_ended_at timestamptz;

update subscriptions set access_ended_at = case
        when status = 'EXPIRED' then coalesce(grace_until, trial_ends_at, updated_at)
        else coalesce(least(current_period_end, updated_at), canceled_at, updated_at)
    end
where status in ('EXPIRED', 'CANCELED') and access_ended_at is null;
