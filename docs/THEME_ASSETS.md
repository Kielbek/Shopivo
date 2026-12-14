# Grafiki i fonty szablonów — źródła i licencje

## AutoMoto (templates/automoto/assets/, backend/src/main/resources/themes/automoto/)

Grafiki z paczki `automoto-shopivo-1.0.0.zip` dostarczonej przez właściciela projektu (2026-12-14). README paczki opisuje je jako grafiki koncepcyjne, które nie przedstawiają prawdziwych, homologowanych części — przed użyciem w prawdziwym sklepie trzeba je zatwierdzić. Pochodzenie niezweryfikowane przez nas:
- `assets/`: zdjęcia produktów i grafiki sekcji z paczki (WebP);
- backend: 12 zdjęć produktów jako JPEG `p-1`…`p-12` (`w400` i `w1200` z oryginału ok. 356 px, bez powiększania).

## District (templates/district/assets/, backend/src/main/resources/themes/district/)

Grafiki z paczki `district-grid-shopivo-2.7.0.zip` dostarczonej przez właściciela projektu (2026-12-14). Paczka opisuje je jako „produkty i grafiki koncepcyjne” — przed użyciem w prawdziwym sklepie trzeba je zatwierdzić. Licencja jak przy pozostałych grafikach od właściciela (dostarczone przez niego, pochodzenie niezweryfikowane przez nas):
- `assets/`: 12 zdjęć produktów i 12 detali (ok. 360 px), kampania, editorial, trzy zdjęcia „O marce” i trzy grafiki do wpisów bloga (WebP, do 1500 px);
- backend: 12 zdjęć produktów jako JPEG `p-1`…`p-12` (`w400` i `w1200` w rozmiarze oryginału, bez powiększania).

## Nordivo (templates/nordivo/assets/, backend/src/main/resources/themes/nordivo/)

Zdjęcia z pliku projektu `nordivo-sklep-newsletter.html` dostarczonego przez właściciela projektu (2026-11-28):
- baner aranżacji 1728×864, „O nas”, dwa zdjęcia zestawów (WebP);
- 9 zdjęć mebli i zdjęcie zestawu zapisano jako JPEG `w400` i `w1200` (oryginał 720 px).

## Lullora (templates/lullora/assets/, backend/src/main/resources/themes/lullora/)

Zdjęcia z pliku projektu `lullora-sklep-osobne-widoki.html` dostarczonego przez właściciela projektu (2026-11-28):
- baner, kafelek, dwa zdjęcia „O nas” i zdjęcie „Dlaczego my” zostały w WebP (do 1448 px);
- 9 zdjęć produktów zapisano jako JPEG `w400` i `w1200` (oryginał ok. 620 px).
`preview*.jpg` w obu szablonach to zrzuty demo zrobione przez nas do galerii.

## Velmira (templates/velmira/assets/, backend/src/main/resources/themes/velmira/)

Zdjęcia wyciągnięte z pliku projektu `velmira-sklep-premium.html` dostarczonego przez właściciela projektu (2026-11-28):
- portrety do slidera, krople serum, konsystencje, zestaw Luméa;
- w HTML mają ok. 410 px i tak zostały, bez powiększania.
Do przykładowych produktów i kategorii zapisano je jako JPEG (warianty `w400`, `w1200` w rozmiarze oryginału).

Velmira 3.1 (2026-12-13): zdjęcia z pliku podglądu „VELMIRA Studio 7.0” (`index.html`) od właściciela projektu — produkty z marką VELMIRA (serum, żel, krem, krem SPF 50, tonik, olejek, maska, krem pod oczy), zestaw, kolekcja, kampania i dziennik; ok. 418–627 px (kampania i dziennik ok. 1450–1500 px), bez powiększania. W szablonie jako WebP (`assets/`), w backendzie jako JPEG (`p-serum`, `p-zel`, `p-krem`, `p-zestaw` podmienione; nowe `p-spf`, `p-tonik`, `p-olejek`, `p-maska`, `p-krem-oczy`, `cat-spf`). Licencja jak przy pozostałych grafikach od właściciela (grafiki generowane AI, dostarczone przez niego).

