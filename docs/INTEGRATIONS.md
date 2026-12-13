# Integracje płatności i przewoźników

Zbudowane według oficjalnej dokumentacji (pobranej w trakcie prac):
- Stripe Connect — docs.stripe.com (connect/direct-charges, api/accounts/create, api/account_links/create, connect/webhooks, webhooks — weryfikacja podpisu),
- Furgonetka — specyfikacja OpenAPI „Furgonetka.pl API REST” (furgonetka.pl/api/rest) i furgonetka.pl/api/oauth,
- Apaczka — api-docs.apaczka.pl (Web API v2: podpis HMAC, semantyka błędów, cykl zamówienia, tracking, sandbox).

Wszystkie integracje są przetestowane na lokalnych zamiennikach API (`FakeStripe`, `FakeCouriers` w testach,
`StripeConnectIT`, `CourierAggregatorsIT`) — **przed produkcją trzeba je sprawdzić na prawdziwych sandboxach** z kluczami.

## Płatności — Stripe Connect (platforma Shopivo)
- Sklep = konto połączone (country PL, pełny panel Stripe; opłaty Stripe płaci sklep, ryzyko ujemnego salda — Stripe:
  domyślne `controller`). Wnioskowane możliwości: karty, transfers, BLIK, Przelewy24.
- Kreator: `POST /tenants/{t}/online-payments/stripe/connect` → link `account_onboarding` (powrót `…/integracje/stripe?stripe=powrot`,
  wygasły link `?stripe=odswiez` odnawia się sam). Status: `GET …/stripe`, `POST …/stripe/refresh`.
- Płatność: Checkout Session jako *direct charge* (nagłówek `Stripe-Account`), `client_reference_id` = id próby płatności;
  opcjonalna prowizja platformy `payment_intent_data[application_fee_amount]` (`SHOPIVO_STRIPE_APPLICATION_FEE_BPS`).
- Webhook platformy (zdarzenia kont połączonych): `POST /api/v1/webhooks/stripe-connect`, podpis `Stripe-Signature`
  (HMAC-SHA256 „t.payload”, tolerancja 5 min), sklep po polu `account`; `checkout.session.*` → opłacenie zamówienia
  (zgodność kwoty, idempotencja), `account.updated` → status konta.
- Konfiguracja serwera: `shopivo.stripe.secret-key`, `shopivo.stripe.connect-webhook-secret` (endpoint „Connected accounts”
  w panelu Stripe), opcjonalnie `shopivo.stripe.application-fee-bps`. Bez klucza karta Stripe w panelu jest nieaktywna.
  Sekret webhooka jest opcjonalny: bez niego (np. lokalnie) płatność potwierdza sprawdzenie sesji Checkout w Stripe
  (`GET /v1/checkout/sessions/{id}` na koncie sklepu, przy powrocie klienta, w koncie klienta i co 2 min).
- **Klucze w panelu administratora** (zalecane): Panel admina → Stripe. Administrator wkleja `sk_test_…`/`sk_live_…`
  (albo klucz ograniczony `rk_…`), serwer sprawdza go w Stripe (`GET /v1/account`), zapisuje zaszyfrowany (tabela
  `platform_stripe_settings`, V59) i pokazuje tylko skrót. Gdy adres API jest publiczny (https, nie localhost/IP prywatne),
  webhook Connect zakłada się sam przez `POST /v1/webhook_endpoints` (`connect=true`, zdarzenia `checkout.session.*`,
  `account.updated`), a jego sekret jest zapisywany zaszyfrowany; stary endpoint jest usuwany. Klucze z panelu mają
  pierwszeństwo przed zmiennymi środowiskowymi. Zmiana na inne konto Stripe lub inny tryb wymaga potwierdzenia i odłącza
  połączone sklepy (konta połączone należą do poprzedniego konta platformy). API: `GET/PUT/DELETE /api/v1/admin/stripe-connect`,
  `POST …/webhook` (zmiany tylko PLATFORM_ADMIN, wpis w dzienniku).
- Przelewy24 / PayU / Tpay — bez zmian: własne konto sprzedawcy i klucze (szyfrowane, tylko do zapisu).

