-- Which recommendation a cart line came from (the customer clicked a recommended product or added it from suggestions):
-- SIMILAR = "Może Ci się spodobać", TOGETHER = "Często kupowane razem", CART = suggestions in the cart.
-- Copied to the order line when the cart becomes an order. No personal data — only the kind of recommendation.
ALTER TABLE cart_items ADD COLUMN source varchar(20)
    CONSTRAINT cart_items_source_ck CHECK (source IN ('SIMILAR', 'TOGETHER', 'CART'));
ALTER TABLE order_items ADD COLUMN source varchar(20)
    CONSTRAINT order_items_source_ck CHECK (source IN ('SIMILAR', 'TOGETHER', 'CART'));
CREATE INDEX order_items_source_idx ON order_items (tenant_id, order_id) WHERE source IS NOT NULL;
