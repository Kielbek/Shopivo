# Shopivo — wdrożenie i środowiska

## 1. Środowisko lokalne

Wymagania: Java 21+, Maven 3.9+, Node 22.22+ (lub 24.15+), Docker.

```bash
docker compose up -d            # PostgreSQL 17, Redis 7, Mailpit (SMTP + UI http://localhost:8025), MinIO (S3)
cd backend && ./mvnw spring-boot:run -Dspring-boot.run.profiles=dev   # http://localhost:8080
cd frontend && npm ci && npm run start:merchant                       # http://localhost:4200 (proxy /api → 8080)
cd frontend && npm run start:admin                                    # http://localhost:4300
```

Profil `dev` ładuje dane deweloperskie (`db/dev-seed`): administrator `admin@shopivo.local` (hasło w
`application-dev.yml`, tylko lokalnie). Dane seed **nigdy** nie są ładowane w produkcji (osobna lokalizacja Flyway
włączana tylko profilem `dev`).

Baza lokalna: skrypt `docker/postgres/init/01-roles.sql` tworzy role `shopivo_owner` (Flyway) i `shopivo_app`
(aplikacja, podlega RLS).

Rozszerzenia Postgresa tworzone przez migracje: `citext` i `pg_trgm` (indeksy trigramowe do wyszukiwania zamówień w panelu).
Oba są „trusted” od PostgreSQL 13, więc tworzy je właściciel bazy (`shopivo_owner`) bez uprawnień superużytkownika.
Muszą jednak być dostępne na serwerze. Cloud SQL, RDS i Azure Flexible Server mają je w standardzie; w Azure trzeba je dopisać do parametru `azure.extensions`.

## 2. Zmienne środowiskowe backendu

