# Analiza braków: funkcje, automatyzacja, intuicyjność (2026-12-23)

Na podstawie przeglądu kodu (backend, panel, sklep). Każdy brak sprawdzony w kodzie, nie z pamięci.

## Co już jest (nie dublować)

Katalog z wariantami, importem CSV i akcjami zbiorczymi statusu. Zamówienia z akcjami zbiorczymi statusu, notatką, drukiem, zwrotami pieniędzy. Etykiety kurierów per zamówienie (InPost, Furgonetka, Apaczka). Promocje czasowe, kody (procent, kwota, kup X weź Y, darmowa dostawa, gratis), premiery. Newsletter, kampanie, porzucone koszyki, prośby o opinię po zakupie. Polecanie produktów, statystyki, Allegro, BaseLinker, Fakturownia, feedy. Zwroty i reklamacje w koncie klienta, tagi klientów, opakowanie i liścik na prezent, konfiguracja sklepu na Przeglądzie.

## Braki, które realnie zwiększają sprzedaż

| # | Funkcja | Stan w kodzie | Dlaczego ważne | Nakład |
|---|---|---|---|---|
| 1 | **„Powiadom mnie, gdy wróci”** na karcie wyprzedanego produktu, automatyczny e-mail po uzupełnieniu stanu | **zrobione (2026-12-23)** | Odzyskuje sprzedaż, którą dziś sklep traci. Sprzedawca widzi, na co czekają klienci | M |
| 2 | **Karty podarunkowe** (kupno w sklepie, kod z saldem, częściowe wykorzystanie) | **zrobione (2026-12-24)** | Święta, Dzień Matki; standard w Shopify | L |
| 3 | **Produkty cyfrowe: dostarczenie pliku** | **zrobione (2026-12-23)** | Dziś produkt cyfrowy da się sprzedać, ale klient nie dostaje pliku. Link z limitem pobrań po opłaceniu | M |
| 4 | **Zestawy produktów** (np. „zestaw 3 kubków”, stan liczony ze składników) | **zrobione (2026-12-24)** | Wyższa wartość koszyka | M |
| 5 | **Seria powitalna i e-maile cykliczne**: kod na pierwsze zakupy po zapisie, „dawno Cię nie było” po 90 dniach | **zrobione (2026-12-24)** | Automatyczny przychód bez pracy sprzedawcy | M |
| 6 | Program lojalnościowy (punkty) | **zrobione (2026-12-24)** | Retencja; mniej pilne niż 1–5 | L |

## Automatyzacja (mniej klikania)

| # | Funkcja | Stan | Efekt |
|---|---|---|---|
| 7 | **Zbiorcze etykiety kurierskie**: zaznacz zamówienia → utwórz etykiety → jeden PDF | **zrobione (2026-12-23)** | Przy 20 paczkach dziennie oszczędza najwięcej czasu ze wszystkich pozycji |
| 8 | **Automatyczne etykiety po opłaceniu** (opcjonalnie, z domyślnym gabarytem) | **zrobione (2026-12-23)** | Zamówienie gotowe do spakowania bez wchodzenia w nie |
| 9 | **Proste reguły „jeśli → to”**: np. zamówienie > 500 zł → tag VIP i powiadomienie zespołu; klient z 3. zamówieniem → tag „stały” | **zrobione (2026-12-24)** | Shopify Flow w prostszej wersji, bez programowania |
| 10 | **Codzienne lub tygodniowe podsumowanie e-mailem** (sprzedaż, zamówienia do wysłania, niski stan) | **zrobione (2026-12-24)** | Sprzedawca wie, co się dzieje, bez logowania |
| 11 | **Zbiorcza zmiana cen i stanów** (o %, o kwotę, ustaw wartość; edycja w tabeli) | **zrobione (2026-12-23)**: o %, o kwotę, ustaw wartość, z podglądem; bez edycji w tabeli | Przecena całej kategorii w minutę zamiast produkt po produkcie |

## Intuicyjność panelu

| # | Zmiana | Stan |
|---|---|---|
| 12 | **Edycja zamówienia po złożeniu** (dodaj lub usuń pozycję, zmień adres, dopłata lub zwrot różnicy) | **zrobione (2026-12-23)**: produkty, ilości, adres, różnica do dopłaty lub zwrotu; przed wysyłką, etykietą i fakturą |
| 13 | **Zapisane widoki list** (np. „Do wysłania dziś”, „Pobranie”) jako zakładki nad tabelą | **zrobione (2026-12-23)**: zamówienia i produkty |
| 14 | Motyw panelu zapisany na koncie (ten sam na każdym urządzeniu) | **zrobione (2026-12-24)** |
| 15 | Panel na telefonie jako aplikacja (PWA) z powiadomieniem push o nowym zamówieniu | **zrobione (2026-12-24)** |

## Zasięg (później, większe projekty)

| # | Funkcja | Stan |
|---|---|---|
| 16 | Sklep w kilku językach i walutach (sprzedaż za granicę, OSS VAT) | zrobione (2026-12-25): waluty, VAT OSS, języki EN/DE/CS/SK/UK z publikacją, tłumaczeniami stron, bloga i FAQ oraz e-mailami zamówień w języku klienta |
| 17 | API i webhooki dla sprzedawców (własne integracje) | **zrobione (2026-12-24)** |

## Proponowana kolejność

1. Zbiorcze etykiety (7) i automatyczne etykiety po opłaceniu (8): największa oszczędność czasu na co dzień.
2. „Powiadom mnie, gdy wróci” (1): szybki i mierzalny zysk.
3. Dostarczanie plików dla produktów cyfrowych (3): dziś to niedokończona funkcja.
4. Zbiorcza zmiana cen i stanów (11) oraz zapisane widoki (13).
5. Edycja zamówienia (12).
6. Seria powitalna i „dawno Cię nie było” (5), podsumowanie e-mailem (10).
7. Karty podarunkowe (2), zestawy (4), reguły automatyczne (9).
8. Później: lojalność, PWA, języki i waluty, API.

Nakład: M ≈ 1–2 dni pracy z testami, L ≈ 3–5 dni.
