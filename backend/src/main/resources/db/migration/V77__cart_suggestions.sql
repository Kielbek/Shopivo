-- Sklep i zakupy → Koszyk i zamówienie → „Pasuje do Twojego koszyka”: product suggestions in the cart drawer and the cart
-- page, ranked from the store's own orders (bought together), then shared categories. Off until the merchant switches it on.
alter table store_preferences add column cart_suggestions boolean not null default false;
