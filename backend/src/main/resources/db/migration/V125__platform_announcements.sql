-- Announcements from the platform team to merchants, shown as a bar above every page of the merchant panel
-- (planned maintenance, new features, changes to the terms). Platform data: no tenant_id and no row level security —
-- the audience (all stores, stores on chosen plans, chosen stores) is applied by the query that serves a store.
CREATE TABLE platform_announcements
(
    id          uuid PRIMARY KEY,
    title       varchar(120)  NOT NULL,
    body        varchar(600)  NOT NULL,
    tone        varchar(10)   NOT NULL DEFAULT 'INFO',
    link_url    varchar(500),
    link_label  varchar(40),
    audience    varchar(10)   NOT NULL DEFAULT 'ALL',
    plan_codes  varchar(40)[] NOT NULL DEFAULT '{}',
    tenant_ids  uuid[]        NOT NULL DEFAULT '{}',
    starts_at   timestamptz   NOT NULL DEFAULT now(),
    ends_at     timestamptz,
    dismissible boolean       NOT NULL DEFAULT true,
    created_by  uuid          REFERENCES users (id) ON DELETE SET NULL,
    created_at  timestamptz   NOT NULL DEFAULT now(),
    updated_at  timestamptz   NOT NULL DEFAULT now(),
    CONSTRAINT platform_announcements_tone_ck CHECK (tone IN ('INFO', 'WARNING')),
    CONSTRAINT platform_announcements_audience_ck CHECK (audience IN ('ALL', 'PLANS', 'STORES')),
    CONSTRAINT platform_announcements_period_ck CHECK (ends_at IS NULL OR ends_at > starts_at)
);
CREATE INDEX platform_announcements_period_idx ON platform_announcements (starts_at, ends_at);

-- "Zamknij" on a bar: per person, so every member of a store's team decides for themselves.
CREATE TABLE platform_announcement_dismissals
(
    announcement_id uuid        NOT NULL REFERENCES platform_announcements (id) ON DELETE CASCADE,
    user_id         uuid        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    dismissed_at    timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (announcement_id, user_id)
);
