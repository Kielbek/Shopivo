# Rotacja sekretów i kluczy szyfrowania

Sekrety tylko w menedżerze sekretów środowiska — nigdy w repozytorium, czacie ani zgłoszeniu.

## Klucze szyfrowania pól w bazie (`SHOPIVO_ENCRYPTION_KEYS`)

AES-256-GCM dla sekretów integracji i TOTP. Format zmiennej: lista `wersja:klucz_base64` po przecinku, np. `1:…,2:…`;
`SHOPIVO_ENCRYPTION_ACTIVE_KEY` wskazuje wersję, którą szyfrujemy nowe dane. Każdy szyfrogram ma zapisaną wersję
klucza (`v2:…`), więc stare dane czytają się starym kluczem, dopóki jest na liście.

1. Wygeneruj nowy klucz: `openssl rand -base64 32`.
2. Dodaj go do listy z nową wersją, **nie usuwając starego**; wdroż.
3. Ustaw `SHOPIVO_ENCRYPTION_ACTIVE_KEY` na nową wersję; wdroż. Nowe i zmienione sekrety szyfrują się nowym kluczem.
4. Stary klucz usuń dopiero wtedy, gdy w bazie nie ma już szyfrogramów z jego wersją (dane zapisane ponownie, np. ponowne połączenie integracji przez sprzedawców). Usunięcie za wcześnie = tych sekretów nie da się odczytać (integracje i MFA tych kont przestaną działać).
5. Klucz wyciekł: wykonaj 1–3 natychmiast, a sekrety zaszyfrowane starym kluczem traktuj jako ujawnione — poproś sprzedawców o wygenerowanie nowych kluczy integracji u dostawców.

## Inne sekrety

| Sekret | Po zmianie |
|---|---|
| Hasła bazy (`SHOPIVO_DB_APP_PASSWORD`, migracji) | zmień hasło roli w bazie i sekret jednocześnie, wdrożenie rolling |
| SMTP | [email.md](email.md) |
| Cloudflare | [custom-domains.md](custom-domains.md) |
| Stripe Connect, operatorzy abonamentów | panel administratora (nadpisuje zmienne środowiskowe); potem sprawdź webhooki — [payments-webhooks.md](payments-webhooks.md) |
| Logowanie przez Google | panel administratora → Logowanie przez Google |
| `ANTHROPIC_API_KEY`, `BILLING_FAKTUROWNIA_TOKEN`, `SENTRY_DSN` | sekret + wdrożenie |

Po każdej rotacji: wpis w dzienniku (kto, kiedy, co — bez wartości).
