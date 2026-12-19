-- Sklep i zakupy → Koszyk i zamówienie → Liścik do prezentu: the customer can add a gift message to the order; the
-- merchant sees it in the order and prints it with the packing slip.
alter table store_preferences add column gift_note boolean not null default false;
alter table orders add column gift_message text check (char_length(gift_message) <= 300);
