-- Sklep i zakupy → Katalog → „Udostępnij” on the product page (Facebook, Pinterest, WhatsApp, e-mail, copy link).
-- Off by default, so the product page of existing stores does not change by itself.
alter table store_preferences add column share_buttons boolean not null default false;
