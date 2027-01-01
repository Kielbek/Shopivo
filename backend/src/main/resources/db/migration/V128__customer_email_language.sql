-- The language the customer used in the store, for e-mails sent later by background jobs (newsletter welcome and code
-- reminder, abandoned cart, back in stock). NULL = the store's main language (Polish).
ALTER TABLE newsletter_subscribers ADD COLUMN language varchar(5) CHECK (language IS NULL OR language ~ '^[a-z]{2}$');
ALTER TABLE carts ADD COLUMN language varchar(5) CHECK (language IS NULL OR language ~ '^[a-z]{2}$');
ALTER TABLE stock_alerts ADD COLUMN language varchar(5) CHECK (language IS NULL OR language ~ '^[a-z]{2}$');
