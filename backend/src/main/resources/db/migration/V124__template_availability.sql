-- Store templates that platform staff took out of the gallery and the new-store wizard (platform level, no tenant).
-- A store that already uses a hidden template keeps it and can still edit and publish it. No row = available.
CREATE TABLE platform_template_settings
(
    code       varchar(40) PRIMARY KEY CHECK (code ~ '^[A-Z0-9]+$'),
    available  boolean     NOT NULL DEFAULT true,
    updated_at timestamptz NOT NULL DEFAULT now(),
    updated_by uuid REFERENCES users (id) ON DELETE SET NULL
);
