-- Sklep i zakupy → Koszyk i zamówienie → Czas wysyłki: the product page tells customers when the order leaves.
-- dispatch_days: working days to ship (null = not shown); dispatch_cutoff: orders until this hour (Polish time) count today.
alter table store_preferences
    add column dispatch_days int check (dispatch_days in (0, 1, 2, 3, 5, 7, 10, 14)),
    add column dispatch_cutoff text not null default '14:00' check (dispatch_cutoff ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$');
