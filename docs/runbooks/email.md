# E-maile nie dochodzą

Wysyłka przez SMTP dostawcy (`SHOPIVO_MAIL_HOST/PORT/USERNAME/PASSWORD`, nadawca `SHOPIVO_MAIL_FROM`).

## Jak są wysyłane

- E-maile konta (potwierdzenie adresu, reset hasła) i zamówień (potwierdzenie, wysyłka, anulowanie, zwroty) są wysyłane w tle po zapisaniu zmiany.
- **Ograniczenie:** e-maile zamówień nie mają kolejki z ponowieniami — gdy SMTP odrzuci wiadomość, jest tylko wpis w logu backendu, a wiadomość przepada. Zamówienie jest zapisane poprawnie, sprzedawca widzi je w panelu.
- Kampanie newslettera i przypomnienia o koszykach wysyłają zadania cykliczne (ShedLock) — mają własne statusy w panelu sprzedawcy.

## Sprawdź

1. Panel dostawcy e-mail: odrzucenia, odbicia (bounce), zgłoszenia spamu, limity wysyłki, zawieszenie konta.
2. DNS domeny nadawczej: SPF, DKIM, DMARC zgodne z dostawcą (`docs/DEPLOYMENT.md` §3).
3. Logi backendu: błędy `Mail`/`SMTP` (adresy odbiorców nie są logowane).
4. Czy problem dotyczy jednej skrzynki (np. filtr antyspamowy odbiorcy) czy wszystkich.

## Działaj

- Błędne dane SMTP / zawieszone konto → popraw sekret w menedżerze sekretów, wdroż (rolling).
- Utracone potwierdzenia zamówień z okresu awarii → ustal okres z logów, poinformuj sprzedawców, których to dotyczy (lista zamówień z tego okresu w bazie), żeby skontaktowali się z klientami.
- Na stałe: kolejka e-maili z ponowieniami jest na liście otwartych zadań (`docs/IMPLEMENTATION_ROADMAP.md`).
