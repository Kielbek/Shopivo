-- Sklep i zakupy → Katalog → „Często kupowane razem” on the product page: products bought together with this one in the
-- store's own orders (nothing is shown for a product nobody bought with others yet). Off until the merchant switches it on.
alter table store_preferences add column bought_together boolean not null default false;