| Zmienna | Wymagana | Opis |
|---|---|---|
| `SPRING_PROFILES_ACTIVE` | tak | `prod` / `staging` / `dev` |
| `SHOPIVO_DB_URL` | tak | `jdbc:postgresql://host:5432/shopivo?sslmode=require` |
| `SHOPIVO_DB_APP_USER` / `SHOPIVO_DB_APP_PASSWORD` | tak | rola aplikacji (bez BYPASSRLS) |
| `SHOPIVO_DB_MIGRATION_USER` / `SHOPIVO_DB_MIGRATION_PASSWORD` | tak | właściciel schematu (Flyway) |
| `SHOPIVO_REDIS_URL` | tak | `rediss://…` |
| `SHOPIVO_ENCRYPTION_KEYS` | tak | `1:<base64 32B>,2:<base64 32B>` |
| `SHOPIVO_ENCRYPTION_ACTIVE_KEY` | tak | np. `2` |
| `SHOPIVO_PLATFORM_DOMAIN` | tak | np. `shopivo.pl` |
| `SHOPIVO_APP_URL` | tak | URL panelu sprzedawcy (linki w e-mailach) |
| `SHOPIVO_ADMIN_URL` | tak | URL panelu administratora |
| `SHOPIVO_COOKIE_SECURE` | tak | `true` w każdym środowisku z HTTPS |
| `SHOPIVO_MAIL_HOST/PORT/USERNAME/PASSWORD` | tak | SMTP (np. Amazon SES, Postmark, Mailgun) |
| `SHOPIVO_MAIL_FROM` | tak | `Shopivo <no-reply@shopivo.pl>` (SPF/DKIM/DMARC skonfigurowane!) |
| `SHOPIVO_TRUSTED_PROXIES` | tak | regex adresów zaufanych proxy (load balancer, serwer SSR storefrontu) — tylko od nich honorowane są `X-Forwarded-For/Proto/Host`. **Uwaga:** LB/Cloudflare musi nadpisywać (nie przepuszczać) `X-Forwarded-Host` od klienta |
| `SHOPIVO_FLYWAY_ENABLED` | tak | `false` w podach aplikacji, `true` tylko w jobie migracji (patrz §5) |
| `SHOPIVO_STOREFRONT_CACHE_ENABLED` | nie | domyślnie `true` — cache publicznych odpowiedzi API sklepu (30 s, unieważniany wersją sklepu) i raportów Przeglądu w panelu (unieważniany wersją sprzedaży) w Redisie. Każda instancja trzyma 1 dodatkowe połączenie z bazą poza pulą (`LISTEN store_changed` i `sales_changed`, dane logowania aplikacji). Wymaga bezpośredniego połączenia z Postgresem albo PgBouncera w trybie sesji — w trybie transakcji `LISTEN` nie działa |
| `SHOPIVO_DB_POOL_SIZE` | nie | domyślnie `20` — pula połączeń z bazą na instancję (suma instancji < `max_connections`) |
| `SHOPIVO_ASYNC_WORKERS` | nie | domyślnie `8` — ile zadań w tle (e-maile, faktury, integracje) działa naraz; wyraźnie mniej niż pula połączeń |
| `SHOPIVO_EVENTS_STALE_AFTER` | nie | domyślnie `PT1H` — po tym czasie zdarzenie „w trakcie” (np. przerwane wdrożeniem) wraca do ponowień |
| `SHOPIVO_REQUIRE_STAFF_MFA` | nie | domyślnie `true` — administratorzy platformy muszą mieć MFA |
| `SHOPIVO_LOG_FORMAT` | nie | `ecs` / `logstash` — logi JSON z `traceId`, `userId`, `tenantId` (MDC) |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | nie | logowanie Google do panelu z profilem `google`; zwykle zamiast tego klucze wpisuje się w panelu admina (Logowanie przez Google), które mają pierwszeństwo |
| `SHOPIVO_STORAGE_TYPE` | tak (Faza 4) | `s3` w produkcji (`local` — tylko dev/test, w `prod`/`staging` aplikacja nie wystartuje) |
| `SHOPIVO_S3_ENDPOINT` / `SHOPIVO_S3_REGION` / `SHOPIVO_S3_BUCKET` | tak (Faza 4) | np. R2: `https://<konto>.r2.cloudflarestorage.com`, region `auto`; pusty endpoint = AWS S3 |
| `SHOPIVO_S3_ACCESS_KEY` / `SHOPIVO_S3_SECRET_KEY` | tak (Faza 4) | klucze z uprawnieniem tylko do tego bucketu (Put/Get/Delete) |
| `SHOPIVO_S3_PATH_STYLE` | nie | `true` dla MinIO |
| `SHOPIVO_STORAGE_LOCAL_DIR` | nie | katalog plików w trybie `local` |
| `SHOPIVO_MEDIA_MAX_CONCURRENT_PROCESSING` | nie | równoległe dekodowania zdjęć na instancję (domyślnie 2; każde do ~320 MB sterty — dobierz do `-Xmx`, min. 1 GB przy 2) |
| `SHOPIVO_CAPTCHA_PROVIDER` | tak (prod) | `turnstile` — w profilach `prod`/`staging` aplikacja nie wystartuje bez CAPTCHA |
| `SHOPIVO_CAPTCHA_SITE_KEY` / `SHOPIVO_CAPTCHA_SECRET_KEY` | tak (prod) | klucze widgetu Cloudflare Turnstile; w ustawieniach widgetu dodaj domenę platformy (obejmuje subdomeny sklepów) — domeny własne sklepów wymagają dopisania lub planu Enterprise |
| `SHOPIVO_PANEL_ORIGIN` | tak (witryna SSR) | adres(y) panelu sprzedawcy, np. `https://panel.shopivo.pl` (po przecinku) — tylko te strony mogą osadzać **podgląd** sklepu (`?podglad=`) w ramce; strony publiczne pozostają `frame-ancestors 'self'`. Lokalnie można pominąć: dla sklepów na `*.localhost` podgląd mogą osadzać `http://localhost:4200` i `http://127.0.0.1:4200` |
| `SHOPIVO_PLATFORM_DOMAIN` | tak (witryna SSR) | ta sama domena co w backendzie, np. `sklepo.pl` — pod nią (i `www.`) witryna SSR pokazuje stronę główną Sklepo (landing); subdomeny sklepów i domeny własne nigdy jej nie dostają. Lokalnie domyślnie `shopivo.localhost` (oraz `localhost`). Ta sama strona jest też pod `/` panelu (dla niezalogowanych) |
| `SHOPIVO_PANEL_URL` | zalecane (witryna SSR) | adres panelu, do którego prowadzą „Załóż sklep” i „Zaloguj się” na landingu, np. `https://panel.sklepo.pl`; bez niego pierwszy adres z `SHOPIVO_PANEL_ORIGIN`, lokalnie `http://localhost:4200` |
| `SHOPIVO_STOREFRONT_URL_TEMPLATE` | nie | publiczny adres witryny, domyślnie `https://{host}` (sitemap, robots, link „Otwórz sklep”, podgląd); lokalnie `http://{host}:4000` |
| `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ZONE_ID` | do domen własnych | Cloudflare for SaaS: token z uprawnieniem „SSL and Certificates: Edit” dla strefy platformy i jej Zone ID. Bez nich panel pokazuje, że domeny własne nie są włączone. W strefie trzeba ustawić **fallback origin** (np. rekord `customers.<domena>` → serwer witryny SSR, proxy włączone) |
| `SHOPIVO_DOMAINS_CNAME_TARGET` | nie | adres, na który sprzedawcy ustawiają CNAME; domyślnie `customers.<SHOPIVO_PLATFORM_DOMAIN>` (musi wskazywać fallback origin) |
| `SHOPIVO_DOMAINS_CHECK_CRON` | nie | jak często backend pyta Cloudflare o domeny czekające na DNS/certyfikat (domyślnie co 2 min; aktywne co ~6 h) |
| `SHOPIVO_NEWSLETTER_BATCH_SIZE`, `SHOPIVO_NEWSLETTER_SEND_INTERVAL` | nie | wysyłka kampanii e-mail partiami: liczba wiadomości na przebieg (domyślnie 200) i odstęp (domyślnie `PT30S`). Dobierz do limitu dostawcy SMTP; nadawca musi mieć SPF, DKIM i DMARC |
| `SHOPIVO_CART_RECOVERY_CRON` | nie | jak często szukamy porzuconych koszyków do przypomnienia (domyślnie co 10 min; przypomnienia włącza każdy sklep osobno) |
| `SHOPIVO_PUSH_VAPID_PUBLIC_KEY`, `SHOPIVO_PUSH_VAPID_PRIVATE_KEY` | do powiadomień push | para kluczy VAPID (base64url), wygenerowana raz, np. `npx web-push generate-vapid-keys`; klucz prywatny trzymaj w menedżerze sekretów, nigdy w repozytorium. Zmiana pary unieważnia włączone powiadomienia (użytkownicy włączają je ponownie). Bez kluczy panel pokazuje, że powiadomienia push nie są uruchomione |
| `SHOPIVO_PUSH_SUBJECT` | nie | kontakt dla usług push (`mailto:…` albo `https://…`), domyślnie `SHOPIVO_APP_URL` |
| `SHOPIVO_PUSH_ALLOWED_HOSTS` | nie | usługi push, do których backend może wysyłać (domyślnie FCM, Mozilla, Apple, Windows; `*.domena` dopuszcza subdomeny). Inne adresy subskrypcji są odrzucane |
| `shopivo.webhooks.allow-internal-targets` | nie (tylko `dev`/testy) | webhooki sprzedawców na adresy lokalne i `http://`. Domyślnie `false`: tylko publiczne adresy HTTPS (ochrona przed SSRF). **Nigdy nie włączać w produkcji** |
| `shopivo.exchange-rates.nbp-url` | nie | adres API NBP do pobierania kursów walut (domyślnie `https://api.nbp.pl/api`). Pusty wyłącza pobieranie. Serwer musi mieć dostęp do `api.nbp.pl` |
| `shopivo.exchange-rates.cron` | nie | kiedy pobierać kursy NBP (domyślnie `0 20 12,16 * * MON-FRI`, czas warszawski) |
| `SHOPIVO_PUBLIC_API_URL` | tak (Faza 2) | publiczny adres API widziany przez operatorów płatności (adres powiadomień `…/api/v1/webhooks/billing/<operator>`); domyślnie `SHOPIVO_APP_URL` |
| `SHOPIVO_OPERATOR_NAME`, `SHOPIVO_OPERATOR_ADDRESS`, `SHOPIVO_OPERATOR_TAX_ID`, `SHOPIVO_OPERATOR_REGISTRY`, `SHOPIVO_OPERATOR_EMAIL` | tak (prod) | dane firmy prowadzącej platformę w Regulaminie, Polityce prywatności, Polityce cookies i Umowie powierzenia (`/regulamin`, `/polityka-prywatnosci`, `/cookies`, `/umowa-powierzenia`; publicznie `GET /api/v1/legal/operator`). `REGISTRY` np. `KRS 0000000000, REGON 000000000`. Brakująca wartość jest na stronie wyróżniona jako „Uzupełnij: …”, a dokument oznaczony jako wersja robocza — nic nie jest zmyślane |
| `SHOPIVO_OPERATOR_HOSTING_PROVIDER`, `SHOPIVO_OPERATOR_MAIL_PROVIDER` | tak (prod) | dalsi podmioci przetwarzający wymienieni w Polityce prywatności i Umowie powierzenia: nazwa dostawcy infrastruktury i poczty e-mail z lokalizacją danych, np. `Google Cloud EMEA Ltd. — region europe-central2 (Warszawa)` |
| `SHOPIVO_TRIAL_PLAN` | nie | kod planu okresu próbnego (domyślnie `BUSINESS`) |
| `SHOPIVO_COST_*` | nie | model kosztów do raportu rentowności (grosze): `BASE_MINOR`, `PER_MILLION_REQUESTS_MINOR`, `PER_ORDER_MINOR`, `PER_GB_MINOR` |