## Bawiloo (backend/src/main/resources/themes/bawiloo/)

Grafiki dostarczone przez właściciela projektu razem z szablonem (paczka „bawiloo-kompletny-sklep(-premium)”, 2026-11-27):
- banner z zabawkami, 6 grafik kategorii, zdjęcie sklepu „O nas”;
- 16 zdjęć produktów;
- ilustrowane ikony korzyści (SVG).

Przetworzenie:
- przeskalowano do wariantów 400/1200 px;
- baner zostawiono w WebP z przezroczystością;
- pozostałe pliki zapisano jako JPEG, przezroczyste produkty na tle w ich kolorze z szablonu.

Jasna wersja szablonu (nowy `index.html`, 2026-11-27):
- grafiki kategorii (`cat-*`) to wycięte z tła zabawki na białym tle (JPEG), żeby na stronie wyglądały jak zdjęcia bez tła;
- wycięto je skryptem z dotychczasowych zdjęć kategorii z paczki: tło usunięto wypełnieniem od krawędzi i maską okręgu;
- zdjęcia wycięć dołączone później do wiadomości nie były dostępne jako pliki, więc nie trafiły do repozytorium; po przesłaniu ich jako plików można je podmienić;
- zdjęcia produktów (`p-*`) mają teraz pastelowe tło w kolorze z szablonu, z marginesem i miękkim cieniem.

Wersja z 2026-11-28 (`bawiloo-sklep-jasny-premium.html`, silnik v2):
- baner, zdjęcie „O nas” i 6 grafik kategorii (prawdziwe PNG z przezroczystym tłem) leżą w `templates/bawiloo/assets/`;
- 16 zdjęć produktów z przezroczystym tłem leży jako `backend/src/main/resources/themes/bawiloo/*-sample.png`; trafiają do sklepu przy dodaniu przykładowych produktów;
- biblioteka zdjęć zachowuje przezroczystość (warianty PNG) i zapisuje główny kolor zdjęcia, którym szablon barwi tło karty.

Zdjęcia `hero` i `about` starego silnika usunięto w etapie 6 (szablon v2 ma własne w `templates/bawiloo/assets/`).
`preview*.jpg` to zrzut demo szablonu do galerii (2026-11-29).

Prawa do grafik — po stronie dostawcy szablonu.
Uwaga: na zdjęciu „O nas” jest napis „Whimsy”; szablon przykrywa go szyldem z nazwą sklepu, ale tylko na tym jednym zdjęciu.

## Fonty (frontend/apps/storefront/public/fonts/)

| Krój | Pliki | Licencja | Źródło |
|---|---|---|---|
| Baloo 2 (zmienna 400–800) | `baloo-2-latin(-ext)-wght-normal.woff2` | SIL OFL 1.1 (`OFL-baloo-2.txt`) | npm `@fontsource-variable/baloo-2@5.3.0` |
| Nunito Sans (zmienna 200–1000) | `nunito-sans-latin(-ext)-wght-normal.woff2` | SIL OFL 1.1 (`OFL-nunito-sans.txt`) | npm `@fontsource-variable/nunito-sans@5.3.0` |

Fredoka z pierwotnego szablonu Bawiloo nie ma liter Ą, Ę ani Ż (sprawdzone w plikach fontu), więc zastąpiono go podobnym, zaokrąglonym Baloo 2 z pełnym polskim alfabetem. Każdy font szablonu trzeba sprawdzić pod kątem polskich znaków (ĄĆĘŁŃÓŚŹŻ), zanim trafi do sklepu.

W silniku v2 nazwa rodziny „Fredoka” z projektu jest podpięta pod pliki Baloo 2 (`templates/bawiloo/styles.css`), więc CSS projektu działa bez zmian, a polskie litery wyświetlają się poprawnie.

Fonty są serwowane przez witrynę sklepu, bez zapytań do Google Fonts (adres IP odwiedzającego nie trafia do podmiotów trzecich).

Szablon Véra (zdjęcia z Unsplash, fonty Cormorant Garamond i Plus Jakarta Sans) usunięto w etapie 6 (2026-11-29) razem z plikami.
