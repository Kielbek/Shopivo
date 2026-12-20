-- The variant's purchase cost at the time of sale, so profit in the statistics does not change when the merchant later
-- edits the cost. NULL = the variant had no cost set. Older items get the variant's current cost (the best value known).
ALTER TABLE order_items ADD COLUMN unit_cost_minor bigint;
ALTER TABLE order_items ADD CONSTRAINT order_items_unit_cost_ck CHECK (unit_cost_minor IS NULL OR unit_cost_minor >= 0);

UPDATE order_items i SET unit_cost_minor = v.cost_minor
FROM product_variants v
WHERE v.id = i.variant_id AND v.tenant_id = i.tenant_id AND v.cost_minor IS NOT NULL;
