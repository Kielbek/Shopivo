-- Ustawienia → Sklep i zakupy → Koszyk i zamówienie: customer accounts in the storefront.
-- OPTIONAL: guests and signed-in customers can order (how stores behaved so far); REQUIRED: only signed-in customers can
-- order; DISABLED: no sign-in, registration or account pages, every order is a guest order.
ALTER TABLE store_preferences
    ADD COLUMN customer_accounts text NOT NULL DEFAULT 'OPTIONAL' CHECK (customer_accounts IN ('OPTIONAL', 'REQUIRED', 'DISABLED'));
