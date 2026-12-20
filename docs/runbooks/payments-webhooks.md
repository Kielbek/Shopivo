# Płatności nie zmieniają statusu

Status płatności zmieniają powiadomienia operatorów (webhooki) pod `/api/v1/webhooks/**`. Działają również w trybie
serwisowym. Każde powiadomienie jest weryfikowane (podpis + potwierdzenie u operatora) i zapisywane z kluczem zdarzenia,
więc ponowienia nie zdublują płatności.

## Dwa rodzaje

| | Abonamenty platformy (sprzedawca płaci Sklepo) | Płatności w sklepach (klient płaci sprzedawcy) |
|---|---|---|
| Adres | `/api/v1/webhooks/billing/{operator}` | `/api/v1/webhooks/store-payments/{tenant}/{operator}`, Stripe Connect: `/api/v1/webhooks/stripe-connect` |
| Zapis | `webhook_events` (status `RECEIVED/PROCESSED/FAILED/IGNORED`, `attempts`, `last_error`) | `store_payment_events` (wynik, klucz zdarzenia) |
| Ponowienia po naszej stronie | co 5 min, do 8 prób (`billing.webhook.retry`) | brak — odpowiadamy błędem, ponawia operator |

## Sprawdź

1. Panel administratora → Operatorzy płatności / Stripe: czy operator jest skonfigurowany, tryb (test/produkcja), adres webhooka. Dla Stripe: status webhooka (`AUTO`/`ENVIRONMENT`/`NONE`) i czy API jest publiczne (https).
2. Panel operatora: lista prób dostarczenia powiadomień — kody odpowiedzi (401/403 = podpis lub klucz, 5xx = nasza awaria, timeout = sieć/przeciążenie).
3. Abonamenty: `SELECT provider, type, status, attempts, last_error, received_at FROM webhook_events WHERE status = 'FAILED' ORDER BY received_at DESC LIMIT 20;`
4. Logi backendu wokół czasu powiadomienia (bez danych osobowych; szukaj po identyfikatorze płatności).

## Działaj

- **Zły sekret/klucz** (np. po rotacji u operatora): popraw w panelu administratora (platforma) albo poproś sprzedawcę o ponowne połączenie (sklep). Potem wyślij powiadomienie ponownie z panelu operatora.
- **Nasza awaria (5xx) minęła:** abonamenty ponowią się same (do 8 prób); dla sklepów — operator ponawia według swojego harmonogramu, w razie potrzeby „wyślij ponownie” w panelu operatora.
- **Wyczerpane 8 prób (abonamenty):** po usunięciu przyczyny ustaw `attempts = 0` dla tych wierszy (tylko `status = 'FAILED'`) — zadanie podejmie je w ciągu 5 min.
- **Nigdy** nie zmieniaj statusu płatności ręcznie w bazie bez potwierdzenia w panelu operatora, że pieniądze wpłynęły.
