-- Maintenance mode of the whole platform (set by the platform team in the admin panel): while it is on, the API
-- refuses writes of merchants and store customers (reading keeps working). One row; no tenant data, no RLS.
CREATE TABLE platform_maintenance
(
    id         smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    enabled    boolean     NOT NULL DEFAULT false,
    message    varchar(300),
    until      timestamptz,
    updated_by uuid REFERENCES users (id),
    updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO platform_maintenance (id, enabled) VALUES (1, false);
