# Planowane prace: tryb serwisowy

**Kiedy:** migracja, która nie jest wstecznie kompatybilna, aktualizacja głównej wersji PostgreSQL, przeniesienie bazy,
odtwarzanie danych — wszystko, przy czym zapisy w trakcie mogłyby się zgubić albo rozjechać.
Zwykłe wdrożenia (rolling, migracje expand → contract) **nie** wymagają trybu serwisowego.

## Co robi tryb serwisowy

- API odrzuca wszystkie zapisy (POST/PUT/PATCH/DELETE pod `/api/`) kodem **503 `MAINTENANCE`** z polskim komunikatem i nagłówkiem `Retry-After` (do planowanego końca, minimum 60 s).
- Działa dalej: odczyty (sklepy i panele się otwierają), panel administratora, logowanie, powiadomienia od operatorów płatności i przewoźników (`/api/v1/webhooks/**` — żadna płatność nie przepada) oraz licznik odwiedzin.
- Panel sprzedawcy i panel administratora pokazują pasek „Trwają prace serwisowe”, sklepy — pasek z komunikatem (przyciski „Do kasy” nieaktywne).
- Stan jest w bazie (`platform_maintenance`), każda instancja czyta go co najwyżej co 5 s, sklepy (SSR) co 15 s.
- Włączenie i wyłączenie trafia do dziennika zdarzeń.

## Procedura

1. **Dzień wcześniej (dla prac > 15 min):** poinformuj sprzedawców e-mailem/newsletterem platformy o oknie prac.
2. **Włącz:** panel administratora → Tryb serwisowy → włącz, komunikat (opcjonalnie, ≤ 300 znaków), planowany koniec → Zapisz.
   Bez panelu (np. panel admina niedostępny) — to samo przez API jako administrator platformy:
   `PUT /api/v1/admin/maintenance` z treścią `{"enabled": true, "message": "…", "until": "2027-01-10T23:30:00Z"}`.
3. **Odczekaj 15–20 s** (cache instancji i sklepów), sprawdź: `GET /api/v1/maintenance` → `"enabled": true`; dowolny zapis w panelu kończy się komunikatem o pracach.
4. **Odczekaj, aż skończą się trwające żądania** (~30 s), wykonaj prace.
5. **Sprawdź po pracach:** readiness zielony, `GET /api/v1/storefront/products` dla testowego sklepu zwraca 200, logowanie do panelu działa.
6. **Wyłącz** w panelu (albo `PUT` z `"enabled": false`). Komunikat i planowany koniec czyszczą się same.
7. Gdy prace się przeciągają — zmień planowany koniec (komunikaty i `Retry-After` pokażą nową godzinę).

## Uwagi

- Planowany koniec musi być w przyszłości i najwyżej 30 dni naprzód (`INVALID_UNTIL`).
- Gdy baza jest całkowicie niedostępna, tryb serwisowy też nie działa (jego stan jest w bazie): API odpowiada wtedy 503 `SERVICE_BUSY` ([overload.md](overload.md)). Na dłuższe przerwy bazy — strona serwisowa na poziomie Cloudflare.