## Przewoźnicy — agregatory
- **Furgonetka** (OAuth2 authorization code): `POST /tenants/{t}/carriers/furgonetka/connect` → logowanie w Furgonetce →
  `GET /api/v1/oauth/carriers/furgonetka/callback` (jednorazowy `state` w Redisie, 15 min) → tokeny szyfrowane; odświeżanie
  tokenu (jednorazowy refresh token) pod blokadą wiersza. Wymaga aplikacji OAuth Shopivo: `shopivo.furgonetka.client-id`,
  `shopivo.furgonetka.client-secret`; adres powrotu do zarejestrowania: `{public-api-url}/api/v1/oauth/carriers/furgonetka/callback`.
- **Apaczka**: App ID / App Secret sprzedawcy; każde żądanie podpisane (`app_id:route:request:expires`, HMAC-SHA256),
  sandbox `panel-sandbox.apaczka.pl` (bez trackingu — patrz dokumentacja Apaczki).
- Wybór kurierów: `GET/PUT /tenants/{t}/carriers/{id}/services` — zaznaczona usługa + rodzaj (kurier / punkt) + cena =
  gotowy sposób dostawy powiązany z `"{konto}:{usługa}"` (np. `apaczka:21`); odznaczone są wyłączane (zostają w historii).
- Przesyłka: nadawca = dane firmy z Ustawień; punkty odbioru z konta (Furgonetka `/points/map`, Apaczka `points/{TYP}/`);
  etykieta PDF; śledzenie (Furgonetka `/packages/{id}/tracking`, Apaczka `tracking/{list}/`).
- **InPost** bezpośrednio (ShipX) — bez zmian.

## Marketplace — Allegro bezpośrednio

- OAuth2 authorization code przez jedną aplikację Shopivo w Allegro Developer: `POST /tenants/{t}/integrations/allegro/connect`
  → logowanie na Allegro → `GET /api/v1/oauth/allegro/callback` (jednorazowy `state` w Redisie, 15 min) → tokeny szyfrowane
  (AES-GCM, aad = sklep), odświeżane automatycznie. Konfiguracja: `shopivo.allegro.client-id`, `shopivo.allegro.client-secret`,
  `shopivo.allegro.sandbox` (`allegrosandbox.pl`); adres powrotu do zarejestrowania: `{public-api-url}/api/v1/oauth/allegro/callback` (po nim panel wraca na `/sklep/{t}/integracje/allegro`).
  Bez kluczy integracja jest niedostępna, a panel mówi o tym wprost.
- Oferty: `POST /tenants/{t}/products/{id}/allegro` — wariant z EAN i stanem > 0 → `POST /sale/product-offers`
  (`productSet[].product` = EAN, `idType: GTIN`; cena brutto, stan, `external.id` = wariant). Dostawa, zwroty i reklamacje: domyślne ustawienia konta.
- Synchronizacja (`AllegroJobs`, co 15 min, `@SchedulerLock`): `PATCH /sale/product-offers/{id}` dla zmienionej ceny/stanu;
  `GET /order/events?type=READY_FOR_PROCESSING&from=…` (start od `/order/event-stats` przy połączeniu) → pozycje z ofert
  sklepu zmniejszają stan (każda pozycja raz, `allegro_order_lines`).
- **BaseLinker** (token sprzedawcy) — inne marketplace'y; opis w PROGRESS.md.

## Logowanie klientów przez Google (klucze sprzedawcy)

Sprzedawca w panelu (Ustawienia → Integracje → „Logowanie klientów przez Google”) wkleja identyfikator i tajny klucz
klienta OAuth z własnego projektu Google Cloud. Panel pokazuje instrukcję krok po kroku i adresy przekierowania
(`https://<domena sklepu>/api/v1/storefront/account/google/callback`, jeden na każdą aktywną domenę) do skopiowania.
Przycisk pojawia się w sklepie (logowanie i rejestracja, wszystkie szablony) dopiero po zapisaniu kluczy i włączeniu.
Endpoint tokenów: `shopivo.google.token-url` (domyślnie `https://oauth2.googleapis.com/token`). Bezpieczeństwo: SECURITY.md §5.
