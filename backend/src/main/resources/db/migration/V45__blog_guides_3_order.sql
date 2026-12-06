-- Poradniki 21–30 (V43) idą na listę za pierwszymi 20 (najpopularniejszymi), a nie przed nimi:
-- dostają daty publikacji tuż przed najstarszym z pozostałych opublikowanych artykułów, w kolejności 21 → 30.
-- Zmieniamy tylko te, które wciąż są nowsze od tamtych (data zmieniona w panelu admina zostaje).
with base as (
    select min(published_at) as oldest from platform_articles
    where status = 'PUBLISHED' and slug not in ('jak-otworzyc-sklep-internetowy', 'tani-sklep-internetowy', 'darmowy-sklep-internetowy',
        'sklep-internetowy-na-abonament', 'gotowy-sklep-internetowy', 'sklep-internetowy-w-jeden-dzien', 'jak-zaczac-sprzedawac-w-internecie',
        'czy-sklep-internetowy-sie-oplaca', 'wlasny-sklep-czy-allegro', 'jak-nazwac-sklep-internetowy')
), guides(slug, n) as (values
    ('jak-otworzyc-sklep-internetowy', 1), ('tani-sklep-internetowy', 2), ('darmowy-sklep-internetowy', 3),
    ('sklep-internetowy-na-abonament', 4), ('gotowy-sklep-internetowy', 5), ('sklep-internetowy-w-jeden-dzien', 6),
    ('jak-zaczac-sprzedawac-w-internecie', 7), ('czy-sklep-internetowy-sie-oplaca', 8), ('wlasny-sklep-czy-allegro', 9),
    ('jak-nazwac-sklep-internetowy', 10))
update platform_articles a
set published_at = base.oldest - g.n * interval '1 minute'
from guides g, base
where a.slug = g.slug and base.oldest is not null and a.published_at > base.oldest;