Poświadczenia przewoźników (InPost ShipX) wpisuje sprzedawca w panelu (Ustawienia → Integracje → InPost); są szyfrowane tym
samym kluczem. Adresy API InPost można nadpisać (`shopivo.shipping.inpost.api-url`, `sandbox-api-url`, `points-url`,
`sandbox-points-url`; domyślnie produkcyjne i sandboxowe adresy ShipX / Points). Wychodzący ruch do
`api-shipx-pl.easypack24.net` i `api-pl-points.easypack24.net` (oraz `sandbox-…`) musi być dozwolony. Symulator
przewoźnika (`shopivo.shipping.fake-carrier.enabled`) — tylko lokalnie/w testach; w `prod`/`staging` blokuje start.

Poświadczenia operatorów płatności (Przelewy24 / PayU / Tpay) **nie są** zmiennymi środowiskowymi — administrator
wpisuje je w panelu (Rozliczenia → Operatorzy płatności); są szyfrowane kluczem `SHOPIVO_ENCRYPTION_KEYS`.
Symulator płatności (`shopivo.payments.fake-gateway.enabled`) działa tylko lokalnie/w testach; aplikacja odmawia
startu, jeśli jest włączony w profilu `prod`/`production`/`staging`.
| `SENTRY_DSN` | nie | śledzenie błędów |
| `BILLING_FAKTUROWNIA_DOMAIN`, `BILLING_FAKTUROWNIA_TOKEN` | nie | faktury VAT za abonament (§ 6b) |

