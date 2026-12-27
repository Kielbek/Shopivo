-- Where a shipping method delivers: ISO 3166-1 alpha-2 codes (Poland and the other EU countries, checked by the app).
-- Existing methods keep delivering in Poland only.
alter table shipping_methods
    add column countries varchar(2)[] not null default '{PL}',
    add constraint shipping_methods_countries_ck check (cardinality(countries) between 1 and 27);
