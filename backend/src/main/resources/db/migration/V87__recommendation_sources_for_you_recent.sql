-- Two more kinds of recommendation for sales and CTR: FOR_YOU = „Dla Ciebie”, RECENT = „Ostatnio oglądane”
-- (sections of the store's template whose product list has that source).
ALTER TABLE cart_items DROP CONSTRAINT cart_items_source_ck;
ALTER TABLE cart_items ADD CONSTRAINT cart_items_source_ck CHECK (source IN ('SIMILAR', 'TOGETHER', 'CART', 'FOR_YOU', 'RECENT'));
ALTER TABLE order_items DROP CONSTRAINT order_items_source_ck;
ALTER TABLE order_items ADD CONSTRAINT order_items_source_ck CHECK (source IN ('SIMILAR', 'TOGETHER', 'CART', 'FOR_YOU', 'RECENT'));
ALTER TABLE store_rec_stats DROP CONSTRAINT store_rec_stats_source_ck;
ALTER TABLE store_rec_stats ADD CONSTRAINT store_rec_stats_source_ck CHECK (source IN ('SIMILAR', 'TOGETHER', 'CART', 'FOR_YOU', 'RECENT'));
