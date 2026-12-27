-- Ustawienia → Sklep i zakupy → Zwroty i opinie: a shipped order is marked completed by itself this many days after
-- shipping (0 = only by hand or when the carrier reports delivery, as before).
ALTER TABLE store_preferences
    ADD COLUMN auto_complete_days int NOT NULL DEFAULT 0 CHECK (auto_complete_days IN (0, 3, 7, 14, 21, 30));

-- the daily job looks for shipped orders by shipping date
CREATE INDEX IF NOT EXISTS orders_shipped_open_idx ON orders (shipped_at) WHERE status = 'SHIPPED';