## 3. Architektura docelowa (agnostyczna względem chmury)

| Komponent | Usługa zarządzana (przykłady) | Uwagi |
|---|---|---|
| Backend | Cloud Run / ECS Fargate / Azure Container Apps / DO App Platform | ≥ 2 repliki, readiness `/actuator/health/readiness` |
| Storefront SSR | jw. (kontener Node) | ≥ 2 repliki, autoskalowanie po CPU/RPS |
| Panele SPA | Cloudflare Pages / bucket + CDN | statyczne pliki; `/api` kierowane do backendu regułą Cloudflare/LB |
| PostgreSQL | Cloud SQL / RDS / Azure Flexible Server | HA, PITR, szyfrowanie, prywatna sieć |
| Redis | Memorystore / ElastiCache / Upstash | TLS |
| Pliki | Cloudflare R2 / S3 / GCS | prywatny bucket + CDN |
| DNS/CDN/WAF/SSL | Cloudflare | Cloudflare for SaaS dla domen własnych |
| E-mail | SES / Postmark / Mailgun | SPF, DKIM, DMARC dla domeny nadawczej |

Rekomendacja startowa (do potwierdzenia — Q-01): GCP `europe-central2` (Warszawa) — Cloud Run + Cloud SQL +
Memorystore, pliki w Cloudflare R2 (brak opłat za transfer).

