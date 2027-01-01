# Shopivo — plan implementacji

Legenda: `[x]` zrobione i przetestowane · `[~]` częściowo · `[ ]` do zrobienia.
Bieżący stan szczegółowy i wyniki testów: `docs/PROGRESS.md`. Plan zaktualizowany 2026-12-20 na podstawie PROGRESS i kodu.

## Faza 0 — audyt i architektura
- [x] Audyt repozytorium (wynik: repozytorium puste — projekt od zera)
- [x] Weryfikacja wersji: Java 21, Spring Boot 4.1.x, Angular 22, Tailwind 4, PostgreSQL 17
- [x] Dokumenty: specyfikacja, architektura (ADR), schemat bazy, API, bezpieczeństwo, wdrożenie, roadmapa
- [x] Lista pytań otwartych (`PROJECT_SPECIFICATION.md` §8)

## Faza 1 — rdzeń platformy
Backend
- [x] Szkielet Spring Boot, profile, Problem Details, OpenAPI, Actuator, logowanie
- [x] Flyway V1: role, funkcje RLS, users, sessions, tokens, MFA, tenants, memberships, invitations, stores,
      store_settings, store_domains, audit_logs, event_publication, shedlock
- [x] `TenantContext`, `TenantAwareDataSource` (zmienne sesji RLS), Hibernate `@TenantId`, `SystemContext`
- [x] Rejestracja, weryfikacja e-mail, logowanie, wylogowanie, reset hasła, zmiana hasła
- [x] Sesje w ciasteczku HttpOnly, CSRF, lista/unieważnianie sesji
- [x] Ochrona przed brute force (Redis + blokada konta), limity zapytań
- [x] MFA TOTP + kody zapasowe
- [~] Google OAuth2 do panelu: klient ustawiany w panelu admina (szyfrowany) lub zmiennymi środowiskowymi; PKCE; pełny przepływ przetestowany z lokalną atrapą Google (podpisany ID token, JWKS, userinfo). Brak testu z prawdziwym kontem Google (potrzebny klient OAuth w Google Cloud)
- [x] Tworzenie sklepu (dzierżawa + sklep + subdomena + OWNER), lista sklepów
- [x] Członkostwa, role, macierz uprawnień, zaproszenia
- [x] Panel admina — API: przegląd, sklepy, użytkownicy, zawieszanie
- [x] Dziennik audytu
- [x] E-maile transakcyjne (szablony Thymeleaf, wysyłka asynchroniczna przez zdarzenia)
- [x] Testy: jednostkowe, integracyjne (Testcontainers), izolacja dzierżaw (API + RLS), modularność (E2E w repo — Faza 8)
Frontend
- [x] Workspace Angular (3 aplikacje + biblioteki), Tailwind 4, strict TS
- [x] System projektowy `shared-ui` (przyciski, pola, alerty, karty, tabela, stany puste/ładowania/błędu)
- [x] `api-client`: HttpClient, CSRF, obsługa Problem Details
- [x] Panel sprzedawcy: logowanie, rejestracja, weryfikacja, reset hasła, MFA, onboarding sklepu,
      powłoka panelu, ustawienia sklepu, zespół, konto i sesje
- [x] Panel admina: logowanie, przegląd, sklepy, użytkownicy
- [x] Storefront: szkielet SSR z rozpoznawaniem sklepu po hoście (rozbudowany w Fazie 4a)
Infrastruktura
- [x] Docker Compose (Postgres, Redis, Mailpit, MinIO), Dockerfile backendu
- [x] GitHub Actions CI

## Faza 2 — rozliczenia SaaS
- [x] Plany, ceny, uprawnienia (dane), panel admina planów (ceny „grandfathered”)
- [x] `Entitlements` + egzekwowanie limitów (402) — na razie limit zespołu; produkty/pliki/AI podłączą się w swoich fazach
- [x] Adaptery Przelewy24 / PayU / Tpay (bez Stripe — ADR-013), wybór operatora w panelu admina, checkout subskrypcji
- [x] Cykl życia: trial, aktywacja, odnowienie, upgrade (proracja) / downgrade (od końca okresu), anulowanie, karencja,
      nieudane płatności, przypomnienia, tryb tylko do odczytu po wygaśnięciu
- [x] Webhooki (podpis, idempotencja, ponawianie), historia, kupony, VAT
- [x] Pomiar zużycia, fair use, raport rentowności, MRR/ARR
- [x] Testy cyklu subskrypcji i webhooków
- [~] Faktury VAT za abonament z konta Fakturowni operatora (numeracja i KSeF wg ustawień konta Fakturowni) · [ ] test na prawdziwym koncie operatora
- [ ] Test adapterów na sandboxach operatorów (wymaga kont testowych)

