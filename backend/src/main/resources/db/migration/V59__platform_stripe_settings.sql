-- Stripe Connect of the platform set in the admin panel (instead of server variables): the secret API key and the
-- Connect webhook's signing secret, both encrypted (AES-256-GCM) and never sent back to the browser. The webhook
-- endpoint is registered through Stripe's API when the API address is public. One row; none = server configuration.
CREATE TABLE platform_stripe_settings
(
    id                       smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    secret_key_encrypted     text         NOT NULL,
    key_hint                 varchar(40)  NOT NULL,
    test_mode                boolean      NOT NULL,
    account_id               varchar(100) NOT NULL,
    account_name             varchar(200),
    application_fee_bps      integer      NOT NULL DEFAULT 0 CHECK (application_fee_bps BETWEEN 0 AND 2000),
    webhook_endpoint_id      varchar(100),
    webhook_url              varchar(500),
    webhook_secret_encrypted text,
    updated_by               uuid REFERENCES users (id),
    updated_at               timestamptz  NOT NULL DEFAULT now()
);
