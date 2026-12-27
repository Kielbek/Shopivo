# Redis niedostępny

Redis trzyma tylko dane odtwarzalne — nie ma kopii zapasowych i nie jest częścią readiness.

## Objawy i wpływ

| Funkcja | Co się dzieje bez Redisa |
|---|---|
| Limity zapytań (logowanie, koszyk, zamówienia, formularze) | **fail-open**: limity nie działają, żądania przechodzą (log `WARN`). Ryzyko: brak ochrony przed zgadywaniem haseł i spamem — skróć przerwę. |
| Liczniki zużycia planów | pomiar jest pomijany (log `DEBUG`), limity planów liczone z bazy działają dalej. |
| Łączenie konta przewoźnika (OAuth) i Allegro | stan logowania OAuth jest w Redisie: rozpoczęte w tym czasie połączenia kończą się błędem — sprzedawca musi spróbować ponownie. |

Sesje panelu i sklepu, koszyki i zamówienia są w PostgreSQL — Redis ich nie dotyczy.

## Działaj

1. Sprawdź usługę Redis u dostawcy (status, pamięć, połączenia, TLS/certyfikat).
2. Po przywróceniu nic nie trzeba odtwarzać — limity i liczniki zaczynają się od zera.
3. Jeśli przerwa była dłuższa: przejrzyj dziennik logowań (nieudane logowania) pod kątem prób zgadywania haseł.
