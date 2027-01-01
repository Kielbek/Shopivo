-- Who runs the platform (company data for the contact page and the legal documents), edited in the admin panel.
-- Until the first save (saved_at NULL) the values come from configuration (shopivo.operator.*), as before.
CREATE TABLE platform_operator
(
    id               smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    name             text,
    address          text,
    tax_id           text,
    registry         text,
    email            text,
    hosting_provider text,
    mail_provider    text,
    saved_at         timestamptz,
    updated_by       uuid REFERENCES users (id) ON DELETE SET NULL
);

INSERT INTO platform_operator (id) VALUES (1);