## Faza 3 — silnik e-commerce
- [x] Produkty (szkic/aktywny/archiwum, fizyczne/cyfrowe), warianty i opcje, marki, SKU/EAN, wymiary, SEO, opis z formatowaniem
- [x] Zdjęcia produktów, premiery produktów (drop: zapowiedź z odliczaniem albo ukryty do premiery)
- [x] Kategorie (drzewo), magazyn + ruchy, niskie stany
- [x] Eksport CSV, akcje masowe, import CSV (podgląd, aktualizacja po id/SKU, raport błędów)
- [x] Kolejność kategorii, kto sprzedaje (osoba prywatna / firma w PL / firma z zagranicy, sprawdzanie NIP i VAT UE)
- [x] Klienci sklepu, zgody, eksport zgód, konta klientów i adresy
- [x] Koszyk gościa, VAT PL, koszty dostawy z progiem darmowej dostawy
- [x] Checkout, zamówienia, statusy, historia, notatki, anulowanie, zwroty i reklamacje
- [x] Omnibus — historia cen
- [x] Testy cyklu zamówienia, izolacji i współbieżności
- [x] Ustawienia „Sklep i zakupy”: sortowanie, etykiety, pola checkoutu, opinie, numeracja, zwroty, konta klientów, tryb urlopowy,
      automatyczna realizacja, czas wysyłki, weryfikacja wieku, prezenty (liścik, pakowanie), udostępnianie, popularność

## Faza 4 — sklep i szablony
- [x] Routing po hoście (SSR), publikacja sklepu z listą braków, podgląd tokenem
- [x] **Silnik szablonów** (pakiety Liquid w `templates/`, ADR-024) — etapy 0–6:
  - [x] 0 analiza i format · 1 silnik + Bawiloo 1:1 · 2 zamówienie, konto, strony, blog w wyglądzie szablonu
  - [x] 3 nowy edytor na podglądzie (sekcje, bloki, teksty w miejscu, zdjęcia, cofnij/ponów, szkic, publikacja, historia)
  - [x] 4 Velmira, Lullora, Nordivo · 5 odliczanie, banery kampanii, „Pokazuj od–do”
  - [x] 6 usunięcie starego silnika, Véry i starego edytora
- [x] Kolory całego szablonu i każdej sekcji, gotowe podglądy sekcji w „Dodaj sekcję”
- [x] Sekcje zależne od danych z panelu (baner z promocji, odliczanie z premiery, pasek darmowej dostawy) + pytanie „Pokazać w sklepie?” po ustawieniu
- [x] Strony CMS, dokumenty prawne, blog, przekierowania 301, SEO (meta, sitemap, robots, JSON-LD)
- [x] Opinie produktów, konta klientów (też logowanie Google), ulubione, CAPTCHA, menu, newsletter z double opt-in
- [x] Media: upload S3, warianty obrazów, EXIF · [ ] CDN (Faza 6), WebP/AVIF ze zdjęć sprzedawcy (świadomie odłożone: przez CDN po wyborze dostawcy)
- [x] Szablony: Bawiloo, Velmira, Lullora, Nordivo, DISTRICT, AutoMoto · [ ] kolejne (każdy jako pakiet w `templates/`)
- [x] Silnik v3: kontrakt szablonu z raportem braków, `window.Shop`, wysuwany koszyk i ulubione, baner zgody w stylu szablonu
- [x] Moduły sklepu: Kontakt (formularz + skrzynka Wiadomości), FAQ, premiery, ikona sklepu (SVG, generator)
- [x] Filtry list produktów (cena, marka, dostępność), sortowanie, „Największa obniżka”

## Faza 5 — płatności i wysyłka sprzedawców
- [x] Szyfrowane poświadczenia, test połączenia, statusy integracji
- [x] Płatności online sklepów: Przelewy24, PayU, Tpay, Stripe Connect · [~] zwroty przez API (Stripe; u pozostałych oznaczenie zwrotu z panelu operatora) · [ ] test na sandboxach
- [x] Wysyłka: InPost ShipX, Furgonetka i Apaczka (wielu kurierów), Furgonetka „Własne”, wybór paczkomatu, etykiety, śledzenie, loga kurierów,
      przesyłki dla wielu zamówień naraz, etykiety w jednym PDF, przesyłka tworzona automatycznie po opłaceniu (domyślna paczka) · [ ] test na sandboxach
