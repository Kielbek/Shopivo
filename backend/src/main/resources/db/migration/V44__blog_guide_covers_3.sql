-- Okładki poradników 21–25 (zdjęcia przekazane przez właściciela, /_sklepo/blog/<kod>.webp).
-- Tylko tam, gdzie okładka jest pusta: wybór z panelu admina zostaje.
update platform_articles set cover = 'otwarcie-sklepu' where slug = 'jak-otworzyc-sklep-internetowy' and cover is null;
update platform_articles set cover = 'tani-start' where slug = 'tani-sklep-internetowy' and cover is null;
update platform_articles set cover = 'ukryte-koszty' where slug = 'darmowy-sklep-internetowy' and cover is null;
update platform_articles set cover = 'abonament' where slug = 'sklep-internetowy-na-abonament' and cover is null;
update platform_articles set cover = 'gotowe-szablony' where slug = 'gotowy-sklep-internetowy' and cover is null;
