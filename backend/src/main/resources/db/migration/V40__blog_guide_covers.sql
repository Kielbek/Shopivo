-- Okładki 14 poradników bloga (zdjęcia przekazane przez właściciela, /_sklepo/blog/<kod>.webp).
-- Ustawiamy tylko tam, gdzie okładka jest pusta, żeby nie nadpisać wyboru z panelu admina.
update platform_articles set cover = 'zakladanie-sklepu' where slug = 'jak-zalozyc-sklep-internetowy' and cover is null;
update platform_articles set cover = 'koszty' where slug = 'ile-kosztuje-sklep-internetowy' and cover is null;
update platform_articles set cover = 'platformy' where slug = 'najlepsze-platformy-e-commerce' and cover is null;
update platform_articles set cover = 'co-sprzedawac' where slug = 'co-sprzedawac-w-internecie' and cover is null;
update platform_articles set cover = 'bez-kodu' where slug = 'sklep-internetowy-bez-programowania' and cover is null;
update platform_articles set cover = 'odziez' where slug = 'sklep-internetowy-z-odzieza' and cover is null;
update platform_articles set cover = 'butik' where slug = 'jak-zalozyc-butik-internetowy' and cover is null;
update platform_articles set cover = 'kosmetyki-sprzedaz' where slug = 'jak-sprzedawac-kosmetyki-przez-internet' and cover is null;
update platform_articles set cover = 'bizuteria' where slug = 'jak-sprzedawac-wlasna-bizuterie' and cover is null;
update platform_articles set cover = 'pomysly' where slug = 'pomysly-na-sklep-internetowy' and cover is null;
update platform_articles set cover = 'bez-dzialalnosci' where slug = 'sklep-internetowy-bez-dzialalnosci' and cover is null;
update platform_articles set cover = 'bez-magazynu' where slug = 'sklep-internetowy-bez-magazynu' and cover is null;
update platform_articles set cover = 'wybor-platformy' where slug = 'jaka-platforma-do-sklepu-internetowego' and cover is null;
update platform_articles set cover = 'pierwszy-klient' where slug = 'jak-zdobyc-pierwszego-klienta' and cover is null;
