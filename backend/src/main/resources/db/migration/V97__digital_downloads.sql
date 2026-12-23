-- Files of digital products, delivered to the buyer after payment by a link with a download limit.
create table product_files
(
    id           uuid primary key,
    tenant_id    uuid         not null references tenants (id) on delete cascade,
    product_id   uuid         not null references products (id) on delete cascade,
    file_name    varchar(200) not null,
    content_type varchar(120) not null,
    size_bytes   bigint       not null check (size_bytes > 0),
    storage_key  varchar(300) not null,
    position     integer      not null default 0,
    created_at   timestamptz  not null default now()
);
create index product_files_product_idx on product_files (tenant_id, product_id, position);

-- One download link per order (only the SHA-256 of the token is kept; the token itself is only in the e-mail).
create table order_downloads
(
    order_id   uuid primary key references orders (id) on delete cascade,
    tenant_id  uuid        not null references tenants (id) on delete cascade,
    token_hash char(64)    not null unique,
    expires_at timestamptz not null,
    created_at timestamptz not null default now(),
    sent_at    timestamptz
);
create index order_downloads_tenant_idx on order_downloads (tenant_id, created_at);

create table order_download_counts
(
    order_id  uuid        not null references order_downloads (order_id) on delete cascade,
    file_id   uuid        not null references product_files (id) on delete cascade,
    tenant_id uuid        not null references tenants (id) on delete cascade,
    downloads integer     not null default 0 check (downloads >= 0),
    last_at   timestamptz,
    primary key (order_id, file_id)
);
