-- Articles of Sklepo's own blog (platform level: written by platform staff, no tenant).
CREATE TABLE platform_articles
(
    id              uuid PRIMARY KEY,
    slug            varchar(120)  NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
    title           varchar(200)  NOT NULL,
    excerpt         varchar(400)  NOT NULL DEFAULT '',
    category        varchar(20)   NOT NULL CHECK (category IN ('START', 'MARKETING', 'MANAGEMENT', 'INDUSTRIES')),
    cover           varchar(40),
    body            text          NOT NULL CHECK (length(body) <= 100000),
    seo_title       varchar(200),
    seo_description varchar(320),
    status          varchar(12)   NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'PUBLISHED')),
    featured        boolean       NOT NULL DEFAULT false,
    published_at    timestamptz,
    created_at      timestamptz   NOT NULL DEFAULT now(),
    updated_at      timestamptz   NOT NULL DEFAULT now(),
    updated_by      uuid REFERENCES users (id) ON DELETE SET NULL
);

CREATE INDEX platform_articles_published_idx ON platform_articles (published_at DESC) WHERE status = 'PUBLISHED';
