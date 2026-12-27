-- Sklep i zakupy → Koszyk i zamówienie → Liścik do prezentu: the merchant's own price of the note (0 = free).
-- The order keeps what the customer paid for it; like the COD fee it is part of the total (and of the online payment).
alter table store_preferences add column gift_note_fee_minor bigint not null default 0
    check (gift_note_fee_minor >= 0 and gift_note_fee_minor <= 1000000);
alter table orders add column gift_fee_minor bigint not null default 0 check (gift_fee_minor >= 0);
