# Testy E2E (Playwright)

Testy przechodzą przez prawdziwy panel i API na lokalnym stosie — bez atrap i bez zewnętrznych usług.

```bash
docker compose up -d postgres redis mailpit          # z katalogu głównego repozytorium
cd backend && SPRING_PROFILES_ACTIVE=dev ./mvnw spring-boot:run
cd frontend && npm run start:merchant                # panel na :4200
cd frontend && npm run e2e
```

- E-maile (potwierdzenie konta itp.) test czyta z Mailpit (`E2E_MAILPIT_URL`, domyślnie `http://localhost:8025`).
- Adres panelu: `E2E_PANEL_URL` (domyślnie `http://localhost:4200`).
- Każde uruchomienie zakłada nowe konto z unikalnym adresem `…@e2e.sklepo.test`, więc testy nie zależą od stanu bazy.
- Ślady (trace) są wyłączone; do debugowania: `npx playwright test --trace on`.
