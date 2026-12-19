-- Ustawienia → Sklep i zakupy → Koszyk i zamówienie: a break in taking orders (holidays, stocktaking). The store stays
-- visible; the storefront shows the message and the checkout is closed until the store switches it off or until
-- orders_resume_on (Polish date) comes.
ALTER TABLE store_preferences
    ADD COLUMN orders_paused     boolean NOT NULL DEFAULT false,
    ADD COLUMN pause_message     text CHECK (char_length(pause_message) <= 200),
    ADD COLUMN orders_resume_on  date;
