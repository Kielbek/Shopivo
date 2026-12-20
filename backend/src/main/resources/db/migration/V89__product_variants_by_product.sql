-- Lookups of a product's variants by product id alone (correlated subqueries in catalogue lists, search by SKU and
-- similar products: "where v.product_id = p.id"). The existing index starts with tenant_id, so these read the whole
-- table for every product: with 5,000 products one storefront list took 2.6-3.6 s (load test, 2026-12-20).
CREATE INDEX product_variants_product_only_idx ON product_variants (product_id);
