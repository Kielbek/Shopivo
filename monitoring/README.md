# Monitoring i alerty

Reguły alertów Prometheusa dla platformy, testy reguł i przykładowa konfiguracja.

| Plik | Co to jest |
|---|---|
| `prometheus/alerts.yml` | 16 reguł alertów, każda z odnośnikiem do runbooka (`docs/runbooks/`) |
| `prometheus/alerts.test.yml` | testy reguł (`promtool test rules`) — także przypadki, w których alert **nie** może się włączyć |
| `prometheus/prometheus.example.yml` | przykładowe zadania: `shopivo-backend` (Actuator) i `shopivo-probe` (blackbox exporter) |
| `blackbox/blackbox.yml` | moduł `https_2xx` dla sprawdzeń z zewnątrz |

CI (job `monitoring`) przy każdym pushu sprawdza konfigurację i uruchamia testy reguł.

## Sprawdzenie lokalnie

```bash
cd monitoring/prometheus
promtool check config prometheus.example.yml
promtool test rules alerts.test.yml
```

## Skąd są metryki

- **Actuator** (`/actuator/prometheus` na porcie zarządzania 8081, niedostępnym z internetu): żądania HTTP (z kubełkami 300 ms / 800 ms / 2 s), pula połączeń z bazą, JVM, liczba logów ERROR.
- **`OperationalMetrics`** (backend, liczone co minutę dla całej platformy, bez danych osobowych):
  - `shopivo_events_pending`, `shopivo_events_dead`, `shopivo_events_oldest_pending_seconds` — kolejka e-maili i zadań w tle;
  - `shopivo_billing_webhooks_failed`, `shopivo_billing_webhooks_stuck` — webhooki płatności abonamentów;
  - `shopivo_domains_failed` — domeny własne z błędem;
  - `shopivo_maintenance_enabled` — tryb serwisowy;
  - `shopivo_metrics_refresh_timestamp_seconds` — kiedy powyższe ostatnio się policzyły.
- **Blackbox exporter**: dostępność HTTPS strony platformy, panelu, API i kontrolnego sklepu z zewnątrz oraz ważność certyfikatów.

## Alerty

| Alert | Poziom | Kiedy |
|---|---|---|
| ShopivoBackendDown | critical | żadna instancja backendu nie odpowiada od 2 min |
| ShopivoEndpointDown | critical | sprawdzenie HTTPS z zewnątrz nie przechodzi od 3 min |
| ShopivoHighErrorRate | critical | > 1% odpowiedzi 5xx (bez 503) przez 5 min, przy ruchu > 0,5 żądania/s |
| ShopivoBackendInstanceDown | warning | jedna instancja nie odpowiada od 5 min |
| ShopivoCertificateExpiresSoon | warning | certyfikat wygasa za < 14 dni |
| ShopivoSlowRequests | warning | > 5% żądań wolniejszych niż 800 ms przez 10 min |
| ShopivoDatabaseBusy | warning | żądania nie dostają połączenia z bazą (503 `SERVICE_BUSY`) |
| ShopivoErrorLogs | warning | > 20 wpisów ERROR w 10 min na instancji |
| ShopivoHeapAlmostFull | warning | pamięć JVM > 90% przez 15 min |
| ShopivoEventBacklog | warning | najstarszy e-mail lub zadanie w tle czeka > 30 min |
| ShopivoEventsGivenUp | warning | zdarzenia nieudane 10 razy, już nie ponawiane |
| ShopivoBillingWebhookFailed / Stuck | warning | webhook abonamentu z błędem lub nieprzetworzony > 30 min |
| ShopivoDomainsFailing | warning | przybyło domen z błędem w ciągu godziny |
| ShopivoMaintenanceTooLong | warning | tryb serwisowy włączony > 2 h |
| ShopivoMetricsStale | warning | metryki platformy nie odświeżają się > 10 min |

## Do zrobienia przy wdrożeniu

- Alertmanager: trasowanie `critical` → telefon/SMS (dyżur), `warning` → kanał zespołu. Odbiorcy zależą od wybranych narzędzi, więc nie ma ich w repozytorium.
- Cele w `prometheus.example.yml` (adresy instancji, kontrolny sklep platformy) — wpisać prawdziwe albo użyć service discovery.
- Witryna SSR (Node) nie wystawia własnych metryk — jej dostępność obejmuje blackbox, a błędy API widać po stronie backendu.
