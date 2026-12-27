-- More of Ustawienia → Sklep i zakupy. Defaults keep how stores behaved before these settings existed.
ALTER TABLE store_preferences
    -- product cards: average rating and number of reviews (only for products that have approved reviews)
    ADD COLUMN card_ratings        boolean NOT NULL DEFAULT true,
    -- cart and checkout: the discount code field
    ADD COLUMN discount_field      boolean NOT NULL DEFAULT true,
    -- checkout: "Chcę otrzymywać informacje o nowościach…" checkbox
    ADD COLUMN marketing_consent   boolean NOT NULL DEFAULT true,
    -- review invitation e-mail: days after the order is completed (0 = right away)
    ADD COLUMN review_invite_days  int NOT NULL DEFAULT 0 CHECK (review_invite_days IN (0, 3, 7, 14, 30)),
    -- order of reviews on the product page
    ADD COLUMN reviews_sort        text NOT NULL DEFAULT 'NEWEST' CHECK (reviews_sort IN ('NEWEST', 'HIGHEST', 'LOWEST'));