## 4. Konfiguracja Cloudflare (Faza 6 — wymagana ręcznie raz)
1. Strefa `shopivo.pl` w Cloudflare.
2. Rekordy: `app`, `admin` → panele; `api` (opcjonalnie); `*` (wildcard) → origin storefrontu (proxied).
3. Cloudflare for SaaS: fallback origin `customers.shopivo.pl` → storefront; token API z uprawnieniem
   `SSL and Certificates: Edit` + `Custom Hostnames`.
4. Sprzedawca z domeną własną ustawia `CNAME www.mojsklep.pl → customers.shopivo.pl` (i dla apex — ALIAS/CNAME
   flattening u swojego dostawcy lub przekierowanie apex→www). Bez tej konfiguracji domena nie zadziała —
   panel pokazuje dokładne instrukcje i status weryfikacji.

## 5. CI/CD (GitHub Actions)
- `ci.yml`: backend `mvn verify` (testy jednostkowe + integracyjne z Testcontainers), frontend `lint`, `test`,
  `build` dla wszystkich aplikacji; skan sekretów.
- `deploy.yml` (Faza 8): budowa obrazów → rejestr → migracje Flyway (osobny job z rolą właściciela) →
  wdrożenie backendu (rolling) → storefront → panele. Środowiska `staging` (auto z `main`) i `production`
  (ręczna akceptacja).

**Migracje jako osobny job** (ten sam obraz backendu): `SHOPIVO_FLYWAY_ENABLED=true` + poświadczenia właściciela
schematu, a pody aplikacji mają `SHOPIVO_FLYWAY_ENABLED=false` i **nie dostają** `SHOPIVO_DB_MIGRATION_*` —
skompromitowana aplikacja nie może wtedy zmienić schematu ani wyłączyć RLS.

Obrazy: `docker/backend.Dockerfile`, `docker/storefront.Dockerfile` (Node SSR, wymaga `SHOPIVO_API_URL`),
`docker/spa.Dockerfile --build-arg APP=merchant-dashboard|platform-admin` (nginx + nagłówki bezpieczeństwa).

Sondy: liveness `GET :8081/actuator/health/liveness`, readiness `GET :8081/actuator/health/readiness`
(baza danych; Redis celowo poza readiness — limiter działa w trybie fail-open).

Migracje muszą być wstecznie kompatybilne z poprzednią wersją aplikacji (expand → migrate → contract),
ponieważ wdrożenie rolling uruchamia obie wersje jednocześnie.

## 6. Kopie zapasowe i odtwarzanie
- PITR bazy (retencja 7–35 dni) + codzienny snapshot; kopie w innym regionie UE.
- Bucket plików: wersjonowanie obiektów + reguły cyklu życia.
- Redis: dane odtwarzalne (cache/limity, wersje sklepów `sf:ver:*`, `sf:sales:*`) — bez kopii. Po utracie Redisa cache startuje od zera, a wersje od 0 — nie da się dostać starej odpowiedzi, bo jej klucz też zniknął.
- Test odtworzenia: kwartalnie, procedura w `docs/runbooks/restore.md`.

## 6a. Opisy produktów z AI (opcjonalnie)
- `ANTHROPIC_API_KEY` — klucz Claude API (konto platformy w Claude Console). Puste = funkcja wyłączona, przycisk w panelu się nie pokazuje.
- `SHOPIVO_AI_MODEL` — domyślnie `claude-opus-5-5`. Koszt ponosi operator platformy; limit 30 opisów na sklep na godzinę.
- Wysyłane są tylko dane produktu, które sprzedawca widzi w oknie (nazwa, kategoria, marka, cechy, uwagi) — bez danych klientów ani konta. Warto wpisać Anthropic jako podmiot przetwarzający w polityce prywatności platformy.

