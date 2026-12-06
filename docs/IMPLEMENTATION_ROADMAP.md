# Shopivo — plan implementacji

Legenda: `[x]` zrobione i przetestowane · `[~]` częściowo · `[ ]` do zrobienia.
Bieżący stan szczegółowy i wyniki testów: `docs/PROGRESS.md`.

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
- [ ] Faktury VAT / KSeF (Q-06) — **otwarte**
- [ ] Test adapterów na sandboxach operatorów (wymaga kont testowych)

## Faza 3 — silnik e-commerce
- [x] Produkty (szkic/aktywny/archiwum, fizyczne/cyfrowe), warianty i opcje, marki, SKU/EAN, wymiary, SEO, opis z formatowaniem
- [x] Zdjęcia produktów, premiery produktów (drop: zapowiedź z odliczaniem albo ukryty do premiery)
- [x] Kategorie (drzewo), magazyn + ruchy, niskie stany
- [x] Eksport CSV, akcje masowe · [ ] Import CSV
- [x] Klienci sklepu, zgody, eksport zgód, konta klientów i adresy
- [x] Koszyk gościa, VAT PL, koszty dostawy z progiem darmowej dostawy
- [x] Checkout, zamówienia, statusy, historia, notatki, anulowanie, zwroty i reklamacje
- [x] Omnibus — historia cen
- [x] Testy cyklu zamówienia, izolacji i współbieżności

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
- [x] Media: upload S3, warianty obrazów, EXIF · [ ] CDN (Faza 6), WebP/AVIF ze zdjęć sprzedawcy
- [ ] Kolejne szablony (każdy jako pakiet w `templates/`)

## Faza 5 — płatności i wysyłka sprzedawców
- [x] Szyfrowane poświadczenia, test połączenia, statusy integracji
- [x] Płatności online sklepów: Przelewy24, PayU, Tpay, Stripe Connect · [ ] zwroty przez API, test na sandboxach
- [x] Wysyłka: InPost ShipX, Furgonetka i Apaczka (wielu kurierów), wybór paczkomatu, etykiety, śledzenie, loga kurierów · [ ] test na sandboxach
- [x] Pliki produktów: Google Merchant Center, katalog Meta (Facebook/Instagram), Ceneo
- [x] BaseLinker: katalog, ceny i stany do BaseLinkera, sprzedaże z marketplace'ów zmniejszają stan · [ ] test na prawdziwym koncie
- [x] Fakturownia: faktury VAT do zamówień (automatycznie po opłaceniu lub ręcznie) · [ ] inFakt (brak dostępu do dokumentacji) · [ ] test na prawdziwym koncie
- [x] Allegro bezpośrednio: logowanie OAuth, oferty po EAN z katalogu Allegro, ceny i stany, sprzedaż zmniejsza stan · [ ] rejestracja aplikacji Shopivo w Allegro Developer i test na sandboksie

## Faza 6 — domeny i infrastruktura chmurowa
- [ ] Domeny własne: rejestracja, weryfikacja DNS/własności, Cloudflare Custom Hostnames, SSL, status,
      domena główna, usuwanie, zadania w tle
- [ ] IaC (Terraform), konfiguracja produkcyjna, HTTPS/HSTS

## Faza 7 — marketing, analityka, AI
- [x] Promocje czasowe (różne rabaty na produkty, kalendarz okazji, grafiki), kody rabatowe, rabaty automatyczne, darmowa dostawa
- [x] Newsletter (zapis, eksport), polecanie produktów, przegląd sprzedaży (dowolny okres, porównanie, najlepiej sprzedające się)
- [ ] Wysyłka newslettera z panelu, porzucone koszyki
- [ ] GA4, GTM, Meta Pixel (z Consent Mode)
- [ ] AI: abstrakcja dostawcy, limity/koszty per dzierżawa, generowanie treści, tłumaczenia, asystent

## Faza 8 — utwardzanie i produkcja
- [ ] Testy E2E (Playwright): rejestracja → sklep → motyw → produkt → koszyk → zamówienie → subskrypcja → domena
- [ ] Testy obciążeniowe, optymalizacja zapytań, Core Web Vitals
- [ ] Monitoring, alerty, tracing, Sentry, runbooki, testy odtwarzania kopii
- [ ] RODO: eksport/usuwanie danych, retencja; zgłoszenia supportu; tryb serwisowy; ustawienia platformy
- [ ] Przegląd bezpieczeństwa, pentest zewnętrzny
