-- Browsers (devices) where a user turned on push notifications for the panel. Belongs to the user, not to a store:
-- one device gets notices from every store where the user may see orders.
create table push_subscriptions (
    id           uuid primary key,
    user_id      uuid         not null references users (id) on delete cascade,
    endpoint     varchar(1000) not null unique,
    p256dh       varchar(200) not null,
    auth         varchar(100) not null,
    label        varchar(120) not null,
    created_at   timestamptz  not null default now(),
    last_used_at timestamptz
);

create index push_subscriptions_user_idx on push_subscriptions (user_id);
