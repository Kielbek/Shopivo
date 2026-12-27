# E-maile nie dochodzą

Wysyłka przez SMTP dostawcy (`SHOPIVO_MAIL_HOST/PORT/USERNAME/PASSWORD`, nadawca `SHOPIVO_MAIL_FROM`).

## Jak są wysyłane

- E-maile konta, zamówień (potwierdzenie, powiadomienie sprzedawcy, wysyłka, anulowanie, zwroty), opinii i wiadomości ze sklepu wysyłają listenery zdarzeń po zapisaniu zmiany, w tle (najwyżej `SHOPIVO_ASYNC_WORKERS` naraz, domyślnie 8).
- **Kolejka z ponowieniami:** każde zdarzenie jest zapisane w tabeli `event_publication` w tej samej transakcji co zmiana. Gdy SMTP odrzuci wiadomość, wpis zostaje niezakończony i jest ponawiany: po 5 min, potem z rosnącą przerwą (10, 20, 40 min … do 6 h), najwyżej 10 razy. Przy restarcie backendu zaległe wpisy są wysyłane od razu.
- Każdy e-mail ma osobny wpis (np. potwierdzenie dla klienta i powiadomienie dla sprzedawcy), więc ponowienie nie dubluje tego, co już wyszło.
- Wpis zawieszony „w trakcie” (awaria lub wdrożenie w czasie wysyłki) po `SHOPIVO_EVENTS_STALE_AFTER` (1 h) jest oznaczany jako nieudany i wraca do ponowień.
- Po 10 nieudanych próbach wpis zostaje w tabeli, ale nie jest już ponawiany; raz dziennie log ERROR „event publication(s) failed 10 times”.
- Bez kolejki: zaproszenia do opinii wysyłane z opóźnieniem (zadanie cykliczne — nieudane jest tylko logowane) oraz formularz kontaktowy platformy (wiadomość i tak jest w panelu admina).
- Kampanie newslettera i przypomnienia o koszykach wysyłają zadania cykliczne (ShedLock) — mają własne statusy w panelu sprzedawcy.

## Sprawdź

1. Panel dostawcy e-mail: odrzucenia, odbicia (bounce), zgłoszenia spamu, limity wysyłki, zawieszenie konta.
2. DNS domeny nadawczej: SPF, DKIM, DMARC zgodne z dostawcą (`docs/DEPLOYMENT.md` §3).
3. Logi backendu: błędy `Mail`/`SMTP` (adresy odbiorców nie są logowane).
4. Czy problem dotyczy jednej skrzynki (np. filtr antyspamowy odbiorcy) czy wszystkich.

## Działaj

- Błędne dane SMTP / zawieszone konto → popraw sekret w menedżerze sekretów, wdroż (rolling). Zaległe e-maile wyjdą przy starcie nowych instancji i w kolejnych ponowieniach — nic nie trzeba wysyłać ręcznie.
- Stan kolejki: `select status, completion_attempts, count(*) from event_publication where completion_date is null group by 1, 2;`
- Awaria dłuższa niż ok. 1,5 doby (10 prób) → wpisy z `completion_attempts >= 10` nie zostaną wysłane same. Po naprawie SMTP wyzeruj licznik, a ponowienie podejmie je w ciągu kilku minut:
  `update event_publication set completion_attempts = 0 where completion_date is null and completion_attempts >= 10;`
- Wpis, który stale się nie udaje mimo działającego SMTP (np. błędny adres odbiorcy), widać w logach listenera; nie zerować go w pętli.
