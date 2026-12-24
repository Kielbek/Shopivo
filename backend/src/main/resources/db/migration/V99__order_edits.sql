-- Order editing after placement: what the customer actually paid is kept apart from the (editable) order total, so the
-- panel can show the difference to collect or to return. Orders already paid were paid in full.
alter table orders add column paid_minor bigint check (paid_minor is null or paid_minor >= 0);
update orders set paid_minor = total_minor where payment_status in ('PAID', 'REFUNDED');