## 6b. Faktury VAT za abonament (opcjonalnie)
- `BILLING_FAKTUROWNIA_DOMAIN` — nazwa konta Fakturowni operatora platformy (część przed `.fakturownia.pl`).
- `BILLING_FAKTUROWNIA_TOKEN` — token API tego konta (Ustawienia → Ustawienia konta → Integracja → Kod autoryzacyjny API). Sekret: tylko w menedżerze sekretów, nigdy w repozytorium.
- Puste = faktury nie są wystawiane (historia płatności w panelu ma dopisek „nie jest fakturą VAT”).
- Po opłaceniu płatności za abonament backend wystawia fakturę (status „opłacona”) z tego konta: dane sprzedawcy, numeracja i wysyłka do KSeF pochodzą z ustawień konta w Fakturowni — trzeba je tam uzupełnić i włączyć KSeF. Nabywca to „Dane firmy” sklepu (nazwa, NIP, adres). Identyfikator płatności jest `oid` z `oid_unique`, więc Fakturownia sama blokuje duplikat.
- Nieudane próby są ponawiane co 30 min (do 5 razy); faktura odrzucona przez Fakturownię (422) nie jest ponawiana — powód jest w tabeli `subscription_invoices.error`.
- Przed startem: sprawdzić na koncie testowym, czy wystawiona faktura ma poprawne dane i stawkę VAT (domyślnie 23 %).

## 7. Monitoring
Actuator + Prometheus (`/actuator/prometheus` na porcie zarządzania, niedostępnym z internetu), dashboardy: RPS,
odsetek wolnych żądań, błędy 5xx, pula połączeń, kolejka zdarzeń, nieudane webhooki.

**Alerty:** reguły, testy i przykładowa konfiguracja w `monitoring/` (opis w `monitoring/README.md`): dostępność
backendu i stron z zewnątrz (blackbox), 5xx > 1%, wolne żądania, brak połączeń z bazą, zaległe e-maile i zadania
w tle, webhooki abonamentów, domeny własne, certyfikaty, tryb serwisowy pozostawiony na dłużej. Każdy alert
wskazuje runbook w `docs/runbooks/`. Trasowanie w Alertmanagerze (dyżur / kanał zespołu) ustawia się przy wdrożeniu.

**Raportowanie błędów (Sentry lub zgodny GlitchTip, opcjonalnie):** backend ma SDK Sentry, nieaktywne bez DSN.
- `SENTRY_DSN` — adres projektu; puste = nic nie jest wysyłane.
- `SENTRY_ENVIRONMENT` (domyślnie `production`), `SENTRY_RELEASE` (np. hash commita), `SENTRY_TRACES_SAMPLE_RATE` (domyślnie `0.0` — bez śledzenia wydajności).
- Wysyłane są błędy z logów na poziomie ERROR (np. nieobsłużone wyjątki = odpowiedzi 500); błędy biznesowe 4xx nie.
- Bez danych osobowych: `send-default-pii: false`, a `SentryConfiguration` dodatkowo usuwa z raportu nagłówki, ciasteczka, treść żądania, parametry zapytania (tokeny), użytkownika i nazwę serwera — zostaje metoda i ścieżka.
- Panel i witryna nie wysyłają błędów przeglądarki (wymagałoby to zmian CSP i zgody); w razie potrzeby osobny projekt.

## 8. Runbooki i testy obciążeniowe
- Procedury awaryjne: `docs/runbooks/README.md` (pierwsze 10 minut, przeciążenie, odtwarzanie, płatności, e-maile, domeny, sekrety, Redis, tryb serwisowy).
- Testy obciążeniowe: `loadtest/README.md` (k6). Tylko na stagingu, nigdy na produkcji.
- Przy przeciążeniu puli połączeń backend zwraca 503 `SERVICE_BUSY` z `Retry-After`; rozmiar puli: `SHOPIVO_DB_POOL_SIZE` (domyślnie 20) — zwiększać razem z `max_connections` bazy.
