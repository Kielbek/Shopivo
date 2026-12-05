-- Messages sent through the contact form on Sklepo's own website (platform level: no tenant, read by platform staff).
CREATE TABLE contact_messages
(
    id         uuid PRIMARY KEY,
    name       varchar(120)  NOT NULL,
    email      varchar(320)  NOT NULL,
    topic      varchar(20)   NOT NULL CHECK (topic IN ('OFFER', 'SUPPORT', 'MIGRATION', 'PARTNERSHIP', 'OTHER')),
    message    varchar(5000) NOT NULL,
    created_at timestamptz   NOT NULL DEFAULT now(),
    handled_at timestamptz,
    handled_by uuid REFERENCES users (id) ON DELETE SET NULL
);

CREATE INDEX contact_messages_created_idx ON contact_messages (created_at DESC);
