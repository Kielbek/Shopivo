# Testy E2E (Playwright)

Testy przechodzą przez prawdziwy panel i API na lokalnym stosie — bez atrap i bez zewnętrznych usług.

```bash
docker compose up -d postgres redis mailpit          # z katalogu głównego repozytorium
cd backend && SPRING_PROFILES_ACTIVE=dev ./mvnw spring-boot:run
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
