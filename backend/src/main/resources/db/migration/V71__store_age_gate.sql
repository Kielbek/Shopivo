-- Sklep i zakupy → Koszyk i zamówienie → Weryfikacja wieku (alcohol, tobacco and e-cigarettes, adult products): visitors
-- confirm they are 18 before entering the store, and each order carries the customer's statement.
alter table store_preferences add column age_gate boolean not null default false;
alter table orders add column age_confirmed_at timestamptz;
