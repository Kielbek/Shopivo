# Wolno, błędy 503/5xx, przeciążenie

## Jak platforma zachowuje się pod przeciążeniem (pomiar)

Test obciążeniowy (`loadtest/`, profil `stress`, 2026-12-20, wszystko na jednej maszynie 4 vCPU / 15 GB razem z k6):
najpierw kończą się **połączenia z bazą** — pula Hikari (`SHOPIVO_DB_POOL_SIZE`, domyślnie 20) jest zajęta, kolejne
żądania czekają do 5 s i dostają **503 `SERVICE_BUSY`** z `Retry-After: 5` (w logu jedno ostrzeżenie co 10 s
z liczbą takich odpowiedzi). Serwer sklepu (SSR) czeka na API do 8 s, potem pokazuje stronę błędu.

Zadania w tle (e-maile, faktury, integracje) działają najwyżej po `SHOPIVO_ASYNC_WORKERS` (8) naraz, więc nawet
zaległa kolejka po awarii SMTP nie zajmie całej puli — reszta czeka w kolejce w pamięci, a zdarzenia i tak są w bazie.

## Objawy

- wzrost p95 i 503 na wykresach, `hikaricp_connections_pending` > 0 przez dłużej niż chwilę;
- w logach: `No database connection available (N requests answered 503 …)`;
- w logach SSR: `Storefront API … aborted due to timeout`.

## Sprawdź

1. **Skąd ruch?** Jeden sklep (promocja, newsletter, wykop) czy cała platforma; boty (Cloudflare → Security → Events).
2. **Baza:** CPU, liczba połączeń, najwolniejsze zapytania (`pg_stat_statements`, `pg_stat_activity` — długie transakcje, blokady).
3. **Instancje backendu i SSR:** CPU, pamięć, restarty, liczba replik.
4. **Po wdrożeniu?** Jeśli problem zaczął się po nowej wersji — wycofaj ją, zanim zaczniesz szukać dalej.

## Działaj (od najszybszego)

1. **Boty / atak** → reguły WAF i rate limiting w Cloudflare dla ścieżek sklepu; API ma własne limity na adres (fail-open bez Redisa — [redis.md](redis.md)).
2. **Za mało instancji** → zwiększ liczbę replik backendu i SSR (autoskalowanie po CPU/RPS — `DEPLOYMENT.md` §3).
3. **Pula połączeń** → zanim podniesiesz `SHOPIVO_DB_POOL_SIZE`, policz: `repliki × pula + migracje + zapas ≤ max_connections` bazy. Większa pula pomaga tylko, gdy baza ma wolne CPU; przy obciążonej bazie wydłuża kolejki.
4. **Wolne zapytanie** → indeks lub poprawka w kodzie (osobne wdrożenie); doraźnie można zatrzymać zadanie cykliczne, które je wykonuje (ShedLock — usuń/wydłuż blokadę tylko świadomie).
5. **Długotrwała awaria bazy** → [maintenance.md](maintenance.md) nie pomoże (stan trybu serwisowego jest w bazie); strona serwisowa w Cloudflare.

## Po incydencie

Powtórz test obciążeniowy na stagingu z profilem odpowiadającym ruchowi z incydentu i zapisz wynik w `docs/PROGRESS.md`.
