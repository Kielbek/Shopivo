-- Indexes on foreign keys whose parent rows the application deletes. Without them every such delete makes
-- PostgreSQL scan the whole child table, across all stores (the key check does not filter by tenant), while it holds
-- the lock: measured on 620k order lines, deleting 20 variants took 1.9 s without the index and 9 ms with it.
-- IF NOT EXISTS: on a large database an index can be built beforehand with CREATE INDEX CONCURRENTLY under the
-- same name, and this migration then skips it.

-- Deleting a product removes its variants (Products.delete, bulk delete)
create index if not exists order_items_variant_id_idx on order_items (variant_id);
create index if not exists cart_items_variant_id_idx on cart_items (variant_id);
create index if not exists baselinker_order_lines_variant_id_idx on baselinker_order_lines (variant_id);
create index if not exists allegro_order_lines_variant_id_idx on allegro_order_lines (variant_id);
create index if not exists customer_wishlist_product_id_idx on customer_wishlist (product_id);
create index if not exists discount_code_products_product_id_idx on discount_code_products (product_id);
create index if not exists discount_code_get_products_product_id_idx on discount_code_get_products (product_id);
create index if not exists allegro_offers_product_id_idx on allegro_offers (product_id);
create index if not exists store_product_views_product_id_idx on store_product_views (product_id);
create index if not exists product_related_related_id_idx on product_related (related_id);

-- Deleting a brand, category, shipping method, discount code, digital file or an order line (order edits)
create index if not exists products_brand_id_idx on products (brand_id);
create index if not exists promotion_categories_category_id_idx on promotion_categories (category_id);
create index if not exists discount_code_categories_category_id_idx on discount_code_categories (category_id);
create index if not exists discount_code_get_categories_category_id_idx on discount_code_get_categories (category_id);
create index if not exists orders_shipping_method_id_idx on orders (shipping_method_id);
create index if not exists carts_discount_code_id_idx on carts (discount_code_id);
create index if not exists order_download_counts_file_id_idx on order_download_counts (file_id);
create index if not exists return_request_items_order_item_id_idx on return_request_items (order_item_id);

-- Refunds of a payment are summed on every refund (StoreRefunds)
create index if not exists order_refunds_payment_id_idx on order_refunds (payment_id);
