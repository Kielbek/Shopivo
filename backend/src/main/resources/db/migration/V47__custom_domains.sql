-- Custom store domains (Cloudflare for SaaS custom hostnames, ADR-007): what the provider last reported, and why a
-- domain is not live yet, for the merchant's panel and the background check.
ALTER TABLE store_domains
    ADD COLUMN provider_status   varchar(30),
    ADD COLUMN ownership_txt_name varchar(300),
    ADD COLUMN last_error        varchar(300);

CREATE INDEX store_domains_custom_check_idx ON store_domains (last_checked_at NULLS FIRST) WHERE type = 'CUSTOM';
