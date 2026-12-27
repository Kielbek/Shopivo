# Testy E2E (Playwright)

Testy przechodzą przez prawdziwy panel i API na lokalnym stosie, bez zewnętrznych usług. Jedyna atrapa to Cloudflare for SaaS (domeny własne): `e2e/support/fake-cloudflare.mjs` na porcie 8788, uruchamiana przez Playwright.

```bash
docker compose up -d postgres redis mailpit          # z katalogu głównego repozytorium
cd backend && SPRING_PROFILES_ACTIVE=dev CLOUDFLARE_API_TOKEN=e2e-cloudflare-token CLOUDFLARE_ZONE_ID=e2e-zone \
  SHOPIVO_DOMAINS_CNAME_TARGET=sklepy.shopivo.localhost \
  ./mvnw spring-boot:run -Dspring-boot.run.arguments=--shopivo.domains.cloudflare.api-url=http://127.0.0.1:8788/client/v4
cd frontend && npm run start:merchant                # panel na :4200
cd frontend && npx ng build storefront && PORT=4000 npm run serve:ssr:storefront   # sklepy na <sklep>.shopivo.localhost:4000
cd frontend && npm run e2e
```

- E-maile (potwierdzenie konta itp.) test czyta z Mailpit (`E2E_MAILPIT_URL`, domyślnie `http://localhost:8025`).
- Adres panelu: `E2E_PANEL_URL` (domyślnie `http://localhost:4200`).
- Każde uruchomienie zakłada nowe konto z unikalnym adresem `…@e2e.sklepo.test`, więc testy nie zależą od stanu bazy.
- Sklep (SSR): `E2E_STOREFRONT_PORT` (domyślnie `4000`); Chromium sam kieruje `*.shopivo.localhost` na 127.0.0.1.
- `purchase.spec.ts` przechodzi cały zakup: sprzedawca (przez API: konto, dane, regulamin, produkt, kurier, przelew, publikacja) → klient w sklepie (katalog, produkt, koszyk, formularz zamówienia z walidacją zgody) → potwierdzenie z numerem i danymi do przelewu → e-maile do klienta i sprzedawcy → zamówienie w panelu i stan magazynu.
- W CI (`.github/workflows/ci.yml`, job `e2e`) cały stos startuje w kontenerze GitHub Actions; przy błędzie zrzuty ekranu i logi trafiają do artefaktu `e2e-results`.
- Ślady (trace) są wyłączone; do debugowania: `npx playwright test --trace on`.
- `subscription-domain.spec.ts`: sklep w okresie próbnym → wybór planu Business → płatność u symulowanego operatora (profil dev) i powrót z potwierdzeniem → dodanie domeny `www.<sklep>.test` z instrukcją CNAME → atrapa Cloudflare zgłasza gotowy DNS i certyfikat → „Sprawdź teraz” → domena aktywna → sklep otwiera się pod tą domeną (Chromium kieruje `*.test` na 127.0.0.1). Bez zmiennych domen w backendzie dodanie domeny jest wyłączone i test nie przejdzie.
