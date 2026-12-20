# Odtworzenie bazy danych

**Cel:** RPO ≤ 5 min (PITR), RTO ≤ 1 h. Kopie: PITR z retencją 7–35 dni + codzienny snapshot w innym regionie UE
(`docs/DEPLOYMENT.md` §6). Pliki (zdjęcia, faktury) są w buckecie z wersjonowaniem — odtwarza się je osobno.

## Kiedy

- utrata lub uszkodzenie danych (błąd migracji, błędne masowe `UPDATE`/`DELETE`, awaria dysku);
- test kwartalny (obowiązkowy — patrz niżej).

## Procedura (incydent)

1. **Zatrzymaj zapisy:** włącz tryb serwisowy ([maintenance.md](maintenance.md)), żeby nie powstawały dane, które przepadną.
2. **Ustal punkt w czasie** tuż przed zdarzeniem (dziennik zdarzeń w panelu admina, logi wdrożenia, `audit_logs`).
3. **Odtwórz PITR do nowej instancji** (nigdy nadpisując bieżącej) — narzędziem dostawcy (Cloud SQL: *clone to point in time*; RDS: *restore to point in time*).
4. **Sprawdź kopię** na nowej instancji:
   - `SELECT max(installed_rank), max(version) FROM flyway_schema_history;` — ta sama wersja schematu co aplikacja;
   - role: `shopivo_app` (aplikacja, bez prawa zmiany schematu, RLS wymuszone) i właściciel schematu istnieją, hasła z menedżera sekretów;
   - `SELECT relname FROM pg_class WHERE relrowsecurity AND relkind = 'r' LIMIT 5;` — RLS włączone na tabelach dzierżaw;
   - kilka zapytań kontrolnych (ostatnie zamówienia, liczba sklepów) i porównanie z oczekiwaniami.
5. **Decyzja:**
   - całe przełączenie: zmień `SHOPIVO_DB_URL` aplikacji na nową instancję, wdroż (rolling), sprawdź readiness;
   - częściowe odtworzenie (np. jeden sklep): wyeksportuj potrzebne wiersze z nowej instancji i wgraj je skryptem przez rolę właściciela — **zawsze** z warunkiem `tenant_id = …`, po przeglądzie przez drugą osobę.
6. **Szyfrowane pola** (sekrety integracji, TOTP) odczytają się tylko z tymi samymi kluczami `SHOPIVO_ENCRYPTION_KEYS` — kopia nie zawiera kluczy, są w menedżerze sekretów ([secrets-rotation.md](secrets-rotation.md)).
7. Wyłącz tryb serwisowy, obserwuj błędy przez 30 min, notatka z incydentu.

## Zdarzenia między punktem odtworzenia a awarią

- Płatności: operatorzy ponawiają powiadomienia (z wyjątkiem tych już potwierdzonych) — po przełączeniu porównaj płatności z panelem operatora z ostatnich godzin ([payments-webhooks.md](payments-webhooks.md)).
- Zamówienia złożone po punkcie odtworzenia przepadają z bazy — klient ma e-mail z potwierdzeniem; listę takich zamówień ustal z logów (`Potwierdzenie zamówienia` w logach SMTP dostawcy) i przekaż sprzedawcom.

## Test kwartalny

1. Odtwórz PITR z wczoraj do tymczasowej instancji.
2. Wykonaj krok 4 powyżej i uruchom na niej backend (profil bez zadań cyklicznych wysyłających e-maile — ustaw `SHOPIVO_MAIL_HOST` na nieistniejący serwer) z testowym logowaniem do panelu.
3. Zapisz czas od startu do działającej aplikacji (RTO) i datę w `docs/PROGRESS.md`; usuń instancję.
