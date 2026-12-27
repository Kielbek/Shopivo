# Testy obciążeniowe (k6)

`storefront.js` symuluje klientów jednego opublikowanego sklepu:

- **przeglądanie** (strony SSR): strona główna → katalog lub kategoria (czasem z sortowaniem) → dwa produkty → czasem wyszukiwanie, z przerwami jak u człowieka;
- **koszyk** (API sklepu, tak jak skrypt sklepu w przeglądarce): produkt → nowy koszyk → dodanie → podgląd koszyka → opcje zamówienia; z `PLACE_ORDERS=1` także złożenie zamówienia (za pobraniem lub przelewem).

Każda iteracja udaje innego klienta (`X-Forwarded-For` z puli 198.18.0.0/15, zarezerwowanej do testów wydajności), więc limity na adres (600 zapytań sklepu na minutę, 30 nowych koszyków na minutę, 10 zamówień na 10 minut) działają tak jak przy prawdziwym ruchu. Backend ufa temu nagłówkowi tylko od zaufanego proxy (`SHOPIVO_TRUSTED_PROXIES`, lokalnie 127.0.0.1), więc k6 trzeba uruchamiać na tej samej maszynie co stos albo za zaufanym load balancerem.

## Uruchomienie

Tylko na środowisku lokalnym albo testowym (staging) — **nigdy na produkcji**: test zakłada koszyki (a z `PLACE_ORDERS=1` także zamówienia) i zaburza statystyki sklepu.

Z `PLACE_ORDERS=1` każde zamówienie wysyła e-maile (do klienta `…@loadtest.sklepo.test` i do sprzedawcy). Na stagingu SMTP musi wtedy kierować pocztę do lokalnej skrzynki testowej (np. Mailpit), a nie do prawdziwego dostawcy — setki odbić z nieistniejącej domeny psują reputację nadawcy.

Sklep do testu (konto, dane, regulamin, 12 produktów bez śledzenia stanu, kurier, przelew i pobranie, publikacja) zakłada:

```bash
node loadtest/seed-store.mjs
```

Wypisuje `STORE_HOST=…` do użycia poniżej (potrzebny Mailpit do potwierdzenia konta: `MAILPIT_URL`, domyślnie `http://localhost:8025`; API: `API_URL`).

```bash
k6 run -e STORE_HOST=<sklep>.shopivo.localhost -e PROFILE=smoke loadtest/storefront.js
```

```bash
k6 run -e STORE_HOST=<sklep>.shopivo.localhost loadtest/storefront.js
```

| Zmienna | Domyślnie | Znaczenie |
|---|---|---|
| `STORE_HOST` | — (wymagana) | adres sklepu, np. `moj-sklep.shopivo.localhost` |
| `PROFILE` | `load` | `smoke` (po 1 kliencie, 30 s), `load` (20 przeglądających + 2 koszyki/s, ~3 min), `stress` (do 150 przeglądających + 15 koszyków/s, ~3,5 min) |
| `SF_URL` | `http://$STORE_HOST:4000` | serwer sklepu (SSR) |
| `API_URL` | `http://localhost:8080` | API |
| `STORE_IP` | `127.0.0.1` | adres, pod który k6 kieruje `STORE_HOST` |
| `PLACE_ORDERS` | wyłączone | `1` = składaj zamówienia (sklep musi mieć dostawę bez punktu odbioru i przelew lub pobranie) |

## Progi (test kończy się błędem, gdy nie są spełnione)

- błędy HTTP < 1%, udane sprawdzenia > 99%;
- API sklepu: p95 < 300 ms (`docs/PROJECT_SPECIFICATION.md`);
- strona sklepu (cała odpowiedź SSR): p95 < 800 ms — nasz budżet, żeby LCP < 2,5 s na telefonie było osiągalne.

Telemetria k6 wyłączona przez `K6_NO_USAGE_REPORT=true` (zalecane).

Wyniki z pomiarów zapisujemy w `docs/PROGRESS.md` razem z opisem maszyny — liczby z laptopa czy kontenera deweloperskiego nie mówią nic o produkcji, służą do porównań przed i po zmianie.

## Duży sklep

Sklep z `seed-store.mjs` ma kilkanaście produktów, więc nie pokaże zapytań, które rosną z wielkością katalogu. Przed zmianami w zapytaniach katalogu, rekomendacji lub list warto powtórzyć test na sklepie z tysiącami produktów i zamówień. Lokalnie można go zrobić, kopiując w SQL produkty, warianty i zamówienia testowego sklepu, tylko w lokalnej bazie. Najdroższe zapytania pokaże `pg_stat_statements`, włączany w lokalnym Postgresie przez `shared_preload_libraries`. Pomiar z 2026-12-20 jest opisany w `docs/PROGRESS.md`.