- [x] Pliki produktów: Google Merchant Center, katalog Meta (Facebook/Instagram), Ceneo
- [x] BaseLinker: katalog, ceny i stany do BaseLinkera, sprzedaże z marketplace'ów zmniejszają stan · [ ] test na prawdziwym koncie
- [x] Fakturownia: faktury VAT do zamówień (automatycznie po opłaceniu lub ręcznie) · [ ] inFakt (brak dostępu do dokumentacji) · [ ] test na prawdziwym koncie
- [x] Allegro bezpośrednio: logowanie OAuth, oferty po EAN z katalogu Allegro, ceny i stany, sprzedaż zmniejsza stan · [ ] rejestracja aplikacji Shopivo w Allegro Developer i test na sandboksie

## Faza 6 — domeny i infrastruktura chmurowa
- [x] Domeny własne: dodawanie, weryfikacja DNS/własności, Cloudflare Custom Hostnames, SSL, status, domena główna,
      usuwanie, zadania w tle (test na lokalnej atrapie Cloudflare) · [ ] konto Cloudflare for SaaS operatora i test na żywo
- [ ] IaC (Terraform) — czeka na wybór dostawcy chmury · [ ] konfiguracja produkcyjna, HTTPS/HSTS

## Faza 7 — marketing, analityka, AI
- [x] Promocje czasowe (różne rabaty na produkty, kalendarz okazji, grafiki), kody rabatowe, rabaty automatyczne, darmowa dostawa
- [x] Newsletter (zapis z double opt-in, eksport), kampanie e-mail z panelu, porzucone koszyki (za zgodą)
- [x] GA4, GTM, Meta Pixel z banerem zgody (Consent Mode v2)
- [x] Polecanie produktów: gotowe listy, „Często kupowane razem”, podobne, podpowiedzi w koszyku, „Dla Ciebie”,
      „Ostatnio oglądane”, ręczny wybór i wykluczanie, sprzedaż z poleceń oraz wyświetlenia, kliknięcia i CTR
- [x] Statystyki: ruch i konwersja (własne liczenie bez cookies), sprzedaż, produkty, klienci, marketing, realizacja
- [~] AI: opisy produktów (Claude, limit 30/h na sklep; nie sprawdzone na prawdziwym API) · [x] limity (kredyty z planu) i koszty per sklep,
      tłumaczenia, asystent

## Faza 8 — utwardzanie i produkcja
- [~] Testy E2E (Playwright) w repozytorium: rejestracja → kreator sklepu → produkt → eksport danych, złe hasło ·
      [x] pełny zakup w sklepie SSR: katalog → koszyk → zamówienie (przelew) → e-maile → zamówienie i magazyn w panelu ·
      [x] subskrypcja → domena (płatność u symulowanego operatora, Cloudflare jako lokalna atrapa) · [x] uruchamianie w CI (job `e2e`: cały stos lokalny, artefakt ze zrzutami i logami)
- [~] Testy obciążeniowe (k6 w `loadtest/`, zmierzone lokalnie; wąskie gardło: pula połączeń z bazą, 503 `SERVICE_BUSY`) ·
      [x] optymalizacja zapytań przy 5 tys. produktów (p95 API 7,5 s → 54 ms) · [x] Core Web Vitals witryny (LCP strony głównej Bawiloo 8,5 → 2,5 s, CLS 0 we wszystkich szablonach) · [ ] powtórzenie na stagingu
- [~] Monitoring: Sentry (opcjonalnie, bez danych osobowych), Actuator + Prometheus · [x] runbooki (`docs/runbooks/`) ·
      [x] alerty (`monitoring/`: 16 reguł z testami w CI, metryki kolejki/webhooków/domen) · [ ] Alertmanager i dashboardy
      po wyborze chmury, tracing, testy odtwarzania kopii
- [x] E-maile z ponowieniami (outbox zdarzeń: osobny wpis na każdy e-mail, limit zadań w tle, wznawianie zawieszonych wpisów)
- [x] RODO: eksport i usunięcie konta sprzedawcy, kopia i usunięcie danych klienta sklepu
- [x] Retencja: czyszczenie m.in. niepotwierdzonych kont, sesji i statystyk ruchu (25 mies.) · [x] okres retencji dziennika audytu (ustawiany w panelu admina, domyślnie bez limitu)
- [~] Zgłoszenia: skrzynka wiadomości platformy (m.in. wnioski RODO) · [x] tryb serwisowy (blokada zapisów 503 z Retry-After, komunikat w panelach i sklepach)
- [~] Ustawienia platformy w panelu admina: plany, operator płatności, Stripe, logowanie Google, dane operatora · [ ] pozostałe (reszta to zmienne środowiskowe, widoczne tylko do odczytu)
- [~] Przegląd bezpieczeństwa (wewnętrzny: RLS wszystkich tabel sklepu z testem, zdjęcia klientów, SQL, logi, konto klienta) · [ ] pentest zewnętrzny
