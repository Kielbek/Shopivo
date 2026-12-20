# Runbooki — Sklepo

Krótkie procedury na typowe sytuacje w produkcji. Każdy runbook: **objawy → sprawdź → działaj → po incydencie**.
Opisują to, co platforma naprawdę robi dziś (kod w repozytorium); konkretne polecenia chmury zależą od wybranego
dostawcy (`docs/DEPLOYMENT.md`, Q-01) i trzeba je dopisać przy pierwszym wdrożeniu.

| Sytuacja | Runbook |
|---|---|
| Planowane prace (migracja, aktualizacja bazy) | [maintenance.md](maintenance.md) |
| Wolno, błędy 503/5xx, przeciążenie | [overload.md](overload.md) |
| Utrata danych, odtworzenie bazy | [restore.md](restore.md) |
| Płatności nie zmieniają statusu (powiadomienia operatorów) | [payments-webhooks.md](payments-webhooks.md) |
| E-maile nie dochodzą | [email.md](email.md) |
| Domena własna sklepu nie działa | [custom-domains.md](custom-domains.md) |
| Wyciek lub rotacja sekretów i kluczy szyfrowania | [secrets-rotation.md](secrets-rotation.md) |
| Redis niedostępny | [redis.md](redis.md) |

Alerty Prometheusa (`monitoring/prometheus/alerts.yml`) mają w adnotacji `runbook` ścieżkę do właściwego pliku z tej listy.

## Pierwsze 10 minut każdego incydentu

1. **Oceń zasięg.** Jeden sklep czy wszystkie? Sklepy (SSR), panel, API czy płatności? Sprawdź dashboard (RPS, p95, 5xx, pula połączeń — `docs/DEPLOYMENT.md` §7) i Sentry, jeśli jest włączony.
2. **Zapisz czas startu** i co widać (zrzuty wykresów, przykładowe identyfikatory żądań). W logach nie ma danych osobowych — nie dopisuj ich też do notatek z incydentu.
3. **Zatrzymaj szkody, zanim zaczniesz szukać przyczyny:**
   - zła wersja po wdrożeniu → wycofaj do poprzedniego obrazu (migracje są wstecznie kompatybilne — `DEPLOYMENT.md` §5);
   - ryzyko niespójnych danych (np. awaria bazy w trakcie) → włącz tryb serwisowy ([maintenance.md](maintenance.md)): sklepy i panele dalej się otwierają, ale zapisy są wstrzymane;
   - przeciążenie → [overload.md](overload.md).
4. **Komunikat dla sprzedawców:** komunikat w trybie serwisowym widzą w panelu i klienci w sklepach. Nie podawaj przyczyny, której nie znasz; podaj planowany czas, jeśli go znasz.
5. **Po incydencie:** krótka notatka (co, kiedy, wpływ, przyczyna, co zmieniamy), poprawka runbooka, jeśli czegoś w nim brakowało.

## Gdzie co jest

- Zdrowie: `GET :8081/actuator/health/liveness` i `…/readiness` (readiness = baza; Redis celowo poza readiness).
- Metryki: `GET :8081/actuator/prometheus` (m.in. `http_server_requests_seconds`, `hikaricp_connections_active`, `hikaricp_connections_pending`).
- Dziennik zdarzeń platformy: panel administratora → Dziennik zdarzeń (m.in. włączenie trybu serwisowego, zmiany operatorów płatności).
- Zadania cykliczne działają na jednej instancji naraz (ShedLock, tabela `shedlock`); stan blokad: `SELECT * FROM shedlock;`.
