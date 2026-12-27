-- Sklep i zakupy → Katalog → „Zamówiono N razy w ostatnich 30 dniach” on the product page (real orders, not canceled).
-- sold_count_min: shown from this many orders (0 = off), so a single sale does not look like social proof.
alter table store_preferences add column sold_count_min int not null default 0 check (sold_count_min in (0, 3, 5, 10, 25));
