-- Sklep i zakupy → Koszyk i zamówienie → Pakowanie na prezent: offered in the checkout's „To prezent?” box, at the
-- merchant's own price (0 = free). The order keeps the customer's choice (shown on the packing slip) and what it cost.
alter table store_preferences add column gift_wrap boolean not null default false;
alter table store_preferences add column gift_wrap_fee_minor bigint not null default 0
    check (gift_wrap_fee_minor >= 0 and gift_wrap_fee_minor <= 1000000);
alter table orders add column gift_wrap boolean not null default false;
alter table orders add column gift_wrap_fee_minor bigint not null default 0 check (gift_wrap_fee_minor >= 0);
