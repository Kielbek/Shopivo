-- Okładki 6 kolejnych poradników (zdjęcia przekazane przez właściciela, /_sklepo/blog/<kod>.webp).
-- Tylko tam, gdzie okładka jest pusta: wybór z panelu admina zostaje.
update platform_articles set cover = 'rekodzielo' where slug = 'jak-sprzedawac-rekodzielo' and cover is null;
update platform_articles set cover = 'swiece' where slug = 'jak-sprzedawac-swiece-sojowe' and cover is null;
update platform_articles set cover = 'migracja' where slug = 'jak-przeniesc-sklep-internetowy' and cover is null;
update platform_articles set cover = 'seo' where slug = 'seo-sklepu-internetowego' and cover is null;
update platform_articles set cover = 'instagram' where slug = 'jak-sprzedawac-na-instagramie' and cover is null;
update platform_articles set cover = 'dostawcy' where slug = 'jak-znalezc-dostawcow-do-sklepu' and cover is null;
