# Shopivo — postęp prac

Ostatnia aktualizacja: 2026-12-13 · Ukończone: **Faza 0**, **Faza 1**, **Faza 2**, **Faza 3**, **Faza 4a**, **Faza 4b**, **Faza 4c — opinie**, **Faza 4d — konta klientów**, **Faza 4e — CAPTCHA i menu**, **Faza 5a — płatności online**, **Faza 5b — wysyłka InPost**, **usprawnienia UX katalogu**, **silnik wyglądu i newsletter**, **szablon Véra z grafikami szablonów** (z ograniczeniami opisanymi niżej).

## Wyniki testów (rzeczywiście uruchomione)

| Zestaw | Polecenie | Wynik |
|---|---|---|
| Backend — testy jednostkowe (surefire) | `cd backend && ./mvnw verify` | 49/49 ✔ (+1 pominięty: test S3 uruchamiany tylko z `SHOPIVO_TEST_S3_ENDPOINT`) |
| Backend — testy integracyjne (failsafe, Testcontainers PostgreSQL 17 + Redis 7) | jw. | 88/88 ✔ |
| Backend — `S3ObjectStorageTest` na serwerze zgodnym z S3 (moto) | `SHOPIVO_TEST_S3_ENDPOINT=… ./mvnw test -Dtest=S3ObjectStorageTest` | ✔ (uruchomiony ręcznie; MinIO niedostępne w tym środowisku) |
| Frontend — Vitest (3 aplikacje) | `cd frontend && npm test` | 81/81 ✔ (panel 67, admin 3, witryna 11) |
| Frontend — build produkcyjny 3 aplikacji | `npm run build` | ✔ (panel: 85 kB gzip initial) |
| `npm audit --omit=dev --audit-level=high` | | 0 podatności |
| Ręczny przepływ E2E w Chromium (Playwright, skrypt poza repo) na pełnym stosie lokalnym | rejestracja → e-mail (Mailpit) → weryfikacja → logowanie → sklep → dane firmy (walidacja NIP) → zaproszenie → MFA (QR) → panel admina → blokada sprzedawcy w panelu admina | ✔ |

Testy E2E w repozytorium (Playwright): `frontend/e2e`, 14 testów, uruchamiane w CI (job `e2e`) — zob. wpis „E2E pełnego zakupu i uruchamianie w CI”.

| Ręczny przepływ E2E Fazy 2 (Playwright, poza repo) | admin konfiguruje i aktywuje operatora (symulator) → sprzedawca na okresie próbnym wybiera Starter → przekierowanie → podpisane powiadomienie → plan aktywny, płatność „Opłacona”; widok mobilny bez poziomego przewijania; strony admina (subskrypcje, plany, kupony, zużycie, MRR) | ✔ |

| Ręczny przepływ E2E Fazy 3 (Playwright, poza repo) | kategorie i marka → produkt z 3 wariantami w edytorze → obniżka z Omnibusem → korekta magazynu i historia → wysyłka i płatności w ustawieniach → zamówienie przez API storefrontu → opłacenie, wysyłka z numerem, notatka → zamówienie ręczne → karta klienta; widoki mobilne bez poziomego przewijania, 0 błędów konsoli | ✔ |

| Ręczny przepływ E2E Fazy 4a (Playwright, poza repo) | sprzedawca: produkty, kategorie, dostawa, przelew → 2 zdjęcia przez edytor produktu → „Wygląd sklepu”: preset Home, teksty, zapis szkicu → podgląd w nowej karcie (baner podglądu, szkic widoczny) → publikacja motywu → publikacja sklepu z karty na Przeglądzie; klient na `http://<sklep>.shopivo.localhost:4000`: strona główna → kategoria (Omnibus) → produkt (wariant niedostępny, wybór wariantu, galeria) → koszyk → checkout (walidacja, regulamin) → potwierdzenie z danymi do przelewu; SSR: tytuł, opis, canonical, OG, JSON-LD Product/BreadcrumbList, 404 dla nieznanego produktu/kategorii/sklepu, sitemap, robots; iPhone 13 bez poziomego przewijania; 0 błędów konsoli | ✔ |







































































### Sklep: komunikaty błędów w języku klienta (2027-01-01)
- Kasa: błąd złożenia zamówienia i komunikat po zmianie cen/kodu (`shop.js`) przechodzą teraz przez `tr()` — wcześniej klient w sklepie /en widział polski tekst z serwera.
- `tr()` w skrypcie sklepu: wzorce od najbardziej szczegółowego (jak w silniku na serwerze) i tłumaczenie wstawionych części („{} Usuń kod…” wokół powodu odrzucenia kodu).
- Odrzucony formularz: obok „Formularz zawiera błędy.” pierwszy konkretny powód z `errors[]`, a pole z błędem oznaczone (`aria-invalid`) i zaznaczone.
- Słowniki EN/DE/CS/SK/UK: ok. 110 komunikatów serwera widocznych dla klienta (konto, logowanie Google, koszyk, kasa, adres, paczkomaty, płatność, kody rabatowe z powodami odrzucenia, karty podarunkowe, zwroty, opinie, pliki cyfrowe, lojalność, „powiadom o dostępności”, formularz kontaktowy, newsletter, ogólne błędy i walidacja pól).
- Kasa /en: „← Wróć do koszyka”, nagłówki kroków („01 / Dane kontaktowe”…), „Sposób dostawy”, „1 szt. × …”, podpowiedź wyszukiwarki katalogu — były po polsku. „/ Dodatkowe informacje” w kasie ma własne tłumaczenie (nie „Additional address details” z pola adresu).
- Sprawdzone: sklep testowy z opublikowanym EN — zły kod rabatowy pokazuje „There is no such discount code. Check the spelling.”, skan 11 stron /en bez polskich tekstów interfejsu (zostały tylko treści sprzedawcy); test `tr()` w Node na komunikatach z serwera (EN/DE/UK); storefront 176/176.

### E-maile do klientów sklepu w języku klienta (2027-01-01)
- Wspólny słownik `email/i18n/customer.{pl,en,de,cs,sk,uk}.json` + `shared/mail/MailText` (teksty, linki z prefiksem `/en`, daty, kwoty); stopka układu (wypis, „Wiadomość od sklepu…”) i przycisk „Pobierz” tłumaczone.
- W języku klienta: konto (potwierdzenie, „masz już konto”, reset hasła), newsletter (potwierdzenie, powitanie z kodem), przypomnienie o kodzie powitalnym, „dawno Cię nie było” (język ostatniego zamówienia), przypomnienie o przelewie, PDF, linki do plików, zaproszenie do opinii, karta podarunkowa kupiona w sklepie, „znowu dostępne”, porzucony koszyk (nazwy produktów i waluta koszyka).
- V128: kolumna `language` w `newsletter_subscribers`, `carts`, `stock_alerts` — e-maile wysyłane później przez zadania w tle znają język z chwili zapisu.
- Teksty neutralne płciowo (bez „-aś”); temat „Znowu dostępne: {produkt}” zamiast niegramatycznego „… jest znowu dostępny” dla nazw żeńskich.
- Testy: `MailTextTest` (te same klucze i placeholdery we wszystkich językach), nowy `NewsletterIT` po angielsku; ModularityTests, AccountsIT, NewsletterIT, RetentionEmailsIT, ReviewsIT, StockAlertsIT, DigitalFilesIT, CartRecoveryIT, GiftCardsIT, LoyaltyIT, StorefrontProtectionIT — zielone. Podgląd w Mailpit: potwierdzenie i powitanie po angielsku.
- Bez zmian: e-maile do sprzedawcy (po polsku), kampanie (treść pisze sprzedawca), karta podarunkowa wydana ręcznie z panelu (po polsku).

### Kampanie: cena produktu w walucie produktu (2027-01-01)
- Karty produktów w e-mailu kampanii miały zawsze dopisane „zł”; teraz kwota jest w walucie produktu (np. 12,50 € w sklepie w euro). CampaignsIT i CampaignTextTest zielone.

### Opinie: gwiazdki od razu, moderowana tylko treść (2027-01-01)
- Ocena gwiazdkowa (tylko od kupujących, z linku z zamówienia) liczy się od razu: średnia i liczba na stronie produktu, na kartach, w polecanych „najlepiej oceniane” i w statystykach. Sama ocena bez treści jest publikowana od razu i nie trafia do moderacji.
- Do moderacji trafia tylko treść. Do czasu akceptacji opinia jest w sklepie jako same gwiazdki; ukrycie treści (dawniej „Odrzuć”) chowa treść i odpowiedź sklepu, a gwiazdki zostają.
- Zdjęcia w opinii (zmiana od Codexa) zawsze czekają na akceptację, tak jak treść. Edycja opinii z konta klienta: same gwiazdki od razu, zmieniona treść lub zdjęcia wracają do moderacji.
- E-mail do sprzedawcy tylko, gdy jest treść do zatwierdzenia („Opinia do moderacji”), bez form „ocenił(a)”.
- Panel: opisy ustawienia publikacji („Treść zatwierdzam ręcznie”, „Treść od razu przy 4 i 5★”…), strona Opinie (status „Treść ukryta”, przyciski „Opublikuj treść” / „Ukryj treść”), podpowiedzi w statystykach, etykieta w dzienniku zdarzeń.
- Testy: ReviewsIT (zaktualizowany pod nową zasadę), RecommendationsIT, FulfillmentStatsTest, ModularityTests, testy panelu (229) — zielone. StorefrontIT.themeDraftIsVisibleOnlyInSignedPreview pada niezależnie (oczekuje 6 szablonów, jest 13).

### Test galerii szablonów (2027-01-01)
- StorefrontIT.themeDraftIsVisibleOnlyInSignedPreview oczekiwał sztywno 6 szablonów (jest 13). Teraz sprawdza, że galeria zawiera BAWILOO i VELMIRA, bez duplikatów i tylko szablony z ThemeRegistry (platforma może część ukryć). StorefrontIT 4/4 zielone.

### Opinie w sklepie: „Liczba ocen po zakupie” (2027-01-01)
- Pod średnią w sekcji opinii napis „Liczba ocen po zakupie” zamiast „Liczba opinii…”, bo liczą się też same gwiazdki bez treści. Tłumaczenia EN/DE/CS/SK/UK zaktualizowane. Testy sklepu 178/178.

### Przegląd bezpieczeństwa (wewnętrzny, 2027-01-01)
- **Naprawione: dwie tabele sklepu bez RLS.** `stock_alerts` (e-maile klientów czekających na dostawę) i `shipping_defaults` nie miały izolacji na poziomie bazy (kod filtrował po sklepie, ale brakowało drugiej warstwy). V131 włącza RLS z tą samą polityką co reszta tabel. Zadania w tle już działały w kontekście systemowym.
- **Nowy test `RowLevelSecurityIT.everyStoreTableHasRowLevelSecurity`:** każda tabela z `tenant_id` musi mieć włączone RLS i politykę. Nowa tabela bez RLS od razu oblewa test.
- **Zdjęcia od klientów:** uszkodzony JPEG mógł dać błąd 500 (wyjątki dekodera spoza IOException). Teraz zawsze czytelne INVALID_PHOTO. Nowy `CustomerPhotosTest` (poprawne, ucięte, nie-JPEG, za duże, za dużo zdjęć). Reszta walidacji była dobra: limit rozmiaru, wymiary sprawdzane przed dekodowaniem, ponowne kodowanie usuwa metadane (GPS).
- **Sprawdzone bez uwag:** doklejane fragmenty SQL (sortowanie, kolumny) pochodzą wyłącznie ze stałych i `switch` po enumach; logi nie zawierają e-maili, telefonów ani tokenów; endpointy konta klienta (opinie, zwroty) biorą tożsamość z sesji, a zamówienie z potwierdzonego e-maila konta, z limitami żądań.
- StorefrontResponseCacheIT: 5 nowszych tabel (kody jednorazowe, moderacja, support, zapis przecen) dopisanych do listy danych niepublicznych; żadna nie wpływa na odpowiedzi sklepu w pamięci podręcznej (cena przeceny zmienia się w obserwowanym `product_variants`).
- Testy: RowLevelSecurityIT 6, StockAlertsIT 1, ShippingAutomationIT 2, AccountsIT 6, ReviewsIT 3, TenantIsolationIT 7, CustomerDataRequestsIT, StorefrontResponseCacheIT 3, CustomerPhotosTest 2, ModularityTests 2 — zielone. Nie zastępuje zewnętrznego pentestu.

### Limity i koszty AI na sklep, dane operatora w adminie (2027-01-01)
- **Limit AI z planu jest egzekwowany.** Każdy opis z AI zużywa 1 kredyt z pozycji planu „Kredyty AI miesięcznie” (`ai.monthly_credits`, punkt rozszerzenia `catalog/AiCreditPolicy` implementowany w `PlanPolicies`). Przy limicie 0 zwracamy 402 `FEATURE_NOT_IN_PLAN`, po wyczerpaniu 402 `ENTITLEMENT_LIMIT` z datą odnowienia (1. dzień miesiąca, czas polski). Limit 30/h zostaje. Admin może nadpisać limit konkretnemu sklepowi (istniejące nadpisania uprawnień).
- **V132 `ai_usage`** (RLS): jeden wiersz na zapytanie: model, tokeny wejścia i wyjścia, kredyt. Nie zapisujemy treści ani promptu. Odmowa modelu nie zużywa kredytu, ale jest zapisywana z tokenami, bo API je nalicza.
- **Panel:** okno „Napisz opis z AI” pokazuje „zostało X z Y opisów”. Bez AI w planie albo po wyczerpaniu limitu pokazuje wyjaśnienie i link do planów. Strona Plan i rozliczenia liczy zużyte kredyty z `ai_usage` (wiersz jest ukryty, gdy plan nie ma AI).
- **Admin → Zużycie i rentowność:** nowe kolumny Opisy AI (zużycie / limit albo „brak w planie”) i Koszt AI; koszt AI jest wliczony w szacowany koszt i marżę. Stawki za 1 mln tokenów są w modelu kosztów (`SHOPIVO_COST_AI_INPUT_PER_MTOK_MINOR`, `..._OUTPUT_...`; domyślnie 16 zł / 80 zł ≈ cennik domyślnego modelu przy ok. 4 zł/USD). To szacunek do skalibrowania.
- **Stan obecnych planów:** Starter 0, Business 0 (również okres próbny), Professional 1000 kredytów. W sklepach na Starter, Business i w okresie próbnym AI jest teraz zablokowane. Zmienia się to w Plany i limity.
- **Dane operatora edytowalne w adminie** (`/dane-operatora`, V133 `platform_operator`): nazwa, adres, NIP, rejestr, e-mail, dostawcy hostingu i poczty. Przed pierwszym zapisem obowiązuje konfiguracja `SHOPIVO_OPERATOR_*`; można do niej wrócić. Zmiany wprowadza tylko PLATFORM_ADMIN, każda trafia do dziennika zdarzeń. Walidacja e-maila i NIP-u. Publiczne `/api/v1/legal/operator` czyta z `contact/OperatorDetails`. Sekcja „Dane operatora” zniknęła z listy tylko do odczytu w Ustawieniach, zastąpił ją link.
- Testy: ProductDescriptionsIT (brak w planie, licznik, odmowa bez kredytu, tokeny, blokada po limicie, raport admina), ContactIT 4 (edycja, 403 dla właściciela sklepu, walidacja, powrót do konfiguracji), PlatformSettingsIT 2, BillingIT 10, PlanFeaturesIT, StorefrontResponseCacheIT 3, RowLevelSecurityIT 6, ModularityTests 2; panel 229/229, admin 5/5; buildy OK; zrzuty admina (telefon bez poziomego przewijania). Opisu na prawdziwym API Anthropic nadal nie sprawdzono.

### Plan Business: 100 opisów z AI miesięcznie (2027-01-02)
- V134 ustawia `ai.monthly_credits` planu Business (czyli też okresu próbnego) na 100. Zmienia wartość tylko tam, gdzie wciąż jest pierwotne 0, więc limit zmieniony wcześniej w panelu admina zostaje. Starter ma nadal 0, Professional 1000.
- Cennik na stronie Sklepoo nadal nie porównuje kredytów AI (`NOT_COMPARED` w `libs/landing`).
- Testy: ProductDescriptionsIT (nowy sklep w okresie próbnym ma limit 100), BillingIT 10, PlanFeaturesIT — zielone.

### Cennik: opisy z AI w porównaniu planów (2027-01-02)
- W tabeli „Ceny i limity” na `/cennik` jest nowy wiersz „Opisy produktów z AI miesięcznie” z podpowiedzią (AI pisze szkic tylko z podanych cech, tekst sprawdzasz przed zapisaniem). Wartości pochodzą z katalogu planów: Starter „nie”, Business 100, Professional 1000. Kredyty nie pojawiają się drugi raz na ogólnej liście funkcji.
- Uwaga wdrożeniowa: funkcja działa tylko z ustawionym `ANTHROPIC_API_KEY` na serwerze.
- Testy: storefront 178/178 (spec cennika sprawdza nowy wiersz), build storefront OK, zrzut `/cennik`.

### Cennik: opisy z AI na kartach planów (2027-01-02)
- Karty planów na `/cennik` mają pod czterema limitami linię „100 opisów produktów z AI miesięcznie” (Business) i „1000 …” (Professional). Plan bez AI (Starter) nie ma tej linii. Wartości pochodzą z katalogu planów.
- Testy: storefront 178/178 (spec sprawdza linię na karcie), build OK, zrzut kart; na telefonie nic nie wychodzi poza ekran.
## Komunikaty błędów: zawsze po polsku i zwykłym językiem (31.12.2026)

- Błędy pól z serwera zależały od języka przeglądarki: dla angielskiej przychodziło „must not be blank”, a po polsku nienaturalne „nie może być odstępem”. Nowy `ValidationMessages.properties` daje polskie teksty dla wszystkich wbudowanych ograniczeń, dla każdego języka żądania („To pole jest wymagane.”, „Wpisz poprawny adres e-mail.”, „Za długa wartość — dozwolone maksymalnie 100.”). Sprawdzone na żywym serwerze z `Accept-Language` pl, en-US i de. Pilnuje tego nowy test `ValidationMessagesTest`.
- Ogólny błąd 404 „Nie znaleziono zasobu.” → „Nie znaleziono — element mógł zostać usunięty.” (backend i panel). „Unknown charge” → „Nie znaleziono płatności.”.
- Grafika kategorii: przy błędzie przeglądarki (rysowanie obrazka) toast pokazuje polski tekst zamiast surowego komunikatu technicznego.
- Przegląd: globalna obsługa błędów ma polskie teksty i nie pokazuje szczegółów technicznych. Komunikaty `ApiException` są po polsku. Teksty od operatorów (Stripe, przewoźnicy) są pokazywane z polskim wstępem.
- Testy: backend `ValidationMessagesTest` i `GlobalExceptionHandlerTest` OK. Panel 229/229, witryna 176/176, admin 5/5.
## Puste stany: jeden wzór w panelu i adminie (31.12.2026)

- Przegląd 56 pustych stanów (`sv-empty-state`) i ręcznie pisanych tekstów „Brak…”. Panel sklepu był w większości spójny (ilustracja, tytuł, opis, przycisk).
- Panel: wyszukiwanie bez wyników w Programie lojalnościowym i Kartach podarunkowych ma ten sam widok co w Produktach i Klientach (ilustracja lupy, „Brak wyników”, podpowiedź). Wcześniej był tam sam szary tekst. Automatyzacje zamówień bez uprawnień pokazują kartę „Brak uprawnień” z wyjaśnieniem zamiast drobnego tekstu. Tłumaczenia języka: bez wyników wyszukiwania tekst jest wyśrodkowany, z tym samym rozmiarem co gdzie indziej.
- Admin: ikona pasująca do tematu zamiast ogólnego „i” (dziennik, blog, wiadomości, zespół, wyszukiwanie sklepów i użytkowników). Brakujące opisy dopisane w dzienniku, wiadomościach, fakturach, subskrypcjach (okres próbny zaczyna się przy założeniu sklepu, `TrialProvisioner`) i w wyszukiwaniu.
- Testy: panel 229/229 i build, admin 5/5 i build. Sprawdzone na zrzutach.
## Admin: ta sama skala tekstu, zaokrągleń i nawigacja powrotu co w panelu sklepu (31.12.2026)

- Przegląd 22 widoków listy i 6 stron szczegółów admina na zrzutach: brak wielkich liter i kwadratowych przycisków powrotu.
- Skala: połówkowe rozmiary tekstu (12,5 / 14,5 px) i zaokrąglenia 7 / 9 px zamienione na wspólną skalę panelu (18 miejsc tekstu, 2 zaokrąglenia, 3 etykiety bez wielkich liter).
- Nowy wspólny komponent `sv-back-link` („← Sekcja”, ten sam wygląd co w `sv-edit-header`, który teraz z niego korzysta). Użyty w szczegółach sklepu, użytkownika, zgłoszenia i integracji (zamiast tekstowej strzałki) oraz w edytorach komunikatu i artykułu (zamiast przycisku „Wszystkie komunikaty” / „Wszystkie artykuły” obok tytułu).
- Dziennik zdarzeń dostał opis pod tytułem, jak pozostałe strony.
- Testy: admin 5/5 i build, panel 229/229, witryna 174/174.
## Jedna skala tekstu i odstępów w kartach (31.12.2026)

- Rozmiary tekstu bez połówek: 12,5 → 13 px (263 miejsca), 11,5 → 12, 14,5 → 14 (nagłówki 15), 10,5 → 11, 9,5 → 10, 15,5 → 15, 17 → 18, 23/25 → 24, 26 → 28. Skala w panelu: 10, 11, 12, 13, 13,5 (przyciski i pola), 14, 15, 18, 20, 22, 24, 28 px. Także w stylach CSS komponentów.
- Nagłówki kart: 15 px półgrube wszędzie, także nagłówek `sv-section` (było 14,5) i pojedyncze nagłówki 13,5 / 16 px.
- Bez WIELKICH LITER: nagłówki kart w zamówieniu („Klient”, „Adres dostawy”, „Faktura”, „Pliki do pobrania”) mają ten sam styl co „Realizacja”. Etykiety grup (menu boczne, kategorie integracji, FAQ, kalendarz okazji, przegląd itd.) są pisane zwykłymi literami, 12 px, bez rozstrzelenia.
- Odstęp wewnątrz kart: 20 px (`p-4` i `p-6` na `sv-card` → `p-5`).
- Bez zmian: wydruk i podgląd karty rabatowej, podgląd urządzeń, podgląd treści.
- Testy: panel 229/229, admin 5/5 i build, witryna 174/174. Sprawdzone na zrzutach.
## Powrót z edytora: „← Produkty” zamiast strzałki w kwadracie (31.12.2026)

- `sv-edit-header` (produkt, zamówienie, klient, promocja, kampania, wpis, strona i inne edytory): zamiast kwadratu z obramowaniem i strzałką, ikony sekcji i okruszków „Produkty / Kubek…” jest jeden link „← Produkty” bez ramki. Po najechaniu ma delikatne tło, a strzałka przesuwa się lekko w lewo. Tytuł jest bezpośrednio pod nim, więc nazwa bieżącej strony nie powtarza się w okruszkach.
- Nowa klasa `.sv-back` w `theme.css`. Na telefonie link ma 40 px wysokości.
- Edytor rabatu ma ten sam link („← Rabaty”). Nowy produkt: okrągła strzałka obok tytułu bez obramowania, z tłem po najechaniu.
- Usunięte stare reguły CSS pod kwadrat na telefonie.
- Testy: panel 229/229, admin 5/5, witryna 174/174. Sprawdzone na zrzutach (komputer i iPhone 13).
## Jedna skala zaokrągleń i obramowań w panelu (31.12.2026)

- Skala zaokrągleń: przyciski, etykiety i zakładki — pełne; karty, okna i panel powiadomień — 16 px (`--radius-card`); pola i bloki wewnątrz kart, menu — 12 px; pola formularzy i przełączniki — 10 px (`--radius-control`); miniatury i małe ikony — 8 px; drobne elementy — 6 i 4 px.
- Podmienione wartości spoza skali w szablonach i stylach panelu oraz `shared-ui` (3, 5, 7, 9, 11, 13, 14, 15, 17, 18, 20 px). Bez zmian: ramki urządzeń w podglądzie, ikona sklepu (22%) i wydruk kart rabatowych.
- Edytor rabatu: karty mają promień kart jak w reszcie panelu (wcześniej 12 px).
- Obramowania: przyciski „Więcej” w zamówieniu, produkcie i kampanii mają to samo obramowanie, wysokość i cień co przyciski drugorzędne (wcześniej ciemniejsze obramowanie i 40 px). Małe przyciski-etykiety mają jeden kolor obramowania po najechaniu. Pole wyszukiwania w Zespole ma obramowanie pola formularza.
- Testy: panel 229/229, admin 5/5 i build, witryna 174/174. Sprawdzone na zrzutach (komputer i iPhone 13).
## Przyciski w edytorach na telefonie (31.12.2026)

- Edytor produktu: zamiast trzech obrysowanych przycisków (Podgląd, Duplikuj, Usuń) jest „Podgląd” i menu „Więcej” z „Duplikuj” i „Usuń produkt”, tak jak „Więcej” w zamówieniu. Tak samo na komputerze. „Opublikuj” przy szkicu bez zmian.
- Nowy produkt na telefonie: bez dwóch dużych przycisków na całą szerokość pod tytułem. Zapis jest na dolnym pasku („Odrzuć · Zapisz szkic · Opublikuj”), który pojawia się od pierwszego wpisanego znaku. Na komputerze przyciski w nagłówku zostają.
- Edytor rabatu: przycisk „wstecz” ma ten sam kształt i rozmiar co w pozostałych edytorach.
- Sprawdzone na zrzutach (iPhone 13): menu „Więcej” otwiera się, dolny pasek pojawia się po wpisaniu nazwy. Testy: panel 229/229.
## Zakładki w Opiniach, Treściach, Wiadomościach, Integracjach i Kampaniach na telefonie (31.12.2026)

- Na telefonie zakładki (np. Do moderacji / Opublikowane / Odrzucone, Wszystkie / Nieprzeczytane / Bez odpowiedzi, kategorie integracji, statusy kampanii) nie są już szarą siatką kafelków. Mają ten sam wygląd co na komputerze, w jednym rzędzie przewijanym w bok.
- `sv-tabs`: po wyświetleniu wybrana zakładka przewija się do widoku, gdy rząd się nie mieści.
- Testy: panel 229/229, witryna 174/174. Sprawdzone na zrzutach (iPhone 13).
## Zakładki raportów w Statystykach na telefonie (31.12.2026)

- Zakładki Sprzedaż / Produkty / Klienci / Marketing / Realizacja / Ruch i konwersja na telefonie nie są już szarą siatką kafelków. To jeden pasek z podkreśleniem aktywnej zakładki, jak na komputerze, przewijany w bok od krawędzi do krawędzi ekranu.
- Po wejściu na raport jego zakładka przewija się do widoku (np. „Ruch i konwersja” na końcu paska).
- Przycisk „CSV” ma tę samą wysokość co wybór okresu (36 px).
- Testy: panel 229/229. Sprawdzone na zrzutach (iPhone 13).
## Nagłówki widoków na telefonie (31.12.2026)

- Na telefonie tytuł widoku i przyciski stoją w jednej linii (tytuł po lewej, przyciski po prawej), opis pod spodem. Wcześniej przyciski spadały pod opis i były rozciągnięte do 44 px wysokości.
- Przyciski w nagłówku na telefonie mają 36 px wysokości, napis w jednej linii. Długi tytuł łamie się na dwie linie, a przyciski zostają obok.
- Statystyki (6 zakładek): wybór okresu i przycisk „CSV” w jednej linii zamiast dwóch pełnej szerokości.
- Klienci: na telefonie „Dodaj” zamiast „Dodaj klienta” (jak „Dodaj” w Produktach), pełna nazwa w aria-label.
- Usunięte jednorazowe reguły nagłówka listy produktów.
- Sprawdzone na zrzutach 20 widoków (iPhone 13). Testy: panel 229/229.
## Przegląd panelu na telefonie (31.12.2026)

- Automatyczny przegląd 66 widoków panelu na iPhone 13 (390 px): przewijanie strony w bok i elementy wychodzące poza ekran. Wynik: żaden widok nie wychodzi poza ekran. Zrzuty 14 kluczowych widoków obejrzane ręcznie.
- Poprawka: na liście produktów przyciski „CSV” i „Dodaj” stały na środku pod tytułem, w innych widokach są do lewej. Usunięte `align-items: center` z reguły dla telefonu.
- Testy: panel 228/228.
## Nowy produkt: „Zapisz szkic” i „Opublikuj” na pasku zmian (29.12.2026)

- Przy nowym produkcie pasek niezapisanych zmian u góry ma „Odrzuć”, „Zapisz szkic” i „Opublikuj”. „Opublikuj” przechodzi przez to samo sprawdzenie braków („Opublikować z brakami?”) co przycisk w nagłówku. Po zapisie wraca do listy produktów. Przy istniejącym produkcie pasek ma jak dotąd „Zapisz”.
- `sv-unsaved-bar` dostał opcjonalną drugą akcję (`altLabel` / `alt`).
- Testy: panel 228/228, build OK. W przeglądarce: „Zapisz szkic” zapisał szkic i wrócił do listy; „Opublikuj” bez zdjęć i kategorii pokazał okno braków. Testowe produkty usunięte.
## Przeciąganie plików: zdjęcie kampanii, zdjęcie profilu, zdjęcie kategorii (28.12.2026)

- Zdjęcie główne kampanii e-mail, zdjęcie profilu (Konto → Profil) i zdjęcie kategorii (okno edycji kategorii) korzystają ze wspólnego `sv-drop-zone`, jak zdjęcia produktu, okładka wpisu i ikona sklepu. Gdy przeciągasz plik nad stronę, reszta się rozmywa, a pole dostaje przerywaną ramkę z opisem. Plik upuszczony obok pola nie otwiera się w przeglądarce. Zdjęcie profilu po upuszczeniu otwiera „Dopasuj zdjęcie”.
- `sv-drop-zone` przewija stronę do pola, gdy jest poza ekranem (np. zdjęcie kampanii niżej na stronie). Usunięte własne obsługi `dragover/drop` w trzech widokach.
- Testy: panel 228/228, build OK. W przeglądarce zrzuty nakładki we wszystkich trzech miejscach. Upuszczenie na profil otwiera kadrowanie, na kategorię wysyła zdjęcie. Testowa kategoria usunięta.
## Karta podarunkowa: wybór „Jak przekażesz kartę” (28.12.2026)

- W oknie „Wydaj kartę podarunkową” wybierasz sposób przekazania: **E-mail** (pole e-mail wymagane, kod wysyłany), **Wydruk** (po wydaniu od razu otwiera się „Karta podarunkowa do druku”, wiadomość trafia na kartę) albo **Sam kod** (do skopiowania). Przycisk zmienia się na „Wydaj i wyślij” / „Wydaj i drukuj” / „Wydaj kartę”. Ostatni wybór zapamiętuje przeglądarka. Opis pola wiadomości zależy od wyboru.
- Testy: panel 228/228, build OK. W przeglądarce: E-mail bez adresu daje komunikat, który znika po zmianie wyboru. Wydruk ukrywa pole e-mail, a po „Wydaj i drukuj” otwiera okno druku. Testowe karty usunięte.
## Przecena z datą końca i druk karty podarunkowej (28.12.2026)

- **Koniec przeceny**: w oknie „Przeceń” (i w zbiorczej zmianie cen) przy obniżce jest „Zakończ przecenę automatycznie” z dniem i godziną (czas polski) oraz szybkim wyborem (do końca dnia, do niedzieli, 3 dni, tydzień, 2 tygodnie). O czasie wraca cena sprzed przeceny i jej dotychczasowa cena przekreślona. Jeśli ktoś w międzyczasie zmienił cenę ręcznie, zostaje ręczna. Przecena nałożona na przecenę wraca do ceny sprzed pierwszej. Koniec musi być w przyszłości, najpóźniej za rok, i tylko przy obniżce (`NOT_A_MARKDOWN`, `INVALID_END`).
- Backend: V127 `variant_markdowns` (RLS), `PriceChange.endsAt`, zadanie co minutę (`MarkdownEnds`, ShedLock) z historią cen (Omnibus) i wpisem w dzienniku, `GET/DELETE /products/{id}/markdown`.
- Edytor produktu: „Przecena (części wariantów) kończy się: …” w karcie Dane produktu; „Zakończ przecenę” kończy ją od razu na serwerze.
- **Karta podarunkowa do druku**: w oknie „Karta wydana” jest „Drukuj kartę”, które otwiera to samo okno druku co przy kodach rabatowych (wzory, kolor, logo sklepu, format A6 / 4 na A4 / 85×55, QR do sklepu). Na karcie widać kwotę, „Dla: imię”, „Kod karty podarunkowej”, ważność i wiadomość. QR prowadzi do sklepu bez kodu karty. Drukować da się tylko zaraz po wydaniu, bo potem pełny kod nie jest już dostępny (zapisany jest tylko skrót).
- Testy: `BulkEditsIT` 3/3 (koniec przeceny, przecena na przecenie, ręczna zmiana wygrywa, zakończenie ręczne, walidacja), panel 228/228, build OK. W przeglądarce: L −25% z końcem za tydzień → wpis z końcem, informacja w edytorze, „Zakończ przecenę” → 199,00 zł; karta 150 zł „Dla: Ania” w podglądzie druku. Dane testowe usunięte.
## Kopiuj → ptaszek „Skopiowano” (28.12.2026)

- Przyciski „Kopiuj” po kliknięciu przez 2 s pokazują ptaszek i „Skopiowano” zamiast samego toastu: kod karty podarunkowej (okno „Karta wydana”), klucz/sekret w API sprzedawcy, pliki weryfikacyjne Google (SEO), adres i token feedu Furgonetki. Błąd kopiowania nadal pokazuje toast.
- Testy: panel sklepu 228/228, build OK. W przeglądarce: wydanie karty 53 zł → „Kopiuj” → „✓ Skopiowano”, kod w schowku, po 2 s znowu „Kopiuj”. Testowe karty usunięte.
## Przecena wybranych wariantów (28.12.2026)

- Okno „Przeceń produkt” (menu ⋯ na liście produktów i przycisk w edytorze) pokazuje tabelę wariantów z polami wyboru: można przecenić np. tylko rozmiar L. Kolumny: wariant, cena teraz (z przekreśloną, jeśli jest), po zmianie (przekreślona stara cena, nowa cena, −%), „bez zmian” dla niezaznaczonych. Zaznaczanie całego wiersza lub wszystkich naraz; przycisk „Przeceń (n)”.
- Backend: `POST /products/bulk/prices` przyjmuje opcjonalne `variantIds` (tylko warianty tych produktów; obce id → `NOTHING_SELECTED`). Historia cen i Omnibus bez zmian.
- Testy: `BulkEditsIT` 2/2 (nowy: przecena tylko wariantu L, S i M bez zmian, obcy wariant odrzucony), panel sklepu 228/228, build OK. W przeglądarce: L −25% → 149,25 zł (199,00 zł przekreślone), S i M zostały 199,00 zł. Testowe produkty usunięte.
## Szybka przecena produktu (28.12.2026)

- „Przeceń” w menu ⋯ każdego produktu na liście i przycisk „Przeceń” w karcie „Dane produktu” w edytorze. Otwiera to samo okno co zbiorcza zmiana cen, ale dla jednego produktu („Przeceń produkt”): obniżka o procent lub kwotę albo jedna cena, zaokrąglenie (,99 / pełne złote), dotychczasowa cena jako przekreślona i podgląd każdego wariantu przed zapisem. Omnibus liczy się sam z historii cen.
- W edytorze przecena działa na zapisanym produkcie: przy niezapisanych zmianach prosi najpierw o zapis lub odrzucenie, a po przecenie wczytuje nowe ceny.
- „Zakończ przecenę” (widoczne, gdy jakiś wariant ma cenę przekreśloną wyższą od ceny): przywraca cenę sprzed obniżki i usuwa przekreślenie; zapisuje się przez „Zapisz”.
- Testy: panel sklepu 228/228, build OK. W przeglądarce: −20% dla 3 wariantów (199,00 → 159,20 zł, 199,00 zł przekreślone), „Przeceń” w menu listy, „Zakończ przecenę” → 199,00 zł bez przekreślenia. Testowe produkty usunięte.
## Tabela wariantów: bez skakania kolumn, ←/→ między polami, pasek zapisu przy nowym produkcie (28.12.2026)

- „Ustaw wszystkim” w nagłówku kolumny ma stałe miejsce (ukryte, gdy kursor jest w innej kolumnie), więc kolumny nie przesuwają się po kliknięciu w pole. Wartość, która się skopiuje, jest w podpowiedzi i etykiecie dla czytników.
- ←/→ przechodzą do sąsiedniego pola w wierszu, gdy kursor jest na brzegu tekstu albo cała wartość jest zaznaczona (w polu stanu zawsze), więc zwykłe poprawianie ceny strzałkami nadal działa.
- Pasek „Nowy produkt nie jest zapisany · Odrzuć · Zapisz jako szkic” pojawia się też przy dodawaniu produktu, gdy tylko coś się zmieni (wcześniej był tylko przy edycji).
- Testy: panel sklepu 228/228, build OK. W przeglądarce: pozycja kolumny ceny bez zmian po kliknięciu, → z ceny do stanu i ← z powrotem, po wpisaniu 25 → przechodzi dalej, pasek przy edycji i przy nowym produkcie.
## Blog: przeciąganie zdjęć jak w produkcie (28.12.2026)

- Edytor wpisu używa `sv-drop-zone`: przeciągnięty plik pokazuje dwa pola — „Upuść okładkę tutaj” (okładka, także gdy już jest i trzeba ją zmienić) i „Upuść zdjęcie do tekstu” (wstawia w miejscu kursora, do 10 zdjęć naraz, każde z oknem opisu). Reszta strony się rozmywa.
- `sv-drop-zone` dostał opcję `backdrop` — przy dwóch polach na stronie rozmycie daje tylko pierwsze, żeby drugie pole nie było rozmyte.
- Usunięte stare, proste przeciąganie na pustą okładkę.
- Testy: panel sklepu 228/228, build OK. W przeglądarce: okładka i zdjęcie w treści dodane przez upuszczenie, nowy wpis zapisuje się sam przed wysłaniem zdjęcia. Testowy wpis usunięty.
## Ikona sklepu: przeciąganie pliku jak w zdjęciach produktu (28.12.2026)

- Nowy wspólny komponent `sv-drop-zone` w shared-ui: gdy nad stronę przeciąga się plik, reszta strony się rozmywa, a owinięta karta staje się polem „Upuść … tutaj” z przerywaną ramką. Plik upuszczony obok karty nie otwiera się w przeglądarce.
- Użyty w Ustawienia → Ogólne → Ikona sklepu. Upuszczony plik SVG, PNG lub JPEG zapisuje się tak samo jak wybrany przyciskiem; inne pliki dostają komunikat.
- Testy: panel sklepu 228/228, build OK. W przeglądarce (desktop i telefon): nakładka na karcie, upuszczenie SVG zapisuje ikonę, upuszczenie obok karty zamyka nakładkę. Testowa ikona usunięta.
## Kwoty w całej aplikacji: najwyżej 2 miejsca po przecinku, „,00” dopisywane automatycznie (28.12.2026)

- Nowa reguła w shared-ui (`installDecimalGuard`, włączana w układzie panelu sklepu i panelu admina): we wszystkich polach kwot (`inputmode="decimal"`) nie da się wpisać trzeciej cyfry po przecinku (także przy wklejaniu), a kwota wpisana bez groszy zamienia się po wyjściu z pola na „279,00” (12,5 → 12,50).
- Pola o innej dokładności mają `data-decimals` i nie są uzupełniane zerami: waga w kg (3), wymiary w cm (1), kurs EBC (4), stawki OSS, wartość rabatu i promocji oraz zmiana ceny w edycji zbiorczej (2, bo mogą być procentem).
- Testy: panel sklepu 228/228 (3 nowe), admin 5/5, oba buildy OK. W przeglądarce: „79,9999” → 79,99, „279” + Tab → 279,00, waga 0,125 kg.
## Edytor produktu: szybkie wpisywanie w tabeli wariantów, powrót do listy (28.12.2026)

- Przyciski ▲/▼ z poprzedniej zmiany usunięte (sprzedawca chciał szybkiego wpisywania, nie zmiany o 1).
- Tabela wariantów działa jak arkusz: ↑/↓ i Enter (Shift+Enter w górę) przechodzą do tej samej kolumny w sąsiednim wierszu i zaznaczają wartość, więc wpisanie nowej ją zastępuje. Dotyczy ceny, stanu, ceny przed obniżką, SKU i EAN. Tab dalej idzie w bok. Wbudowane strzałki pola liczbowego w kolumnie stanu ukryte.
- W nagłówku kolumny Cena/Stan, gdy kursor jest w komórce, pojawia się „Ustaw wszystkim: 270 zł” — kopiuje wartość do wszystkich wariantów (stan tylko tam, gdzie jest śledzony).
- Po dodaniu nowego produktu (szkic lub publikacja) i po opublikowaniu szkicu panel wraca do listy produktów. Premiera (drop) zostaje w edytorze, żeby zapytać o odliczanie.
- Testy: panel sklepu 225/225, build OK. W przeglądarce: przejścia ↓/Enter między wierszami, „Ustaw wszystkim” dla ceny i stanu, pasek niezapisanych zmian po wpisaniu, nowy produkt → lista.
## Admin: moderacja sklepów (28.12.2026)

- Nowa strona **Platforma → Moderacja**: kolejka aktywnych, opublikowanych sklepów do sprawdzenia i zakładka „Ostatnie decyzje”.
- Sygnały tylko z prawdziwych danych: nowy sklep (opublikowany w ostatnich 14 dniach), brak opublikowanego regulaminu lub polityki prywatności, dużo zwrotów (≥ 5 i ≥ 15% zamówień w 90 dni), dużo anulowań (≥ 5 i ≥ 20%). Progi opisane pod listą. Zgłoszeń od klientów i chargebacków platforma nie zbiera, więc ich nie ma.
- Karta sklepu: sekcja „Moderacja” z sygnałami, decyzjami (sprawdzony bez uwag / ostrzeżenie e-mailem do właścicieli), notatkami wewnętrznymi i historią. Po decyzji sklep znika z kolejki na 30 dni.
- Zawieszenie (z karty i z listy sklepów) przechodzi przez moderację, więc powód trafia do historii.
- Backend: migracja V126 (`store_moderation_events`, RLS: widoczne tylko w kontekście systemowym), `StoreModeration` w module admin, szablon e-maila `store-warning`. Notatki: cały zespół platformy, decyzje: tylko PLATFORM_ADMIN. Dziennik: `admin.moderation.*`.
- Testy: `StoreModerationIT` 2/2, `ModularityTests` OK, admin 5/5 (2 nowe), build OK. W przeglądarce: kolejka, notatka, ostrzeżenie (e-mail dotarł do Mailpit), zakładka decyzji, telefon bez poziomego przewijania.
## Admin: komunikaty do sprzedawców (28.12.2026)

- Nowa sekcja **Operacje → Komunikaty** w panelu administratora: lista (odbiorcy z zasięgiem, okres, liczba zamknięć, status) i formularz z podglądem paska na żywo.
- Komunikat ma tytuł, treść, rodzaj (Informacja / Ważne), opcjonalny przycisk z linkiem (strona panelu `/…` albo `https://`), okres od–do i opcję zamykania.
- Odbiorcy: wszystkie sklepy, sklepy na wybranych planach albo wybrane sklepy (wyszukiwarka, maks. 500).
- Panel sklepu pokazuje do 3 aktywnych komunikatów nad stronami, ważne jako pierwsze. Każda osoba z zespołu zamyka komunikat dla siebie.
- Backend: migracja V125 (`platform_announcements`, `platform_announcement_dismissals`), moduł `announcements`, zmiany tylko dla PLATFORM_ADMIN, wpisy w dzienniku zdarzeń (`admin.announcement.*`). Dane sklepu bierzemy z kontekstu najemcy, nie z żądania.
- Testy: `AnnouncementsIT` 2/2, `ModularityTests` OK, panel sklepu 225/225 (2 nowe), admin 3/3, oba buildy OK. Sprawdzone w przeglądarce na komputerze i telefonie: tworzenie, wybór sklepu, pasek w panelu, zamknięcie zostaje po odświeżeniu, brak poziomego przewijania.
## Panel sklepu: przegląd wszystkich widoków (28.12.2026)

- Przejrzane 70 widoków panelu sklepu (63 strony sklepu + konto, lista sklepów, powiadomienia, nowy sklep) na komputerze (1440 px) i telefonie (390 px): bez błędów API, po poprawkach bez przewijania w poziomie.
- Nagłówki stron zgodne z pozycją w menu: zakładki pod tytułem są w panelu ukryte (menu boczne pełni ich rolę), więc „Promocje” nad kodami, kartami i punktami oraz „Strony i blog” nad FAQ, SEO, Menu i Przekierowaniami nie mówiły, gdzie się jest. Teraz: Promocje czasowe, Rabaty i kody, Karty podarunkowe, Program lojalnościowy; Strony, Blog, Kontakt, FAQ, SEO i Google, Menu sklepu, Przekierowania — każda z własnym krótkim opisem.
- Dziennik zdarzeń: 52 akcje sklepu pokazywały surowy kod (np. `orders.discount_code.unique_generated`). Dodane polskie nazwy i ikony (klucze API, webhooki, automatyzacje, karty podarunkowe, lojalność, tłumaczenia, waluty, języki, pliki do pobrania, edycja zamówienia, widoki list, zgłoszenia, e-maile automatyczne).
- Rabaty i kody na telefonie: filtr statusu (Wszystkie / Aktywne / Zaplanowane / Zakończone) wychodził poza ekran — teraz przewija się w swoim pasku.
- Testy: `ng test merchant-dashboard` 223/223, build OK, ponowny przegląd Playwright 70 widoków × 2 rozdzielczości — bez przepełnień i błędów.
## Admin platformy: przegląd wszystkich stron (2026-12-28)
- Zrzuty wszystkich 23 widoków admina (lista i szczegóły sklepu oraz użytkownika) na komputerze (1440 px) i telefonie (390 px). Żadna strona nie zwraca błędów API. Błędy 429 w samym teście wynikały z limitu żądań, bo skrypt przeładowywał aplikację wiele razy pod rząd.
- Stripe na telefonie wychodził poza ekran: jednokolumnowa siatka (`grid` bez szablonu kolumn) rozciągała się do szerokości nierozdzielnego adresu webhooka. Dodane `grid-cols-1` (`minmax(0,1fr)`) tu i zapobiegawczo w pozostałych siatkach admina (Blog, Logowanie przez Google, Tryb serwisowy, Przegląd, Operatorzy płatności, Zgłoszenie, Faktury, Zespół, Integracja).
- Faktury: ostrzeżenie o wyłączonym fakturowaniu podaje teraz nazwy zmiennych (`BILLING_FAKTUROWNIA_DOMAIN`, `BILLING_FAKTUROWNIA_TOKEN`) i odnośnik do Ustawień zamiast nazwy właściwości Springa.
- Dziennik zdarzeń: wykonawca opisany po polsku (Użytkownik, Zespół platformy, System, Niezalogowany) z odnośnikiem do konta. Obiekty mają polskie nazwy i odnośniki do użytkownika, sklepu lub zgłoszenia.
- Build admina OK, testy jednostkowe 3/3, ponowne sprawdzenie w Playwright: na telefonie nic nie wychodzi poza ekran.
## Admin platformy: Ustawienia (2026-12-28)
- Nowa strona `/ustawienia` w panelu admina zastąpiła ostatnią pozycję „wkrótce”. Na górze są linki do ustawień, które zmienia się w panelu: Stripe, operatorzy płatności, logowanie przez Google, plany, tryb serwisowy, retencja dziennika.
- Niżej jest konfiguracja instalacji tylko do odczytu, w sekcjach: Adresy, Poczta, Dane operatora, Subskrypcje (plan próbny, przypomnienia, karencja, 60 dni obsługi posprzedażowej, VAT, faktury), Bezpieczeństwo (MFA zespołu, sesje, blokada logowania, klucze szyfrowania, limit sklepów), Usługi (pliki, CAPTCHA, push, AI, cache witryn) i Środowisko (profil, symulatory). Przy każdej wartości jest nazwa zmiennej środowiskowej, którą się ją zmienia.
- Backend: `admin/PlatformSettings` (`GET /api/v1/admin/settings`) czyta wartości ze Spring `Environment` i `Binder`. Sekrety (klucze szyfrowania, tokeny Cloudflare, Fakturowni i Anthropic, klucze VAPID) są zwracane tylko jako „Ustawione” albo „Nie ustawione”.
- Testy: `PlatformSettingsIT` 2/2 (właściciel sklepu dostaje 403, admin dostaje „60 dni”, klucze szyfrowania nie trafiają do odpowiedzi, formatowanie czasu i procentów), `ModularityTests` OK, build i testy jednostkowe admina OK, zrzuty Playwright.
## Admin platformy: Integracje (2026-12-28)
- Nowa strona `/integracje` w panelu admina (zamiast „wkrótce”). Pokazuje integracje pogrupowane w kategorie: płatności online (Stripe, Tpay, PayU, Przelewy24), wysyłka (InPost, Furgonetka, Apaczka), sprzedaż wielokanałowa (Allegro, BaseLinker), faktury (Fakturownia), konta klientów (logowanie przez Google), dla programistów (klucze API, webhooki). Przy każdej: ile sklepów podłączyło, ile ma włączoną, ile wymaga uwagi. Symulatory dev widać tylko wtedy, gdy ktoś ich używa.
- `/integracje/:key` to lista sklepów z daną integracją: najpierw problemy, potem włączone. Kolumny: stan, uwagi (np. niezweryfikowane konto, błąd ostatniej synchronizacji, nieudane faktury z 7 dni, nieudane dostawy webhooków z 24 h), tryb testowy lub sandbox, ostatnia aktywność. Wiersz prowadzi do karty sklepu.
- Backend: `admin/IntegrationsOverview` (`GET /api/v1/admin/integrations`, `GET /api/v1/admin/integrations/{key}`) czyta dane wszystkich sklepów przez `TenantContext.callAsSystem`. Zwraca tylko stan połączeń, nigdy kluczy, tokenów, adresów webhooków ani treści.
- Loga marek z panelu sprzedawcy są też w assetach admina (`/brands`).
- Testy: `IntegrationsOverviewIT` 1/1 (właściciel sklepu dostaje 403, admin widzi integrację i problem, w odpowiedzi nie ma sekretu ani tokenu, nieznany klucz daje 404), `ModularityTests` OK, build admina OK, testy jednostkowe admina 3/3, zrzuty Playwright listy i szczegółów.
## Admin: Motywy (szablony platformy i ich dostępność)

- V124 `platform_template_settings` (kod szablonu, `available`). Brak wiersza = szablon dostępny.
- `TemplateAvailability` (moduł themes): ukryty szablon znika z galerii sprzedawcy (`GET /tenants/{t}/theme`) i z kreatora nowego sklepu (`GET /api/v1/template-availability`). Wybór ukrytego kończy się błędem `THEME_UNAVAILABLE`. Sklep, który już go używa (szkic lub opublikowany), nadal widzi go w galerii, może go zapisać i opublikować. Domyślnego szablonu (Velmira) nie da się ukryć (`TEMPLATE_DEFAULT`).
- Admin: `GET /api/v1/admin/templates` (nazwa, opis, kolory, wersja pakietu, liczba sekcji, liczba sklepów, dostępność, domyślny) i `PUT /api/v1/admin/templates/{code}/availability` (tylko PLATFORM_ADMIN, audyt `admin.template.hidden|shown`).
- Panel admina: strona „Motywy” (już nie „wkrótce”) z podglądami szablonów, linkiem do przykładowego sklepu i przyciskiem „Ukryj w galerii” / „Przywróć w galerii” (z potwierdzeniem).
- Poprawka: `ThemeUsage` liczy także sklepy, które nigdy nie wybrały szablonu (mają domyślny). Wcześniej galeria i admin zaniżały liczbę sklepów na Velmirze.
- Testy: `TemplateAvailabilityIT`, `ThemeIT` 5/5, `TemplateDocsIT` 7/7, `ModularityTests`, build admina i panelu, testy jednostkowe admin 3/3 i panelu 223/223, przepływ E2E (ukryj i przywróć) w Playwright na lokalnym stosie.
## Admin: liczniki w menu (Zgłoszenia, Wiadomości)

- `GET /api/v1/admin/support-tickets/summary` → `{open}` (zgłoszenia czekające na zespół). Wiadomości korzystają z istniejącego `/api/v1/admin/contact-messages/summary`.
- Menu admina pokazuje licznik przy „Zgłoszeniach” i „Wiadomościach” (odświeżanie co minutę i po każdej zmianie strony, np. po odpowiedzi). Przy zerze licznika nie ma.
- Testy: `HelpdeskIT` (podsumowanie dla zespołu, 403 dla właściciela sklepu), build admina, zrzut menu z licznikiem na lokalnym stosie.
## Zgłoszenia: sprzedawca ↔ zespół Sklepoo

- Backend: nowy moduł `helpdesk` (V123: `support_tickets`, `support_ticket_messages` z RLS, numeracja od #1001). Statusy: `OPEN` (czeka na zespół), `ANSWERED` (czeka na sklep), `CLOSED` (nowa wiadomość otwiera ponownie). Kategorie: konto, plan i rozliczenia, sklep, płatności, wysyłka, integracje, inne.
- API sprzedawcy (`STORE_READ`, każdy członek zespołu sklepu): `GET/POST /api/v1/tenants/{t}/support-tickets`, `GET …/{id}`, `POST …/{id}/messages`, `POST …/{id}/close`. Limity: 10 zgłoszeń i 60 odpowiedzi na godzinę na osobę.
- API zespołu: `GET /api/v1/admin/support-tickets` (filtr stanu, szukanie po numerze, temacie, sklepie, e-mailu; liczniki), `GET …/{id}`, `POST …/{id}/messages`, `PUT …/{id}/closed`. Audyt: `admin.support.replied|closed|reopened`, `support_ticket.created|closed`.
- E-maile (po zatwierdzeniu transakcji): wiadomość sklepu → `shopivo.support.recipient` (domyślnie adres kontaktowy) z linkiem do admina; odpowiedź zespołu → autor zgłoszenia z linkiem do panelu sklepu. Sklep widzi u pracowników tylko imię. Temat bez znaków sterujących (nagłówki e-maili).
- Panel sprzedawcy: „Zgłoszenia” na dole menu (obok Ustawień, „Centrum pomocy” zostaje dla poradników), lista z filtrami, okno nowego zgłoszenia, rozmowa z odpowiedzią i zamykaniem.
- Admin: „Zgłoszenia” (już nie „wkrótce”), lista z licznikami, domyślnie „Czekają na nas”, rozmowa z panelem bocznym (sklep, autor), zamykanie i ponowne otwieranie.
- Testy: `HelpdeskIT` (walidacja, izolacja sklepów, e-maile w obie strony, statusy, audyt), `PlatformAdminIT` 6/6, `ModularityTests` 2/2, build obu paneli, testy jednostkowe admin 3/3 i panelu 223/223, przepływ E2E w Playwright na lokalnym stosie ze zrzutami.
## Admin platformy: stan systemu i okna potwierdzeń

- Nowy `GET /api/v1/admin/system-status` (`admin/SystemStatus.java`, dla całego zespołu platformy): ping bazy i Redisa z czasem odpowiedzi oraz 6 kolejek w tle (publikacje zdarzeń Spring Modulith, powiadomienia operatorów płatności, webhooki sprzedawców, newslettery, faktury zamówień, faktury subskrypcji): liczba oczekujących, najstarsze oczekujące, błędy z 24 h. Ostrzeżenie, gdy coś czeka ponad godzinę albo były błędy. Tylko liczby i daty, bez treści ani danych osobowych.
- Panel admina: strona „Stan systemu” (`/stan-systemu`), pozycja w menu nie jest już oznaczona „wkrótce”.
- `shared-ui`: `ConfirmService` + `<sv-confirm-outlet>` (w `app-shell`), okno potwierdzenia w stylu aplikacji. Zamienione wszystkie systemowe `confirm()` w adminie: blokada konta, usunięcie artykułu bloga, klucz Stripe (zmiana konta i usunięcie), skrócenie okresu przechowywania dziennika.
- Testy: `PlatformAdminIT` 6/6 (nowy `staffSeesSystemStatus`), `ModularityTests` 2/2, `ng build platform-admin` i `merchant-dashboard` OK, testy jednostkowe admina 3/3, zrzuty strony i okna na lokalnym stosie.
## Admin platformy: okres przechowywania dziennika w `sv-select`

- `audit.page.ts`: natywny `<select>` okresu przechowywania wpisów zamieniony na `sv-select` (te same wartości, `null` = bez limitu, zablokowany dla wsparcia). W panelu admina nie ma już natywnych selectów.
- Sprawdzone: `ng build platform-admin` OK, testy jednostkowe admina, zrzut rozwiniętej listy na lokalnym stosie.
## Landing: ilustrowane sekcje dla Zacznij sprzedawać, Przenieś sklep i Kreator sklepu

- `frontend/libs/landing/src/capabilities.ts`: blok `reports` (po 6 pozycji) dla `zacznij-sprzedawac` („Od rejestracji do pierwszego zamówienia”), `przenies-sklep` („Przenosiny bez przepisywania katalogu”) i `kreator-sklepu` („Edytor, w którym klikasz w sam sklep”). Teksty sprawdzone w kodzie: lista braków przed publikacją (`StorePublishCheck` i kontrole modułów), import CSV produktów (podgląd, SKU, 5 MB, szablon) i klientów (tylko e-mail, zgoda po potwierdzeniu, 10 000 wierszy), przekierowania 301, domena z CNAME/TXT i automatycznym HTTPS, edytor szablonu (edycja na podglądzie, ukrywanie i kolejność sekcji, paleta i kolory sekcji, szkic, cofnij/ponów, historia publikacji, przykładowe produkty szablonu).
- 18 nowych ziarnistych ilustracji SVG w `frontend/libs/landing/assets/{start,przenies,kreator}/`.
- Sprawdzone: `ng build storefront` OK, trzy strony i grafiki odpowiadają 200 na lokalnym SSR, zrzuty sekcji.
## Admin platformy: faktury za subskrypcje

- Backend (`PlatformInvoices`, `AdminBillingController`):
  - `GET /api/v1/admin/billing/invoices?status=&q=&page=&size=`: opłacone płatności wszystkich sklepów z fakturą (numer, podgląd, PDF, błąd, liczba prób), filtr statusu `ISSUED | PENDING | FAILED | MISSING`, wyszukiwanie po sklepie, numerze płatności i faktury, liczniki statusów i flaga, czy fakturowanie jest włączone na serwerze;
  - `POST /api/v1/admin/billing/invoices/{chargeId}/retry` (tylko administrator): zeruje licznik prób i od razu wysyła fakturę do Fakturowni (np. po poprawie danych firmy sklepu), wpis `admin.billing.invoice_retry`; błędy: `INVOICING_DISABLED`, `INVOICE_ALREADY_ISSUED`, `CHARGE_NOT_INVOICEABLE`. Duplikat dalej blokuje sama Fakturownia (`oid_unique`).
- Panel admina: strona `/faktury` w „Rozliczeniach”: ostrzeżenie, gdy fakturowanie jest wyłączone, 4 liczniki, wyszukiwarka i filtr, tabela z linkami do faktury i PDF, powodem błędu i przyciskiem „Wystaw ponownie”. Ikona „Plany i limity” zmieniona, żeby nie dublować ikony faktur.
- Testy: `SubscriptionInvoicesIT` rozszerzony (lista pokazuje błąd z powodem, wsparcie widzi listę, ale ponowienie daje 403, sprzedawca 403, ponowienie przez administratora wywołuje Fakturownię jeszcze raz i trafia do dziennika), `PlatformAdminIT` 5/5; `ng build platform-admin` OK; testy jednostkowe admina; zrzut na lokalnym stosie (lokalnie fakturowanie wyłączone, więc lista jest pusta).
## Admin platformy: szczegóły użytkownika

- Backend:
  - `GET /api/v1/admin/users/{id}`: konto i sklepy, do których należy (rola, status członkostwa, od kiedy; odczyt między sklepami przez `callAsSystem`);
  - `POST /api/v1/admin/users/{id}/password-reset` (wsparcie i administrator): link do zmiany hasła trafia tylko na skrzynkę właściciela konta, limit 3 na godzinę na konto, wpis `admin.user.password_reset_sent`; konto zablokowane lub usunięte dostaje `ACCOUNT_INACTIVE`;
  - `POST /api/v1/admin/users/{id}/mfa-reset` (tylko administrator): usuwa sekret TOTP i kody zapasowe, kończy wszystkie sesje konta, wpis `admin.user.mfa_reset`; nie na własnym koncie (`CANNOT_RESET_OWN_MFA`), bez włączonej weryfikacji `MFA_NOT_ENABLED`.
- Panel admina: `/uzytkownicy/:id` (link z listy): nagłówek ze statusem, sklepy z linkami do kart sklepów, karta „Logowanie” (e-mail potwierdzony, ostatnie logowanie, weryfikacja dwuetapowa, rola w zespole), okna potwierdzeń dla linku do hasła, wyłączenia weryfikacji i blokady.
- Testy: `PlatformAdminIT` 5/5 (nowy `staffHelpsWithAccounts`: link przychodzi e-mailem, po wyłączeniu 2FA stara sesja daje 401 a logowanie wymaga tylko hasła, wsparcie dostaje 403 na wyłączenie 2FA), `MfaIT`, `PlatformStaffMfaIT`, `AuthenticationFlowIT` bez zmian; `ng build platform-admin` OK; testy jednostkowe admina; zrzut na lokalnym stosie.
## Admin platformy: zespół platformy

- Backend (`AdminController`, zmiany tylko dla PLATFORM_ADMIN, każda zmiana w dzienniku z rolą przed i po):
  - `GET /api/v1/admin/staff`: lista osób z rolą platformy;
  - `POST /api/v1/admin/staff {email, role}`: rola dla istniejącego, aktywnego konta z potwierdzonym e-mailem (błędy `STAFF_ACCOUNT_NOT_FOUND`, `STAFF_ACCOUNT_INACTIVE`, `ALREADY_STAFF`);
  - `PUT /api/v1/admin/staff/{id} {role}` i `DELETE /api/v1/admin/staff/{id}`;
  - nie można zmienić własnej roli (`CANNOT_CHANGE_OWN_ROLE`) ani zostawić platformy bez aktywnego administratora (`LAST_PLATFORM_ADMIN`, sprawdzane w tej samej transakcji);
  - rola działa od następnego żądania (filtr sesji czyta ją z bazy), bez ponownego logowania.
- Panel admina: strona `/zespol` w menu „Platforma”: opis ról, tabela (rola, weryfikacja dwuetapowa, ostatnie logowanie), okna „Dodaj osobę”, „Zmień rolę”, „Odbierz dostęp”.
- Testy: `PlatformAdminIT` 4/4 (nowy `adminManagesPlatformStaff`: wsparcie widzi, ale nie zmienia, odebranie dostępu działa od razu); `ng build platform-admin` OK; zrzut na lokalnym stosie.
## Admin platformy: karta sklepu

- Backend: `GET /api/v1/admin/tenants/{id}/details` (`TenantFacts`, odczyt jako system, tylko zapytania agregujące):
  - liczniki: produkty (bez zarchiwizowanych) i aktywne, zamówienia łącznie i z 30 dni, sprzedaż z 30 dni (opłacone, bez anulowanych, w walucie sklepu), klienci, data ostatniego zamówienia;
  - zespół sklepu (e-mail, imię, rola, status) i domeny (bez usuniętych);
  - adres witryny (`storeUrl`).
- Panel admina: nowa strona `/sklepy/:id`, a nazwa na liście sklepów prowadzi do niej:
  - nagłówek ze statusem, „Otwórz sklep”, „Zawieś” / „Przywróć” (tylko PLATFORM_ADMIN), powód zawieszenia;
  - 4 liczniki, zespół, ostatnie zdarzenia z dziennika, subskrypcja (plan, status, koniec próby/okresu, zaległość), dane sklepu, domeny.
- „Zarządzaj subskrypcją” otwiera `/subskrypcje?sklep=<id>` z oknem szczegółów tego sklepu.
- Testy: `PlatformAdminIT` 3/3 (nowy `storeCardShowsCountsTeamAndDomains`, także 403 dla sprzedawcy); `ng build platform-admin` OK; testy panelu admina 3/3; zrzut na lokalnym stosie.
## E2E: kody jednorazowe w kasie sklepu

- Nowy test `frontend/e2e/discount-unique.spec.ts` sprawdza cały przepływ w przeglądarce:
  - panel: rabat KARTA10, partia 5 kodów „PACZKA-…” w oknie „Utwórz kody jednorazowe”, wyłączenie kodu głównego;
  - sklep: dwóch klientów wpisuje ten sam kod (małymi literami też działa), trzeci wpisuje KARTA10 i dostaje odmowę;
  - pierwsze zamówienie przechodzi z rabatem 10% (68,91 zł), drugie z tym samym kodem zostaje odrzucone komunikatem „został już wykorzystany”;
  - panel: 1 z 5 kodów wykorzystany, wiersz kodu ma link do zamówienia.
- Wynik: 1/1 przeszedł (lokalny stos: backend dev, panel :4200, SSR :4000).
- E-maile sklepów: sprawdzone, że nagłówek już używa ikony i nazwy sklepu (`StoreEmailBranding`); szablony mają tylko logo tekstowe, więc innego logo do pokazania nie ma.
## Landing: /funkcje/sprzedaz-mobilna z ilustrowaną sekcją

- `capabilities.ts`: blok `reports` „Sklep, który da się obsłużyć kciukiem” z 6 opisami, każdy sprawdzony w kodzie:
  - menu i katalog: wysuwane menu szablonów, filtry bez przeładowania z adresem do udostępnienia;
  - wybór wariantu: dostępność wariantu, „Powiadom, gdy wróci”, zdjęcia w rozmiarze dla ekranu;
  - koszyk: wysuwany koszyk i ulubione, pasek do darmowej dostawy;
  - kasa: zakup bez konta lub przez Google, wyszukiwanie paczkomatu, telefon z flagą kraju, wybór kraju;
  - linki: do produktów i kategorii, link z kodem rabatowym, QR z karty do druku;
  - panel na telefonie: instalacja na ekranie głównym i powiadomienia push o zamówieniu.
- 6 nowych ilustracji `assets/mobilna/*.svg` w tym samym ziarnistym stylu co pozostałe strony funkcji.
- Sprawdzone: build storefront OK, strona zwraca 200, zrzuty na desktopie i telefonie 390 px.
## Lojalność: ustawienia bez pola `inStore` znów walidowane (422 zamiast 400)

- `Loyalty.Settings.inStore` było typu `boolean`. Żądanie bez tego pola (klient sprzed dodania sprzedaży stacjonarnej, zewnętrzne API) Jackson odrzucał przed walidacją jako 400 „nieczytelne żądanie”.
- Teraz brak pola oznacza „sprzedaż stacjonarna wyłączona” (`Boolean` normalizowane w konstruktorze rekordu do `true`/`false`), a błędne wartości dostają zwykłe komunikaty walidacji (422).
- Testy: `LoyaltyIT` 1/1 (wcześniej czerwony), `DiscountCodesIT` 2/2.
## Rabaty: kody jednorazowe w partii (do kart z różnymi kodami)

- **Backend:**
  - V122 dodaje `discount_unique_codes` (RLS, kod unikalny w sklepie, `used_at` i `order_id`), `discount_codes.unique_only` oraz `carts.discount_unique_code_id`.
  - Partia: 1–1000 kodów naraz, do 10 000 na rabat, format `PREFIKS-XXXXXXXX` z alfabetu bez znaków, które łatwo pomylić; losowanie przez `SecureRandom`.
  - Kod jednorazowy nie może powtórzyć kodu rabatu ani innego kodu jednorazowego; kod rabatu też nie może powtórzyć kodu jednorazowego.
  - API: `GET/POST/DELETE /discount-codes/{id}/unique-codes`. POST tworzy kody i/lub przełącza „działa też kod główny”, DELETE usuwa tylko wolne kody. Dostęp `PRODUCTS_READ`/`PRODUCTS_WRITE`, plan `MARKETING_TOOLS`, wpisy w audycie.
  - Kasa: wpisany kod jednorazowy działa na warunkach swojego rabatu, a klient i zamówienie widzą ten konkretny kod.
  - Użycie jest oznaczane w tej samej transakcji, co zamówienie, warunkowym `update … where used_at is null`. Drugi koszyk z tym samym kodem dostaje 409 „został już wykorzystany”, więc kod nie zadziała dwa razy nawet przy dwóch kasach naraz.
  - Anulowanie zamówienia zwalnia kod; licznik i limit rabatu liczą też kody jednorazowe. Przy `unique_only` kod główny nie jest przyjmowany.
  - Przypomnienie o porzuconym koszyku przenosi kod jednorazowy do nowego koszyka.
- **Panel:**
  - Edycja rabatu ma sekcję „Kody jednorazowe” z oknem: liczniki (utworzone, wykorzystane, wolne), tworzenie partii z początkiem kodu i przykładem, przełącznik „Kod X też działa”, lista z numerem zamówienia (link), pobranie CSV (BOM, średniki), usuwanie wolnych z potwierdzeniem oraz „Drukuj karty”.
  - Karta do druku ma wybór „Ten sam kod na każdej karcie” albo „Kody jednorazowe — każda karta z innym kodem”, z zakresem „od kodu nr” i liczbą kart. Każda karta dostaje własny QR `?kod=`, a ostatni arkusz A4 zachowuje siatkę z pustymi polami.
  - Na liście rabatów obok opisu widać liczbę kodów jednorazowych.
- **Testy:**
  - `DiscountCodesIT.singleUseCodesWorkOnceEach`: walidacja, 50 unikalnych kodów, wyłączony kod główny, jedno użycie, drugi koszyk 409, numer zamówienia na liście, konflikt z kodem rabatu, zwolnienie po anulowaniu, ponowne włączenie kodu głównego, usuwanie wolnych, dostęp z obcego konta.
  - `DiscountCodesIT` 2/2. Powiązane IT (`OrdersIT`, `GiftCardsIT`, `RetentionEmailsIT`, `CurrenciesIT`, `PlanFeaturesIT`, `LoyaltyIT`): 34 testy, 1 błąd w `LoyaltyIT`. Asercja oczekuje 422 przy złych ustawieniach lojalności, a dostaje 400 (brak pola `inStore`). To kod lojalności, nie zmieniany tutaj, i jest do sprawdzenia osobno.
  - Panel 223/223 (nowe: wydruk z różnymi kodami, CSV); build OK.
  - Na żywo: 40 kodów `KARTA-…`, wydruk 4 na A4 dał 40 kart z 40 różnymi kodami.
- Nie sprawdzono na żywo w sklepie: wpisania kodu jednorazowego w kasie przez przeglądarkę (sprawdzone testem integracyjnym przez API sklepu).
## Rabaty i kody: nowa lista, karta rabatowa do druku, link z kodem

- **Lista** (`promotions/discount-codes.page.ts`):
  - podsumowanie z prawdziwych danych: aktywne, zaplanowane, kody do wpisania, wykorzystania łącznie;
  - filtr statusu (Wszystkie / Aktywne / Zaplanowane / Zakończone, z licznikami) i wyszukiwarka po kodzie, nazwie i opisie;
  - kolumny: Ważność (od–do, bez daty końca, zakończony) i Wykorzystanie z paskiem, gdy jest limit;
  - kod pisany czcionką o stałej szerokości, z przyciskiem kopiowania; rabaty automatyczne mają etykietę „Automatyczny”;
  - menu wiersza: Kopiuj kod, Kopiuj link z kodem, Karta do druku, Duplikuj, Włącz/Wyłącz, Usuń. Duplikat dostaje nowy losowy kod, startuje wyłączony i otwiera się w edytorze. Do duplikowania i przełączania służy wspólne `toInput()`.
- **Karta do druku** (`discount-card.ts` + `discount-print.ts`, dostępna z listy i z bocznego panelu edytora w sekcji „Udostępnij”):
  - wzory: Klasyczny, Kupon (z linią perforacji), Kolor i Ciemny; 6 kolorów albo własny, tekst zawsze czytelny na kolorze;
  - logo: ikona sklepu (favicon), obraz z biblioteki Wyglądu sklepu, inicjał sklepu albo tylko nazwa;
  - wartość i dopisek z rabatu (np. „−15%” / „na całe zamówienie”), z możliwością zmiany; własna wiadomość;
  - warunki rabatu pokazują tylko to, co rabat naprawdę ustawia (minimalny zakup, wybrane produkty, bez przecen, raz na klienta, ważność);
  - kod QR do sklepu z linkiem `?kod=`;
  - formaty: ulotka A6, 4 × A6 na arkuszu A4 i karta 85 × 55 mm (10 na A4), oba arkusze z liniami cięcia; liczba kart lub arkuszy;
  - podgląd jest tym samym dokumentem, który idzie do druku; tekst wpisany przez sprzedawcę jest zabezpieczony przed wstrzyknięciem HTML, a obrazy przyjmowane są tylko z adresów http(s) i data:image;
  - ostrzega, gdy kod jest wyłączony, po terminie albo wykorzystany, oraz gdy sklep nie jest opublikowany;
  - wybory zapamiętują się dla każdego sklepu w przeglądarce.
- **Sklep** (`runtime/shop.js`): link z `?kod=KOD` zapamiętuje kod, usuwa go z adresu i pokazuje komunikat. Przy kasie kod wpisuje się sam, jeśli w koszyku nie ma jeszcze kodu; niespełnione warunki pokazują zwykły komunikat pod polem. Nieprawidłowy parametr jest pomijany.
- **Testy:**
  - panel 221/221, w tym nowe `discount-card.spec.ts`: ucieczka znaków, formaty, bezpieczne obrazy, słowa i warunki na karcie, `toInput`;
  - runtime 4/4, w tym 2 nowe testy `?kod=`;
  - storefront 154/154; build panelu OK.
- Zrzuty: lista, menu, 4 wzory, karta 85 × 55 i wydruk A4.
- Nie sprawdzono na żywo w sklepie: przejścia od zeskanowania QR do kasy z produktem (sprawdzone tylko testami skryptu).
## Plansza wyboru planu po końcu okresu próbnego / subskrypcji (ciemny motyw, nowy układ)

- `subscription-offer.ts`: tło z tokenu `--color-canvas` zamiast jasnego `rgb(246 247 249)` na sztywno, więc w ciemnym motywie plansza jest ciemna.
- Nowy układ: logo Sklepoo i przycisk zamknięcia w górnym pasku. Spokojna etykieta powodu (obramowana, z czerwoną kropką). Tekst w dwóch akapitach: co się dzieje i co jest zachowane.
- Komunikat o braku płatności lub uprawnień jest teraz `sv-alert` nad planami, a nie dopiskiem pod nimi.
- Karty: wyróżniony plan ma obwódkę i etykietę w kolorze tekstu (bez niebieskiego), przycisk „Wybierz …” stoi pod ceną, a niedostępne funkcje mają kreskę zamiast krzyżyka.
- Zakładka „Rocznie” pokazuje prawdziwą największą oszczędność wyliczoną z cen planów (np. „taniej do 16%”).
- „Przejdź do panelu i obsłuż zamówienia” jest teraz przyciskiem `ghost`.
- Testy panelu 214/214, tsc OK. Sprawdzone zrzutami: ciemny, jasny i telefon (sklep z wygasłym okresem próbnym).
## Landing: „Strony i blog sklepu” z ilustrowanymi sekcjami

- `/funkcje/strony-i-blog` dostała blok „Treści, które prowadzą do zakupu” (6 sekcji): strony z wzorów (galeria, podgląd
  urządzeń, własny adres), dokumenty prawne (regulamin, prywatność, zwroty, dostawa; status braków; uwaga o prawniku),
  wpisy na blogu (okładka, zdjęcia z opisem, cytaty, karty produktów, kategorie, tagi, autor), publikacja teraz/później/
  szkic i blog widoczny dopiero z pierwszym wpisem, FAQ w tematach i kontakt z formularzem, menu do 12 pozycji,
  przekierowania 301, weryfikacja Google i Bing.
- Fakty z `features/content/*` (starter-pages, legal-documents, content-edit, post-edit, faq-manager, contact-editor,
  navigation-editor, content.page, seo-google).
- 6 nowych ilustracji w stylu działów (`libs/landing/assets/strony/`).

Testy: storefront tsc, build i testy 154/154; zrzut sekcji bez uszkodzonych obrazów.
## Landing: „Faktury” z ilustrowanymi sekcjami

- `/funkcje/faktury` dostała blok „Faktura do zamówienia bez przepisywania” (6 sekcji): połączenie z Fakturownią
  (adres konta, token zaszyfrowany, licznik, odłączenie), kiedy wystawiać (po opłaceniu, pobranie po realizacji,
  albo ręcznie), dla kogo (każde zamówienie albo firma i NIP), kwoty jak w zamówieniu (brutto po rabatach, VAT z
  produktu, dostawa i pobranie osobno), jedna faktura na zamówienie (`oid_unique`, ponowna próba, podgląd), wysyłka
  e-mailem z Fakturowni.
- Fakty z `invoicing/Invoicing.java`, `InvoiceListener`, `sales/invoicing.ts`, `sales/order-invoice.ts`.
- 6 nowych ilustracji w stylu działów (`libs/landing/assets/faktury/`).

Testy: storefront tsc, build i testy 154/154; zrzut sekcji bez uszkodzonych obrazów.
## Landing: „Operatorzy płatności” z ilustrowanymi sekcjami

- `/funkcje/operatorzy-platnosci` dostała blok „Płatności online od podłączenia do zwrotu” (6 sekcji): jeden operator na
  sklep (Stripe, Przelewy24, PayU, Tpay), Stripe przez kreator Connect z weryfikacją i metodami, klucze Przelewy24/PayU/Tpay
  tylko do zapisu ze sprawdzeniem połączenia, tryb testowy, potwierdzenie płatności (podpis, zgodność kwoty i waluty,
  okresowe sprawdzanie, płatność za anulowane zamówienie do zwrotu), zwroty częściowe z panelu (dziś Stripe).
- Fakty z `sales/online-payments.ts`, `online-payments-api.ts`, `StorePaymentNotifications`, `StoreRefunds`.
- 6 nowych ilustracji w stylu działów (`libs/landing/assets/operatorzy/`).

Testy: storefront tsc, build i testy OK; zrzut sekcji bez uszkodzonych obrazów.
## Landing: „Koszyk i płatności” z ilustrowanymi sekcjami

- `/funkcje/koszyk-i-platnosci` dostała blok „Od koszyka do opłaconego zamówienia” (6 sekcji): zasady koszyka (minimum,
  limit sztuk, kody, podpowiedzi), formularz zamówienia (telefon, dane do faktury, uwagi, zgoda), zakup na prezent
  (pakowanie, liścik, karta podarunkowa), sposoby płatności (Stripe, Przelewy24, PayU, Tpay, przelew z terminem
  i anulowaniem, pobranie), porzucone koszyki (tylko za zgodą, jedno przypomnienie, wyniki z 30 dni), przerwa
  w zamówieniach i weryfikacja wieku.
- Fakty sprawdzone w `store/commerce/checkout.page.ts`, `sales/payments.page.ts`, `sales/online-payments.ts`,
  `sales/cart-recovery.page.ts` i bramkach płatności w backendzie.
- 6 nowych ilustracji w stylu działów (`libs/landing/assets/koszyk/`).

Testy: storefront tsc, build i testy OK; zrzut sekcji bez uszkodzonych obrazów.
## Landing: „Konta klientów” z ilustrowanymi sekcjami

- `/funkcje/konta-klientow` dostała blok sekcji „Od pierwszego zakupu do stałego klienta” (6 sekcji): gość albo konto
  (tryby Opcjonalne / Wymagane / Wyłączone), rejestracja z potwierdzeniem e-maila, reset hasła i Google, zamówienia z
  ponowną płatnością i zapisane adresy, zwroty i reklamacje z wyborem sztuk, ulubione, opinie i punkty, kartoteka w panelu
  (aktywność, tagi, notatki, CSV, RODO).
- Fakty sprawdzone w kodzie: `StorefrontAccountController` (rejestracja, weryfikacja, reset, adresy, zamówienia, `/pay`
  tylko dla nieopłaconych online, zwroty, ulubione, opinie), `CustomerAccounts.orders` (zamówienia po potwierdzonym
  adresie e-mail, więc także wcześniejsze zakupy gościa), `StorePreferences.AccountMode`, `StorefrontLoyaltyController`,
  `customer-edit.page.ts`, `customers.page.ts`.
- 6 nowych ilustracji w stylu działów (`libs/landing/assets/konta/`).

Testy: storefront tsc i build OK, testy witryny przechodzą; zrzut sekcji bez uszkodzonych obrazów.
## Ciemny motyw w Ustawieniach: bez jasnych wysp

- Sonda w przeglądarce (17 zakładek Ustawień w trybie ciemnym, elementy z jasnym tłem) wskazała elementy z kolorami
  wpisanymi na sztywno: przełącznik i nagłówek tabeli w Zespole, wyszukiwarka, filtry i nagłówek dnia w Dzienniku,
  zakładki w Koszyku i zamówieniu, ikony kart (Sklep i zakupy, Plan, Domeny, Dziennik), kod języka i statusy,
  notka okresu próbnego, podgląd karty przeglądarki przy ikonie sklepu, awatary z inicjałami.
- Kolory zamienione na tokeny motywu (primary-soft, chip, table-head, card, success/warning/danger), więc jasny wygląd
  zostaje, a ciemny dostaje swoje odcienie. Białe tła zostały tylko pod logami operatorów (loga tego wymagają).

Testy: panel 214/214, tsc panelu i platform-admin OK; ponowna sonda bez jasnych elementów poza logami.
## FAQ i Blog: puste nie są włączone i nie da się ich włączyć

- FAQ: bez widocznego pytania przełącznik jest wyłączony i nieaktywny, a backend odrzuca włączenie (`FAQ_EMPTY`).
  Strona /faq i tak pojawiała się dopiero z pytaniami; teraz panel pokazuje to zgodnie z prawdą.
- Blog: bez opublikowanego ani zaplanowanego wpisu przełącznik jest wyłączony i nieaktywny, a backend odrzuca
  włączenie (`BLOG_EMPTY`). Sklep bez opublikowanego wpisu nie ma bloga (/posts → 404, `blogEnabled=false`).
  Podpisany podgląd szkicu działa jak dotąd.
- Strony wbudowane (karty Kontakt/FAQ/Blog): status liczony z treści; Kontakt „Włączona”, gdy ma kanał albo formularz.

Testy: BlogIT, FaqIT, ContactPageIT, ContentIT, ContentTranslationsIT, StorefrontIT — zielone; panel 214/214, tsc OK.
## Strona /funkcje/wysylka-i-logistyka i nowy styl ilustracji

- Wysyłka i logistyka: sześć sekcji (sposoby dostawy, przewoźnicy, paczkomaty w koszyku, darmowa dostawa, przesyłki
  i etykiety, wiele paczek naraz) — opisy zgodne z panelem (sales/shipping, carrier-accounts, order-shipments,
  orders-shipping-bulk, rules, AutoShipments).
- Wszystkie ilustracje sekcji (raporty, newsletter, promocje, katalog, wysylka — 30 plików) przerysowane w stylu
  ilustracji działów: przedmioty zamiast schematów ekranu, ziarno i lekko nierówna kreska (filtr SVG).

Testy: storefront 154/154, tsc bez błędów, build OK; strony sprawdzone zrzutem.
## Strona /funkcje/zamowienia-i-produkty: sześć ilustrowanych sekcji

- Karta produktu, warianty, rodzaje produktów (zestawy, pliki, karty podarunkowe, premiery), magazyn i zmiany zbiorcze,
  zamówienia (kolejki, zamówienie ręczne, edycja, zwroty, faktury) oraz realizacja i pakowanie (skaner EAN/SKU, etykiety) —
  opisy zgodne z panelem. Opis z AI pominięty, bo bez klucza platformy funkcja jest ukryta.
- Ilustracje `libs/landing/assets/katalog/*.svg`.

Testy: storefront 154/154, tsc bez błędów; strona sprawdzona zrzutem z lokalnie zbudowanej witryny.
## Strona /funkcje/rabaty-i-promocje: sześć ilustrowanych sekcji

- Promocje czasowe, cztery rodzaje rabatów, warunki rabatu, kalendarz okazji i grafiki (z banerem i premierami),
  karty podarunkowe oraz program lojalnościowy — opisy zgodne z panelem (zakładka Promocje).
- Krótsza lista „Więcej sposobów na zachętę do zakupu” (pasek darmowej dostawy, porzucone koszyki, kod powitalny, wyniki).
- Ilustracje `libs/landing/assets/promocje/*.svg`.

Testy: storefront 154/154, tsc bez błędów; strona sprawdzona zrzutem z lokalnie zbudowanej witryny.
## Strona /funkcje/newsletter: sześć ilustrowanych sekcji

- Zamiast listy narzędzi: zapis z potwierdzeniem, kampania (wzory, treść, przycisk), grupy odbiorców, test i planowanie,
  wyniki kampanii oraz wiadomości automatyczne (powitanie z kodem, powrót, porzucony koszyk) — opisy zgodne z panelem.
- Ilustracje `libs/landing/assets/newsletter/*.svg`; `Capability.reports[].id` to teraz ścieżka pod `/_sklepo/` (np. `raporty/sprzedaz`).

Testy: storefront 154/154, tsc bez błędów; obie strony sprawdzone zrzutem z lokalnie zbudowanej witryny.
## Strona /funkcje/wyniki-sprzedazy: opis wszystkich raportów z ilustracjami

- Nowa sekcja „Sześć raportów…”: Sprzedaż, Produkty, Klienci, Marketing, Realizacja, Ruch i konwersja — każdy z własną
  ilustracją (`libs/landing/assets/raporty/*.svg`, styl ilustracji z /funkcje) i listą tego, co faktycznie liczą Statystyki w panelu.
- Sekcja wspólnych ustawień: okresy, porównanie z poprzednim okresem lub rokiem wcześniej, „Jak liczymy?”, eksport CSV.
- `Capability.reports` (opcjonalne) i styl `.cap-reports` (naprzemienny układ, na telefonie jedna kolumna).

Testy: storefront 154/154, tsc bez błędów; strona sprawdzona zrzutem (desktop i telefon) z lokalnie zbudowanej witryny.
## Dane firmy: karty „Kto sprzedaje?”

- Karty wyboru formy sprzedaży bez niebieskiego tła: okrągła ikona, znacznik wyboru (radio) w rogu, wybrana karta z ciemną ramką.

Testy: panel 214/214, tsc bez błędów; wygląd sprawdzony zrzutem.
## Pasek przewijania w menu panelu

- Menu boczne i menu sekcji (panel sklepu i panel administratora) mają cienki, ciemny pasek przewijania bez szarego toru i strzałek
  (`.sv-nav-scroll` w `shared-ui/styles/theme.css`); jaśniejszy po najechaniu. Standardowe `scrollbar-width/color` tylko dla Firefoksa,
  bo Chrome po ich ustawieniu ignoruje `::-webkit-scrollbar` (stąd wcześniej strzałki).

Testy: panel 214/214, tsc panelu i panelu administratora bez błędów; wygląd sprawdzony zrzutem w Chromium.
## Logo Sklepoo bez starej kopii w przeglądarce; znak sklepu w każdym e-mailu

- Ikony Sklepoo (`favicon.svg/.ico`, `apple-touch-icon`, `icon-192/512`) mają w adresach `?v=2`: pliki statyczne idą z pamięcią
  podręczną na rok, więc przeglądarki pokazywały stary znak na landingu (nagłówek, karta integracji, ikona karty) i w panelach.
- E-maile sklepu: w nagłówku zawsze znak i nazwa — ikona sklepu, a bez niej kafelek z pierwszą literą nazwy.
  Zwroty i reklamacje pokazują produkty jak zamówienie (zdjęcie z pozycji zamówienia, wariant, ilość).
- `CapturingEmailSender`: ze zmienną `EMAIL_DUMP_DIR` zapisuje każdą wysłaną w testach wiadomość jako HTML (podgląd prawdziwych e-maili).

Testy: `EmailTemplatesTest` 6/6, `ModularityTests` 2/2, `OrdersIT` 25/25, `AccountsIT` 6/6, `AccountPrivacyIT` 3/3 oraz pozostałe IT
e-maili sklepu (koszyki, kody, karty, newsletter, kampanie, pliki, opinie, „powiadom gdy wróci”, wiadomości) bez błędów;
storefront 154/154, panel 214/214, tsc bez błędów.
## E-maile sklepów: wspólny, biały szablon z ikoną i nazwą sklepu

- Wszystkie wiadomości sklepu do klientów (zamówienia, wysyłka, zwroty, porzucone koszyki, newsletter i kampanie, kody
  powitalne i powrotne, karty podarunkowe, „powiadom gdy wróci”, pliki do pobrania, konto klienta, prośba o opinię,
  odpowiedzi na wiadomości) mają jeden układ: białe tło, na górze ikona sklepu (Ustawienia → Ogólne → Ikona sklepu,
  wersja PNG/JPEG, bo klienci poczty nie pokazują SVG) i nazwa, w stopce nazwa, adres sklepu i e-mail kontaktowy.
  Dane daje `stores.StoreEmailBranding` (nowa metoda `StoreIcons.emailIconOf`); wiadomości Sklepoo bez zmian.
- Zdjęcia produktów (główne zdjęcie, adres sklepu `/api/v1/media/...`) w zamówieniach, porzuconym koszyku, prośbie o opinię
  i „produkt wrócił”; bez zdjęcia — jasny kafelek. Wariant pod nazwą.
- Zamówienie: rabat (z kodem) w podsumowaniu, „Do zapłaty” zawsze po karcie podarunkowej, blok z numerem i datą, dostawą
  (adres albo punkt odbioru) i płatnością. Nowe teksty w 6 językach (`email/i18n/orders.*.json`).

Testy: `EmailTemplatesTest` 6/6, `ModularityTests` 2/2, `OrdersIT` 25/25, `AccountsIT` 6/6, `DigitalFilesIT` 1/1, `StoreMessagesIT` 1/1,
`CampaignsIT` 3/3, `NewsletterIT` 2/2, `CartRecoveryIT` 1/1, `GiftCardsIT` 2/2, `RetentionEmailsIT` 3/3, `ReviewsIT` 3/3,
`StockAlertsIT` 1/1, `ContactIT` 3/3, `BillingIT` 10/10.
## E-maile: nowy wygląd i ilustracje

- **Układ** (`email/_layout.html`, `_parts.html`): logo w nagłówku karty (Sklepoo albo nazwa sklepu), nagłówek 26 px, spokojna
  typografia, szerokość 600 px, wersja mobilna (przycisk na całą szerokość, kafelki jeden pod drugim). Bez kolorowego paska na górze karty.
  Stopka platformy z linkami i adresem odbiorcy (`recipient`, ustawiany w `EmailTemplates`). Wiadomości sklepu do klientów są neutralne
  (czarne przyciski, bez logo i ilustracji Sklepoo), żeby pasowały do każdej marki.
- **Elementy:** szczegóły jako wiersze z liniami zamiast szarego pudełka; ostrzeżenie bezpieczeństwa „Nie rozpoznajesz tej zmiany?”;
  pozycje zamówienia z ilością pod nazwą i wyróżnioną sumą; kod rabatowy w przerywanej ramce; pliki do pobrania z przyciskiem;
  podsumowanie sklepu ze sprzedażą w kafelkach.
- **Ilustracje** (nowe, w stylu marki: czarny kontur, kobalt, krem, pomarańcz): źródła SVG w `design/email-art/`, PNG 400×267
  (6–11 KB) w `apps/merchant-dashboard/public/email/` (serwowane z adresu panelu). Przypisanie: potwierdzenie e-maila — `verify`,
  hasło i 2FA — `security`, konto istnieje — `account`, zaproszenie — `team`, subskrypcja — `billing`, podsumowanie — `report`,
  nowe zamówienie dla sprzedawcy — `order`, zgłoszenie zwrotu — `return`, wiadomości, kontakt i opinie — `message`.
- Treść powiadomień o subskrypcji opisuje nowe zasady (sprzedaż wstrzymana, obsługa posprzedażowa przez `billing.after-sales-period`).

Testy: `EmailTemplatesTest` ✔ (nowy test podsumowania, plików i newslettera), `BillingIT` 10/10, `OrdersIT` 25/25, `ContactIT` 3/3,
`RetentionEmailsIT` 3/3, `ReviewsIT` 3/3, `StoreMessagesIT` 1/1, `TeamManagementIT` 4/4, `AuthenticationFlowIT` 13/13.
## Nowy znak Sklepoo wszędzie

Panel, panel administratora i landing korzystały już ze wspólnego znaku (torba, `favicon.svg`, `sv-logo`). Uzupełnione:
- **E-maile platformy** (`email/_layout.html`): zamiast niebieskiego kwadratu znak z torbą jako PNG (`${appUrl}/icon-192.png`, 24×24 —
  klienci poczty nie wyświetlają SVG).
- **Landing** (`libs/landing/assets`): `favicon.ico`, `apple-touch-icon.png`, `icon-192.png`, `icon-512.png` takie jak w panelu; w `<head>`
  dodane `favicon.ico` i `apple-touch-icon`; logo w danych strukturalnych Organization to `icon-512.png` (PNG zamiast SVG).
- Migracja `V119__subscription_access_ended.sql` przeniesiona na `V120` (konflikt numeru z `V119__sklepoo_starter_description.sql`),
  odporna na ponowne uruchomienie (`add column if not exists`, uzupełnianie tylko pustych wartości).

Testy: `EmailTemplatesTest` 4/4, `BillingIT` 10/10, `RetentionEmailsIT` 3/3, `ReviewRegressionIT` 5/5, `StorefrontIT` 4/4; witryna 153/153.
## Koniec subskrypcji: sprzedaż wstrzymana, obsługa posprzedażowa

Zasada: brak płatności → 7 dni karencji (bez zmian) → **60 dni obsługi posprzedażowej** → sklep nieczynny (tylko dane kontaktowe).

**Backend.** `V120__subscription_access_ended.sql` (V119 zajęła równoległa zmiana marki): `subscriptions.access_ended_at` (ustawiane przy wygaśnięciu i natychmiastowym
anulowaniu, czyszczone przy aktywacji; uzupełnione dla istniejących EXPIRED/CANCELED). `billing.after-sales-period` (domyślnie 60d).
`StorefrontAvailabilityPolicy.Mode` = OPEN / AFTER_SALES / CLOSED (`Entitlements.storefrontMode`). W AFTER_SALES katalog, koszyk, kasa,
zapis do newslettera, powiadomienia o dostępności, rekomendacje i odzyskiwanie koszyka zwracają 409 `STORE_SALES_PAUSED`
(`StorefrontTenants.resolveForSale`); konto klienta, status i opłacenie złożonego zamówienia, zwroty, pliki, kontakt, strony i FAQ działają.
`/storefront/store` zwraca pole `sales`; w CLOSED dalej odpowiada (dane sprzedawcy), reszta API 404. Odpowiedzi poza OPEN nie są cache'owane.
Panel: poza `/subscription` dozwolone są zapisy obsługi posprzedażowej (status/opłacenie/zwrot pieniędzy/notatki/pakowanie/faktura/wysyłki
zamówień, etykiety, decyzja i zakończenie zwrotu, wiadomości, usunięcie danych klienta). Funkcje marketingu (seria powitalna, porzucone koszyki,
lojalność, kampanie) i powiadomienia o dostępności są wstrzymane. Widok subskrypcji ma `afterSalesUntil`.

**Witryna (SSR).** W AFTER_SALES strony sprzedażowe pokazują stronę „Sklep nie przyjmuje teraz zamówień” (503, noindex) z e-mailem/telefonem
sprzedawcy, linkiem „Moje konto” i linkami stopki; konto, zamówienie, strony, FAQ i opinie działają. W CLOSED każda strona pokazuje
„Sklep jest nieczynny” (410) z danymi kontaktowymi.

**Panel.** Baner, ekran oferty i okno anulowania mówią o wstrzymaniu sprzedaży i terminie obsługi posprzedażowej zamiast „tylko do odczytu”.

**Regulamin i umowa powierzenia** (`libs/landing/src/legal.ts`): § 5 ust. 3, § 8 ust. 2–4 i pkt 9 ust. 2 opisują nowe zasady.
Do weryfikacji przez prawnika.

**Testy.** `BillingIT` 10/10 (nowy test całego przebiegu AFTER_SALES → CLOSED), `ReviewRegressionIT`, `StorefrontIT`, `StoreTrackingIT` ✔;
witryna 153/153, panel 213/213, tsc 0.

## Listy funkcji na stronie Sklepo: bez kreski nad pierwszym rzędem (2026-12-27)

- W siatkach `.tour-grid` (/funkcje oraz sekcje narzędzi na podstronach funkcji) pierwszy rząd nie ma już linii nad sobą. Na telefonie, gdzie lista ma jedną kolumnę, linii nie ma tylko nad pierwszą pozycją.
- Testy witryny: 151/151 ✔. Zrzuty 1440 px i 390 px sprawdzone.
## Strony /funkcje/wyniki-sprzedazy i /funkcje/newsletter: nowe treści (2026-12-27)

- Obie strony mają przepisane nagłówki, kroki i przykład. Teksty są krótsze, konkretne i opisują tylko to, co jest w panelu.
- Wyniki sprzedaży: sekcja „Wszystkie raporty sklepu w jednym miejscu” z 9 raportami (Przegląd, Sprzedaż, Produkty, Klienci, Ruch w sklepie, Marketing, Realizacja, porównanie z poprzednim okresem, eksport CSV). Wskaźniki pochodzą z etykiet raportów w panelu.
- Newsletter: sekcja „Wszystkie narzędzia newslettera w jednym panelu” z 10 pozycjami (zapis z potwierdzeniem, formularz w szablonie, kampanie, grupy odbiorców, test, planowanie i duplikat, wyniki z UTM, e-maile automatyczne, porzucone koszyki, wypis i eksport CSV).
- Kalkulatory średniego koszyka i darmowej dostawy pokazują wynik w tej samej karcie co kalkulator rabatu: duża kwota i opis pod nią.

| Sprawdzenie | Wynik |
|---|---|
| Testy witryny | 151/151 ✔ |
| Zrzuty 1440 px | sprawdzone |
## Strona /funkcje/rabaty-i-promocje: wszystkie narzędzia promocji, kalkulator (2026-12-27)

- Nowa sekcja „Wszystkie narzędzia promocji w jednym panelu” z 9 narzędziami: promocje czasowe, kody rabatowe, najniższa cena z 30 dni (Omnibus), premiery z odliczaniem, baner kampanii, darmowa dostawa od progu, karty podarunkowe, punkty lojalnościowe i porzucone koszyki. Wcześniej strona opisywała tylko kod i obniżkę. Pole `tools` w `Capability` można dodać także innym podstronom funkcji.
- Kalkulator „Ile zapłaci klient?” pokazuje wynik jak cenę w sklepie: stara cena przekreślona, nowa duża, a pod nimi oszczędność. Wynik jest w osobnej białej karcie.
- Ilustracje kroków na wszystkich podstronach funkcji stoją na jasnym tle w zaokrąglonej ramce (`isolation` + `multiply`). Zniknął jaśniejszy prostokąt wokół rysunku.

| Sprawdzenie | Wynik |
|---|---|
| Testy witryny | 151/151 ✔ |
| Zrzuty 1440 px i 390 px | sprawdzone |
## Strona /funkcje: pełny katalog funkcji (2026-12-27)

- `/funkcje` pokazuje 58 funkcji w 10 działach. Wcześniej było ich 18, schowanych w zwijanych listach.
- Działy: Wygląd i treści, Produkty i magazyn, Kasa i płatności, Zamówienia i wysyłka, Klienci, Marketing, Sprzedaż za granicą, Kanały i integracje, Statystyki, Zespół i bezpieczeństwo.
- Każdy dział ma krótki wstęp i siatkę funkcji (tytuł i opis, wszystko widoczne od razu). Boczne menu działów zostaje na ekranie przy przewijaniu.
- Doszły m.in.:
  - produkty i zamówienia: produkty cyfrowe, „Powiadom, gdy wróci”, opinie, import CSV, edycja zamówień, pakowanie ze skanerem, automatyzacje, powiadomienia push;
  - klienci i marketing: punkty lojalnościowe, karty podarunkowe, kampanie e-mail, e-maile automatyczne, analityka;
  - sprzedaż za granicą: języki, waluty, wysyłka do UE, VAT OSS;
  - integracje i zespół: Allegro, BaseLinker, API i webhooki, role, dziennik zmian, weryfikacja dwuetapowa, urządzenia.
- Każdy opis sprawdzony z kodem panelu i backendu. Przy funkcjach zależnych od planu (marketing, integracje, domena, faktury) jest dopisek.
- Stare kotwice (`#wyglad`, `#produkty`, `#platnosci`, `#zamowienia`, `#marketing`, `#wyniki`) działają jak wcześniej.
- Każdy dział ma ilustrację: 9 nowych rysunków SVG (`libs/landing/assets/tour/`) w stylu ilustracji z podstron funkcji, czyli niebieski, czarny kontur, kremowe tło i pomarańczowe akcenty. Dział Produkty zostaje z interaktywnym przykładem koszulki. Zdjęcia z innych podstron nie są powtarzane.

| Sprawdzenie | Wynik |
|---|---|
| Testy witryny | 151/151 ✔ |
| Zrzuty 1440 px i 390 px | sprawdzone |
## Panel oddzielony od strony Sklepo; nagłówek strony (2026-12-27)

- **Panel bez stron publicznych.** Panel (`:4200`, na produkcji `panel.<domena>`) miał własną kopię strony głównej, cennika, kontaktu, szablonów, FAQ, bloga i dokumentów prawnych (`features/home/home.page.ts`). Usunięta: strona Sklepo działa tylko na serwerze witryny (SSR, `:4000` / `<domena>`), który już serwował wszystkie te adresy, w tym `/regulamin`, `/polityka-prywatnosci`, `/cookies`, `/umowa-powierzenia`.
- `/` w panelu: zalogowany → `/start` (lub druga weryfikacja), gość → `/logowanie`. Stare adresy (`/cennik`, `/regulamin`, `/blog/…`) przekierowują na tę samą stronę witryny.
- Adres witryny (`shared/site-url.ts`): `panel.X` → `X`, lokalnie `localhost:4000`. Gdy nie da się go ustalić, panel nigdy nie linkuje do samego siebie.
- Logo i stopka logowania (Pomoc, Kontakt) oraz linki „Regulamin”/„Umowa powierzenia” przy rejestracji prowadzą na witrynę.
- **Nagłówek strony Sklepo:**
  - Po przewinięciu strony głównej nagłówek robi się czarny. Wcześniej zostawał przezroczysty nad treścią, bo skrypt robiła to tylko kopia w panelu; teraz robi to `landing.js` serwera.
  - Logo i przyciski stoją w kolumnie treści (1360 px, margines 5vw) zamiast przy krawędziach ekranu.
  - Usunięta 1-pikselowa linia przecinająca zdjęcie pod nagłówkiem: przezroczysta ramka powtarzała ciemny początek gradientu tła.
  - Okruszki na stronach Szablony, szablonu i Integracje: ostatni element („Szablony sklepu”) dostawał własny odstęp 30 px i spadał niżej. Reguła rozdzielona, okruszki są w jednej linii.
  - Z nagłówka (komputer i menu na telefonie) usunięte „Dla kogo”. Trzy strony branżowe (Rękodzieło, Butik internetowy, Sprzedaż na Instagramie) są teraz w stopce w kolumnie „Platforma” i nadal w sekcji na stronie głównej.

| Sprawdzenie | Wynik |
|---|---|
| Testy panelu | 213/213 ✔ (nowe: przekierowania `/`, adres witryny dla `panel.X`, localhost i nieznanej domeny) |
| Testy witryny | 151/151 ✔ |
| tsc panelu | 0 błędów |
| Zrzuty nagłówka (1440 px na górze i po przewinięciu, podstrona funkcji, telefon) | sprawdzone |
## Poprawki wyglądu panelu: menu, listy, okna, nagłówki (2026-12-27)

- **Listy rozwijane** (`<select>`, 38 miejsc w panelu, m.in. filtr „Przewoźnik” w Zamówieniach, reguły automatyzacji): w Chromium 135+ mają wygląd panelu (`appearance: base-select` w `theme.css`): zaokrąglony panel, podświetlenie, znacznik wybranej opcji, ciemny motyw. Inne przeglądarki pokazują listę systemową.
- **Okna (`sv-dialog`)**: kliknięcie obok okna je zamyka. Na telefonie arkusz od dołu ma uchwyt: przeciągnięcie w dół o ćwierć wysokości (maks. 120 px) zamyka okno, krótsze wraca na miejsce.
- **Menu w bocznym pasku** (wybór sklepu, menu konta) w szufladzie na telefonie są ciemne jak pasek i mają jego pełną szerokość.
- **Menu pływające** (CSV itp.) nie wychodzą poza ekran z żadnej strony.
- **Ustawienia na telefonie**: szuflada pokazuje tylko menu ustawień z przyciskiem „Wróć”, tak jak kolumna na komputerze; główne menu wraca po wyjściu z ustawień.
- **Nagłówki stron**: każdy widok ma tytuł z opisem we wspólnym `sv-page-header` — dopisane Produkty, Zamówienia; Zespół, Domeny, Ustawienia sklepu/Dane firmy, Sklep i zakupy, Plan i rozliczenia, Dziennik zdarzeń przeszły z własnych nagłówków na wspólny.

| Sprawdzenie | Wynik |
|---|---|
| Testy panelu | 211/211 ✔ |
| tsc panelu | 0 błędów |
| Zamknięcie okna kliknięciem obok (Playwright, prawdziwy panel) | zamyka; klik w środku nie zamyka ✔ |
| Zrzuty: lista w oknie reguły, arkusz z uchwytem, szuflada ustawień, menu sklepu (telefon) | sprawdzone |
## Wybór kraju w kasie: wysyłka do krajów UE (2026-12-27)

**Panel — Wysyłka → sposób dostawy.** Kurier i Poczta mają przełącznik „Wysyłka za granicę” i listę krajów dostawy: Polska
i pozostałe kraje UE (bez krajów spoza Unii — tam dochodzą cło i odprawa). Jeden sposób ma jedną cenę dla wszystkich zaznaczonych krajów;
drożej za granicę = osobny sposób dostawy. Paczkomaty i odbiór osobisty zostają w Polsce. Na liście sposobów widać kraje
(do trzech nazw albo liczba). Link do ustawień VAT OSS przy liście krajów.

**Backend.** `V118__shipping_countries.sql`: `shipping_methods.countries varchar(2)[] not null default '{PL}'` (istniejące metody
wysyłają tylko do Polski). `ShippingCountries`: lista krajów (PL + UE z `OssVat`), polskie nazwy, format kodu pocztowego każdego kraju.
Zapis metody sprawdza kraje (`SHIPPING_COUNTRY_UNSUPPORTED`), paczkomaty połączonego przewoźnika tylko w Polsce, aktualizacja bez
`countries` zostawia zapisane. `GET /tenants/{id}/shipping-countries` (lista dla panelu). Kasa: `checkout/options` zwraca `countries`
(kraje, do których wysyła choć jedna aktywna metoda), zamówienie odrzuca metodę, która nie obsługuje kraju adresu
(`SHIPPING_COUNTRY_UNAVAILABLE`), kod pocztowy sprawdzany według kraju (`INVALID_POSTAL_CODE` z przykładowym formatem).
Zmiana kraju w edycji adresu zamówienia jest zablokowana (`COUNTRY_NOT_EDITABLE`) — zmieniłaby VAT i dostępne metody.

**Sklep (wspólna kasa wszystkich szablonów).** Pole „Kraj” pojawia się, gdy sklep wysyła do więcej niż jednego kraju (inaczej ukryte
`countryCode`). Nazwy krajów w języku strony (`Intl.DisplayNames`), domyślny kraj wg języka (de → Niemcy, cs → Czechy, sk → Słowacja),
jeśli sklep tam wysyła. Po zmianie kraju widać tylko sposoby dostawy obsługujące ten kraj, podpowiedź kodu pocztowego zmienia się na
format kraju; gdy żaden sposób nie obsługuje kraju — komunikat „Sklep nie wysyła do wybranego kraju.” Tłumaczenia EN/DE/CS/SK/UK.
Adresy zapisane na koncie klienta nadal są tylko polskie.

**Testy.**

| Zestaw | Wynik |
|---|---|
| `OrdersIT` (w tym nowy test krajów dostawy) | 25/25 ✔ |
| Witryna (Vitest, nowy test pola kraju we wszystkich szablonach) | 151/151 ✔ |
| Panel (Vitest) + `tsc` | 211/211 ✔ |
| Pełny backend `./mvnw verify` | 213 IT + 90 jednostkowych ✔ (1 pominięty: S3); `OssVatIT` i `CurrenciesIT` zamawiały do Niemiec kurierem tylko na Polskę — kurier w teście ma teraz kraje PL i DE |

## Dołączenie gałęzi `fix/mobile-store-navigation` (2026-12-27)

Scalony commit „Uprość mobilny wybór sklepu i animuj menu oraz dolne panele” (style panelu i `app-shell`), bez konfliktów.
Sprawdzone po scaleniu: `tsc` panelu bez błędów, testy panelu 211/211 ✔, build panelu ✔.

## Zmiany Codexa z 26–27.12 i Shopivo Studio jako jedyny edytor wyglądu (2026-12-27)

Na gałęzi są wszystkie gałęzie Codexa z ostatnich dni, scalone przez właściciela repozytorium: `codex/shopivo-engine-stability`,
`store-audit`, `store-billing`, `store-domains`, `template-languages` i dalsze commity `interactive-homepage`. Każda z nich jest w całości
w tej gałęzi (`git rev-list HEAD..origin/codex/<gałąź>` = 0).

**Edytor wyglądu.** `Wygląd sklepu → Edytuj` (`/sklep/:id/edytor-wygladu`) to Shopivo Studio: warstwy z wyszukiwarką, wybór urządzenia
w górnym pasku, „Styl sklepu” (paleta, globalna typografia i zaokrąglenia zapisywane w dokumencie sklepu), przegląd zmian przed publikacją,
szkic i historia publikacji. Poprzedni interfejs edytora nie jest już nigdzie używany; usunięta ostatnia nieużywana metoda po nim
(`roleDefault`). Projekt docelowego silnika i samodzielny prototyp są w `docs/shopivo-studio/` — prototyp zapisuje tylko w przeglądarce
i nie jest podłączony do sklepu (opis kolejnych etapów w README).

**Poprawki po scaleniu.** Testy panelu dla nowej strony domen (rekord DNS w liście `dl`, komunikat o niedostępności, podpowiedź www)
i dla tabeli uprawnień (rola właściciela w tabeli, statystyki i dziennik tylko do podglądu) opisywały poprzedni wygląd — dopasowane.

**Testy.**

| Zestaw | Wynik |
|---|---|
| Panel (Vitest) | 211/211 ✔ |
| Witryna (Vitest) | 150/150 ✔ |
| Pełny backend `./mvnw verify` | 212 IT + 90 jednostkowych ✔ (1 pominięty: S3) |

## Dołączenie gałęzi `codex/interactive-homepage` (2026-12-25)

Do gałęzi dołączone 34 commity z Codexa (merge, bez przepisywania historii):
- **Strona Sklepo:** nowa strona główna z interaktywnym podglądem sprzedaży, cennik z trzema ofertami i rocznym rabatem, 14 stron funkcji,
  strony dla rękodzieła, butików i sprzedawców z Instagrama, katalogi szablonów, integracji i kontaktu z poradnikami krok po kroku,
  centrum pomocy (36 poradników ze zrzutami), blog z nowym czytnikiem artykułów i udostępnianiem.
- **Panel:** prostsza rejestracja i zakładanie sklepu (branża ze zdjęciami, szablon, dane), ilustracje pustych powiadomień,
  pakowanie zamówień (`/sprzedaz/pakowanie`), plan paczek z szacunkiem wymiarów z produktów, realizacja zbiorcza z listą kompletacji
  i wydrukiem, reguły automatyzacji sklepu (opcjonalne: przyjmowanie opłaconych, wysyłka po skanie, przypomnienie o przelewie,
  ostrzeżenie o przesyłce bez zmian, oznaczanie VIP), zdjęcia produktów na listach zamówień, zwrotów, raportów i w wyborze produktów.
- **Backend:** `Fulfilment`, `PaymentReminders`, scalanie etykiet w jeden PDF (PDFBox), testy w `OrdersIT`.

**Uzgodnienia przy łączeniu.**
- Migracja Codexa `V20261224_01__order_fulfilment.sql` ma numer `V116__order_fulfilment.sql`, zgodnie z numeracją repozytorium.
- Formularz paczki w zamówieniu bierze szacunek z produktów (Codex); gdy produkty go nie dają, bierze domyślną paczkę sklepu
  z Ustawień → Wysyłka (nasze). Zachowane: filtr metody dostawy i masowe nadawanie na liście zamówień, edycja zamówienia i adresu,
  zapisane widoki, ceny w walutach i tłumaczenia w edytorze produktu, kolory motywu panelu.
- Karta Codexa „Wysyłka pliku po płatności” (jeden PDF w załączniku) nie jest pokazywana w edytorze produktu: sklep ma już
  „Pliki do pobrania” z linkami w e-mailu po opłaceniu, a dwa mechanizmy wysłałyby klientowi dwie wiadomości. Kod backendu
  (`DigitalDelivery`) zostaje, ale bez ustawionego pliku nic nie wysyła.

**Testy po połączeniu.**

| Zestaw | Wynik |
|---|---|
| Pełny backend `./mvnw verify` | 208 IT + 89 jednostkowych ✔ (1 pominięty: S3) |
| Panel (Vitest) | 203/203 ✔ |
| Witryna i strona Sklepo (Vitest) | 140/140 ✔ |
| Pełne E2E (Playwright) | 34/34 ✔ (test rejestracji uzupełniony o nowy krok „Wybierz wygląd sklepu”) |

## Tłumaczenia stron, bloga i FAQ; e-maile zamówień w języku klienta (2026-12-25)

Dalszy ciąg języków sklepu: poza produktami i kategoriami sprzedawca tłumaczy teraz treści, a klient dostaje e-maile w swoim języku.

**Treści w innych językach.** Strony (także regulamin, polityka prywatności, zwroty i dostawa), wpisy na blogu, pytania FAQ i kategorie bloga
mają tłumaczenia pod tym samym adresem: `/de/strona/regulamin` pokazuje tekst niemiecki, `/strona/regulamin` — polski. Stronę lub wpis
przełącza przetłumaczony tytuł; bez niego klient widzi wersję polską (nie ma stron w połowie przetłumaczonych). Brak tłumaczenia zajawki lub
opisu SEO przy przetłumaczonej treści daje opis z przetłumaczonego tekstu, a nie polski. Pytanie FAQ bez tłumaczenia zostaje po polsku.
Krótkie teksty, które nie są osobną treścią (pozycje menu, tytuł i wstęp strony kontaktu i FAQ, etykiety kanałów kontaktu), tłumaczy się
jak dotąd we „Własnych tekstach”.

**Panel.**
- Edytor strony i wpisu: karta „Tłumaczenia” (zakładki języków; tytuł, zajawka we wpisie, treść w tym samym edytorze co po polsku,
  tytuł i opis dla wyszukiwarek). Przycisk „Wstaw tekst po polsku do przetłumaczenia”. Zapis bez tytułu przy wypełnionych polach jest
  zatrzymany z komunikatem.
- Strona języka: licznik „Strony i blog”, nowe zakładki „Strony i blog” (dokumenty prawne na początku, potem strony i wpisy, nieprzetłumaczone
  wyżej; „Tłumacz” otwiera edytor na tym języku, `?jezyk=de#tlumaczenia`; pod listą nazwy kategorii bloga) i „FAQ” (temat, pytanie i odpowiedź
  przy każdym pytaniu; pytanie trzeba przetłumaczyć razem z odpowiedzią).
- „Własne teksty”: lista tekstów z menu, strony kontaktu i FAQ, które nie mają jeszcze tłumaczenia sprzedawcy — kliknięcie dodaje wiersz,
  „Dodaj wszystkie do listy” dodaje wszystkie. Popularne zwroty (np. „Nowości”) tłumaczy słownik szablonu, o czym informuje podpis.

**E-maile.** Zamówienie zapamiętuje język, w którym klient je złożył (`orders.language`). Potwierdzenie, wysyłka, zmiana i anulowanie zamówienia
oraz wiadomości o zwrocie i reklamacji idą do klienta po polsku, angielsku, niemiecku, czesku, słowacku lub ukraińsku
(`email/i18n/orders.<język>.json`): treść, nagłówki tabeli, podsumowanie, dane do przelewu, stopka „Wiadomość od sklepu…” i `lang` dokumentu.
Kwoty są w walucie zamówienia (wcześniej e-mail zawsze dopisywał „zł”) i w zapisie danego języka. Powiadomienia dla sprzedawcy zostają po polsku.

**Słownik sklepu.** Tłumacz sklepu tłumaczy też linki ze strzałką („Napisz do nas →” → „Schreiben Sie uns →”), a liczniki pytań FAQ
(„2 pytania”) mają odpowiedniki we wszystkich pięciu językach.

**Backend.** Migracja V115: `content_translations`, `faq_item_translations`, `blog_category_translations` (RLS, wyzwalacze zmian sklepu),
widoki `shop_content_entries`, `shop_faq_items`, `shop_blog_categories` (tłumaczenie według `app_language()`, jak przy produktach),
kolumna `orders.language`. Sklep czyta treści przez widoki. Nowe endpointy: `GET/PUT /content/{id}/translations`,
`GET /languages/{język}/content`, `/content-progress`, `GET/PUT /languages/{język}/faq`, `GET/PUT /languages/{język}/blog-categories`,
`GET /languages/{język}/phrase-suggestions` (odczyt `STORE_READ`, zapis `CONTENT_WRITE`, wpisy w dzienniku zdarzeń).

**Ograniczenia.** Zaakceptowana przez klienta wersja regulaminu (rewizja przy zamówieniu) to nadal wersja polska. Kasa wysyła kraj dostawy `PL`
i sprawdza polski kod pocztowy — wysyłka za granicę z wyborem kraju w kasie to osobny temat. E-maile z kampanii, serii powitalnej i powiadomień
o dostępności są po polsku.

**Testy.**

| Zestaw | Wynik |
|---|---|
| `ContentTranslationsIT`: postęp i lista braków, podpowiedzi tekstów, wymagany tytuł, nieobsługiwany język, regulamin/wpis/FAQ/kategoria bloga/stopka po niemiecku pod tym samym adresem i polski bez nagłówka, zamówienie po niemiecku → e-mail po niemiecku (przelew, podsumowanie, stopka, `lang="de"`), kopia dla sprzedawcy po polsku, zamówienie po polsku po polsku, brak dostępu z innego sklepu | ✔ |
| Pełny backend `./mvnw verify` | 207 IT + 89 jednostkowych ✔ (1 pominięty: S3) |
| Pełne E2E (Playwright) | 34/34 ✔ |
| Panel (Vitest): normalizacja tłumaczenia treści, wymagany tytuł | 198/198 ✔ |
| Witryna (Vitest): link ze strzałką, licznik pytań po niemiecku | 131/131 ✔ |
| E2E `languages.spec.ts`: nowy test „regulamin po niemiecku pod tym samym adresem” (zakładka Strony i blog → edytor → zapis → sklep `/de/strona/regulamin` i polski bez zmian) | 2/2 ✔ |

## Języki w ustawieniach: dodawanie, publikacja, strona tłumaczeń; niemiecki, czeski, słowacki i ukraiński (2026-12-25)

Dokończenie pozycji 16 z `ANALIZA_BRAKOW.md`. Ustawienia → Sklep i zakupy → „Języki” działa teraz jak w dużych platformach sklepowych:
język dodaje się jako ukryty, tłumaczy, sprawdza w podglądzie i dopiero wtedy publikuje.

**Panel.**
- Lista „Języki sklepu”: polski (domyślny) i dodane języki z nazwą rodzimą, adresem (`/de/`), postępem tłumaczenia
  („przetłumaczono 40% (Produkty 4 z 10 · Kategorie 3 z 3)”), statusem Opublikowany/Ukryty, przyciskiem „Tłumacz” i menu ⋯
  (Opublikuj / Ukryj przed klientami, Podgląd, Otwórz w sklepie, Usuń język). Okno „Dodaj język” z listą dostępnych języków.
- Strona języka (`ustawienia/jezyki/:język`): Podgląd i Opublikuj/Ukryj w nagłówku, liczniki, zakładki Produkty (wyszukiwarka,
  „Tylko bez tłumaczenia”, stronicowanie, link do karty „Tłumaczenia” w edytorze produktu z wybranym językiem), Kategorie i Własne teksty.
- Usunięcie języka zdejmuje go ze sklepu, ale zostawia tłumaczenia — po ponownym dodaniu wracają.

**Backend.** Migracja V114 (`store_languages.published`; istniejące języki zostają opublikowane). Nowe endpointy: `POST /languages`,
`PUT /languages/{język}/published`, `DELETE /languages/{język}` (`STORE_SETTINGS_WRITE`, wpisy w dzienniku zdarzeń),
`GET /languages/{język}/progress` i `GET /languages/{język}/products` (`PRODUCTS_READ`). Sklep obsługuje tylko opublikowane języki;
ukryty język działa wyłącznie w podglądzie z tokenem z panelu (nagłówek `X-Store-Preview`), bez przełącznika dla klientów.

**Sklep.** Słowniki szablonów `de.json`, `cs.json`, `sk.json`, `uk.json` (po 1102 teksty szablonów + 129 komunikatów skryptu, te same klucze
co `en.json`, sprawdzone placeholdery). Kwoty w formacie kraju języka (`de-DE`, `cs-CZ`, `sk-SK`, `uk-UA`), daty z nazwami miesięcy
(„12. März 2026”, „12 березня 2026”), kasa podpowiada kierunkowy telefonu według języka (DE, CZ, SK, UA).

**Ograniczenia.** Jak przy angielskim: strony, blog, FAQ, dokumenty prawne i e-maile są po polsku; format kodu pocztowego w kasie to nadal polski
`00-000`. Tłumaczenia słowników są maszynowo-redakcyjne — warto, by native speaker przejrzał je przed sprzedażą na dany rynek.

**Testy.**

| Zestaw | Wynik |
|---|---|
| `LanguagesIT`: dodanie ukrytego, duplikat, podgląd z tokenem, publikacja, 404, postęp, filtr i wyszukiwarka produktów, ukrycie, usunięcie i ponowne dodanie z zachowanymi tłumaczeniami | ✔ |
| Pełny backend `./mvnw verify` | 206 IT + 89 jednostkowych ✔ (1 pominięty: S3) |
| Witryna (Vitest): kompletność 4 słowników, daty po niemiecku i ukraińsku | 130/130 ✔ |
| Panel (Vitest): etykiety, adres podglądu, postęp | 196/196 ✔ |
| E2E `languages.spec.ts`: dodanie EN i DE, własny tekst, publikacja z nagłówka i z menu ⋯, sklep po angielsku i po niemiecku | ✔ |
| Pełne E2E (Playwright) | 33/33 ✔ |

## Sklep po angielsku: język w adresie /en, słownik szablonów, tłumaczenia produktów i kategorii (2026-12-25)

Trzecia część pozycji 16 z `ANALIZA_BRAKOW.md`, na razie tylko angielski (wybrane też: niemiecki, czeski, słowacki, ukraiński — do zrobienia).
Strona w panelu: Ustawienia → Sklep i zakupy → „Języki” (`ustawienia/jezyki`, zapis języków: `STORE_SETTINGS_WRITE`, kategorie: `PRODUCTS_WRITE`,
własne teksty: `CONTENT_WRITE`). W edytorze produktu karta „Tłumaczenia” (widoczna, gdy sklep ma drugi język).

**Jak działa.**
- Język główny to polski. Angielski ma adresy `/en/…` (np. `/en/produkt/lampa`, `/en/koszyk`); polskie adresy się nie zmieniają.
  Klient zmienia język w stopce (snippet `shop-language-switcher`, wyświetlany przez `shop-currency-switcher` we wszystkich 6 szablonach).
- Teksty szablonów (przyciski, koszyk, zamówienie, konto, cookies, komunikaty skryptu sklepu i najczęstsze błędy API) są w słowniku
  `templates/_shared/locales/en.json` (ok. 1100 tekstów szablonów + 130 komunikatów skryptu). Serwer witryny tłumaczy gotowy HTML: teksty,
  atrybuty czytane przez klienta (placeholder, aria-label, title, alt i etykiety przycisków), daty i wzory z liczbami („Strona {} z {}”).
  Skrypt sklepu tłumaczy to, co sam dopisuje do strony, i prowadzi do adresów z `/en`.
- Nazwy i opisy produktów (z SEO) oraz kategorii wpisuje sprzedawca. Bez tłumaczenia klient widzi tekst po polsku. Własne teksty sprzedawcy
  z szablonu (nagłówki, banery, menu) dodaje się jako pary „tekst po polsku → tłumaczenie”; mają pierwszeństwo przed słownikiem.
- Backend: migracja V113 (`store_languages`, `product_translations`, `category_translations`, `store_text_translations`, wszystkie z RLS),
  widoki `shop_products` i `shop_categories` podstawiają tłumaczenie według języka żądania (nagłówek `X-Shop-Language`, sprawdzany względem
  języków sklepu). Koszyk pokazuje nazwy w języku klienta, zamówienie zapisuje polskie. Pamięć podręczna odpowiedzi rozróżnia język.
- SEO: `<html lang="en">`, `hreflang` dla obu języków i `x-default`, canonical z `/en`. `/en/…` w sklepie bez angielskiego przekierowuje na polski adres.
- Kwoty po angielsku w formacie `en-GB` (np. „PLN 100.00”).

**Poprawione przy okazji.** Galeria szablonów (`?szablon=`) pokazuje przykładowy sklep także po angielsku.

**Ograniczenia (stan na dziś).**
- Strony, blog, FAQ, dokumenty prawne i e-maile do klientów są po polsku (można podmienić pojedyncze teksty jako własne teksty).
- Po powrocie od operatora płatności klient trafia na polską stronę potwierdzenia.
- Błędy z backendu są po angielsku tylko, gdy są w słowniku; pozostałe po polsku.
- Podgląd w edytorze szablonu jest po polsku.
- Nazwy przykładowych produktów w galerii szablonów zostają po polsku.

**Testy.**

| Zestaw | Wynik |
|---|---|
| `LanguagesIT` (ustawienia, tłumaczenia, własne teksty, katalog, wyszukiwarka, kategorie, koszyk po angielsku, wyłączenie języka) | ✔ |
| Pełny backend `./mvnw verify` | 206 IT + 75 jednostkowych ✔ (1 pominięty: S3) |
| Witryna (Vitest): `i18n.spec.ts` — tłumaczenie HTML, wzory, daty, linki, nagłówki w dwóch liniach, pominięte fragmenty | 128/128 ✔ |
| Panel (Vitest): `languages.spec.ts` | 194/194 ✔ |
| E2E `languages.spec.ts`: włączenie angielskiego, tłumaczenie produktu, zmiana języka w stopce, koszyk po angielsku, powrót do polskiego | ✔ |
| Pełne E2E (Playwright) | 33/33 ✔ |
| Przegląd 6 szablonów po angielsku (12 stron każdy): po polsku zostają tylko dane katalogu przykładowego sklepu | ✔ |

## VAT OSS: VAT kraju klienta w UE, licznik progu 42 000 zł, raport kwartalny (2026-12-25)

Druga część pozycji 16 z `ANALIZA_BRAKOW.md`. Strona w panelu: Ustawienia → Sklep i zakupy → „VAT OSS” (`ustawienia/vat-oss`,
zapis: `STORE_SETTINGS_WRITE`, raport: `ANALYTICS_READ`).

**Jak działa.**
- Domyślnie procedura jest wyłączona i każde zamówienie ma polski VAT, tak jak dotąd.
- Po włączeniu zamówienie konsumenta z dostawą do innego kraju UE dostaje VAT tego kraju. Dla zamówień cyfrowych bez dostawy liczy się kraj z adresu do faktury.
  Cena brutto w sklepie się nie zmienia (wybrana opcja „stała cena brutto”); zmienia się tylko VAT w niej zawarty.
- Stawki: produkty z polską stawką 23% dostają stawkę podstawową kraju. Produkty z 5% lub 8% dostają stawkę obniżoną wpisaną przez sprzedawcę,
  a bez niej stawkę podstawową. 0% zostaje 0%. Dostawa i opłaty mają stawkę podstawową kraju.
- Wbudowane są stawki podstawowe 26 krajów UE według Komisji Europejskiej (2025). Sprzedawca może je zmienić. Stawek obniżonych nie wpisujemy za sprzedawcę:
  zależą od rodzaju towaru.
- Zamówienie zapisuje kraj (`vat_country`), znacznik `oss`, stawki pozycji i stawkę dostawy (`service_vat_bps`). Edycja zamówienia OSS liczy VAT stawkami tego kraju.
- Zamówienia z NIP firmy zostają z polskim VAT. Wewnątrzwspólnotowa dostawa do firm jest poza OSS i nie jest tu obsługiwana.

**Licznik progu.** Sprzedaż netto do konsumentów w innych krajach UE w bieżącym i poprzednim roku, wobec progu 42 000 zł (art. 22a ustawy o VAT).
Liczy wszystkie takie zamówienia, także sprzed włączenia OSS, bez anulowanych, według daty złożenia. Zamówienia w walucie obcej przeliczamy
kursem NBP zapisanym w zamówieniu. Gdy próg jest przekroczony, a OSS wyłączone, strona pokazuje ostrzeżenie.

**Raport kwartalny.** Zamówienia rozliczone w OSS, według kraju, stawki i waluty: brutto, netto, VAT, kwoty w złotych z kursu NBP zamówienia.
Deklarację VIU-DO składa się w euro. Zamówienia w euro wchodzą bez przeliczania. Pozostałe przeliczamy kursem EBC z ostatniego dnia kwartału, który sprzedawca wpisuje
(nie pobieramy kursów EBC). Raport ma sumy według kraju, sumę VAT w euro i eksport CSV (średniki, przecinki dziesiętne).

**Ograniczenia (stan na dziś).**
- Zwroty i korekty nie są odejmowane w raporcie ani w liczniku.
- Datą sprzedaży jest data złożenia zamówienia.
- Faktury w Fakturowni dostają stawkę kraju klienta w pozycjach, ale bez osobnego oznaczenia procedury OSS. Nie sprawdziliśmy tego na koncie Fakturowni.
- Stawek nie aktualizujemy automatycznie. Sprzedawca sprawdza je przed włączeniem.

**Testy.**
- Backend: `OssVatIT` ✔, razem z `ModularityTests`, `OrderEditsIT`, `StorefrontResponseCacheIT`, `CurrenciesIT`, `InvoicingIT` (10/10 ✔). `OssVatIT` sprawdza:
  - polski VAT przy wyłączonym OSS;
  - walidację kraju i stawki;
  - VAT niemiecki 19%, obniżoną stawkę 7% i stawkę dostawy przy tej samej kwocie brutto;
  - zamówienie do Polski z polskim VAT;
  - licznik progu i raport kwartalny z kursem EBC;
  - polski VAT po wyłączeniu OSS.
- Panel: 191/191 ✔ (nowy `oss.spec.ts`: stawki w procentach, CSV), `ng build` ✔.
- E2E: `e2e/oss.spec.ts` ✔. Przebieg: włączenie OSS w panelu → zamówienie do Berlina z VAT 19% → raport z kursem EBC → pobranie CSV.

## Waluty: sprzedaż w euro i innych walutach, ceny ręczne, kurs NBP przy zamówieniu (2026-12-25)

Pierwsza część pozycji 16 z `ANALIZA_BRAKOW.md` (kolejne: OSS VAT i języki sklepu). Sklep może sprzedawać w maksymalnie 5 walutach
dodatkowych (EUR, USD, GBP, CZK, CHF, SEK, DKK, NOK, HUF, RON). Strona w panelu: Ustawienia → Sklep i zakupy → „Waluty”
(`ustawienia/waluty`, zapis: `STORE_SETTINGS_WRITE`).

**Ceny.**
- Cenę w każdej walucie ustala sprzedawca. Wpisuje ją w karcie „Ceny w innych walutach” w edytorze produktu albo uzupełnia hurtem
  z najnowszego kursu NBP („Uzupełnij z kursu”, zaokrąglenie do ,99, do pełnych albo bez zaokrąglania, opcjonalnie nadpisanie już ustawionych).
- Wariant bez ceny w danej walucie nie jest w niej sprzedawany (w koszyku jest niedostępny). Historia cen dla Omnibusa jest prowadzona osobno dla każdej waluty.
- Dostawa: cena każdej metody w walutach w tej samej stronie. Metoda bez ceny jest ukryta dla klienta płacącego w tej walucie.
  Próg darmowej dostawy i minimalna wartość zamówienia są przeliczane po kursie NBP i zaokrąglane w górę do pełnej jednostki.

**Sklep.** Gdy sklep ma więcej niż jedną walutę, w stopce wszystkich 6 szablonów pojawia się wybór „Waluta” (`shop-currency-switcher`).
Wybór zapisuje ciasteczko `shopivo_currency`; serwer witryny przekazuje je do API nagłówkiem `X-Shop-Currency`. Backend przyjmuje
tylko waluty, które sklep oferuje; każda inna wartość oznacza walutę główną. Pamięć podręczna odpowiedzi rozróżnia waluty.

**Zasady w walucie innej niż główna.**
- Promocje i kody procentowe działają. Kody i promocje kwotowe działają tylko w walucie głównej. Karta podarunkowa działa w swojej walucie.
- Za pobraniem: tylko waluta główna. Płatność online: tylko operatorzy obsługujący walutę (Stripe). Przelew: tak.
- Zamówienie zapisuje kurs średni NBP (tabela A) z ostatniego dnia roboczego przed dniem sprzedaży: kurs, datę i numer tabeli, do rozliczenia VAT.
  Statystyki, wydatki klienta i punkty lojalnościowe są przeliczane na walutę główną.
- Kursy pobiera zadanie w dni robocze o 12:20 i 16:20 (`shopivo.exchange-rates.cron`) z `https://api.nbp.pl/api`. Zamówienia, które
  w chwili złożenia nie miały kursu, dostają go przy następnym pobraniu.

**Ograniczenia (stan na dziś).**
- Pobierania z NBP nie sprawdziliśmy na żywo: `api.nbp.pl` nie jest dostępne z tego środowiska. Testy wpisują kursy bezpośrednio do bazy.
- Przelewy24, PayU i Tpay są podłączone tylko dla PLN.
- Zwroty pieniędzy w statystykach sprzedaży nie są przeliczane na walutę główną. E-maile o porzuconym koszyku pokazują ceny w walucie głównej.

**Poprawka przy okazji:** linki na stronie „Sklep i zakupy” prowadzące do adresów z ukośnikiem (np. „Kody rabatowe”) kodowały `/` jako `%2F`
i otwierały Przegląd. Teraz prowadzą na właściwą stronę.

**Testy.**
- Backend: `CurrenciesIT` (cały przepływ: waluty, ceny, koszyk w EUR, zasady płatności, kurs w zamówieniu, statystyki) i `CurrencyPricesTest` (zaokrąglenia) ✔.
  Pełny zestaw backendu: 278/279. Jedyny błąd (format kwoty „od 100 zł” w `DiscountCodesIT`) poprawiony; `DiscountCodesIT` i `CurrenciesIT` uruchomione ponownie ✔.
- Panel: 189/189 ✔ (nowy `currencies.spec.ts`), witryna: 117/117 ✔, `ng build` panelu i witryny ✔.
- E2E: `e2e/currencies.spec.ts` (EUR w panelu → ceny z kursu → dostawa w EUR → klient przełącza walutę w stopce i widzi 24,99 €) ✔.
  Pełny zestaw E2E: 31/31 ✔ (`bundles.spec.ts` za pierwszym razem padł na weryfikacji e-maila przy zakładaniu konta, przy ponownym uruchomieniu ✔).

## API i webhooki dla sprzedawców: klucze API z uprawnieniami, podpisane webhooki zamówień (2026-12-24)

Pozycja 17 z `ANALIZA_BRAKOW.md`. Sprzedawca łączy sklep z własnym programem (ERP, magazyn, hurtownia). Program korzysta z API sklepu
kluczem i dostaje powiadomienia o zamówieniach na swój serwer. Strona w panelu: Integracje → „Własne integracje” → API i webhooki
(`integracje/api-i-webhooki`). Ustawiają ją właściciel i administrator (uprawnienie `INTEGRATIONS_MANAGE`). Tworzenie kluczy i adresów
wymaga funkcji planu „integracje zewnętrzne”.

**Klucze API.**
- Token `shpk_…` jest pokazywany raz, przy utworzeniu. W bazie trzymamy tylko SHA-256 i początek do rozpoznania na liście.
- Żądania: `Authorization: Bearer shpk_…` na adresy `/api/v1/tenants/{id}/…`, takie same jak w panelu. Bez ciasteczka i bez CSRF.
- Klucz działa w imieniu osoby, która go utworzyła. Ma część jej uprawnień: wybrane spośród produktów, zamówień, klientów, treści, marketingu
  i statystyk (plus podstawowy odczyt sklepu). Nie da się nadać uprawnienia, którego twórca nie ma (`API_KEY_SCOPE_NOT_HELD`).
- Gdy twórca straci dostęp do sklepu, klucz przestaje działać. Gdy zmieni mu się rola, klucz traci uprawnienia, których rola już nie daje.
- Klucz nie ma dostępu do zespołu, zaproszeń, subskrypcji, dziennika zdarzeń, kluczy ani webhooków (`API_KEY_PANEL_ONLY`).
  Nie działa poza adresami sklepu (`API_KEY_PATH`). Zły klucz daje 401 i nie przechodzi na sesję z ciasteczka.
- Limit: 20 aktywnych kluczy. Odwołanie działa od razu. „Ostatnie użycie” zapisujemy najwyżej raz na minutę.
- Dziennik zdarzeń zapisuje identyfikator klucza przy zmianach zrobionych kluczem (`apiKeyId`).

**Webhooki.**
- Do 10 adresów na sklep. Zdarzenia: `order.created`, `order.paid`, `order.shipped`, `order.completed`, `order.canceled`, `order.edited` oraz `ping` (test z panelu).
- Treść: `{id, type, createdAt, storeId, data: {orderId, number}}`. Bez danych klienta; szczegóły program pobiera kluczem API.
- Nagłówki: `Shopivo-Event`, `Shopivo-Delivery`, `Shopivo-Signature: t=<unix>,v1=<hex HMAC-SHA256(sekret, "t.treść")>`.
  Sekret `whsec_…` jest szyfrowany (`SecretEncryptor`). Pokazujemy go raz, przy dodaniu i przy wygenerowaniu nowego.
- Wysyłka w tle co 15 s (ShedLock, `for update skip locked`, poza transakcją). Limity czasu: 5 s na połączenie, 10 s na odpowiedź. Bez przekierowań.
- Każda odpowiedź inna niż 2xx to błąd. Ponowienia po 1 min, 5 min, 15 min, 1 h, 3 h, 6 h, 12 h i 24 h; po 8 próbach status „nie dostarczono”.
  Z panelu można wysłać ponownie. Dziennik wysyłek (50 ostatnich na adres, z treścią, kodem HTTP i czasem) przechowujemy 30 dni.
- Ochrona przed SSRF: tylko `https`. Nazwa hosta jest rozwiązywana przy zapisie i przed każdą wysyłką. Odrzucamy adresy loopback,
  prywatne, link-local (metadane chmury), CGNAT 100.64/10, `fc00::/7`, multicast i zarezerwowane.
  Profil `dev` i testy dopuszczają adresy lokalne (`shopivo.webhooks.allow-internal-targets: true`) — nigdy w produkcji.

**Backend.** Migracje `V109__api_keys.sql` (`tenant_api_keys`) i `V110__webhooks.sql` (`webhook_endpoints`, `webhook_deliveries`), wszystkie z RLS.
- Klucze: `ApiKeys`, `ApiKeyAuthenticationFilter` (po filtrze sesji), API `/tenants/{id}/api-keys`.
  `MembershipView.has()` łączy rolę z uprawnieniami klucza w `TenantAccess`, zwrotach i zmianach zespołu.
- Webhooki: moduł `webhooks` (`Webhooks`, `WebhookTargets`, `WebhookSender`, nasłuch `OrderWebhooks`, `WebhookJobs`), API `/tenants/{id}/webhooks`
  (lista, zdarzenia, dodanie, zmiana, usunięcie, nowy sekret, test, wysyłki, ponowienie). Audyt kluczy i adresów; w audycie zapisujemy tylko host adresu.

**Panel.** Strona `integracje/api-i-webhooki`. Klucze: lista z uprawnieniami i ostatnim użyciem, tworzenie z wyborem uprawnień
(niedostępne dla roli są wyłączone), token raz do skopiowania, odwołanie. Webhooki: lista z wynikiem ostatniej wysyłki, okno adresu
(zdarzenia, opis, wł./wył., test, nowy sekret, usunięcie, ostatnie wysyłki z treścią i ponowieniem). Krótka instrukcja: adres API,
nagłówek, przykład treści i sprawdzenie podpisu w Node.js. Link z katalogu Integracji.

**Testy.**
- `ApiKeysIT`: walidacja, odczyt kluczem i 403 bez uprawnienia, adresy tylko z panelu, inny sklep, zły klucz bez przejścia na ciasteczko,
  ostatnie użycie, `apiKeyId` w audycie, odwołanie, zawężenie przy zmianie roli, utrata dostępu przy usunięciu z zespołu.
- `WebhooksIT`: sekret raz, podpis testu, `order.created` i `order.paid` dla opłaconego zamówienia bez danych klientki,
  ponowienie po błędzie 500, 8 prób → `FAILED`, wyłączony adres, izolacja sklepów, 403 dla klucza, nowy sekret, usunięcie.
  `WebhookTargetsTest`: odrzucanie adresów wewnętrznych i HMAC.
- Panel: `developer.spec.ts`. E2E `e2e/developer.spec.ts`: klucz tylko do zamówień (200 / 403 / 401 po odwołaniu),
  adres z lokalnym serwerem, test z panelu ze sprawdzeniem podpisu, `order.paid` po opłaceniu zamówienia.
- Wyniki: backend 277/277 (surefire + failsafe), panel 187/187, sklep 117/117, E2E 30/30, build panelu ✔.

## Program lojalnościowy: punkty za zamówienia i wymiana na kod rabatowy (2026-12-24)

Pozycja 6 z `ANALIZA_BRAKOW.md`. Klient z kontem w sklepie dostaje punkty za opłacone zamówienia. W koncie, w zakładce „Punkty”,
wymienia je na jednorazowy kod rabatowy.

**Zasady (ustawia sprzedawca: Promocje → Program lojalnościowy).**
- Punkty za 1 zł (1–100), ile punktów to jedna nagroda (10–100 000), wartość nagrody (1–1000 zł), po ilu dniach punkty są do wykorzystania (0–60, np. na czas zwrotu).
- Panel pokazuje przykład dla wpisanych liczb („Zakupy za 100,00 zł dają 100 pkt, czyli 5,00 zł rabatu”) i jaki procent wartości produktów wraca do klienta.
- Włączenie wymaga funkcji planu „narzędzia marketingowe” i kont klientów w sklepie (gdy konta są wyłączone: `LOYALTY_NEEDS_ACCOUNTS`).
- Punkty nie wygasają.

**Naliczanie.**
- Tylko zamówienia klienta z potwierdzonym kontem (dopasowanie po adresie e-mail zamówienia). Gość nie dostaje punktów.
- Podstawa: produkty po rabatach, bez dostawy i bez kart podarunkowych. Punkty = pełne złote × stawka.
- Opłacenie, edycja i anulowanie zamówienia przeliczają punkty zamówienia (zdarzenia asynchroniczne, idempotentnie). Anulowanie odbiera punkty; saldo może zejść poniżej zera, jeśli punkty były już wymienione.
- Zwrot towaru nie odbiera punktów automatycznie. Sprzedawca robi korektę w panelu (z powodem, który widzi klient).

**Wymiana.**
- Klient wybiera liczbę nagród (1–10 albo wszystkie naraz, maks. 50). Powstaje osobisty kod `PKT-…`: rabat kwotowy na zamówienie, jednorazowy, tylko dla adresu e-mail klienta, bez terminu ważności. Kod nie trafia na listę kodów sprzedawcy.
- W koszyku działa jeden kod, więc kodu za punkty nie łączy się z innym kodem rabatowym.
- Limit: 10 wymian na godzinę na klienta.

**Backend.** Migracja `V108__loyalty.sql` (`loyalty_settings`, `loyalty_transactions` z RLS, nowe źródło kodu `LOYALTY` w `discount_codes`).
Moduł `loyalty`: `Loyalty`, nasłuch `PointsForOrders`, API panelu `/tenants/{id}/loyalty` (ustawienia, klienci, historia, korekta,
wyszukiwanie po e-mailu) i sklepu `/storefront/account/loyalty` (stan, wymiana). `DiscountCodes.issuePersonalAmount` wydaje kod kwotowy. Audyt zmian ustawień, wymian i korekt.

**Sklep.** Zakładka „Punkty” w koncie we wszystkich 6 szablonach (tylko gdy program jest włączony), wspólny snippet `shop-account-loyalty`
ze stylem w `_shared/shared.css`: saldo, punkty oczekujące z datą, zasady, wymiana (formularz `loyalty-redeem` w runtime), kody i historia.
Wpis `account-loyalty` w kontrakcie szablonów.

**Panel.** Strona `promocje/punkty`: ustawienia z przełącznikiem i przykładem, lista klientów z punktami (wyszukiwanie), okno klienta z historią
(linki do zamówień) i korektą punktów (uprawnienie „klienci — zmiana”).

**Testy.**
- `LoyaltyIT`: walidacja, naliczanie po opłaceniu, gość bez punktów, okres oczekiwania, korekta, wymiana, kod tylko dla właściciela, anulowanie, izolacja sklepów.
- Silnik: `toLoyalty` i render zakładki w 6 szablonach; panel: `loyalty.spec.ts`.
- E2E `e2e/loyalty.spec.ts`: włączenie w panelu → konto klientki → opłacone zamówienie 2 × 40 zł = 80 pkt → wymiana 50 pkt na kod 5 zł → korekta +20 w panelu.
- Wyniki: backend 273/273 (surefire + failsafe), panel 184/184, sklep 117/117, E2E 29/29, build panelu ✔.

## Karty podarunkowe: wydanie w panelu, płatność w kasie, sprzedaż jako produkt (2026-12-24)

Pozycja 2 z `ANALIZA_BRAKOW.md`. Karta to kod z saldem. Klient wpisuje go w kasie w to samo pole co kod rabatowy.
Jeśli zamówienie jest tańsze niż saldo, reszta zostaje na karcie.

**Jak działa.**
- Kod ma 16 znaków w formacie `XXXX-XXXX-XXXX-XXXX`, bez znaków łatwych do pomylenia (0/O, 1/I). Wielkość liter nie ma znaczenia.
- W bazie jest skrót kodu (do wyszukiwania) i kod zaszyfrowany (do ponownej wysyłki). W panelu po wydaniu widać tylko 4 ostatnie znaki. Pełny kod sprzedawca widzi raz, zaraz po wydaniu.
- Wartość karty: od 1 zł do 20 000 zł. Termin ważności jest opcjonalny. Bez daty karta nie wygasa; termin ustala sprzedawca zgodnie ze swoim regulaminem.
- Status: aktywna, wykorzystana (saldo 0), wygasła, wyłączona.
- Każda zmiana salda to wpis w historii: wydanie, płatność za zamówienie, zwrot z anulowanego zamówienia, korekta (z powodem i autorem).

**Kasa.**
- Karta pokrywa całe zamówienie: płatność `GIFT_CARD`, wybór płatności znika, nie ma opłaty za pobranie, zamówienie od razu jest opłacone.
- Karta pokrywa część: reszta jest płatna wybraną metodą (przelew, pobranie, płatność online). Kwota przelewu, pobrania, płatności online, Furgonetki i e-maili to „Do zapłaty”, nie „Razem”.
- Saldo jest blokowane w bazie przy składaniu zamówienia. Jeśli kwota karty zmieniła się od pokazania kasy, zamówienie nie przechodzi (`PRICES_CHANGED`).
- Kody kart idą przez ten sam endpoint co kody rabatowe, z tym samym limitem prób.
- Anulowanie zamówienia oddaje kwotę na kartę. Zamówienie opłacone w całości kartą dostaje status płatności „zwrócone”.
- Pozycji zamówienia opłaconego kartą nie można edytować. Zwrot towaru nie oddaje automatycznie pieniędzy na kartę: sprzedawca robi korektę salda.

**Sprzedaż karty jako produktu.**
- Produkt cyfrowy można oznaczyć jako kartę podarunkową (przełącznik w edytorze produktu). Warianty to nominały, np. 50, 100 i 200 zł.
- Po opłaceniu zamówienia każda sztuka staje się kartą o wartości ceny wariantu. Kod idzie e-mailem do kupującego, z informacją, że może go przekazać dalej.
- Wydanie działa raz na pozycję zamówienia. Kolejne zdarzenie „opłacone” nic nie dodaje.
- Kody rabatowe nie obniżają ceny karty. Karty nie można kupić inną kartą.
- Anulowanie zamówienia wyłącza kupione w nim karty.
- Oznaczyć można tylko produkt cyfrowy, z ceną każdego wariantu w zakresie 1–20 000 zł.

**Backend.**
- `V107__gift_cards.sql`:
  - tabele `gift_cards` i `gift_card_transactions` z RLS;
  - `carts.gift_card_id`, `orders.gift_card_id` i `orders.gift_card_minor`;
  - metoda płatności `GIFT_CARD`;
  - `products.gift_card`.
- `orders.GiftCards`: wydanie, lista, szczegóły, korekta, wyłączenie, termin, wysyłka, użycie w kasie, zwrot, wydanie po opłaceniu.
- `catalog.GiftCardProducts` i `GET/PUT /products/{id}/gift-card` (zapis wymaga planu z narzędziami marketingowymi).
- `IssueGiftCardsAfterPayment`: po zdarzeniu `OrderPaid`, po zatwierdzeniu transakcji. W logu nie ma danych klienta.
- `GiftCardsController`: `/api/v1/tenants/{id}/gift-cards`: lista, szczegóły, `by-order`, wydanie, `adjust`, `disable`/`enable`, `expiry`, `send`.
- Sklep: `DELETE /cart/gift-card`.
- Zmiany kart są zapisywane w dzienniku zdarzeń.

**Sklep.**
- Snippet `shop-discount-code` obsługuje kod i kartę w jednym polu. Wiersz karty pokazuje 4 ostatnie znaki i saldo albo powód, dla którego karty nie da się użyć.
- `shop-discount-row` pokazuje w podsumowaniu kasy kwotę karty. Gdy karta pokrywa całość, kasa chowa wybór płatności i pisze dlaczego.
- Nowy snippet `shop-order-gift-card` na stronie zamówienia i w koncie klienta, we wszystkich 6 szablonach: „Karta podarunkowa −X” i „Do zapłaty Y”.
- Wpis `order-gift-card` w kontrakcie silnika; `docs/TEMPLATE_CONTRACT.md` wygenerowany ponownie.

**Panel.**
- Promocje → **Karty podarunkowe**:
  - lista z wyszukiwaniem (4 ostatnie znaki, e-mail, imię) i filtrem statusu;
  - „Wydaj kartę”: wartość, odbiorca, wiadomość, termin; z e-mailem kod idzie od razu do odbiorcy;
  - okno z pełnym kodem (jeden raz) i kopiowaniem;
  - szczegóły karty: saldo, historia z linkami do zamówień, korekta salda, termin, ponowna wysyłka, wyłączenie.
- Edytor produktu cyfrowego: karta **Karta podarunkowa** z przełącznikiem. Gdy jest włączony, karta plików do pobrania się chowa.
- Szczegóły zamówienia: wiersze „Karta podarunkowa” i „Do zapłaty”.

**Testy.**
- `GiftCardsIT` 2/2. Sprawdza:
  - wydanie, kod pokazany raz, walidację, korektę, wyłączenie, termin;
  - pełną i częściową płatność kartą, blokadę zmiany kwoty, zwrot przy anulowaniu, blokadę edycji pozycji;
  - sprzedaż karty jako produktu: wydanie po opłaceniu, e-mail, brak rabatu na kartę, zakaz kupna karty kartą, jednorazowe wydanie i wyłączenie po anulowaniu.
- E2E `gift-cards.spec.ts`: wydanie w panelu → kod w kasie → zamówienie opłacone kartą → saldo 25,10 zł i historia w panelu → przełącznik w edytorze produktu.
- Wyniki:
  - backend 272/272;
  - panel 181/181;
  - sklep 116/116;
  - E2E: 28/28 (w tym nowy `gift-cards.spec.ts`).

## Zestawy produktów: stan ze składników, skład w edytorze, „W zestawie” w sklepie (2026-12-24)

Pozycja 4 z `ANALIZA_BRAKOW.md`. Produkt może być zestawem innych produktów, np. 3 × kubek + 1 × spodek w jednej cenie.
Skład ustawia się w edytorze produktu, w karcie **Zestaw** (uprawnienie `PRODUCTS_WRITE`).

**Jak działa.**
- Składnik to wariant innego produktu z ilością 1–100. Zestaw ma do 20 składników.
- Zestaw ma jeden wariant i śledzi stan. Nie może być produktem cyfrowym ani składnikiem innego zestawu.
- Stan zestawu to liczba pełnych zestawów, które dają wolne stany składników: min(dostępne / ilość). Składniki bez śledzenia stanu nie ograniczają zestawu.
- Stan liczy trigger w bazie przy każdej zmianie stanu składnika. Zapisuje go w zwykłym wierszu magazynu oznaczonym `derived`. Dzięki temu sklep, kasa, feedy, BaseLinker, Allegro i polecenia widzą poprawną dostępność bez zmian w kodzie.
- Zamówienie zdejmuje składniki: rezerwacja, wysyłka, anulowanie i zwrot działają na stanach składników. Każdy składnik zachowuje własne ustawienie „sprzedawaj, gdy brak”.
- Zamówienie, na które brakuje któregoś składnika, jest odrzucane w całości. Nic nie zostaje częściowo zarezerwowane.

**Ochrona danych.**
- Składu nie można zmienić, gdy zestaw ma otwarte zamówienia z rezerwacją (409 `BUNDLE_HAS_OPEN_ORDERS`). Dzięki temu zwolnienie rezerwacji trafia w te same składniki.
- Nie można usunąć produktu ani wariantu, który jest składnikiem zestawu (409 `PRODUCT_IN_BUNDLE` / `VARIANT_IN_BUNDLE`, z nazwami zestawów).
- Stanu zestawu nie zmienia się ręcznie (422 `BUNDLE_STOCK`).
- Zestaw nie pojawia się na liście magazynu, w alertach niskiego stanu ani w wartości magazynu. Liczą się tylko składniki.
- Usunięcie wszystkich składników robi z zestawu zwykły produkt ze stanem 0.

**Backend.**
- `V106__product_bundles.sql`:
  - tabela `bundle_components` z RLS i triggerami odświeżania cache sklepu;
  - kolumna `inventory_items.derived`;
  - funkcja `bundle_available` i trigger `inventory_items_bundles`.
- `catalog.Bundles`: odczyt, zapis z walidacją, lista składników dla sklepu, blokada usuwania składnika.
- `Inventory`: rezerwacja, zwolnienie, wysyłka, zwrot i zmiana stanu rozkładane na składniki.
- `BundleController`: `GET/PUT /api/v1/tenants/{id}/products/{productId}/bundle`.
- Publiczne API produktu ma pole `bundle`: nazwa, slug (tylko gdy składnik jest w sprzedaży), wariant, ilość.
- Zmiana składu jest zapisywana w dzienniku zdarzeń (`catalog.bundle.updated`).

**Panel.**
- Karta **Zestaw** w edytorze produktu (produkt fizyczny z jednym wariantem):
  - wyszukiwanie składnika, a przy produkcie z wariantami wybór wariantu;
  - ilości i usuwanie składników, „Zapisz skład” / „Cofnij”;
  - suma cen składników, cena zestawu i różnica („taniej o …”), liczba dostępnych zestawów;
  - informacja o składnikach, które nie są w sprzedaży osobno.
- Dla zestawu edytor nie pokazuje pola stanu ani przełącznika śledzenia. Zamiast nich jest zdanie, że stan wynika ze składników, z aktualną liczbą.

**Sklep.**
- Snippet `shop-bundle-items` w `templates/_shared`, wstawiony we wszystkich 6 szablonach za formularzem koszyka.
- Pokazuje „W zestawie”: ilość × nazwa, wariant i link do składnika, jeśli jest w sprzedaży osobno.
- Wpis `bundle-items` w kontrakcie silnika; `docs/TEMPLATE_CONTRACT.md` wygenerowany ponownie.

**Pakowanie.**
- Szczegóły zamówienia pokazują pod pozycją zestawu, co włożyć do paczki. Ilości są policzone dla całej pozycji, np. 2 zestawy × 3 kubki = „6 × Kubek”, z SKU składnika.
- Lista pakowania (Drukuj) ma pod zestawem osobny wiersz z polem do odhaczenia dla każdego składnika.
- API: `OrderItemView.parts` (nazwa, wariant, SKU, ilość na jeden zestaw), z `Bundles.packParts`. To aktualny skład zestawu. Nie zmieni się, dopóki zamówienie trzyma rezerwację, więc przy pakowaniu jest zawsze zgodny z tym, co zarezerwowano.

**Testy.**
- `BundlesIT` 1/1. Sprawdza:
  - walidację składu;
  - stan min(10/3, 4) = 3, z pominięciem składnika bez śledzenia;
  - blokadę ręcznej korekty i ukrycie zestawu w magazynie;
  - pole `bundle` w API sklepu;
  - rezerwację składników przy zamówieniu i odrzucenie zamówienia bez częściowej rezerwacji;
  - blokadę zmiany składu i usuwania składnika;
  - wysyłkę (ruch SALE na składniku), anulowanie i rozwiązanie zestawu;
  - skład zestawu w pozycji zamówienia (`items[].parts`).
- `OrdersIT` 22/22 i `ModularityTests` ✔ po dodaniu składu do pozycji zamówienia.
- Cały backend: 270/270 ✔.
- Panel: 178/178 ✔ (nowy `product-bundle.spec.ts`); build ✔.
- Witryna: 115/115 ✔ (nowy test: skład zestawu we wszystkich 6 szablonach).
- E2E `e2e/bundles.spec.ts`: skład w edytorze, liczba zestawów, lista w sklepie, zamówienie zmniejsza stan zestawu i składnika, szczegóły zamówienia rozpisują składniki. Cały E2E: 27/27 ✔.

## E-maile automatyczne: kod na pierwsze zakupy i „Dawno Cię nie było” (2026-12-24)

Pozycja 5 z `ANALIZA_BRAKOW.md`. Sklep sam wysyła dwie wiadomości, które przynoszą sprzedaż bez pracy sprzedawcy.
Ustawienia: **Klienci → E-maile automatyczne** (uprawnienie `MARKETING_WRITE`, plan z narzędziami marketingowymi).

**Kod na pierwsze zakupy.**
- Po potwierdzeniu zapisu na newsletter wiadomość powitalna zawiera osobisty kod: `WITAJ-XXXXXXXX`, 5–20% na zamówienie (API przyjmuje 1–50), ważny 7/14/30 dni.
- Kod działa raz i tylko z adresem, na który przyszedł. Inny adres w kasie dostaje komunikat „przypisany do innego adresu e-mail”.
- Kodu nie dostaje adres, z którego już złożono zamówienie, ani ktoś, kto wypisał się i zapisał ponownie (jeden kod na adres).
- Przypomnienie (opcjonalne) idzie 3 dni przed wygaśnięciem. Warunki: kod nieużyty, brak zamówienia od wysłania kodu, adres nadal zapisany. Zadanie działa co godzinę.

**„Dawno Cię nie było”.**
- Jedna wiadomość na każdą przerwę w zakupach. Dostaje ją klient, którego ostatnie niezanulowane zamówienie było N dni temu (60–365, domyślnie 90).
- Okno ma 30 dni, więc po włączeniu sklep nie pisze do klientów sprzed lat.
- Opcjonalny osobisty kod `WRACAJ-XXXXXXXX` (0 = bez kodu).
- Zadanie działa codziennie o 9:30 czasu polskiego, maksymalnie 300 wiadomości na sklep na przebieg.

**Zgody.**
- Wiadomości idą tylko do adresów, które mogą dostawać marketing (`MarketingConsents.mayEmail`): potwierdzony newsletter albo zgoda z kasy lub panelu, niewycofana.
- Każda wiadomość ma link „Wypisz się” i nagłówki `List-Unsubscribe` (one-click).
- Adres bez zgody jest zapisywany jako pominięty (`skipped`). Nie wraca w kolejnych przebiegach i nie liczy się do wysłanych.

**Backend.**
- `V105__retention_emails.sql`:
  - `discount_codes.issued_by` / `issued_to` (kody osobiste, ukryte na liście rabatów);
  - tabele `retention_settings` i `retention_emails`, obie z RLS.
- `DiscountCodes.issuePersonal`: kod jednorazowy, przypisany do adresu; `evaluate` sprawdza adres w kasie.
- Nowy moduł `pl.shopivo.retention`:
  - `RetentionEmails`: ustawienia, statystyki z 30 dni, wydanie kodu powitalnego, przypomnienia, „dawno Cię nie było”;
  - `RetentionJobs`: zadania z ShedLock;
  - `RetentionController`: `GET/PUT /api/v1/tenants/{id}/marketing/retention`.
- Moduł newslettera nie zależy od nowego modułu: `NewsletterMailer` pyta o kod przez interfejs `newsletter.WelcomeOffer`.
- Szablon `order-notice.html` dostał blok z kodem (etykieta, kod, warunki).
- Statystyki marketingu zbierają kody osobiste w dwóch wierszach: „Kody powitalne (automatyczne)” i „Kody powrotne (automatyczne)”.
- Zmiana kodu, ustawień i wysyłki jest zapisywana w dzienniku zdarzeń (audit).

**Panel.** Dwie karty z przełącznikiem, ustawieniami i wynikami z ostatnich 30 dni: wysłane e-maile, zamówienia z kodem, ich wartość (z prawdziwych zamówień). Pod nimi informacja, kto dostaje wiadomości.

**Testy.**
- `RetentionEmailsIT` 3/3. Sprawdza:
  - kod tylko dla nowego adresu, odrzucony dla innego adresu, jednorazowy i ukryty na liście;
  - statystyki;
  - przypomnienie tylko dla zapisanych i tylko raz;
  - „dawno Cię nie było” tylko ze zgodą, w oknie i raz na przerwę, z kodem użytym w zamówieniu.
- `StorefrontResponseCacheIT`: nowe tabele dopisane do tabel bez wpływu na witrynę.
- Pełny backend: 269 testów. Jedyna porażka to właśnie ten strażnik nowych tabel; po poprawce przechodzi.
- Panel: 174/174 (nowe: `retention-emails.page.spec.ts`), build produkcyjny ✔.
- E2E `retention-emails.spec.ts`:
  - sprzedawca włącza kod w panelu, a ustawienia zostają po przeładowaniu;
  - klient zapisuje się formularzem w sklepie i potwierdza link;
  - e-mail powitalny (Mailpit) zawiera kod;
  - licznik w panelu pokazuje 1.
- Cały zestaw E2E: 26/26.

## Wydajność backendu: pomiar na dużym sklepie, indeksy kluczy obcych, raport klientów (2026-12-24)

Pomiar: jeden sklep wypełniony danymi dużego sprzedawcy (20 001 produktów z wariantami, stanami i historią cen, 30 tys. klientów, 100 tys. zamówień, 200 tys. pozycji; lokalnie, PostgreSQL w Dockerze). Zalogowany sprzedawca przeszedł przez 22 widoki panelu i 6 stron sklepu, zapisano czas każdego wywołania API.
- Listy i wyszukiwanie (zamówienia, produkty, klienci, magazyn), szczegóły i strony sklepu: 60–210 ms. Bez zmian.
- Statystyki przy pierwszym odczycie (wyniki trzyma cache w Redisie do następnej zmiany sprzedaży): Klienci 1,66 s, Sprzedaż ok. 0,65 s, Produkty 0,53 s, Przegląd (summary, top-products) ok. 0,45 s.

Poprawione:
- **V104: indeksy na kluczach obcych**, których rekordy nadrzędne aplikacja usuwa (warianty i produkty przy usuwaniu produktu, marki, kategorie, metody wysyłki, kody rabatowe, pliki cyfrowe, pozycje zamówienia przy edycji, płatności przy zwrotach). Bez indeksu każde takie usunięcie przeszukuje całą tabelę podrzędną wszystkich sklepów (kontrola klucza nie filtruje po sklepie) i trzyma przy tym blokadę. Zmierzone na 620 tys. pozycji zamówień: usunięcie 20 wariantów trwało 1,9 s bez indeksu i 9 ms z indeksem. `if not exists`: na dużej bazie produkcyjnej indeks można zbudować wcześniej przez `CREATE INDEX CONCURRENTLY` pod tą samą nazwą, a migracja go pominie (opis w pliku migracji). Pozostałe klucze bez indeksu pominięte: wskazują na wiersze, których aplikacja nie usuwa (konta użytkowników są anonimizowane, nie usuwane; zamówień, sklepów, planów i subskrypcji nic nie usuwa), a `tenant_id` pokrywają istniejące indeksy złożone.
- **Raport Statystyki → Klienci**: jedno zapytanie zamiast dziewięciu. Każde z dziewięciu od nowa przechodziło przez wszystkie zamówienia sklepu i grupowało je po e-mailu. Teraz zamówienia, podsumowanie klientów i zamówienia okresu liczą się raz (`MATERIALIZED`), a sumy, dni, częstotliwość, kohorty, kraje, miasta i najlepsi klienci powstają z nich jako JSON. Adres dostawy jest czytany tylko dla zamówień z okresu. 1,66 s → 0,65 s. Na dużych danych wyniki są identyczne ze starymi zapytaniami (sumy, mediana 104,2 dnia, dni, najlepsi klienci). Test `OrdersIT` 22/22, cały backend 268/268. Same definicje liczb się nie zmieniły.
- Sprzedaż i Produkty zostały bez zmian: liczą się tylko z zamówień okresu (indeks po dacie), nie z całej historii.

## Wydajność sklepu: pomiar i ukryte slajdy bez priorytetu (2026-12-24)

Pomiar opublikowanego sklepu (Velmira, Playwright, lokalnie):
- Lista produktów: odpowiedź serwera 28–51 ms, 6 plików, ok. 80 kB (runtime 30 kB, style 39 kB, szablon 5 kB). Strona główna: LCP 136 ms (telefon) / 332 ms (komputer), CLS 0,000 na obu.
- Pliki statyczne: Brotli, `Cache-Control: public, max-age=31536000, immutable`, obrazy WebP. Obrazy nie mają `width`/`height`, ale szablon rezerwuje im miejsce w CSS (CLS 0), więc to nie przeszkadza.

Poprawione:
- Silnik (`eagerFirstImages` w `renderer.ts`) zmieniał 6 pierwszych obrazów pierwszej sekcji z leniwych na natychmiastowe, żeby przyspieszyć LCP — także ukryte (`hidden`) slajdy karuzeli. Na stronie głównej Velmiry oznaczało to ok. 88 kB obrazów niewidocznych slajdów pobieranych razem z obrazem głównym. Teraz ukryte obrazy zostają leniwe i nie zajmują miejsca w szóstce; doładują się, gdy slajd się pokaże. Dotyczy wszystkich szablonów.
- Testy: `engine.spec.ts` (ukryty slajd zostaje leniwy, atrybut `data-hidden` nie jest mylony z `hidden`), witryna 114/114.

## Przegląd bezpieczeństwa starszych modułów (2026-12-24)

Sprawdzone automatycznie i ręcznie, bez zmian:
- **Uprawnienia:** każdy endpoint `/api/v1/tenants/{t}/…` ma `@PreAuthorize` (skrypt po wszystkich kontrolerach); jedyny wyjątek to `GET /api/v1/admin/tenants/{id}`, chroniony regułą `/api/v1/admin/**` (administrator lub wsparcie platformy).
- **SQL:** każdy fragment doklejany do zapytań (kolumny, tabele, `order by`) pochodzi ze stałych w kodzie albo ze `switch` po enumie; dane użytkownika idą zawsze jako parametry `?`.
- **Publiczne formularze sklepu:** limity na koszyk, checkout, rejestrację i logowanie klienta, reset hasła, opinie, kontakt, newsletter, powiadomienia o dostępności i wizyty; pozostałe przechodzą przez limit 600/min na IP przy ustalaniu sklepu i mają górne granice danych (10 adresów, 100 pozycji × 999 szt., 200 ulubionych).
- **Pliki:** obrazy sprawdzane po zawartości (magic bytes + dekoder, ochrona przed bombą dekompresyjną), `nosniff`; SVG ikon przez białą listę elementów, parser bez DOCTYPE i encji zewnętrznych, usuwane `on*`, linki zewnętrzne, `javascript:`/`data:`, `@import`.

Poprawione:
- **Żądania z innej strony do API sklepu** (`apps/storefront/src/cross-site.ts`). Sesja klienta to ciasteczko `SameSite=Lax`, a przeglądarki uznają sklepy na subdomenach jednej domeny platformy za tę samą witrynę. Skrypt jednego sklepu (np. dodany przez GTM) mógłby więc wysłać z ciasteczkiem klienta żądanie do innego sklepu. Żądania z treścią JSON blokował już brak CORS, ale żądania bez treści (np. `POST …/account/orders/{nr}/pay`, `…/logout`) by przeszły. Teraz proxy witryny odrzuca zmieniające dane żądania oznaczone przez przeglądarkę `Sec-Fetch-Site: same-site` lub `cross-site` (403 `CROSS_SITE_REQUEST`). Wyjątek: wypisanie z newslettera jednym kliknięciem (RFC 8058), wysyłane przez dostawców poczty. Strony sklepu wołają API pod własnym adresem, więc zwykłe zakupy przechodzą bez zmian.
- Testy: `cross-site.spec.ts` 3/3, witryna 114/114, sprawdzone `curl` (same-site → 403), pełny Playwright 25/25 (zakupy, konto klienta, pliki cyfrowe przez proxy).

## Przegląd bezpieczeństwa: powiadomienia push i automatyzacje (2026-12-24)

Przegląd najnowszego kodu (push, automatyzacje, motyw na koncie). Poprawione w push:

- **Port adresu subskrypcji.** Host był sprawdzany z listą, ale port nie, więc subskrypcja z adresem `https://fcm.googleapis.com:22/…` zostałaby przyjęta, a backend łączyłby się z dowolnym portem usługi. Teraz tylko port domyślny (443).
- **Przejęcie urządzenia.** Ten sam adres subskrypcji przechodził na nowe konto bez sprawdzenia, więc ktoś, kto znałby cudzy adres, mógł podpiąć go pod swoje konto z innymi kluczami i wyciszyć powiadomienia właściciela. Teraz urządzenie innego konta przechodzi tylko z tej samej przeglądarki (te same klucze); inaczej `INVALID_PUSH_KEYS`.
- **Limity.** Zapisywanie urządzeń: 20 na godzinę na konto; próbne powiadomienie: 10 na 10 minut (dalej 429). Nie da się już zasypywać usług push przez nasz serwer.
- **Kliknięcie w powiadomienie** (`sw.js`): ścieżka jest rozwiązywana do pełnego adresu i musi mieć pochodzenie panelu. Wcześniej `/\inna-strona` przechodziło sprawdzenie „zaczyna się od /”, a przeglądarka czyta to jako inną domenę.

Sprawdzone bez zmian: e-mail automatyzacji escapuje treść sprzedawcy (`th:text`), wszystkie endpointy automatyzacji mają `@PreAuthorize` (`ORDERS_READ` / `STORE_SETTINGS_WRITE`), `tenant_id` zawsze z kontekstu serwera; `PUT /account/theme` przyjmuje tylko wartości enuma.

Testy: nowy `PushSenderTest` (dozwolone i odrzucane adresy: port, userinfo, http, podobna domena, adres metadanych chmury), `PushNotificationsIT` 2/2 (doszło: obcy z cudzym adresem i swoimi kluczami → odrzucony, urządzenie zostaje; 11. próbne → 429), `sw.js` sprawdzony w Node na adresach `/\evil.com`, `//evil.com`, `https://evil.com`. Cały backend 266/266 (BUILD SUCCESS), E2E `push-notifications.spec.ts` 1/1.

## Mniejsza paczka startowa panelu: koniec ostrzeżenia budżetu (2026-12-24)

- Analiza `browser-stats.json` pokazała, że do paczki startowej trafiały wszystkie klienty API z `@shopivo/api-client`, także `admin-api` (panel platformy), którego panel sprzedawcy nie używa. Biblioteka nie miała własnego `package.json`, więc esbuild uznawał każdy jej plik za taki, który może mieć efekty uboczne, i nie usuwał nieużywanych.
- Nowy `libs/api-client/package.json` z `"sideEffects": false` (biblioteka nic nie wykonuje na poziomie modułu, sprawdzone). Nieużywane klienty wypadają z paczki startowej; strony ładowane leniwie dostają swoje jak wcześniej.
- Wynik: `main` 377,6 → 336,2 kB, paczka startowa 514,0 → 472,6 kB (budżet 500 kB, ostrzeżenie zniknęło; po kompresji ok. 110 kB). Panel platformy: 421 kB; witryna bez zmian.
- Testy: panel 171/171, witryna 111/111, buildy panelu, panelu platformy i witryny bez ostrzeżeń, pełny Playwright 25/25.

## E2E: rejestracja przez formularz czeka na limit zamiast padać (2026-12-24)

- `merchant-onboarding.spec.ts` w pełnym przebiegu trafiał na limit rejestracji (5 na minutę z jednego IP, jak na produkcji), bo wcześniejsze testy zakładają konta z tego samego adresu. Test zakłada konto przez formularz, więc pomocnik `PanelApi.send`, który już czekał na limit, go nie obejmował.
- Teraz test obserwuje odpowiedź `POST /auth/register`: przy 429 czeka tyle, ile podał serwer (`retryAfterSeconds`, najwyżej 70 s), i wysyła formularz drugi raz, jak zrobiłby to człowiek. Limit w backendzie bez zmian.
- Wynik: pełny Playwright 25/25 (onboarding 45 s, w tym odczekanie limitu).

## Panel jako aplikacja na telefonie i powiadomienia push o nowych zamówieniach (2026-12-24)

Pozycja 15 z `ANALIZA_BRAKOW.md`. Panel można zainstalować jako aplikację, a nowe zamówienie od klienta przychodzi jako powiadomienie, także gdy panel jest zamknięty.

- Aplikacja (PWA): manifest ma `id`, `scope`, `start_url: /start`, `display: standalone`, opis i ikony. `public/sw.js` to service worker tylko do powiadomień: pokazuje powiadomienie z treści push i po kliknięciu otwiera wskazaną stronę panelu (tylko ścieżki tego panelu, inne → `/start`). Nie przechowuje panelu offline. Rejestruje go `InstallPrompt` przy starcie aplikacji; ta sama usługa zapamiętuje propozycję instalacji z Chrome/Edge, więc karta może pokazać przycisk „Zainstaluj aplikację”. Usunięty zdublowany `theme-color` w `index.html`. nginx podaje `sw.js` i `manifest.webmanifest` z `Cache-Control: no-cache` (reszta JS ma roczny cache; `nginx -t` OK).
- Panel → Powiadomienia → karta **„Powiadomienia o nowych zamówieniach”** (należy do konta, nie do sklepu): „Włącz na tym urządzeniu” (zgoda przeglądarki → subskrypcja z kluczem serwera → zapis), „Wyślij próbne”, „Wyłącz na tym urządzeniu” i lista innych urządzeń użytkownika („Safari · iPhone”, kiedy włączone, ostatnie powiadomienie) z „Wyślij próbne” i „Usuń”. Uczciwe stany: serwer bez kluczy („nie są jeszcze uruchomione…”), zablokowana zgoda (jak odblokować), przeglądarka bez push, iPhone/iPad poza aplikacją (najpierw „Do ekranu początkowego”).
- Backend: moduł `push`. V103 `push_subscriptions` (użytkownik, endpoint, klucze przeglądarki, nazwa urządzenia z User-Agent, daty; bez RLS, bo należy do konta). API `/api/v1/account/push`: `GET /config`, `GET/POST /devices`, `DELETE /devices/{id}`, `POST /devices/{id}/test`. Ta sama przeglądarka ponownie → ten sam wiersz (przejmuje go aktualny użytkownik), do 20 urządzeń na konto. Endpoint i klucze nigdy nie wracają do panelu.
- Wysyłka bez zewnętrznej biblioteki: `WebPushCrypto` szyfruje treść wg RFC 8291 (`aes128gcm`, ECDH P-256 + HKDF) i podpisuje VAPID (RFC 8292, ES256). Zgodność sprawdzona wektorem z referencyjnej biblioteki Pythona `http_ece` (wynik bajt w bajt). `PushSender`: tylko HTTPS do usług push z listy (`SHOPIVO_PUSH_ALLOWED_HOSTS`: FCM, Mozilla, Apple, Windows) — inny adres jest odrzucany już przy zapisie (ochrona przed SSRF), bez przekierowań, TTL 24 h, `Urgency: high`. 404/410 od usługi usuwa urządzenie. W logach tylko host usługi.
- Nowe zamówienie: `NewOrderPush` po zatwierdzeniu `OrderPlaced` (asynchronicznie), tylko zamówienia złożone przez klienta w sklepie (nie wpisane w panelu). Trafia na urządzenia aktywnych członków zespołu z dostępem do zamówień: „Nowe zamówienie nr 1042” / „Nazwa sklepu · 135,00 zł”, kliknięcie otwiera zamówienie. Bez danych klienta w treści.
- Klucze: para VAPID przez zmienne środowiskowe (`SHOPIVO_PUSH_VAPID_PUBLIC_KEY`, `SHOPIVO_PUSH_VAPID_PRIVATE_KEY`; wygenerować raz, np. `npx web-push generate-vapid-keys`, prywatny w menedżerze sekretów, nigdy w repozytorium — opis w `DEPLOYMENT.md` i `.env.example`). Bez kluczy push jest wyłączony, a karta to mówi. Profil dev tworzy klucze tymczasowe (do restartu).
- Testy: `WebPushCryptoTest` 3/3 (wektor referencyjny, podpis VAPID, walidacja kluczy); `PushNotificationsIT` 1/1 z lokalną usługą push — test działa jak przeglądarka (własna para kluczy, odszyfrowanie treści, weryfikacja podpisu VAPID): obcy host i adres metadanych chmury odrzucone, złe klucze odrzucone, bez sesji 401/403, próbne powiadomienie dochodzi zaszyfrowane, cudze urządzenie → 404, zamówienie z panelu nie wysyła nic, zamówienie klienta dochodzi z numerem i kwotą, 410 usuwa urządzenie. Panel: `push-card.spec.ts` 4/4, cały panel 171/171, witryna 111/111. E2E `push-notifications.spec.ts`: manifest i `sw.js` podawane, service worker zarejestrowany, włączenie (klucz serwera 65 B) → urządzenie „to urządzenie” na koncie → wyłączenie usuwa je. Headless Chromium nie ma usługi push ani okna zgody, więc w E2E są one zastąpione; dostarczenie i szyfrowanie sprawdza `PushNotificationsIT`. Cały backend 264/264 (BUILD SUCCESS). Pełny Playwright 24/25: `merchant-onboarding.spec.ts` znów trafił na limit rejestracji („Zbyt wiele prób…”), uruchomiony osobno 2/2.
- Build panelu: paczka początkowa 514 kB (ostrzeżenie budżetu 500 kB było już wcześniej; `InstallPrompt` dodaje ok. 1 kB, bez importu `shared-ui`).

## Motyw panelu zapisany na koncie (2026-12-24)

Pozycja 14 z `ANALIZA_BRAKOW.md`. Jasny / ciemny / systemowy motyw panelu jest teraz częścią konta, nie przeglądarki.

- Backend: V102 dodaje `users.panel_theme` (`LIGHT`/`DARK`/`SYSTEM`, null dopóki użytkownik nie wybierze). `GET /api/v1/auth/me` zwraca `panelTheme`, `PUT /api/v1/account/theme` zapisuje wybór (zła wartość lub brak pola → 400, bez sesji → 401/403).
- Panel (`ThemePreference`): po zalogowaniu motyw z konta wygrywa z kopią w przeglądarce. Jeżeli konto nie ma jeszcze motywu, a przeglądarka ma zapamiętany jasny lub ciemny, panel jednorazowo przenosi go na konto, więc wcześniejszy wybór nie przepada. Kopia w `localStorage` zostaje, żeby `theme-init.js` ustawił motyw przed pierwszym renderem (bez białego mignięcia).
- Zmiana motywu (Konto → Wygląd panelu i przełącznik w menu) działa od razu i zapisuje się na koncie. Gdy zapis się nie uda, motyw zostaje na tym urządzeniu, a panel pokazuje komunikat. Opis na stronie: „Wybór zapisujemy na Twoim koncie, więc panel wygląda tak samo na każdym komputerze i telefonie.”
- `ThemePreference` ładuje się przy starcie, więc nie importuje `@shopivo/shared-ui` (import `ToastService` podnosił paczkę początkową z 513 kB do 1,03 MB, ponad próg błędu). Komunikat pokazują wywołujące strony.
- Testy: `PanelThemeIT` 1/1 (dwie sesje jak dwa urządzenia, walidacja, brak sesji), cały backend 260/260 (BUILD SUCCESS); `theme-preference.spec.ts` 6/6 (konto wygrywa z przeglądarką, jednorazowe przeniesienie, zapis po zmianie), panel 167/167, witryna 111/111. E2E `panel-theme.spec.ts`: ciemny wybrany na jednym urządzeniu → nowa przeglądarka z jasnym systemem po zalogowaniu pokazuje ciemny panel. Pełny Playwright 24/24.

## Automatyzacje: proste reguły „jeśli → to” (2026-12-24)

Pozycja 9 z `ANALIZA_BRAKOW.md`. Sprzedawca układa regułę z gotowych klocków, bez programowania.

- Panel: Zamówienia → **Automatyzacje** (`/sklep/{id}/automatyzacje`). Lista reguł z opisem w jednym zdaniu („Gdy zamówienie zostanie złożone, jeśli kwota od 500,00 zł → tag klienta „VIP”, e-mail do zespołu”), licznikiem uruchomień i przełącznikiem włącz/wyłącz. Pusta strona ma cztery przykłady (duże zamówienie, stały klient, opłacone do realizacji, pierwsze zamówienie); przykład tylko wypełnia edytor i nic nie zapisuje.
- Edytor: Kiedy (zamówienie złożone / opłacone) → Jeśli (do 5 warunków, wszystkie muszą być spełnione: kwota od / poniżej, co najmniej N. zamówienie klienta, pierwsze zamówienie, sposób płatności, zawiera produkt z wyszukiwarką) → To (1–5 akcji: tag klienta, notatka w zamówieniu, e-mail do zespołu, przyjęcie do realizacji). Przy istniejącej regule widać 20 ostatnich uruchomień z linkami do zamówień. Usuwanie wymaga drugiego kliknięcia.
- Backend: moduł `automations` (V101: `automation_rules`, `automation_runs` z RLS). Reguły uruchamia `AutomationRunner` asynchronicznie po zatwierdzeniu transakcji (`OrderPlaced`, `OrderPaid`). Każda reguła działa najwyżej raz na zamówienie (unikalny `rule_id, order_id`). Warunki sprawdzane na świeżo pobranym zamówieniu; liczba zamówień klienta pomija anulowane i liczy po `customer_id` albo e-mailu. Każda akcja wykonuje się osobno: błąd jednej nie blokuje pozostałych i trafia do historii jako „nie udało się …”.
- Ślad: wpis „Automatyzacja „nazwa”: …” w historii zamówienia (pomarańczowa kropka), wiersz w `automation_runs`, licznik i data ostatniego uruchomienia przy regule. E-mail do zespołu idzie do aktywnych członków z dostępem do zamówień (szablon `order-notice`), z linkiem do zamówienia.
- „Przyjęcie do realizacji” zmienia status tylko zamówienia „Nowe”; w innym przypadku w historii jest „pominięte”.
- Uprawnienia: lista i historia uruchomień — `ORDERS_READ`; tworzenie, edycja, włączanie, usuwanie — `STORE_SETTINGS_WRITE`. Limity: 25 reguł na sklep, nazwa do 80 znaków, tag do 40, notatka i wiadomość do 500. Zmiana reguły sprawdza wersję (`VERSION_CONFLICT`).
- Testy: cały backend 259/259 (BUILD SUCCESS), w tym `AutomationRulesIT` 1/1 (walidacja, 404 dla cudzego sklepu, tag VIP + e-mail + notatka, tag przy 3. zamówieniu, ORDER_PAID + produkt → w realizacji, wyłączona reguła nie działa, jedno uruchomienie na zamówienie, konflikt wersji, usuwanie). Panel: `automations.page.spec.ts` (opis reguły) 3/3, cały panel 164/164, witryna 111/111. E2E `automations.spec.ts`: reguła z przykładu z dodatkowym warunkiem płatności, zamówienie 499 zł + dostawa → e-mail do zespołu w Mailpit, wpis w historii zamówienia, tag VIP u klienta, licznik, historia uruchomień, wyłączenie.
- Pełny Playwright: 22/23. `merchant-onboarding.spec.ts` w pełnym przebiegu trafia na limit rejestracji („Zbyt wiele prób. Spróbuj ponownie za chwilę.” w zrzucie strony), bo wcześniejsze testy zakładają konta z tego samego adresu IP; uruchomiony osobno przechodzi 2/2. Do poprawy osobno (np. wyższy limit w profilu dev E2E).
- Build panelu: ostrzeżenie budżetu paczki początkowej (515 kB przy progu 500 kB) było już wcześniej (20.12: 501,5 kB). Strona automatyzacji ładuje się leniwie i nie jest jego przyczyną.

## Podsumowanie sklepu e-mailem: codziennie lub co tydzień (2026-12-24)

Pozycja 10 z `docs/ANALIZA_BRAKOW.md`. Sprzedawca widzi najważniejsze liczby bez logowania się do panelu.

**Panel (Powiadomienia).**
- Nad listą powiadomień jest karta „Podsumowanie e-mailem” z wyborem: Wyłączone, Codziennie, Co tydzień. Zmiana zapisuje się od razu.
- Każdy członek zespołu ustawia podsumowanie sam dla siebie, osobno w każdym sklepie. Nikt nie włącza go komuś innemu. Domyślnie jest wyłączone.
- Karta pokazuje adres, na który idą wiadomości, i co zawierają (zależnie od roli).
- „Wyślij próbne teraz” wysyła od razu wiadomość na własny adres. Próbne podsumowanie obejmuje dzisiejszy dzień do bieżącej godziny i ma w temacie „Próbne podsumowanie”.

**Wysyłka (backend, moduł `digests`).**
- Codzienne podsumowanie wychodzi o 7:00 czasu sklepu i dotyczy poprzedniego dnia. Tygodniowe wychodzi w poniedziałek o 7:00 i dotyczy ostatnich 7 dni.
- Zadanie działa co godzinę (ShedLock, `shopivo.digests.cron`). Wysyłka jest najpierw rezerwowana w bazie (`last_sent_at`), więc ta sama wiadomość nie wyjdzie dwa razy. Podsumowanie spóźnione o ponad 12 godzin (np. po awarii) czeka na następny termin.
- Po włączeniu nic nie wychodzi od razu: pierwsze przychodzi w najbliższym terminie.
- Gdy w danym okresie nie ma zamówień, nic nie czeka na obsługę i nie ma niskich stanów, wiadomość nie jest wysyłana.
- Pomijani są: członkowie wyłączeni z zespołu, konta nieaktywne i zawieszone sklepy.

**Treść (tylko prawdziwe dane, zależnie od roli).**
- Sprzedaż (uprawnienie do statystyk): przychód i liczba zamówień z porównaniem do poprzedniego okresu (tylko gdy jest z czym porównać), średnia wartość, nowi klienci, 3 najlepiej sprzedające się produkty.
- Do zrobienia (uprawnienie do zamówień): nowe do przyjęcia, w realizacji, czekające na wpłatę, do zwrotu pieniędzy, zwroty do rozpatrzenia. Każdy wiersz linkuje do przefiltrowanej listy w panelu.
- Niski stan (uprawnienie do produktów): do 5 wariantów z liczbą sztuk i link do magazynu z filtrem „niski stan”.
- Rola bez żadnego z tych uprawnień nie może włączyć podsumowania (`DIGEST_NOT_AVAILABLE`).

**API.** `GET/PUT /api/v1/tenants/{t}/digest` oraz `POST /api/v1/tenants/{t}/digest/test`. Dotyczą zawsze zalogowanej osoby. Sklep i rola są brane z członkostwa, nie z żądania.

**Baza.** `V100__store_digests.sql`: tabela `store_digests` (sklep × osoba, częstotliwość, czas ostatniej wysyłki) z RLS.

**Testy.**
- `StoreDigestsIT` (3 testy): treść według roli (właściciel, obsługa klienta bez sprzedaży), jedna wysyłka na dzień, próbne podsumowanie, wyłączenie, brak dostępu z innego sklepu, cichy sklep bez wiadomości, terminy dzienne i tygodniowe.
- E2E `digest.spec.ts`: włączenie w Powiadomieniach, próbne podsumowanie w Mailpit, zapamiętanie po odświeżeniu, wyłączenie.

## Edycja zamówienia po złożeniu (2026-12-23)

Pozycja 12 z `docs/ANALIZA_BRAKOW.md`. Wcześniej, żeby zmienić zamówienie, trzeba było je anulować i złożyć nowe.

**Panel (szczegóły zamówienia).**
- Przycisk „Edytuj” w karcie produktów otwiera okno edycji:
  - zmiana ilości, usunięcie pozycji (z możliwością przywrócenia przed zapisem), dodanie produktu z wyszukiwarki (z wyborem wariantu);
  - sumy liczy serwer przy każdej zmianie, tym samym kodem co zapis: produkty, rabat, dostawa i opłaty, razem (stara kwota przekreślona), „Klient dopłaci” lub „Zwrócisz klientowi” przy opłaconym zamówieniu;
  - braki na stanie są pokazane przy pozycji i blokują zapis;
  - opcja „Wyślij klientowi e-mail z nowym podsumowaniem” (domyślnie włączona).
- Gdy edycja jest niemożliwa, przycisk jest wyłączony, a powód jest w podpowiedzi: zamówienie wysłane, utworzona przesyłka, wystawiona faktura.
- W karcie „Adres dostawy” jest „Zmień” (do wysyłki i utworzenia przesyłki). Zmiana trafia do historii.
- W karcie płatności jest „Wpłacono”, a przy różnicy: „Do dopłaty przez klienta” lub „Do zwrotu klientowi” z podpowiedzią, co zrobić, i przyciskiem „Oznacz jako rozliczone”. Przy płatności online zwrot robi się istniejącym „Zwróć pieniądze”.

**Zasady (backend, `OrderEdits`).**
- Edycja jest możliwa tylko w stanie „Nowe” lub „W realizacji”, bez aktywnej przesyłki (etykiety) i bez zwróconej płatności. Zmiana produktów jest też zablokowana po wystawieniu faktury, bo zamówienie rozjechałoby się z fakturą.
- Pozycje z zamówienia zostają w cenie sprzedaży, a ich część rabatu skaluje się z ilością. Dodane produkty mają aktualną cenę z katalogu, bez rabatu. Ten sam produkt dodany ponownie trafia do istniejącej pozycji w jej cenie.
- Dostawa, opłata za pobranie i opłaty prezentowe się nie zmieniają. VAT jest liczony od nowa.
- Rezerwacje stanów idą za nowymi ilościami: zwiększenie rezerwuje (brak towaru odrzuca zapis), zmniejszenie i usunięcie zwalnia.
- Produkt fizyczny nie może trafić do zamówienia bez dostawy.
- Zamówienie musi mieć co najmniej jedną pozycję. Wersja zamówienia chroni przed nadpisaniem cudzej zmiany (`VERSION_CONFLICT`).
- Zapis aktualizuje sumę wydatków klienta, dodaje wpis w historii („Zmieniono produkty: …, Razem: X → Y”) i w dzienniku audytu.
- Produkt cyfrowy dodany do opłaconego zamówienia dostaje link do pobrania tak jak po płatności (raz na zamówienie).
- E-mail do klienta „Zmiana w zamówieniu nr …” zawiera nowe podsumowanie. Przy opłaconym zamówieniu podaje różnicę, przy przelewie aktualną kwotę do zapłaty, przy pobraniu kwotę przy odbiorze.
- Migracja V99 dodaje `orders.paid_minor`, czyli ile klient faktycznie zapłacił. Dla opłaconych zamówień uzupełnia się ją kwotą zamówienia.
  - Ręczne „Oznacz jako opłacone” zapisuje kwotę zamówienia.
  - Płatność online zapisuje kwotę u operatora, bo płatność rozpoczęta przed edycją ma starą kwotę.
  - Różnica to kwota zamówienia minus wpłata. „Oznacz jako rozliczone” wyrównuje ją i zapisuje w historii dopłatę albo zwrot.
- Endpointy pod `/orders/{id}`:
  - `GET /edit` (stan i różnica);
  - `POST /edit/preview`;
  - `POST /edit`;
  - `PUT /shipping-address`;
  - `POST /balance/settled`.
  Odczyt wymaga `ORDERS_READ`, zmiany `ORDERS_WRITE`.

**Testy.**
- `OrderEditsIT` (2 testy):
  - podgląd bez zapisu i stany bez zmian;
  - brak towaru w podglądzie i przy zapisie;
  - brak zmian, puste zamówienie, nieaktualna wersja;
  - zapis z rezerwacjami i e-mailem;
  - różnica po opłaceniu i jej rozliczenie;
  - zwolnienie rezerwacji usuniętej pozycji;
  - adres (błędny kod odrzucony);
  - blokada po wysyłce, izolacja sklepów;
  - zamówienie bez dostawy i ten sam produkt dodany ponownie.
- Przy pisaniu testu wyszedł błąd: nowo dodana pozycja była od razu usuwana jako „usunięta”. Poprawione przed commitem.
- E2E `e2e/order-edit.spec.ts`: opłacone zamówienie, 2 kubki i dodany talerz, kwota 243,80 zł i dopłata 178,90 zł w oknie, zapis, rozliczenie dopłaty, zmiana adresu.
- Wyniki: backend 255/255, E2E 21/21 (pełny przebieg), panel 161/161, sklep 111/111.

## Zapisane widoki list zamówień i produktów (2026-12-23)

Pozycja 13 z `docs/ANALIZA_BRAKOW.md`.

**Panel.**
- Nad listą zamówień i listą produktów jest pasek „Zapisane widoki”. Pojawia się dopiero, gdy sklep ma widoki albo gdy na liście ustawiono filtr.
- Przy ustawionych filtrach jest przycisk „Zapisz widok” z nazwą, np. „Pobranie do wysłania”. Widok zobaczy cały zespół sklepu.
- Kliknięcie widoku ustawia jego filtry, a ponowne kliknięcie je czyści. Widok, którego filtry są ustawione, jest zaznaczony.
- Po zmianie filtrów otwartego widoku pojawia się link „Zapisz zmiany w widoku …”. W menu widoku są „Zmień nazwę” i „Usuń widok”.
- Zamówienia dostały filtr metody płatności (przelew, za pobraniem, online, inna), żeby dało się zapisać widok „Pobranie”.

**Backend.**
- Migracja V98, tabela `saved_views`. Widoki należą do sklepu. Nazwa jest unikalna w liście bez względu na wielkość liter. Do 20 widoków na listę.
- Moduł `savedviews`, endpointy `/orders/views` i `/products/views` (GET, POST, PUT, DELETE). Uprawnienia: `ORDERS_READ` dla widoków zamówień, `PRODUCTS_READ` dla widoków produktów.
- Zapisywane są tylko znane filtry ze znanymi wartościami:
  - zamówienia: status, płatność, metoda, kolejka, szukaj;
  - produkty: status, kategoria, niski stan, sortowanie, szukaj.
- `GET /orders` przyjmuje `paymentMethod`.
- Poprawka bezpieczeństwa z poprzedniej zmiany: tabele `product_files`, `order_downloads` i `order_download_counts` (V97) nie miały polityk RLS, które mają pozostałe tabele sklepów. V98 je dodaje. `DigitalFilesIT` przechodzi z włączonym RLS.

**E2E.**
- Pełny przebieg zakłada więcej kont niż 5 na minutę, na ile pozwala limit rejestracji z jednego IP. To była przyczyna wcześniejszych losowych błędów 429 w testach zakupu i domeny.
- `PanelApi.send` po 429 przy rejestracji czeka tyle, ile podaje `retryAfterSeconds`, i próbuje jeszcze raz. Limit czasu testu podniesiony do 150 s. Limit w backendzie bez zmian.

**Testy.**
- `SavedViewsIT`: zapis, nazwa zajęta, nieznany filtr lub wartość, brak filtrów, osobne widoki produktów, zmiana nazwy i filtrów, izolacja sklepów, usuwanie, filtr metody płatności.
- E2E `e2e/saved-views.spec.ts`: zapis z filtrów, otwarcie po przeładowaniu, zapis zmian, zmiana nazwy, usunięcie.
- Wyniki: backend 253/253, E2E 20/20 (pełny przebieg), panel 161/161, sklep 111/111.

## Zbiorcza zmiana cen i stanów z podglądem (2026-12-23)

Pozycja 11 z `docs/ANALIZA_BRAKOW.md`. Wcześniej na liście produktów zbiorczo dało się zmienić tylko status.

**Panel.**
- Pasek zaznaczonych produktów ma dwa nowe przyciski: „Zmień ceny” i „Zmień stany”. Otwierają okno, które przed zapisem pokazuje tabelę „Teraz → Po zmianie” dla każdego wariantu.
- Ceny:
  - obniżka lub podwyżka o procent albo o kwotę, albo jedna cena dla wszystkich;
  - zaokrąglenie do końcówki ,99 zł albo do pełnych złotych;
  - opcja „Pokaż dotychczasową cenę jako przekreśloną”, tylko przy obniżce.
- Stany: dodanie sztuk (przyjęcie), odjęcie sztuk albo ustawienie stanu. Warianty bez śledzenia stanu są pomijane, a podgląd to pokazuje.
- Jeśli zmiana jest niemożliwa (cena ≤ 0, stan poniżej zera albo poniżej sztuk zarezerwowanych w zamówieniach), podgląd pokazuje, którego produktu to dotyczy, a zapis jest zablokowany.

**Backend.**
- `BulkEdits` i `POST /products/bulk/prices` oraz `/products/bulk/stock`. Z `apply=false` zwraca podgląd, z `apply=true` zapisuje. Wynik liczy jedna i ta sama funkcja, więc podgląd zgadza się z zapisem.
- Jednorazowo do 200 produktów. Produkty są blokowane w bazie na czas zapisu, a zapis odbywa się w jednej transakcji: albo wszystko, albo nic.
- Ceny:
  - trafiają do historii cen, więc najniższa cena z 30 dni (Omnibus) liczy się dalej poprawnie;
  - „cena przed obniżką”, która nie byłaby wyższa od nowej ceny, jest usuwana;
  - wersja produktu rośnie, więc otwarty edytor nie nadpisze zmiany.
- Stany zapisują się przez `Inventory.adjust` jako ruchy magazynowe (przyjęcie, korekta albo „ustaw”) z notatką „Zmiana zbiorcza”. Dzięki temu działają też powiadomienia „gdy wróci” i synchronizacje.
- Wpisy w dzienniku zdarzeń: `catalog.product.bulk_price` i `catalog.product.bulk_stock`.
- Uprawnienie `PRODUCTS_WRITE`. Produkty innego sklepu są pomijane.

**Czego nie ma.** Edycji cen bezpośrednio w tabeli produktów.

**Testy.**
- `BulkEditsIT`: podgląd bez zapisu, -20% z końcówką ,99 i ceną przekreśloną, historia cen, wersja produktu, usuwanie zbędnej ceny przekreślonej, odrzucenie ceny ≤ 0 z nazwą produktu, +5 sztuk z ruchem magazynowym, pominięcie produktu bez stanu, odrzucenie stanu poniżej zera, ustawienie stanu, inny sklep.
- E2E `e2e/bulk-edit.spec.ts`: ceny z podglądem i zapisem, stany, blokada przy zbyt dużym odjęciu.
- Wyniki:
  - backend 251/251;
  - panel 161/161, sklep 111/111;
  - E2E: 17 z 19 w pełnym przebiegu. Testy zakupu i domeny w subskrypcji padły po ~0,2 s, ale uruchomione ponownie osobno przeszły.

## Produkty cyfrowe: pliki do pobrania po opłaceniu zamówienia (2026-12-23)

Pozycja 3 z `docs/ANALIZA_BRAKOW.md`. Wcześniej produkt typu „Cyfrowy” dało się sprzedać, ale klient nie dostawał nic do pobrania.

**Panel.**
- Edytor produktu cyfrowego ma kartę „Pliki do pobrania”: do 10 plików, każdy do 500 MB, z paskiem postępu, anulowaniem i usuwaniem. Bez pliku pokazuje się ostrzeżenie.
- Zamówienie ma kartę „Pliki do pobrania”: kiedy wysłano link, do kiedy działa i ile razy pobrano każdy plik (np. 1/5).
- Przycisk „Wyślij nowy link” wysyła nowy link: stary przestaje działać, liczniki pobrań zaczynają się od zera, a link znów działa 30 dni.

**Backend.**
- Migracja V97: tabele `product_files`, `order_downloads` (przechowywany jest tylko SHA-256 tokenu) i `order_download_counts`.
- Moduł `downloads`. Plik wysyłany jest jako surowa treść żądania, nie multipart, więc nie dotyczy go limit 10 MB dla zdjęć. Jest strumieniowany do pliku tymczasowego i do magazynu plików (`ObjectStorage.putFile`/`open`, lokalnie i S3).
- Pliki wliczają się do limitu miejsca w planie (`StorageUsage` w module media).
- Po `OrderPaid` klient dostaje jeden e-mail „Pliki z zamówienia nr … są gotowe do pobrania” z przyciskiem „Pobierz” przy każdym pliku. Link działa 30 dni i pozwala pobrać każdy plik 5 razy. W historii zamówienia pojawia się wpis. Reply-To wskazuje e-mail kontaktowy sklepu.
- `GET /api/v1/storefront/downloads/{token}/{plik}` wymaga sklepu pasującego do adresu, nie wymaga opublikowanego sklepu.
  - Odrzuca link wygasły, po limicie, z anulowanego lub zwróconego zamówienia albo zastąpiony nowym.
  - Plik idzie jako załącznik (`application/octet-stream`, `nosniff`). W razie błędu pokazuje się krótka strona z wyjaśnieniem.
- Produktu, którego pliki klienci mogą jeszcze pobierać, nie da się usunąć (komunikat: „Zarchiwizuj go zamiast usuwać”). Przy usunięciu innego produktu jego pliki są sprzątane z magazynu plików (`ProductRemoval` w katalogu).

**Sklep (SSR).** Adres `/pobierz/{token}/{plik}` na domenie sklepu przekazuje plik strumieniowo. Limit czasu dotyczy tylko nagłówków, więc duże pliki też się pobierają.

**Testy.**
- `DigitalFilesIT`: przesyłanie i walidacja, izolacja sklepów, e-mail po opłaceniu, 5 pobrań i limit, zły token, inny sklep, nowy link, blokada usunięcia produktu, anulowane zamówienie.
- E2E `e2e/digital-downloads.spec.ts`: plik dodany w edytorze, opłacone zamówienie, link z Mailpita, pobranie przez serwer sklepu, licznik w zamówieniu, nowy link unieważnia stary.
- Wyniki: backend 250/250 (pełne `verify` na czystym katalogu raportów; wcześniejsze 251 liczyło stary raport, który został w katalogu), E2E 18/18 (test domeny w subskrypcji raz padł w pełnym przebiegu, a uruchomiony osobno przeszedł), panel 161/161, sklep 111/111.

**Uwaga (bez zmian):** zamówienie z samym produktem cyfrowym nadal ma w panelu nagłówek „Do wysłania · Bez dostawy”.

## „Powiadom mnie, gdy wróci”: zapis przy wyprzedanym produkcie, e-mail po uzupełnieniu stanu (2026-12-23)

Pozycja 1 z `docs/ANALIZA_BRAKOW.md`.

**Sklep (wszystkie 6 szablonów).** Wspólny fragment `templates/_shared/snippets/shop-notify-me.liquid` (część kontraktu `notify-me`) jest wstawiony pod formularzem „Do koszyka” w `main-product.liquid` każdego szablonu.
- Gdy wyprzedany jest cały produkt, pojawia się karta „Powiadom mnie, gdy wróci” z polem e-mail.
- Gdy wyprzedana jest tylko część wariantów, pojawia się zwinięty link „Nie ma Twojego wariantu?” z listą tylko tych niedostępnych wariantów.
- Formularz nie pojawia się przy nadchodzącej premierze ani gdy sprzedawca wyłączył tę funkcję.
- Zabezpieczenia: honeypot, captcha, limity żądań (adres IP i adres e-mail) oraz ograniczenie do 20 otwartych próśb na jeden adres.
- Pod formularzem jest informacja „Adres posłuży tylko do tej jednej wiadomości” z linkiem do polityki prywatności.

**Backend.**
- Migracja V96: tabela `stock_alerts` i kolumna `store_preferences.back_in_stock`, domyślnie włączona.
- Moduł `stockalerts`:
  - `POST /api/v1/storefront/stock-alerts` zapisuje prośbę;
  - `GET /api/v1/tenants/{id}/stock-alerts` zwraca listę dla panelu (uprawnienie `PRODUCTS_READ`).
- Zadanie co 5 minut (ShedLock) wysyła jedną wiadomość, gdy wariant znów jest w sprzedaży. Działa przy każdym sposobie zmiany stanu: ręcznie, przez zwrot, import czy integrację.
- Prośba jest oznaczana jako obsłużona przed wysyłką, więc nikt nie dostanie wiadomości dwa razy. Reply-To wskazuje e-mail kontaktowy sklepu.
- Retencja: 30 dni po wysyłce, 180 dni dla próśb niewysłanych.
- Prośby klienta są ujęte w eksporcie danych i usuwane przy żądaniu usunięcia danych (RODO).

**Panel.**
- Ustawienia → Sklep i zakupy → Katalog: przełącznik „Formularz przy wyprzedanych produktach”, plus wiersz w podsumowaniu.
- Magazyn: karta „Klienci czekają na powrót” z listą wariantów (liczba oczekujących, od kiedy, status) i podsumowaniem 30 dni (wysłane wiadomości, zamówienia po nich). Przycisk „Uzupełnij stan” wyszukuje wariant w tabeli stanów. Karta jest ukryta, gdy nie ma nic do pokazania.

**Testy.**
- `StockAlertsIT`: zapis, walidacja, izolacja sklepów, brak e-maila przy braku towaru, dokładnie jeden e-mail po przyjęciu towaru, wyłączona funkcja.
- Test silnika `back in stock` dla 6 szablonów.
- E2E `e2e/back-in-stock.spec.ts`: wyprzedany produkt w sklepie SSR, błędny i poprawny adres, potwierdzenie zapisu, karta w Magazynie.
- Wyniki: backend 251/251 (pełne `verify`), E2E 17/17, panel 161/161, sklep 111/111.

## Wysyłka: przesyłki dla wielu zamówień, etykiety w jednym PDF, przesyłka tworzona automatycznie (2026-12-23)

- **Lista zamówień → zaznaczone → „Utwórz przesyłki”.** Okno pokazuje domyślną paczkę: gabaryt dla paczkomatów, wagę i wymiary dla kuriera, sposób nadania. Zmiany w oknie dotyczą tylko tej partii. Wynik: ile przesyłek utworzono, a przy każdym pominiętym lub odrzuconym zamówieniu powód (anulowane, już wysłane, dostawa bez przewoźnika, ma już przesyłkę, komunikat przewoźnika). Potem „Pobierz etykiety (N)”.
- **„Pobierz etykiety”** (też bez tworzenia): etykiety zaznaczonych zamówień w jednym pliku `etykiety.pdf`, w kolejności zaznaczenia. Zamówienia bez gotowej etykiety są pomijane, a ich numery panel pokazuje w komunikacie. Do 50 zamówień naraz. Każde zamówienie przechodzi przez te same reguły co pojedyncza przesyłka (blokada podwójnej przesyłki, konto przewoźnika włączone).
- **Ustawienia → Wysyłka → „Paczki i etykiety”** (widoczne, gdy któryś sposób dostawy jest powiązany z przewoźnikiem): domyślna paczka i przełącznik „Twórz przesyłkę automatycznie”. Po włączeniu przesyłka powstaje sama po opłaceniu zamówienia, a przy płatności za pobraniem od razu po złożeniu. Odrzucenie przez przewoźnika zostaje w zamówieniu jako nieudana przesyłka z powodem, a sprzedawca tworzy ją ręcznie. Domyślna paczka wypełnia też formularz przesyłki w zamówieniu.
- **Backend:** tabela `shipping_defaults` (V95; bez wyzwalaczy pamięci podręcznej sklepu, bo to nie są dane publiczne). Nowe endpointy:
  - `GET/PUT /shipping-defaults`: zapis wymaga uprawnienia `STORE_SETTINGS_WRITE`, odczyt `ORDERS_READ`; zapis trafia do dziennika zdarzeń;
  - `POST /shipments/bulk`: wymaga `ORDERS_WRITE`, limit 10 wywołań na minutę na sklep;
  - `POST /shipments/labels`: wymaga `ORDERS_READ`; PDF i nagłówki `X-Labels-Count` / `X-Labels-Missing`.

  Nasłuch `AutoShipments` działa po zatwierdzeniu transakcji zamówienia, w tle (jak automatyczne faktury), a w logach nie zapisuje danych osobowych. Etykiety łączy Apache PDFBox 3.0.8 (licencja Apache 2.0).
- **Testy:**
  - `ShippingAutomationIT` (2): walidacja domyślnej paczki; zbiorcze tworzenie z pominięciami; brak drugiej przesyłki; limit 50; PDF z 2 stronami i listą brakujących; izolacja sklepów (cudze zamówienia pominięte bez numeru, cudze etykiety niedostępne, cudze ustawienia → 404); automatyczna przesyłka dla pobrania, dla przelewu dopiero po opłaceniu i bez dubla przy ręcznej przesyłce.
  - E2E `bulk-shipping.spec.ts`: zaznaczenie → utworzenie → pobranie PDF z 2 etykietami → włączenie automatu → nowe zamówienie ma etykietę bez klikania.
  - Wyniki: backend 250/250 (cały zestaw), E2E 16/16, unit panelu 161/161, build OK.

## Przełącznik motywu w menu użytkownika: jeden wiersz z ikonami (2026-12-23)

- W menu (szerokość ok. 185 px) trzy przyciski z ikoną i napisem miały po 56 px, więc napisy wchodziły na ikony. Teraz jeden wiersz: „Motyw” i obok przełącznik z samymi ikonami (28 × 28 px), nazwa w podpowiedzi i w `aria-label` („Jasny”, „Ciemny”, „Systemowy”).
- Trzy ikony z jednej rodziny konturowej (ta sama grubość linii i wielkość optyczna): słońce, księżyc, monitor. Wcześniej pochodziły z różnych zestawów.
- Wyniki: unit 161/161, build OK, E2E 15/15.

## Panel sklepu: motyw jasny, ciemny lub systemowy (2026-12-23)

- **Wybór motywu:** Konto → „Wygląd panelu” (trzy kafelki z rysowanym podglądem: Jasny, Ciemny, Systemowy) oraz szybki przełącznik „Motyw panelu” w menu użytkownika (Jasny / Ciemny / Auto). Domyślnie „Systemowy”: panel idzie za ustawieniem komputera lub telefonu i przełącza się na żywo, gdy system zmieni tryb.
- **Zapamiętanie:** w tej przeglądarce (`localStorage`, klucz `sv-theme`), bez zmian w backendzie. Strona mówi wprost, że na innym urządzeniu ustawia się osobno. Sklep klientów się nie zmienia.
- **Bez błysku przy starcie:** `public/theme-init.js` ustawia `data-theme` na `<html>` przed renderem (plik, nie skrypt inline, bo CSP panelu nie pozwala na inline). Szkielet ładowania w `index.html` też ma ciemny wariant.
- **Jak to działa:** ciemny motyw to wyłącznie inne wartości tokenów kolorów (`:root[data-theme="dark"]` w `styles.css` panelu). Czarna nawigacja zostaje, powierzchnia robocza jest grafitowa. Kontrast na karcie #1C1E1D: tekst 14:1, tekst pomocniczy 5,3:1, linki 8:1. Główne przyciski w ciemnym są jasne (czarne by zniknęły).
- **Porządki pod motyw:** nowe tokeny w `theme.css` (pola formularzy, chipy, nagłówek tabeli, wiersze, szkielety, przyciski wyłączone, ramki alertów) z tymi samymi wartościami co wcześniej, więc jasny panel i panel administratora wyglądają tak samo. Około 260 kolorów wpisanych na sztywno w szablonach i stylach komponentów (szarości, tła kart, kolory statusów) przepiętych na tokeny. Zostały: ilustracje, logo, kody QR, podglądy sklepu i e-maili (w rzeczywistości są białe), kolory serii na wykresach.
- **Sprawdzone na zrzutach w obu motywach:** Przegląd, zamówienia (lista, nowe), produkty (lista, edytor), klienci, promocje, statystyki, ustawienia (ogólne, zespół, plan, integracje, wysyłka, domeny), powiadomienia, blog, szablony, edytor wyglądu, zwroty, konto, logowanie.
- **Test zakupu E2E (`purchase.spec.ts`):** znaleziona przyczyna niestabilności. Test czekał na ciasteczko koszyka, które powstaje przy zakładaniu koszyka, zanim pozycja zostanie dopisana, więc czasem wchodził na pusty koszyk. Teraz czeka na odpowiedź `POST /cart/items`. 5/5 powtórzeń przeszło.
- Wyniki: unit panelu 161/161 (3 nowe dla `ThemePreference`), platform-admin 3/3, build obu paneli OK, E2E 15/15.

## Domeny: nowy układ strony (2026-12-22)

- **Adres główny** w osobnej karcie u góry, z opisem, gdzie jest używany (linki w e-mailach, powrót po płatności online, dokumenty sklepu), i przyciskiem „Zmień” z listą aktywnych domen.
- **Wszystkie domeny** w jednej liście: nazwa, typ („Adres platformy” / „Domena własna”), czas ostatniego sprawdzenia, status i znacznik „Główna”. Akcje domeny własnej (ustaw jako główną, sprawdź teraz, usuń) w menu ⋯, jak na innych listach panelu. Licznik „Domeny własne: 1 z 3” i informacja, gdy limit planu jest wykorzystany.
- **Podłączanie w oknie** („Podłącz domenę” w nagłówku, widoczne tylko gdy plan, platforma i limit na to pozwalają). Gdy ktoś wpisze samą domenę (np. `twojsklep.pl`), okno proponuje `www.twojsklep.pl` jednym kliknięciem, bo wielu operatorów nie pozwala na CNAME dla samej domeny.
- **Instrukcja DNS w 3 krokach** przy domenie czekającej na DNS: (1) ustawienia DNS u operatora, z nazwą zarejestrowanej domeny wyliczoną z adresu (także `.com.pl` itp.), (2) rekord CNAME z kopiowaniem i podpowiedzią, co wpisać w polu nazwy u operatorów, którzy sami dopisują domenę (np. tylko `www`), (3) czas propagacji i „Sprawdź teraz”. Rekord TXT przeniesiony do zwijanej sekcji „Potwierdzenie własności przed przełączeniem ruchu (opcjonalnie)”. Komunikat Cloudflare zostaje pod instrukcją.
- Test E2E `subscription-domain.spec.ts` przechodzi nowym układem: okno dodawania, menu ⋯, ustawienie domeny jako głównej i sprawdzenie karty „Adres główny”.
- Wyniki: unit panelu 158/158 (2 nowe testy: podpowiedź pola nazwy i domena bez „www”), build OK, E2E domeny 1/1. Pełny zestaw E2E: 15/15 w kolejnych przebiegach. Raz nie przeszedł `purchase.spec.ts`, jak wcześniej. Przyczyny nie ustaliłem, a przy pełnych przebiegach puszczonych jeden po drugim backend dev zwraca 429 na rejestracji.

## E2E: subskrypcja → domena własna (2026-12-22)

Ostatnia otwarta pozycja testów E2E z `IMPLEMENTATION_ROADMAP.md` (Faza 8).

- **`e2e/subscription-domain.spec.ts`:** opublikowany sklep w okresie próbnym (plan Business) → Plan i rozliczenia → „Wybierz Business” → „Przejdź do płatności” → symulowany operator (profil dev) → powrót z `?platnosc=` → „Płatność zaksięgowana”, „Subskrypcja odnowi się…”, bez „Okres próbny” → Domeny → `www.<sklep>.test` → wiersz z rekordami CNAME (`sklepy.shopivo.localhost`) i TXT → atrapa Cloudflare zgłasza gotowy DNS i certyfikat → „Sprawdź teraz” (ponowienie po 10 s, bo częstsze sprawdzenia oddają ostatni stan) → „Aktywna”, „Ustaw jako główną” → sklep otwiera się pod `http://www.<sklep>.test:4000/produkty` z produktem.
- **Atrapa Cloudflare for SaaS:** `e2e/support/fake-cloudflare.mjs` (port 8788), te same odpowiedzi co `FakeCloudflare` z testów integracyjnych, plus `POST /__e2e/activate`. Uruchamia ją Playwright (`webServer`, ponownie używa działającej). Chromium kieruje `*.test` na 127.0.0.1 (`--host-resolver-rules`).
- **CI i README:** backend w jobie `e2e` startuje z tokenem i strefą atrapy, celem CNAME i `--shopivo.domains.cloudflare.api-url`. README opisuje to samo do uruchomienia lokalnie. Bez tych zmiennych dodawanie domen jest wyłączone i ten test nie przejdzie.
- Wyniki: nowy test 1/1, cały zestaw E2E 15/15. W pierwszym pełnym przebiegu raz nie przeszedł `purchase.spec.ts`. Osobno i w kolejnym pełnym przebiegu przechodzi, a przyczyny tamtego błędu nie ustaliłem (zrzut został nadpisany).

## Przegląd: zera przy starym zakresie dat (2026-12-22)

Zgłoszenie „Przegląd zawsze pokazuje zera” odtworzone. Przegląd zapamiętuje wybrany okres w przeglądarce. Gotowe okresy („ostatnie 30 dni”) przesuwają się z kalendarzem, ale zakres własnych dat zostaje na stałe. Wybrany kiedyś 1–2 grudnia dalej pokazuje 1–2 grudnia, więc nowych zamówień nie widać i wszystkie wskaźniki są zerowe. Liczenie po stronie serwera jest poprawne: zapytania i cache raportów sprawdzone, dane otwartego okresu najwyżej 1 minutę stare.

- Gdy w wybranym okresie nie ma zamówień, a sklep ma zamówienia poza nim, pod wskaźnikami pojawia się wiersz: „W tym okresie nie ma zamówień. Ostatnie: 21 gru 2026.” z przyciskiem „Pokaż ostatnie 7 dni” (albo 30 lub 90 dni, a przy starszym zamówieniu okres od jego dnia do dziś). Nie pojawia się, gdy taki okres wykraczałby poza historię dostępną w planie.
- Sprawdzone w przeglądarce: zakres 1–2 gru → zera i wiersz z podpowiedzią. Po kliknięciu: 4 zamówienia, 396,00 zł. Panel: testy jednostkowe 156/156, build OK.

## Okres przechowywania dziennika zdarzeń (2026-12-22)

Pozycja z `IMPLEMENTATION_ROADMAP.md` (Faza 8, Retencja): dziennik zdarzeń rósł bez końca.

- **V94:** tabela `platform_audit_retention` (jeden wiersz, `months` null = bez limitu, CHECK 12–120 miesięcy w bazie) i funkcja `purge_audit_logs(limit)` (SECURITY DEFINER). Aplikacja nadal nie ma prawa DELETE na `audit_logs`. Jedyna droga usuwania to ta funkcja, która sama czyta okres i usuwa najstarsze wpisy starsze niż on, maks. 10 tys. na wywołanie.
- **`AuditRetention`:** zadanie co noc (03:53, ShedLock) usuwa partiami po 5 tys. i zapisuje w dzienniku `platform.audit.purged` z liczbą usuniętych. Zmiana okresu → `platform.audit.retention.changed`.
- **API:** `GET/PUT /api/v1/admin/audit-retention`. Odczyt: administrator i wsparcie. Zmiana: tylko `PLATFORM_ADMIN`. Dozwolone 12, 24, 36, 60, 120 miesięcy albo bez limitu.
- **Panel administratora → Dziennik zdarzeń:** karta „Okres przechowywania” z wyborem okresu, datą najstarszego wpisu i liczbą wpisów do usunięcia przy najbliższym czyszczeniu. Przed skróceniem okresu pojawia się potwierdzenie. Wsparcie widzi kartę bez możliwości zmiany.
- Domyślnie dalej **bez limitu**. Jaki okres wybrać (wymogi księgowe, RODO, umowy), decyduje właściciel platformy, nie kod.

Testy: `AuditRetentionIT` 1/1 (bez okresu nic nie znika, 24 mies. usuwa tylko starsze wpisy, 12 mies. kolejne, odmowa 6 mies. w API i w bazie, sprzedawca 403, aplikacja nadal nie może sama usuwać wpisów), `MaintenanceIT` 1/1, `ModularityTests` OK, panel administratora: testy jednostkowe i build OK. Zrzut: karta na stronie Dziennika, zapis 2 lat i powrót do bez limitu.

## Logowanie przez Google: łączenie kont (2026-12-22)

Zgłoszenie: konto założone adresem e-mail i hasłem nie połączyło się po logowaniu przez Google „tym samym mailem”. Łączenie po identycznym adresie działało (od Fazy 1, test przechodził), ale wymagało zgodności co do znaku. Gmail ignoruje kropki i dopisek „+…” w adresie, a googlemail.com to ta sama skrzynka. Google podaje adres w swojej pisowni, więc `jan.kowalski@gmail.com` i `jankowalski@gmail.com` były dla Sklepo różnymi osobami i powstawało drugie konto.

- **Ta sama skrzynka Gmail:** brak konta o identycznym adresie, a adres jest na gmail.com/googlemail.com → szukamy konta na tej samej skrzynce (bez kropek i „+…”). Łączymy tylko przy dokładnie jednym trafieniu. Google potwierdza skrzynkę, więc to ta sama osoba.
- **„Połącz z Google” w Konto → Bezpieczeństwo:** działa niezależnie od adresu. `POST /api/v1/account/sign-in-methods/google` (zalogowany, z CSRF) ustawia na 10 minut ciasteczko HttpOnly z id bieżącej sesji (`OAuthLinkIntent`, ścieżka `/api/v1/auth/oauth2`). Callback Google łączy konto z użytkownikiem tej sesji tylko wtedy, gdy wraca z nim ten sam, ważny (po MFA) cookie sesji. Ciasteczko samo nic nie daje, a parametr `state` wiąże przebieg z przeglądarką. Konto Google należące do innego konta Sklepo → `?google=zajete` i komunikat, jak to rozwiązać (zalogować się tamtym kontem, usunąć je w Prywatności, połączyć ponownie). Sesja zostaje bez zmian.
- **„Odłącz”:** `DELETE /api/v1/account/sign-in-methods/google`, tylko gdy konto ma hasło (inaczej `LAST_SIGN_IN_METHOD`). Audyt `auth.oauth.linked` / `auth.oauth.unlinked`.

Testy: `PlatformGoogleLoginIT` 4/4 (nowy: pisownia Gmail, połączenie z konta na inny adres, kolejne logowanie Google trafia na to konto, „zajęte”, samo ciasteczko bez sesji nic nie łączy, odłączanie z hasłem i odmowa bez hasła), `AuthenticationFlowIT` 13/13, `ModularityTests` OK. Panel: testy jednostkowe 156/156, E2E 2/2, build OK.

## Ustawienia konta: jeden układ na wszystkich podstronach, metody logowania (2026-12-22)

- Wspólne komponenty `sv-acc-page` (tytuł, opis, akcje strony) i `sv-acc-card` (karta z tytułem, opisem i akcjami, wersja z listą od krawędzi do krawędzi, wariant „niebezpieczny”). Profil, Bezpieczeństwo, Urządzenia, Sklepy i Prywatność są z nich zbudowane, więc wyglądają tak samo.
- **Bezpieczeństwo:** nowa karta **Metody logowania** z danymi z nowego `GET /api/v1/account/sign-in-methods` (czy jest hasło + połączone konto Google z adresem i datą). Konto tylko z Google nie widzi już „Zmień hasło”, które zawsze kończyło się błędem. Zamiast tego jest „Ustaw hasło”, które wysyła istniejący link do ustawienia hasła na adres konta. Jeśli Google jest włączone, a konto niepołączone, karta mówi, jak je połączyć. **Weryfikacja dwuetapowa** ma status przy tytule i przycisk „Włącz”/„Wyłącz”. Kody zapasowe pokazują „Pozostało N z 10”. Bez hasła wyłączenie wyjaśnia, że najpierw trzeba ustawić hasło. Pomarańczowy baner usunięty.
- **Urządzenia:** osobne karty „To urządzenie” i „Inne urządzenia (N sesji)”. Pierwsze 5 sesji jest widocznych, reszta pod „Pokaż wszystkie”. Wiersz pokazuje datę logowania. „Wyloguj wszystkie” pyta o potwierdzenie, a wylogowanie kończy się komunikatem.
- **Prywatność:** „Pobierz swoje dane” i „Usuń konto” w osobnych kartach.

Testy: `PlatformGoogleLoginIT` 3/3 (sprawdza metody logowania dla konta z hasłem i Google oraz konta tylko z Google), `AuthenticationFlowIT` 13/13, `AccountPrivacyIT` 3/3, `ModularityTests` OK. Panel: testy jednostkowe 156/156, E2E 2/2, build OK. Sprawdzone na zrzutach z komputera i telefonu.

## Konto → Profil: kadrowanie zdjęcia i nowy układ (2026-12-22)

- Profil ma trzy karty: **Zdjęcie profilu**, **Dane osobowe** (imię, nazwisko, pasek niezapisanych zmian) i **Adres e-mail**.
- Zdjęcie: duży podgląd (80 px). Kliknięcie w zdjęcie albo w „Prześlij zdjęcie / Prześlij nowe” wybiera plik; plik można też przeciągnąć na kartę. Karta mówi, skąd jest zdjęcie: własne („Logowanie przez Google go nie zmieni”), z Google („zaktualizujemy je przy następnym logowaniu”) albo brak (inicjały).
- **Dopasuj zdjęcie:** po wybraniu pliku otwiera się okno kadrowania z okrągłą ramką. Zdjęcie przesuwa się myszą, palcem albo strzałkami (Shift = większy krok), a powiększa suwakiem, kółkiem myszy albo +/−. Zapisujemy dokładnie widoczny kwadrat (512 px JPEG, zmniejszany na serwerze do 256 px). Zdjęcie zawsze wypełnia ramkę, więc nie ma pustych brzegów. Na telefonie okno wysuwa się od dołu.
- `/api/v1/auth/me` zwraca `avatarSource` (`UPLOAD` / `GOOGLE`). `UserAvatars.info()` zastępuje `version()`.

Testy: `PlatformGoogleLoginIT` 3/3 (sprawdza też `avatarSource`), `AccountPrivacyIT` 3/3. Panel: testy jednostkowe 156/156 (za pierwszym razem padł jeden znany niestabilny test, przy ponownym uruchomieniu wszystkie przeszły), E2E 2/2, build OK. Na zrzutach sprawdzone: brak zdjęcia, kadrowanie z powiększeniem i przesunięciem, zapis, widok na telefonie.

## Zdjęcia w Zespole, autor zdarzeń w dzienniku, polskie opisy zdarzeń (2026-12-22)

- **Zespół:** przy członkach zespołu widać ich zdjęcia profilu, także w oknie zmiany roli. Lista członków zwraca `avatarVersion`. Nowy `GET /api/v1/tenants/{id}/members/{userId}/avatar` wymaga `TEAM_READ` i zwraca zdjęcie tylko osoby z zespołu tego sklepu. Dla innych osób zwraca 404, także przy próbie pobrania przez własny sklep.
- **Dziennik zdarzeń:** nowa kolumna „Osoba” ze zdjęciem i imieniem i nazwiskiem. Pokazujemy też osoby już usunięte z zespołu, ale bez zdjęcia. Działania pracowników platformy są opisane jako „Pomoc techniczna Sklepo” (bez nazwiska), automatyczne jako „Automatycznie”, a bez logowania jako „Bez logowania”. Kontroler dziennika sklepu przeniesiony z `audit` do `tenants`, bo tylko ten moduł zna i zdarzenia, i zespół. Odpowiedź ma dodatkowe pola `actorName` i `actorAvatarVersion`.
- Dziennik wyświetlał większość zdarzeń jako surowe kody (np. `store.favicon.changed`). Opisy miało tylko 10 akcji, teraz ma je każda akcja zapisywana w sklepie (~140).
- `UserAvatars` przeniesiony z `authentication` do `users` (moduł `tenants` nie może zależeć od `authentication`). Dodano odczyt wersji zdjęć wielu osób jednym zapytaniem.

Testy: `TeamManagementIT` 4/4 (nowy: zdjęcia w zespole, brak dostępu dla osoby spoza zespołu, autor i zdjęcie w dzienniku), `TenantIsolationIT` 7/7, `PlatformAdminIT` 2/2, `PlatformGoogleLoginIT` 3/3, `AccountPrivacyIT` 3/3, `ModularityTests` 2/2. Panel: testy jednostkowe 156/156, E2E 2/2, build OK.

## Zdjęcie profilu (także z Google) i zawieszanie się backendu na Javie 21 (2026-12-22)

**Zdjęcie profilu.** Konto → Profil ma teraz zdjęcie: „Dodaj/Zmień zdjęcie” (JPEG lub PNG do 10 MB) i „Usuń”. Zdjęcie widać w nagłówku konta, na górnym pasku i w menu użytkownika w panelu sklepu (bez zdjęcia nadal są inicjały).
- Serwer przycina zdjęcie do kwadratu ze środka, zmniejsza do 256 px, zapisuje jako JPEG bez metadanych (EXIF, w tym GPS, nie zostaje) i trzyma w bazie (V93 `user_avatars`, do 256 KB). Orientacja z EXIF jest uwzględniana.
- `GET/POST/DELETE /api/v1/account/avatar`. Zdjęcie widzi tylko zalogowany właściciel. Adres ma wersję (`?v=` z `/auth/me` → `avatarVersion`), więc przeglądarka może je cache'ować bez ryzyka nieaktualnego obrazu.
- Logowanie przez Google: jeśli konto nie ma własnego zdjęcia, kopiujemy zdjęcie z Google (256 px, tylko z `googleusercontent.com`, bez przekierowań, limit 2 MB i 5 s). Ponownie pobieramy tylko po zmianie adresu zdjęcia. Własne zdjęcie nigdy nie jest nadpisywane. Kopia zamiast linku do Google, żeby panel nie wysyłał Google adresów IP osób go oglądających. Błąd pobrania nie blokuje logowania.
- Zdjęcie jest w eksporcie danych (RODO) i jest usuwane razem z kontem. Zmiany trafiają do dziennika zdarzeń (`account.avatar.updated/removed`).

**Zawieszanie się backendu.** Lokalny backend dwa razy przestał odpowiadać tuż po starcie przy kilku równoległych żądaniach. Zrzut wątków pokazał, że wszystkie obsługi żądań czekały w `SerializerCache` Jacksona 2. Jackson 2 jest w projekcie tylko jako zależność SDK Anthropic, ale Spring MVC rejestrował też konwerter JSON Jacksona 2 i pytał go przy każdej odpowiedzi. Na Javie 21 jego `synchronized` przypina wątki wirtualne, więc przy 4 wątkach nośnych cały serwer stawał. `JsonConverters` usuwa ten konwerter (API i tak odpowiadało przez Jacksona 3). Produkcja i CI też działają na Javie 21. Po poprawce E2E przeszło dwa razy z rzędu, a 60 równoległych żądań dostało odpowiedź.

Testy: `PlatformGoogleLoginIT` (nowy test zdjęcia z Google, własnego zdjęcia, odrzucenia nie-obrazu, 401 bez logowania, usunięcia) 3/3, `AccountPrivacyIT` 3/3, `OrdersIT` 22/22, `CatalogIT` 3/3, `ModularityTests` 2/2, `ImageProcessorTest` 6/6. Panel: testy jednostkowe 156/156, E2E 2/2, build OK (ostrzeżenie o budżecie paczki początkowej było już wcześniej).

## Konto podzielone na podstrony, logo sklepów na liście (2026-12-22)

Ustawienia konta zamiast jednej długiej strony z przewijaniem mają osobne widoki pod wspólnym nagłówkiem (awatar, imię i nazwisko, e-mail) i menu po lewej (na telefonie zakładki u góry):

- `/konto/profil` — imię, nazwisko, adres e-mail (pasek niezapisanych zmian i ostrzeżenie przy wyjściu działają jak wcześniej),
- `/konto/bezpieczenstwo` — hasło, weryfikacja dwuetapowa, kody zapasowe,
- `/konto/urzadzenia` — sesje i wylogowanie innych urządzeń,
- `/konto/sklepy` — sklepy z logo (ikona sklepu ustawiona w panelu; bez niej inicjały), adresem, rolą i statusem,
- `/konto/dane` (Prywatność) — kopia danych i usunięcie konta.

`/konto` przekierowuje na profil, „Wyloguj” jest na dole menu. Zadanie „Włącz weryfikację dwuetapową” w Przeglądzie prowadzi teraz prosto do `/konto/bezpieczenstwo`. Test E2E rejestracji przechodzi do Prywatności przez menu.

Testy: panel 156/156, E2E `merchant-onboarding` 2/2, build OK; zrzuty desktop i telefon sprawdzone.

## „Kiedy klienci kupują” jako wykres zależny od okresu (2026-12-22)

Siatka kwadracików zamieniona na wykres słupkowy liczby zamówień; szerokość słupka rośnie z długością okresu, więc słupków jest zawsze rozsądnie dużo (najwyżej ok. 60):

- jeden dzień — co godzinę (24 słupki),
- do 7 dni — co 3 godziny (podpis osi przy każdym dniu),
- do 35 dni — dzień po dniu,
- dłużej — co kilka dni (np. 90 dni co 2 dni, rok co 7 dni).

Dymek nad słupkiem podaje pełny opis („poniedziałek, 21 gru, 9:00–12:00” albo zakres dni), obok tytułu „Najwięcej zamówień” wskazuje najwyższy słupek. Godziny backend wysyła teraz tylko dla okresów do 7 dni (`Sales.HOURLY_DAYS = 7`), dłuższe korzystają z danych dziennych, które już przychodziły.

`sv-line-chart` dostał dwie opcjonalne właściwości: `integer` (oś liczbowa w krokach całkowitych — bez „1,3 zamówienia”) i `titles` (dłuższe opisy do dymka przy krótkich podpisach osi); puste podpisy osi są traktowane jako przerzedzone przez wywołującego.

Testy: OrdersIT 22/22, panel 156/156, build OK; zrzuty dla „Wczoraj”, 7, 30 i 90 dni sprawdzone.

## „Kiedy klienci kupują” według wybranego okresu (2026-12-21)

- **Okres:** dla okresów do 31 dni każdy wiersz to konkretny dzień okresu („niedz., 20.12”), kolumny to godziny. Wcześniej zawsze było 7 wierszy dni tygodnia zsumowanych z całego okresu, więc „Nd” wyglądało na jedną niedzielę. Dłuższe okresy dalej pokazują dni tygodnia, a podtytuł mówi wprost „łącznie według dnia tygodnia” (90 wierszy by się nie zmieściło).
- **Backend:** `analytics/sales` zwraca nowe pole `hourly` (dzień + godzina, czas sklepu) dla okresów ≤ 31 dni (`Sales.HOURLY_DAYS`). Dla dłuższych okresów pole jest puste, a `heatmap` według dnia tygodnia zostaje bez zmian.
- **Kolory:** zamiast płynnej skali od 18% krycia są trzy odcienie, takie same jak w legendzie: komórka dostaje odcień według tercyla względem najbardziej obłożonej godziny. Przy kilku zamówieniach 1, 2 i 3 zamówienia mają teraz różne kolory. Wcześniej legenda pokazywała stopnie, których komórki nie używały.
- **„Najwięcej zamówień”** wskazuje teraz najbardziej obłożoną komórkę (dzień i godzinę). Wcześniej osobno sumował dni i godziny, więc mógł wskazać parę, która na siatce była jasna (np. „niedziela 10:00” przy najciemniejszym „poniedziałek 10:00”).
- **Przegląd pokazujący zera (zgłoszenie):** nie odtworzone. Na dwóch lokalnych sklepach (32 tys. zamówień i 23 zamówienia, ostatnie wczoraj) Przegląd pokazuje poprawne liczby. Po nowym zamówieniu podsumowanie dnia rośnie od razu (2 → 3), tak samo jak w Analityce. Oba widoki liczą te same zamówienia: bez anulowanych, w czasie sklepu.
- **Testy:** `OrdersIT` sprawdza `hourly` (dzień, godzina, anulowane pominięte); `OrdersIT` i `StorefrontResponseCacheIT` 25/25. Panel: build OK, testy jednostkowe 156/156. Zrzuty dla 7, 30 i 90 dni obejrzane.

## Szybsze wyszukiwanie zamówień w panelu (2026-12-21)

- **Problem:** wyszukiwanie szuka fragmentu w e-mailu i nazwisku (`lower(...) like '%q%'`), a takiego warunku zwykły indeks nie obsłuży. Każde wyszukiwanie przeglądało więc wszystkie zamówienia sklepu: ~105 ms przy 32 tys. zamówień, a czas rósł liniowo z liczbą zamówień.
- **Indeksy:** migracja `V92` dodaje rozszerzenie `pg_trgm` i dwa indeksy trigramowe GIN (e-mail oraz imię i nazwisko).
- **RLS:** sam indeks nie wystarczył. Przy row-level security Postgres nie użyje indeksu dla `LIKE`, bo ten operator nie jest „leakproof” i musi poczekać na warunek polityki (sprawdzone planem zapytania jako `shopivo_app`).
- **Funkcja `order_search_ids`:** wyszukuje dopasowania jako właściciel tabel (`SECURITY DEFINER`, stały `search_path`), więc korzysta z indeksów. Zwraca tylko identyfikatory zamówień bieżącego sklepu: ten sam `app.tenant_id` co polityka RLS, a bez niego nic. Lista nadal czyta zamówienia przez RLS, więc identyfikatory nie mogą odsłonić danych innego sklepu. Uprawnienie do wykonania ma tylko rola aplikacji.
- **Szerokie frazy:** funkcja zwraca najwyżej 2001 identyfikatorów. Gdy fraza pasuje do większości zamówień (np. domena e-maila), lista wraca do zwykłego przejrzenia tabeli, które jest wtedy najszybsze.
- **Numer zamówienia:** warunek `number::text = ?` zastąpiony porównaniem liczbowym, które korzysta z istniejącego indeksu `(tenant_id, number)`. Numer z zerami na początku („0012”) też znajduje zamówienie 12.
- **Wyniki** (sklep obciążeniowy, mediana z 5 wywołań):

  | Wyszukiwanie | Przed | Po |
  | --- | --- | --- |
  | fragment e-maila albo numer zamówienia | ~105 ms | 20–28 ms |
  | fraza pasująca do prawie wszystkich zamówień | ~105 ms | 60–100 ms |

  Zapytanie w bazie dla rzadkiego fragmentu trwa < 1 ms zamiast ~36 ms i nie rośnie z liczbą zamówień.
- **Zgodność wyników:** 12 fraz (numer, numer z `#`, fragmenty e-maili, nazwisko z polskimi znakami, frazy bez wyników i z `_`) porównane z poprzednim zapytaniem. Te same liczby i ta sama kolejność 100 pierwszych zamówień, także w ścieżce zapasowej.
- **Test:** `OrdersIT.ordersAndCartsAreIsolatedBetweenStores` sprawdza wyszukiwanie po fragmencie e-maila, nazwisku (wielkie litery), imieniu z nazwiskiem i numerze. Sklep A znajduje swoje zamówienie, a sklep B przy tych samych frazach nie znajduje nic.
- **Wdrożenie:** `docs/DEPLOYMENT.md` opisuje, że `pg_trgm` musi być dostępne na serwerze (w Azure trzeba je dopisać do `azure.extensions`).
- Testy: pełne `mvn verify` — 82 jednostkowe (1 pominięty) i 174 integracyjne bez błędów.

## Przegląd szybkości list panelu i sklepu (2026-12-21)

- **Zmierzone** na sklepie obciążeniowym (32 tys. zamówień, 5 tys. produktów, 2,7 tys. klientów), drugie wywołanie po rozgrzaniu:
  - wszystkie ~100 endpointów GET panelu i sklepu z domyślnymi parametrami: poniżej 80 ms;
  - listy z wyszukiwaniem, filtrami, sortowaniem i dalekimi stronami (zamówienia, klienci, produkty, magazyn, zwroty, opinie, wiadomości, rabaty, aktywność): poniżej 40 ms. Wyjątki to wyszukiwanie zamówień (~105 ms, przeszukuje e-mail i nazwisko we wszystkich zamówieniach) i strona 1290 zamówień (~200 ms). Oba czasy są akceptowalne, bez zmian;
  - sklep: wyszukiwarka 34–44 ms, sortowania i filtry 20–85 ms, poza sortowaniem „Bestsellery” (~170 ms).
- **Poprawka:** „Bestsellery” liczyły sprzedaż z 90 dni osobno dla każdego produktu. Teraz liczą ją jednym zgrupowanym przebiegiem po zamówieniach z tego okresu: 170 → ~97 ms w API (zapytanie 100 → 30 ms). Kolejność 500 pierwszych produktów jest identyczna z poprzednią wersją (porównane na bazie).
- **Test:** `StorefrontResponseCacheIT` sprawdza teraz także sortowanie „Bestsellery”: bez sprzedaży pierwszy jest nowszy produkt, po zamówieniu sprzedany. Wcześniej to sortowanie nie miało testu.
- Testy: pełne `mvn verify` — 82 jednostkowe (1 pominięty) i 174 integracyjne bez błędów.

## Analityka: dwa wolne zapytania i cache raportów (2026-12-20)

- **Pomiar** (sklep obciążeniowy, 32 tys. zamówień, okres 30 dni): wszystkie zapytania strony Analityka razem **~13 s**. Główni winowajcy:
  - `/analytics/sales` **10,4 s**. Podzapytanie o liczbę sztuk (`order_items` po samym `order_id`) nie trafiało w indeks `(tenant_id, order_id, …)`, więc dla każdego zamówienia skanowało całą tabelę;
  - `/analytics/customers/totals` od 0,3 do 6 s, zależnie od planu. Mediana czasu do drugiego zamówienia łączyła CTE samo ze sobą, a planer przy parametrach czasem wybierał pętlę zagnieżdżoną.
- **Poprawki zapytań:**
  - dopisany `i.tenant_id = o.tenant_id` w tym samym podzapytaniu w trzech miejscach: Analityka sprzedaży, **lista zamówień w panelu** i aktywność sklepu;
  - mediana liczona funkcją okna `lead()` bez złączenia, z tym samym wynikiem (sprawdzone na bazie);
  - po poprawkach: sprzedaż 10,4 s → 0,4 s, podsumowanie klientów stabilnie ~0,3 s, cała strona ~2,4 s bez cache.
- **Cache:** wszystkie raporty Analityki przez `TenantReports` (Redis, wersja sklepu i sprzedaży; sprawdzane po uprawnieniach i limicie historii z planu). Wizyty, newsletter i konta klientów nie mają wersji, dlatego czas życia wynosi 1 min dla okresów z dzisiejszym dniem i 10 min dla zamkniętych. Realizacja zamówień („czekają teraz”) zawsze 1 min. Panel pokazuje ostatnie wyniki od razu (`RecentFigures`), tak jak na Przeglądzie.
- **Wynik:** strona Analityka z cache ~0,3 s (było ~13 s). Odpowiedzi z cache porównane z policzonymi dla wszystkich 10 raportów i dwóch okresów: identyczne.
- Testy: panel 156/156; pełne `mvn verify`: 82 jednostkowe (1 pominięty) i 174 integracyjne bez błędów.

## Cache Przeglądu w panelu (2026-12-20)

- **Pomiar przed zmianą** (sklep obciążeniowy, 32 tys. zamówień): Przegląd wysyła ~20 zapytań. Najdroższe to podsumowanie sprzedaży (~250 ms, wysyłane dwa razy: bieżący i poprzedni okres), top produkty (~90 ms), statystyki zamówień (~70 ms) i wykres dzienny (~60 ms). Pozostałe to proste odczyty po 20–30 ms.
- **Cache raportów w Redisie (`TenantReports`):** podsumowanie, wykres dzienny, top produkty (`/reports/*`) i statystyki zamówień (`/orders/stats`). Klucz zawiera wersję sklepu i nową **wersję sprzedaży**:
  - migracja V91 dodaje wyzwalacze `pg_notify('sales_changed')` na `orders`, `order_items`, `order_payments`, `order_refunds`, `return_requests`; `StoreChangeListener` podbija `sf:sales:{sklep}`. Nowe lub zmienione zamówienie, płatność, zwrot pieniędzy czy zwrot towaru od razu daje świeże liczby;
  - czego wyzwalacze nie widzą (koszyki, upływ czasu), ogranicza czas życia: 1 min dla okresów obejmujących dziś, 1 h dla zamkniętych okresów;
  - cache sprawdzany jest w metodzie kontrolera, czyli dopiero po sprawdzeniu uprawnień (`ORDERS_READ`) i zakresu historii z planu.
- **Panel:** `RecentFigures` trzyma w pamięci karty ostatnie wyniki tych zapytań (maks. 10 min, osobno dla każdego zalogowanego użytkownika). Po powrocie na Przegląd liczby pokazują się od razu, a świeże podmieniają je, gdy przyjdą.
- **Po zmianie:** podsumowanie 250 → 30 ms, top produkty 90 → 32 ms, statystyki 70 → 34 ms, wykres 60 → 36 ms (pozostałe ~30 ms to stały koszt sesji i uprawnień). Suma zapytań Przeglądu 1068 → 467 ms. Sprawdzone też ręcznie: zamówienie złożone w sklepie od razu zmienia statystyki.
- **Testy:**
  - `StorefrontResponseCacheIT` 3/3, w tym nowy: liczby z Redisa, nowe zamówienie widoczne od razu, obcy użytkownik dostaje 404;
  - OrdersIT 22/22, ModularityTests 2/2;
  - panel 156/156, w tym nowy `recent-figures.spec.ts`: wynik od razu, potem świeży; brak przecieku między kontami;
  - pełne `mvn verify`: 82 testy jednostkowe (1 pominięty) i 174 integracyjne bez błędów; build panelu sprzedawcy i administratora bez błędów.
- **Poprawka testu:** `OrdersIT.marketingStats…` padał w pierwszej godzinie po północy (kampania wysłana „godzinę temu” wypadała we wczorajszym dniu). Czasy w teście nie cofają się teraz przed początek dzisiejszego dnia w Polsce.

## Cache ustawień i odpowiedzi API sklepu w Redisie (2026-12-20)

- **Cache na czas żądania (`RequestMemo`):** sklep, ustawienia sklepu, preferencje sprzedaży i ustawienia płatności czytane są raz na żądanie zamiast przy każdym wywołaniu. Pamięć jest czyszczona po zapisie tych ustawień i po każdej transakcji zapisującej, więc po zmianie zawsze czyta się świeże dane.
  - dodanie do koszyka: bez powtórzeń zapytań o ustawienia (wcześniej preferencje ×4–5, ustawienia ×3);
  - checkout: preferencje 6 → 3 (pozostałe odczyty są w osobnych transakcjach zapisu).
- **Cache odpowiedzi w Redisie (`StorefrontResponseCache`):** publiczne GET-y API sklepu (szablon, ustawienia sklepu, kategorie, marki, listy i karty produktów, opinie, strony, blog, FAQ, kontakt, kolekcje, promocje) trzymane 30 s pod kluczem `sf:r:{sklep}:{wersja}:{hash adresu}`. Zapisywane są tylko odpowiedzi 200 z `Cache-Control: public`. Pomijane: wyszukiwanie (`q`), podgląd edytora (`X-Store-Preview`), wszystko poza GET. Gdy Redis nie działa, żądania idą prosto do aplikacji.
- **Wersja sklepu:** migracja V90 dodaje wyzwalacze (na poziomie instrukcji) na wszystkich tabelach z `tenant_id` poza danymi klientów, zamówień, koszyków, statystyk i logów. Zmiana wysyła `pg_notify('store_changed', sklep)`, a `StoreChangeListener` podbija `sf:ver:{sklep}` w Redisie. Działa także dla zadań w tle i zmian robionych bezpośrednio w SQL. Po starcie i po zerwaniu połączenia podbijana jest wersja wszystkich sklepów naraz. Test pilnuje, żeby każda nowa tabela z `tenant_id` miała wyzwalacze albo była świadomie na liście wyjątków.
- **Sprawdzone lokalnie:** migracja na bazie z dużym sklepem; `/products` MISS → HIT (41 → 11 ms); zmiana produktu i stanu magazynu bezpośrednio w bazie → MISS w następnym żądaniu.
- **k6, profil `load` z zamówieniami (przed → po):** API p95 53 → 43 ms, strony p95 208 → 133 ms, 0 błędów.
- Testy: nowy `StorefrontResponseCacheIT` 2/2 (wyzwalacze na wszystkich tabelach, HIT, unieważnienie po nowym produkcie i zmianie ustawień, podgląd, 404, wyszukiwanie), StorefrontIT 4/4, OrdersIT 22/22, ModularityTests 2/2, CatalogIT 3/3, PromotionsIT 2/2, BackorderIT 1/1, DiscountCodesIT 1/1, RecommendationsIT 5/5, ReviewsIT 3/3, CustomersIT 2/2, StorefrontProtectionIT 2/2, MaintenanceIT 1/1.
- Konfiguracja: `SHOPIVO_STOREFRONT_CACHE_ENABLED` (domyślnie włączone; w testach wyłączone, bo unieważnienie jest asynchroniczne) — opis w `docs/DEPLOYMENT.md`.

## Core Web Vitals sklepu (2026-12-20)

- **Pomiar:** 6 szablonów × 3 strony (główna, lista, produkt), Chromium na profilu Pixel 5, CPU 4× wolniej, 1,6 Mb/s, 150 ms opóźnienia. Mediana z 3 pomiarów. Skrypt pomiarowy poza repozytorium.
- **Znalezione przyczyny:**
  - zdjęcia na pierwszym ekranie ładowane jako `lazy`;
  - hero Bawiloo 1 MB bez mniejszych wersji;
  - nieskompresowany CSS (110–166 kB) blokujący render;
  - `runtime.js` z cache 5 min;
  - zdjęcia z dołu strony (slider promocji Bawiloo) bez `lazy`, pobierane razem z hero;
  - fonty Bawiloo przychodzące po CSS (CLS 0,053 na liście);
  - filtry Velmiry/District chowane na telefonie dopiero przez `template.js` (CLS 0,22, gdy skrypt przyszedł po pierwszym renderze).
- **Zmiany:**
  - `templates/_tools/image-variants.py` tworzy kopie WebP dużych grafik (400/800/1200/1600 px). Silnik dołącza je do oryginału w `srcset` (np. hero Bawiloo 1043 kB → 111 kB na telefonie);
  - silnik zmienia `lazy` na `eager` w pierwszych 6 zdjęciach pierwszej sekcji ze zdjęciami, a pierwszemu daje `fetchpriority="high"`;
  - kompresja gzip w serwerze witryny (`compression` 1.8.2);
  - `runtime.js?v=<hash>` z cache 1 rok;
  - Bawiloo: `preload` dwóch podstawowych fontów (`asset_url` obsługuje teraz `fonts/…`) i `lazy` w sliderze promocji;
  - Velmira 3.7.1, District 2.6.1, AutoMoto 1.1.1: filtry schowane od pierwszego renderu w `@media (scripting: enabled)`. Bez JS zostają widoczne.
- **Wyniki (LCP; CLS 0 wszędzie, wcześniej 0,053 na liście Bawiloo):**

| Szablon | Główna przed → po | Lista przed → po | Produkt przed → po |
|---|---|---|---|
| Velmira | 2,1 → 1,2 s | 2,5 → 1,1 s | 2,1 → 1,4 s |
| Lullora | 3,1 → 1,4 s | 1,8 → 0,8 s | 1,5 → 1,0 s |
| Nordivo | 3,8 → 1,2 s | 2,0 → 0,9 s | 1,6 → 1,4 s |
| Bawiloo | 8,5 → 2,5 s | 2,0 → 1,1 s | 2,5 → 1,1 s |
| District | 2,5 → 1,1 s | 2,5 → 1,0 s | 2,1 → 1,1 s |
| AutoMoto | 1,9 → 1,0 s | 2,4 → 1,0 s | 1,9 → 1,0 s |

- TBT 40–140 ms. Najwięcej ma strona główna Bawiloo (hero 111 kB i 4 fonty przy 1,6 Mb/s), która jest na granicy progu 2,5 s.
- Filtry sprawdzone po zmianie: na telefonie schowane i otwierane przyciskiem, na desktopie bez zmian, bez JS widoczne. Zdjęcia hero Bawiloo i Nordivo w kopiach (jakość 80) obejrzane na zrzucie, bez widocznych artefaktów.
- Testy: witryna (Vitest) 110/110, w tym nowe: kopie zdjęć w pakiecie, `srcset` i `fetchpriority` hero, `eagerFirstImages`; `npm run template:check` bez błędów.
- **Nadal otwarte:** pomiar na stagingu za Cloudflare (dane terenowe z CrUX po wdrożeniu).

## Kontrola N+1 i szybsza lista katalogu (2026-12-20)

- **Jak sprawdzone N+1:**
  - na sklepie z 5052 produktami i 30 tys. zamówień wywołany każdy endpoint GET panelu i sklepu (133 endpointy, plus listy po 50 wierszy i raporty z zakresem dat), po jednym razie, z licznikiem zapytań z `pg_stat_statements` dla każdego;
  - koszyk i zamówienie porównane przy 1 i 10 pozycjach;
  - kod przejrzany pod kątem pętli z zapytaniami w zadaniach w tle, importach i zapisach.
- **Wynik, odczyty bez N+1:**
  - listy w panelu (zamówienia, produkty, klienci, magazyn) wykonują 5–6 zapytań niezależnie od liczby wierszy;
  - listy i karty produktów w sklepie: 12;
  - feed Google z 5052 produktami: 10 zapytań; sitemap: 11;
  - koszyk i opcje dostawy: tyle samo zapytań przy 1 i 10 pozycjach;
  - zamówienie zapisuje pozycje jednym `batchUpdate`; rezerwacja stanu to jedna warunkowa aktualizacja na pozycję i tak zostaje, bo zapewnia atomowość;
  - ustawienia sklepu i preferencje czytane są 3–6 razy na żądanie (odczyt po kluczu, około 0,1 ms, liczba stała). Zostawione: cache w obrębie żądania groziłby nieaktualnymi danymi po zapisie.
- **Poprawione N+1:**
  - rabaty automatyczne: wszystkie wczytywane jednym zapytaniem, a nie osobnym zapytaniem po każdy rabat przy każdym widoku koszyka. Kolejne zapytania tylko dla rabatów, które przejdą tanie warunki;
  - zapis promocji i rabatu: produkty i kategorie jednym batchem, a nie zapytaniem na każdy produkt (promocja na tysiące produktów);
  - import klientów (do 10 tys. wierszy): dwa batche, nowi i aktualizowani, a nie jedno zapytanie na klienta.
- **Szybsza lista katalogu:**
  - gdy filtry i sortowanie nie używają stanów, najpierw wybierana jest strona wyników, a ceny i stany liczone tylko dla jej produktów;
  - przy sortowaniu lub filtrze ceny strona wybierana jest po cenach policzonych jednym grupowaniem (14 ms zamiast 55 ms dla 5 tys. produktów);
  - filtr „tylko dostępne”, ukrywanie wyprzedanych na końcu listy i sortowanie po rabacie dalej liczą wszystko;
  - średnio 53,8 ms → 7,5 ms w teście obciążeniowym; strona „najnowsze” 65 ms → 6,4 ms;
  - poprawność: 15 wariantów listy (sortowania, strony, wyszukiwanie, filtry ceny i dostępności, promocje, premiery) identycznych bajt w bajt przed i po; dwa dodatkowe porównane z niezależnym SQL.
- **Podobne produkty:** najpierw kandydaci (wspólna kategoria albo marka), ceny tylko dla nich. Bez wspólnych cech 37 ms → prawie 0; przy wielu wspólnych 53 ms → 19 ms. Zgodność sprawdzona na 60 produktach z tymczasowo przypisanymi markami i kategoriami (transakcja wycofana): wyniki identyczne.
- **Test obciążeniowy po zmianach:** API p95 53 ms, strony p95 208 ms, 0 błędów na 3594 żądania. Łączny czas zapytań w teście 23,7 s, a wcześniej sama lista katalogu zajmowała 20 s. Czasy HTTP prawie się nie zmieniły, bo przy tym obciążeniu dominuje SSR.
- **Testy:** `CatalogIT`, `PromotionsIT`, `BackorderIT`, `CustomersIT` (import), `DiscountCodesIT` (rabaty automatyczne), `OrdersIT`, `RecommendationsIT`, `ReviewsIT`, `ReviewRegressionIT`, `StorefrontIT`, `ModularityTests`: 50/50.
- **Nie zrobione:** import produktów z CSV dalej tworzy produkty po jednym, przez pełną logikę edytora (walidacja, slugi, warianty), do 5000 wierszy. Przepisanie na batch byłoby ryzykowne przy jednorazowej operacji.

## Optymalizacja zapytań przy dużym sklepie (2026-12-20)

- **Jak mierzone:** test obciążeniowy `PROFILE=load` z zamówieniami na lokalnym sklepie powiększonym do 5052 produktów i 30 422 zamówień (dane testowe tylko w lokalnej bazie), z `pg_stat_statements`.
- **Przed zmianami** sklep tej wielkości się nie bronił: API p95 7,52 s, strony p95 13,8 s, 9,7% żądań z błędem. Najdroższe były:
  - podobne produkty: 3,5 s;
  - lista katalogu: 3,6 s, jej licznik 3,3 s;
  - wyszukiwanie po SKU: 2,6–2,8 s;
  - bestsellery: 1,1 s, liczone od nowa po każdym zamówieniu.
- **Zmiany:**
  - migracja `V89`: indeks `product_variants (product_id)`, bo podzapytania szukają wariantów tylko po produkcie, a istniejący indeks zaczyna się od `tenant_id`;
  - licznik listy katalogu nie liczy cen i dostępności, gdy żaden filtr ich nie używa (filtr ceny, „tylko dostępne”, ukrywanie wyprzedanych dalej je liczy);
  - ranking bestsellerów liczony w `float8` zamiast `numeric`: ta sama kolejność top 100, 90 ms zamiast 397 ms na 30 tys. zamówień;
  - zamówienie odświeża ranking bestsellerów najwyżej raz na 30 s na sklep, a nie przy każdym zamówieniu. Anulowanie i zmiany w sklepie dalej odświeżają go od razu;
  - sortowanie po bestsellerach łączy pozycje zamówień także po `tenant_id`, więc korzysta z indeksu.
- **Po zmianach** (ten sam test): API p95 54 ms, strony p95 214 ms, 0 błędów na 3635 żądań. Licznik listy spadł z 40 ms do 5 ms, a bestsellery wypadły z najdroższych zapytań. Najdroższa jest teraz lista katalogu: 54 ms średnio.
- **Testy:** `CatalogIT` 3/3, `StorefrontIT` 4/4 (w tym licznik z ukrytymi wyprzedanymi i z wyszukiwaniem), `RecommendationsIT` 5/5, `ModularityTests` 2/2, `GlobalExceptionHandlerTest` 2/2. Licznik z filtrem ceny sprawdzony ręcznie na dużym sklepie: 421 produktów, tyle samo co w SQL.
- **Nie zrobione:**
  - lista katalogu wciąż liczy ceny wszystkich pasujących produktów przed stronicowaniem (54 ms przy 5 tys. produktów); warto wrócić przy sklepach z dziesiątkami tysięcy produktów;
  - pomiar na stagingu.

## Alerty i metryki platformy (2026-12-20)

- **Nowe metryki w backendzie (`OperationalMetrics`):**
  - liczone co minutę w tle dla całej platformy, Prometheus przy pobieraniu nie dotyka bazy;
  - tylko liczby, bez identyfikatorów sklepów i danych osobowych;
  - kolejka e-maili i zadań w tle: oczekujące, porzucone po 10 próbach, wiek najstarszego;
  - webhooki abonamentów: z błędem i zawieszone;
  - domeny własne z błędem (tabela z RLS, liczone w trybie systemowym), tryb serwisowy i czas ostatniego odświeżenia.
- **Kubełki czasu odpowiedzi** 300 ms / 800 ms / 2 s dla `http.server.requests`: trzy kubełki zamiast pełnego histogramu, wystarczą do alertu „odsetek wolnych żądań”.
- **`monitoring/`:**
  - 16 reguł alertów (`critical`: backend nie odpowiada, strona niedostępna z zewnątrz, > 1% błędów 5xx; reszta `warning`), każda z odnośnikiem do runbooka;
  - testy reguł, także przypadki, w których alert nie może się włączyć (503 z trybu serwisowego, mały ruch, stara błędna domena);
  - przykładowa konfiguracja Prometheusa i blackbox exportera, README z tabelą alertów;
  - nowy job CI `monitoring`: `promtool check config` i `promtool test rules`.
- **Weryfikacja:**
  - `promtool test rules`: SUCCESS;
  - prawdziwy Prometheus 3.5 na lokalnym backendzie: wszystkie 16 reguł ma stan `ok`;
  - po zatrzymaniu backendu `ShopivoBackendDown` przeszedł z `pending` w `firing` po 2 min i zgasł po ponownym starcie;
  - metryki na żywo: SMTP wyłączony i 25 zamówień → `shopivo_events_pending` 50; domena ustawiona na FAILED → `shopivo_domains_failed` 1;
  - `OperationalMetricsIT` 1/1, `ModularityTests` 2/2, `MaintenanceIT` 1/1.
- **Nie zrobione:**
  - Alertmanager (odbiorcy i trasowanie zależą od narzędzi zespołu) i dashboardy — do ustawienia przy wdrożeniu;
  - tracing;
  - metryki witryny SSR (jej dostępność sprawdza blackbox);
  - job CI `monitoring` nie był jeszcze uruchomiony na GitHub Actions (te same polecenia przeszły lokalnie).

## E-maile przy awarii SMTP: ponowienia bez duplikatów i bez blokowania bazy (2026-12-20)

- **Sprostowanie poprzedniego wpisu:** e-maile zamówień **nie przepadały** przy awarii SMTP. Listenery zdarzeń są objęte outboxem Spring Modulith (`event_publication`), a `EventRedelivery` ponawia je z rosnącą przerwą (do 10 prób). Sprawdzone: przy wyłączonym Mailpit 25 zamówień zostawiło 25 niezakończonych wpisów, a po jego włączeniu i restarcie przyszło 25 potwierdzeń. Runbook i plan poprawione.
- **Znalezione i naprawione przy tym teście:**
  - **Duplikaty:** potwierdzenie dla klienta i powiadomienie dla sprzedawcy wysyłał jeden listener. Gdy padła druga wiadomość, ponowienie wysyłało klientowi potwierdzenie drugi raz. Teraz to osobne listenery (`OrderMailer.notifyMerchant`), tak samo powiadomienie o nowym zwrocie lub reklamacji.
  - **Połykane błędy:** odpowiedź sprzedawcy na wiadomość klienta i powiadomienie o nowej wiadomości miały `catch` z samym logiem. Przy awarii SMTP odpowiedź nie docierała do klienta i nie była ponawiana. `catch` usunięty, teraz idą przez ponowienia.
  - **Wyczerpanie puli połączeń:** po restarcie 50 zaległych wysyłek ruszyło naraz na wirtualnych wątkach. Zajęły wszystkie 20 połączeń (41 czekających), 12 wysyłek się nie udało, a sklep w tym czasie też nie miałby połączeń. Teraz `@Async` działa na stałej puli `SHOPIVO_ASYNC_WORKERS` (domyślnie 8) z kolejką 10 000 (`AsyncConfiguration`).
  - **Wpisy zawieszone na zawsze:** wpis, którego stanu nie udało się zapisać (tu: brak połączenia), zostawał w stanie `RESUBMITTED`. Taki sam los czekałby wpis przerwany wdrożeniem w trakcie wysyłki. Spring Modulith 2.1 domyślnie nie wraca do takich wpisów. Teraz po `SHOPIVO_EVENTS_STALE_AFTER` (1 h) są oznaczane jako nieudane i wracają do ponowień.
- **Weryfikacja na żywym stosie (SMTP wyłączony, 25 zamówień = 50 wpisów, włączenie SMTP, restart):**
  - przyszło 50 e-maili (25 potwierdzeń i 25 powiadomień), 0 duplikatów, 0 błędów puli;
  - pracowało 8 wątków `async-`;
  - 9 zawieszonych wpisów z wcześniejszego testu (z progiem skróconym do 1 min) zostało ponowionych i dostarczonych po ok. 7 min.
- **Testy:** jednostkowe 7/7 (EventRedelivery, EmailTemplates, GlobalExceptionHandler), integracyjne 27/27 (OrdersIT, StoreMessagesIT, StoreActivityIT, ModularityTests, MaintenanceIT). Testu E2E zakupu po tej zmianie nie uruchamiałem.
- Bez kolejki zostają: opóźnione zaproszenia do opinii (zadanie cykliczne) i formularz kontaktowy platformy (wiadomość jest w panelu admina).

## Testy obciążeniowe, 503 przy przeciążeniu bazy i runbooki (2026-12-20)

- **Testy obciążeniowe (k6) w `loadtest/`:**
  - `storefront.js`: scenariusz `browse` (strony SSR: główna, katalog, kategoria, produkt, wyszukiwarka) i `cart` (API: produkt, koszyk, opcje dostawy; z `PLACE_ORDERS=1` także złożenie zamówienia za pobraniem/przelewem);
  - profile `smoke`, `load`, `stress`; progi: błędy < 1%, p95 stron < 800 ms, p95 API < 300 ms, checki > 99%;
  - losowy `X-Forwarded-For`, żeby limity per IP nie zaniżały wyniku (wymaga zaufanego proxy w `server.forward-headers`);
  - `seed-store.mjs`: zakłada konto przez Mailpit, 12 produktów bez śledzenia stanów i publikuje sklep (wypisuje `STORE_HOST`);
  - README z ostrzeżeniem: nigdy na produkcji; zamówienia tylko na stagingu z SMTP do Mailpit.
- **Wyniki (maszyna deweloperska 4 vCPU / 15 GB, baza, Redis, backend, SSR i k6 na jednej maszynie):**
  - `smoke` z zamówieniami: 100% checków, 302 zamówienia;
  - `load`: wszystkie progi spełnione — p95 API 36,6 ms, p95 stron 122 ms, 0 błędów (3314 żądań);
  - `stress` (~150 VU + 15 koszyków/s): progi niespełnione — 3,86% błędów, p95 stron 7,35 s, p95 API 227 ms. Wąskie gardło: pula połączeń Hikari (20 aktywnych, ok. 240 czekających), potem limit czasu SSR → API (8 s). Na produkcji z osobnymi maszynami wynik będzie inny — trzeba powtórzyć na stagingu.
- **Poprawka znaleziona testem:** brak wolnego połączenia z bazą dawał 500 „Unhandled exception” z pełnym stosem w logu (576 razy w jednym teście). Teraz `GlobalExceptionHandler` zwraca **503 `SERVICE_BUSY`** z `Retry-After: 5` i loguje jedno ostrzeżenie co 10 s z liczbą takich odpowiedzi. Test `GlobalExceptionHandlerTest` (2/2).
- **Runbooki w `docs/runbooks/`:** pierwsze 10 minut incydentu, tryb serwisowy, przeciążenie (z wynikami powyżej), odtwarzanie bazy, płatności i webhooki, e-maile, domeny własne, rotacja sekretów i kluczy szyfrowania, awaria Redisa.
- ~~Znalezione przy pisaniu runbooków: e-maile zamówień przy awarii SMTP przepadają~~ — błędne, sprostowane w kolejnym wpisie.
- Testy: backend (jednostkowe) — 82 testy, 0 błędów; k6 jak wyżej.
- **Nadal otwarte:** alerty, tracing, powtórzenie testów na stagingu, Core Web Vitals.

## E2E pełnego zakupu i uruchamianie w CI (2026-12-20)

- **Nowy test `frontend/e2e/purchase.spec.ts`** (prawdziwy stos, bez atrap):
  - sprzedawca przez API: konto potwierdzone e-mailem z Mailpit, dane sprzedawcy, regulamin i polityka prywatności z wzorów, produkt (10 szt.), kurier, przelew i pobranie, publikacja sklepu;
  - klient w sklepie SSR: katalog → strona produktu → koszyk → formularz zamówienia (bez zgody na regulamin zamówienie nie przechodzi) → potwierdzenie z numerem 1001, kwotą 74,90 zł i numerem konta;
  - e-maile: potwierdzenie do klienta, powiadomienie do sprzedawcy;
  - panel: zamówienie na liście i jego strona, stan magazynu 10 → 9;
  - pomocnicze: `e2e/support/store-api.ts` (API przez proxy panelu z tokenem CSRF), `emailTo` w `mailpit.ts`.
- **Naprawione 2 starsze testy** (nieaktualne względem edytora produktu): „Dodaj produkt” → „Opublikuj” + „Opublikuj mimo to”; „Przejdź do sekcji” to menu, nie lista wyboru.
- **CI:**
  - nowy job `e2e` w `.github/workflows/ci.yml` (po backendzie i froncie): Postgres/Redis/Mailpit z docker compose, backend z profilem dev (symulowane płatności i przewoźnicy), sklep SSR na :4000, panel na :4200, Chromium, `playwright test`; przy błędzie artefakt `e2e-results` (zrzuty, logi);
  - poprawiony błąd składni YAML w istniejącym `ci.yml` (dwukropek w nazwie kroku bez cudzysłowu) — wcześniej plik nie był poprawnym YAML-em;
  - job nie był jeszcze uruchomiony na GitHub Actions (tylko lokalnie te same kroki: `docker compose up --wait`, testy).
- **Wynik lokalnie:** 14/14 testów E2E (35 s).

## Tryb serwisowy platformy (2026-12-20)

- **Po co:** na czas prac (np. migracji bazy) administrator wstrzymuje zmiany w całej platformie, a sklepy i panele dalej się otwierają.
- **Backend:**
  - V88 `platform_maintenance` (jeden wiersz, bez RLS): włączony, komunikat (≤300 znaków), planowany koniec, kto i kiedy zmienił;
  - moduł `maintenance`: stan czytany z bazy co najwyżej co 5 s, więc zmiana działa na wszystkich instancjach;
  - filtr odrzuca zapisy (POST/PUT/PATCH/DELETE) pod `/api/` kodem 503 `MAINTENANCE` z polskim komunikatem i nagłówkiem `Retry-After`;
  - wyjątki: panel administratora, logowanie, webhooki operatorów płatności i przewoźników (żadna płatność nie przepadnie) oraz licznik odwiedzin;
  - planowany koniec musi być w przyszłości i najwyżej 30 dni naprzód (`INVALID_UNTIL`);
  - `GET /api/v1/maintenance` (publiczny, bez danych o autorze), `GET/PUT /api/v1/admin/maintenance` (zapis: tylko administrator platformy);
  - włączenie i wyłączenie trafia do dziennika zdarzeń.
- **Panel administratora:** zakładka „Tryb serwisowy” (przełącznik, komunikat, planowany koniec, opis tego, co działa w trakcie prac) i pasek przypominający na każdej stronie, gdy tryb jest włączony.
- **Panel sprzedawcy:** pasek „Trwają prace serwisowe” nad każdą stroną sklepu, odświeżany co minutę; zapis kończy się komunikatem z API z godziną ponownej próby.
- **Sklep:** silnik pokazuje komunikat w pasku przerwy w zamówieniach (ten sam we wszystkich szablonach, przyciski „Do kasy” nieaktywne); stan czytany co najwyżej co 15 s.
- **Testy:**
  - MaintenanceIT 1/1 (403 dla nie-admina, walidacja daty, 503 z Retry-After dla panelu i sklepu, GET działa, webhook przechodzi, dziennik, wyłączenie przywraca zapis), ModularityTests 2/2;
  - witryna 108/108, panel 154/154, admin 3/3;
  - E2E (Playwright): włączenie w adminie → pasek w adminie, panelu i sklepie → `POST /api/v1/storefront/cart` = 503 z godziną → wyłączenie.

## Aktualizacja planu implementacji (2026-12-20)

- `docs/IMPLEMENTATION_ROADMAP.md` zgadza się teraz z PROGRESS i kodem.
- **Oznaczone jako zrobione:**
  - import CSV, domeny własne;
  - kampanie e-mail i porzucone koszyki, GA4/GTM/Piksel Meta;
  - polecanie produktów z CTR, statystyki (6 zakładek);
  - ustawienia „Sklep i zakupy”, szablony DISTRICT i AutoMoto, silnik v3, moduły Kontakt/FAQ/premiery, filtry list;
  - RODO dla sprzedawcy i klientów sklepu.
- **Oznaczone jako częściowe:**
  - faktury abonamentu z Fakturowni;
  - zwroty przez API (tylko Stripe);
  - AI (tylko opisy produktów);
  - E2E (2 scenariusze, poza CI);
  - monitoring (Sentry, Prometheus);
  - retencja, zgłoszenia, ustawienia platformy.
- **Nadal otwarte:**
  - testy na sandboxach i prawdziwych kontach operatorów;
  - CDN i WebP;
  - Terraform i konfiguracja produkcyjna;
  - alerty i runbooki;
  - testy obciążeniowe;
  - pentest.
- Kod się nie zmienił.

## „Dla Ciebie” i „Ostatnio oglądane” w CTR i sprzedaży z poleceń (2026-12-20)

- **Backend:** V87 dopuszcza źródła `FOR_YOU` i `RECENT` w `cart_items`, `order_items` i `store_rec_stats`. Kontroler koszyka i beacon też je przyjmują.
- **Silnik:**
  - sekcja, w której wszystkie listy produktów mają źródło „Dla Ciebie” albo „Ostatnio oglądane” (bez produktów wybranych ręcznie), dostaje `data-shop-rec="FOR_YOU"` lub `"RECENT"`;
  - w edytorze sekcja nie jest oznaczana.
- **`shop.js`:**
  - wyświetlenia takich sekcji są liczone po kartach produktów, bo wrapper ma `display: contents`;
  - kliknięcie w produkt i „Dodaj” liczą się tak jak przy innych poleceniach, a produkt dodany do koszyka ma to źródło.
- **Panel:** w tabeli „Sprzedaż z poleceń” są nowe rodzaje „Dla Ciebie” i „Ostatnio oglądane”.
- **Testy:**
  - RecommendationsIT 5/5: beacony RECENT i FOR_YOU są liczone, pozycje koszyka z FOR_YOU i RECENT przyjęte;
  - ModularityTests 2/2;
  - storefront 107/107 (nowy test oznaczania sekcji), panel 152/152;
  - kontrakt szablonów bez zmian.
- **E2E na sklepie testowym:** sekcja „Polecane” była chwilowo ustawiona na „Ostatnio oglądane”.
  - Wyświetlenie i kliknięcie zostały policzone jako RECENT.
  - Produkt dodany po kliknięciu ma w koszyku źródło RECENT.
  - Panel pokazał wiersz „Ostatnio oglądane” z CTR 100%.
  - Szablon i liczniki zostały potem przywrócone, brak błędów w konsoli.

## CTR poleceń: wyświetlenia i kliknięcia (2026-12-20)

- **Backend:**
  - V86 dodaje tabelę `store_rec_stats` (sklep, dzień, rodzaj polecenia, wyświetlenia, kliknięcia) z RLS. Czyszczenie po 25 miesiącach.
  - Beacon `/storefront/visits` przyjmuje zdarzenia `rec_view` i `rec_click` z polem `rec` (`SIMILAR|TOGETHER|CART`). Boty, podgląd i nieznane rodzaje są pomijane.
  - `GET /analytics/products` → `recommended` ma `views` i `clicks`, łącznie i dla każdego rodzaju.
- **`shop.js`:**
  - wyświetlenie = co najmniej połowa bloku na ekranie, raz na rodzaj i stronę (`IntersectionObserver`; bloki dodane później wyłapuje `MutationObserver`);
  - kliknięcie = przejście do polecanego produktu albo „Dodaj”;
  - nic nie jest wysyłane z edytora, podglądu ani demo.
- **Panel (Statystyki → Produkty → Sprzedaż z poleceń):** nowy kafelek „CTR poleceń” (np. „1 kliknięcie z 2 wyświetleń”) oraz kolumny Wyświetlenia, Kliknięcia i CTR w tabeli.
- **Testy:**
  - RecommendationsIT 5/5: 4 wyświetlenia i 1 kliknięcie „Podobnych” oraz 1 wyświetlenie „Razem” są liczone, a bot i nieznany rodzaj pominięte;
  - OrdersIT 22/22, ModularityTests 2/2;
  - panel 152/152, storefront 106/106.
- **E2E na sklepie testowym:**
  - na stronie produktu wyświetlenie „Podobnych” jest liczone dopiero po przewinięciu do nich, a kliknięcie w polecany produkt to 1 kliknięcie;
  - po dodaniu do koszyka wysuwany koszyk z „Pasuje do Twojego koszyka” daje wyświetlenie CART;
  - panel pokazał CTR 50% („1 kliknięcie z 2 wyświetleń”);
  - testowe liczniki zostały potem usunięte;
  - headless Chrome jest traktowany jako bot, więc test używał zwykłego User-Agenta.

## Sekcja „Ostatnio oglądane” (2026-12-20)

- **Silnik:** nowe źródło listy produktów `recently_viewed`.
  - Pokazuje produkty z cookie `shopivo_seen`, od najnowszego. Pobiera je przez `/product-cards?ids=…`.
  - Na stronie produktu bieżący produkt jest pomijany.
  - Sekcja, w której wszystkie listy mają to źródło i są puste, nie jest renderowana. Nowy klient jej nie widzi.
  - W edytorze bez historii pokazuje najnowsze produkty.
- **Backend:** `TemplateDocValidator` przyjmuje źródło `recently_viewed`.
- **Panel:** w edytorze szablonu nowa opcja źródła „Ostatnio oglądane (sekcja ukryta, gdy klient nic nie oglądał)”.
- **Dokumentacja:** `docs/RECOMMENDATIONS.md` ma nową sekcję „Ostatnio oglądane”.
- **Testy:**
  - storefront 106/106: 2 nowe testy (strona produktu bez bieżącego produktu; brak historii → pusta sekcja bez zapytania, w edytorze najnowsze);
  - TemplateDocsIT 5/5, ModularityTests 2/2, panel 152/152;
  - build sklepu przechodzi.
- **E2E na sklepie testowym:** sekcja „Polecane” była chwilowo ustawiona na „Ostatnio oglądane” i potem przywrócona.
  - Nowy klient: sekcji nie ma na stronie głównej.
  - Po obejrzeniu „Kostka Odkrywca”, „Piramidka Misio” i „Słonik Trąbuś” sekcja pokazuje je w kolejności Słonik, Piramidka, Kostka (1280 i 390 px).
  - Brak błędów w konsoli.

## „Dla Ciebie” z ostatnio oglądanymi produktami (2026-12-20)

- **Backend:** `Recommendations.forYou(signals, viewed, limit)` liczy wynik z wagami.
  - Koszyk i ulubione ważą 1, a ostatnio oglądane 0,6 × 0,85^pozycja.
  - Punkty dają: kupowanie razem (× 2), wspólna kategoria (× 0,5) i ta sama marka (× 0,3).
  - Na początku są produkty powiązane ręcznie z koszykiem, ulubionymi i ostatnio oglądanym; brakujące miejsca uzupełniają bestsellery.
  - Produkty z koszyka i ulubionych są pomijane, a oglądane trafiają dopiero na koniec.
  - `GET /storefront/recommendations/for-you` przyjmuje nowy parametr `viewed` (najwyżej 20, więcej → 422).
- **Silnik:**
  - nowe cookie `shopivo_seen` (id produktów, od najnowszego, najwyżej 20, 90 dni);
  - `shop.js` dopisuje do niego produkt ze strony produktu (nie w edytorze, podglądzie ani demo);
  - SSR przekazuje te id jako `viewed`, a na stronie produktu ten produkt jest pierwszy.
- **Baner cookies:** opis niezbędnych to teraz „Koszyk, ulubione i ostatnio oglądane produkty, logowanie, bezpieczeństwo”.
- **Panel:** w edytorze szablonu źródło listy nazywa się „Dla Ciebie (wg koszyka, ulubionych i ostatnio oglądanych)”.
- **Dokumentacja:** `docs/RECOMMENDATIONS.md` ma nową sekcję „Dla Ciebie”.
- **Testy:**
  - RecommendationsIT 5/5, w tym: produkty tylko z oglądania są z kategorii obejrzanego produktu, bez niego; koszyk i ulubione ważą więcej niż oglądanie; 21 oglądanych → 422;
  - storefront 104/104, panel 152/152.
- **E2E na sklepie testowym:** sekcja „Polecane” była chwilowo ustawiona na „Dla Ciebie” i potem przywrócona.
  - Przed oglądaniem lista pokazywała bestsellery.
  - Po obejrzeniu dwóch produktów z „Puzzle” lista się nie zmieniła, bo w tej kategorii nie ma innych produktów (oglądane nie są pokazywane, gdy są inne).
  - Po obejrzeniu „Słonik Trąbuś” pierwszy był „Piesek Tuptuś” z tej samej kategorii.
  - Brak błędów w konsoli.

## Filtry listy produktów w szablonach: cena, marka, dostępność (2026-12-20)

- **Backend**: `GET /storefront/brands` zwraca marki, które mają aktywny, widoczny produkt (`slug`, `name`, alfabetycznie, maks. 200). Pusta marka się nie pokazuje, a filtr nigdy nie daje pustej listy przez samą markę. W podglądzie szablonu (`/demo/{code}/brands`) lista jest pusta, bo przykładowe produkty nie mają marek.
- **Silnik**: lista produktów pobiera marki równolegle z produktami. `catalog.filters` zawiera teraz też `active` (liczbę ustawionych filtrów) i `clear_url` (lista bez filtrów, z zachowaniem wyszukiwania, kategorii, sortowania i promocji). `catalog.brands` to `[{slug, name, selected}]`.
- **Wspólny snippet `shop-catalog-filters`**: wstawiony do formularza `data-shop-filter` we wszystkich 6 szablonach. Ma rząd przycisków:
  - **Cena** otwiera panel z polami „Od” / „Do” w zł i przyciskiem „Zastosuj” w stylu przycisku szablonu;
  - **Marka** to lista wyboru i pokazuje się tylko, gdy sklep ma marki;
  - **Tylko dostępne** to przełącznik.

  Pod rzędem są aktywne filtry jako chipy z × i link „Wyczyść wszystko”. Wygląd bierze kolory i zaokrąglenia z tokenów szablonu (`--shop-*`, `--c-page`), bez kolorowych odznak i ozdobników. Na telefonie panel rozwija się na całą szerokość.
- **Runtime (`shop.js`)**:
  - wybór marki i przełącznik dostępności filtrują od razu, cena na „Zastosuj” lub Enter;
  - wyniki odświeżają się bez przeładowania strony, a adres podąża za filtrami;
  - chipy i stan przycisków aktualizują się po stronie klienta;
  - pojedynczy chip usuwa swój filtr, „Wyczyść wszystko” usuwa wszystkie;
  - panel zamyka się kliknięciem obok lub Esc.
- **Szablony**: Velmira, gdy w formularzu są filtry, ma zaokrąglony panel zamiast „pigułki”. Kontrakt szablonu ma nową część `catalog-filters` (wspólna, etap 3), a `docs/TEMPLATE_CONTRACT.md` jest wygenerowany na nowo.
- **Testy**:
  - RecommendationsIT 5/5 (endpoint marek pomija pustą markę), StorefrontIT 4/4, CatalogIT 3/3, TemplateDocsIT 5/5, ModularityTests 2/2;
  - storefront 104/104 (w każdym szablonie: pola, zaznaczona marka, 3 chipy, brak filtra marki bez marek).
- **E2E na sklepie testowym** (dwie dodane marki), 1280 i 390 px: marka 16 → 3 produkty, potem dostępność, cena od 30 zł, chipy „od 30 zł”, „Pluszaki Mila”, „Tylko dostępne”; usunięcie chipa i „Wyczyść wszystko” wracają do 16; wejście z adresu z filtrami pokazuje chipy z serwera; brak błędów w konsoli. Zrzuty sprawdzone we wszystkich 6 szablonach.

## Strony: tylko wbudowane Kontakt, FAQ i Blog, bez zdublowanych stron informacyjnych (2026-12-20)

- `V85__built_in_pages_only.sql` porządkuje strony „kontakt” i „faq”:
  - tekst opublikowanej strony „kontakt” trafia do „Wstępu” strony Kontakt, jeśli wstęp był pusty (zwykły tekst, bez znaczników);
  - potem strony „kontakt” i „faq” (z rewizjami) są usuwane.
- `Content`: adresy `kontakt`, `faq` i `blog` są zarezerwowane dla stron wbudowanych.
  - Jawny adres zwraca 422 `SLUG_BUILT_IN`; adres z tytułu dostaje końcówkę „-informacje”. Wpisy bloga bez zmian.
- Silnik:
  - `/kontakt` korzysta tylko z ustawień zakładki Kontakt;
  - stare linki `/strona/kontakt` i `/strona/faq` (z menu i szablonów) prowadzą do `/kontakt` i `/faq`. Gdy FAQ jest wyłączone, link znika.
- Szablony AutoMoto, District i Velmira linkują bezpośrednio do `/kontakt` i `/faq`.
- Panel: bez dopisków o stronach „kontakt”/„faq” na liście stron; w Menu sklepu Kontakt i FAQ są tylko jako strony wbudowane.
- Testy: ContentIT 2/2 (nowe asercje), FaqIT 2/2, ContactIT 3/3, StorefrontIT 4/4, ModularityTests 2/2; sklep 104/104, panel 152/152, `ng build` OK.
- Sprawdzone na lokalnej bazie: migracja usunęła 4 szkice „kontakt”, `/strona/kontakt` → `/kontakt`, `/strona/faq` → `/faq`, lista „Strony informacyjne” bez duplikatów.

## Listy produktów w sklepie: filtry, „Największa obniżka”, „Dla Ciebie”, /promocje (2026-12-20)

- `GET /storefront/products` ma nowe filtry:
  - `cena_od` i `cena_do` (grosze, cena widoczna na karcie, brutto gdy sklep pokazuje brutto; zły zakres → 422);
  - `dostepne` i `marka` (slug marki).
  - Sortowanie `DISCOUNT` (największy procent obniżki). Wyszukiwanie obejmuje też markę i SKU wariantów.
  - Podgląd szablonów (demo) obsługuje cenę, dostępność i `DISCOUNT`.
- `GET /storefront/recommendations/for-you?ids=…`: „Dla Ciebie”.
  - Bierze ulubione i koszyk z przeglądarki (same id, max 30), korzysta z tej samej logiki co podpowiedzi koszyka i uzupełnia listę bestsellerami.
  - Bez id zwraca bestsellery.
- Silnik:
  - strona `/promocje` (domyślnie największa obniżka; listy promocji domyślnie też tak);
  - filtry `?cena_od`, `?cena_do` (zł), `?dostepne=tak`, `?marka`, przekazywane w `catalog.filters`;
  - nowe źródła list sekcji: `for_you` (z ulubionych i koszyka) i `upcoming` (premiery), również w edytorze szablonu i walidatorze dokumentu.
- Szablony (6): opcja „Największa obniżka” w sortowaniu na listach promocji.
- Testy:
  - RecommendationsIT 5/5 (nowy test filtrów, sortowania, wyszukiwania i „Dla Ciebie”), CatalogIT 3/3, StorefrontIT 4/4, TemplateDocsIT 5/5, ProductFeedsIT 1/1, ModularityTests 2/2;
  - sklep 104/104, panel 152/152.
  - Na sklepie testowym: `/promocje` z „Największa obniżka”, filtr ceny i dostępności, `for-you` zwraca bestsellery.

## Sprzedaż z poleceń: zamówienia z poleceń w Statystykach (2026-12-20)

- V84 dodaje `source` do `cart_items` i `order_items`. Dozwolone wartości: SIMILAR, TOGETHER, CART (CHECK).
  - `Carts.add(..., source)` zachowuje pierwsze źródło pozycji, a `markConverted` przepisuje je do pozycji zamówienia.
  - `CartRecovery` kopiuje źródło do odzyskanego koszyka. Storefront `POST /cart/items` przyjmuje opcjonalne `source` (walidacja → 400).
- Silnik sklepu:
  - mapa `recs` w `shop-config` na stronie produktu;
  - `data-shop-rec` w snippecie podpowiedzi koszyka i „Często kupowane razem”.
- `shop.js` wysyła źródło przy „Dodaj” z polecenia i przy „Dodaj do koszyka” po wejściu w polecany produkt (sessionStorage, ta sama wizyta).
- Raport Statystyki → Produkty (`recommended`) i karta „Sprzedaż z poleceń” w panelu:
  - przychód, zamówienia, sztuki i udział w przychodzie;
  - porównanie z poprzednim okresem;
  - tabela źródeł z paskiem udziału.
- Testy:
  - IT: RecommendationsIT 4/4 (nowy test atrybucji), OrdersIT 22/22, CartRecoveryIT 1/1, StorefrontIT 4/4, TenantIsolationIT 7/7, ModularityTests 2/2;
  - panel 152/152 i `ng build` OK; sklep 104/104.
- E2E (Playwright, sklep testowy):
  - wejście z „Podobne produkty” → dodanie na stronie produktu wysłało `source: SIMILAR`; „Dodaj” w podpowiedziach koszyka wysłało `CART`;
  - zamówienie #1023 ma te źródła w `order_items`; karta w panelu pokazuje 85,96 zł / 1 zamówienie / 73% (desktop i 390 px).
- W sklepie testowym (dev) włączono „Pasuje do Twojego koszyka” i „Często kupowane razem”, żeby to sprawdzić.

## Polecane produkty: ręczny wybór i wykluczanie z poleceń (2026-12-20)

- **Backend** — `V83__recommendation_controls.sql`: `product_related` (ręcznie wybrane powiązane produkty, kolejność) i `recommendation_exclusions`, obie z RLS. `RecommendationControls` + `GET/PUT /products/{id}/recommendations` (PRODUCTS_READ / PRODUCTS_WRITE, do 8 produktów, obcy lub nieistniejący produkt → 404, audyt `product.recommendations.updated`). `Recommendations`: ręczne wybory jako pierwsze w „podobnych” i w koszyku; wykluczone produkty znikają ze wszystkich automatycznych list; zmiana od razu czyści pamięć podręczną sklepu. „Kupowane razem” bez zmian — tylko z zamówień.
- **Panel** — edytor produktu: karta „Polecane produkty” (wyszukiwarka z pominięciem edytowanego produktu, limit 8, informacja o nieaktywnych, przełącznik „Nie polecaj tego produktu”), zapis od razu po zmianie. `sv-product-picker` dostał `exclude` i `max`.
- **Testy** — `RecommendationsIT` 3/3 (nowy test: ręczny wybór z innej kategorii na pierwszym miejscu w podobnych i koszyku, wykluczenie z bestsellerów, nowości, podobnych i koszyka, limity i izolacja sklepów), `ModularityTests` 2/2, panel 152/152, `ng build` OK. Playwright na sklepie testowym: dodanie i usunięcie „Robot Bolek” jako polecanego, zapis potwierdzony przez API.
- Docs: `RECOMMENDATIONS.md` — nowa sekcja „Wpływ sprzedawcy”.

## Kto sprzedaje: osoba prywatna, firma w Polsce, firma z zagranicy + sprawdzanie NIP/VAT (2026-12-20)

- **Backend** — `V82__seller_type.sql`: `store_settings.seller_type` (`PRIVATE` / `BUSINESS_PL` / `BUSINESS_FOREIGN`, domyślnie firma w Polsce; sklepy z krajem ≠ PL dostają firmę zagraniczną) i tabela `store_tax_checks` (ostatnie sprawdzenie numeru sklepu, RLS). Zapis ustawień: osoba prywatna — bez NIP-u, kraj PL; firma w Polsce — NIP z sumą kontrolną; firma zagraniczna — kraj ≠ PL (`INVALID_COUNTRY`), numer VAT normalizowany (bez prefiksu kraju), kod pocztowy bez polskiego formatu. Klient, który nie wysyła typu, zachowuje zapisany. Gotowość do publikacji wymaga NIP-u tylko od firm.
- **Sprawdzanie numeru** — `POST /store/settings/tax-check` (uprawnienie STORE_SETTINGS_WRITE, 10 sprawdzeń na godzinę na sklep): NIP → wykaz podatników VAT MF (Biała lista, `wl-api.mf.gov.pl`), numer z UE → VIES (`ec.europa.eu`), inne kraje → `TAX_REGISTRY_NOT_AVAILABLE`. Wynik (nazwa, adres, status VAT, data) zapisywany i zwracany w ustawieniach, dopóki numer się zgadza; adres z MF rozbity na ulicę, kod i miasto. Brak NIP-u w wykazie VAT nie blokuje zapisu (np. zwolnieni z VAT). Audyt `store.tax_id.checked`.
- **Teksty prawne i wysyłka** — regulamin i polityka prywatności bez „NIP” u osoby prywatnej, „numer podatkowy DE…” i kraj w adresie u firmy zagranicznej; nadawca przesyłki bez nazwy firmy u osoby prywatnej.
- **Panel** — Ustawienia → Dane firmy: karty „Kto sprzedaje?”, pola zależne od typu, wybór kraju (UE i częste kraje spoza UE), przycisk „Sprawdź w wykazie VAT” / „Sprawdź w VIES” z wynikiem i „Uzupełnij nazwę i adres z rejestru”. Kreator nowego sklepu: wybór typu (firma zagraniczna uzupełnia dane w Ustawieniach), pola formularza zaokrąglone jak przyciski wyboru. Dane w dokumentach prawnych i lista kroków na Przeglądzie uwzględniają typ.
- **Testy** — nowy `SellerTypeIT` (3) z lokalnym `FakeTaxRegistry` (formaty MF i VIES); `SellerTypeIT`, `TenantIsolationIT`, `LegalSettingsIT`, `ContentIT`, `StorefrontIT`, `CourierAggregatorsIT`, `SubscriptionInvoicesIT`, `ModularityTests`: 22/22. Panel: 152/152, `ng build` bez błędów. Na żywo (Playwright): VIES potwierdził numer IE6388047V z nazwą i adresem. Wykaz MF z tego środowiska chmurowego odpowiada 502 (host dopuszczony, serwer MF nie odpowiada) — nie sprawdzony na żywo; panel pokazuje wtedy komunikat „chwilowo nie odpowiada”.

## Spójne przyciski: zakres dat, CSV u klientów, „Sekcje” w nowym produkcie (2026-12-20)

- Wybór okresu w statystykach (`sv-period-picker`) wygląda jak pozostałe przyciski: zaokrąglony („pigułka”), z ramką, wysokość 36 px. Wcześniej miał zaokrąglenie 10 px i cień.
- Klienci: zamiast dwóch przycisków „Eksportuj CSV” i „Importuj CSV” jest jeden przycisk **CSV ▾** z menu, tak jak w Produktach. Import widzą tylko osoby z prawem edycji. Przycisk CSV w Produktach ma teraz ten sam wygląd.
- Nowy produkt: „Sekcje” to menu panelu (`sv-menu`) z listą sekcji zamiast domyślnego selecta przeglądarki. Pozycje są te same, łącznie z warunkowymi (Promocja i Magazyn bez wariantów, Paczka dla produktów fizycznych).
- Testy: panel 152/152, tsc OK. Na żywo: zrzuty wszystkich trzech miejsc, kliknięcie „Google i SEO” przewija do sekcji, brak błędów w konsoli.

## Generator ikony sklepu „Utwórz ikonę” (2026-12-20)

- Ustawienia → Ogólne → Ikona sklepu: nowy przycisk **Utwórz ikonę** obok „Wgraj ikonę” i „Wklej kod SVG”. Na komputerze otwiera okno, a na telefonie panel wysuwany od dołu (nowe wejście `sheet` w `sv-dialog`).
- **6 propozycji** na start, z nazwy sklepu (inicjały, np. „Dom i Ogród” → „DO”) i branży (symbol i kolor branży, np. Ogród → kwiat, zieleń).
- Ustawienia:
  - **Znak**: 1–2 litery/cyfry (polskie znaki działają) w jednym z 3 krojów — Prosty (Inter 700), Szeryfowy (DM Serif Display), Zaokrąglony (Nunito 800) — albo jeden z 42 symboli;
  - **Kształt**: zaokrąglony kwadrat, koło albo kwadrat;
  - **Tło**: 12 gotowych kolorów, własny kolor, opcjonalny gradient z drugim kolorem;
  - **Kolor znaku**: automatyczny (biały albo prawie czarny według kontrastu WCAG), biały, czarny albo własny. Przy słabym kontraście pojawia się ostrzeżenie.
- Podgląd na żywo: duża ikona, karta przeglądarki, ekran telefonu i przełącznik sklepów w panelu.
- Jak to działa:
  - `features/store/icon-maker.ts` buduje samodzielny SVG (viewBox 512). Litery są zamieniane na kontury przez opentype.js, więc ikona nie potrzebuje fontu i wszędzie wygląda tak samo. Znaki spoza podstawowej łaciny biorą kształt z pliku latin-ext.
  - Symbole to ścieżki Hugeicons z cienkim obrysem w tym samym kolorze, żeby były czytelne w 16 px.
  - Zapis idzie tą samą drogą co wklejony kod: serwer czyści SVG (`SvgIcon`), panel dokłada PNG 512 px i odświeża listę sklepów.
- Fonty i biblioteka:
  - Fonty z paczek `@fontsource/*` (licencja SIL OFL 1.1) są kopiowane przy budowaniu do `fonts/icon/`.
  - `opentype.js` (MIT) jest ładowany dopiero po otwarciu generatora, w osobnym chunku ~41 kB gzip.
- Przy okazji poprawiony układ karty „Ikona sklepu” na telefonie: kolumna tekstu była ściśnięta obok podglądu, a przyciski poszerzały stronę do 438 px. Teraz kolumna przechodzi pod podgląd.
- Testy:
  - `icon-maker.spec.ts`, 5 testów: inicjały, kontrast wszystkich gotowych kolorów ≥ 3, litery „ŁS” jako ścieżki na kole, gradient i symbol, 6 propozycji dla branży;
  - panel 152/152, tsc OK, build bez ostrzeżeń.
- Na żywo (Playwright):
  - komputer 1440 px: propozycje, „ŻB” szeryfowym z gradientem, symbol kwiatu na zieleni, zapis z SVG i PNG, toast, ikona w przełączniku sklepów, brak błędów w konsoli;
  - iPhone 13: panel od dołu, strona bez poziomego przewijania (390 px).

## Poprawka: ikona sklepu w karcie przeglądarki także przed publikacją (2026-12-20)

- Problem: nieopublikowany sklep pokazuje stronę „Sklep jest w przygotowaniu” (sama nazwa w tytule karty). Ta strona powstawała poza szablonem i nie miała `<link rel="icon">`, więc przeglądarka pokazywała swoją domyślną ikonę (globus), mimo że ikona była zapisana.
- Silnik sklepu: wspólna funkcja `engine/favicon.ts` (`faviconLinks`: PNG + apple-touch-icon, potem SVG tylko jako `data:image/svg+xml;base64`) używana w nagłówku stron szablonu i na stronie „w przygotowaniu” (`statusPage(kind, name, favicon)`; `StoreClosed` niesie ikonę ze `/store`, która i tak ją zwraca dla nieopublikowanego sklepu).
- `/favicon.ico` w domenie sklepu: przekierowanie 302 na PNG ikony sklepu (zakładki, wyszukiwarki i przeglądarki pytające o ten adres), 404 gdy sklep nie ma ikony.
- Testy: nowy test w `engine.spec.ts` (kolejność PNG → SVG, apple-touch-icon, odrzucony adres inny niż data URI SVG); storefront 104/104. Na żywo: sklep testowy chwilowo ustawiony jako DRAFT — strona „w przygotowaniu” ma trzy linki ikony, `/favicon.ico` → 302 na `w400.png` (200); potem przywrócony PUBLISHED.

## Ikona sklepu w SVG (plik albo wklejony kod) i ikona na liście sklepów oraz w przełączniku (2026-12-20)

- **Ustawienia → Ogólne → Ikona sklepu**: oprócz PNG/JPEG można wgrać plik `.svg` albo kliknąć „Wklej kod SVG”. W oknie jest pole na kod i podgląd ikony w 16, 32 i 64 px. Przy ikonie SVG widać znaczek „SVG” i przycisk „Edytuj kod SVG”.
- **Bezpieczeństwo** (`themes/SvgIcon`):
  - kod SVG jest czyszczony na serwerze: zostają tylko elementy rysunku (kształty, tekst, gradienty, filtry);
  - usuwamy skrypty, atrybuty zdarzeń (`on…`), `foreignObject`, odnośniki poza `#…`, `url()` do innych stron i style z `@import`;
  - DOCTYPE jest odrzucany (blokuje ataki przez encje XML);
  - limit to 200 kB kodu na wejściu i 60 kB po oczyszczeniu; brak `viewBox` uzupełniamy z `width`/`height`;
  - ikona zawsze trafia do strony jako obrazek (data URI), więc nic w niej się nie uruchamia.
- **PNG jako zapas**: po zapisaniu SVG panel rysuje z oczyszczonego kodu PNG 512 × 512 i zapisuje go razem z SVG. Służy na ekran iPhone'a i dla przeglądarek bez ikon SVG. Gdy PNG się nie uda, zostaje sam SVG.
- **Sklep**: w `<head>` jest najpierw `<link rel="icon" type="image/png">` i `apple-touch-icon`, a na końcu `<link rel="icon" type="image/svg+xml">`.
- **Panel**: ikona sklepu jest na liście „Moje sklepy”, w przełączniku sklepów (zamiast inicjałów) i przy każdym sklepie na liście „Twoje sklepy”. Po zmianie ikony przełącznik odświeża się od razu. `GET /api/v1/stores` zwraca nowe pole `icon`.
- **Backend**:
  - migracja `V81__store_favicon_svg.sql` dodaje kolumnę `svg`; `image_id` może być puste (sama ikona SVG);
  - `PUT …/theme/favicon` przyjmuje `{ imageId, svg }`;
  - lista sklepów bierze ikony przez interfejs `stores.StoreIcons`, który implementuje `themes.StoreFavicon` (bez cyklu modułów).
- **Testy**: `SvgIconTest` 3/3 (czyszczenie, uzupełnienie `viewBox`, odrzucanie DOCTYPE, HTML i pustej grafiki); ThemeIT 5/5 (nowy test: SVG, SVG z PNG, API sklepu, lista sklepów); ModularityTests 2/2; panel 147/147; sklep 103/103.
- Sprawdzone na żywo: wklejenie kodu ze `<script>` (usunięty), podgląd, zapis, ikona w przełączniku i na liście „Moje sklepy”, `<head>` sklepu z PNG i SVG; bez błędów JS.

## Statystyki: koszt zakupu z dnia sprzedaży (2026-12-20)

- Do tej pory zysk i marża w Statystyki → Produkty liczyły się z obecnego kosztu wariantu, więc zmiana kosztu przekłamywała historię. Teraz każda pozycja zamówienia zapisuje koszt z chwili złożenia zamówienia (`V80__order_item_cost.sql`, kolumna `order_items.unit_cost_minor`, uzupełniana w `OrderPlacement`).
- Stare pozycje dostały w migracji koszt, jaki wariant ma teraz, czyli dokładnie to, co statystyki pokazywały do tej pory.
- Wartość magazynu dalej liczymy z obecnego kosztu. Opis „Jak liczymy” w panelu poprawiony.
- Testy: OrdersIT 22/22 (nowa asercja: podniesienie kosztu po sprzedaży nie zmienia kosztu sprzedanych sztuk, a zmienia wartość magazynu), ModularityTests 2/2.

## RODO dla klientów sklepu: kopia danych i usunięcie + poprawka audytu eksportów (2026-12-20)

Sprzedawca może obsłużyć żądanie klienta (art. 15 i 17 RODO) z karty klienta w panelu.

- **Backend** (`privacy/CustomerDataRequests`, `CustomerDataRequestsController`, uprawnienie `CUSTOMERS_WRITE`, audyt):
  - `GET /api/v1/tenants/{t}/customers/{id}/privacy/export` zwraca plik JSON ze wszystkim, co sklep ma o kliencie: profil, konto w sklepie (bez hasła; zamiast identyfikatora Google tylko informacja „loguje się przez Google”), adresy, ulubione, zamówienia z pozycjami, zwroty, opinie, newsletter z historią wysyłek, rezygnację z marketingu, wiadomości z formularza i e-maile z porzuconych koszyków.
  - `POST …/privacy/erase` z `{ email }` jako potwierdzeniem (bez rozróżniania wielkości liter, inaczej `CONFIRMATION_MISMATCH`). Usuwa konto w sklepie (razem z sesjami, adresami i ulubionymi), subskrypcję newslettera z wysyłkami i kliknięciami, wiadomości i zaproszenia do opinii. Czyści kontakt z porzuconych koszyków, a podpis opinii zmienia na „Klient sklepu”. Na końcu usuwa kartę klienta.
  - Zamówienia zostają bez powiązania z klientem, bo to dokumenty sprzedaży. Wpis o rezygnacji z marketingu też zostaje, żeby klient nie dostawał e-maili. W audycie zapisujemy tylko liczby, bez adresu e-mail.
- **Panel** (karta klienta): karta „Dane osobowe (RODO)” z przyciskami „Pobierz dane klienta” i „Usuń dane klienta”. Okno potwierdzenia wyjaśnia, co zostanie usunięte, a co zostaje; przycisk działa dopiero po wpisaniu e-maila klienta.
- **Poprawka**: eksport klientów do CSV, eksport zgód marketingowych i eksport newslettera działały w transakcji tylko do odczytu, więc wpis audytu nigdy się nie zapisywał (Hibernate nie robi wtedy flush). Wykrył to nowy test. Te metody działają teraz w zwykłej transakcji, a testy CustomersIT i NewsletterIT sprawdzają, że wpis audytu jest.
- **Testy**: nowy `CustomerDataRequestsIT` (eksport, błędne potwierdzenie, izolacja sklepów, usunięcie, zamówienie zostaje, audyt); CustomersIT 2/2, NewsletterIT 2/2, ModularityTests 2/2; panel 147/147; tsc OK. Sprawdzone na żywo: pobrany plik JSON, potwierdzenie e-mailem, usunięcie, komunikat i powrót do listy.

## Pełne testy całości + poprawka eksportu klientów (2026-12-20)

Uruchomione wszystkie testy projektu:

- Backend: testy jednostkowe 77 (1 pominięty, jak wcześniej), integracyjne 161 w 61 klasach — 160 przeszło, 1 nie: `CustomersIT.createEditConsentAndTags`.
- Przyczyna: `POST /customers/export.csv` z treścią bez pola `all` (np. `{"ids": []}`) kończył się ogólnym błędem 400 zamiast czytelnego `EXPORT_SCOPE` („Zaznacz klientów albo wybierz eksport wszystkich.”) — Jackson 3 odrzuca brakujące pola typu prostego (`boolean`). Panel zawsze wysyła `all`, więc użytkownicy tego nie widzieli. Pole jest teraz opcjonalne (brak = eksport zaznaczonych). Po poprawce CustomersIT 2/2, ModularityTests 2/2.
- Przejrzane pozostałe żądania z polami `boolean`: to wymagane przełączniki (400 przy braku jest właściwe) albo pola, które witryna zawsze wysyła (zgoda marketingowa, regulamin przy rejestracji) — bez zmian.
- Frontend: panel 147/147, panel administratora 3/3, sklep 103/103, `template:check` bez błędów, build produkcyjny wszystkich trzech aplikacji bez błędów i ostrzeżeń.

## Testy dzwonka powiadomień (2026-12-20)

3 testy w `notifications-bell.spec.ts` nie przechodziły od zmiany dzwonka (przycisk z menu → link do strony powiadomień z podglądem po najechaniu / strzałce w dół). Działanie aplikacji było poprawne — testy opisywały stary wygląd. Przepisane na obecne zachowanie:

- dzwonek: licznik zaproszeń w etykiecie, link do `/powiadomienia`, podgląd otwierany strzałką w dół z odnośnikiem „Zaproszenia do zespołu (2)”, zamykanie Escape;
- lista na stronie powiadomień (`NotificationFeed`): karty zaproszeń z rolą, wiekiem i ważnością, „Dołącz do zespołu” (otwiera sklep, zaproszenie znika), „Odrzuć” z potwierdzeniem.
- Panel: 147/147 testów (wcześniej 143/146).

## Statystyki: przegląd wszystkich zakładek (2026-12-20)

Przegląd 6 zakładek statystyk (komputer i telefon, okresy 90 i 7 dni) i poprawki:

- Wykres liniowy (`LineChartComponent`, wspólny dla panelu sprzedawcy i administratora): ostatni podpis osi X był ucinany na prawej krawędzi karty — teraz jest wyrównany do końca wykresu.
- Ruch i konwersja → „Ścieżka zakupu”: nazwa kroku była sklejona z liczbą („Odwiedzili sklep2”) przez brakującą klasę `st-step`; teraz nazwa po lewej, liczba i procent po prawej.
- Klienci → „Kohorty”: kolumny miesięcy miały różne szerokości i nagłówki nie trafiały nad komórki; teraz kolumny są równe, a na telefonie tabela przewija się w karcie.
- Sprzedaż → „Najlepiej sprzedające się produkty”: podtytuł „25 produktów…” wprowadzał w błąd przy mniejszej liczbie produktów; teraz „Według przychodu”.
- Sprawdzone bez zmian: puste stany przy okresie bez zamówień, wykresy dzienne (7 dni) i tygodniowe (90 dni), brak poziomego przewijania strony na telefonie we wszystkich zakładkach, brak błędów w konsoli.
- Testy: tsc panelu sprzedawcy i administratora OK, panel 143/146 (3 znane błędy w `notifications-bell.spec.ts`).

## Statystyki, etap 6: „Realizacja” (2026-12-19)

Nowa zakładka **Statystyki → Realizacja** (po „Marketingu”) — ostatni etap szczegółowych statystyk.

- Backend: `FulfillmentStats` + `GET /api/v1/tenants/{tenant}/analytics/fulfillment?from&to` (ORDERS_READ, historia jak w pozostałych raportach). Anulowane zamówienia pomijamy, poza osobnym licznikiem anulowań.
- Czas do wysyłki: od złożenia zamówienia (przy przelewie i płatności online — od opłacenia) do `shipped_at`; mediana, średnia, rozkład (do 24 h, 1–2, 2–3, 3–5, ponad 5 dni) i podział na sposoby dostawy.
- „Wysłane na czas”: porównanie z dniem obiecanym przez ustawienie „Czas wysyłki” (dni robocze, godzina graniczna, polskie święta — ta sama reguła co `dispatchDay` w witrynie, przeniesiona do Javy i sprawdzona testem `FulfillmentStatsTest` na tych samych przypadkach). Bez ustawienia panel pokazuje ostrzeżenie z linkiem do ustawień.
- Stan na dziś: zamówienia czekające na wysyłkę (bez nieopłaconych przelewów, które pokazujemy osobno), ile po terminie, oraz tabela 20 najstarszych zaległych z terminem, liczbą dni roboczych opóźnienia i linkiem do zamówienia.
- Anulowania (liczba, odsetek, wartość, powody), zwroty i reklamacje złożone w okresie (statusy, średni czas decyzji), opinie z okresu (średnia, rozkład gwiazdek, bez odrzuconych) i opinie czekające na moderację.
- Wykres złożonych i wysłanych zamówień (tygodniowo przy okresach > 62 dni), porównanie KPI z poprzednim okresem, eksport CSV, „Jak liczymy?”.
- Testy: `FulfillmentStatsTest` 2/2, OrdersIT 22/22 (nowy `fulfillmentStatsJudgeShippingAgainstTheDispatchPromise`), ModularityTests 2/2, panel 143/146 (3 znane błędy w `notifications-bell.spec.ts`), tsc OK.
- Sprawdzone na żywo (90 dni, sklep testowy): bez ustawionego czasu wysyłki — ostrzeżenie i puste stany; po chwilowym ustawieniu 2 dni roboczych — 22 zamówienia po terminie z poprawnie wyliczonymi terminami (np. zamówienie z niedzieli 11 paź → termin śr 14 paź). Widok mobilny bez poziomego przewijania strony (tabela przewija się w karcie).

## Statystyki, etap 5: „Marketing” (2026-12-19)

Nowa zakładka **Statystyki → Marketing** (po „Klientach”).

- Backend: `MarketingStats` + `GET /api/v1/tenants/{tenant}/analytics/marketing?from&to` i `/marketing/totals` (porównanie). Wymaga ORDERS_READ i MARKETING_WRITE (tym uprawnieniem zarządza się kodami, kampaniami i przypomnieniami). Anulowane zamówienia pomijamy.
- Kody rabatowe: zamówienia okresu z kodem, ich wartość, udzielony rabat i ile było pierwszym zakupem klienta; kody usunięte pokazujemy po nazwie zapisanej w zamówieniu.
- Promocje czasowe trwające w okresie: sprzedaż objętych produktów w czasie promocji (`promotion_covers`, także podkategorie). Zamówienie nie zapisuje promocji, więc w panelu jasno opisujemy, że to sprzedaż w czasie promocji, nie przypisanie.
- Kampanie wysłane w okresie: odbiorcy, kliknięcia, zamówienia i przychód według tej samej reguły co w wynikach kampanii (zamówienia klikającego adresu do 7 dni od pierwszego kliknięcia).
- Newsletter: subskrybenci teraz, zapisy (potwierdzenia) i wypisy w okresie z wykresem dziennym/tygodniowym.
- Porzucone koszyki: wysłane przypomnienia, zamówienia i przychód z koszyków odtworzonych linkiem z przypomnienia, skuteczność, stan włączenia z linkiem do ustawień.
- KPI z porównaniem do poprzedniego okresu, eksport CSV, „Jak liczymy?”.
- Testy: OrdersIT 21/21 (nowy `marketingStatsCountCodesPromotionsNewsletterAndRecoveredCarts`: kod ZIMA10, promocja −20% na wszystko, zapis i wypis, kampania z kliknięciem przed zamówieniem, odzyskany koszyk), ModularityTests 2/2, panel 143/146 (3 znane błędy w `notifications-bell.spec.ts`), tsc OK.
- Sprawdzone na żywo (90 dni, sklep testowy): brak użyć kodów i kampanii (puste stany), 6 promocji „Black Week” z wcześniejszych testów, przypomnienia wyłączone z linkiem do włączenia. Widok mobilny bez poziomego przewijania strony.

## Statystyki, etap 4: „Klienci” (2026-12-19)

Nowa zakładka **Statystyki → Klienci** (po „Produktach”).

- Backend: `CustomerStats` + `GET /api/v1/tenants/{tenant}/analytics/customers?from&to` i `/customers/totals` (do porównania). Wymaga ORDERS_READ i CUSTOMERS_READ; historia jak w pozostałych raportach. Kohorty sięgają roku wstecz, więc zwracamy je tylko w planie z zaawansowaną analityką (inaczej `cohorts = null`, a panel pokazuje blokadę planu w tej karcie).
- Klient = adres e-mail z zamówienia (bez względu na wielkość liter, gość i konto to ten sam klient); anulowane zamówienia pomijamy. Nowy = pierwsze zamówienie w sklepie w okresie, powracający = kupował wcześniej.
- Wskaźniki: kupujący, nowi, powracający (z porównaniem), „Kupują ponownie” (odsetek klientów z 2+ zamówieniami), „Wartość klienta” (suma zamówień ÷ klienci, od otwarcia sklepu do końca okresu), przychód od nowych i powracających, mediana dni do drugiego zakupu, kupujący z kontem klienta.
- Wykres pierwszych i kolejnych zamówień (tygodniowo przy okresach > 62 dni), tabela nowi/powracający (klienci, zamówienia, przychód, średnie zamówienie), „Ile razy kupują” (1, 2, 3, 4+), kohorty miesięczne (12 miesięcy: odsetek klientów kupujących w kolejnych miesiącach + wartość klienta kohorty), kraje i miasta z adresu dostawy, 20 najlepszych klientów z linkiem do karty klienta, eksport CSV, „Jak liczymy?”.
- Testy: OrdersIT 20/20 (nowy `customerStatsTellNewFromReturningCustomers`: klient powracający z pierwszym zamówieniem sprzed 40 dni, nowy klient, mediana 40 dni, kohorty, miasta, najlepsi klienci), ModularityTests 2/2, panel 143/146 (3 znane błędy w `notifications-bell.spec.ts`), tsc OK.
- Sprawdzone na żywo (90 dni, sklep testowy): 6 kupujących, wszyscy nowi; 22 zamówienia za 1308,09 zł; „Kupują ponownie” 100%; wartość klienta 218,02 zł (śr. 3,7 zamówienia); mediana 12 dni do drugiego zakupu; kohorta paź 2026 w 100% wróciła w listopadzie. Widok mobilny bez poziomego przewijania strony.

## Statystyki, etap 3: „Produkty” (2026-12-19)

Nowa zakładka **Statystyki → Produkty** (między „Sprzedaż” a „Ruch i konwersja”).

- Backend: `ProductStats` + `GET /api/v1/stores/{tenant}/analytics/products?from&to` (wymaga ORDERS_READ i PRODUCTS_READ, plan z zaawansowaną analityką; historia jak w pozostałych raportach). Jedno zapytanie (CTE): sprzedaż z zamówień w okresie (bez anulowanych), zwroty (zgłoszenia inne niż REJECTED utworzone w okresie), zapas (`on_hand − reserved` dla wariantów ze śledzonym stanem), wyświetlenia kart produktów.
- Zysk i marża: koszt = obecny „Koszt zakupu” wariantu (zamówienia nie zapisują kosztu), liczony tak jak w edytorze produktu (cena brutto − koszt). Zysk i marżę liczymy tylko dla sprzedanych sztuk z uzupełnionym kosztem; panel ostrzega, ilu sztukom brakuje kosztu.
- Zapas w dniach = dostępne sztuki ÷ dzienne tempo sprzedaży (liczone z dni okresu, które już minęły). „Kończą się” = zapas na ≤ 14 dni (20 pozycji); „Nie sprzedają się” = aktywne produkty ze stanem i bez sprzedaży w okresie, posortowane po wartości zapasu (30 pozycji, z liczbą wyświetleń).
- KPI: przychód z produktów, zysk, marża, sprzedane i zwrócone sztuki (z porównaniem do poprzedniego okresu), wartość zapasu po koszcie i po cenie, produkty bez sprzedaży „X z Y”. Tabela sprzedanych produktów z sortowaniem (sztuki, przychód, zysk, marża, zwroty, wystarczy na), zwroty według produktu, eksport CSV, „Jak liczymy?”.
- Testy: OrdersIT 19/19 (nowy `productStatsCountProfitStockDaysAndProductsThatDoNotSell`), ModularityTests 2/2, panel 143/146 (3 znane błędy w `notifications-bell.spec.ts`), tsc OK.
- Sprawdzone na żywo (90 dni, sklep testowy): przychód 912,31 zł, zysk 56,94 zł przy marży 52,8% (koszt uzupełniony tylko w jednym produkcie, ostrzeżenie o 43 sztukach bez kosztu), 49 sprzedanych sztuk, 111 sztuk na stanie, „Kończą się”: Piesek Bosman (10 dni), 8 z 16 produktów bez sprzedaży. Widok mobilny bez poziomego przewijania strony (tabele przewijają się w kartach).

## Statystyki, etap 2: „Sprzedaż” (2026-12-19)

Statystyki mają teraz zakładki: **Sprzedaż** (domyślna, `statystyki/sprzedaz`) i **Ruch i konwersja** (`statystyki/ruch`). Okres jest wspólny dla obu zakładek (`stats-shared.ts`: zakładki, style, zapamiętany okres, porównanie).

**Backend.** Nowy `analytics/Sales.java`; `TrafficController` zmienił nazwę na `AnalyticsController`. Endpointy:
- `GET /api/v1/tenants/{id}/analytics/sales?from&to`;
- `GET /analytics/sales/totals?from&to`.

Uprawnienie ORDERS_READ i limit 60 dni bez planu „zaawansowane statystyki”. Zamówienia liczymy według dnia złożenia w strefie czasowej sklepu, bez anulowanych. Raport zawiera:
- rozbicie kwot: wartość produktów, rabaty, dostawa, opłaty dodatkowe (płatność, prezent, pakowanie), wartość zamówień, VAT;
- zwroty pieniędzy w okresie (potwierdzone `order_refunds` i zwroty rozliczone poza operatorem);
- anulowane zamówienia (liczba i wartość) oraz liczbę kupujących;
- dane dzienne (zamówienia, sztuki, wartość) i siatkę dzień tygodnia × godzina;
- kategorie i marki (sztuki, przychód po rabatach na pozycji), metody płatności, sposoby dostawy, źródła, statusy;
- 25 produktów z największym przychodem (zamówienia, sztuki, przychód).

**Panel** (`features/analytics/sales.page.ts`):
- 5 wskaźników z porównaniem: wartość zamówień, zamówienia, średnia wartość, sztuki, kupujący;
- wykres z linią poprzedniego okresu;
- tabela „Z czego składa się sprzedaż” (ten okres i poprzedni);
- zamówienia według statusu z udziałem anulowanych;
- mapa „Kiedy klienci kupują” z najlepszym dniem i godziną;
- kategorie, marki, płatności, dostawa i źródło;
- ranking produktów z udziałem;
- eksport CSV, wyjaśnienia „?” i „Jak liczymy sprzedaż?”.

**Testy:**
- `OrdersIT.salesReportSplitsTheMoneyAndLeavesCanceledOrdersOut` (OrdersIT 18/18), ModularityTests 2/2;
- panel 143/146 (te same 3 znane błędy w `notifications-bell.spec.ts`).

Na sklepie testowym sprawdzone na desktopie i w szerokości 390 px (bez poziomego przewijania strony; mapa godzin przewija się w swojej karcie).

## Statystyki, etap 1: „Ruch i konwersja” — własne liczenie odwiedzin (2026-12-19)

Nowa pozycja **Statystyki** w menu panelu (uprawnienie ORDERS_READ). Pierwszy etap z planu: ruch i konwersja, bo dane zbierają się dopiero od wdrożenia.

**Jak liczymy (bez cookies).** Sklep (runtime `shop.js`) wysyła `POST /api/v1/storefront/visits` (sendBeacon) przy wyświetleniu strony i dodaniu do koszyka. Odwiedzający = pierwsze 16 bajtów SHA-256(sól dnia + sklep + IP + User-Agent). Sól jest losowa na każdy dzień (`visit_salts`) i usuwana po 2 dniach, więc identyfikatora nie da się później odtworzyć ani połączyć między dniami. Nie zapisujemy IP ani User-Agenta. Pomijamy roboty, podgląd sklepu (`X-Store-Preview`), edytor i tryb demo. Limit: 120 zapytań na minutę z jednego IP. Dane wizyt są przechowywane 25 miesięcy (zadanie `analytics.cleanup`). **Do potwierdzenia przez prawnika:** czy taki pomiar bez cookies i bez zapisu IP może działać bez zgody na cookies (my nic nie zapisujemy na urządzeniu klienta).

**Backend.** `V79__store_traffic.sql` tworzy `store_visitors`, `store_product_views`, `store_searches`, `store_visit_orders` (RLS) i `visit_salts`. Moduł `analytics`:
- `TrafficSource` rozpoznaje źródło wizyty: UTM, gclid → Google Ads, wyszukiwarki, serwisy społecznościowe, poczta, inne strony, wejście bezpośrednie. Rozpoznaje też urządzenie i roboty.
- `Traffic` zapisuje wizyty i przypisuje zamówienie ze sklepu (z ostatnich 3 godzin) do źródła wizyty. Raport: sumy, dni, źródła i ich szczegóły, kampanie, urządzenia, strony wejścia, 20 najczęściej oglądanych produktów (ze sprzedanymi sztukami) oraz frazy wyszukiwania, także te bez wyników.
- API: `GET /api/v1/tenants/{id}/analytics/traffic` i `/traffic/totals`. Bez planu „zaawansowane statystyki” dostępne jest 60 dni.

**Panel** (`features/analytics/traffic.page.ts`):
- okres z porównaniem;
- 5 wskaźników i wykres;
- ścieżka zakupu: odwiedziny → produkt → koszyk → zamówienie rozpoczęte → złożone;
- urządzenia i źródła ruchu (z Google/Instagram itd.), z konwersją, zamówieniami i przychodem;
- kampanie (utm_campaign) i strony wejścia;
- produkty z oznaczeniem „Oglądany, nie kupowany” (≥ 20 wyświetleń, brak sprzedaży);
- wyszukiwania oraz frazy „szukane, ale nieznalezione”;
- eksport CSV, wyjaśnienia „?” i „Jak liczymy odwiedziny?”;
- blokada planu oraz informacja, od kiedy liczymy (bez fałszywego „nowe” przy porównaniu z okresem sprzed startu).

**Testy:**
- `TrafficSourceTest` 3/3;
- `OrdersIT.storeCountsVisitsWithoutCookiesAndAttributesOrdersToTheirSource` (OrdersIT 17/17), ModularityTests 2/2;
- sklep 103/103 (nowy test `visitInfo`), template:check OK;
- panel 143/146 (te same 3 znane błędy w `notifications-bell.spec.ts`).

**Sprawdzone na żywo (Bawiloo):** wejście z Instagrama z kampanią „zima” i Google z telefonu; fraza „hulajnoga” bez wyników; wyświetlenia produktu i dodanie do koszyka są widoczne w panelu (desktop i 390 px bez poziomego przewijania).

Następne etapy: Sprzedaż, Produkty (marża, zapas w dniach), Klienci, Marketing, Realizacja.

## „Sklep i zakupy”: „Często kupowane razem” na stronie produktu (2026-12-19)

- Migracja `V78__bought_together.sql`: `store_preferences.bought_together` (domyślnie wyłączone).
- Backend: pole `boughtTogether` w ustawieniach „Katalog” (odczyt, zapis, dziennik zdarzeń).
  - Endpoint `/storefront/products/{slug}/bought-together` istniał już wcześniej, ale sklep go nie używał.
  - Bierze pod uwagę tylko pary z prawdziwych zamówień sklepu z 365 dni, bez anulowanych, i tylko dostępne produkty. Lista niczym się nie uzupełnia.
- Silnik: na stronie produktu pobiera do 3 produktów (`product.bought_together`), tylko gdy sklep ma to włączone. Robi to równolegle z podobnymi produktami i opiniami.
- Szablony (6 szablonów, snippet `shop-bought-together`):
  - sekcja „Często kupowane razem” pod przyciskiem „Do koszyka”, z przyciskami „Dodaj”;
  - wygląd i działanie są takie same jak w podpowiedziach w koszyku (`shop-cart-suggestions` dostał parametry `title` i `key`);
  - przy produkcie bez par sekcja się nie pokazuje.
- Panel:
  - karta „Często kupowane razem” w Katalogu z przełącznikiem i wyjaśnieniem;
  - wiersz na stronie głównej „Sklep i zakupy”.
- Testy:
  - `OrdersIT.boughtTogetherIsOffUntilTheStoreSwitchesItOn`; OrdersIT 16/16, RecommendationsIT 2/2;
  - storefront 102/102 (render w 6 szablonach, brak sekcji bez produktów), `template:check` OK;
  - panel 143/146 (3 znane błędy w `notifications-bell.spec.ts`).
- Sprawdzone na żywo (Bawiloo, komputer i telefon):
  - Miś Morelek pokazuje Robota Bolka, z którym naprawdę był kupiony;
  - Króliczek Miętus, którego nikt nie kupił z innymi produktami, nie ma tej sekcji.
  - Potem ustawienie przywrócono do wyłączonego.

## „Sklep i zakupy”: podpowiedzi w koszyku „Pasuje do Twojego koszyka” (2026-12-19)

- Migracja `V77__cart_suggestions.sql`: `store_preferences.cart_suggestions` (domyślnie wyłączone).
- Backend: pole `cartSuggestions` w ustawieniach „Koszyk i zamówienie” (odczyt, zapis, dziennik zdarzeń).
  - Endpoint `/storefront/recommendations/cart` istniał już wcześniej, ale sklep go nie używał.
  - Ranking: najpierw produkty kupowane razem w prawdziwych zamówieniach sklepu, potem te z tych samych kategorii, na końcu bestsellery. Pokazuje tylko produkty dostępne i nie te, które już są w koszyku.
- Silnik:
  - przy koszyku (strona `/koszyk` i wysuwany koszyk) pobiera do 3 podpowiedzi, tylko gdy sklep ma je włączone i koszyk nie jest pusty;
  - przekazuje, ile brakuje do darmowej dostawy, więc produkty domykające tę kwotę są pierwsze (`cartSuggestionsQuery`).
- Szablony (6 + wspólny wysuwany koszyk, snippet `shop-cart-suggestions`):
  - sekcja „Pasuje do Twojego koszyka” pod produktami: miniatura, nazwa, cena (z przekreśloną przy promocji) i przycisk „Dodaj”;
  - produkt z jednym wariantem trafia od razu do koszyka, a przy wyborze wariantu klient przechodzi na stronę produktu; premiera ma „Zobacz”;
  - po dodaniu lista sama się odświeża;
  - style we wspólnym `shared.css` korzystają z kolorów szablonu.
- Panel:
  - przełącznik „Podpowiedzi w koszyku” w karcie „Koszyk”;
  - wiersz na stronie głównej „Sklep i zakupy”.
- Testy:
  - `OrdersIT.cartSuggestionsAreOffUntilTheStoreSwitchesThemOn`; OrdersIT 15/15, RecommendationsIT 2/2, InvoicingIT 1/1;
  - storefront 101/101 (render w szufladzie i na stronie koszyka w 6 szablonach; budowa zapytania z kwotą do darmowej dostawy), `template:check` OK;
  - panel 143/146 (3 znane błędy w `notifications-bell.spec.ts`).
- Sprawdzone na żywo w sklepie testowym (Bawiloo): szuflada i strona koszyka pokazują 3 produkty, a „Dodaj” dodaje produkt i odświeża listę. Potem ustawienie przywrócono do wyłączonego.

## „Sklep i zakupy”: pakowanie na prezent z ceną sprzedawcy (2026-12-19)

- Migracja `V76__gift_wrap.sql`:
  - `store_preferences.gift_wrap` i `gift_wrap_fee_minor` (0–10 000 zł, 0 = za darmo);
  - `orders.gift_wrap` (wybór klienta) i `orders.gift_wrap_fee_minor` (ile zapłacił).
- Panel → Koszyk i zamówienie:
  - przełącznik „Pakowanie na prezent” z ceną: „Za darmo” albo „Płatny” z dowolną kwotą brutto, jak przy liściku;
  - strona główna „Sklep i zakupy” pokazuje „Za darmo”, „Płatne · 9,90 zł” albo „Wyłączone”.
- Sklep (wszystkie 6 szablonów, wspólny snippet `shop-gift-note`):
  - zwinięta sekcja „To prezent?” zawiera to, co sklep oferuje: pole „Zapakuj na prezent” i/lub liścik, każde ze swoją ceną albo „bezpłatnie”;
  - nagłówek sekcji to „To prezent? Zapakujemy go i dołączymy liścik”, „…Zapakujemy go” albo „…Dodaj liścik”;
  - po zaznaczeniu pakowania w podsumowaniu pojawia się wiersz „Pakowanie na prezent”, a suma rośnie;
  - strona potwierdzenia i konto klienta pokazują opłatę.
- Backend:
  - pakowanie jest liczone tylko, gdy sklep je oferuje i klient je zaznaczył;
  - opłata wchodzi do sumy (płatność online, pobranie) i do VAT 23%;
  - na fakturze jest pozycja „Pakowanie na prezent”, w mailu wiersz (także „bezpłatnie”).
- Panel → zamówienie:
  - karta „To prezent” z wyraźnym „Zapakuj na prezent” i przypomnieniem, żeby nie wkładać do paczki dokumentu z cenami (razem z liścikiem, jeśli jest);
  - wiersz z opłatą w podsumowaniu kwot;
  - lista pakowania: ramka „🎁 ZAPAKUJ NA PREZENT”, a przy zamówieniach-prezentach (pakowanie albo liścik) nie drukuje się kwota „Razem”.
- Testy:
  - `OrdersIT.giftWrappingIsChargedAtTheStoresPriceOnlyWhenChosen`; OrdersIT 14/14;
  - InvoicingIT i AccountsIT przechodzą;
  - storefront 99/99 (test rozszerzony o pakowanie: samo i razem z liścikiem, w 6 szablonach), `template:check` OK;
  - panel 143/146 (3 znane błędy w `notifications-bell.spec.ts`).
- Sprawdzone na żywo (Bawiloo):
  - checkout: 32,98 zł → 42,88 zł po zaznaczeniu pakowania (9,90 zł) → 49,38 zł z liścikiem (6,50 zł);
  - karta w panelu z cenami;
  - karta „To prezent” w zamówieniu: zamówienie #1001 dostało na chwilę `gift_wrap` do zrzutu, potem przywrócone;
  - wydruku listy pakowania nie oglądałem;
  - ustawienia sklepu testowego przywrócone (wyłączone, ceny 0).

## „Sklep i zakupy”: płatny liścik do prezentu — cenę ustawia sprzedawca (2026-12-19)

- Migracja `V75__gift_note_fee.sql`:
  - `store_preferences.gift_note_fee_minor`: od 0 do 10 000 zł, 0 = za darmo;
  - `orders.gift_fee_minor`: ile klient zapłacił za liścik.
- Panel → Koszyk i zamówienie → „Liścik do prezentu”:
  - pod przełącznikiem jest wybór ceny: „Za darmo” albo „Płatny”;
  - przy „Płatny” sprzedawca wpisuje dowolną kwotę brutto, z groszami;
  - pod spodem krótki opis, co zobaczy klient;
  - strona główna „Sklep i zakupy” pokazuje „Za darmo”, „Płatny · 6,50 zł” albo „Wyłączony”.
- Backend:
  - opłata jest doliczana do zamówienia ze sklepu tylko wtedy, gdy klient wpisze treść liściku;
  - wchodzi do sumy, a więc i do płatności online oraz kwoty pobrania, oraz do VAT (23%, jak dostawa i pobranie);
  - zapisuje się w `orders.gift_fee_minor`;
  - na fakturze (Fakturownia) jest osobna pozycja „Liścik do prezentu”, a w mailu z zamówieniem osobny wiersz;
  - zamówienia dodane w panelu nie mają opłaty.
- Sklep (wszystkie 6 szablonów):
  - przy „To prezent? Dodaj liścik” widać cenę („+6,50 zł”) albo „bezpłatnie”, a pod polem informację o opłacie;
  - w podsumowaniu checkoutu pojawia się wiersz „Liścik do prezentu”, a „Do zapłaty” rośnie, gdy klient zacznie pisać (`runtime/shop.js`);
  - po usunięciu treści suma wraca do poprzedniej;
  - strona potwierdzenia i zamówienie w koncie klienta pokazują opłatę.
- Panel → zamówienie (szczegóły i podgląd na liście): wiersz „Liścik do prezentu” w podsumowaniu kwot.
- Testy:
  - `OrdersIT.giftMessageReachesTheOrderOnlyWhenTheStoreOffersIt` rozszerzony: walidacja ceny, opłata w sumie i VAT, brak opłaty bez treści; OrdersIT 13/13;
  - InvoicingIT i AccountsIT przechodzą;
  - storefront 99/99 (nowy test ceny i wiersza w 6 szablonach), `template:check` OK;
  - panel 143/146 (3 znane błędy w `notifications-bell.spec.ts`).
- Sprawdzone na żywo (Bawiloo):
  - checkout z ceną 6,50 zł: suma 32,98 zł → 39,48 zł po wpisaniu liściku, z powrotem 32,98 zł po wyczyszczeniu;
  - karta w panelu z ceną;
  - po sprawdzeniu ustawienie sklepu testowego przywrócone (liścik wyłączony, cena 0).

## „Sklep i zakupy”: udostępnianie produktu i zdjęcie przy udostępnieniu (2026-12-19)

- Migracja `V74__store_share_buttons.sql`: `store_preferences.share_buttons` (domyślnie wyłączone, więc strona produktu istniejących sklepów sama się nie zmienia).
- Panel → Katalog:
  - nowa karta „Udostępnianie produktu” z przełącznikiem „Przyciski „Udostępnij” na stronie produktu”;
  - strona główna „Sklep i zakupy” pokazuje „Przyciski na stronie produktu” albo „Wyłączone”.
- Silnik (`shareLinks` w `store-data.ts`):
  - buduje na serwerze linki do publicznych adresów udostępniania: Facebook, Pinterest, WhatsApp, X i e-mail;
  - nic nie jest wysyłane do tych serwisów, dopóki klient nie kliknie;
  - Pinterest pokazuje się tylko przy produkcie ze zdjęciem (bez zdjęcia nie ma czego przypiąć);
  - produkt dostaje pole `share` (`null`, gdy sklep tego nie włączył).
- Strona produktu ma teraz `og:image` z głównym zdjęciem. Wcześniej go brakowało, więc Facebook i komunikatory nie pokazywały zdjęcia przy udostępnionym linku.
- Szablony:
  - nowy wspólny snippet `shop-share` pod formularzem „Dodaj do koszyka” we wszystkich 6 szablonach;
  - okrągłe przyciski z ikonami w kolorze tekstu szablonu;
  - „Kopiuj link” obsługuje `runtime/shop.js`: kopiuje link do schowka, pokazuje „Link skopiowany” i wysyła zdarzenie `share`.
- Testy:
  - `OrdersIT.shareButtonsAreOffUntilTheStoreSwitchesThemOn`; OrdersIT 13/13;
  - storefront 98/98 (nowy test linków i renderowania w 6 szablonach), `template:check` OK;
  - panel 143/146 (3 znane błędy w `notifications-bell.spec.ts`, niezwiązane).
- Sprawdzone na żywo (Bawiloo, 1440 i 390 px):
  - przyciski wyglądają spójnie z szablonem;
  - „Kopiuj link” kopiuje adres produktu;
  - `og:image` jest w kodzie strony;
  - karta w panelu działa;
  - po sprawdzeniu ustawienie sklepu testowego wyłączone z powrotem.
- Przy okazji: kontener sesji się zrestartował, więc Docker, baza, backend, SSR i `ng serve` zostały uruchomione ponownie (obraz MinIO jest niedostępny, ale do tych testów nie był potrzebny).

## „Sklep i zakupy”: liścik do prezentu w zamówieniu i na liście pakowania (2026-12-19)

- Migracja `V73__gift_message.sql`:
  - `store_preferences.gift_note` (domyślnie wyłączone);
  - `orders.gift_message` (tekst, maks. 300 znaków, sprawdzane też w bazie).
- Panel → Zamówienie i checkout → karta „Formularz zamówienia”: przełącznik „Liścik do prezentu”; strona główna „Sklep i zakupy” pokazuje „W formularzu” albo „Wyłączony”.
- Sklep:
  - wspólny snippet `shop-gift-note` w checkoucie wszystkich 6 szablonów, zaraz pod uwagami do zamówienia;
  - zwinięte pole „To prezent? Dodaj liścik” (`<details>`) z ikoną prezentu; po rozwinięciu pole tekstowe do 300 znaków i podpowiedź „Dołączymy liścik do paczki.”;
  - `runtime/shop.js` wysyła `giftMessage`.
- Backend (`OrderPlacement.checkout`):
  - liścik jest zapisywany tylko, gdy sklep go oferuje; inaczej jest ignorowany;
  - tekst jest przycinany, puste pole = brak liściku;
  - powyżej 300 znaków błąd `GIFT_MESSAGE_TOO_LONG`;
  - zapis w `orders.gift_message`, pole `giftMessage` w widoku zamówienia.
- Panel → szczegóły zamówienia:
  - karta „Liścik do prezentu” z treścią (z zachowaniem nowych linii);
  - lista pakowania („Drukuj”) ma kartkę do wycięcia „✂ Liścik do prezentu — wytnij i włóż do paczki”.
- Testy:
  - `OrdersIT.giftMessageReachesTheOrderOnlyWhenTheStoreOffersIt`; OrdersIT 12/12;
  - storefront 97/97, `template:check` OK;
  - panel 143/146 (3 znane błędy w `notifications-bell.spec.ts`, niezwiązane).
- Sprawdzone na żywo: pole liściku w checkoucie (zwinięte i rozwinięte) oraz karta w zamówieniu w panelu. Do zrzutu zamówienie #1001 dostało na chwilę liścik; potem przywrócono stan (brak liściku, ustawienie wyłączone).

## „Sklep i zakupy”: popularność produktu — „Zamówiono N razy w ostatnich 30 dniach” (2026-12-19)

- Migracja `V72__store_sold_count.sql`: `store_preferences.sold_count_min` (0 = wyłączone, 3, 5, 10, 25).
- Panel → Katalog: nowa karta „Popularność produktu”:
  - przełącznik „„Zamówiono N razy w ostatnich 30 dniach””;
  - próg „Pokazuj od” 3, 5, 10 lub 25 zamówień;
  - strona główna „Sklep i zakupy” pokazuje „Od N zamówień w 30 dni” albo „Ukryta”.
- Backend (`PublicCatalog.product`):
  - nowe pole `soldRecently` — liczba zamówień (nie sztuk) z produktem z ostatnich 30 dni, bez anulowanych, z prawdziwych danych;
  - `null` poniżej progu, przy wyłączonym ustawieniu i przy produktach przed premierą;
  - zapytanie korzysta z istniejącego indeksu `order_items_product_idx`.
- Sklep:
  - wspólny snippet `shop-stock-note` (wszystkie 6 szablonów) pokazuje przy dostępnych produktach linię z ikoną wzrostu, np. „Zamówiono 12 razy w ostatnich 30 dniach”;
  - w szablonach dostępne są `product.sold_recently` i `product.sold_recently_text`.
- Testy:
  - Backend:
    - `OrdersIT` 11/11 — nowy test `productPageShowsRecentOrdersFromTheStoresThreshold`: niedozwolony próg daje 422, 2 zamówienia to nic, 3 zamówienia po 2 szt. dają 3, wyłączenie ukrywa;
    - `StorefrontIT` 4/4, `ReviewsIT` 3/3.
  - Silnik: 97/97 (tekst i brak tekstu); `template:check` OK.
  - Panel: tsc OK, 143/146; 3 znane błędy w `notifications-bell.spec.ts`.
  - Na żywo:
    - w sklepie testowym produkty mają po 1 zamówieniu, więc przy progu 3 API zwraca `null` i linii nie ma — zgodnie z założeniem;
    - wygląd linii sprawdzony zrzutem z przykładową liczbą wstawioną w przeglądarce (nie w danych);
    - zrzut karty w panelu;
    - ustawienie w sklepie testowym przywrócone na wyłączone.

## „Sklep i zakupy”: weryfikacja wieku — sklep tylko dla pełnoletnich (2026-12-19)

- Migracja `V71__store_age_gate.sql`: `store_preferences.age_gate` (domyślnie wyłączone) i `orders.age_confirmed_at`.
- Panel → Koszyk i zamówienie: nowa karta „Weryfikacja wieku” (alkohol, tytoń, e-papierosy, produkty dla dorosłych):
  - przełącznik „Sklep tylko dla osób pełnoletnich”;
  - uczciwa uwaga: to oświadczenie klienta, a nie sprawdzenie dokumentu, a przepisy sprzedaży na odległość trzeba sprawdzić samemu;
  - strona główna „Sklep i zakupy” pokazuje „Tylko 18+” albo „Wyłączona”.
- Sklep — silnik rysuje planszę „Masz ukończone 18 lat?” na każdej stronie (jak baner cookies, bez zmian w szablonach):
  - nazwa sklepu, przyciski „Tak, mam 18 lat” i „Nie”, rozmyte tło i zablokowane przewijanie;
  - „Tak” zapisuje ciasteczko `shopivo_age` na rok (niezbędne do działania, bez zgody marketingowej) i zamyka planszę;
  - „Nie” pokazuje „Przepraszamy, ten sklep jest dostępny tylko dla osób pełnoletnich.”;
  - plansza nie pokazuje się w podglądzie szablonu ani w edytorze;
  - wygląd w `shared.css` z kolorów palety szablonu.
- Zamówienie: we wszystkich 6 szablonach wymagane pole „Oświadczam, że mam ukończone 18 lat.” (zmienna `shop.age_gate`); skrypt sklepu wysyła `ageConfirmed`.
- Backend (`OrderPlacement.checkout`):
  - bez oświadczenia odrzuca zamówienie ze sklepu kodem `AGE_CONFIRMATION_REQUIRED`, więc obejście strony nic nie da;
  - z oświadczeniem zapisuje `age_confirmed_at` i dodaje do historii zamówienia „Klient oświadczył, że ma ukończone 18 lat”;
  - zamówienia ręczne z panelu działają bez oświadczenia.
- Testy:
  - Backend: `OrdersIT` 10/10 — nowy test `adultsOnlyStoreRecordsTheCustomersAgeStatement`: bez oświadczenia odmowa, z oświadczeniem 201 i wpis w historii, zamówienie ręczne 201.
  - Silnik: 97/97; `template:check` OK.
  - Panel: tsc OK, 143/146; 3 znane błędy w `notifications-bell.spec.ts`.
  - Na żywo (Bawiloo, Playwright):
    - plansza przy 1440 i 390 px oraz odpowiedź „Nie”;
    - po „Tak” ciasteczko `18`, a po odświeżeniu planszy nie ma;
    - w zamówieniu wymagane pole oświadczenia;
    - zrzut karty w panelu;
    - sklep testowy przywrócony (weryfikacja wyłączona).

## „Sklep i zakupy”: czas wysyłki na stronie produktu (2026-12-19)

- Migracja `V70__store_dispatch_time.sql`:
  - `store_preferences.dispatch_days` — dni robocze do wysyłki: 0 (tego samego dnia), 1, 2, 3, 5, 7, 10, 14; `null` = nie pokazywać;
  - `dispatch_cutoff` — godzina graniczna `GG:MM`, domyślnie 14:00.
- Panel → Koszyk i zamówienie: nowa karta „Czas wysyłki”:
  - przełącznik „Pokazuj termin wysyłki przy produkcie”, lista „Wysyłamy” i godzina „Zamówienia złożone do godziny”;
  - podgląd na żywo „Gdyby klient zamawiał teraz, zobaczyłby: …” liczony tą samą funkcją co sklep;
  - strona główna „Sklep i zakupy” pokazuje ustawienie w podsumowaniu.
- Sklep: przy przycisku „Dodaj do koszyka” (wspólny snippet `shop-stock-note`, więc działa we wszystkich 6 szablonach) pojawia się linia z ikoną ciężarówki, np.:
  - „Zamów do 14:00, a wyślemy dziś.” (na zielono);
  - „Wyślemy w poniedziałek, 21 grudnia.” albo „Wyślemy najpóźniej jutro, 12 stycznia.”
  - Tylko przy dostępnych produktach; ukryta w czasie przerwy w zamówieniach.
- Liczenie (`libs/shared-models/src/dispatch.ts`, używane przez silnik i panel):
  - dni robocze według czasu polskiego (Europe/Warsaw);
  - bez weekendów i polskich świąt — stałych, Poniedziałku Wielkanocnego i Bożego Ciała (od daty Wielkanocy) oraz Wigilii od 2025 r.;
  - zamówienia po godzinie granicznej albo w dzień wolny liczą się od następnego dnia roboczego.
- Zmienna `shop.dispatch` (`text`, `today`, `date`, `cutoff`) jest dostępna w szablonach.
- Testy:
  - Backend: `OrdersIT` 9/9 — nowy test `storeTellsCustomersWhenOrdersShip`: zły czas daje `INVALID_DISPATCH_DAYS`, zła godzina daje `INVALID_DISPATCH_CUTOFF`, zapis trafia do API sklepu, wyłączenie przywraca 14:00.
  - Silnik: 97/97 — nowy test: dziś przed godziną, po godzinie z 6 stycznia, Wielkanoc, Boże Ciało, „najpóźniej”, wyłączone i przerwa; `template:check` OK.
  - Panel: tsc OK, 143/146; 3 znane błędy w `notifications-bell.spec.ts`.
  - Na żywo w sobotę 19 grudnia (Bawiloo): przy wysyłce tego samego dnia strona produktu pokazała „Wyślemy w poniedziałek, 21 grudnia.”; zrzuty przy 1440 i 390 px oraz zrzut karty w panelu.
  - Sklep testowy przywrócony do ustawień domyślnych.

## „Sklep i zakupy”: przerwa w przyjmowaniu zamówień — tryb urlopowy (2026-12-19)

- Migracja `V69__store_orders_pause.sql`: kolumny `store_preferences.orders_paused` (domyślnie `false`), `pause_message` (do 200 znaków) i `orders_resume_on` (data).
- Panel → Koszyk i zamówienie: nowa pierwsza karta „Przerwa w zamówieniach” (na urlop, inwentaryzację, przeprowadzkę):
  - przełącznik „Wstrzymaj przyjmowanie zamówień”;
  - własna wiadomość dla klientów (licznik znaków, do 200);
  - opcjonalna data „Wznów automatycznie od” (najwcześniej jutro, czas polski).
  - Strona główna „Sklep i zakupy” pokazuje „Przerwa, wznowienie dd.mm.rrrr”, „Przerwa” albo „Włączone”.
- Sklep w czasie przerwy:
  - zostaje otwarty — klienci przeglądają ofertę, koszyk i ulubione;
  - na górze każdej strony jest ciemny pasek z wiadomością sklepu i, jeśli ustawiono, „Zamówienia przyjmujemy znów od 26 grudnia.”;
  - przyciski prowadzące do `/zamowienie` są wyszarzone i nieklikalne, a samo `/zamowienie` przekierowuje do `/koszyk` (podgląd szablonu działa jak zwykle);
  - zmienna `shop.orders_pause` jest dostępna w szablonach.
- Backend: `OrderPlacement.checkout` odrzuca zamówienie ze sklepu kodem `ORDERS_PAUSED` z wiadomością sklepu, więc obejście strony nic nie da. Zamówienia ręczne z panelu nadal działają.
- Wznowienie jest automatyczne: od podanego dnia (kalendarz polski, Europe/Warsaw) pasek znika i zamówienia znów są przyjmowane, bez żadnego zadania w tle. Wyłączenie przerwy czyści datę.
- Walidacja: data musi być późniejsza niż dziś (`INVALID_RESUME_DATE`), wiadomość ma najwyżej 200 znaków (`INVALID_PAUSE_MESSAGE`).
- Testy:
  - Backend:
    - `OrdersIT` 8/8 — nowy test `storeCanPauseTakingOrders`: data z przeszłości daje 422, w przerwie zamówienie ze sklepu daje `ORDERS_PAUSED` z wiadomością sklepu, zamówienie ręczne daje 201, po wyłączeniu data jest czyszczona i zamówienie przechodzi;
    - `AccountsIT` 6/6.
  - Silnik: 96/96 — nowy test przerwy do dnia wznowienia według kalendarza polskiego; `template:check` OK.
  - Panel: tsc OK, 143/146; 3 znane błędy w `notifications-bell.spec.ts`.
  - Na żywo:
    - pasek przy 1440 i 390 px w szablonie Bawiloo, `/zamowienie` daje 302 do `/koszyk`;
    - sklep testowy przywrócony do stanu bez przerwy.

## „Sklep i zakupy”: automatyczna realizacja wysłanych zamówień (2026-12-19)

- Migracja `V68__store_auto_complete.sql`:
  - kolumna `store_preferences.auto_complete_days` (0 = wyłączona, 3, 7, 14, 21, 30);
  - indeks częściowy `orders_shipped_open_idx` dla wysłanych zamówień.
- Panel → Zwroty i opinie: nowa karta „Realizacja zamówień” z wyborem „Automatyczna realizacja”. Podpowiedź mówi, co się stanie. Strona główna „Sklep i zakupy” pokazuje to ustawienie w podsumowaniu.
- Zadanie `OrderJobs.completeShipped` (co godzinę, ShedLock):
  - zamyka wysłane zamówienia, od których wysyłki minęło tyle dni, ile ustawił sklep;
  - korzysta z `Orders.autoComplete`, które dopisuje w historii zamówienia „Status: zrealizowane (automatycznie, N dni po wysyłce)” i publikuje `OrderCompleted`.
- Dzięki temu od tego dnia liczy się termin zwrotu, a klient dostaje zaproszenie do opinii. Wcześniej działo się to tylko po ręcznym zakończeniu albo po doręczeniu zgłoszonym przez przewoźnika.
- Domyślnie wyłączone, więc dotychczasowe sklepy działają bez zmian.
- Testy:
  - Backend:
    - `OrdersIT` 7/7 — nowy test `shippedOrdersCompleteByThemselvesWhenTheStoreWantsIt`: wyłączone nic nie zmienia, niedozwolona wartość daje 422, przy 7 dniach zamówienie wysłane 8 dni temu się zamyka, a wysłane 2 dni temu nie;
    - `ReviewsIT` 3/3.
  - Panel: tsc OK, 143/146; 3 znane błędy w `notifications-bell.spec.ts`.
  - Na żywo: migracja V68 zastosowana; zrzut nowej karty przy 1440 px.

## „Sklep i zakupy”: konta klientów — opcjonalne, wymagane albo wyłączone (2026-12-19)

- Migracja `V67__store_customer_accounts.sql`: kolumna `store_preferences.customer_accounts` (`OPTIONAL` domyślnie, `REQUIRED`, `DISABLED`).
- Panel → Koszyk i zamówienie: nowa karta „Konta klientów” z listą „Konta w sklepie” i podpowiedzią dla każdej opcji. Strona główna „Sklep i zakupy” pokazuje wybraną opcję w podsumowaniu.
- **Wymagane**:
  - `/zamowienie` przekierowuje niezalogowanego klienta do logowania z powrotem do zamówienia (oprócz podglądu szablonu).
  - Backend (`OrderPlacement.checkout`) przyjmuje zamówienie ze sklepu tylko z ważną sesją klienta, i tylko na e-mail tego konta. W przeciwnym razie zwraca `ACCOUNT_REQUIRED` albo `ACCOUNT_EMAIL_MISMATCH`.
  - Sesję czyta nowa metoda SPI `CustomerAccountLookup.signedInEmail`.
  - Serwer sklepu przekazuje ciasteczko sesji klienta także do `/checkout`.
- **Wyłączone**:
  - Logowanie, rejestracja, potwierdzenie konta i reset hasła zwracają `403 ACCOUNTS_OFF`. Logowanie przez Google wraca na stronę główną.
  - Strony `/konto…` dają 404.
  - Linki do `/konto` z ustawień sekcji, stopek i menu (np. „Moje konto” w stopce) znikają przez `isOffUrl`, tak jak linki do wyłączonego bloga.
  - Szablony ukrywają ikonę konta w nagłówku, „Masz konto? Zaloguj się” w formularzu zamówienia i linki do konta w pomocy DISTRICT/AutoMoto (wszystkie 6 szablonów, globalne `shop.accounts_enabled` i `shop.accounts`).
  - Istniejące konta, adresy i zamówienia zostają w bazie. Po powrocie do „Opcjonalne” klienci logują się normalnie.
- Testy:
  - Backend:
    - `AccountsIT` 6/6 — nowy test `storeCanRequireOrSwitchOffCustomerAccounts`;
    - `OrdersIT` 6/6;
    - `StorefrontProtectionIT` 2/2.
  - Storefront: tsc OK, 95/95 (rozszerzony test `isOffUrl`), `template:check` OK.
  - Panel: tsc OK, 143/146; 3 znane błędy w `notifications-bell.spec.ts`.
  - Na żywo (Bawiloo):
    - „Opcjonalne”: 2 linki do konta, `/zamowienie` 200.
    - „Wymagane”: `/zamowienie` przekierowuje 302 na `/konto/logowanie?powrot=%2Fzamowienie`.
    - „Wyłączone”: 0 linków do konta, `/konto` i `/konto/logowanie` 404, zamówienie jako gość działa.

## „Sklep i zakupy”: więcej ustawień i opinie na stronie produktu (2026-12-19)

- Migracja `V66__store_preferences_more.sql` dodaje do `store_preferences` pięć kolumn z domyślnymi wartościami: `card_ratings`, `discount_field`, `marketing_consent`, `review_invite_days` (0/3/7/14/30) i `reviews_sort` (NEWEST/HIGHEST/LOWEST).
- Nowe ustawienia w panelu:
  - Katalog: „Gwiazdki z ocen” na kartach produktów.
  - Koszyk i zamówienie: „Kody rabatowe” i „Zgoda na newsletter”.
  - Zwroty i opinie: „Zaproszenie do opinii” (od razu albo po 3/7/14/30 dniach od zakończenia zamówienia) i „Kolejność opinii”.
  - Strona główna „Sklep i zakupy” pokazuje je w podsumowaniu.
- Opinie na stronie produktu. Wcześniej API opinii istniało, ale sklep ich nie wyświetlał. Teraz wszystkie 6 szablonów ma sekcję `#opinie` (snippet `_shared/snippets/shop-product-reviews.liquid`). Zawiera:
  - średnią i rozkład gwiazdek;
  - listę opinii z „Zakup potwierdzony” i odpowiedzią sklepu;
  - stronicowanie `?opinie=N`;
  - pusty stan.
- JSON-LD produktu dostaje `aggregateRating`, gdy są opinie. Usunięto stare zaślepki „Opinie klientów” w automoto, district i velmira.
- Gwiazdki na kartach: `PublicCatalog` dolicza średnią i liczbę zatwierdzonych opinii (`rating`, `reviewCount`). Robi to tylko przy włączonych opiniach i włączonym ustawieniu. Wyświetla je snippet `shop-card-rating` we wszystkich `product-card.liquid`.
- Kody rabatowe wyłączone:
  - pole kodu znika z koszyka i checkoutu;
  - `applyCode` zwraca `DISCOUNT_CODES_OFF`;
  - wcześniej dodany kod (także z odzyskiwania koszyka) przestaje się liczyć.
- Zgoda na newsletter wyłączona: checkbox znika z checkoutu, a zamówienie ze sklepu nie zapisuje zgody.
- Opóźnione zaproszenia:
  - przy opóźnieniu > 0 zdarzenie `OrderCompleted` nie wysyła maila;
  - zadanie `ReviewMailer.inviteDue` (co godzinę, ShedLock) wysyła zaproszenia do zamówień zakończonych od N do N+7 dni temu, jeszcze nie zaproszonych.
- Kontrakt szablonów: nowe wpisy `card-rating` i `product-reviews`; zregenerowano `TEMPLATE_CONTRACT.md` i `TEMPLATE_REPORT.md`.
- Testy:
  - Backend:
    - `ReviewsIT` 3/3 — nowy test opóźnienia, sortowania i gwiazdek;
    - `DiscountCodesIT` 1/1 — kody wyłączone;
    - `OrdersIT` 6/6;
    - `StorefrontIT` 4/4.
  - Storefront: tsc OK, 95/95 (nowy test `toReviews` i gwiazdek na karcie), `template:check` OK.
  - Panel: tsc OK, 143/146; 3 znane błędy w `notifications-bell.spec.ts`.

## „Sklep i zakupy”: jednolity wygląd podstron (2026-12-19)

- Katalog, Koszyk i zamówienie oraz Zwroty i opinie mają teraz ten sam układ co strona główna „Sklep i zakupy”: jedna kolumna (`max-w-3xl`), karta na grupę (tytuł i opis w nagłówku karty), w każdym wierszu opis po lewej i kontrolka po prawej (na telefonie pod spodem).
- Wybory jednokrotne są zwykłą listą `sv-select` z opisami opcji: sortowanie, liczba produktów na stronie, wyprzedane produkty, etykieta promocji, czas „Nowości”, pole telefonu, termin zwrotu (z „Własnym terminem…” 14–365 dni) i publikowanie opinii. Usunięto kafelki, przełączniki segmentowe, boczne podglądy (karta produktu, pola formularza) i pomarańczową ramkę ostrzeżenia. Ostrzeżenie o ukrytym telefonie jest teraz podpowiedzią w wierszu.
- Nowe wspólne komponenty w `commerce-ui.ts`: `sv-settings-card` i `sv-field-row`. Usunięto `sv-segmented`, `COMMERCE_STYLES` i nieużywany `catalog/sold-out-setting.ts`.
- `sv-switch-row` bez dodatkowych opcji nie zostawia już pustego odstępu.
- Logika zapisu bez zmian.
- Testy:
  - tsc OK.
  - Panel 143/146; 3 znane błędy w `notifications-bell.spec.ts`, niezwiązane z tą zmianą.
  - Na żywo: wybór z listy włącza pasek zapisu; „Własny termin…” pokazuje pole liczby; brak podwójnego przewijania (870/870); zrzuty przy 1440 i 390 px.

## Ikona sklepu (favicon) i poprawki „Sklep i zakupy” (2026-12-19)

- **Ikona sklepu:** nowa sekcja w Ustawienia → Ogólne. Wgrywasz kwadratowy PNG lub JPEG (najlepiej 512 × 512 px), widzisz podgląd karty przeglądarki z nazwą sklepu, możesz zmienić albo usunąć ikonę. Zapis jest od razu. Obraz trafia do biblioteki obrazów sklepu. Panel ostrzega, gdy obraz nie jest kwadratowy.
  - Backend: V65 `store_favicons` (z RLS), serwis `StoreFavicon`, `GET/PUT /api/v1/tenants/{t}/theme/favicon` (`THEMES_WRITE`). Działa tylko obraz z biblioteki tego sklepu (`IMAGE_NOT_FOUND`). Gdy obraz zostanie usunięty z biblioteki, ikona po prostu znika.
  - `PublicStore.favicon` (adresy wariantów). Silnik dodaje `<link rel="icon">` i `apple-touch-icon` w `<head>` każdego szablonu.
  - Test: `ThemeIT.theStoreSetsItsBrowserIconFromItsOwnImages`.
- **Sklep i zakupy — strona główna:** zamiast trzech kolumn kart jest prosty układ jedna pod drugą: tytuł grupy, opis, przycisk „Edytuj” i wiersze z aktualnymi ustawieniami.
- **Pasek „Niezapisane zmiany”:** większy odstęp od góry; pasek i jego przyciski są w pełni zaokrąglone, jak przyciski panelu.
- **Podwójny pasek przewijania** na stronach Katalog i Zwroty i opinie: ukryte pola wyboru w kafelkach nie miały pozycjonowanego rodzica i wydłużały całą stronę. Poprawione (`relative` na kafelkach).

Testy: ThemeIT 4/4, sklep 94/94, panel 143/146 (3 znane, wcześniejsze błędy w `notifications-bell.spec.ts`). Sprawdzone na żywo: wgranie ikony w panelu, `<link rel="icon">` w sklepie, plik ikony serwowany jako PNG, strony „Sklep i zakupy” bez drugiego paska przewijania.

## Sklep i zakupy — etap 3: sklep (2026-12-19)

Ustawienia z panelu (Ustawienia → Sklep i zakupy) działają teraz w sklepie, we wszystkich 6 szablonach.

- **Lista produktów:** domyślna kolejność i liczba produktów na stronie (12/24/36/48) brane z ustawień. Lista „Sortuj” pokazuje faktyczną kolejność; usunięto zdublowaną opcję „Polecane” i dodano „Najnowsze” i „Najpopularniejsze”. Chip „Sortowanie aktywne” pokazuje się tylko po wyborze klienta (`catalog.sort`, nowe `catalog.default_sort`).
- **Etykiety na kartach:** nowy wspólny fragment `shop-card-badges` (Nowość, promocja, Ostatnie sztuki). Silnik wstawia go do karty każdego szablonu, tak jak „Wyprzedane”. Promocja wg ustawienia: −X%, −X zł, „Promocja” albo brak (`shop-sale-label`, użyte też w kartach Velmiry, District i AutoMoto). District celowo ukrywa etykietę promocji na liście, więc stos etykiet zajmuje tam jej miejsce.
- **Strona produktu:** nowy fragment `shop-stock-note` w formularzu „Do koszyka” we wszystkich szablonach. Pokazuje „Ostatnie sztuki” (z liczbą sztuk, gdy sklep ją pokazuje) dla produktów bez wariantów, z przyciskami wariantów i z listą wariantów (District, AutoMoto). Skrypt sklepu śledzi wybrany wariant.
- **Koszyk:** gdy brakuje do minimalnej wartości zamówienia, koszyk i panel koszyka podają kwotę („Do minimalnej wartości zamówienia brakuje 32,01 zł…”). Pole ilości ma limit sztuk sklepu.
- **Checkout:** telefon wymagany, opcjonalny albo ukryty. Faktura na firmę i uwagi można wyłączyć (cała sekcja znika, gdy obie są wyłączone).
- **Numery zamówień:** prefiks sklepu (np. BW-1023) na koncie klienta, w szczegółach zamówienia, w zwrotach, w opiniach i na stronie potwierdzenia.
- **Zwroty i opinie:** okres zwrotu z ustawień na koncie klienta. Gdy opinie są wyłączone, zakładka „Do oceny” znika, także pod bezpośrednim adresem `?zakladka=opinie`.
- Kontrakt silnika: nowe części „Etykiety na karcie” i „Ostatnie sztuki na stronie produktu”, plus pola `shop.*` (sale_badge, show_stock_count, min_order, max_quantity, phone_field, company_field, note_field, order_prefix, return_days, reviews_enabled).

Testy: storefront 94/94, `template:check` bez braków, `tsc` OK. Sprawdzone na żywym sklepie testowym (Bawiloo, Velmira, District, Nordivo, Lullora, AutoMoto): etykiety na liście, „Ostatnie sztuki” na produkcie, kwota brakująca do minimum w koszyku, ukryty telefon w checkout, sortowanie zgodne z ustawieniem.

## Sklep i zakupy — etap 2: panel (2026-12-19)
- Nowa pozycja w Ustawieniach: **Sklep i zakupy** — strona główna z trzema kartami (Katalog, Koszyk i zamówienie, Zwroty i opinie), każda z podsumowaniem aktualnych ustawień, oraz „Powiązane ustawienia” (Płatności, Wysyłka, Kody rabatowe, Magazyn).
- Podstrony z paskiem „Niezapisane zmiany” i ochroną przed wyjściem bez zapisu:
  - **Katalog**: domyślne sortowanie (5 opcji), produktów na stronie, wyprzedane (karty z podglądem — przeniesione z „Ogólne”), etykiety „Nowość” / „Ostatnie sztuki” / styl promocji z podglądem karty produktu na żywo.
  - **Koszyk i zamówienie**: minimalna wartość zamówienia, limit sztuk, telefon (wymagany/opcjonalny/ukryty, z ostrzeżeniem o SMS-ach przewoźników), pola firmy i uwag, podgląd pól formularza, prefiks i następny numer zamówienia z podglądem tematu e-maila.
  - **Zwroty i opinie**: termin zwrotu (14/30/60/100 dni lub własny 14–365), opinie wł./wył., zasady publikacji (ręcznie / od 4★ / tylko 5★ / wszystkie), link do moderacji.
- Przycisk „Wyprzedane w sklepie” w Magazynie prowadzi do podstrony Katalog; sekcja zniknęła z „Ogólne”.
- api-client: `PreferencesApi` (preferencje i numeracja); usunięte `catalogDisplay`.
- Sprawdzone: build, zrzuty 1440/390, zapis z podstron (komunikaty „Zapisano…”). Testy panelu: 143/146 — 3 znane wcześniej błędy `notifications-bell.spec.ts`.

## Sklep i zakupy — etap 1: backend ustawień sprzedaży (2026-12-19)
- Migracja V64: tabela `store_preferences` (RLS) zastępuje `catalog_display_settings` (wartość „wyprzedane” przeniesiona).
- `StorePreferences` + API `/preferences` (GET, PUT `/catalog`, `/checkout`, `/aftersale`) z walidacją i wpisem w historii zmian.
- Lista produktów: domyślne sortowanie sklepu (w tym „Najpopularniejsze” — sprzedaż z 90 dni), liczba produktów na stronie (12/24/36/48), etykieta „Nowość” (N dni od publikacji), próg „Ostatnie sztuki”, opcjonalnie dokładna liczba sztuk, styl etykiety promocji.
- Koszyk i zamówienie: minimalna wartość zamówienia (koszyk podaje brakującą kwotę, checkout odrzuca `MIN_ORDER`), limit sztuk jednego produktu (`QUANTITY_LIMIT`), telefon wymagany/opcjonalny/ukryty, pola firmy i uwag wł./wył., prefiks numeru zamówienia (w e-mailach, np. „SK-5000”).
- Numeracja: `/order-numbering` — ustawienie następnego numeru (tylko w górę, `NUMBER_TOO_LOW`).
- Zwroty i opinie: termin zwrotu 14–365 dni (nigdy poniżej ustawowych 14), opinie wł./wył. (`REVIEWS_OFF`), automatyczna publikacja od N gwiazdek.
- Testy: zaktualizowany `StorefrontIT`, nowe `OrdersIT.storeShoppingPreferencesShapeCartCheckoutAndNumbering`, `ReviewsIT.storeCanAutoPublishHighRatingsOrSwitchReviewsOff` — przechodzą. Pełne `verify`: jedyny błąd to znany wcześniej `CustomersIT.createEditConsentAndTags`.
- Panel i szablony sklepu: w kolejnych etapach.

## Ustawienie „Wyprzedane produkty” przeniesione do Ustawień sklepu

- Magazyn zaczyna się od razu od listy stanów (na telefonie wcześniej najpierw były trzy duże karty ustawienia). W nagłówku Magazynu jest przycisk „Wyprzedane w sklepie”, który prowadzi do ustawienia.
- Karty z podglądem wydzielone do `features/catalog/sold-out-setting.ts` (`sv-sold-out-setting`) i wstawione w Ustawienia → Ogólne jako sekcja „Wyprzedane produkty” (`#s-soldout`). Zapis jak wcześniej: od razu po wyborze, z uprawnieniem PRODUCTS_WRITE.
- `settings.page.ts` przewija do sekcji wskazanej w adresie (`#…`), bo router nie ma włączonego przewijania do kotwic.

## Magazyn: nowy wygląd wyboru „Wyprzedane produkty w sklepie”

- `inventory.page.ts`: trzy opcje (Pokazuj normalnie / Na końcu listy / Ukryj) to teraz karty z miniaturą siatki produktów. Pokazuje ona, gdzie trafia wyprzedany produkt: na swoim miejscu z etykietą, na końcu albo puste miejsce.
- Własny wskaźnik wyboru (kółko z ptaszkiem), wyróżnienie zaznaczonej karty, pierścień fokusu z klawiatury (radio jest ukryte wizualnie, ale dostępne), napis „Zapisywanie…” w trakcie zapisu.
- Na telefonie karty są jedna pod drugą z niższymi miniaturami. Zachowanie i API bez zmian.
- Testy panelu: 143/146. Trzy niezaliczone to wcześniejsze, nieaktualne testy `notifications-bell.spec.ts` (dzwonek jest teraz linkiem) — niezwiązane z tą zmianą.

## Baner zgody na cookies w stylu każdego szablonu (silnik v3, etap 5) (2026-12-15)

- Treść, cel zgód i zachowanie bez zmian i wspólne dla wszystkich sklepów (RODO): nic z Google ani Meta nie ładuje się przed wyborem, „Odrzuć wszystkie” i „Akceptuję wszystkie” mają tę samą wagę, „Ustawienia” pokazują przełączniki celów, zgoda w ciasteczku na 180 dni, przycisk „Cookies” w rogu pozwala ją zmienić.
- Silnik nie wstrzykuje już CSS z JS. Nowe znaczniki `.shop-consent__*` (ikona ciasteczka, przełączniki `role="switch"`, przycisk „Cookies” z ikoną). Okno nie podświetla żadnego wyboru na start (fokus na samym oknie).
- Wygląd: bazowy w `_shared/shared.css` z tokenów palety (`--c-page`, `--c-text`, `--c-primary`…), plus własny w każdym `styles.css`: Velmira kremowa karta, Bawiloo karta w złotej ramce z Fredoką, Lullora miętowa karta, Nordivo pasek na całą szerokość w stylu redakcyjnym, AutoMoto granatowy nagłówek i pomarańczowe przyciski, DISTRICT czarny panel z wersalikami. Na telefonie pełna szerokość, w Nordivo i DISTRICT przyciski jeden pod drugim.
- `window.Shop.consent.get()` / `.open()` (kontrakt wymieniał tę akcję, a jej nie było). Kontrakt i `TEMPLATE_ARCHITECTURE.md` zaktualizowane.
- Strona 404 w AutoMoto i DISTRICT bez zdjęcia produktu.
- Testy: storefront 94/94, `template:check` bez braków. Zrzuty 6 szablonów × (baner, ustawienia, po wyborze) × 1440/390 na stronie demo z podstawionym testowym identyfikatorem GA4/Pixela (skrypty Google/Meta zablokowane w teście): „Odrzuć” zapisuje `1.00`, `Shop.consent.get()` zwraca wybór, `Shop.consent.open()` otwiera baner, bez przewijania w poziomie i błędów JS.

## Ikony w pustych stanach i nowe strony 404 (2026-12-15)

- Bawiloo, Nordivo i DISTRICT: `snippets/empty.liquid` dostał ikonę (koszyk, serce, paczka, lupa, zwrot, gwiazdka, strona) i opcjonalne `title`/`note`, każdy w stylu szablonu: Bawiloo złoty krąg i Fredoka, Nordivo cienka ikona w kwadracie z linkiem „↗”, DISTRICT czarny kwadrat i wersaliki. Ikony podane w koszyku, ulubionych, braku wyników i zamówieniach w koncie. Lullora: zamówienia w koncie z ikoną dostawy zamiast koszyka.
- Strona 404 od nowa w Bawiloo (4🔍4 w złotym kole), Nordivo (duże redakcyjne 404 z akcentem, kreskowa wyszukiwarka) i Lullora (404 z sercem w miętowym panelu): tytuł i tekst z ustawień sekcji, wyszukiwarka do `/szukaj`, linki do produktów i strony głównej. AutoMoto i DISTRICT: 404 bez zdjęcia produktu (jeden panel: 404, tytuł, tekst, wyszukiwarka w jednym wierszu, przyciski). Żaden szablon nie pokazuje produktów na stronie 404.
- DISTRICT: pasek kategorii nad katalogiem na telefonie nie ściska już linków na siebie (przewija się w poziomie).
- Testy: storefront 94/94, `template:check` bez braków. Zrzuty 6 szablonów × koszyk, ulubione, brak wyników, 404 × 1440/390: bez przewijania w poziomie i błędów JS, 404 zwraca status 404.

## Silnik v3, etap 2: panel koszyka i ulubionych rysuje szablon (2026-12-15)

- Nowa sekcja układu `sections/cart-drawer.liquid` w każdym szablonie (Velmira, Bawiloo, Lullora, Nordivo, AutoMoto, DISTRICT) i wersja ogólna w `_shared`. Szablon rysuje cały panel: tło, okno, nagłówek, pasek darmowej dostawy, pozycje, podsumowanie i przyciski. Silnik tylko wstawia ją do strony, otwiera, zamyka, przenosi fokus i odświeża po zmianie koszyka lub ulubionych.
- Usunięto powłokę panelu budowaną w `shop.js` i snippety `shop-drawer.liquid`. Wymagane znaczniki: `data-shop-drawer-root`, `data-shop-drawer`, `data-shop-drawer-close`, `id="shop-drawer-title"`. Kontrakt (etap 2) sprawdza je w pliku i oznacza panel bez nich jako „częściowo”.
- `cart-drawer` to część układu: nie trafia do dokumentu strony, edytor jej nie proponuje (silnik i backend `TemplatePackages`).
- Pięć szablonów dostało własny projekt panelu w swoim stylu; DISTRICT zachował swój ciemny panel.
- Testy: storefront 94/94 (nowy test renderu panelu z pozycjami dla 6 szablonów), backend `TemplatePackagesTest` 3/3, `ThemeRegistryTest` 1/1, `template:check` bez braków. Zrzuty 1440/390 panelu ulubionych, pustego koszyka i koszyka z pozycjami: bez przewijania w poziomie i błędów JS.

## Silnik v3, etap 1: kontrakt szablonu, raport braków, `window.Shop`

Plan z `docs/TEMPLATE_ARCHITECTURE.md` zaakceptowany: szablon rysuje całą witrynę (warstwa A), checkout + konto to ekrany platformy (B), baner zgody – platforma w barwach szablonu (C). Etap 1 nie zmienia wyglądu sklepów.

- `engine/contract.ts`: kontrakt jako dane – 24 elementy (karta produktu, siatka, Omnibus, puste stany, formularz kontaktu, panel koszyka i ulubionych, FAQ, kody rabatowe, premiery, blog…) z plikami, danymi Liquid, akcjami `data-shop-*`, stanami do zaprojektowania i etapem, od którego są wymagane. `checkContract` rozróżnia: własny plik szablonu / częściowy (stara nazwa) / wspólny z `_shared` / rysowany przez silnik / brak.
- `TemplatePackage.own`: sekcje i snippety, które szablon ma sam (przed uzupełnieniem z `_shared`).
- `npm run template:check [-- --stage=N] [-- --write]`: raport dla wszystkich szablonów; kod wyjścia 1, gdy brakuje elementu wymaganego na danym etapie. `--write` zapisuje `docs/TEMPLATE_REPORT.md` i `docs/TEMPLATE_CONTRACT.md` (dokumentacja generowana z kontraktu; test pilnuje zgodności).
- Stan: każdy szablon ma 12–13 z 24 elementów; panel koszyka rysuje silnik wszędzie poza DISTRICT (częściowo, stara nazwa `shop-drawer`). Etap 1: zero braków.
- `runtime/shop.js`: publiczne, zamrożone API `window.Shop` (wersja 1: `cart.get/add/set`, `favorites.list/has`, `drawer.open/close`, `toast`, `refreshSections`, `on`) i zdarzenia na `document`: `shop:cart:updated`, `shop:favorites:updated`, `shop:drawer:open/close`, `shop:toast` (anulowalne – szablon może pokazać własny komunikat). `window.Shopivo` zostaje jako alias.

Testy: storefront 90/90 (nowy `contract.spec.ts`: kontrakt, 6 szablonów, statusy, raport, zgodność dokumentacji). Na żywo (Nordivo, Playwright): `Shop.version` 1, obiekt zamrożony, zdarzenia toast/ulubione/panel dochodzą, `preventDefault` na `shop:toast` blokuje wbudowany komunikat, bez błędów JS.

## Strona /kontakt w sklepie: prostszy, typograficzny wygląd (2026-12-15)

- Zamiast kart z ikonami w kółkach, etykiet wielkimi literami i szarej karty godzin: grupy „E-mail i telefon” / „Godziny obsługi klienta” / „Dane firmy” oddzielone cienką linią, adresy i numery większym krojem nagłówków szablonu (podkreślenie po najechaniu), godziny jako zwykła tabela, czas odpowiedzi i uwagi zwykłym tekstem. Nagłówek grupy dopasowuje się do danych (tylko e-mail → „E-mail”).
- Tytuł formularza w kontakcie ma umiarkowaną wielkość we wszystkich szablonach; na telefonie formularz oddzielony linią od danych.
- Zrzuty 6 szablonów (1440 i 390 px) bez poziomego przewijania; testy silnika 78/78.

## Menu sklepu i Przekierowania: podgląd, ostrzeżenia o martwych linkach, wyszukiwanie (2026-12-15)

- **Menu sklepu** przebudowane: przy menu domyślnym widać, które kategorie są teraz w nagłówku, i przycisk „Edytuj to menu” (kopiuje je do listy). Pozycje mają ikonę i rodzaj (kategoria, strona, strona wbudowana…), przeciąganie myszą oraz strzałki, licznik „N z 12”. Dodawanie jednym kliknięciem (Wszystkie produkty, Promocje, Kontakt, FAQ, Blog) albo z listy. Zapis aktywny tylko przy zmianach, „Odrzuć zmiany”.
- **Ostrzeżenia przy pozycjach**: nieopublikowana lub nieistniejąca strona, ukryta lub nieistniejąca kategoria (link → „nie znaleziono”), wyłączony blog, FAQ bez widocznych pytań (sklep ukrywa pozycję). Podgląd nagłówka (komputer i telefon) pokazuje tylko pozycje, które sklep naprawdę wyświetli.
- Zapisana pusta lista = menu domyślne, tak jak w sklepie (wcześniej panel pokazywał wtedy „Menu jest puste”, a sklep kategorie).
- **Usunięty martwy przełącznik** „Pokaż link w stopce sklepu” w edytorze strony: stopki szablonów nie czytały tego ustawienia (kolumny stopki ustawia się w edytorze wyglądu). Zamiast niego karta „Wyświetlanie” prowadzi do Menu sklepu i do edytora wyglądu, a zakładka Menu ma kartę „Stopka” z wyjaśnieniem (dokumenty prawne trafiają do stopki same).
- **Przekierowania**: podpowiedzi przy polach, wyszukiwanie po adresie, filtr Wszystkie / Dodane ręcznie / Automatyczne z licznikami, data dodania, poprawiony układ wiersza na telefonie.
- Blog, FAQ, SEO i Google: przejrzane na 1440 i 390 px (bez poziomego przewijania), bez zmian.
- Testy: panel 146/146, build OK; sprawdzone na żywo (zapis menu, ostrzeżenie o szkicu strony, przywrócenie domyślnego, dodanie/wyszukanie przekierowań, błąd adresu bez „/”).

## Strony: galeria wzorów, pola do uzupełnienia, blokada publikacji, strony wbudowane (2026-12-15)

- **Galeria „Wzory stron”** (przycisk „Dodaj ze wzoru”): 10 wzorów z treścią — O nas, Nasze wartości, Jak złożyć zamówienie, Odbiór osobisty, Bezpieczne zakupy, Zasady publikowania opinii, Dla firm, Tabela rozmiarów, Pielęgnacja produktów, Deklaracja dostępności. Podgląd z zaznaczonymi polami, informacja „masz już”, utworzenie szkicu i przejście do edytora. Wzory zawierają tylko zdania prawdziwe dla każdego sklepu w Sklepo; dane sklepu oznaczone są `[Uzupełnij: …]`. Usunięty wzór „Najczęstsze pytania” (FAQ to osobny moduł), brak wzoru Kontakt (moduł) i duplikatów dokumentów prawnych.
- **Pola do uzupełnienia**: w edytorze treści fragmenty `[Uzupełnij: …]` są podświetlone na żółto; panel „Do uzupełnienia: N pól” z numerowanymi przyciskami — kliknięcie zaznacza pole w treści. Uzupełnione pole przestaje być liczone.
- **Blokada publikacji**: backend (`Content.publish`) odrzuca publikację strony z polami `[Uzupełnij…]` (kod `PLACEHOLDERS_LEFT`, lista brakujących pól). Szkic można zapisać.
- **Informacja o prawniku**: dokumenty prawne i wzory prawne pokazują ostrzeżenie „Wzór dokumentu, nie porada prawna — daj do sprawdzenia prawnikowi”; pozostałe strony — uwagę, by nie publikować obietnic, których sklep nie spełnia.
- **Strony wbudowane**: na dole zakładki Strony karty Kontakt / FAQ / Blog ze statusem i skrótem, z linkiem do ich edytorów.
- Testy: `PagePlaceholdersIT` (nowy), `ContentIT` zaktualizowany, panel 146/146, pełne IT backendu 139/139 (BUILD SUCCESS). Sprawdzone na żywo (1440 i 390 px): galeria, utworzenie szkicu, skok do pola, komunikat blokady.

## Kontakt jako moduł: kilka e-maili i telefonów, godziny obsługi klienta, formularz wł./wył. (2026-12-15)

- **Backend:** migracja `V62__contact_page.sql` (tabela `contact_settings` z RLS), serwis `ContactPage`. Panel: `GET/PUT /api/v1/tenants/{t}/contact-settings` (STORE_READ / CONTENT_WRITE). Sklep: `GET /api/v1/storefront/contact`. Podgląd szablonu: `/storefront/demo/{code}/contact` z adresem `sklep@example.com` (domena zarezerwowana na przykłady).
- **Walidacja:** co najmniej jeden e-mail, bo ustawa o prawach konsumenta (art. 12) wymaga go od sklepu. Telefon ma co najmniej 6 cyfr. Najwyżej 10 kontaktów, duplikaty są pomijane. Godziny podaje się dla wszystkich 7 dni albo wcale, „od” musi być przed „do”. Każda zmiana trafia do audytu (`content.contact.updated`).
- **Przed pierwszym zapisem** strona korzysta z e-maila zamówień i telefonu z ustawień sklepu, więc nigdy nie jest pusta. Nie wymyślamy żadnych danych.
- **Panel → Strony i blog → Kontakt** (nowa zakładka i pozycja w menu):
  - tytuł i wstęp;
  - lista e-maili i telefonów, każdy z opisem (np. „Zwroty i reklamacje”) i dopiskiem;
  - godziny dla każdego dnia (przełącznik, „ustaw poniedziałek na cały tydzień roboczy”), czas odpowiedzi, uwagi do godzin;
  - przełączniki „Formularz kontaktowy” i „Nazwa i adres firmy” (adres pochodzi z danych firmy);
  - podgląd na żywo obok formularza;
  - pasek zapisu z „Odrzuć”; błąd przy konkretnym polu (np. zły numer).
- **Sklep `/kontakt`:**
  - wspólny fragment `_shared/snippets/shop-contact-page.liquid` + style w `shared.css` na zmiennych `--shop-*`;
  - użyty we wszystkich 6 szablonach: karty kontaktów (`mailto:`/`tel:`), godziny pogrupowane („Pon–Pt 9:00–17:00”), czas odpowiedzi, dane firmy;
  - obok formularz szablonu, tylko gdy włączony; treść strony CMS „kontakt”, jeśli istnieje, pokazuje się pod danymi;
  - `/strona/kontakt` przekierowuje na `/kontakt`;
  - dane strukturalne `ContactPage` z `contactPoint` i `hoursAvailable`.
- **Testy:**
  - backend `ContactPageIT`: 1/1 (oraz FaqIT, ContentIT, ContactIT zielone);
  - sklep: 78/78 (2 nowe: kontakt w 6 szablonach, formularz wł./wył.);
  - panel: 146/146, build OK.
- **Sprawdzone na żywo:**
  - zrzuty `/kontakt` w 6 szablonach na 1440 i 390, bez poziomego przewijania; poprawione niewidoczne pola formularza w DISTRICT/AutoMoto;
  - panel: zapis, błąd numeru przy polu, „Odrzuć”.

## Plan: architektura szablonów v3 (2026-12-15)

- `docs/TEMPLATE_ARCHITECTURE.md`: diagnoza (silnik sam rysuje część wyglądu witryny, więc każdy szablon trzeba łatać ręcznie) i plan do akceptacji. Trzy warstwy: witryna w całości szablonu, wspólny checkout premium w barwach sklepu, nakładki prawne stylowane tokenami. Do tego kontrakt szablonu, test kontraktu, próg jakości i etapy. Bez zmian w kodzie.

## FAQ i „SEO i Google” w panelu; Twój sklep oddzielony od podglądu szablonów (2026-12-14)

- **Strony i blog → FAQ** (`features/content/faq-manager.ts`, trasa `/sklep/:id/faq`):
  - przełącznik „FAQ w sklepie” (jak blog), tytuł strony i krótki wstęp;
  - pytania pogrupowane według tematu, kolejność strzałkami (`PUT /faq/order`), przełącznik „Widoczne” w każdym wierszu, edycja i usuwanie;
  - „Dodaj pytanie”: temat z podpowiedziami (datalist), pytanie, odpowiedź;
  - „Gotowe pytania”: 16 propozycji z backendu, z zaznaczaniem pojedynczo lub wszystkich nowych; pytania już dodane są wyszarzone;
  - link „Zobacz FAQ w sklepie” po publikacji. W edytorze menu doszedł link „FAQ” (`/faq`).
- **Strony i blog → SEO i Google** (`features/content/seo-google.ts`, trasa `/sklep/:id/seo`):
  - adresy `sitemap.xml` i `robots.txt` do skopiowania;
  - Search Console w 3 krokach (prefiks URL z adresem sklepu do skopiowania, tag albo plik, „Zweryfikuj” i mapa witryn);
  - pole na tag HTML (cały `<meta>` albo sam kod);
  - wybór pobranego pliku `google….html`: panel sprawdza nazwę i czy zawartość pasuje, zapisuje tylko nazwę;
  - kod Bing (`msvalidate.01`), błędy walidacji z backendu przy polach.
- `ContentApi`: metody FAQ i SEO.
- **Podgląd szablonu nie przejmuje już Twojego sklepu:**
  - Wcześniej panel uruchamiał demo szablonu pod adresem sklepu (`?szablon=`). Ciasteczko `shopivo_template_demo` zostawało na tym adresie, więc Twój sklep dalej pokazywał przykładowe produkty jako „Podgląd szablonu”.
  - Teraz silnik (`templateEngine(api, { demoHost })`) zapamiętuje szablon tylko na `demo.<domena platformy>`. Na adresie sklepu `?szablon=` dotyczy jednej strony, a stare ciasteczko jest ignorowane i usuwane.
  - Panel pokazuje demo z adresu `demo.…`. Przy obecnym szablonie jest osobny przycisk „Mój sklep”.
  - W ramce z innej domeny przeglądarka nie wysyła ciasteczka. Dlatego adres demo przenosi szablon w linku (z `Referer` tej samej strony demo), a `frame-ancestors` pozwala osadzać każdą stronę demo w panelu.
- Testy:
  - silnik: 2 nowe (sklep nie zostaje w podglądzie; adres demo pamięta szablon), storefront 76/76;
  - panel: 146/146, build OK;
  - na żywo (Playwright): dodanie 16 gotowych pytań, zapis tagu Google i pliku, telefon bez przewijania w bok; klik w ramce podglądu przechodzi na `/produkty?szablon=DISTRICTSTUDIO`.

## Panel: ilustracje w pustych stanach Wiadomości (2026-12-14)

- Nowa scena `messages` w `libs/shared-ui/src/lib/illustration.ts` (lista rozmów, dymek odpowiedzi, koperta) w palecie panelu, z wariantami `messages-unread`, `messages-answered` i `messages-archived` (wyszarzona).
- `messages.page.ts`: każdy filtr listy ma własną ilustrację zamiast małej, szarej ikonki. Panel „Wybierz wiadomość” pokazuje tę samą scenę; wariant zależy od liczników: nieprzeczytane albo „Wszystkie mają odpowiedź”.
- Testy: `ng test merchant-dashboard` 146/146, build panelu OK. Ilustracja sprawdzona na zrzucie.

## FAQ jako moduł sklepu, weryfikacja Google Search Console i Bing — etap 1 (2026-12-14)

- **Backend.** Migracja V61 dodaje tabele `faq_settings`, `faq_items` i `seo_settings` z RLS. Usługa `Faq`: ustawienia (bez wiersza = włączone), pytania (dodaj, zmień, usuń, kolejność) oraz 16 gotowych pytań w 5 tematach. Gotowe pytania opisują działanie platformy (zakup bez konta, status zamówienia, 14 dni na odstąpienie) i odsyłają do regulaminu — bez wymyślonych cen i terminów. Usługa `SeoSettings` przyjmuje cały tag `<meta>` albo samą wartość (Google, Bing) i plik `googleXXXX.html` po nazwie albo po treści.
- **API.**
  - Panel: `/faq-settings`, `/faq`, `/faq/order`, `/faq/suggestions` (zapis wymaga CONTENT_WRITE) oraz `/seo-settings` (zapis wymaga SEO_WRITE).
  - Sklep: `/faq` (404, gdy FAQ jest wyłączone albo nie ma widocznych pytań) i `/verification/googleXXXX.html`.
  - `PublicStore` ma pola `faq` i `verification`. Tagi weryfikacyjne są tylko w opublikowanym sklepie, nie w podglądzie.
  - Mapa strony zawiera `/faq`. `robots.txt` blokuje też `/konto` i `/ulubione`.
  - Podgląd szablonu pokazuje gotowe pytania jako przykładowe FAQ.
- **Silnik.**
  - Nowy typ strony `faq`. Szablon bez własnej strony FAQ dostaje wspólną sekcję `_shared/sections/main-faq.liquid` (wyszukiwarka, tematy z licznikami, numerowane grupy, rozwijane odpowiedzi, „Rozwiń wszystkie”, odnośnik do kontaktu) w kolorach i fontach szablonu.
  - DISTRICT i AutoMoto mają własną sekcję `main-faq` w ich układzie centrum pomocy.
  - Strona FAQ ma dane strukturalne FAQPage i opis meta.
  - Linki `/faq` znikają, gdy FAQ nie ma (tak jak przy wyłączonym blogu). Linki `/strona/faq` prowadzą do `/faq`.
  - Serwer sklepu udostępnia plik `googleXXXX.html`.
- **Testy:** `FaqIT` 2/2; ThemeIT, StorefrontIT, TemplateDocsIT, BlogIT, TemplatePackagesTest i ThemeRegistryTest przechodzą; storefront 74/74.
- **Do zrobienia:** strony w panelu (FAQ w „Strony i blog”, ustawienia „SEO i Google”).

## Panel koszyka i ulubionych w stylu DISTRICT (2026-12-14)

- DISTRICT ma własny snippet `shop-drawer`: ciemny, półprzezroczysty panel pod nagłówkiem, w stylu menu „Informacje” (`.district-info-panel`).
- Nagłówek panelu ma postać „ULUBIONE / 2” albo „KOSZYK / 1”. Przy każdym produkcie są przyciski „Do koszyka” i „Usuń”, a w koszyku także zmiana ilości. Niżej liczba produktów z poprawną odmianą (1 produkt, 2 produkty, 5 produktów) i przycisk „Zobacz ulubione ↗” albo „Do zamówienia ↗”.
- Style są w `templates/district/styles.css`. Skrypt sklepu i inne szablony się nie zmieniły.
- Testy: storefront 74/74. Zrzuty DISTRICT przy 1440, 770 i 390 px: panel pod nagłówkiem, bez błędów w konsoli.

## Wysuwany koszyk i ulubione, AutoMoto 1.1 (2026-12-14)

- **Panel koszyka i ulubionych (silnik, każdy szablon).** Kliknięcie koszyka lub ulubionych w nagłówku i dodanie produktu do koszyka otwiera panel z prawej: produkty ze zdjęciem, zmiana ilości, usuwanie, suma, „Przejdź do zamówienia”, „Zobacz koszyk”; w ulubionych cena, „Zobacz produkt”, „Usuń”. Puste stany z przyciskiem do sklepu. Panel bierze kolory, fonty i klasę przycisku szablonu. Treść renderuje serwer (`/_shop/drawer?typ=koszyk|ulubione`, wspólny fragment `shop-drawer`, szablon może dać własny), więc ceny, rabat i dostępność są te same co w koszyku. Zamykanie: ×, tło, Esc; fokus zostaje w panelu. Na stronie koszyka/ulubionych i w edytorze linki działają jak dotąd.
- Ustawienie nagłówka „Koszyk i ulubione”: „Panel wysuwany z boku” (domyślnie) albo „Osobna strona” — dodawane przez silnik i backend do każdego nagłówka (jak „Pozycje menu”).
- Podgląd szablonu (`?szablon=`): przycisk „Zaloguj się przez Google” jest widoczny tak jak w sklepie; kliknięcie wyjaśnia, że logowanie działa w sklepie po włączeniu Google w panelu. W prawdziwym sklepie przycisk pokazuje się, gdy Google jest włączone — także w AutoMoto (test silnika dla wszystkich szablonów).
- **AutoMoto 1.1** (zmiany na prośbę właściciela): stopka ciemna na całą szerokość i zawsze na dole okna (także na krótkich stronach i nad dolnym paskiem na telefonie), newsletter jako pas nad stopką ze spójnym polem, przyciskiem i zgodą; jednolite pola i listy wyboru (własna strzałka, obramowanie, fokus), pola wyboru w kolorze szablonu, przyciski, wyśrodkowany „+” na karcie, kroki zamówienia, jedna typografia nagłówków; puste stany z ilustracją (koszyk, zamówienie, ulubione, brak wyników, zamówienia, zwroty, opinie); poprawione teksty z szablonu modowego („Uzupełnij garderobę”, „stylizacje”, „Journal”, „Wybierz rozmiar”), linki „Kontakt” prowadzą do `/kontakt`.
- Testy: witryna 71/71 (panel w każdym szablonie: linie, przyciski ilości, kasa, puste stany, ulubione; ustawienie „Osobna strona”, edytor), backend `TemplatePackagesTest` 2/2. Ręcznie w Chromium: panel ulubionych i koszyka w AutoMoto, DISTRICT, Velmirze (telefon), 0 błędów konsoli; AutoMoto — 13 widoków na 1440 i 390 px bez poziomego przewijania.

## Szablon AutoMoto 1:1 i paleta z `template.json` w silniku (2026-12-14)

- Nowy szablon **AutoMoto — części i akcesoria** (`templates/automoto/`, kod `AUTOMOTO`, wersja 1.0.0) — skopiowany 1:1 z paczki `automoto-shopivo-1.0.0.zip`, bez zmian w plikach szablonu. Karta produktu nie ma własnej etykiety „Wyprzedane”, więc silnik dokłada wspólną (jak w DISTRICT).
- Rejestracja: preset w `ThemeRegistry`, kategorie i 12 przykładowych produktów z CSV paczki w `ThemeSamples` (bez wariantów), 12 zdjęć `tpl:automoto/p-N` (JPEG w rozmiarze oryginału, bez powiększania), panel (`theme-meta.ts`: motoryzacja, styl techniczny), landing (karta, opis równy `template.json`, filtr „Motoryzacja”, podgląd `automoto.webp`).
- **Silnik: paleta szablonu.** DISTRICT i AutoMoto w CSS używają `var(--c-primary)` bez wartości zapasowej, a domyślne kolory mają tylko w `template.json`. Wcześniej silnik ich nie ustawiał, więc DISTRICT wyglądał inaczej niż u autora (np. biały pasek nagłówka zamiast czarnego). Teraz, jeśli CSS ma takie odwołania albo domyślny kolor roli różni się od `hexes`, silnik ustawia całą domyślną paletę z `template.json`, a kolory sprzedawcy ją nadpisują. Pozostałe 4 szablony bez zmian (mają wartości zapasowe w CSS).
- Odświeżony podgląd DISTRICT na landingu (czarny nagłówek jak w projekcie).
- Testy: witryna 68/68 (nowy test palety: domyślne kolory dla paczek autorów, nadpisanie kolorem sprzedawcy, brak zmian w pozostałych), panel 146/146, build panelu OK; backend `ThemeRegistryTest`, `TemplatePackagesTest`, `ThemeIT`, `StorefrontIT`, `TemplateDocsIT`, `ProductReleaseIT` — zielone. Ręcznie w Chromium: AutoMoto — strona główna, katalog, premiery, produkt, kontakt, telefon — 200, 0 błędów konsoli, bez poziomego przewijania (FAQ w demo to 404, bo demo nie ma stron CMS).

## Szablon DISTRICT / 02 — Grid edition 1:1, wyprzedane produkty, widok premier (2026-12-14)

- **Zasada: szablon instalujemy 1:1 z paczki autora, a to silnik dopasowuje się do szablonu.** `templates/district/` to niezmieniona zawartość `district-studio` z paczki (kod `DISTRICTSTUDIO`, wersja 2.6.0 z `template.json`). Zarejestrowany w backendzie (`ThemeRegistry`, `ThemeSamples` — 12 produktów demo z `KATALOG-DEMO.csv`, `ThemeAssets` — 12 zdjęć JPEG w400/w1200 bez powiększania), w panelu (`theme-meta.ts`) i na stronie Sklepo (galeria, filtr „Moda i obuwie”, zrzut `districtstudio.webp`).
- Dopasowania silnika (bez zmian w plikach szablonów):
  - **Menu sklepu w nagłówku**: nagłówek z własnymi blokami linków bez `menu_source` dostaje od silnika ustawienie „Pozycje menu” (storefront `adaptHeaderMenu`, backend `TemplatePackages.withStoreMenu` — panel i walidacja widzą to samo). Domyślnie „Linki szablonu” — DISTRICT pokazuje dokładnie linki z paczki; dopiero gdy sprzedawca wybierze „Menu sklepu z panelu”, silnik wypełnia te bloki menu sklepu albo głównymi kategoriami.
  - **Etykieta „Wyprzedane”**: karta, która sama oznacza niedostępne produkty (DISTRICT „SOLD OUT”, Nordivo „Chwilowo niedostępny”), zostaje; do pozostałych kart silnik wstawia wspólny fragment `shop-sold-out` przy wczytaniu pakietu.
  - **Tytuł „Premiery”**: lista `/premiery` ma `catalog.category_name = 'Premiery'`, więc każdy szablon tytułuje ją swoim nagłówkiem kategorii.
  - **Ceny przy wariantach**: szablon z własną listą `<select name="variant">` w formie „rozmiar — cena” (DISTRICT, przyciski buduje z niej `template.js`): gdy wszystkie warianty kosztują tyle samo, silnik usuwa cenę z opcji, więc przyciski pokazują same rozmiary; przy różnych cenach zostaje jak w szablonie.
  - Odcienie kolorów o nazwach z łącznikiem (`--c-sale-studio-45`) są akceptowane.
- **Wyprzedane produkty**: ustawienie sklepu (Flyway `V60__catalog_display_settings.sql`, RLS jak `blog_settings`; `CatalogDisplay`, `GET/PUT /catalog-display`, audyt) — pokazuj normalnie / na końcu listy / ukryj. Działa w listach i wyszukiwaniu sklepu; strona produktu i karty wskazane z nazwy (blog, sekcje) zostają. Panel: Magazyn → „Wyprzedane produkty w sklepie”. W silniku `product.sold_out` (brak stanu i nie zapowiedziana premiera) i `product.images` (zdjęcie główne i drugie).
- **Widok premier `/premiery`**: produkty z datą premiery w przyszłości, od najbliższej (`/products?premiery=true`). Do wybrania w „Menu sklepu” i w linkach edytora szablonu (razem z „Kontakt” `/kontakt` i „Promocje”).
- **FAQ z treści strony**: silnik dzieli treść strony na tematy (`##`), pytania (`###`) i odpowiedzi → `entry.faq` dla szablonów, które chcą z tego korzystać. DISTRICT ma swoje FAQ wpisane w szablonie i zostaje tak, jak dostarczył autor.
- Co w DISTRICT jest takie, jak w paczce (nie poprawiane, bo szablon ma być 1:1): wybór wariantu to lista rozwijana „Wariant” z przyciskami pod nią (własny `template.js`, nie wspólne przyciski/kółka), sekcje odliczania, banera i paska dostawy są kopią Velmiry, treści FAQ / „O marce” i nazwa „DISTRICT” w kilku miejscach są wpisane na stałe, na telefonie pasek kategorii nachodzi na siebie (reguła `a,button,input,select{min-width:0}` w `styles.css`), a pola formularza kontaktowego nie mają widocznej ramki.
- Testy: backend pełne `./mvnw verify` 70 jednostkowych (+1 pominięty S3) + 135 integracyjnych ✔, po ostatniej zmianie nagłówka ponownie: `StorefrontIT` (ustawienie wyprzedanych), `ProductReleaseIT` (`premiery=true`), `ThemeIT`, `TemplateDocsIT`, `ThemeRegistryTest`, nowy `TemplatePackagesTest` ✔; storefront 66/66 (w tym: ceny przy wariantach DISTRICT tylko przy różnych cenach), panel 146/146, buildy storefront i merchant-dashboard OK. Zrzuty DISTRICT (strona główna, katalog, premiery, produkt, kontakt, telefon) w Chromium: 0 błędów konsoli, brak poziomego przewijania.
- Zdjęcia demo DISTRICT pochodzą z paczki (grafiki koncepcyjne, licencja niezweryfikowana — `docs/THEME_ASSETS.md`). Kontrakt ocen z `OPINIE-INTEGRACJA.md` nie jest wdrożony — publiczne API nie zwraca jeszcze ocen.

## Edytor szablonu: podgląd stron konta klienta (2026-12-14)

- „Konto klienta” i „Zamówienie w koncie” w edytorze szablonu przekierowywały do logowania (w podglądzie nikt nie jest zalogowany), więc nie było czego edytować.
- Silnik sklepu (`routes.ts`): tylko w edytorze (token podglądu sprzedawcy + `edycja=1` + adres panelu) strony konta dostają przykładowe dane zamiast przekierowania: fikcyjny klient `klient@example.com` („Klient Przykładowy”), dwa zamówienia złożone z produktów sklepu (pierwsze 3), zwrot, produkt do oceny i adres. Nic nie jest zapisywane, konta klientów nie są odpytywane; zwykły klient i podgląd bez edytora nadal idą do logowania.
- Mapowanie danych konta i zamówienia wydzielone do `accountPage` / `accountOrderPage` (te same pola dla danych prawdziwych i przykładowych).
- Panel: „Zamówienie w koncie” otwiera `/konto/zamowienia/1002` (wcześniej `/konto`, czyli listę).
- Test silnika: w edytorze 200 z danymi przykładowymi (bez zapytań `/account*`), bez edytora / bez tokenu → 302 do logowania. Storefront 63/63, panel 146/146, buildy storefront i merchant-dashboard OK.

## Edytor produktu: propozycje wariantów wg branży i stan każdego wariantu (2026-12-14)

- Sekcja „Warianty”: gotowe zestawy dla branży sklepu jako karty z podglądem wartości (kółka kolorów, rozmiary), pod nimi „Więcej zestawów (N)” z wyszukiwarką (po nazwie, opcji i wartości) i „Własna opcja”. Dodany zestaw jest oznaczony i nieaktywny.
- Stan sztuk: kolumna „Stan” zaraz za ceną, pole edytowalne dla każdego śledzonego wariantu — także już zapisanych (wcześniej było tylko „X szt.” bez zmiany). Po zapisie zmienione stany trafiają do magazynu jako korekta (`adjust SET`, powód CORRECTION, w historii ruchów); nieruszone wartości nie są nadpisywane (sprzedaż od otwarcia strony zostaje). To samo dla produktu bez wariantów. Hurtowe „Ustaw dla…” ustawia też stan zapisanych wariantów.
- Testy: panel 146/146, build OK. Nie sprawdzone w przeglądarce na działającym panelu.

## Warianty: barwy nie tylko dla odzieży, naturalna paleta, bez „Wielokolorowy” (2026-12-14)

- Jedna paleta dla panelu i sklepu (`libs/shared-models/src/swatches.ts`), w naturalnych, „produktowych” odcieniach zamiast jaskrawych: kolory (odzież, dom, elektronika — m.in. szary melanż, butelkowa zieleń, camel, szałwiowy), odcienie kosmetyków (porcelanowy → bardzo ciemny), wykończenia mebli (dęby, orzech, wenge, biały/czarny mat, antracyt, beton, marmur) i metale (żółte/różowe/białe złoto, srebro, stal, mosiądz).
- Jako kółka domyślnie pokazują się też: Odcień, Wykończenie, Kolor metalu, Kolor obudowy, Kolor obicia, Kolor oprawek, Kolor frontu, Kolor drewna (backend `OptionTypes` ma tę samą listę). Ta sama nazwa wartości może mieć różną barwę wg opcji (np. „Beżowy” podkładu ≠ „Beżowy” bluzy).
- Usunięty „Wielokolorowy” (tęczowe kółko) i wartość `multi` — kolor to tylko `#rrggbb`; wartość bez znanej barwy pokazuje się jako przycisk z nazwą, dopóki sprzedawca nie wybierze barwy.
- Nowe gotowe zestawy opcji: kolor obicia, rozmiary łóżek i pościeli, kolor metalu, smak, mielenie kawy, długość przewodu, moc, kolor obudowy; podpięte pod branże (meble, dom, elektronika, komputery, jubiler, biżuteria, spożywczy, żywność, eko, narzędzia, art. przemysłowe). Odcienie podkładu rozszerzone.
- Testy: panel 146/146 (opcje kolorów spoza odzieży, brak tęczy), witryna 62/62, `CatalogIT` 3/3; build panelu i witryny OK. Zrzut w Chromium (Velmira): bluza, podkład, komoda, pierścionek, słuchawki.

## Warianty w sklepie: rozmiary jako przyciski, kolory jako kółka (2026-12-14)

- Karta produktu we wszystkich 4 szablonach: zamiast listy rozwijanej „Wariant — cena” każda opcja ma własną grupę — rozmiary i inne wartości jako przyciski z samą wartością, kolory jako kółka w barwie (nazwa koloru obok etykiety). Wartości, których nie da się kupić z resztą wyboru, są przekreślone. Po wyborze cena i „najniższa cena z 30 dni” zmieniają się na cenę wariantu (w stylu szablonu). Bez wybrania wszystkich opcji przycisk koszyka pokazuje „Wybierz: Rozmiar.” — nic nie jest zaznaczane za klienta, chyba że opcja ma jedną wartość albo wariant przyszedł z linku.
- Panel → produkt → Warianty: przy każdej opcji przełącznik „Przyciski / Kolory” (dla nazw „Kolor”, „Barwa” ustawiany sam) i kółko koloru przy każdej wartości — kliknięcie otwiera wybór barwy. Znane nazwy (Czarny, Beżowy, Miętowy… Wielokolorowy) dostają barwę automatycznie.
- Backend: opcja ma `type` (`text`/`color`) i `colors` (wartość → `#rrggbb` albo `multi`), zapis w istniejącym `options_json` (bez migracji; stare produkty: typ z nazwy). Walidacja `INVALID_OPTION_TYPE`, `INVALID_OPTION_COLOR`. Duplikowanie produktu i aktualizacja z importu CSV zachowują typ i kolory.
- Testy: `CatalogIT` 3/3 (typy, kolory, odrzucenie złego koloru i typu), `ProductImportIT` 1/1, `StorefrontIT` 4/4, `ModularityTests` 2/2; witryna 62/62 (nowy test wyboru wariantu we wszystkich szablonach, escapowanie wartości sprzedawcy); panel 145/145, build OK. Ręcznie w Chromium: 4 szablony — klik M + Miętowy wybiera właściwy wariant i cenę, XL przekreślony dla niedostępnej kombinacji, 0 błędów konsoli.

## Stripe: klucze w panelu administratora, webhook zakładany automatycznie (2026-12-13)

- Panel admina → **Stripe**: wklejenie klucza tajnego (`sk_…`/`rk_…`) i prowizji platformy. Klucz jest sprawdzany w Stripe (`GET /v1/account`), szyfrowany (V59 `platform_stripe_settings`), nigdy nie wraca do przeglądarki (tylko skrót `sk_test_…abcd`). Zmienne środowiskowe nie są już potrzebne; klucze z panelu mają pierwszeństwo.
- Webhook Connect zakładany przez API Stripe (`POST /v1/webhook_endpoints`, `connect=true`), sekret zapisywany zaszyfrowany, poprzedni endpoint usuwany. Tylko gdy adres API jest publiczny (https, nie localhost/`.test`/IP prywatne) — lokalnie płatności potwierdza sprawdzanie sesji Checkout.
- Zmiana na inne konto Stripe (lub test ↔ produkcja) przy połączonych sklepach: 409 `STRIPE_ACCOUNT_CHANGE`, po potwierdzeniu sklepy są odłączane. Wpisy w dzienniku zdarzeń (`platform.stripe.*`). Zmiany tylko PLATFORM_ADMIN.
- Testy: `StripePlatformSettingsIT` 2/2 (format i odrzucenie klucza, prowizja, zapis, brak klucza w odpowiedzi, 403 dla nie-admina, `API_NOT_PUBLIC`, zmiana konta z potwierdzeniem, usunięcie i powrót do kluczy z serwera, zakładanie/usuwanie webhooka), `StripeConnectIT` 1/1, `StorePaymentsIT` 1/1, `ModularityTests` 2/2; build `platform-admin` OK, testy 3/3.

## Stripe: działa bez webhooka (sprawdzanie sesji Checkout) (2026-12-13)

- `StripeConnectGateway.checkPayment`: sesja Checkout (`cs_…`, zapisana przy starcie płatności) pobierana z konta sklepu. `payment_status = paid` → opłacone, `status = expired` → nieudane. Sesja musi mieć `client_reference_id` tej próby płatności. Dalej ta sama ścieżka co webhook (kwota, waluta, idempotencja).
- `shopivo.stripe.connect-webhook-secret` jest opcjonalny: do pracy lokalnej wystarczy klucz `sk_test_…` (bez Stripe CLI i tunelu). Webhook bez sekretu jest odrzucany jak dotąd. Na produkcji webhook nadal zalecany.
- `StripeConnectIT`: nowy scenariusz bez webhooka (sesja innej płatności nie opłaca, właściwa opłaca) 1/1. `StorePaymentsIT` 1/1, `PaymentGatewaysTest` 14/14, `ModularityTests` 2/2.

## Furgonetka.pl: integracja „Własne” (zamówienia do Furgonetki, numery przesyłek do sklepu) (2026-12-13)

Według „Wzoru API integracji e-commerce” Furgonetki (`universal-integration-structure-documentation.yaml`):
- `GET {adres}/orders?datetime=…&limit=100`: zamówienia do wysłania zmienione po `datetime`, od najstarszej zmiany. Do wysłania są zamówienia opłacone albo za pobraniem, z dostawą przewoźnikiem (bez odbioru osobistego i produktów cyfrowych).
  - Pola: numer zamówienia jako `sourceOrderId`, kwoty, `codAmount`, `totalPaid`, koszt i nazwa dostawy, kurier (`service`: dpd/inpost/inpostkurier/… gdy sposób dostawy jest powiązany z kurierem), punkt odbioru, adres (imię/nazwisko z pełnej nazwy), dane do faktury z NIP, produkty (cena brutto, VAT, waga, SKU, zdjęcie), waga całkowita, komentarz, data płatności.
  - Daty jak w dokumentacji: ISO 8601 bez strefy, w czasie polskim.
  - Zwracamy tylko zakończone sekundy, a strona nie kończy się w środku sekundy, więc zmiana nie przepada przy kursorze z dokładnością do sekundy.
- `POST {adres}/orders/{id}/tracking_number`: numer przesyłki trafia do zamówienia i jego historii („Przesyłka Furgonetka (DPD) nr …”). Status zmienia sprzedawca, jak przy innych przewoźnikach.
- Autoryzacja: token w nagłówku `Authorization` (sam token, „Bearer …” albo „Token …”). Token generowany w panelu, w bazie skrót SHA-256 oraz kopia zaszyfrowana do ponownego pokazania. Sklep jest określony adresem (`/api/v1/webhooks/furgonetka/{tenantId}`), a nowy token unieważnia stary. Limit żądań na IP.
- Migracja `V58__furgonetka_order_feed.sql` (tabela z RLS + indeks `orders(tenant_id, updated_at)`).
- Panel: na stronie integracji Furgonetka sekcja „Zamówienia w panelu Furgonetki (integracja „Własne”)”: generowanie tokenu, adres i token do skopiowania, instrukcja, ostatnie pobranie i ostatni numer przesyłki, nowy token, wyłączenie.
- Furgonetka musi mieć dostęp do adresu API przez internet; `localhost` nie zadziała (w testach lokalnych potrzebny publiczny `publicApiUrl`, np. tunel).

Testy: `FurgonetkaFeedIT` 1/1 (token, 401 bez/zły/cudzy/stary token, pobranie tylko zamówienia z kurierem, pola, kursor, numer przesyłki, 404 dla nieznanego zamówienia, wyłączenie), `ShippingIT` 1/1, `ModularityTests` 2/2, panel 145/145, sklep 61/61, build panelu OK.

## Płatności online: poprawka sprawdzania po powrocie z płatności (2026-12-13)

Problem: po opłaceniu przy składaniu zamówienia status zostawał „nieopłacone”, a po „Ponów płatność” działało. Strona potwierdzenia pyta o status co 2,5 s, a ograniczenie „najwyżej raz na 5 s na zamówienie” odnawiało się przy każdym zapytaniu, więc po pierwszym sprawdzeniu (operator często jeszcze „w toku”) sklep nie pytał operatora ponownie, dopóki strona była otwarta (blokowało to też zadanie co 2 min).

- Okno ograniczenia przesuwa tylko faktycznie wykonane sprawdzenie (`StorePaymentNotifications.CHECK_EVERY` = 4 s).
- Strona potwierdzenia czeka na operatora do 30 s (12 × 2,5 s) zamiast 15 s.
- `StorePaymentsIT`: nowy scenariusz – operator potwierdza po pierwszym sprawdzeniu, strona odpytuje co 2,5 s → zamówienie opłacone (1/1).

## Płatności online: sprawdzanie statusu u operatora, gdy powiadomienie nie dociera (2026-12-13)

Problem: w środowisku testowym (sandbox PayU/Tpay/Przelewy24) zamówienie po opłaceniu zostawało „nieopłacone”. Status zmieniał się tylko po powiadomieniu (webhook) operatora na `publicApiUrl`; lokalnie to `http://localhost:8080`, do którego sandbox nie ma dostępu.

Zmiany:
- `PaymentGateway.checkPayment(...)` – aktywne zapytanie o status płatności u operatora:
  - PayU: `GET /api/v2_1/orders/{id}`, sprawdzany `extOrderId` (musi być naszą próbą płatności); klucz zdarzenia jak w webhooku.
  - Tpay: `GET /transactions/{title}` (status correct/paid → opłacone). **Nie zweryfikowane na prawdziwym API Tpay** – założenie na podstawie dokumentacji.
  - Przelewy24: `GET /api/v1/transaction/by/sessionId/{id}`; dla statusu 1 wykonywana weryfikacja (`PUT /transaction/verify`), bez niej P24 nie rozlicza płatności.
  - Stripe: bez zmian (tylko webhook).
- `StorePaymentNotifications.reconcile(orderId)` – dla oczekujących prób płatności (ostatnie 3 dni) pyta operatora i stosuje wynik tą samą ścieżką co webhook (kontrola kwoty i waluty, deduplikacja w `store_payment_events`, idempotentne `markPaidOnline`). Ograniczenie: najwyżej raz na 5 s na zamówienie.
- Kiedy sprawdzamy: strona powrotu z płatności (`GET /orders/status`), lista zamówień w koncie klienta (do 5 ostatnich nieopłaconych) i szczegóły zamówienia, oraz zadanie co 2 min (`shopivo.store-payments.check-cron`, ShedLock) dla prób z ostatnich 6 h.
- Na produkcji podstawą nadal jest webhook na publiczny adres API; sprawdzanie jest zabezpieczeniem.

Testy: `PaymentGatewaysTest` 14/14 (5 nowych), `ModularityTests` 2/2, `StorePaymentsIT` 1/1 (nowy scenariusz: zła kwota u operatora nie opłaca, poprawna opłaca), `RefundsIT` 1/1, `AccountsIT` 5/5, `OrdersIT` 5/5.

## Velmira 3.7.0: zamówienia w koncie klienta ze zdjęciami produktów (2026-12-13)

- Backend: `GET /api/v1/storefront/account/orders` i `/orders/{number}` zwracają przy pozycji `imageUrl` (główne zdjęcie produktu w w400). Bierze się ono z istniejącego `Orders.items()`, które już dołączało zdjęcia dla panelu, więc nie ma nowego zapytania ani migracji. `AccountsIT` sprawdza obecność pola.
- Sklep: `lineImage()` w `store-data.ts`. Lista zamówień przekazuje do szablonu do 4 pozycji z miniaturą, `more` (ile jeszcze) i `item_count`. Szczegóły zamówienia mają `image` przy każdej pozycji.
- Velmira, zakładka Zamówienia: każde zamówienie to karta.
  - Pasek u góry: numer, data, kwota, etykiety statusu i płatności.
  - Niżej: miniatury produktów (licznik sztuk przy ilości > 1, kafelek „+N”, ikona torby, gdy produkt nie ma zdjęcia), nazwa pierwszego produktu z „i N inne produkty · X szt.” oraz przycisk „Szczegóły”.
  - Na telefonie dane są w dwóch kolumnach, a przycisk ma pełną szerokość.
- Szczegóły zamówienia: pozycje jako wiersze ze zdjęciem, wariantem, liczbą sztuk i kwotą.
- Testy:
  - nowy test w `engine.spec.ts` (miniatury, brak zdjęcia, „+2”, odmiana „inne produkty”, zdjęcia na stronie zamówienia); `ng test storefront` 61/61;
  - `AccountsIT` 5/5.
- Zrzuty 1440 i 390 zrobiłem z HTML-a wyrenderowanego w tym teście, z prawdziwymi arkuszami Velmiry; bez poziomego przewijania. Sklepu „semilio” nie ma w tym środowisku, więc na nim nie sprawdzałem.

## Velmira 3.6.1: ilustracje pustych stanów, loga w zamówieniu, nagłówek bez „Kategorie” (2026-12-13)

- Nowy snippet `snippets/empty-art.liquid` z dwukolorowymi ilustracjami SVG 104 px. Kolory biorą się z palety: linia to `--c-primary`, wypełnienie to akcent zmieszany z tłem.
  - Warianty: koszyk, serce, pudełko (zamówienia), zwrot, gwiazdka (oceny), lupa, pinezka.
  - `empty.liquid` rysuje ilustrację zamiast małej ikony.
  - Konto: brak zamówień pokazuje pudełko, brak produktów do oceny pokazuje gwiazdkę (wcześniej było serce).
- Zamówienie: kafelki z logami operatorów i kurierów są większe (68×42, białe, z zaokrągleniem) i pasują do nowych wierszy wyboru. Loga pochodzą z `templates/_shared/brands` przez `toBrand()`, jak wcześniej.
- Nagłówek: usunięte rozwijane menu „Kategorie” (desktop i mobile) razem z ustawieniem `show_categories`. Bez własnego menu sklepu nagłówek pokazuje główne kategorie jako zwykłe linki, jak pozostałe szablony. Test `engine.spec.ts` (header menu) sprawdza teraz, że w żadnym szablonie nie ma rozwijanego menu ani podkategorii w nagłówku.
- Poprawka: pierwszy commit 3.6.1 (594fc4c) wypchnąłem mimo 1 nieudanego testu (Velmira miała pokazywać kategorie bez własnego menu). Naprawione w kolejnym commicie.
- Sprawdzone:
  - zrzuty demo (ulubione 390, pusty koszyk / zamówienie 1440): nagłówek bez „Kategorie”, ilustracje widoczne;
  - loga na wierszach wstrzykniętych do zrzutu z prawdziwymi plikami z `/_shop/brands` (Przelewy24, BLIK, InPost);
  - `ng test storefront`: 60/60.
- Nie sprawdzone: pusty stan zwrotów i ocen, bo wymaga zalogowanego klienta.

## Velmira 3.6.0: nowa strona zamówienia (2026-12-13)

- `sections/main-checkout.liquid`: zamiast trzech kremowych pudełek są numerowane sekcje bez ramek („01 / Dane kontaktowe”, „Adres dostawy”, „Sposób dostawy”, „Płatność”, „Dodatkowe informacje”) oddzielone liniami. Numeracja liczy się sama, bo sekcje dostawy pokazują się tylko przy produktach wymagających wysyłki.
- Na górze krótka informacja o szyfrowanym połączeniu. Pola mają styl z 3.5, etykiety `vm-label`, zgody `vm-checkline`.
- Metody dostawy i płatności to wiersze na tle powierzchni; wybrany wiersz ma ciemną ramkę i lekki odcień akcentu.
- Podsumowanie „Twoje zamówienie”: miniatura produktu z liczbą sztuk, wariant, „N szt. × cena”, pasek darmowej dostawy, kod rabatowy, sumy, zgody i przycisk.
- Wszystkie nazwy pól i atrybuty `data-shop-*` bez zmian, więc walidacja i wysyłka zamówienia w `shop.js` działają jak wcześniej.
- Sprawdzone: zrzuty 1440 i 390 (sklep z podglądu, 1 produkt), bez poziomego przewijania i błędów JS. Wiersze wyboru oglądałem na markupie wstrzykniętym tylko na potrzeby zrzutu, bo sklep testowy nie ma włączonych metod płatności ani dostawy. `ng test storefront`: 60/60.

## Velmira 3.5.1: strona Kontakt to sam formularz (2026-12-13)

- Na prośbę użytkownika `/kontakt` pokazuje tylko tytuł i formularz (wąska kolumna 720 px).
- Usunięte zostały baner ze zdjęciem, trzy kafelki ze skrótami i kolumna „Jak możemy pomóc?”. Wraz z nimi zniknęło ustawienie zdjęcia w sekcji.
- Jeśli sprzedawca ma stronę CMS „kontakt”, jej treść pokazuje się nad formularzem.
- Zrzuty przy 1440 i 390 px: bez przewijania w poziomie.

## Velmira 3.5.0: jeden, spokojny styl pól we wszystkich formularzach (2026-12-13)

- **Problem:** użytkownik ocenił formularze jako „AI slop”. Było kilka różnych stylów pól: białe z ramką, szare, pigułki. W formularzu kontaktowym tytuł się powtarzał, a dopiski „(opcjonalnie)” były rozjechane.
- **Pola:** wszystkie mają teraz styl z podglądu Studio 7.0:
  - miękkie tło bez ramki, zaokrąglenie 10 px, wysokość 48 px;
  - po kliknięciu białe tło z delikatną obwódką;
  - błędne pole z czerwoną ramką;
  - listy rozwijane z własną strzałką;
  - etykiety 13 px/500, a dopiski „(opcjonalnie)” w tej samej linii;
  - na telefonie tekst 16 px, żeby iOS nie powiększał strony.
- **Gdzie:** logowanie i rejestracja, konto, zamówienie (w kremowych kartach pola są białe), kontakt, opinie.
- **Formularz kontaktowy** przepisany na klasy szablonu, bez klas narzędziowych:
  - nagłówek „Formularz kontaktowy”;
  - siatka 2 kolumn (na telefonie 1);
  - podpowiedź w polu wiadomości;
  - zgoda jako zwykła linia z checkboxem;
  - przycisk na całą szerokość;
  - po wysłaniu komunikat w delikatnym kafelku.
- **Strona Kontakt:** baner nie jest już za wysoki (zdjęcie 300–480 px).
- **Testy:**
  - `ng test storefront`: 60/60;
  - zrzuty kontaktu, logowania, rejestracji i zamówienia przy 1440 i 390 px: bez przewijania w poziomie i bez błędów JS.

## Velmira 3.4.1: nagłówek przywrócony do wyglądu sprzed 3.4.0 (2026-12-13)

- Na prośbę użytkownika nagłówek wygląda jak wcześniej:
  - same ikony, bez podpisów i liczników obok;
  - logo cienkie, jak dawniej;
  - poprzednie kształty ikon wyszukiwania, ulubionych, konta, koszyka i menu, z linią 1.5.
- Bez zmian zostają:
  - link „Kontakt” w menu (wyłączany w ustawieniach nagłówka);
  - nowe karty produktów;
  - strona Kontakt;
  - pole telefonu z krajem.
- Testy:
  - `ng test storefront`: 60/60;
  - audyt 10 stron × 1440 i 390 px: bez błędów JS i bez przewijania w poziomie.

## Velmira 3.4.0: nagłówek, ikony i karty jak w Studio 7.0; strona Kontakt; telefon z krajem; konto klienta (2026-12-13)

- **Wygląd ze Studio 7.0** (zip od użytkownika, ten sam co przy 3.1.0). Porównane zrzuty zipa i szablonu oraz style policzone w przeglądarce.
  - Ikony mają kształty i grubość linii (1.55) z zipa. Doszła ikona „chat”; stara nazwa „headset” rysuje teraz dymek, więc zapisane sklepy działają bez zmian.
  - Nagłówek:
    - logo pogrubione, 23 px, rozstrzelone;
    - menu ma 14 px i grubość 500;
    - lekki cień;
    - od 1360 px przy ikonach są podpisy (Szukaj, Ulubione, Konto, Koszyk) i liczniki obok, także przy 0; poniżej tej szerokości same ikony.
    - Nowe ustawienie „Link Kontakt w menu” jest domyślnie włączone. Link nie powtarza się, jeśli menu sklepu już prowadzi do `/kontakt` lub `/strona/kontakt`.
  - Karta produktu:
    - bez tła;
    - kwadratowe zdjęcie z zaokrągleniem 14 px;
    - nazwa 15 px/500, podpis 11 px, cena 600;
    - okrągły przycisk „+” na jasnym tle;
    - serduszko 42 px;
    - etykiety jako ciemne pigułki.
  - Stopki nie zmieniałem (na prośbę użytkownika). Paleta kolorów też bez zmian.
- **Strona `/kontakt` z formularzem.** Wcześniej był 404, bo formularz pokazywał się tylko na stronie CMS o adresie „kontakt”.
  - Nowa trasa `/kontakt`. Gdy sklep ma stronę CMS „kontakt”, pokazuje jej treść; gdy nie ma, wyświetla gotową stronę z samym formularzem, bez zmyślonych danych firmy.
  - W Velmirze strona ma:
    - górny baner ze zdjęciem (ustawienie sekcji „Zdjęcie na stronie Kontakt”);
    - trzy skróty z prawdziwymi linkami: formularz, Dostawa i zwroty (`legal:SHIPPING`), konto;
    - poniżej dwie kolumny: wprowadzenie albo treść strony CMS oraz formularz.
  - Wiadomości trafiają, jak dotąd, do skrzynki sklepu w panelu.
- **Numer telefonu z wyborem kraju, we wszystkich szablonach.** Runtime (`shop.js`) dokłada do każdego `input[type=tel]` wybór kraju:
  - flaga w SVG (bez emoji, więc działa też na Windows), numer kierunkowy i strzałki;
  - lista 24 krajów plus „Inny kraj”; domyślnie +48.
  - Pole pokazuje sam numer. Formularz wysyła np. „+420 777 888 999”, co spełnia reguły backendu.
  - Numer wpisany z własnym „+…” zostaje bez zmian, a kraj ustawia się sam.
  - Numer wstawiany przez skrypt (np. edycja adresu) jest rozdzielany na kraj i numer.
  - Style są w `_shared/shared.css`.
- **Konto klienta** (Velmira 3.3, w tym samym commicie):
  - nowy wygląd zakładek Zamówienia, Adresy i Ustawienia;
  - adresy jako kafelki z „Domyślny”, Edytuj, Usuń i kafelkiem „Dodaj adres”;
  - Ustawienia: osobne bloki „Dane osobowe” i „Hasło” oraz rozwijana „strefa usuwania konta”.
  - Zamówienia złożone bez logowania na ten sam e-mail są widoczne po potwierdzeniu adresu (backend dopasowuje je po e-mailu).
  - Zamówienie za pobraniem pokazuje „Płatność przy odbiorze” zamiast „Nieopłacone”, a przelew pokazuje „Oczekuje na przelew”. Pobranie **nie** jest oznaczane jako opłacone, bo byłoby to nieprawdą w księgowości: oznacza je sprzedawca w panelu po odebraniu pieniędzy.
- **Testy:**
  - `ng test storefront`: 60/60.
  - Audyt 10 stron × 1440 i 390 px: bez przewijania w poziomie i bez błędów JS; `/kontakt` zwraca 200.
  - Playwright na sklepie podglądu z podstawionym żądaniem: zmiana kraju na DE daje „+49 600 100 200”, a wstawienie „+420 …” ustawia CZ. Formularz kontaktowy wysłał `phone: "+420 777 888 999"`, a w polu został sam numer.
  - **Nie sprawdzone w przeglądarce:** zakładki konta z prawdziwie zalogowanym klientem.

## Rejestracja klienta: widoczny komunikat „Sprawdź skrzynkę e-mail” (Velmira 3.2.1, 2026-12-13)

- **Błąd:** po założeniu konta w Velmirze nic się nie działo, formularz zostawał na ekranie.
  - Skrypt sklepu (`shop.js`) szukał bloku `[data-shop-done]` tylko obok formularza (`form.parentElement`).
  - W nowym układzie logowania (3.1.2) formularz jest w dodatkowym pudełku, więc bloku nie znajdował.
- **Poprawki:**
  - `shop.js` szuka bloku obok formularza, a gdy go tam nie ma, w całej sekcji (`#shop-section-…`).
  - Nowy znacznik `[data-shop-done-email]` dostaje adres wpisany w formularzu.
  - Velmira: komunikat jest w pudełku formularza. Ikona koperty, „Sprawdź skrzynkę e-mail”, adres, dwa kroki (kliknij link, wpisz hasło) i podpowiedź o folderze Spam.
  - Po wysłaniu znikają też przycisk Google i kreska „lub”.
- Pozostałe szablony mają blok tuż obok formularza, więc działały i działają bez zmian.
- **Sprawdzone w Playwright** na podglądzie sklepu na Velmirze (1440 i 390), z podstawioną odpowiedzią `POST …/account/register`:
  - formularz się chowa, komunikat jest widoczny;
  - w komunikacie jest wpisany adres;
  - brak błędów.
- Testy: storefront 60/60.

## Velmira 3.2.0: dopracowany cały szablon; naprawione podkategorie w menu „Kategorie” (2026-12-13)

- **Błąd w menu „Kategorie”**: podkategorie wyświetlały się jako surowy kod (`<li><a href=…>`), co rozpychało panel i dawało poziomy pasek przewijania.
  - Przyczyna: HTML zbierany przez `{% capture %}` jest przy wypisaniu escapowany.
  - Teraz podkategorie są renderowane pętlą wprost.
  - Panel jest na całą szerokość ekranu i nie ma poziomego przewijania (`overflow-x:hidden`).
  - Test `header menu` sprawdza teraz, że podkategoria to link wewnątrz kolumny i że w wyniku nie ma `&lt;li&gt;`. Na starej wersji test nie przechodzi.
- **Karty produktów**:
  - Zdjęcia wypełniają kadr 4:5 (`object-fit:cover`), bez pustych pasów po bokach.
  - Delikatny cień po najechaniu.
  - Od 1200 px 4 kolumny (lista, ulubione, „Dopełnij swój rytuał”).
  - Na telefonie 2 kolumny zamiast jednej.
- **Strona produktu**:
  - Galeria w tym samym kadrze 4:5.
  - Wybór ilości przyciskami „− / +” obok szerokiego „Dodaj do koszyka”.
  - „Do ulubionych” na całą szerokość pod spodem.
- **Lista produktów**: jeden uporządkowany pasek filtrów (zaokrąglony):
  - „Tylko promocje” jako przełącznik;
  - pola na jasnym tle;
  - na tablecie i telefonie układ w dwóch kolumnach.
- **Puste stany** (koszyk, ulubione, brak wyników): wyśrodkowany blok z ikoną, tekstem i przyciskiem.
- **Strona 404**: wyśrodkowana, z dużym „404”, wyszukiwarką w jednej linii i przyciskami „Odkryj kosmetyki” oraz „Strona główna”.
- Sprawdzone:
  - Playwright (1440 i 390): strona główna, lista, kategoria, produkt, wyszukiwanie, koszyk, ulubione, blog, 404;
  - wynik: brak przewijania w poziomie, brak błędów JS;
  - menu z 11 kategoriami i podkategoriami przy 1910 px: brak przewijania.
- Testy: storefront 60/60.

## Velmira 3.1.2: nowa strona logowania i rejestracji klienta (2026-12-13)

- **Logowanie, rejestracja, reset hasła i potwierdzenie konta** (`templates/velmira/sections/main-auth.liquid`):
  - sam formularz, bez karty i bez bocznego panelu (na życzenie);
  - jedna wąska kolumna (440 px) na środku.
- **Na górze:** „Konto klienta / Witaj ponownie” i krótki opis.
- **Pola:**
  - Etykiety nad polami, równe odstępy, pola 50 px ze stanem `focus`.
  - „Nie pamiętasz hasła?” przy etykiecie hasła.
  - Przycisk „Pokaż/Ukryj” hasło, z `aria-pressed` i `aria-label`.
- **Przyciski i komunikaty:**
  - „Zaloguj się” na całą szerokość.
  - Komunikat błędu jest ukryty, dopóki jest pusty.
  - Przycisk Google (jeśli sklep go ma) nad kreską „lub”.
- „Kontynuuj jako gość” to osobna linia z wyjaśnieniem pod formularzem, a nie trzeci przycisk w rzędzie.
- Sprawdzone w Playwright (1440 i 390):
  - `/konto/logowanie` i `/konto/rejestracja`: brak przewijania w poziomie i brak błędów JS;
  - „Pokaż” przełącza typ pola hasła.
- Testy: storefront 60/60.

## Velmira 3.1.1: rozwijane menu „Kategorie”; podgląd wersji roboczej działa na wszystkich podstronach (2026-12-13)

- **Menu „Kategorie” (Velmira)**: bez zdjęć, same nazwy kategorii z podkategoriami. Po lewej panel „Znajdź to, czego szukasz”
  z przyciskami „Wszystkie produkty →” i „Promocje”, obok kolumny kategorii (nagłówek z linią, podkategorie wyszarzone).
  Menu płynnie się rozwija i zwija (przezroczystość, przesunięcie, odsłanianie od góry), a kolumny pojawiają się kolejno.
  Strzałka przy „Kategorie” obraca się, pod nazwą pojawia się podkreślenie.
  - Na komputerze menu otwiera się po kliknięciu albo najechaniu i zamyka chwilę po zjechaniu myszką.
  - Zamykają je też Esc, klik obok i wyjście fokusem.
  - Ustawiane jest `aria-expanded`.
  - Bez JS działa dalej jako zwykłe `<details>`.
  - W menu na telefonie „Kategorie” rozwijają się płynnie (wysokość, `grid-template-rows`).
  - `prefers-reduced-motion` wyłącza animacje.
- **Podgląd sklepu przed publikacją (`?podglad=TOKEN`)**: wcześniej działała tylko strona, na której otwarto link.
  Kliknięty link gubił token i pokazywał „Sklep w przygotowaniu”.
  - Serwer sklepu zapamiętuje token na czas sesji przeglądarki: ciasteczko `shopivo_store_preview` (HttpOnly, SameSite=Lax, tylko ten host).
  - Proxy `/api` dołącza go jako `x-store-preview`, więc koszyk i inne wywołania w podglądzie też działają.
  - Backend nadal sprawdza podpisany token przy każdym wywołaniu.
  - Pusty `?podglad=`, wygasły lub cudzy token kończą podgląd: ciasteczko jest usuwane.
- Sprawdzone: przejścia w podglądzie (curl, z ciasteczkami):
  - `/?podglad=…`, potem `/koszyk`, `/produkty`, `/blog`, `/szukaj`: wszystkie 200 i sklep;
  - `/?podglad=`, potem `/koszyk`: „Sklep w przygotowaniu”;
  - zły token: podgląd zakończony.
- Sprawdzone: menu w Playwright (1440 i 390):
  - otwiera się, zamyka po zjechaniu myszką, Esc działa;
  - 0 obrazków w menu;
  - brak błędów konsoli.
- Testy: storefront 60/60.

## Velmira 3.1.0: wygląd z podglądu „Velmira Studio 7.0” (2026-12-13)

Sprzedawca przysłał „VELMIRA Studio 7.0” — jednoplikowy podgląd HTML (nie szablon do instalacji). Na jego prośbę wygląd przeniesiony do prawdziwej Velmiry, na danych sklepu i edytowalny w edytorze:

- Strona główna w nowym porządku: baner → pasek korzyści w jednej linii → produkty w siatce 3×3 z zakładkami → 4 mniejsze kafelki kategorii → kampania/premiera (gdy ustawione w panelu) → kroki rytuału ze zdjęciami produktów → zestaw → dwa panele „zdjęcie + tekst” → najnowsze wpisy z bloga → FAQ. Sekcje „Potrzeby” i „Konsystencje” zdjęte z domyślnej strony (dalej dostępne w „Dodaj sekcję”).
- Nowe warianty sekcji (ustawienia w edytorze): Korzyści — „Pasek w jednej linii”; Karuzela produktów — układ „Siatka”; Kafelki kategorii — „Cztery mniejsze”; O nas — „Panel”; FAQ — opcjonalny przycisk.
- Nowa sekcja „Najnowsze wpisy z bloga”: prawdziwe wpisy sklepu (klucz schematu `blog_posts` obsługiwany przez silnik → `section.posts`); bez wpisów albo przy wyłączonym blogu klienci jej nie widzą, w edytorze jest podpowiedź. Żadnych przykładowych artykułów.
- Grafiki z podglądu: produkty z marką VELMIRA zamiast LUMÉA, kolekcja, kampania, dziennik. Demo Velmiry ma 9 produktów (nowe: krem SPF 50, tonik, olejek, maska, krem pod oczy) i kategorię „Ochrona SPF”.
- Miniatury „Dodaj sekcję” wygenerowane ponownie (`frontend/tools/section-previews.mjs`).

Testy: storefront 60/60 (nowy test wpisów bloga na stronie głównej), `ThemeRegistryTest` OK, build storefront OK. Sprawdzone w przeglądarce (demo, 1440 i 390 px): strona główna, katalog, kategoria „Ochrona SPF”, produkt, wyszukiwarka, koszyk, ulubione, blog — 200, bez błędów konsoli i poziomego przewijania. `ThemeIT` (oczekuje teraz 9 produktów demo Velmiry) i `TemplateDocsIT` nieuruchomione — Testcontainers nie znajduje tu Dockera.

## Velmira 3.0.0: ulepszenia z „Velmira Studio” zamiast poprzedniej Velmiry (2026-12-13)

Sprzedawca przysłał rozszerzoną Velmirę (Velmira Studio 1.0.0). Na jego decyzję zastępuje ona Velmirę: ten sam kod `VELMIRA`, wersja 3.0.0, istniejące sklepy dostają aktualizację (zasoby są cache'owane po wersji).

- Przejęte ze Studio: style, układ (`layout/theme.liquid`), sekcje `main-*`, karta produktu, zakładki produktu, odliczanie, stopka, nowe snippety `studio-shipping` i `studio-steps`, `template.js` (wyszukiwarka w nagłówku, powiększanie zdjęć, przyciski wariantów, szuflada filtrów, pasek zakupu na telefonie — sam DOM, bez zapytań sieciowych i `innerHTML`) oraz domyślne grupy nagłówka i stopki. `_shared` w paczce był identyczny z naszym.
- Nagłówek scalony ręcznie: rozwijane „Kategorie” ze zdjęciami i podkategoriami (nowe ustawienie `show_categories`, ukryte, gdy sklep nie ma kategorii) + „Menu sklepu” z panelu (`menu_source`). Bez własnego menu obok „Kategorii” pokazują się linki z bloków.
- Poprawki błędów Studio: podkategorie nigdy się nie pokazywały (`child.parentId` nie istnieje) — silnik daje teraz `parent_id` w kategoriach; linki kategorii przez `c.url`. Usunięty domyślny link „Kontakt” → `/strona/kontakt` (taka strona nie istnieje, dopóki sprzedawca jej nie utworzy).
- Silnik: `shop.menu_custom`; `toCategory` zwraca `parent_id`. Test „header menu” sprawdza mega-menu Velmiry z podkategorią.
- Sprawdzone w przeglądarce (demo `?szablon=VELMIRA` i sklep z tokenem podglądu, 1440 i 390 px): strona główna, katalog, wyszukiwarka, produkt, koszyk, ulubione, zamówienie, blog, 404 — bez błędów konsoli i bez poziomego przewijania.
- Do zrobienia osobno: oceny/opinie wymagają rozszerzenia backendu (opis w paczce Studio, `OPINIE-INTEGRACJA.md`); licencje domyślnych zdjęć Studio niezweryfikowane; miniatury sekcji w galerii mogą być nieaktualne.

Testy: storefront 59/59, panel 145/145, `ThemeRegistryTest` OK, buildy storefront i merchant-dashboard OK. `TemplateDocsIT` nieuruchomiony (Testcontainers nie znajduje Dockera w tym środowisku).

## Nagłówek sklepu bierze „Menu sklepu” z panelu; przycisk „Wyjdź” w edytorze ze strzałką (2026-12-13)

- **Błąd:** panel miał stronę „Strony i blog → Menu sklepu” („bez własnego menu wyświetlamy główne kategorie”), ale żaden szablon v2 jej nie czytał. W nagłówku były zawsze linki demo szablonu (np. „Rytuały”, „Zestawy” w sklepie z ceramiką).
- **Silnik:** nowy obiekt `shop.menu` (`[{label, url}]`). To własne menu sklepu z API (`menu`), a bez niego główne kategorie. Linki do bloga są ukryte, gdy blog jest wyłączony.
- **Szablony (Velmira 2.0.2, Bawiloo, Lullora, Nordivo 2.0.1):** nagłówek, desktop i menu mobilne, ma ustawienie „Pozycje menu” z opcjami:
  - „Menu sklepu z panelu” (domyślnie);
  - „Własne linki poniżej” (dotychczasowe bloki).
  
  Gdy sklep nie ma ani menu, ani kategorii, zostają linki szablonu.
- **Edytor:** przycisk „Wyjdź” ma strzałkę w lewo zamiast ikony palety; podpowiedź „Wróć do panelu (Wygląd sklepu)”.
- `TEMPLATE_FORMAT.md` uzupełniony o `shop.menu` i `menu_source`.
- **Testy:**
  - sklep 59/59 (nowy test: menu z panelu, ukrywanie bloga, kategorie jako zapas, tryb własnych linków — w 4 szablonach);
  - panel 145/145;
  - `ThemeRegistryTest` OK;
  - buildy OK.

## Edytor szablonu: wybór strony jako menu z grupami (2026-12-13)

- Natywna lista `<select>` w górnym pasku edytora (systemowa, niebieskie zaznaczenie, bez stylu) zastąpiona menu `sv-menu`:
  - grupy Sklep / Zakupy / Konto klienta / Inne;
  - ikona przy każdej stronie;
  - znacznik bieżącej strony;
  - klawiatura (strzałki, Esc);
  - przewijanie przy niskim oknie.
- Na telefonie zostaje natywna lista (lepsza na dotyk), teraz z grupami (`optgroup`).
- Ikona `heart` dodana do `shared-ui`.
- Testy: panel 145/145, buildy OK. W przeglądarce: menu otwiera się, wybór „Koszyk” przełącza podgląd, brak błędów w konsoli.

## Wygląd sklepu: jedna strona „Szablony” zamiast „Mój szablon” + „Szablony” (2026-12-13)

- W menu „Wygląd sklepu” nie ma już podmenu. Pozycja prowadzi wprost do `wyglad/szablony`, a stary adres `wyglad` przekierowuje tam samo. Usunięty `appearance.page.ts`. Funkcja `contrast` przeniesiona do `theme-meta.ts`.
- Karta „Twój szablon” na stronie Szablony przejęła rolę „Mojego szablonu”:
  - prawdziwy stan publikacji (także zmian w dokumencie szablonu, nie tylko wyboru szablonu);
  - data ostatniej publikacji;
  - przycisk „Opublikuj zmiany”, gdy jest szkic.
- Lista „Do zrobienia” na Przeglądzie i powrót z edytora szablonu prowadzą od razu do Szablonów.
- Testy: panel 145/145, build OK.

## Edytor szablonu: tryb telefonu, podpisane akcje sekcji, miniatury zdjęć szablonu (2026-12-13)
- **Telefon i mały tablet (< 1024 px):** wcześniej trzy kolumny ściśnięte do nieczytelności. Teraz jeden widok naraz z przełącznikiem na dole: „Sekcje / Podgląd / Ustawienia” (kropka przy „Ustawienia”, gdy coś jest zaznaczone). Wybór sekcji lub kolorów z listy od razu otwiera „Ustawienia”. Na wąskim ekranie podgląd startuje w szerokości telefonu (390 px, 94%) zamiast komputera (ok. 30%).
- Pasek akcji zaznaczonej sekcji: pod ikonami krótkie podpisy (Wyżej, Niżej, Powiel, Ukryj/Pokaż, Usuń); pełne nazwy zostają w `title`/`aria-label`.
- Pole „Zdjęcie” w ustawieniach: miniatura, która się nie wczyta, jest ukrywana zamiast ikony zepsutego obrazka.
- Witryna (`engine/routes.ts`): pliki z `assets/` szablonu są dostępne także pod adresem z inną wersją tego szablonu (cache 1 h, aktualna wersja dalej `immutable` na rok). Przyczyna: po podniesieniu wersji (Velmira 2.0.1) panel i zapisane strony z adresem poprzedniej wersji dostawały 404 na zdjęcia do czasu restartu wszystkich serwerów. CSS dalej tylko pod dokładną wersją.
- Testy: panel 145/145, witryna 58/58, buildy OK. Playwright 390 px: podgląd → Sekcje → wybór „Wyróżniony zestaw” otwiera Ustawienia (`data-pane=settings`) → Podgląd; bez poziomego przewijania; desktop bez zmian układu; miniatura zdjęcia szablonu widoczna; plik z `/_t/velmira/2.0.0/…` → 200; brak błędów strony.

## Panel: błędy API nie zamrażają widoków, tabele jako karty na telefonie, dostępność (2026-12-13)
- **Błąd systemowy naprawiony:** w Angular 22 odczyt `.value()` zasobu w stanie błędu rzuca `ResourceValueError`, więc jedno nieudane żądanie (np. 500) zatrzymywało renderowanie — szkielety ładowania bez końca zamiast komunikatu (Produkty, Klienci, Zamówienia, Promocje, Płatności i inne). Nowy `rxResource` w `@shopivo/shared-ui` (`lib/resource.ts`) ma te same opcje, ale `.value()` w stanie błędu zwraca `undefined`; `.error()`, `.reload()`, `.set()`, `.update()` działają jak wcześniej. Podmieniony import w 74 plikach panelu i panelu administratora. Test `shared/resource.spec.ts`.
- Po naprawie istniejące komunikaty błędów list wreszcie się pokazują. Dodane brakujące: **Płatności** — przy błędzie wczytania zamiast pustego formularza (ryzyko zapisania pustego numeru rachunku) komunikat z „Spróbuj ponownie”; **Przegląd** — komunikat „Nie udało się wczytać części danych” z ponowieniem, a „Do zrobienia” nie pokazuje wtedy „Wszystko załatwione”.
- **Tabele na telefonie jako karty** (`sv-table--cards` w `theme.css`, poniżej 640 px): zamówienia, klienci, produkty, magazyn, newsletter. Nagłówek ukryty dla oka (zostaje dla czytników), komórki z `data-label` mają podpis, menu „⋯” w rogu karty, pola wyboru i mniej ważne kolumny (kategorie, data zmiany produktu) ukryte. Wcześniej tabele miały 640–920 px i przewijały się w bok.
- **Dostępność:** token `ink-muted` #8A8F88 → #696E67 (kontrast 3,3:1 → 5,2:1 na białym, ≥4,5:1 na szarych tłach tabel); zakładki-filtry (`sv-tabs` z `[panels]="false"`) nie wskazują w `aria-controls` nieistniejących paneli. axe-core 4.10 (WCAG 2 A/AA): 0 naruszeń na 15 ekranach przy 390 px i na 18 ekranach desktop (wcześniej: kontrast na każdej liście i `aria-valid-attr-value` na 6).
- Testy: panel 145/145; buildy panelu, panelu administratora i witryny OK. Playwright: symulacja 500 na API dla 13 ekranów — listy pokazują komunikat zamiast wiecznego ładowania, Płatności bez formularza, Przegląd z komunikatem; ponowione scenariusze dzwonka, wyszukiwarki, aktywności klienta i premiery z promocją — bez błędów strony.

## Aktywność klienta, „Do zrobienia” z filtrami, pełna data przy datach względnych, nagłówek Velmiry przy długiej nazwie (2026-12-13)
- Karta klienta: sekcja „Aktywność” — jedna oś: dodanie do klientów, założenie konta, zgoda na newsletter (ze źródłem), zamówienia (kwota, status, link) i wiadomości z formularza kontaktowego z tego adresu (z odpowiedzią / bez, link do wiadomości). 12 ostatnich zdarzeń. Wiadomości szukane po e-mailu i dopasowywane dokładnie po stronie panelu. Oś zamówienia („Historia” z notatkami) już istniała — bez zmian.
- Przegląd → „Do zrobienia”: wiersze otwierają listy z filtrem: nowe zamówienia (`?status=NEW`), w realizacji (`?status=PROCESSING`), nieopłacone (`?platnosc=UNPAID`), magazyn tylko z niskim/zerowym stanem (`?niski=1`). Dotychczasowy wiersz „do realizacji” rozdzielony na nowe i w realizacji. Uwaga: licznik „Czekają na płatność” nie liczy pobrań i anulowanych, a filtr listy „Nieopłacone” je pokazuje, więc lista może mieć więcej pozycji. Checklista startowa na Przeglądzie już była.
- Daty względne („2 dni temu”) w produktach, wiadomościach, zwrotach, blogu, Przeglądzie, sesjach konta, panelu administratora i u klienta: element `<time datetime>` z pełną datą w podpowiedzi.
- Velmira: długa nazwa sklepu w nagłówku zawija się do 2 linii (od 17 znaków mniejsza czcionka), pełna nazwa w `title` — nie nachodzi na menu (1440/1100 px: logo kończy się przed menu). Stopka: długa nazwa nie rozpycha strony na telefonie (wcześniej 756 px szerokości przy ekranie 390 px). Wersja szablonu 2.0.0 → 2.0.1, bo CSS jest serwowany jako `immutable` pod adresem z wersją.
- Testy: panel 143/143, witryna 58/58, `ThemeRegistryTest` 1/1, buildy panelu i panelu administratora OK. Playwright: oś aktywności klienta (zamówienie + dodanie, podpowiedź z pełną datą), linki „Do zrobienia” → lista „Nowe” z 1 wierszem, `?niski=1` zaznacza filtr, `?platnosc=UNPAID` filtruje; Velmira z nazwą „Pracownia Ceramiki Artystycznej i Rękodzieła z Łodzi” na 1440/1100/390 px bez nachodzenia i bez poziomego przewijania (nazwa przywrócona). Pozostałych szablonów (Lullora, Nordivo, Bawiloo) z długą nazwą nie sprawdzałem.

## Premiera (drop) razem z promocją czasową (2026-12-13)
- Edytor produktu → karta „Premiera”: sekcja „Razem z promocją czasową” z maks. 5 najbliższymi zaplanowanymi promocjami. Kliknięcie ustawia datę i godzinę premiery na start promocji; zaznaczenie wynika z równości godzin, więc ręczna zmiana terminu je zdejmuje.
- Gdy promocja ma zakres „wybrane produkty” i nie obejmuje produktu, po zapisie produkt jest do niej dopisywany (`PUT /promotions/{id}` z dotychczasowymi produktami, ich własnymi rabatami i wersją, więc konflikt edycji jest wykrywany). Promocje kategorii/całego sklepu nie są zmieniane; podpowiedź mówi wtedy wprost, czy produkt dostanie rabat. Błąd dopisania nie cofa zapisu produktu (osobny komunikat).
- Poprawka: komunikat „za 3 dni i 4 godz..” bez podwójnej kropki.
- Testy: panel 143/143, build OK; Playwright: promocja PRODUCTS przez API → produkt → włączenie premiery → wybór promocji (godzina 12:00 = start) → zapis → PUT 200, produkt w promocji, `release.at` = `startsAt`; dane testowe usunięte; brak błędów strony.

## Wyszukiwarka „/” po danych sklepu; linki klient ↔ zamówienia ↔ wiadomości (2026-12-13)

- Wyszukiwarka w pasku bocznym (skrót „/”) oprócz stron panelu szuka teraz w danych: zamówienia (po numerze, kliencie, e-mailu), klienci, wiadomości z formularza, produkty (nazwa/SKU) — po kilka wyników z każdej grupy, tylko gdy rola ma uprawnienie (ORDERS_READ / CUSTOMERS_READ / PRODUCTS_READ). Korzysta z wyszukiwania istniejących list (bez nowego API), z opóźnieniem 250 ms i odrzucaniem spóźnionych odpowiedzi; strzałki + Enter działają jak wcześniej. `AppShellComponent` dostał ogólne wejście `search` (dostawca wyników `SearchHit`), a lista wyników jest szersza od paska.
- Wiadomość: „Zamówienie nr …” jest linkiem do listy zamówień z tym numerem w wyszukiwarce.
- Karta klienta: pod podsumowaniem linki „Wszystkie zamówienia”, „Wiadomości od klienta”, „Napisz e-mail”.
- Sprawdzone (Playwright): „1001” → Zamówienie #1001 (Anna Testowa · 164,00 zł · Nowe), „anna.testowa” → zamówienie + klient, „kubek” → produkt, „zamów” → strony panelu; Enter na kliencie otwiera jego kartę z linkami; bez błędów. Testy panelu 143/143, build OK.

## Dzwonek z prawdziwymi powiadomieniami sklepu; liczniki odświeżają się same (2026-12-13)

- **Backend:** nowy moduł `activity` (tylko odczyt, bez migracji) — `GET /api/v1/tenants/{t}/activity` (`STORE_READ`). Zbiera z istniejących tabel: nowe zamówienia (status NEW, 14 dni), zwroty/reklamacje czekające na decyzję, nieudane płatności online przy nieopłaconych zamówieniach (14 dni), nieprzeczytane wiadomości z formularza kontaktowego, warianty w sprzedaży z niskim stanem (ta sama reguła co „Do uzupełnienia”). Każdy rodzaj tylko gdy rola ma uprawnienie (ORDERS_READ / CUSTOMERS_READ / PRODUCTS_READ). Maks. 30 pozycji, od najnowszych. Bez adresów i treści wiadomości poza krótkim podglądem tematu.
- **Panel:** w sklepie dzwonek pokazuje te zdarzenia (ikona i kolor wg rodzaju, opis, czas względny z pełną datą w podpowiedzi, kwota zamówienia, kropka „nowe”); klik otwiera zamówienie / wiadomość / zwroty / produkt. Licznik = zaproszenia + zdarzenia nowsze niż ostatnie otwarcie dzwonka (znacznik w localStorage przeglądarki, per sklep). Zaproszenia do zespołów zostały — w osobnej sekcji.
- Liczniki (wiadomości w menu, dzwonek) odświeżają się co 60 s, gdy karta jest widoczna, i od razu po powrocie do karty — nie tylko przy zmianie strony.
- Sprawdzone: `StoreActivityIT` (zamówienie i wyprzedany produkt w feedzie, opis „Ewa Nowak · 2 szt.”, po przyjęciu do realizacji zamówienie znika, obcy sklep 403/404) + `ModularityTests` — przechodzą. Testy panelu 143/143, build OK. Playwright na dev: 5 zdarzeń, licznik „Powiadomienia (5)” znika po otwarciu, klik prowadzi do zamówienia; bez błędów strony.

## Menu „⋯” w wierszach wszystkich list; linki klient → zamówienia / wiadomości (2026-12-13)

- **Zamówienia:** Otwórz, Przyjmij do realizacji (nowe), Oznacz jako opłacone (nieopłacone), Oznacz jako wysłane (nowe/w realizacji), Oznacz jako zrealizowane (wysłane), Napisz do klienta (mailto z tematem „Zamówienie #N”), Kopiuj numer. Akcje z wiersza idą tą samą ścieżką co akcje zbiorcze (wspólne `apply`).
- **Klienci:** Otwórz profil, Zamówienia klienta, Wiadomości od klienta, Napisz e-mail, Dodaj tag (okno tagu dla jednej osoby).
- **Kody rabatowe:** Edytuj, Kopiuj kod, Usuń (z potwierdzeniem).
- **Strony i blog:** Edytuj, Usuń (z potwierdzeniem; dokumentów prawnych nie da się usunąć z menu).
- Nowy parametr `?szukaj=` na listach Zamówienia i Wiadomości (wypełnia wyszukiwarkę; w Wiadomościach przełącza na „wszystkie”), używany przez linki z klienta.
- Sprawdzone (Playwright, na danych testowych w dev: klient, zamówienie #1001, metoda dostawy, kod TESTMENU10): menu w 5 listach otwiera się przy przycisku, „Zamówienia klienta” → lista z 1 zamówieniem, „Wiadomości od klienta” → wyszukiwarka z e-mailem; bez błędów strony. Testy panelu 143/143, build OK.

## Lista promocji: menu „⋯” i podpięte produkty/kategorie (2026-12-13)

- Każda karta promocji ma menu „⋯”: Edytuj/Otwórz, Utwórz podobną (`nowa?z=<id>`, formularz wypełniony ustawieniami), Zakończ teraz (tylko trwająca), Usuń (tylko gdy backend pozwala — `deletable`: zaplanowana albo zakończona ponad 30 dni temu; z potwierdzeniem).
- Zamiast samego „N produktów” karta pokazuje miniatury (do 4) i nazwy podpiętych produktów („… i N więcej”), a przy kategoriach — chipy z nazwami (+N). Cały sklep: „Cały sklep · N produktów w sprzedaży”.
- Poprawka: menu w kontenerze z `transform` otwierało się w złym miejscu (fixed liczony względem przesuniętego rodzica) — wyśrodkowanie flexem.
- Sprawdzone (Playwright): menu tuż pod przyciskiem, pozycje Edytuj | Utwórz podobną | Usuń dla zaplanowanej, „Utwórz podobną” wypełnia nazwę, usunięcie 204, brak przewijania w poziomie na 390 px, bez błędów.

## Edytor produktu: przyciski „Zapisz jako szkic” / „Opublikuj” i sprawdzanie braków przed publikacją (2026-12-13)

- Nowy produkt: w nagłówku zawsze „Anuluj”, „Zapisz jako szkic” i „Opublikuj” zamiast paska „Niezapisany produkt / Odrzuć / Dodaj produkt”. Pasek niezapisanych zmian pokazuje się tylko przy edycji istniejącego produktu.
- Istniejący szkic ma w nagłówku przycisk „Opublikuj”.
- Przy publikacji (nowy produkt albo zmiana statusu na Aktywny) panel sprawdza: brak zdjęć, brak kategorii, brak lub bardzo krótki opis (<30 znaków), stan 0 we wszystkich wariantach bez sprzedaży na zamówienie. Gdy czegoś brakuje — okno „Opublikować z brakami?” z listą i przyciskami „Uzupełnię” / „Opublikuj mimo to”.
- Wyjście z niezapisanego nowego produktu: okno „Wyjść bez zapisywania?” (Zostań / Zapisz jako szkic / Wyjdź bez zapisu). Strażnik `unsavedChangesGuard` przekazuje teraz docelowy adres w zdarzeniu `sv-unsaved-attempt`.
- Sprawdzone: testy panelu 143/143, build OK; Playwright — okno braków pokazuje 4 pozycje, okno wyjścia działa, zapis szkicu 201 i przejście do edycji, przycisk „Opublikuj” przy szkicu; bez błędów strony.

## Formularz kontaktowy w sklepie i skrzynka „Wiadomości” w panelu; menu akcji w produktach; stałe nagłówki popupów (2026-12-13)

- **Backend (moduł `pl.shopivo.inbox`, migracja V57):** tabele `store_messages` i `store_message_replies` z RLS (`tenant_id`). `StoreMessages` obsługuje:
  - przyjęcie wiadomości z walidacją (imię i temat bez znaków nowej linii, e-mail, wiadomość 10–5000 znaków, opcjonalnie telefon i numer zamówienia);
  - listę z filtrami (otwarte / nieprzeczytane / bez odpowiedzi / z odpowiedzią / archiwum) i wyszukiwaniem;
  - liczniki; otwarcie oznacza wiadomość jako przeczytaną;
  - odpowiedź, oznaczenie jako nieprzeczytana, archiwum, usunięcie (z wpisem w audycie).
- **API sklepu `POST /api/v1/storefront/contact`:** wymaga nagłówka `X-Requested-With` i opublikowanego sklepu (albo podglądu), CAPTCHA, limitów (5 na 30 min z jednego IP, 3 na godzinę z jednego adresu e-mail w sklepie) i pola-pułapki `website`; odpowiada 202.
- **API panelu `/api/v1/tenants/{id}/messages`:** odczyt z uprawnieniem `CUSTOMERS_READ`, odpowiedź, archiwum i usuwanie z `CUSTOMERS_WRITE`.
- **E-maile (po zatwierdzeniu transakcji, asynchronicznie):**
  - sprzedawca dostaje powiadomienie na adres zamówień albo adres kontaktowy, z Reply-To klienta i linkiem do wiadomości w panelu;
  - klient dostaje odpowiedź od nazwy sklepu, z cytatem swojej wiadomości i Reply-To na adres kontaktowy sklepu;
  - w logach nie ma danych osobowych.
- **Sklep:** formularz `snippets/contact-form.liquid` w 4 szablonach, wyświetlany na stronie CMS ze slugiem `kontakt` (`/strona/kontakt`).
  - Pola: imię i nazwisko, e-mail, opcjonalnie telefon, numer zamówienia i temat, wiadomość, zgoda z linkiem do polityki prywatności, CAPTCHA (gdy skonfigurowana), pułapka na boty.
  - Obsługa w `shop.js` (akcja `contact`) ze sprawdzeniem pól przed wysłaniem; style we wspólnym `shared.css`.
  - Linki „Kontakt” w nagłówkach nadal prowadzą do stopki (`#contact`), bo `/strona/kontakt` dawałoby 404 w sklepach bez tej strony.
- **Panel „Klienci → Wiadomości”:**
  - lista z zakładkami Wszystkie / Nieprzeczytane / Bez odpowiedzi / Archiwum (z licznikami) i wyszukiwarką;
  - podgląd rozmowy z danymi klienta i polem odpowiedzi (Ctrl+Enter wysyła);
  - archiwizacja, oznaczenie jako nieprzeczytana, usuwanie z potwierdzeniem;
  - adres `wiadomosci/:id` dla linków z e-maili; na telefonie widać listę albo rozmowę.
- **Liczniki:** liczba nieprzeczytanych przy „Klienci” i „Wiadomości” w menu (nowe pole `badge` w `NavItem`). Na Przeglądzie w „Do zrobienia” są pozycje „Nowe wiadomości od klientów” i „Wiadomości bez odpowiedzi”.
- **Produkty:** menu „⋯” w każdym wierszu: Edytuj, Duplikuj, Aktywuj / Przenieś do szkiców / Archiwizuj, Usuń z potwierdzeniem.
- **Popupy (`sv-dialog`):** tytuł, X i przyciski na dole zostają na miejscu, przewija się tylko treść; pusta stopka jest ukryta. W edytorze produktu karta „Kategorie” ma jeden obszar przewijania.
- **Sprawdzone:**
  - backend `StoreMessagesIT` ✔ i `ModularityTests` ✔;
  - witryna 58/58 ✔, panel 143/143 ✔, build panelu i witryny ✔;
  - Playwright na pełnym stosie: formularz w podglądzie sklepu → 202 → Przegląd pokazuje 1 nową i 1 bez odpowiedzi → odpowiedź z panelu → liczniki 0. W Mailpit oba e-maile mają poprawne Reply-To;
  - 1440 px i 390 px bez poziomego przewijania i bez błędów strony; menu produktu: duplikat 201, usunięcie 200.

## Wygląd sklepu: nawigacja jak w innych sekcjach, nowa galeria szablonów, potwierdzenie zmiany szablonu (2026-12-13)

- **Nawigacja:** „Wygląd sklepu” ma podmenu w bocznym pasku („Mój szablon”, „Szablony”) i te same zakładki pod tytułem (`sv-section-tabs`), tak jak Klienci czy Strony i blog. Strona szczegółów szablonu ma nagłówek `sv-edit-header` („‹ Szablony / Nordivo”) jak inne podstrony.
- **Galeria:** u góry karta „Twój szablon” (miniatura, stan publikacji, styl, Podgląd / Dostosuj); filtry jako przyciski stylu i lista branż (`sv-select`, tylko branże, dla których jest szablon) zamiast bocznego panelu; lista „Inne szablony” z prostszymi kartami (podgląd komputer + telefon, nazwa, styl i liczba sklepów, kolory, dwuwierszowy opis, Podgląd / Wybierz). Lista cech została na stronie szczegółów.
- **Zmiana szablonu wymaga potwierdzenia** (`theme-switch-dialog.ts`, w galerii i na stronie szczegółów), gdy sklep ma już szablon: „Teraz → Nowy szablon” i opis skutków zgodny z backendem — zmienia się tylko szkic (`store_themes.draft_json`), klienci widzą stary wygląd do publikacji, produkty i treści bez zmian; sklep ma jeden dokument dopasowań (`store_templates`), więc nieopublikowane dopasowania starego szablonu zostaną zastąpione po zapisaniu zmian w nowym, a opublikowane wersje zostają w `store_template_versions`. Pierwszy wybór szablonu działa od razu, jak wcześniej.
- Sprawdzone: testy panelu 143/143 ✔, build ✔; Playwright na 1440 px i 390 px — bez poziomego przewijania, bez błędów strony; „Wybierz” otwiera okno, „Anuluj” nie wysyła `PUT /theme`.
- Uwaga: podgląd szablonu Bawiloo (grafiki `tpl:bawiloo`) przedstawia figurki łudząco podobne do znanych postaci (np. kot z czerwoną kokardą) — do sprawdzenia praw i ewentualnej wymiany grafik.

## Zespół: potwierdzenie zmiany roli z porównaniem uprawnień; nowe okno powiadomień (2026-12-13)

- **Zmiana roli wymaga potwierdzenia.** Wybór roli w wierszu członka zespołu otwiera okno „Zmienić rolę?”: osoba, rola obecna → nowa, opis roli i tabela części panelu z dostępem „teraz” i „po zmianie” (zielone — więcej dostępu, czerwone — mniej) oraz wiersz „Plan i płatności”. Przy nadaniu roli Właściciela ostrzeżenie o pełnym dostępie. Zapis (`PATCH …/members/{id}`) następuje dopiero po „Zmień rolę”; „Anuluj” przywraca poprzednią rolę w liście. Tabela korzysta z `role-access.ts` (`accessOf`, `accessChanges`) — tej samej tabeli co okno zaproszenia, odwzorowującej uprawnienia ról z backendu.
- **Powiadomienia:** nagłówek z opisem i przyciskiem zamknięcia, pusty stan z ikoną `BellCheck` w kółku („Jesteś na bieżąco”), osobny stan wczytywania.
- Sprawdzone: testy panelu 143/143 ✔ (nowy test porównania uprawnień), build ✔; w przeglądarce (Playwright, 1440 px i 390 px) wybór roli nie wysyła żądania przed potwierdzeniem, „Anuluj” przywraca rolę, potwierdzenie → `PATCH 200`. Do testu dodano lokalnie drugiego członka zespołu w bazie deweloperskiej i usunięto go po teście.

## Panel: menu akcji w tabelach i usuwanie kategorii bloga z edytora wpisu (2026-12-13)

- **Menu akcji nie jest już ucinane przez tabelę.** `sv-menu` ma tryb `floating`: panel jest ustawiany względem okna (`position: fixed`), otwiera się w górę, gdy pod przyciskiem brakuje miejsca, i podąża za przyciskiem przy przewijaniu strony lub tabeli (zamyka się, gdy przycisk zniknie z ekranu). Użyty w wierszach listy kampanii. Przy okazji naprawiony błąd: elementy menu trafiały do drugiego, ukrytego `<ng-content>` — teraz jest jeden panel.
- **Kategorie bloga z edytora wpisu.** Okno „Kategorie bloga” wydzielone do `blog-categories.ts` (dodawanie, zmiana nazwy, kolejność, usuwanie z potwierdzeniem) i dostępne z listy wpisów oraz pod polem „Kategoria” w edytorze wpisu („Zarządzaj kategoriami”). Usunięcie kategorii wybranej we wpisie czyści pole w formularzu (serwer i tak ustawia `NULL`). Strzałki kolejności zamienione na góra/dół.
- Sprawdzone: testy panelu 142/142 ✔; w przeglądarce (Playwright) menu ostatniego wiersza na 1440 px i 390 px mieści się w oknie, kontener tabeli nie przewija się w pionie; dodanie i usunięcie kategorii z edytora wpisu — `DELETE 204`, kategoria znika z listy.

## Kampanie e-mail: odbiorcy, wyniki, formatowanie, szablony, kopie (2026-12-13)

- **Grupy odbiorców (V56):** wszyscy potwierdzeni subskrybenci, klienci (co najmniej jedno nieanulowane zamówienie z tego samego adresu e-mail), osoby bez zamówień, kupujący z wybranej kategorii (z podkategoriami). Liczba odbiorców grupy na żywo (`GET /newsletter/campaigns/audience`), walidacja `INVALID_AUDIENCE`, przy wysyłce komunikat `NO_SUBSCRIBERS` dla pustej grupy. Indeks `orders (tenant_id, lower(email), created_at)`.
- **Wyniki:** linki w wysłanej kampanii (przycisk, karty produktów, linki w tekście) dostają UTM (`utm_source=newsletter&utm_medium=email&utm_campaign=<temat>`) i idą przez podpisane (HMAC) przekierowanie `GET /api/v1/storefront/newsletter/click` (limit 120 / 10 min na IP, `no-store`; podrobiony podpis → strona główna sklepu). Kliknięcia w tabeli `newsletter_clicks` (osoba × link). W panelu: kliknęli link (z % wysłanych), kliknięcia, zamówienia złożone z adresu, który kliknął, w ciągu 7 dni od pierwszego kliknięcia (bez anulowanych) i ich wartość, 20 najczęściej klikanych linków. **Nie mierzymy otwarć** (Apple Mail i inne programy otwierają wiadomości automatycznie) — panel to wyjaśnia, tak jak to, że kliknięcia mogą wykonać skanery bezpieczeństwa. Wiadomości testowe nie mają śledzonych linków. Strona kampanii odświeża się co 5 s w trakcie wysyłki.
- **Proxy sklepu (SSR):** przepuszczał nagłówek `Location` tylko dla logowania Google — kliknięcie w kampanii przez domenę sklepu dawało 302 bez celu. Teraz przepuszcza cel przekierowania z endpointu kliknięć (adres podpisany przez API).
- **Formatowanie treści:** `**pogrubienie**` i `[tekst](/adres)` (adres strony sklepu albo https; inne → `INVALID_LINK` z nazwą linku). W edytorze przyciski B i Link (wstawianie linku do strony sklepu, kategorii albo własnego adresu), podgląd pokazuje pogrubienia i linki tak jak e-mail.
- **Test na adresy:** do 3 adresów naraz (domyślnie własny), wliczane do limitu 10 testów; `INVALID_EMAIL`, `TOO_MANY_ADDRESSES`.
- **Szablony treści** przy nowej kampanii: Pusta, Nowości (→ /produkty), Promocja (→ produkty w promocji, bez podawania rabatów), Poradnik (→ /blog). Treści specyficzne dla sklepu są oznaczone «…» — panel nie pozwala wysłać kampanii, dopóki zostaje choć jedno takie miejsce (test wolno wysłać).
- **Kopia i usuwanie:** „Duplikuj” (nowy szkic „Kopia: …” z treścią, grupą, wciąż aktywnymi produktami i kopią zdjęcia) oraz „Usuń” z potwierdzeniem w edytorze i w liście (niedostępne w trakcie wysyłki).
- **Lista kampanii:** zakładki Wszystkie / Szkice / Zaplanowane / Wysłane z liczbami, kolumny grupa, wysłano, kliknęli (z %), zamówienia z wartością, menu akcji. Naprawione poziome przewijanie strony na telefonie (element `sr-only` uciekał z przewijanej tabeli).
- **Wydajność wysyłki:** karty produktów, sklep i dane kampanii liczone raz na kampanię w partii, a nie dla każdego odbiorcy; status subskrypcji sprawdzany w tym samym zapytaniu co kolejka.
- **Testy (uruchomione):** backend `CampaignsIT` 3/3 (nowy test: grupy, formatowanie, test na 2 adresy, wysyłka do klientów, 2 kliknięcia → 302 z UTM, podrobiony link, zamówienie po kliknięciu → wynik, kopia ze zdjęciem, usunięcie), `CampaignTextTest` 2/2, `NewsletterIT` 2/2, `CartRecoveryIT` 1/1, `ModularityTests` 2/2; panel Vitest 142/142; witryna 58/58; build panelu ✔. E2E w Chromium na lokalnym stosie: szablon → uzupełnienie → pogrubienie i link z paska → zdjęcie → grupa „Klienci” (0 z 2) → test na 2 adresy (Mailpit) → wysyłka → 2 kliknięcia przez domenę sklepu (302 z UTM), podrobiony podpis → strona główna → wyniki w panelu → lista → kopia; telefon 390 px bez poziomego przewijania, 0 błędów konsoli.
- **Czego nie sprawdzono:** wyglądu e-maila w prawdziwym Gmailu, Outlooku i w trybie ciemnym — w tym środowisku nie ma tych programów; sprawdzony jest tylko HTML w Mailpit. Atrybucja zamówień jest przetestowana testem integracyjnym, nie w E2E (lokalny sklep nie ma zamówień).

## Kampanie e-mail: profesjonalny edytor, zdjęcie, produkty, planowanie (2026-12-12)

- **Backend (V55):** kampania ma zdjęcie główne (media `CAMPAIGN`, 1 zdjęcie, opis alt zachowywany przy wymianie), do 4 aktywnych produktów (walidacja `TOO_MANY_PRODUCTS` / `INVALID_PRODUCT`) i status `SCHEDULED` z `scheduled_at` (min. 5 min, maks. rok naprzód; `INVALID_SCHEDULE`). Nowe endpointy: `POST/PUT/DELETE /newsletter/campaigns/{id}/image`, `POST /{id}/schedule`, `POST /{id}/unschedule`. Zadanie wysyłki (ShedLock `newsletter.send`) najpierw uruchamia zaplanowane kampanie, które nadeszły. Zaplanowanej kampanii nie da się edytować — trzeba cofnąć do szkicu.
- **E-mail:** zdjęcie nad nagłówkiem i karty produktów po 2 w wierszu (zdjęcie, nazwa, aktualna cena — bez starej ceny i rabatu, zgodnie z Omnibusem; „od” przy różnych cenach wariantów, link do produktu).
- **Panel — nowy edytor kampanii:** nagłówek z okruszkami i statusem; karty „Odbiorcy” (liczba potwierdzonych, ostrzeżenie przy zerze), „Skrzynka odbiorcza” (nadawca, temat i zajawka z licznikami, podgląd wiersza w skrzynce), „Treść” (zdjęcie przeciągnij-upuść z opisem, nagłówek, tekst z licznikiem słów, przycisk z listą stron sklepu: strona główna, wszystkie produkty, promocje, kategorie albo własny adres), „Produkty” (wyszukiwarka, maks. 4, ostrzeżenie o nieaktywnych); kolumna „Wysyłka” (test do siebie, Od razu / Zaplanuj z szybkimi terminami, okno potwierdzenia z podsumowaniem, cofnięcie do szkicu, postęp i statystyki); podgląd wierny układowi e-maila z przełącznikiem komputer/telefon. Lista kampanii pokazuje termin zaplanowanej wysyłki.
- **Naprawione przy okazji:** filtr limitu rozmiaru żądań przepuszczał 11 MB tylko dla zdjęć produktów i importu CSV — zdjęcia bloga, kategorii i szablonu (oraz kampanii) były odrzucane powyżej 1 MB („Przesłane dane są za duże”); teraz wszystkie endpointy uploadu mają limit 11 MB (test `RequestSizeLimitFilterTest`). Edytor bloga i kampanii obiecywał WebP, którego serwer nie obsługuje — komunikaty i `accept` poprawione na JPG/PNG. Po pierwszym zapisie nowej kampanii zmienia się tylko adres (bez ponownego tworzenia strony), więc trwający upload zdjęcia nie ginie.
- **Testy:** CampaignsIT 2/2 (nowy scenariusz: zdjęcie, produkty, walidacje, planowanie, cofnięcie, uruchomienie przez zadanie, treść e-maila), NewsletterIT, BlogIT, ContentIT, CatalogIT, ThemeIT, ModularityTests, RequestSizeLimitFilterTest — ✔; panel 136/136, build ✔. E2E (Playwright): nowa kampania → zdjęcie → 3 produkty → przycisk → zapis → opis zdjęcia → planowanie i podgląd telefonu; widok 390 px bez poziomego przewijania; 0 błędów konsoli; test wysłany do Mailpit wygląda jak podgląd.

## Panel: spójne nazwy importu i eksportu (2026-12-12)

- Klienci: przyciski „Eksportuj” / „Importuj” nazywają się teraz „Eksportuj CSV” / „Importuj CSV”, tak jak w Produktach. Okno eksportu ma tytuł „Eksportuj klientów do pliku CSV”.
- Panel (Vitest): 134/134 ✔. Build ✔.

## Blog: przełącznik „Blog w sklepie” i dopracowanie wyglądu listy (2026-12-12)

- **Przełącznik.** Sprzedawca może wyłączyć blog na karcie „Blog w sklepie”, na górze zakładki Blog. Ustawienie trzyma nowa tabela `blog_settings` (migracja `V54`, z RLS). Brak wiersza oznacza blog włączony, więc istniejące sklepy niczego nie tracą.
- **Co się dzieje po wyłączeniu:**
  - API sklepu zwraca 404 dla `/posts` i `/posts/{slug}`;
  - `/blog-categories` zwraca pustą listę;
  - mapa strony nie zawiera wpisów ani `/blog`;
  - `store.blog` i `store.blogEnabled` mają wartość `false`.
- **Witryna przy wyłączonym blogu:**
  - `/blog` i wpisy zwracają 404;
  - linki do bloga w nagłówku i stopce szablonu (bloki z adresem `/blog…` i listy linków) nie są pokazywane.
- **Panel:**
  - wpisy zostają w panelu i można je dalej pisać;
  - edytor wpisu ostrzega, że klienci zobaczą je dopiero po włączeniu bloga.
- **Wygląd listy:**
  - liczniki statusów są plakietkami w `sv-tabs` (nowe opcjonalne pole `count`);
  - zakładki i filtry stoją w jednym bloku, jak na liście produktów;
  - filtr kategorii, kategoria w edytorze wpisu i „Styl akapitu” w pasku edytora używają `sv-select` zamiast natywnego `<select>`.
- **Testy (uruchomione):**

| Zestaw | Wynik |
|---|---|
| BlogIT | 2/2 ✔ (wyłączenie i ponowne włączenie, sitemap, brak dostępu dla innego konta) |
| ContentIT, StorefrontIT, ThemeIT, ModularityTests | ✔ |
| Witryna (Vitest) | 58/58 ✔ (+1: ukrywanie linków do bloga) |
| Panel (Vitest) | 134/134 ✔ |
| Build panelu i witryny | ✔ |
| E2E w Chromium | `/blog` 200 → wyłączenie → 404 → włączenie → 200; brak błędów JS; brak poziomego przewijania na telefonie |

## Blog sklepu — edytor wpisów, planowanie publikacji i nowy wygląd w 4 szablonach (2026-12-12)

**Backend**
- Migracja `V53__blog.sql` dodaje tabelę `blog_categories` (z RLS po `tenant_id`) oraz nowe kolumny wpisów: okładka, kategoria, autor (tekst), tagi, polecane produkty, `scheduled_at`. Dochodzi też status `SCHEDULED` i właściciel mediów `POST`.
- `Content`:
  - zdjęcia wpisu: wgrywanie, alt i usuwanie; zdjęcia, z których tekst już nie korzysta, są usuwane przy zapisie;
  - walidacja okładki, kategorii, tagów (maks. 10), produktów (maks. 8) i daty planowania;
  - liczniki statusów.
- `ScheduledPostsJob` publikuje wpisy zaplanowane, gdy nadejdzie ich termin. Do tego czasu witryna i tak pokazuje wpis, którego termin minął.
- Endpointy panelu: `/content/counts`, zdjęcia wpisu, CRUD i kolejność kategorii bloga. Endpointy witryny: `/posts?category=&tag=` i `/blog-categories`.
- `PublicContent` zwraca dla wpisu okładkę, zdjęcia, kategorię, autora, tagi, czas czytania, polecane produkty i „Czytaj też”.

**Panel**
- Nowa lista bloga:
  - zakładki statusów z licznikami z serwera, wyszukiwanie, filtr kategorii;
  - miniatury okładek, kropki statusu, stronicowanie;
  - okno „Kategorie bloga” (dodaj, zmień nazwę, kolejność, usuń).
- Nowy edytor wpisu (`blog/nowy`, `blog/:id`):
  - okładka przeciągnij-i-upuść z tekstem alternatywnym; tytuł, adres, zajawka; podgląd; liczba słów i czas czytania; panel SEO;
  - w tekście: cytaty, zdjęcia z podpisem i trybem „szeroko” oraz karty produktów (z ostrzeżeniem, gdy produkt jest nieaktywny);
  - publikacja „od razu” albo „zaplanuj” (data i godzina w czasie polskim, szybkie wybory, walidacja);
  - kategoria z tworzeniem w locie, tagi, autor, do 8 polecanych produktów;
  - ochrona przed utratą niezapisanych zmian.
- Stare adresy edycji wpisów przekierowują do nowego edytora.

**Witryna (Nordivo, Lullora, Velmira, Bawiloo)**
- Wspólne snippety: `shop-post-card`, `shop-blog-filters`, `shop-blog-list` (wyróżniony pierwszy wpis), `shop-article` i `shop-rich-embed`. Każdy szablon nadaje im własny wygląd przez zmienne `--shop-*`.
- Lista bloga: filtry kategorii i tagów, stronicowanie zachowuje filtry.
- Artykuł: meta (kategoria, autor, data, czas czytania), okładka, cytaty, zdjęcia z podpisami, karta produktu w tekście z „Do koszyka”, tagi, „Polecane w tym wpisie”, „Czytaj też”.
- Karta produktu w tekście pokazuje tylko cenę bieżącą. Produkty nieaktywne lub nieznane nie są wyświetlane.
- SEO: `og:type=article`, `og:image`, `article:published_time` i JSON-LD `BlogPosting`.

**Testy (uruchomione)**

| Zestaw | Wynik |
|---|---|
| Backend: BlogIT (nowy) | 2/2 ✔ |
| Backend: ContentIT, StorefrontIT, ModularityTests | ✔ |
| Panel (Vitest) | 134/134 ✔ (+2 testy edytora: parsowanie i round-trip zdjęcia, produktu i cytatu) |
| Witryna (Vitest) | 57/57 ✔ (+2 testy bloga we wszystkich szablonach) |
| Typecheck i build witryny, build panelu | ✔ |

Ręczne E2E w Chromium objęło utworzenie wpisu z okładką, zdjęciem, cytatem, kartą produktu i polecanymi produktami, wpis zaplanowany, listę, kategorie oraz widok witryny we wszystkich 4 szablonach (także mobilnie). Nie było błędów JS.

**Ograniczenia**
- Adres wpisu jest skracany do limitu z panelu SEO.

## Panel: kalendarz okazji — własna ilustracja każdej okazji i okno „Wszystkie okazje” (2026-12-12)

- Każda z 25 okazji ma własną płaską ilustrację w grafice promocji (`features/promotions/promo-figures.ts`): Mikołaj (Mikołajki), choinka z prezentami (Święta), prezenty z metką „%” (wyprzedaż poświąteczna), bałwan (zimowa wyprzedaż), babcia i dziadek, serce ze strzałą (Walentynki), tulipany (Dzień Kobiet), doniczka ze stokrotką (wiosna), koszyk z pisankami i zajączkiem (Wielkanoc), grill z flagą (Majówka), bukiet róż (Dzień Matki), balony (Dzień Dziecka), koszula z krawatem (Dzień Ojca), parasol plażowy (lato), plecak z ołówkiem (szkoła), pad (Dzień Chłopaka), dynia z nietoperzami (Halloween), torba 11.11, torby zakupowe (Black Week), metka (Black Friday), laptop z koszykiem (Cyber Monday), kalendarz z weekendem, stoper z błyskawicą (flash sale), tort (urodziny sklepu), wózek (wyprzedaż). Kolory biorą się ze stylu okazji; Mikołajki dostały jasne tło, żeby czerwony Mikołaj był widoczny.
- `promo-art.ts`: ilustracja stoi obok rabatu (wersja pozioma) albo nad nim (kwadrat); duże motywy tła (słońce, księżyc, koła…) są przy niej pomijane, drobne (śnieg, konfetti, serca) przygaszone; rabat zmniejsza się tak, żeby nie nachodził na ilustrację. Ta sama grafika trafia do pobieranego PNG.
- Kalendarz na stronie promocji: 4 najbliższe okazje i przycisk „Wszystkie okazje (25)”, który otwiera okno z całym rokiem i okazjami bez daty (opis, termin, „Zaplanuj promocję”).
- Sprawdzone: testy panelu 132/132, build OK, galeria wszystkich 25 grafik (poziome i kwadratowe) bez nachodzenia tekstu, w panelu okno pokazuje 25 okazji, brak błędów JS, na telefonie (390 px) brak poziomego przewijania.

## Panel: nowy układ dodawania i edycji produktu (2026-12-12)

- **Zapis od razu widoczny:** przy nowym produkcie nagłówek ma „Anuluj” i „Dodaj produkt”. Po pierwszej zmianie przejmuje je pasek niezapisanych zmian, więc przycisk nie jest dublowany, a blokada wyjścia z niezapisanym formularzem dalej działa.
- **Zdjęcia:** puste pole na zdjęcia ma jedną linię (ikona, opis, „Wybierz zdjęcia”) zamiast wysokiego pola na pół ekranu.
- **Cena:** cena, cena przed obniżką i koszt zakupu w jednym rzędzie; zysk, marża i najniższa cena z 30 dni (Omnibus) w jednym szarym pasku pod nimi zamiast pustych „—”.
- **Magazyn:** podpowiedzi w polach SKU i EAN; przełączniki „Śledź stan” i „Sprzedawaj, gdy brak” z krótkim opisem; „Ilość na start” obok, bez szarej ramki.
- **Warianty:** jedno zdanie opisu zamiast dwóch. Gdy branża sklepu nie ma własnych zestawów, pierwsze podpowiedzi to uniwersalne: kolory, rozmiary, wymiary, liczba sztuk (a nie rozmiary obuwia i odzieży dziecięcej).
- **Paczka:** kafelki rozmiarów czytelne w pięciu kolumnach (nazwa, waga, wymiary w osobnych liniach); przykład zawartości w podpowiedzi po najechaniu.
- **Prawy panel:** kolejność Status → Organizacja → Kategorie → Premiera → Allegro; „Nowa marka” rozwija pole dopiero po kliknięciu.
- **Podpowiedzi „?” (wszystkie strony):** zamknięte dymki nie poszerzają już strony na telefonie (strona produktu miała 584 px przy ekranie 390 px), a otwarty dymek mieści się w ekranie; dotknięcie na telefonie otwiera dymek zamiast od razu go zamykać.
- Sprawdzone na żywo: dodanie produktu z ceną i stanem, widok istniejącego produktu, telefon 390 px bez przewijania w bok. Testy panelu 132/132, build OK.

## Panel: odmiana liczebników, stronicowanie, akcje w Magazynie, szkielety i spójne formularze (2026-12-12)

- **Odmiana:** liczniki odmieniane przez `plural()` z `@shopivo/shared-ui` („3 pozycje”, „1 sklep / 2 sklepy / 5 sklepów”, „2 produkty” w zakresie kodu rabatowego). „Przedłużono o 1 dzień” w panelu operatora, podgląd importu CSV pisze „pierwsze 50 z 120”.
- **Stronicowanie:** nowy komponent `sv-pager` zamiast dziewięciu kopii stopki. Przyciski i „Strona 2 z 5” są tylko wtedy, gdy stron jest więcej niż jedna; na telefonie przyciski zwijają się do strzałek. Używają go Produkty, Zamówienia, Klienci, Newsletter, Zwroty, Magazyn, Dziennik zdarzeń i listy w panelu operatora.
- **Magazyn:** „Historia” i „Zmień stan” to teraz dwie ciche ikony z podpowiedzią, wyraźne po najechaniu na wiersz lub przy obsłudze klawiaturą (na ekranach dotykowych zawsze widoczne).
- **Szkielety ładowania:** szkielet startowy w `index.html` i szkielet „cały panel” odwzorowują prawdziwy układ: ciemna kolumna nawigacji ze stonowanym połyskiem (wcześniej jasne paski na ciemnym tle, bo jedna reguła CSS nadpisywała drugą) i biała zaokrąglona strona z kartami. Szkielet tabeli ma pasek nagłówka i wysokość wierszy jak `.sv-table`. Szkielety pojawiają się po 160 ms, więc szybkie odpowiedzi nie migają placeholderem; `prefers-reduced-motion` wyłącza animacje.
- **Formularze:** jedna etykieta (`sv-label`) i jeden styl tekstu błędu i podpowiedzi (`sv-error-text`, `sv-hint-text`) w `sv-field` i w ręcznie składanych polach (opis AI, zwrot płatności, usuwanie konta, data publikacji, promocje, domeny). Błąd pola ma `role="alert"`. Przyciski zapisu w edycji kodu rabatowego mają standardowy rozmiar. Ekran zakładania sklepu zostaje z większymi etykietami pełnoekranowego kreatora.
- Testy: panel 132/132, panel operatora 3/3; build obu aplikacji OK; zrzuty bez błędów JS.

## Panel: profesjonalne ilustracje pustych stanów (2026-12-12)

- `sv-illustration` rysuje teraz 18 własnych scen w stylu fragmentów interfejsu (karta produktu, lista zamówień, profil klienta, paczka zwrotu, opinia, newsletter, strona, sklep, drzewo kategorii, magazyn, metka promocji, kupon, zespół, wyszukiwanie, faktura, historia, przekierowanie, marka). Kolory wyłącznie z palety panelu: białe karty, szare wypełnienia i niebieski marki jako jedyny akcent, na wygaszonej siatce kropek. Warianty stanów (wysłane, szkic, odrzucone…) dostają kolorowy znaczek statusu.
- Przekierowania i historia zmian stanu korzystają z nowych scen (`redirects`, `history`). Testy panelu 132/132, build panelu i panelu operatora OK, brak błędów JS na stronach z pustymi stanami.

## Panel: ikony we wszystkich pustych stanach, szkice poza listą do uzupełnienia (2026-12-12)

- **Ikony w pustych stanach:** bloki Przeglądu („Wszystko załatwione”, „Brak zamówień w tym okresie”, „Nie masz jeszcze zamówień”, „Brak bestsellerów”, „Stany magazynowe w porządku”) i pusty wykres sprzedaży dostały ikonę na szarym kafelku. Przekierowania i historia zmian stanu w Magazynie używają teraz `sv-empty-state` z ikoną i krótkim opisem zamiast gołego tekstu.
- **Lista „do uzupełnienia”:** filtr „Tylko do uzupełnienia” w Magazynie i widżet „Niski stan” na Przeglądzie pokazują tylko warianty aktywnych produktów ze śledzonym stanem i bez sprzedaży na zamówienie (`Inventory.list`). W tabeli Magazynu szkic ma neutralną plakietkę „Szkic” zamiast czerwonego „Brak”. Test w `CatalogIT` (3/3), testy panelu 132/132, build OK.

## Panel: spokojniejszy, gęstszy wygląd i uczciwe alarmy magazynowe (2026-12-12)

- **Alarmy magazynowe tylko dla towaru w sprzedaży:** „Niski stan”, „Brak w magazynie” i „Brak lub niski stan” na Przeglądzie liczą tylko warianty aktywnych produktów ze śledzonym stanem i bez sprzedaży na zamówienie. Szkic z zerowym stanem nie jest już alarmem, a na liście produktów jego stan jest szary zamiast czerwonego. Test w `CatalogIT`.
- **Gęstość:** wiersze tabel niższe (`py-2.5` zamiast `py-3.5`, wiersz produktu 69 → ok. 57 px), karty liczb niższe, nagłówki stron 22 px, cyfry o stałej szerokości w całych tabelach. Pomiar przed zmianą pokazał, że sam tekst (13–14 px) i przyciski (32–36 px) były już w normie, więc zmiana dotyczy odstępów, a nie wielkości liter.
- **Puste stany:** kolorowe ilustracje (żółte, różowe, fioletowe akcenty) zastąpione jedną szarą ikoną na neutralnym kafelku, z małym znaczkiem stanu (szkic, wysłane itp.). Jedna zmiana w `sv-illustration`, wszystkie strony korzystają z niej automatycznie.
- **Mniej szumu:** skróty klawiszowe pod listami schowane za przyciskiem „?” (lub klawiszem ?, Esc chowa); adres sklepu bez `https://` z przyciskiem kopiowania; daty okresu porównania przeniesione do podpowiedzi przycisku okresu.
- **Telefon:** wskaźniki sprzedaży w jednym przewijanym rzędzie zwartych kafelków (100 px zamiast wysokiej siatki 2×2, etykiety w jednej linii), „Dodaj produkt” jako okrągły przycisk „+” obok powitania, mniejsze powitanie. Strona nie przewija się w poziomie.
- Sprawdzone: `ng test merchant-dashboard` 132/132, buildy panelu i admina, `CatalogIT` 3/3, zrzuty przed/po (1440 px i telefon 390 px), brak błędów JS.

## Świadomie niezrobione z listy braków (2026-12-11)

- **Redis jako pamięć sesji** — sesje są już w PostgreSQL (`user_sessions`, skrót SHA-256 tokenu), więc wiele instancji backendu działa bez zmian; cache oszczędziłby jedno zapytanie po indeksie na żądanie. Nie warto komplikować unieważniania sesji.
- **Terraform** — nie wybrano dostawcy chmury, a kodu infrastruktury nie dałoby się tu zastosować ani przetestować. Architektura docelowa jest opisana w `DEPLOYMENT.md` § 3.
- **Konwersja zdjęć do WebP** — Java ImageIO nie ma kodera WebP; biblioteka natywna (libwebp przez JNI) to ryzyko bezpieczeństwa przy obrazach od użytkowników. Lepsza droga: transformacje obrazów w CDN (np. Cloudflare Images / Polish) po wyborze dostawcy.

## Faktury VAT za abonament z konta Fakturowni operatora (2026-12-11)

- Po opłaceniu płatności za subskrypcję (zdarzenie PAYMENT_RECEIVED, asynchronicznie po zatwierdzeniu transakcji) backend wystawia fakturę VAT z konta Fakturowni operatora platformy (`BILLING_FAKTUROWNIA_DOMAIN`/`_TOKEN`; puste = wyłączone). Sprzedawca, numeracja i KSeF — z ustawień konta w Fakturowni; nabywca — „Dane firmy” sklepu; pozycja — opis płatności z okresem, kwota brutto i stawka VAT płatności. Płatności 0 zł (pełny rabat) nie dostają faktury.
- `V52__subscription_invoices.sql`: jeden wiersz na płatność (PENDING/ISSUED/FAILED, numer, link, błąd, liczba prób), RLS. Wiersz jest zajmowany przed wywołaniem Fakturowni; `oid` = id płatności z `oid_unique`, więc ponowienie nie zrobi duplikatu.
- Zadanie co 30 min ponawia nieudane próby (do 5), przerwane (PENDING > 1 h) i płatności, których zdarzenie zginęło (np. restart). Odrzucenie przez Fakturownię (422) jest ostateczne, powód zapisany.
- Moduły: publiczna fasada `invoicing.FakturowniaApi` (klient Fakturowni zostaje wewnętrzny), `subscriptions.internal.PlatformInvoices`.
- Panel → Subskrypcja → Płatności: kolumna „Faktura” z numerem i linkiem do faktury w Fakturowni.
- Sprawdzone: `SubscriptionInvoicesIT` (faktura z danymi firmy, NIP, kwotą i VAT; widoczna w panelu; brak duplikatu przy ponownym zdarzeniu i zadaniu; ponowienie po błędzie i ostateczne odrzucenie), `BillingIT` 9/9, `InvoicingIT`, `RowLevelSecurityIT`, `ModularityTests`; `ng test merchant-dashboard` 132/132, buildy panelu i admina. Nie sprawdzone na prawdziwym koncie Fakturowni (brak konta operatora).

## Testy E2E Playwright w repozytorium (2026-12-11)

- `frontend/playwright.config.ts`, `frontend/e2e/` i `npm run e2e` (`@playwright/test` 1.63.0). Testy idą przez prawdziwy panel i API na lokalnym stosie (docker compose: Postgres, Redis, Mailpit; backend z profilem dev; panel `ng serve`), bez atrap. Instrukcja: `frontend/e2e/README.md`.
- Scenariusze: (1) nowy sprzedawca — rejestracja, link potwierdzający odczytany z Mailpit, logowanie, kreator sklepu (nazwa, pominięcie branży i danych firmy, e-mail zamówień), pierwszy produkt z ceną widoczny na liście, pobranie „moich danych” jako JSON, brak błędów JS na stronie; (2) logowanie złym hasłem — komunikat i brak wejścia do panelu.
- Uruchomione tutaj dwa razy z rzędu na świeżo postawionym stosie: 2/2 i 2/2. Nie są (jeszcze) w CI — potrzebny workflow, który stawia cały stos.

## Opisy produktów pisane przez AI (2026-12-11)

- W edytorze produktu przy polu „Opis”: **„✦ Napisz opis z AI”**. Okno: cechy (jedna w linii, wstępnie wypełnione opcjami wariantów, np. „Rozmiar: S, M, L”), „dla kogo / do czego”, ton (rzeczowy / przyjazny / elegancki) i długość. Wynik pokazuje się do sprawdzenia; „Wstaw opis” / „Zastąp obecny opis” wkłada go do edytora — zapisuje się dopiero z produktem. „Napisz jeszcze raz” robi nową wersję.
- Backend: `ProductDescriptions` przez oficjalne SDK `anthropic-java` (3.21.0), model `claude-opus-5-5`, effort `medium`, `fallbacks: "default"` przy odmowie modelu. Instrukcja systemowa: tylko podane fakty (bez wymyślania parametrów, certyfikatów, cen, obietnic zdrowotnych), dane sprzedawcy w `<produkt>` traktowane jako dane, nie polecenia; format to podzbiór Markdownu, który obsługuje edytor.
- Wyłączone bez `ANTHROPIC_API_KEY` (`GET /api/v1/tenants/{t}/ai/status` → przycisk ukryty). `POST …/products/description-draft` (PRODUCTS_WRITE), limit 30/h na sklep; odmowa modelu → 422 `AI_REFUSED`, błąd usługi → 503 `AI_UNAVAILABLE`; w logach tylko klasa błędu, bez treści.
- Testy: `ProductDescriptionsIT` na lokalnej atrapie Messages API (`FakeAnthropic`): treść, model, nagłówek beta i `fallbacks`, brak id sklepu i e-maili w żądaniu, walidacja, odmowa, błąd, izolacja sklepów; `CatalogIT`, `ModularityTests`. Panel `ng test` 132/132, build OK. **Nie sprawdzone na prawdziwym API** — brak klucza w tym środowisku.

## RODO dla konta sprzedawcy: eksport danych i usunięcie konta (2026-12-11)

- **Konto → Twoje dane** w panelu: „Pobierz swoje dane” (plik JSON: dane konta, powiązane logowania Google, sklepy i role, sesje z IP i urządzeniem, ostatnie 1000 działań z dziennika) oraz „Usuń konto”. Dane sklepów (produkty, zamówienia, klienci sklepu) nie są częścią eksportu — należą do sklepu i mają własne eksporty.
- **Usunięcie** wymaga hasła (albo wpisania e-maila przy koncie tylko z Google). Członek zespołu albo współwłaściciel: natychmiast — członkostwa, tokeny, 2FA, kody zapasowe i powiązania Google są usuwane, IP i urządzenie w sesjach czyszczone, wiersz użytkownika anonimizowany (`usuniety-<id>@usuniete.invalid`, bez hasła, status DELETED; wiersz zostaje, bo wskazują na niego inne rekordy), wszystkie sesje wylogowane.
- **Jedyny właściciel sklepu** nie może usunąć konta sam (trzeba zamknąć sklep, subskrypcję i zachować faktury) — wysyła wniosek, który trafia do skrzynki wiadomości platformy w nowym temacie „Dane osobowe (RODO)” (`V51`). Obsługę (zamknięcie sklepu i anonimizację) robi zespół Sklepo ręcznie w ciągu 30 dni.
- Dziennik audytu jest celowo tylko do dopisywania (brak UPDATE/DELETE dla roli aplikacji), więc wpisy z IP zostają jako log bezpieczeństwa — do opisania w polityce prywatności (okres retencji).
- Limity: 10 prób potwierdzenia/h, 3 wnioski/dobę.
- Backend: moduł `privacy` (`AccountPrivacy`, `GET /api/v1/account/privacy/export`, `GET …/deletion`, `POST …/delete`, `POST …/deletion-request`), `UserAccounts.anonymize`. Panel: `account-privacy.ts`; admin: etykieta tematu.
- Testy: `AccountPrivacyIT` 3/3 (eksport tylko własnych danych, bez hashy; złe hasło; usunięcie członka zespołu → brak logowania, brak w zespole, dane wymazane; jedyny właściciel → wniosek w skrzynce), `ContactIT`, `AuthenticationFlowIT`, `PlatformGoogleLoginIT`, `RowLevelSecurityIT`, `ModularityTests` — przechodzą. Panel `ng test` 130/130, buildy panelu i admina OK.

## Raportowanie błędów: Sentry, opcjonalnie (2026-12-11)

- Backend: `sentry-spring-boot-4-starter` 8.68.0, aktywny tylko z `SENTRY_DSN` (bez niego nic nie jest wysyłane). Zgłaszane są błędy z poziomu ERROR (nieobsłużone wyjątki); śledzenie wydajności domyślnie wyłączone.
- Prywatność: `send-default-pii: false` plus własny filtr (`shared/config/SentryConfiguration`): z raportu znikają nagłówki, ciasteczka, treść żądania, parametry zapytania (np. tokeny), dane użytkownika i nazwa serwera; z okruszków — parametry w adresach.
- Metryki jak dotąd: Actuator + Prometheus na porcie zarządzania. Zmienne opisane w `docs/DEPLOYMENT.md` (§7).
- Testy: `SentryConfigurationTest` 2/2; `ModularityTests`, `RefundsIT` przechodzą z SDK na ścieżce klas (kontekst startuje bez DSN).

## Zwroty płatności online przez operatora (2026-12-11)

- **W szczegółach zamówienia** opłaconego online, w sekcji płatności: „Zwrócono X z Y”, lista zwrotów ze statusem i przycisk „Zwróć pieniądze” (okno z kwotą, domyślnie cała pozostała; można zwrócić część, kolejne zwroty się sumują). Po zwrocie całości status płatności zmienia się na „Zwrócone”, a w historii zamówienia pojawia się wpis z kwotą.
- **Stripe:** zwrot idzie przez API na koncie sklepu (`Stripe-Account`); z identyfikatora sesji Checkout pobierany jest `payment_intent`, potem `POST /v1/refunds` z nagłówkiem `Idempotency-Key` (= id zwrotu w Sklepo), więc ponowienie nie zwróci podwójnie.
- **Inni operatorzy** (adaptery bez zwrotów przez API): panel uczciwie pokazuje „zwróć pieniądze w panelu operatora, a potem oznacz zwrot” — nic nie jest udawane. To samo, gdy płatność przyjął inny operator niż obecnie podłączony.
- Bezpieczeństwo: kwota jest rezerwowana (wiersz PENDING pod blokadą płatności) przed wywołaniem operatora, więc dwa kliknięcia nie zwrócą więcej niż zapłacono; nieudany zwrot zapisuje się jako FAILED z powodem i nie liczy się do sumy. Uprawnienia: podgląd ORDERS_READ, zwrot ORDERS_WRITE; tenant zawsze z kontekstu, nie z żądania.
- Backend: `V50__order_refunds.sql` (RLS), `StoreRefunds`, `GET/POST /api/v1/tenants/{t}/orders/{id}/refunds`, `PaymentGateway.supportsRefunds/refund`, `StripeConnect.refund`, `Orders.recordOperatorRefund`.
- Testy: `RefundsIT` (zwrot częściowy, odrzucenie przez operatora, przekroczenie kwoty, zwrot całości → REFUNDED, ALREADY_REFUNDED, izolacja sklepów), `StripeConnectIT` rozszerzony o zwrot przez Stripe (konto, kwota, `payment_intent`), `StorePaymentsIT`, `OrdersIT`, `RowLevelSecurityIT`, `ModularityTests` — przechodzą. Panel `ng test` 128/128, build OK.

## Kolejność kategorii (2026-12-11)

- `PUT /api/v1/tenants/{id}/categories/order` (`PRODUCTS_WRITE`) ustawia kolejność jednego poziomu drzewa naraz — lista musi zawierać dokładnie wszystkie kategorie tego poziomu (inaczej 422; kategorie innego sklepu są niewidoczne przez RLS). Ta kolejność obowiązuje w menu i listach kategorii sklepu.
- Panel „Kategorie i marki”: strzałki „Przesuń wyżej/niżej” przy każdej kategorii (wyłączone na krańcach poziomu).
- Testy: `CategoryOrderIT`, `CatalogIT`, `category-order.spec.ts` (panel 126/126).

## GA4, Google Tag Manager i Piksel Meta z banerem zgody (2026-12-11)

- **Backend** (`stores.StoreTracking`, `GET/PUT /api/v1/tenants/{id}/tracking`, odczyt `STORE_READ`, zapis `MARKETING_WRITE`): tylko publiczne identyfikatory (`G-…`, `GTM-…`, numer piksela), walidowane w kodzie i w bazie (V49, RLS). Publiczne dane sklepu (`/api/v1/storefront/store`) zawierają je tylko dla opublikowanego sklepu i nigdy w podglądzie.
- **Sklep**: baner zgody (Odrzuć / Ustawienia / Akceptuję wszystkie, cele: niezbędne, analityczne, marketingowe), przycisk „Cookies” do zmiany zgody, wybór w cookie `shopivo_consent` na 180 dni. **Consent Mode v2 w trybie podstawowym**: domyślnie wszystko `denied`, żaden skrypt Google ani Meta nie ładuje się przed wyborem; zgoda analityczna → GA4/GTM, marketingowa → także `ad_storage`, `ad_user_data`, `ad_personalization` i Piksel Meta. Wycofanie zgody aktualizuje stan i usuwa cookies `_ga*`, `_fbp`, `_gcl_*`.
- Zdarzenia e-commerce: `view_item`, `add_to_cart`, `view_cart`, `begin_checkout`, `purchase` (GA4 przez gtag, GTM przez `dataLayer` z `ecommerce`, Meta: ViewContent, AddToCart, InitiateCheckout, Purchase z `eventID` zamówienia); zakup raportowany raz na przeglądarkę.
- CSP strony rozszerzana tylko w sklepach z tagami i tylko o hosty używanych narzędzi; skrypty inline nadal zabronione — tagi GTM typu „Niestandardowy kod HTML” nie działają (opisane w panelu).
- **Panel**: Integracje → „Google Analytics 4”, „Google Tag Manager”, „Piksel Meta” (instrukcja, walidacja, zapis/odłączenie, status na kafelku).
- Testy: `StoreTrackingIT`, `StorefrontRoutingIT`, `ModularityTests` — zielone; `tracking.spec.ts` w witrynie (55/55), `tracking-tags.spec.ts` w panelu (124/124), buildy panelu i witryny OK. Ręcznie w Chromium (Playwright, skrypt poza repo): przed wyborem 0 zapytań zewnętrznych; „tylko analityczne” ładuje wyłącznie gtag.js; „Akceptuję wszystkie” ładuje Piksel; po odświeżeniu baner się nie pokazuje, jest przycisk „Cookies”; widok 390 px bez błędów konsoli.
- Do decyzji właściciela/prawnika: treść banera i sekcji cookies w polityce prywatności sklepu (narzędzia wpisuje sprzedawca w danych do dokumentów prawnych).

## Kampanie e-mail i porzucone koszyki (2026-12-11)

- **Kampanie** (`newsletter.Campaigns`, `/api/v1/tenants/{id}/newsletter/campaigns`, uprawnienie `MARKETING_WRITE`, zapis i wysyłka wymagają funkcji planu `marketing.tools` — 402): szkic (temat, zajawka, nagłówek, treść jako zwykły tekst z akapitami, opcjonalny przycisk z adresem `/…` lub `https://…`), test na adres zalogowanego (do 10 na kampanię), wysyłka z potwierdzeniem i wersją (blokada równoległej zmiany), zatrzymanie. Odbiorcy = **tylko potwierdzeni subskrybenci (double opt-in)** w chwili wysyłki, z wyłączeniem wypisanych; lista zapisywana jako `newsletter_deliveries`. Zadanie w tle (`CampaignJobs`, ShedLock) wysyła partiami (`shopivo.newsletter.batch-size`, domyślnie 200 co `shopivo.newsletter.send-interval` = 30 s) i pomija adresy, które wypisały się w trakcie.
- Każda wiadomość marketingowa ma w stopce „Wypisz się” (podpisany token HMAC, bez bazy) oraz nagłówki `List-Unsubscribe` i `List-Unsubscribe-Post` (RFC 8058, wymagane przez Gmail/Yahoo przy masowej wysyłce). Wypisanie (`POST /api/v1/storefront/newsletter/unsubscribe` lub `/unsubscribe-one-click?t=`) zapisuje `marketing_opt_outs`, wypisuje z newslettera, zdejmuje zgodę marketingową w karcie klienta (zdarzenie `MarketingOptOut`) i trafia do audytu. Zły podpis niczego nie zmienia.
- **Porzucone koszyki** (`orders.CartRecovery`): kasa sklepu wysyła e-mail i stan zgody marketingowej przy wyjściu z pola e-mail / zmianie zgody (`PUT /api/v1/storefront/cart/contact`). Jeśli sprzedawca włączył przypomnienia (`/api/v1/tenants/{id}/marketing/cart-recovery`, domyślnie **wyłączone**, opóźnienie 1–72 h), zadanie `CartRecoveryJobs` (co 10 min) wysyła **jedno** przypomnienie na koszyk z listą produktów i przyciskiem „Wróć do koszyka” — **tylko** gdy osoba zaznaczyła zgodę w kasie (i nie wypisała się później) albo jest potwierdzonym subskrybentem, nie złożyła w międzyczasie zamówienia, a koszyk ma dostępne produkty i nie jest starszy niż 7 dni. Link `/koszyk?przywroc=…` (ważny 14 dni, tylko w tym sklepie) tworzy nowy koszyk z tymi produktami i kodem rabatowym. Statystyki 30 dni: wysłane i zamówione z przywróconych koszyków.
- Migracja V48 (kampanie, doręczenia, `marketing_opt_outs`, kolumny kontaktu w `carts`, `cart_recovery_settings`, RLS).
- **Panel**: Klienci → „Kampanie e-mail” (lista ze statusem i liczbą wysłanych, edytor z podglądem w układzie e-maila, test, wysyłka z potwierdzeniem, pasek postępu, zatrzymanie) i „Porzucone koszyki” (włącznik, opóźnienie, zasady zgody, statystyki).
- Testy: `CampaignsIT` (blokada planu, walidacja przycisku, brak odbiorców, test, izolacja sklepów, wysyłka partiami tylko do potwierdzonych, nagłówki, wypisanie one-click i linkiem), `CartRecoveryIT` (domyślnie wyłączone, plan, walidacja, zgoda vs brak zgody, opóźnienie, jedno przypomnienie, przywrócenie koszyka, obcy sklep), `NewsletterIT`, `ModularityTests`, `EmailTemplatesTest` — zielone; panel 123/123 (`campaigns.spec.ts`), build OK. `shop.js` (wysyłka kontaktu i przywracanie) sprawdzony składniowo, bez testu przeglądarkowego.
- Do zrobienia przez właściciela: produkcyjny SMTP z SPF/DKIM/DMARC dla domeny nadawcy — bez tego masowe wysyłki trafią do spamu.

## Import produktów z CSV (2026-12-11)

- **Backend** (`catalog.ProductImport`): `POST /products/import/preview` (sprawdza plik, nic nie zapisuje), `POST /products/import` (import), `GET /products/import/template.csv` (szablon). Uprawnienie `PRODUCTS_WRITE`, plik do 5 MB / 5000 wierszy (limit rozmiaru żądania podniesiony tylko dla tych ścieżek).
- Kolumny takie jak w eksporcie (eksport dostał kolumny `opcje` w formie `Rozmiar=M | Kolor=Biały` i `opis` zamiast `wariant`), więc wyeksportowany i poprawiony w arkuszu plik wraca importem. Nagłówki rozpoznawane bez względu na wielkość liter, polskie znaki i spacje („Cena brutto” = `cena_brutto`); separator `;`, `,` lub tabulator; UTF-8 (z BOM) albo Windows-1250. Ochrona przed formułami z eksportu (`'=`) jest zdejmowana.
- Grupowanie: te same `id_produktu` albo (bez id) ta sama nazwa = jeden produkt, każdy wiersz = wariant. Istniejące `id_produktu` lub SKU → aktualizacja (cena, cena przed obniżką, EAN, waga, stan przez korektę magazynową „Import CSV”, pola produktu podane w pliku; nowe kombinacje opcji dodają warianty; niczego nie usuwa). Nowe produkty powstają jako szkice, jeśli nie podano statusu; brakujące kategorie są tworzone.
- Walidacja per wiersz (kwoty „1 299,00 zł”, VAT 23/8/5/0/zw, status i typ po polsku lub angielsku, opcje, duplikaty SKU w pliku, warianty bez opcji, >100 wariantów); produkt z błędnym wierszem jest pomijany w całości. Import idzie produkt po produkcie — błąd jednego (np. limit planu, zajęty adres) trafia do raportu, reszta się zapisuje. Zdarzenie audytu `catalog.products.imported`.
- **Panel**: przycisk „Importuj CSV” na liście produktów → strona „Import produktów”: wybór pliku, opis kolumn, szablon, podsumowanie (wiersze, nowe, aktualizacje, błędy), lista produktów z działaniem, nowe kategorie, pomijane kolumny, wiersze do poprawy, „Importuj N produktów”, wynik.
- Testy: `ProductImportIT` (podgląd bez zapisu, tworzenie z wariantami i kategoriami, eksport → edycja → import aktualizuje ceny i stan, dodanie rozmiaru po id, plik bez nagłówka), `CatalogIT` — zielone; `product-import.page.spec.ts`, panel 119/119, build OK.

## Domeny własne sklepów (2026-12-11)

- **Backend** (`domains`): `CustomDomains` + `DomainsController` pod `/api/v1/tenants/{id}/domains` — lista (z `available`, `cnameTarget`, limitem 3), dodanie, „Sprawdź teraz”, ustawienie głównej, usunięcie. Dodanie i ustawienie domeny własnej jako głównej wymagają funkcji planu `domains.custom` (402), sprawdzanie, usuwanie i powrót do adresu platformy działają zawsze. Uprawnienie `DOMAINS_MANAGE`.
- **Cloudflare for SaaS** (`CloudflareCustomHostnames`): `POST/GET/DELETE /zones/{zone}/custom_hostnames`, certyfikat DV z walidacją HTTP. Status: `active` + SSL `active` → `ACTIVE` (domena obsługuje sklep), sam hostname aktywny → `VERIFIED` (wydawanie certyfikatu), `blocked/moved/deleted` → `FAILED`, reszta → `PENDING_VERIFICATION`. Zapisujemy rekord TXT własności i ostatni komunikat Cloudflare. Bez `CLOUDFLARE_API_TOKEN`/`CLOUDFLARE_ZONE_ID` funkcja jest wyłączona (uczciwy komunikat w panelu).
- Zadanie w tle (`DomainJobs`, ShedLock) co 2 min sprawdza domeny czekające na DNS/certyfikat, aktywne co ~6 h. Domena, która przestała działać, traci rolę głównej — wraca adres platformy.
- Routing sklepu (`StoreDomains.resolveTenant`) obsługuje domenę własną tylko gdy plan ją obejmuje; `primaryHostnames` w takim przypadku zwraca adres platformy. Normalizacja adresu (schemat, ścieżka, port, IDN → punycode), odrzucanie adresów platformy i duplikatów (także w innych sklepach i w Cloudflare — błąd 1406).
- Migracja V47 (`provider_status`, `ownership_txt_name`, `last_error`, indeks do sprawdzania).
- **Panel**: nowa strona „Domeny” (zamiast „wkrótce” w menu i w Ustawieniach): adresy z odznakami (Główna, Aktywna, Czeka na DNS, Wydawanie certyfikatu, Wymaga uwagi), rekord CNAME/TXT do skopiowania, ostrzeżenie przy domenie bez „www”, odświeżanie co 30 s gdy coś czeka, potwierdzenie usunięcia, `sv-plan-lock`.
- Testy: `CustomDomainsIT` (lokalny `FakeCloudflare`: dodanie, duplikaty, 404 przed aktywacją, aktywacja, główna, wyłączenie planu, blokada, usunięcie), `StorefrontRoutingIT`, `ModularityTests`, `GoogleSignInIT`, `TeamManagementIT` — zielone; `domains.page.spec.ts`, panel 118/118, build panelu OK.
- Do zrobienia przez operatora: konto Cloudflare z Cloudflare for SaaS, fallback origin, token. Turnstile na domenach własnych wymaga dopisania hostnamów w widgetcie (lub planu Enterprise) — bez tego formularze sklepu na domenie własnej nie przejdą CAPTCHA.

## Egzekwowanie funkcji planów (2026-12-11)

- **Wspólny mechanizm:** port `shared.plan.PlanFeatures` (implementacja w module subskrypcji, na podstawie katalogu planów
  i nadpisań per sklep) oraz adnotacja `@RequiresPlanFeature` na kontrolerach. Zmiany (POST/PUT/PATCH) poza planem →
  HTTP 402 `FEATURE_NOT_IN_PLAN`; odczyt i usuwanie/odłączanie działają zawsze, żeby po obniżeniu planu można było
  wszystko przejrzeć i wyłączyć.
- **Narzędzia marketingowe:** promocje, kody rabatowe i rabaty automatyczne — tworzenie i edycja zablokowane, a kody i
  rabaty automatyczne przestają działać w kasie (klient widzi „Nie ma takiego kodu”). Już trwające promocje czasowe
  dobiegają końca zgodnie z datami.
- **Integracje zewnętrzne:** Allegro, BaseLinker, Fakturownia — ustawienia zablokowane, synchronizacje co 15 min i
  automatyczne faktury pomijają sklep; pliki produktów (Google, Meta, Ceneo) zwracają 404.
- **Zaawansowane statystyki:** bez nich raporty sprzedaży obejmują ostatnie 62 dni (okres 30 dni i 30 dni przed nim);
  starsze okresy → 402. Panel nie wysyła takich zapytań: pokazuje informację o planie, a porównanie ze starszym
  okresem pomija z krótką notką.
- **Własna domena** — egzekwowana w module domen (patrz „Domeny własne sklepów”); **priorytetowe wsparcie** to zobowiązanie obsługi, nie blokada w kodzie.
- **Panel:** `sv-plan-lock` nad promocjami, rabatami, edytorami i integracjami poza planem — co nadal działa i
  „Porównaj plany” (albo informacja, że plan zmienia właściciel). `StoreContext.hasFeature()`.
- Testy: `PlanFeaturesIT` (402, odczyt, usuwanie, raport 60/200 dni, powrót funkcji), `DiscountCodesIT`,
  `PromotionsIT`, `BaseLinkerIT`, `AllegroIT`, `InvoicingIT`, `OrdersIT`, `ProductFeedsIT`, `ModularityTests` ✔;
  panel 115/115 (nowy `plan-lock.spec.ts`), build ✔.

## Powiadomienia o zaproszeniach w panelu i nowe szablony e-maili (2026-12-10)

- **Zaproszenia w panelu (backend, moduł `tenants`):** `GET /api/v1/invitations/mine` zwraca oczekujące zaproszenia
  zaadresowane na zweryfikowany e-mail zalogowanego użytkownika (ze wszystkich aktywnych sklepów; wyszukiwanie w
  kontekście systemowym, bo użytkownik nie jest jeszcze członkiem). `POST /api/v1/invitations/{id}/accept` i
  `…/{id}/decline` działają bez tokenu z e-maila, ale tylko dla właściciela adresu — dla innych kont odpowiedź to 404
  (bez ujawniania, że zaproszenie istnieje). Odrzucenie wycofuje zaproszenie i zapisuje audyt `team.invitation.declined`.
  Test: `TeamManagementIT.invitedUserSeesAcceptsAndDeclinesInvitationsInThePanel`.
- **Panel:** dzwonek z licznikiem w górnym pasku (lista sklepów, onboarding), w kolumnie nawigacji sklepu i w
  nagłówku mobilnym. Panel powiadomień (Popover API — nie zasłania go nawigacja) pokazuje kto zaprasza, do jakiego
  sklepu, z jaką rolą, kiedy i do kiedy zaproszenie jest ważne; „Dołącz do zespołu” od razu otwiera sklep, „Odrzuć”
  prosi o potwierdzenie. Te same karty są na stronie „Moje sklepy” i na ekranie powitalnym. Lista odświeża się przy
  otwarciu dzwonka i po powrocie do karty przeglądarki (`features/notifications/`, test `notifications-bell.spec.ts`).
- **E-maile:** nowy wspólny układ (`email/_layout.html`) i klocki (`email/_parts.html`: nagłówek, przycisk działający
  też w Outlooku, link zapasowy, tabela szczegółów, przypis, ostrzeżenie bezpieczeństwa), ukryty preheader, wersja
  mobilna, stopka z linkami do regulaminu i polityki prywatności. Wiadomości sklepu do klientów (zamówienia, zwroty,
  konto klienta, newsletter, prośba o opinię) mają nagłówek z nazwą sklepu i stopkę „Wiadomość od sklepu …, wysłana za
  pośrednictwem platformy Sklepo”; powiadomienia dla sprzedawcy (nowe zamówienie, zgłoszenie zwrotu, opinia) mają
  przycisk do panelu zamiast gołego adresu. Zaproszenie zawiera tabelę: sklep, rola, kto zaprasza, ważne do.
  Test: `EmailTemplatesTest` (podglądy HTML trafiają do `backend/target/email-preview/`).
- Testy: backend `EmailTemplatesTest` 4/4, IT z wysyłką e-maili (konta, uwierzytelnianie, kontakt, klienci,
  newsletter, zamówienia, opinie, subskrypcje, zespół) — wszystkie ✔; frontend `npm test`: panel 113/113, admin 3/3,
  witryna 52/52; build 3 aplikacji ✔.

## Panel: wykres bez nachodzących etykiet i pierwsze logowanie bez wymuszania sklepu (2026-12-10)

- **Wykres (Przegląd):** oś X pokazuje co n-tą etykietę, gdzie n wynika z szerokości wykresu i długości najdłuższej
  etykiety (np. „tydz. od 26 lut”), a ostatnia etykieta nie jest już dokładana na siłę — przy widoku tygodniowym
  etykiety nie nachodzą na siebie (`libs/shared-ui/src/lib/charts.ts`, `labelStep`).
- **Pierwsze logowanie:** konto bez sklepu trafia na ekran „Witaj w Sklepo” (`/sklepy`) z dwiema drogami:
  „Zakładam własny sklep” (kreator `/nowy-sklep`) albo „Dołączam do zespołu” — instrukcja z adresem e-mail konta,
  pole na wklejenie linku z zaproszenia (prowadzi na `/zaproszenie?token=…`, przyjęcie sprawdza serwer jak dotąd)
  i podpowiedź o ponownym wysłaniu zaproszenia. Kreator bez sklepów ma „Wróć” zamiast „Wyloguj” (wylogowanie jest
  w menu konta na ekranie powitalnym). Zabezpieczenia bez zmian: dołączenie tylko przez token z e-maila.
- Testy: panel 109/109 (nowy `store-picker.page.spec.ts` — rozpoznawanie linku zaproszenia), buildy panelu
  i platform-admin przechodzą; zrzuty ekranu powitalnego i wykresu (1100 i 700 px) sprawdzone.

## Panel: pełnoekranowa oferta po wygaśnięciu subskrypcji (2026-12-10)

Panel nie jest blokowany — po wygaśnięciu (lub zakończeniu) subskrypcji działa jak dotąd w trybie tylko do odczytu
(dane, eksporty i płatność dostępne), a sklep jest niedostępny dla klientów. Nowość: przy wejściu do takiego sklepu
pokazuje się pełnoekranowe okno `sv-subscription-offer` (`features/store/subscription-offer.ts`):
- powód („Subskrypcja wygasła” / „Okres próbny się zakończył” / „Subskrypcja zakończona”), nazwa sklepu i informacja,
  że dane są zachowane, a sklep wraca od razu po opłaceniu;
- prawdziwe plany z `GET /api/v1/plans` z przełącznikiem miesięcznie/rocznie, wyróżniony dotychczasowy plan;
- „Wybierz {plan}” prowadzi do `subskrypcja?plan=KOD&okres=MONTH|YEAR`, gdzie od razu otwiera się okno płatności tego
  planu (parametry są potem usuwane z adresu);
- osoba bez uprawnienia `BILLING_MANAGE` widzi informację, że płaci właściciel; gdy płatności online są niedostępne —
  komunikat zamiast przycisków;
- × w prawym górnym rogu, Escape lub „Przeglądaj panel w trybie tylko do odczytu” zamykają okno do końca sesji
  przeglądarki (sessionStorage, osobno dla każdego sklepu); na stronie Subskrypcja okno się nie pokazuje; baner
  „tylko do odczytu” zostaje nad stronami.
- Testy: panel 107/107 (nowy `subscription-offer.spec.ts`), build panelu przechodzi; wygląd sprawdzony na zrzutach
  (komputer i telefon, tymczasowa trasa usunięta).

## Dokumenty prawne platformy Sklepo (2026-12-10)

Strona Sklepo ma cztery dokumenty prawne pod własnymi adresami, w czarnym układzie strony (okruszki, tytuł, wersja,
lista dokumentów i spis treści z boku, osobny styl wydruku): `/regulamin`, `/polityka-prywatnosci`, `/cookies`,
`/umowa-powierzenia` (treść: `libs/landing/src/legal.ts`, widok: `legalBody` w `libs/landing/src/index.ts`).
- **Treść zgodna z działaniem platformy:** okres próbny bez automatycznego przejścia w płatny plan, ceny netto + VAT,
  zmiana planu (wyższy od razu z dopłatą, niższy od końca okresu), anulowanie do końca opłaconego okresu, 7 dni karencji,
  potem panel tylko do odczytu i sklep niedostępny z zachowaniem danych; role w zespole; Sklepo jako administrator danych
  sprzedawców i podmiot przetwarzający dane klientów sklepów (art. 28 RODO); retencja: niepotwierdzone konta 30 dni,
  dziennik zdarzeń 2 lata, sesje 12 h / 7 dni / maks. 30 dni; środki bezpieczeństwa, które naprawdę są (Argon2,
  szyfrowanie kluczy integracji, 2FA, limity, dziennik zdarzeń, zdjęcia bez EXIF).
- **Cookies:** tylko te, które platforma ustawia: `__Host-shopivo_session`, `__Host-XSRF-TOKEN` (oba HttpOnly),
  Cloudflare Turnstile przy formularzu kontaktowym i `sv-overview-period` w localStorage panelu. Brak cookies
  analitycznych i reklamowych, więc bez okna zgody.
- **Dane operatora tylko z konfiguracji:** `shopivo.operator.*` (zmienne `SHOPIVO_OPERATOR_*`, patrz DEPLOYMENT.md) →
  publiczne `GET /api/v1/legal/operator` (backend, moduł contact) → SSR i panel. Brakująca wartość jest widoczna jako
  żółte „Uzupełnij: …”, a nad tekstem stoi „Wersja robocza”. Obecnie dane operatora i dostawców **nie są ustawione**.
- **Linki:** w stopce każdej strony Sklepo, w mapie witryny, a przy rejestracji w panelu checkbox prowadzi do
  Regulaminu, Umowy powierzenia i Polityki prywatności (także notka przy „Zarejestruj się przez Google”).
- **Do zrobienia przed startem:** uzupełnić dane firmy i dostawców; teksty wymagają przeglądu prawnika.
- Testy: storefront 52/52 (nowy test dokumentów: dane z konfiguracji, znaczniki braków, escapowanie, tylko prawdziwe
  cookies, mapa witryny), panel 104/104, `ContactIT` 3/3 (nowy test endpointu; naprawiona niestabilność — test
  dopasowywał e-mail z innego testu o tym samym temacie). Buildy storefront i panelu przechodzą.

## Panel: okna „Zaproś osobę do zespołu” i „Nowy sposób dostawy” (2026-12-09)

- **Zaproszenie do zespołu**: rola wybierana z listy z opisami (zamiast listy rozwijanej), pod nią tabela „Dostęp roli” — dla każdej części panelu: edycja / podgląd / brak, plan i płatności „tylko właściciel”. Tabela (`role-access.ts`) odzwierciedla zestawy uprawnień `StoreRole` i to, czego faktycznie wymagają kontrolery (np. promocje = `PRODUCTS_*`, wygląd i treści czytelne dla każdego z `STORE_READ`); źródłem prawdy pozostaje backend. Informacja o ważności linku (7 dni, `TenantInvitations.VALIDITY`). Test `role-access.spec.ts`.
- **Sposób dostawy**: rodzaje jako karty z ikoną i krótkim opisem, sekcja „Co zobaczy klient” (nazwa w koszyku, zamówieniu i e-mailach; cena; czas dostawy), czytelna informacja o przewoźniku z linkiem „Połącz”, przełączniki „Dostępna przy zamówieniu” i „Darmowa od …” z opisami; przycisk „Dodaj sposób dostawy” / „Zapisz zmiany”.
- Testy: `ng test merchant-dashboard` 104/104 ✔; build ✔; zrzuty obu okien sprawdzone.

## Panel: nowe kolorowe ilustracje pustych stanów (2026-12-09)

- `shared-ui/illustration.ts` zaprojektowany od nowa: 17 scen (produkty, zamówienia, klienci, zwroty, opinie, newsletter, strony, kategorie, magazyn, sklep, promocje, rabaty, zespół, wyszukiwanie, paragony, dziennik, marki) w żywych kolorach (niebieski, fiolet, róż, koral, żółty, mięta) na barwnej plamie tła; 21 wariantów stanów (np. „wysłane”, „szkic”, „odrzucone”) to ta sama scena z odznaką statusu — razem 38 nazw, API bez zmian.
- `sv-empty-state` znów pokazuje ilustrację (200 px) przy pierwszym pustym stanie; „brak wyników” wyszukiwania nadal z małą ikoną.
- Testy: `ng test merchant-dashboard` 102/102 ✔; build panelu i panelu admina ✔; arkusz wszystkich 38 ilustracji sprawdzony na zrzucie.

## Panel: Wygląd sklepu i Strony i blog — profesjonalny układ i teksty (2026-12-09)

- **Wygląd sklepu**: podgląd szablonu w ramce przeglądarki (z adresem sklepu) i telefonu, pod nim pasek „Bieżący szablon” ze statusem (kropka + data publikacji) i przyciskami „Opublikuj zmiany”/„Dostosuj”; „Ustawienia szablonu” jako lista wierszy z opisem prowadzących do edytora (strona główna, nagłówek, stopka, kolory, pozostałe strony); sekcja „O szablonie”. Usunięte zielone „Darmowy” i kolorowe odznaki.
- **Strony i blog**: dokumenty prawne bez kolorowych kafelków i pomarańczowych odznak — „wymagany” jako cichy dopisek, status jako kropka z tekstem, „Gotowe: X z 4”; „Strony informacyjne” jako osobna sekcja, gotowe wzory jako pasek „Dodaj ze wzoru”, lista w kolumnach (strona, ostatnia zmiana, status).
- **Treści wzorów stron** (O nas, Kontakt, FAQ) przepisane na rzeczowe, gotowe do publikacji teksty z danymi firmy; miejsca do uzupełnienia oznaczone „[Uzupełnij: …]”. FAQ zawiera m.in. 14 dni na odstąpienie od umowy i 14 dni na odpowiedź na reklamację.
- Dopracowane opisy: menu sklepu, przekierowania, puste stany listy stron i bloga.
- Testy: `ng test merchant-dashboard` 102/102 ✔; build ✔; zrzuty Wyglądu, Stron, Bloga i Menu sprawdzone.

## Panel sprzedawcy: spokojny styl Przeglądu w całym panelu (2026-12-09)

- Tokeny `shared-ui/theme.css`: akcent (neon/primary) przełączony z zieleni na niebieski Sklepo (#2E59AE, tekst #24478C, tło #EDF3FC), tekst na akcencie biały; fiolet zamieniony na stonowany szaroniebieski; karty z promieniem 12 px i płaską cienką obwódką zamiast cienia z fazą; zaznaczenie tekstu w kolorze #D6E4F8.
- `sv-stat-card`: bez kolorowych kafelków z ikonami — etykieta, liczba, zmiana (jak KPI na Przeglądzie).
- `sv-empty-state`: zamiast dużych ilustracji mała ikona w ramce, tytuł i opis.
- Statusy zamówień jak na Przeglądzie (Nowe — żółty, W realizacji — niebieski, Wysłane — szaroniebieski); pozostałe zielone akcenty (konta przewoźników, płatności, awatary) na niebiesko.
- Zmiana tokenów dotyczy też panelu administratora (wspólne `shared-ui`); witryna i strona główna platformy bez zmian.
- Testy: `ng test merchant-dashboard` 102/102 ✔; build `merchant-dashboard` i `platform-admin` ✔; zrzuty 36 widoków panelu sprawdzone ręcznie.

## Kreator „Nowy sklep” po zalogowaniu w kolorach marki (2026-12-06)

- Kreator tworzenia sklepu (`/nowy-sklep`) i wybór sklepu nie używają już zielonego akcentu. Używają tego samego fioletu co artykuły bloga (`#8b2cf5`, aktywny punkt spisu treści). Zmienne `primary`, `neon` i `success` są nadpisane tylko w tych dwóch widokach, w `apps/merchant-dashboard/src/styles.css`.
- Pasek postępu („Krok X z 4”) ma ten sam gradient logo co pasek czytania artykułu. Powitanie, „Adres jest wolny”, ukończone kroki i przycisk „Utwórz sklep” są fioletowe. „Dalej” pozostaje czarny.
- Sprawdzone: build panelu, testy 101/101, zrzut ekranu w przeglądarce (nowe konto → `/nowy-sklep`).

## Logowanie przez Google do panelu sprzedawcy (2026-12-06)

- Łączenie kont (sprawdzone testem `googleSignInJoinsTheAccountMadeWithAPasswordForTheSameEmail`): jeśli ktoś założył konto e-mailem i hasłem, a potem loguje się przez Google z tym samym, zweryfikowanym przez Google adresem (wielkość liter bez znaczenia), trafia do tego samego konta, a nie do nowego. Dane konta zostają jego własne, hasło dalej działa, a kolejne logowania idą już po identyfikatorze Google. Jeśli konto z tym adresem założył ktoś inny, z własnym hasłem i bez potwierdzenia e-maila, to po zalogowaniu się właściciela skrzynki przez Google tamto hasło przestaje działać (ochrona przed przejęciem konta). Konto założone tylko przez Google dostaje hasło przez „Nie pamiętasz hasła?”.

- **Wcześniej:**
  - przycisk „Zaloguj się przez Google” (oraz „Załóż konto przez Google”) i cały przepływ OAuth już istniały;
  - przycisk działał tylko z profilem `google` i zmiennymi `GOOGLE_CLIENT_ID/SECRET`, więc w praktyce był niewidoczny.
- **Teraz:** klient OAuth platformy ustawia się w panelu admina (**Logowanie przez Google**, `/logowanie-google`):
  - przełącznik, Client ID i Client secret;
  - adres przekierowania do skopiowania i instrukcja dla Google Cloud Console.
- **Przechowywanie:**
  - migracja `V46__platform_login_providers.sql`;
  - sekret szyfrowany AES-256-GCM (`SecretEncryptor`, AAD `platform-login-provider:google`), nigdy nie wraca do przeglądarki;
  - puste pole zachowuje zapisany sekret, a zmiana Client ID wymaga nowego sekretu.
- **Uprawnienia:** zmiany tylko `PLATFORM_ADMIN`. Każdą zmianę zapisuje dziennik zdarzeń (`platform.login_provider.updated`).
- **`PlatformGoogleLogin`:**
  - dynamiczne `ClientRegistrationRepository` — konfiguracja z panelu działa od następnego logowania, bez restartu;
  - bez zapisu w panelu używa zmiennych środowiskowych, jeśli są;
  - endpointy Google (token, JWKS, userinfo) konfigurowalne, żeby testy mogły użyć atrapy.
- **Bezpieczeństwo przepływu:**
  - authorization code z **PKCE (S256)**, jednorazowy `state`, `nonce`;
  - podpis ID tokenu sprawdzany przez JWKS Google;
  - przyjmowany tylko potwierdzony e-mail, a dalej obowiązuje MFA, jeśli konto ją ma.
- **Brak konfiguracji:**
  - `/api/v1/auth/providers` zwraca `[]` i panel nie pokazuje przycisku;
  - stary link prowadzi na `/logowanie?blad=oauth-wylaczone` z komunikatem.
- **Testy:**
  - nowy `PlatformGoogleLoginIT` z atrapą Google (podpisany RS256 ID token, JWKS, userinfo);
  - sprawdza walidację, brak uprawnień sprzedawcy, ukrycie sekretu, przekierowanie z PKCE, zalogowanie z ciasteczkiem sesji, jednorazowość `state`, odrzucenie niepotwierdzonego e-maila i wyłączenie;
  - `FakeGoogle` podpisuje teraz tokeny prawdziwym kluczem RSA.
- **Przeglądarka:**
  - admin zapisuje klucze;
  - na `/logowanie` pojawia się przycisk;
  - kliknięcie prowadzi do `accounts.google.com` z `redirect_uri` `http://localhost:4200/api/v1/auth/oauth2/callback/google` i PKCE;
  - testowe klucze potem usunięte z bazy deweloperskiej.
- **Do zrobienia przez właściciela:** utworzyć klienta OAuth w Google Cloud, wpisać adres przekierowania z panelu, a Client ID i sekret wkleić w panelu admina.

## Blog: kolejność – popularne poradniki na początku (2026-12-06)

- **Problem:** lista sortuje się po dacie publikacji, więc 10 nowych poradników z V43 zajęło całą pierwszą stronę i zepchnęło najpopularniejsze 20.
- **Migracja `V45__blog_guides_3_order.sql`:**
  - nowe poradniki dostają daty tuż przed najstarszym z pozostałych artykułów, w kolejności 21 → 30;
  - zmienia tylko te, które wciąż są nowsze od tamtych, więc data ustawiona w panelu admina zostaje.
- **Wynik:**
  - strona 1: wyróżniony „Jak założyć…” i 9 pierwszych poradników;
  - strona 3: ostatni ze starych, potem poradniki 21–28;
  - strona 4: poradniki 29–30.
- **Testy:** `PlatformBlogIT` sprawdza kolejność (2/2). Wszystkie strony sprawdzone w przeglądarce.

## Blog: okładki poradników 21–25 (2026-12-06)

- 5 zdjęć od właściciela, przycięte do 1200 × 675 WebP w `libs/landing/assets/blog/`:
  - `otwarcie-sklepu` → jak-otworzyc;
  - `tani-start` → tani;
  - `ukryte-koszty` → darmowy;
  - `abonament` → na-abonament;
  - `gotowe-szablony` → gotowy.
- Kody dodane do `PlatformArticles.COVERS` i `BLOG_COVERS` (z tekstem alternatywnym), więc można je też wybrać w panelu admina.
- Migracja `V44__blog_guide_covers_3.sql` ustawia okładkę tylko tam, gdzie jest pusta.
- Testy: `PlatformBlogIT` sprawdza okładkę `abonament` (2/2), storefront 48/48.
- Lista bloga sprawdzona w przeglądarce.
- Poradniki 26–30 nadal mają karty tekstowe.

## Blog: poradniki 21–30 (2026-12-06)

- **Migracja `V43__blog_guides_3.sql`:** 10 nowych poradników (`INSERT … ON CONFLICT (slug) DO NOTHING`, opublikowane, bez okładek, czyli karty tekstowe):
  - START: jak-otworzyc-sklep-internetowy, tani-sklep-internetowy, darmowy-sklep-internetowy, sklep-internetowy-na-abonament, gotowy-sklep-internetowy, sklep-internetowy-w-jeden-dzien, jak-zaczac-sprzedawac-w-internecie;
  - MANAGEMENT: czy-sklep-internetowy-sie-oplaca, wlasny-sklep-czy-allegro;
  - MARKETING: jak-nazwac-sklep-internetowy.
- **Treść (E-E-A-T):**
  - każdy ma około 1500–2000 słów;
  - zawiera przykłady z wyliczeniami oznaczone jako przykładowe, najczęstsze błędy, listę kontrolną, sekcję „W Sklepo” z prawdziwymi funkcjami, FAQ i źródła urzędowe (biznes.gov.pl, UOKiK, UODO, ISAP, EUR-Lex, UPRP, EUIPO, dns.pl, Google Search Central, ZUS, podatki.gov.pl);
  - nie ma cen konkurencji, cen Sklepo ani wymyślonych statystyk.
- **Kanibalizacja:**
  - „Jak otworzyć…” to procedura wykonawcza z listą do odhaczania;
  - „…w jeden dzień” to plan godzinowy;
  - oba linkują do przeglądowego „Jak założyć sklep internetowy”.
- **Linki:** do wszystkich nowych poradników prowadzi co najmniej jeden link wewnętrzny. Każdy link `/blog/…` sprawdzono, wszystkie zwracają 200.
- **Testy:**
  - `PlatformBlogIT` sprawdza nowy poradnik i listę: 2/2;
  - PlatformConfigIT 1/1, ModularityTests 2/2.
- **Przeglądarka:** blog ma teraz 4 strony. Artykuły renderują się bez surowego Markdownu, a na telefonie nie ma poziomego przewijania.

## Blog: stronicowanie i licznik stron (2026-12-06)

- **Lista artykułów `/blog`:** 9 artykułów na stronę (trzy rzędy). Każda strona ma prawdziwy adres `?strona=N` (z zachowaniem `?kategoria=`), więc działa bez JavaScriptu. Wyróżniony poradnik jest tylko na pierwszej stronie. Numer spoza zakresu lub niepoprawny trafia na najbliższą istniejącą stronę.
- **Pager:**
  - przyciski „Poprzednia” / „Następna” (na telefonie same strzałki, z etykietą dla czytników ekranu);
  - numery stron z wielokropkiem przy wielu stronach (`pagerNumbers`), bieżąca na czarno;
  - licznik „Strona 2 z 3 · artykuły 10–18 z 19” z paskiem postępu w kolorach logo.
- **Wyszukiwarka** przeszukuje wszystkie strony naraz i chowa pager. Po wyczyszczeniu pola wraca bieżąca strona. Ta sama logika działa w panelu (`filterBlog`) i w `landing.js`.
- **SEO:** kolejne strony mają własny canonical (`/blog?strona=N`) i tytuł „— strona N”.
- Próg ostrzeżenia budżetu stylów komponentu w panelu podniesiony z 30 do 34 kB (błąd: 40 kB). `landing.css` to jeden arkusz dla całej publicznej strony.
- **Testy:** storefront 48/48 (nowy test paginacji), merchant-dashboard 101/101. Buildy bez ostrzeżeń. Sprawdzone w przeglądarce: SSR na komputerze i telefonie, przejście na stronę 2, wyszukiwanie, panel (strona 3).

## Centrum pomocy `/faq` (2026-12-06)

- **Nowa strona `/faq`** na domenie platformy (SSR) i w panelu, z tej samej funkcji `faqBody` w `@shopivo/landing`. Zawiera 45 pytań w 7 tematach: zakładanie sklepu, wygląd i szablony, produkty i magazyn, płatności, wysyłka i zamówienia, marketing i SEO, przepisy i bezpieczeństwo, plany i rozliczenia.
- Odpowiedzi opisują tylko to, co platforma faktycznie ma. Sprawdzone w kodzie: integracje z katalogu panelu, role zespołu, 2FA, dziennik zdarzeń, eksport/import CSV, zakup bez konta, moderacja opinii, wzory dokumentów prawnych, mapa strony i robots.txt sklepu. Okres próbny, prowizja i płatność roczna pochodzą z planów, liczba szablonów z listy szablonów.
- **Układ strony:**
  - u góry wyszukiwarka, która filtruje pytania na żywo i chowa puste tematy, z licznikiem wyników i pustym stanem;
  - kafelki tematów, przyklejony spis tematów z liczbą pytań;
  - każde pytanie ma własny link `/faq#…`, który otwiera odpowiedź;
  - na dole sekcja „Nadal szukasz odpowiedzi?”.
- **SEO:** dane strukturalne `FAQPage`, canonical, `/faq` w sitemapie.
- Ikony kafelków tematów są czarne na jasnoszarym tle (jak na stronie kontaktu).
- **Linki:** stopka, strona kontaktu i sekcja wsparcia na stronie głównej prowadzą teraz do `/faq`. Pod skróconym FAQ strony głównej jest przycisk „Zobacz wszystkie pytania”.
- **Poprawka:** ze strony głównej usunięto zdanie o „zgodach cookies”, bo obecny silnik sklepu nie ma banera zgód.
- **Testy:** storefront 47/47 (nowy test strony `/faq`), merchant-dashboard 101/101. Buildy bez ostrzeżeń. Sprawdzone w przeglądarce: desktop, telefon (bez poziomego przewijania), wyszukiwanie, link do pytania, panel.

## Blog: rozbudowa 20 poradników pod E-E-A-T (2026-12-06)

- **Migracja V42** podmienia treść wszystkich 20 poradników z V39 na wersje rozszerzone (z ~800–1400 do ~1530–2170 słów). Doszły sekcje oparte na praktyce: przykłady z wyliczeniami (wyraźnie oznaczone jako przykładowe), najczęstsze błędy, listy kontrolne, harmonogramy, dodatkowe pytania w FAQ i kolejne oficjalne źródła (ZUS, podatki.gov.pl, UODO, UOKiK, GIS, GUM, UPRP, Google Search Central, EUR-Lex). Bez zmyślonych opinii, statystyk i funkcji; kwoty, które się zmieniają (limit działalności nierejestrowanej, składki), są opisane jako „sprawdź aktualne”.
- Treść zostaje podmieniona tylko wtedy, gdy `md5(body)` jest równe tekstowi z V39, więc poradniki już poprawione w panelu administratora nie zostaną nadpisane.
- `PlatformBlogIT` sprawdza nową sekcję i źródło w poradniku SEO oraz minimalną długość treści (2/2). Render sprawdzony w przeglądarce: spis treści, pasek postępu i listy działają.

## Blog: okładki pozostałych 6 poradników (2026-12-06)

- Pełne zdjęcia od właściciela (1200×800) przycięto centralnie do 16:9 (1200×675 webp, 59–116 kB). Każde ma opis alternatywny, jest w `BLOG_COVERS` i `PlatformArticles.COVERS`. Dotyczy to rękodzieła, świec sojowych, migracji, SEO, Instagrama i dostawców.
- **Migracja V41** ustawia je tylko tam, gdzie okładka jest pusta. Teraz wszystkie 20 poradników ma zdjęcie, a `PlatformBlogIT` to sprawdza (2/2).

## Artykuł: węższe zdjęcie okładki (2026-12-06)

- Okładka artykułu ma najwyżej 900 px szerokości (wcześniej 1240 px, czyli cała szerokość strony) i jest wyrównana z tytułem i wstępem. Proporcje to 16:9, więc okładki o innych wymiarach są jednolicie przycięte. Na telefonie zajmuje szerokość ekranu bez przewijania w bok.

## Artykuł: postęp czytania i spis treści podążający za lekturą (2026-12-06)

- **Pasek pod nagłówkiem:** gradient w kolorach logo przyklejony do dolnej krawędzi nagłówka. Pokazuje, jaką część treści artykułu przeczytano, i jest tylko na stronach artykułów.
- **Spis treści:**
  - nad listą jest pasek z procentem;
  - link sekcji, którą czytasz, jest wyróżniony (pogrubienie i fioletowa kreska, `aria-current="location"`);
  - przy długiej liście spis ma własne przewijanie (do wysokości okna) i sam przesuwa się do aktywnej pozycji.
  - Na telefonie spis nie jest przyklejony, więc jego pasek jest ukryty, a pasek pod nagłówkiem zostaje.
- Logika jest w dwóch miejscach z tym samym kodem. Strona serwowana przez serwer sklepów używa `landing.js`, a panel (shadow DOM) `trackReading()` z `@shopivo/landing`. Aktualizacja idzie przez `requestAnimationFrame`, a nasłuch jest zdejmowany przy zniszczeniu strony.
- Sprawdzone w przeglądarce (serwer sklepów, panel, niskie okno 560 px, telefon 390 px). Testy: storefront 46/46, panel 101/101, admin 3/3.

## Szablony: kliknięcie otwiera podgląd sklepu (2026-12-06)

- Na `/szablony` (na domenie platformy i w panelu) zrzut, nazwa i strzałka szablonu prowadzą do **podglądu na żywo**: `https://demo.<domena platformy>/?szablon=KOD`. To istniejący tryb demo silnika: przykładowy katalog szablonu, bez danych żadnego sklepu, z wyłączonym kupowaniem i noindex. Pod opisem jest link „Załóż sklep z tym szablonem”.
- Etykieta `demo` była już zarezerwowana (`StoreDomains.RESERVED_LABELS`), więc żaden sklep jej nie zajmie. Wejście na hosta demo bez szablonu albo „Zamknij” w pasku podglądu (`?szablon=`) czyści cookie i przekierowuje na `/szablony#katalog` platformy.
- `GET /api/v1/stores/config` (domena platformy i szablon adresu sklepu, bez danych wrażliwych) jest teraz publiczny. Panel buduje z niego adres demo dla niezalogowanych gości. Test: `PlatformConfigIT`.
- **Wdrożenie:** `demo.<domena>` musi trafiać do serwera sklepów, tak jak subdomeny sklepów. Wystarczy wildcard DNS i certyfikat `*.<domena>`.
- Sprawdzone w przeglądarce: kliknięcie z panelu i z domeny platformy, wszystkie 4 szablony (200), nawigacja w demo, „Zamknij” wraca do katalogu. Testy: storefront 46/46, panel 101/101, `PlatformConfigIT` 1/1.

## Szablony: 4 w rzędzie (2026-12-06)

- `/szablony`: na komputerze (powyżej 1100 px) katalog ma 4 szablony w rzędzie, na tablecie 2, na telefonie 1. Mniejsza ramka zrzutu i nazwa 22 px pasują do węższej kolumny.

## Blog: zdjęcia okładek poradników (2026-12-06)

- 14 zdjęć od właściciela przeskalowano do 1200×675 i zapisano jako webp (36–129 kB) w `libs/landing/assets/blog/<kod>.webp`. Każde ma opis alternatywny i jest w `BLOG_COVERS`, a także w backendowym `PlatformArticles.COVERS`, więc można je też wybrać w edytorze bloga w panelu admina.
- **Migracja V40** ustawia okładki 14 poradnikom, ale tylko tam, gdzie okładka jest pusta, więc nie nadpisuje wyboru z panelu.
- **Bez zdjęcia (6 poradników)** do czasu V41: w pierwszej paczce były tylko kadry 288×162.
- Testy: `PlatformBlogIT` 2/2, storefront 45/45, admin 3/3, panel 101/101.

## Kontakt: zdjęcie w hero (2026-12-06)

- Hero `/kontakt` pokazuje zdjęcie konsultantki ze słuchawkami (`libs/landing/assets/kontakt.webp`). Zdjęcie przekazał właściciel. Ma przezroczysty, zaokrąglony kształt, przeskalowano je do 1200 px i ma 75 kB. Zastępuje tło z falą, ale tylko na tej stronie (klasa `photo-hero`). Pozostałe podstrony bez zmian.
- Na komputerze tekst i zdjęcie są w dwóch kolumnach, na telefonie zdjęcie jest pod tekstem i nie ma poziomego przewijania. Testy: storefront 45/45, panel 101/101.

## Żywe kolory ikon i ilustracji w całym panelu (2026-12-06)

- **`sv-illustration`** (wspólna dla panelu i admina): przygaszoną oliwkową paletę zastąpiła żywa. Zieleń `#22C55E`/`#16A34A` to elementy główne i znaczki „OK”. Słoneczny żółty `#FBBF24`/`#FACC15` to paczki i akcenty. Czerwony `#EF4444` oznacza anulowanie i odrzucenie. Szarości są neutralne. Zmiana dotyczy wszystkich 39 ilustracji naraz. Kolorów loga (fiolet, róż) celowo tu nie ma.
- **`sv-stat-card`** (24 karty w panelu): kafelek ikony ma kolor z `tone`, czyli nasyconą ikonę na jasnym tle tego samego koloru. green to zielony, orange żółty, coral czerwony, blue niebieski, violet pomarańczowy. Liczba pozostaje czarna.
- **Przegląd:**
  - kafelki ikon wskaźników: Przychód zielony, Zamówienia niebieski, Średnia wartość żółty, Do realizacji czerwony;
  - kafelki „Do zrobienia” są żółte (pilne) albo zielone;
  - puste stany „Płatności i źródła”, „Ostatnie zamówienia”, „Bestsellery” i „Stany magazynowe” pokazują ilustracje.
- Testy: panel 101/101, admin 3/3. Build bez ostrzeżeń.

## Blog Sklepo: 20 pierwszych poradników (2026-12-05)

- **Migracja V39** publikuje 20 poradników (bez okładek, zgodnie z prośbą). Pierwszy, „Jak założyć sklep internetowy w 2027 roku?”, jest wyróżniony. Kategorie: start (8), branże (6), zarządzanie (3), SEO i marketing (3). Treść to podzbiór Markdown edytora bloga. Później edytuje się je w panelu admina → Blog. Istniejący slug nie jest nadpisywany (`ON CONFLICT DO NOTHING`).
- **Zasady E-E-A-T:**
  - bez zmyślonych statystyk, cytatów i historii klientów;
  - przepisy z odnośnikami do źródeł (ISAP, EUR-Lex przez ELI, UOKiK, biznes.gov.pl, ZUS, GUM, Google Search Central) — sekcja „Źródła” na końcu każdego artykułu;
  - kwot zmieniających się co roku (ZUS, limit działalności nierejestrowanej) nie podajemy, tylko zasadę i miejsce, gdzie sprawdzić aktualną wartość;
  - ceny konkurencji pominięte;
  - w porównaniu platform jest jawna informacja, że to blog Sklepo, oraz czego Sklepo nie ma (4 szablony, brak sklepu z aplikacjami, brak importu produktów z CSV);
  - opisy funkcji Sklepo sprawdzone w kodzie: nazwy branż, gotowe warianty, integracje;
  - każdy artykuł ma odpowiedź na początku, FAQ i linki wewnętrzne (każdy poradnik ma ≥ 2 linki przychodzące).
- Adresy bez roku (np. `/blog/jak-zalozyc-sklep-internetowy`), więc nie starzeją się. Tytuły SEO ≤ 65 znaków, opisy 120–160.
- Testy: `PlatformBlogIT` 2/2 (nowy test: poradniki są opublikowane, bez okładki, z linkami do innych poradników).
- Playwright na danych dev:
  - wszystkie 20 artykułów → 200, `BlogPosting` w każdym, spis treści ≥ 4 pozycje, brak surowego Markdownu i „NaN”;
  - 23 linki wewnętrzne z treści → 200;
  - `/sitemap.xml` ma 25 adresów;
  - iPhone 13 bez poziomego przewijania.

## Strona Sklepo: ruchoma ściana logotypów w Integracjach + przygotowanie bloga pod Google (2026-12-05)

- **Integracje na stronie głównej:** zamiast siatki kart — 4 rzędy kafelków z logami przesuwające się w przeciwnych kierunkach (`.logo-track`: 110 s, parzyste odwrotnie 130 s, trzeci 100 s), z wygaszonymi brzegami; przy `prefers-reduced-motion` stoją. 26 logotypów tylko tego, co działa ze Sklepo: operatorzy płatności (Przelewy24, PayU, Tpay, Stripe) i ich metody (BLIK, Visa, Mastercard, Apple Pay, Google Pay), kurierzy (InPost, a przez Furgonetkę/Apaczkę DPD, DHL, UPS, FedEx, GLS, Orlen Paczka, Poczta Polska), Allegro, BaseLinker, Fakturownia, Google Zakupy, Meta, Ceneo, logowanie przez Google. PayPal pominięty — nie ma go w żadnej integracji. Loga skopiowane z `apps/merchant-dashboard/public/brands`. Nazwy są w ukrytej liście dla czytników ekranu, kafelki mają `aria-hidden`.
- **Blog pod E-E-A-T i SEO:** artykuł ma dane strukturalne `BlogPosting` (autor „Redakcja Sklepo”, wydawca, `datePublished`/`dateModified`, liczba słów) i `BreadcrumbList`, meta `article:published_time/modified_time`, datę aktualizacji pod tytułem i ramkę „Kto przygotował ten poradnik” (z zastrzeżeniem, że to nie porada prawna/podatkowa). Domena platformy ma własne `/sitemap.xml` (strony + opublikowane artykuły z `lastmod`) i `/robots.txt` — wcześniej te adresy szły do API sklepów. Artykuły bez okładki mają karty tekstowe zamiast pustego obrazka.
- Testy: witryna 45/45, panel 101/101; buildy bez ostrzeżeń. Playwright: ściana przesuwa się w SSR i w panelu, 1440 px i iPhone 13 bez poziomego przewijania.

## Poprawki strony Sklepo: Kontakt/Blog nie przenoszą do logowania, galeria szablonów tylko na /szablony (2026-12-05)

- **Błąd:** niezalogowany odwiedzający, który wszedł na Kontakt albo Blog, trafiał na `/logowanie`. Przyczyna: interceptor sesji przy **każdej** odpowiedzi 401 z API (poza `/api/v1/auth/*`) przekierowywał do logowania — strony publiczne wołają `/api/v1/contact` i `/api/v1/blog`, więc 401 (np. backend sprzed dodania tych endpointów) wyrzucał gościa z publicznej strony. Teraz przekierowanie jest tylko dla kogoś, kto **miał** sesję (wygasła); gość zostaje na stronie, a ta pokazuje własny komunikat („Nie udało się wczytać artykułów.”). Test w `csrf.spec.ts`.
- **Strona główna:** usunięta sekcja „Szablony gotowe do sprzedaży” — galeria jest wyłącznie na `/szablony`; „Zobacz szablony” i „Odkryj szablony” prowadzą do `/szablony`.
- Testy: panel 101/101, witryna 44/44; buildy bez ostrzeżeń. Playwright: z symulowanym 401 na `/api/v1/blog` i `/api/v1/contact` kliknięcie Kontakt/Blog zostaje na stronie; strona główna (panel i SSR) bez sekcji szablonów.

## Strona Sklepo: Szablony, Blog i układ artykułu + edytor bloga w panelu admina (2026-12-05)

- **`/szablony`** — wg projektu „sklepo-szablony”, ale z **prawdziwymi** 4 pakietami szablonów (nazwy, zdjęcia, branże i funkcje z pakietów), nie fikcyjnymi z makiety. Filtr branży przez `?branza=` (dzieci / uroda / dom / prezenty), pytania o szablony. Bez przełącznika desktop/mobile — nie ma zrzutów mobilnych szablonów.
- **`/blog`** — wg „sklepo-blog-nowe-hero”: hero, wyróżniony poradnik, kategorie (`?kategoria=` start/marketing/zarzadzanie/branze), wyszukiwarka, lista. **Bez artykułów** (zgodnie z prośbą) — uczciwy stan „Pierwsze poradniki są w przygotowaniu.”; przy błędzie API „Nie udało się wczytać artykułów.”. Okładki z paczki projektu w `libs/landing/assets/blog/*.webp`.
- **`/blog/<slug>`** — układ wg „sklepo-artykul”: okruszki, autor „Redakcja Sklepo”, data, czas czytania (z liczby słów treści), okładka, spis treści z kotwicami `#s-…` i „Kopiuj link”, treść (bezpieczny podzbiór Markdown z `@shopivo/shared-models`, wszystko escapowane), ramka CTA, „Czytaj dalej”. Nieznany slug → 404 z `noindex`. SSR: tytuł/opis SEO, canonical, `og:image` z okładki.
- **Nawigacja:** menu Platforma · Szablony · Integracje · Cennik · Blog · Kontakt; „Zobacz szablony” i „Wszystkie szablony” prowadzą do `/szablony`, stopka ma „Szablony sklepów” i Blog. Linki do nieistniejących stron (O nas, Centrum pomocy, Dokumentacja, Regulamin) pominięte.
- **Backend — moduł `blog`:** tabela `platform_articles` (V38; slug unikalny z walidacją, kategoria, okładka z listy, treść ≤ 100 000 znaków, SEO, szkic/opublikowany, jeden wyróżniony naraz). Publiczne `GET /api/v1/blog` i `/api/v1/blog/{slug}` (tylko opublikowane, cache 1 min); `/api/v1/admin/blog` (CRUD) tylko dla `PLATFORM_ADMIN`.
- **Panel administratora:** Operacje → Blog — lista i edytor (tytuł, slug, kategoria, wyróżnienie, zajawka, okładka, Markdown z podglądem na żywo i spisem treści, pola SEO; Opublikuj / Zapisz szkic / Cofnij publikację / Usuń). Tu będą pisane artykuły.
- Serwer witryny cache'uje listę artykułów 60 s, więc nowa publikacja pojawia się na stronie do minuty później.
- Testy: `PlatformBlogIT` 1/1, `ContactIT` 2/2, `ModularityTests` 2/2; witryna 44/44, panel 100/100, admin 3/3; buildy bez ostrzeżeń (budżet stylu komponentu podniesiony do 30/36 kB — wspólny CSS strony ma ~24 kB). Playwright: `/szablony` z filtrem, pusty `/blog`, artykuł (tymczasowy wpis w bazie dev, potem usunięty) w panelu i SSR ze spisem treści, 404 dla nieznanego sluga, iPhone 13 bez poziomego przewijania. Znaleziony przy tym błąd „NaN min czytania” (pełny artykuł z API nie ma liczby słów) — czas liczony z treści, test pilnuje.

## Strona Sklepo: osobne podstrony Cennik i Kontakt, działający formularz kontaktowy (2026-12-05)

- **`/cennik`** — osobna strona (hero z falami, karty planów, szczegółowa tabela porównania z przyklejonym nagłówkiem, pytania o cennik). Strona główna wróciła do samych kart planów + link „Porównaj plany szczegółowo” (`/cennik#porownanie`).
  FAQ cennika opisuje rzeczywiste zasady rozliczeń (wyższy plan od razu z dopłatą różnicy, niższy od końca opłaconego okresu); pytanie o płatność roczną pokazuje się tylko, gdy rocznie jest taniej we wszystkich planach. Nie obiecujemy faktur za abonament (system ich nie wystawia).
- **`/kontakt`** — w stylistyce reszty strony: kanały (oferta, pomoc techniczna, migracja — linki ustawiają temat formularza), formularz, „Szybkie odpowiedzi” (tylko istniejące cele: `/#faq`, `/cennik`, `/#funkcje`). Z projektu pominięto linki do nieistniejących stron (centrum pomocy, polityka prywatności).
- **Nagłówek i stopka** są wspólne dla wszystkich stron (`siteHeader`/`siteFooter` w `@shopivo/landing`): w menu „Cennik” i „Kontakt” (z `aria-current`), w stopce Cennik w kolumnie Platforma i Kontakt w Pomocy. Na podstronach linki sekcji prowadzą do `/#sekcja`.
- Strony działają w obu miejscach: panel (trasy `/cennik`, `/kontakt`; ten sam komponent w shadow DOM, przewijanie do `#fragmentu` po przejściu, zalogowany sprzedawca widzi „Przejdź do panelu”; `/` z fragmentem pokazuje stronę także zalogowanym) i serwer witryny na domenie platformy (SSR z własnym tytułem, opisem i canonical).
- **Backend — moduł `contact`:** `POST /api/v1/contact` (publiczny; wymaga `X-Requested-With: shopivo`; limit 5/30 min na IP i 3/h na adres e-mail; Turnstile, gdy captcha jest włączona — klucz strony z `GET /api/v1/contact`; pole-pułapka `website` dla botów). Wiadomości w tabeli `contact_messages` (V37), przekazywane e-mailem na `SHOPIVO_CONTACT_EMAIL` z nadawcą w Reply-To (bez adresu — tylko w panelu admina). Imię oczyszczane ze znaków sterujących (temat e-maila); w logach brak danych osobowych.
- **Panel administratora:** Operacje → Wiadomości (`/wiadomosci`): filtr do obsłużenia/obsłużone/wszystkie, oznaczanie jako obsłużone (`/api/v1/admin/contact-messages`).
- Serwer witryny przekazuje `POST /api/v1/contact` tylko na domenie platformy (z IP odwiedzającego); CSP panelu (`docker/nginx/spa.conf`) dopuszcza `challenges.cloudflare.com` dla widżetu Turnstile.
- Testy: `ContactIT` (zapis, e-mail z Reply-To, pułapka, uprawnienia, limity) 2/2, `ModularityTests` OK; witryna 41/41, panel 100/100, admin 3/3; buildy bez ostrzeżeń (budżet stylu komponentu: ostrzeżenie 20 kB). Playwright: wysyłka z obu stron dociera do Mailpit, wybór tematu z linków, przyklejony nagłówek tabeli na `/cennik` (77/65 px), brak poziomego przewijania na iPhone 13.

## Cennik: szczegółowe porównanie planów z przyklejonym nagłówkiem (2026-12-05)

- **Pod kartami planów w sekcji „Cennik”** (`compare()` w `libs/landing/src/index.ts`) jest tabela „Porównaj plany. Wybierz świadomie.” w stylu projektu „sklepo-cennik-fale”: 52 wiersze w 9 grupach. Nazwy kolumn i ceny pochodzą z katalogu planów (`/api/v1/plans`) — dziś Starter, Business, Professional, a nie Start/Rozwój/Biznes z makiety.
  - **Ceny i limity:**
    - abonament miesięczny i roczny (z ceną za miesiąc) oraz oszczędność przy płatności rocznej;
    - okres próbny i prowizja Sklepo;
    - produkty, zespół i miejsce na pliki — z dopiskiem, że to twarde limity;
    - zamówienia i odsłony miesięcznie — z wyjaśnieniem, że to limity orientacyjne, które nie blokują sklepu.
  - **Funkcje planu:** wpisy katalogu typu tak/nie (np. własna domena — z dopiskiem, że podłączenie jest w przygotowaniu). Pominięte są „Motywy premium” i „Kredyty AI”, bo platforma nie ma jeszcze ani motywów premium, ani narzędzi AI.
  - **Wszystko, co jest w każdym planie:** sklep i wygląd, produkty i magazyn, sprzedaż i klienci, płatności i wysyłka, marketing i SEO, integracje, bezpieczeństwo i zespół.
  - Promocje, kody rabatowe i baner kampanii mają ✓ tam, gdzie katalog włącza „Narzędzia marketingowe”. Allegro, BaseLinker, Fakturownia i pliki produktowe — tam, gdzie włącza „Integracje zewnętrzne”.
- **Nagłówek tabeli** (Funkcjonalność / nazwy planów z ceną) jest przyklejony pod menu (`position: sticky`, 77 px; na telefonie 65 px) przez całe przewijanie tabeli i odkleja się dopiero za jej końcem.
  - Tabela nie przewija się w poziomie, więc przyklejenie działa też na telefonie: stały układ kolumn, pierwsza kolumna 34%.
  - Na ekranach do 360 px nazwy planów mogą się dzielić. Przy okazji poprawione kafelki integracji, które wystawały na 320 px.
- ~~Funkcje planów nie są egzekwowane~~ — egzekwowane od 2026-12-11 (patrz „Egzekwowanie funkcji planów”).
- **Testy:** witryna 40/40 (nowy test porównania: ceny, oszczędność, „Bez limitu”, funkcja wyłączona w planie, brak motywów premium i AI, brak tabeli bez katalogu), panel 99/99, build obu aplikacji bez ostrzeżeń. Sprawdzone w przeglądarce: 1440 px, iPhone 13 i iPhone SE bez poziomego przewijania; nagłówek na 10%, 50% i 90% tabeli zostaje pod menu.

## Strona główna: „Wsparcie i rozwój” (2026-12-05)

- Nowa sekcja `#wsparcie` przed pytaniami, według projektu „sklepo-wsparcie”: nagłówek „Twój biznes. Nie musisz rozwijać go w pojedynkę.” i cztery karty z ikonami z projektu.
- Linki tylko do tego, co istnieje. W projekcie były „Centrum pomocy” (`/pomoc`) i „Centrum wiedzy” (`/blog`), a tych stron nie ma, więc karty prowadzą do:
  - najczęstszych pytań (`#faq`),
  - integracji,
  - podpowiedzi w panelu (SEO z podglądem Google, waga i wymiary paczki, warianty dla branży — `#seo`),
  - szablonów.
- Sekcja „Inspiracje i branże” i stopka mają tę samą czerń (`--night: #050b0b`). Karty branż mają `#171b1b`, czyli kolor tła grafik, więc obrazki nie odcinają się prostokątami.
- Test witryny pilnuje też, żeby strona nie linkowała do nieistniejących `/pomoc`, `/blog`, `/regulamin` i `/kontakt`. Witryna 39/39, build obu aplikacji bez ostrzeżeń, 1440/1000 px i iPhone 13 bez poziomego przewijania.

## Strona główna: sekcja branż i nowa stopka (2026-12-05)

- **„Inspiracje i branże”** (`#branze`): ciemna sekcja z projektu „sklepo-inspiracje-final” z czterema kartami — Moda i odzież, Kosmetyki, Dom i wnętrza, Elektronika (grafiki w `libs/landing/assets/branze/`).
  - Opisy mówią, co panel naprawdę ustawia dla branży: kategorie startowe i gotowe warianty (np. rozmiary XS–XXL, pojemności, pamięć i gwarancja).
  - Wstęp podaje, że branż jest 35. Karty nie udają osobnych szablonów ani podstron.
  - Przycisk „Zobacz szablony” prowadzi do sekcji z 4 prawdziwymi szablonami, która ma teraz nagłówek „Szablony gotowe do sprzedaży.”.
- **Stopka** według projektu „sklepo-footer”: górny wiersz „Twój biznes. Twoje możliwości.” z przyciskiem „Załóż sklep”, opis platformy i cztery kolumny.
  - Kolumny: Platforma, Branże (kotwice do kart), Pomoc (Jak zacząć, pytania), Konto.
  - Na dole „© Sklepo” i „Polski · PL · PLN”.
  - Linków do stron, których nie ma (blog, centrum pomocy, dokumentacja, o nas, kontakt, partnerzy, B2B, migracja, regulamin, polityki), nie dodano.
- Budżet stylów komponentu w panelu: ostrzeżenie od 16 kB, błąd od 24 kB. Arkusz landingu to jeden komponent i ma 12,2 kB.
- **Testy:** witryna 39/39 (sprawdza też karty branż), panel 99/99, build obu aplikacji bez ostrzeżeń. Sprawdzone 1440 px, 1000 px i iPhone 13: bez poziomego przewijania, link w stopce przewija do karty, brak błędów w konsoli.

## Strona główna: fale z projektu „sklepo-strona-glowna-fale-logo” (2026-12-05)

- **Końcowe wezwanie do działania** („Twój kolejny krok w e-commerce.”) jest teraz jasne, z kolorowymi falami (`libs/landing/assets/fale.svg` → `/_sklepo/fale.svg`) i czarnym przyciskiem, zamiast ciemnego tła z kołem. Na telefonie fale są pod tekstem.
- **Sekcja SEO** jest jasna (`#f6f6fb`). Karta z podglądem Google i polami SEO ma pastelowy gradient z falami zamiast limonkowego tła. Treść zostaje prawdziwa: to, co panel faktycznie robi.
- **Nie przeniesione, bo w projekcie to atrapy:**
  - „[logo 01…05]” — zostają prawdziwe loga integracji;
  - plany „Do ustalenia” — zostają ceny z `/api/v1/plans`;
  - „Moduł historii klienta”, „Centrum wiedzy” i „Migracja sklepu” z formularzem rozmowy — tych funkcji nie ma.
- **Kafelki branż** (moda, kosmetyki, dom, elektronika) też nie weszły: sugerowałyby szablony, których nie ma. Zostały zrzuty 4 prawdziwych szablonów.
- Witryna 39/39, build panelu i witryny bez ostrzeżeń, iPhone 13 bez poziomego przewijania.

## Nowy wygląd logowania (2026-12-05)

- **Układ stron logowania** (`features/auth/auth-layout.ts`) według projektu „sklepo-logowanie-v5”: po lewej logo, „← Strona główna” (do `/`), formularz w wąskiej kolumnie i stopka; po prawej jasny panel z hasłem „Wszystko zaczyna się od Twojego sklepu.” i ilustracją (`/_sklepo/logowanie.webp`, z `libs/landing/assets`). Poniżej 900 px ilustracja znika.
- Wszystkie strony w tym układzie (logowanie, rejestracja, weryfikacja 2FA, przypomnienie i ustawienie hasła, potwierdzenie e-maila, zaproszenie) dostały ten sam duży nagłówek, wyższe pola i czarny przycisk w kształcie pigułki.
- **Logowanie:** „Witaj ponownie.”, pola z podpowiedziami, „Pokaż/Ukryj” przy haśle (nowy wariant `sv-password-reveal [label]`), „Nie wylogowuj mnie” i „Nie pamiętasz hasła?” w jednym wierszu, „Nie masz konta? Załóż sklep” pod przyciskiem. **Rejestracja:** „Załóż swój sklep.”.
- Bez atrap: przycisk „Zaloguj się przez Google” pokazuje się tylko wtedy, gdy logowanie przez Google jest skonfigurowane (`/api/v1/auth/providers`). Linków „Pomoc” i „Prywatność” z projektu nie ma, bo panel nie ma jeszcze takich stron.
- **Poprawka:** `homeGuard` (strona główna `/`) wywoływał `inject(Router)` po `await`, czyli poza kontekstem wstrzykiwania. Przez to po poprawnym zalogowaniu pojawiał się błąd „Wystąpił nieoczekiwany błąd”. Teraz Router jest pobierany przed `await`; dodane 3 testy strażnika.
- **Testy:** panel 99/99, witryna 39/39. Sprawdzone w przeglądarce: 1440 px, 1000 px i iPhone 13 (bez poziomego przewijania), przełącznik hasła, błędne hasło, poprawne logowanie (przejście do panelu), „← Strona główna”; brak błędów w konsoli.

## Marka Sklepo i strona główna platformy (2026-12-05)

- **Nowa nazwa i logo.** Wszędzie, gdzie sprzedawca, klient albo admin widzą nazwę platformy, jest teraz **Sklepo**:
  - logo „sklepo.” z kolorowym, zaokrąglonym znakiem (pomarańcz → róż → fiolet → niebieski; `sv-logo`, sam znak w zwiniętej nawigacji);
  - ikony aplikacji (favicon, ikony PWA, apple-touch) w panelu i adminie, nazwy w manifestach i tytułach kart;
  - teksty panelu i admina, szablony e-maili, nadawca maili (`Sklepo <…>`), opisy płatności za subskrypcję, wystawca kodów 2FA (nowe parowania);
  - migracja **V36** zmienia opis planu Starter („adres w domenie Sklepo”), tylko jeśli admin go nie zmienił.
  - Bez zmian zostały nazwy techniczne (pakiety `pl.shopivo`, `@shopivo/*`, zmienne `SHOPIVO_*`, ciasteczka, domeny developerskie), żeby nie psuć wdrożeń i sesji.
- **Landing platformy** (`frontend/apps/storefront/src/landing/landing.ts`) — układ z projektu „sklepo.”, renderowany przez serwer witryny pod domeną główną (`SHOPIVO_PLATFORM_DOMAIN`, `www.` i lokalnie `localhost`). Wszystko na nim jest prawdziwe:
  - cennik z `/api/v1/plans` (ceny netto + VAT, cena roczna, limity i funkcje planu, dni próbne; cache 5 min); bez odpowiedzi API — link do panelu zamiast cen;
  - hasło „bez prowizji” tylko wtedy, gdy żaden plan nie ma prowizji (`fees.transaction_bps = 0`);
  - szablony z pakietów `templates/` (nazwa, opis) ze zrzutami stron głównych sklepów testowych;
  - integracje, które panel naprawdę oferuje, z ich logami;
  - „Załóż sklep” / „Zaloguj się” prowadzą do panelu (`SHOPIVO_PANEL_URL`).
  - Z makiety usunięte: miejsca na logo klientów, historie klientów, „Do ustalenia” w cenniku, okno „wersja demonstracyjna”, sekcja migracji (importu z innych platform jeszcze nie ma).
  - **Ta sama strona w panelu pod `/`** (`features/home/home.page.ts`): treść i style są we wspólnej bibliotece `@shopivo/landing` (`frontend/libs/landing`: `landingBody()`, `landing.css`, grafiki kopiowane jako `/_sklepo/*` do obu aplikacji). Panel pokazuje ją w shadow DOM (style landingu i panelu się nie mieszają), ceny pobiera z `/api/v1/plans`, linki `#…` przewijają do sekcji, a `/rejestracja` i `/logowanie` otwierają się przez router. Niezalogowany gość widzi landing pod `http://localhost:4200/` bez serwera witryny; zalogowany sprzedawca jest od razu przenoszony na `/start` (kreator pierwszego sklepu, jeden sklep albo lista), a po haśle bez 2FA na weryfikację. Logo na stronach logowania prowadzi do `/`.
  - Menu na telefonie działa bez skryptów (`<details>`); jedyny skrypt (`/_sklepo/landing.js`) zamyka je po wyborze linku. Brak skryptów w treści (CSP bez zmian).
- **Testy:** witryna 39/39 (w tym 6 nowych dla landingu: tylko domena platformy, prawdziwe ceny i linki, brak cen bez API, linki względne i „Przejdź do panelu”, lista szablonów zgodna z pakietami, brak hasła o prowizji przy planie z prowizją), panel 96/96, admin 3/3. Sprawdzone w przeglądarce: landing 1440 i 1000 px oraz iPhone 13 (menu, brak poziomego przewijania, brak błędów), sklep na subdomenie dalej pokazuje swój szablon, logo w panelu i na logowaniu.

## Sekcje kampanii własne w każdym szablonie (2026-12-05)

- **Koniec wspólnych sekcji.** Odliczanie do premiery, baner kampanii i pasek darmowej dostawy nie są już wspólnymi plikami z `templates/_shared/sections` (usunięte). Każdy szablon (Velmira, Nordivo, Lullora, Bawiloo) ma własne pliki w `sections/`: własny układ, czcionki, kształty, nazwy i teksty domyślne. Opis każdej wersji: `docs/TEMPLATE_FORMAT.md`.
- **Formularz sekcji:**
  - zniknął wybór „Kolorystyka” (ciemna / jasna / akcent) — wygląd wynika z szablonu;
  - kolory można nadal zmienić w „Kolory tej sekcji”.
- **Zachowana zgodność:**
  - typy sekcji i identyfikatory ustawień są te same, więc zapisane sklepy działają bez migracji;
  - ustawienie `scheme` zapisane wcześniej walidator po cichu pomija;
  - `"shared": true` w schemacie pozwala dodać sekcję do nagłówka i stopki (backend: `TemplatePackages`).
- **Skrypt sklepu:** pasek dostawy szuka elementów po atrybutach `data-shop-free-shipping-track` / `-fill`, a nie po wspólnych klasach.
- **Miniatury:** nowe miniatury w „Dodaj sekcję” dla odliczania i banera.
- **Testy:**
  - witryna 33/33, w tym nowy test: każda z 3 sekcji ma w każdym szablonie inny kod i nie ma wyboru „scheme”;
  - test „każda klasa ma regułę CSS” obejmuje nowe sekcje;
  - backend `TemplateDocsIT` 5/5, `ProductReleaseIT` 1/1;
  - w przeglądarce sprawdzone: 4 szablony × 3 sekcje (1280 px i 390 px) oraz edytor Velmiry z nową sekcją.

## Strona zamówienia w układzie panelu sklepowego (2026-11-30)

- **Nagłówek:**
  - jedna główna akcja zależna od statusu (Przyjmij do realizacji → Oznacz jako wysłane → Oznacz jako zrealizowane);
  - „Drukuj”;
  - menu „Więcej” (oznacz jako opłacone, zwrot pieniędzy, anuluj);
  - pod tytułem data, źródło i kwota.
- **Karta realizacji:** stan paczki („Do wysłania” / „Wysłane” / „Doręczone” / „Anulowane”), sposób dostawy, numer przesyłki i logo przewoźnika. Produkty ze zdjęciami, ceną × ilością (ilość > 1 wyróżniona) i kwotą. Bez kuriera — wskazówka i link „Połącz kuriera”.
- **Przesyłka i etykieta (z kurierem):** karta w tym samym stylu; formularz paczki w dwóch kolumnach, „Utwórz przesyłkę i etykietę”, „Pobierz etykietę PDF”.
- **Płatność:** status w nagłówku karty („Opłacone” / „Oczekuje na płatność” / „Zwrócone”), metoda, data, przycisk „Oznacz jako opłacone”, podsumowanie kwot i „Zapłacone przez klienta”.
- **Historia:** pole notatki na górze („klient nie widzi notatek”) i oś czasu od najnowszych.
- **Panel boczny:**
  - wyróżnione „Uwagi klienta”;
  - klient z inicjałami, liczbą zamówień i wydaną kwotą (karta klienta), e-mail i telefon z kopiowaniem;
  - adres dostawy z „Kopiuj” i „Pokaż na mapie”;
  - dane do faktury i faktura (Fakturownia) w tym samym stylu;
  - informacja o zaakceptowanym regulaminie.

## Strona zamówienia: zdjęcia, postęp, przesyłka, wydruk (2026-11-30)

- **Produkty ze zdjęciami:**
  - każda pozycja ma miniaturę głównego zdjęcia produktu (backend: `OrderItemView.imageUrl`, wersja `w400` z biblioteki mediów; brak zdjęcia = ikona);
  - ilość większa niż 1 jest wyróżniona, żeby nie pomylić się przy pakowaniu.
- **Postęp zamówienia:** Złożone → W realizacji → Wysłane → Zrealizowane, z datami; anulowane pokazuje datę i powód.
- **Przesyłka i etykieta:**
  - gdy sposób dostawy jest powiązany z kurierem (InPost, Furgonetka, Apaczka): formularz paczki (gabaryt albo waga i wymiary, sposób nadania), „Utwórz przesyłkę”, „Pobierz etykietę” (PDF od przewoźnika), śledzenie — jak dotąd;
  - gdy nie jest: karta wyjaśnia, że etykietę robi się u przewoźnika, a numer wpisuje przy „Wyślij”, z linkami do Integracji i Sposobów dostawy.
- **Drukuj:** lista do spakowania w osobnym oknie wydruku — odbiorca (adres lub paczkomat, telefon, e-mail), uwagi klienta, produkty z SKU, ilością i polem do odhaczenia, sposób dostawy i płatności.
- **Testy:** `OrdersIT` i `ModularityTests` przechodzą, panel 96/96. W przeglądarce sprawdzone zamówienie z kurierem DPD (Apaczka) i bez kuriera oraz okno wydruku; 0 błędów konsoli.

## Profesjonalny wygląd: nagłówki, tabele, daty, skróty (2026-11-30)

- **Nagłówki i odstępy:**
  - opisy pod tytułami skrócone do jednego zdania (Opinie, Integracje, Klienci, Strony i blog, Newsletter, Zwroty, Kategorie, Magazyn, Promocje; Zespół dostał opis);
  - ten sam odstęp (24 px) od zakładek sekcji do treści na każdej stronie.
- **Tabele (Zamówienia, Produkty, Klienci):**
  - lista przewija się w karcie, a nagłówek kolumn zostaje u góry (`.sv-table-scroll`);
  - kwoty i daty wyrównane do prawej.
- **Zamówienia:**
  - zaznaczanie wielu i akcje zbiorcze: przyjmij do realizacji, oznacz jako opłacone, wysłane, zrealizowane. Każde zamówienie przechodzi przez te same reguły co na swojej stronie, a niepowodzenia są wypisane z numerem;
  - podgląd zawartości po najechaniu (lub fokusie) na numer: produkty, dostawa, miasto, uwagi klienta.
- **Daty:** jeden format w całym panelu — „30 lis 2026, 17:47” / „30 lis 2026”, zawsze czas polski (`formatDate`, `svDate`); promocje i edytor wyglądu przestały używać własnych formatów (np. „niedz., 29 lis, 22:52”).
- **Skróty klawiszowe w listach (`svListKeys`):** J/K — wiersze, Enter — otwórz, X — zaznacz; ignorowane przy pisaniu i w oknach. Podpowiedź skrótów pod listą, zaznaczony wiersz wyróżniony paskiem.
- **Testy:**
  - panel 96/96;
  - w przeglądarce: podgląd zamówienia, J/J/X/K/X zaznacza 2 zamówienia, „Przyjmij do realizacji” zmienia oba na „W realizacji”, Enter otwiera zamówienie, nagłówek tabeli produktów zostaje przy przewijaniu; 0 błędów konsoli.

## Jedna nawigacja sekcji: podmenu w pasku bocznym + zakładki nad stroną (2026-11-30)

- **Nowy wspólny komponent `sv-section-tabs`:** zakładki z podkreśleniem pod tytułem strony, tworzone z tego samego menu co pasek boczny, więc oba zawsze się zgadzają. Uwzględnia uprawnienia.
- **Zakładki pokazują się w sekcjach:**
  - Zamówienia: Wszystkie zamówienia, Zwroty i reklamacje;
  - Produkty: Wszystkie produkty, Kategorie i marki, Magazyn, Opinie;
  - Promocje: Promocje czasowe, Rabaty i kody;
  - Klienci: Wszyscy klienci, Newsletter;
  - Strony i blog: Strony, Blog, Menu sklepu, Przekierowania.
- **Strony i blog:** dostały podmenu w pasku bocznym i własne adresy (`/blog`, `/menu-sklepu`, `/przekierowania`) zamiast `?zakladka=` (stare linki nadal działają). Powrót z wpisu prowadzi do Bloga.
- **Puste stany:**
  - nowa ilustracja promocji (czytelna metka z % i zegarem);
  - nowa ilustracja zespołu;
  - pusta zakładka promocji i brak zaproszeń w Zespole mają ilustrację, opis i przycisk akcji.
- **Puste stany wszędzie z ilustracją (2026-12-05):** 15 nowych rysunków (wyszukiwanie bez wyników, produkty aktywne/szkice/archiwum, niski stan „wszystko w porządku”, opinie do moderacji/opublikowane/odrzucone, newsletter wg statusu, strony opublikowane/szkice, rachunki, dziennik zmian) — każda zakładka i filtr ma własny tekst i rysunek.
- **Układ list:** zakładki statusu w Zwrotach i Opiniach są w nagłówku karty listy (jak w Zamówieniach i Produktach); treść panelu ma maks. 1360 px szerokości; pusty sklep nie pokazuje rzędu kafelków z samymi zerami (Produkty, Zamówienia).
- **Testy:** panel 96/96; w przeglądarce sprawdzone 14 podstron (aktywna zakładka i pozycja w pasku bocznym), 0 błędów konsoli.

## Strony i blog — edytor jak w edytorze tekstu (2026-11-30)

- **Edycja strony i wpisu:**
  - zamiast pola ze znacznikami (`## …`, `**…**`) jest edytor z paskiem: akapit, nagłówek, podtytuł, pogrubienie, kursywa, listy, link, linia oddzielająca, usuń formatowanie;
  - pasek trzyma się u góry przy długich dokumentach (regulamin);
  - zapisuje ten sam bezpieczny podzbiór Markdown co dotąd, więc sklep i dokumenty prawne działają bez zmian;
  - wklejony tekst trafia bez formatowania.
- **Układ:**
  - duży tytuł jak w edytorze tekstu i adres strony pod nim;
  - przy wpisach zajawka z licznikiem znaków;
  - licznik słów i czas czytania;
  - zakładki „Edycja / Podgląd w sklepie”;
  - panel „Wygląd w Google” z podglądem wyniku (tytuł, opis, adres), taki sam jak przy produktach i kategoriach. Automatyczny opis bierze zajawkę albo treść bez nagłówków.
- **Lista stron i wpisów:**
  - wyszukiwarka z ikoną i filtr Wszystkie / Opublikowane / Szkice z liczbami;
  - wpisy z zajawką i datą publikacji (backend zwraca `excerpt` w liście);
  - przycisk „Napisz pierwszy wpis” w pustym blogu.
- **Poprawki tekstów:**
  - wpis jest „Opublikowany”, strona „Opublikowana”;
  - „Usunąć wpis?” przy wpisach;
  - w panelu SEO informacja, że stary adres sam przekierowuje na nowy (backend robi to automatycznie — poprzedni tekst mówił, że trzeba ręcznie).
- **Integracje:** status na kafelku nie wychodzi już poza ramkę (zawija się pod logo; krótsze etykiety). Sprawdzone przy 390, 1024, 1280 i 1440 px.
- **Testy:**
  - panel 96/96; `ContentIT`, `StorefrontIT` i pozostałe testy witryny przechodzą;
  - w przeglądarce: nowy wpis napisany w edytorze (akapit, nagłówek, lista) → opublikowany → na liście z zajawką → w sklepie z nagłówkiem, listą i opisem z zajawki;
  - regulamin (735 słów) otwiera się w nowym edytorze bez zmian treści.

## Darmowa dostawa w jednym miejscu, nowe okna sposobu dostawy i zmiany stanu (2026-11-30)

- **Darmowa dostawa — jeden próg dla sklepu (Wysyłka → „Darmowa dostawa”):**
  - przełącznik, kwota i lista sposobów dostawy, których dotyczy (domyślnie płatne, bez odbioru osobistego);
  - zapis jednym żądaniem `PUT /tenants/{t}/shipping-methods/free-shipping` (`GET` czyta regułę), w transakcji; próg zostaje na metodach, więc koszyk, checkout i pasek w sklepie liczą tak samo jak dotąd;
  - nowy sposób dostawy (ręczny i z wyboru kurierów w Integracjach) dostaje próg sklepu sam;
  - zniknęły osobne pola „Darmowa od” w oknie sposobu dostawy i przy kurierach;
  - darmowa dostawa czasowa i z kodem zostaje w Rabatach (link w sekcji).
- **Okno „Nowy sposób dostawy”:**
  - rodzaj jako kafelki z ikonami, nazwa z podpowiedzią dla rodzaju, cena z „zł”, czas dostawy zamiast ogólnego „opisu”;
  - przewoźnik tylko gdy jest połączony — inaczej link do Integracji (był nieaktualny tekst „połącz przewoźnika wyżej na tej stronie”);
  - opcja „Darmowa od X zł (próg sklepu)”.
- **Okno zmiany stanu w Magazynie:**
  - stan i dostępne sztuki na górze;
  - wybór „Przyjmij / Wydaj / Ustaw stan” z opisem, przyciski −/+ i podgląd „10 → 15”;
  - ostrzeżenie przy wydaniu ponad stan lub poniżej rezerwacji;
  - powody pasujące do rodzaju zmiany (ustawienie stanu = inwentaryzacja);
  - próg niskiego stanu jako zwinięta opcja „Alert o niskim stanie” z prawdziwym opisem (dostępne ≤ próg).
- **Przegląd innych miejsc:**
  - nieaktualne komunikaty backendu „Wysyłka → Przewoźnicy” → „Ustawienia → Integracje”;
  - podpowiedź w pasku darmowej dostawy w edytorze;
  - DEPLOYMENT.md;
  - podgląd Google w oknie kategorii pokazywał „Nazwa produktu / Produkt” — teraz „Nazwa kategorii / Kategoria”;
  - szersze okna kategorii (560 px), sposobu dostawy (520 px) i danych do dokumentów prawnych (600 px).
- **Testy:**
  - `OrdersIT.freeShippingIsOneRuleForChosenMethods` (próg dla wybranych metod, odmowa bez metod, metoda innego sklepu = 404, wyłączenie, izolacja); `CourierAggregatorsIT` i `ProductReleaseIT` przechodzą;
  - panel 96/96, witryna 33/33;
  - zrzuty okien i zapis progu sprawdzone w przeglądarce, 0 błędów konsoli.

## Integracje jako katalog (2026-11-30)

- **Katalog (`/sklep/{id}/integracje`):**
  - kafelki 14 integracji z prawdziwymi logami, krótkim opisem i statusem (Włączone / Połączono — wyłączone / Nie połączono / Niedostępne);
  - statusy są czytane z ustawień każdego modułu, a błąd jednego z nich nie psuje strony;
  - pasek „Działające w Twoim sklepie”, zakładki kategorii (Płatności, Wysyłka, Marketplace'y, Księgowość, Marketing, Klienci) i wyszukiwarka (działa też bez polskich znaków);
  - `?kategoria=platnosci|wysylka|…` otwiera katalog na jednej kategorii.
- **Strona każdej integracji (`/integracje/{slug}`) — jedyne miejsce wpisywania kluczy i łączenia kont:**
  - Stripe (kreator Stripe), Przelewy24, PayU, Tpay — formularz kluczy otwarty od razu i ostrzeżenie, że połączenie zastąpi obecnego operatora;
  - InPost (ID organizacji, token ShipX), Furgonetka (logowanie), Apaczka (App ID/Secret) — dane konta, wybór kurierów i cen;
  - Allegro, BaseLinker, Fakturownia, Google Zakupy, Facebook i Instagram, Ceneo, logowanie przez Google.

  Obok połączenia jest pasek „Co zyskujesz” i „Czego potrzebujesz” z linkiem do strony serwisu. Nieznany adres pokazuje komunikat z powrotem do katalogu.
- **Płatności i Wysyłka bez powtórzeń:** zamiast formularzy operatorów i kurierów jest krótka lista z logo, statusem i linkiem „Połącz / Zarządzaj” do strony integracji. Na tych stronach zostały tylko przelew tradycyjny i pobranie (Płatności) oraz sposoby dostawy (Wysyłka).
- **Powroty z zewnętrznych serwisów trafiają na stronę integracji:** Stripe (`/integracje/stripe?stripe=…`), Furgonetka (`/integracje/furgonetka?polaczono=…`), Allegro (`/integracje/allegro?allegro=…`). Linki z produktu (Allegro) i zamówienia (faktura) też prowadzą na strony integracji.
- **Testy:**
  - panel 96/96, w tym `integration-catalog.spec.ts` (unikalne adresy, kategorie, logo każdej integracji);
  - `StripeConnectIT`, `CourierAggregatorsIT` i `AllegroIT` z nowymi adresami powrotu; `ModularityTests`.

  W przeglądarce sprawdziłem katalog, filtry, wyszukiwarkę, strony integracji płatności i kurierów oraz strony Płatności i Wysyłka; telefon 390 px bez poziomego przewijania, 0 błędów konsoli.

## Allegro bezpośrednio (2026-11-29)

- **Połączenie (Integracje → „Allegro — bezpośrednio”):** sprzedawca klika „Połącz z Allegro” i loguje się na swoje konto sprzedawcy — bez kopiowania kluczy. Działa przez jedną aplikację Shopivo zarejestrowaną w Allegro Developer (OAuth, `state` jednorazowy w Redisie, 15 min). Tokeny dostępu i odświeżania są zapisywane zaszyfrowane (AES-GCM, powiązane ze sklepem) i odświeżane automatycznie.
- **Wystawianie (strona produktu → karta „Allegro”):** „Wystaw na Allegro” dla wariantów z kodem EAN i wolnymi sztukami. Oferta jest łączona z katalogiem produktów Allegro po EAN (kategoria i parametry z katalogu), z ceną brutto i stanem ze sklepu. Gdy Allegro odmówi, karta pokazuje komunikat z Allegro (np. brak produktu o tym EAN) i można spróbować ponownie.
- **Synchronizacja co 15 minut (albo „Synchronizuj teraz”):**
  - zmienione ceny i stany idą do ofert;
  - zamówienia z Allegro (dziennik zdarzeń `READY_FOR_PROCESSING`) zmniejszają stan w sklepie — każda pozycja tylko raz.
- **Bez aplikacji Shopivo w Allegro** (brak `shopivo.allegro.client-id`/`client-secret`) karta mówi wprost, że integracja czeka na włączenie, i odsyła do BaseLinkera; produkt pokazuje to samo.
- **Backend:** `marketplaces/Allegro`, `AllegroClient`, `AllegroJobs` (`@SchedulerLock`), `AllegroController`; publiczny adres powrotu `GET /api/v1/oauth/allegro/callback`; migracja **V35** (konto, oferty, przetworzone pozycje zamówień; RLS).
- **Testy:** `AllegroIT` na atrapie API Allegro odpowiadającej formatom z dokumentacji (developer.allegro.pl). Sprawdza:
  - połączenie przez OAuth i odrzucenie nieznanego `state`;
  - ofertę z katalogu po EAN i komunikat Allegro dla nieznanego EAN;
  - zdarzenie sprzedaży zmniejsza stan jeden raz, a aktualizacja oferty wysyła nowy stan;
  - izolację sklepów i odłączenie.

  Pełne testy backendu przechodzą; panel 93/93. Karta w panelu sprawdzona w przeglądarce (stan „czeka na włączenie”).
- **Ograniczenia:**
  - nie sprawdzono z prawdziwym Allegro — potrzebna rejestracja aplikacji Shopivo (client id i secret) i konto w sandboksie Allegro;
  - produkt bez śledzenia stanu trafia na Allegro z ilością 10 (Allegro wymaga liczby);
  - dostawa, zwroty i reklamacje biorą domyślne ustawienia sprzedawcy z Allegro (muszą być tam ustawione);
  - zamówienia z Allegro tylko zmniejszają stan — nie są kopiowane do zamówień sklepu (do tego jest BaseLinker);
  - produkty bez EAN lub spoza katalogu Allegro nie zostaną wystawione.

## Faktury do zamówień przez Fakturownię (2026-11-29)

- **Połączenie (Integracje → „Faktury do zamówień — Fakturownia”):** adres konta (np. `mojafirma`; wklejony pełny adres też jest rozpoznawany) i token API. Token jest sprawdzany w Fakturowni, zapisywany zaszyfrowany i nigdy niezwracany; puste pole przy zmianie ustawień zostawia zapisany token.
- **Kiedy:** automatycznie po opłaceniu zamówienia (płatność online lub „Oznacz jako opłacone”; za pobraniem — po realizacji) albo tylko ręcznie. **Dla kogo:** każde zamówienie albo tylko gdy klient prosi o fakturę firmową. Opcjonalnie Fakturownia wysyła fakturę klientowi e-mailem.
- **Faktura VAT:**
  - nabywca: firma z NIP albo osoba prywatna, adres z danych do faktury lub dostawy;
  - pozycje: to, co klient zapłacił, brutto, z rabatem rozłożonym na pozycje, stawki VAT z produktów; dostawa i opłata za pobranie po 23%;
  - forma płatności: przelew, pobranie albo karta (online); opłacone zamówienie dostaje status „opłacona”, nieopłacone termin 7 dni;
  - numer zamówienia trafia jako `oid` z `oid_unique`, więc Fakturownia sama nie przyjmie drugiej faktury do tego samego zamówienia.
- **Zamówienie w panelu:** karta „Faktura w Fakturowni” z numerem i linkami do podglądu oraz PDF, przyczyną nieudanej próby („Spróbuj ponownie”) albo przyciskiem „Wystaw fakturę teraz”.
- **Backend:** moduł `invoicing`, nowe zdarzenie `OrderEvents.OrderPaid` (obie ścieżki opłacenia), nasłuch po zatwierdzeniu transakcji (asynchronicznie), migracja **V34** (konto, faktury zamówień; RLS).
- **Testy:** `InvoicingIT` na atrapie API odpowiadającej formatom z dokumentacji (github.com/fakturownia/api). Sprawdza:
  - zły adres i zły token;
  - fakturę automatycznie po opłaceniu (firma z NIP, pozycje, dostawa, status „opłacona”) i wysyłkę e-mailem;
  - blokadę drugiej faktury;
  - tryb ręczny z pobraniem;
  - izolację sklepów i odłączenie.

  Pełne testy backendu, panel 93/93.
- **Ograniczenia:**
  - z prawdziwą Fakturownią nie sprawdzono (subdomeny `*.fakturownia.pl` są w tym środowisku zablokowane, potrzebne konto testowe);
  - korekty faktur przy zwrotach robi się w Fakturowni;
  - **inFakt nie jest zrobiony:** dokumentacja API (docs.infakt.pl) jest za zabezpieczeniem przed botami; z prawdziwego API potwierdzony jest tylko nagłówek `X-inFakt-ApiKey`.

## BaseLinker: produkty na Allegro, Amazon i inne kanały, sprzedaż zmniejsza stan w sklepie (2026-11-29)

- **Połączenie:** w Integracjach sprzedawca wkleja token API BaseLinkera. Token jest sprawdzany w BaseLinkerze, zapisywany zaszyfrowany (AES-GCM, powiązany ze sklepem) i nigdy niezwracany. Potem sprzedawca wybiera katalog, grupę cenową i magazyn ze swojego konta; stan da się zapisać tylko w magazynach `bl_…`.
- **Synchronizacja** (co 15 min po włączeniu oraz przyciskiem „Synchronizuj teraz”):
  1. **Sprzedaże z marketplace'ów:** potwierdzone zamówienia BaseLinkera (`getOrders` od ostatniej daty potwierdzenia) zmniejszają stan powiązanych wariantów w sklepie. Każda pozycja liczy się raz, ruch magazynowy ma notatkę „Sprzedaż przez BaseLinker (allegro)” i odnośnik `BL-<nr>`. Zamówienia sprzed połączenia są pomijane. Gdy wolny stan jest za mały, pozycja jest zapisana bez zmiany stanu.
  2. **Produkty:** aktywne i po premierze trafiają do katalogu przez `addInventoryProduct`: nazwa, opis bez formatowania, marka, SKU, EAN, VAT, waga i do 16 zdjęć. Produkt z opcjami staje się rodzicem z wariantami. Ponownie wysyłane są tylko zmienione produkty (odcisk danych), najwyżej 60 zapisów na przebieg, reszta w następnym (limit API: 100 zapytań na minutę).
  3. **Ceny i stany** wszystkich powiązanych wariantów zbiorczo (`updateInventoryProductsPrices/Stock`, do 1000 na raz): cena, którą płaci klient sklepu (brutto, z promocją), i wolny stan.
- **Panel → Integracje → „Allegro, Amazon i inne — przez BaseLinker”:** instrukcja, połączenie, wybór katalogu, grupy cenowej i magazynu, włącznik automatycznej synchronizacji, wynik ostatniej synchronizacji (liczba produktów i sprzedaży), odłączenie.
- **Moduł** `marketplaces` (Spring Modulith), migracja **V33** (konto, powiązania produktów, przetworzone pozycje zamówień; RLS).
- **Testy:** `BaseLinkerIT` na atrapie API odpowiadającej formatami z dokumentacji. Sprawdza: zły token, wybór katalogu (błędny katalog i magazyn odrzucone), pierwszą wysyłkę (rodzic + 2 warianty + produkt prosty, bez szkiców), drugi przebieg bez ponownej wysyłki, sprzedaż z Allegro odejmowaną raz, stan odesłany do BaseLinkera, izolację sklepów i odłączenie. Moduły OK, panel 93/93. Z prawdziwym API sprawdzony format błędu tokenu (`ERROR_BAD_TOKEN`); karta w panelu pokazuje go czytelnie.
- **Ograniczenia:**
  - pełnej synchronizacji nie sprawdzono na prawdziwym koncie BaseLinkera (potrzebny token konta testowego);
  - zamówienia z marketplace'ów obsługuje się w BaseLinkerze (do Shopivo trafia tylko zmiana stanu);
  - kategorie i parametry ofert Allegro ustawia się w BaseLinkerze;
  - zamówienia ze sklepu Shopivo nie są wysyłane do BaseLinkera.

## Porównywarki i reklamy: pliki produktów dla Google, Facebooka/Instagrama i Ceneo (2026-11-29)

- **Adresy w każdym opublikowanym sklepie:** `https://<sklep>/feeds/google.xml` (Google Merchant Center; ten sam plik przyjmuje katalog Meta) i `https://<sklep>/feeds/ceneo.xml` (format Ceneo).
- **Zawartość:** każdy wariant, który klient może kupić teraz: produkt aktywny i po premierze; szkice i zapowiedzi pominięte. Pliki zawierają:
  - cenę z promocją (`g:price` + `g:sale_price` przy obniżce), dostępność i stan;
  - EAN (`g:gtin`), markę, SKU (`g:mpn`), kolor i rozmiar z opcji;
  - wagę, kategorię (ścieżka) i do 10 zdjęć;
  - opis bez formatowania Markdown.

  Ceneo dostaje tylko dostępne warianty.
- **Link do wariantu:** `/produkt/<slug>?wariant=<id>` — strona produktu w każdym szablonie ma ten wariant wybrany i pokazuje jego cenę (wymóg Google).
- **Panel → Integracje → „Porównywarki i reklamy”:** link do skopiowania i krótka instrukcja dla Google, Meta i Ceneo; ostrzeżenie, gdy sklep nie jest opublikowany.
- **Bezpieczeństwo:** tylko publiczne dane katalogu, wszystko escapowane (także znaki niedozwolone w XML), sklep nieopublikowany i podgląd → 404, cache 30 min.
- **Testy:** `ProductFeedsIT` (zawartość obu plików, pominięte szkice i zapowiedzi, ceny, EAN, kategorie, opis, sklep nieopublikowany 404); storefront 33/33 (wybór wariantu z linku, każdy szablon); panel 93/93; ręcznie na sklepie Velmira przez domenę sklepu (4 produkty w obu plikach).
- **Ograniczenia:**
  - koszty dostawy ustawia się w Merchant Center (plik ich nie podaje);
  - limit 20 000 wariantów na plik;
  - kategorie sklepu nie są mapowane na taksonomię Google ani Ceneo (robi się to w ich panelach).

## „Pokazać w sklepie?” — baner promocji, pasek darmowej dostawy, odliczanie jednym kliknięciem (2026-11-29)

- **Po ustawieniu panel pyta:**
  - nowa promocja: „Pokazać baner tej promocji w sklepie?” (wąski pasek nad nagłówkiem na każdej stronie, z rabatem i odliczaniem, tylko w czasie promocji);
  - zapisany próg „Darmowa od” w Wysyłce: „Pokazać pasek »Darmowa dostawa od …«?”;
  - produkt z ustawioną premierą (zapowiedź, aktywny): „Dodać odliczanie do premiery na stronę główną?”.
- **Przełącznik „W sklepie”** w tych samych miejscach (promocja, Wysyłka, karta „Premiera (drop)”): pokazuje stan i pozwala włączyć lub wyłączyć bez otwierania edytora; link „Dopasuj w edytorze”.
- **Działa od razu:** sekcja trafia do opublikowanego wyglądu i do szkicu edytora; inne nieopublikowane zmiany z edytora zostają nieopublikowane. Otwarty edytor wczytuje nową wersję zamiast nadpisać zmianę. Gdy wybrany szablon nie jest jeszcze opublikowany, zmiana trafia do szkicu („pojawi się po opublikowaniu”).
- **API:** `GET/POST /template/quick-sections` (`PROMOTION` + id, `FREE_SHIPPING`, `DROP` + slug); zmiana wymaga uprawnienia do wyglądu (`THEMES_WRITE`), wpis w dzienniku zdarzeń.
- **Testy:** `TemplateDocsIT` (dodanie na żywo, idempotencja, ukrycie, nieopublikowany szkic nietknięty, błędne odwołania, inny sklep 404); panel 93/93; E2E na Velmirze: pytanie po utworzeniu promocji → baner w sklepie od razu, pasek „Darmowa dostawa od 150 zł”, ukrycie z panelu.
- **Ograniczenia:**
  - miejsce jest stałe (pasek nad nagłówkiem, odliczanie pod pierwszą sekcją strony głównej); zmienia się je w edytorze;
  - pytanie przy produkcie pojawia się tylko dla „Zapowiedzi z odliczaniem” (produktu „Ukrytego do premiery” sklep nie może pokazać wcześniej).

## Etap 6: usunięty stary silnik sklepu i szablon Véra (2026-11-29)

- **Sklep:** wszystkie strony renderuje silnik szablonów (`templates/<nazwa>/`). Usunięte strony, motywy i komponenty Angular witryny (`app/pages`, `app/themes`, `app/ui`, `app/core`), arkusz Tailwind witryny oraz fonty Véry. Paczka przeglądarkowa witryny ma 91 kB i nie jest serwowana (Angular zostaje tylko jako punkt wejścia buildera).
- **Strony stanu w silniku** (bez skryptów, `noindex`): sklep w przygotowaniu (nazwa sklepu, 200), brak sklepu (404), brakujący plik (404 po sprawdzeniu przekierowań), backend niedostępny (503).
- **CSP witryny:** `script-src 'self' https://challenges.cloudflare.com` — bez nonce i haszy, bo strony nie mają skryptów inline.
- **Backend:**
  - `ThemeRegistry` to lista 4 szablonów (Bawiloo, Velmira — domyślny, Lullora, Nordivo) z kolorami do galerii;
  - usunięte pola ustawień motywu, `SectionRegistry`, Véra (preset, grafiki, przykładowe produkty) oraz grafiki „hero/about” starego Bawiloo;
  - `PUT /theme` przyjmuje tylko `{code, version}`; `GET /theme` nie ma już `fields` ani `sectionTypes`;
  - migracja **V32**: `store_themes` trzyma tylko kod szablonu, Véra i wycofane szablony bez odpowiednika przechodzą na Velmirę.
- **Panel:**
  - usunięty stary edytor sekcji; „Edytor wyglądu” otwiera zawsze nowy edytor;
  - „Wygląd sklepu” pokazuje zrzut szablonu i stan z nowego edytora (sekcje strony głównej, nagłówka i stopki, własne kolory, publikacja dokumentu szablonu);
  - galeria i szczegóły szablonu korzystają z prawdziwych zrzutów (dodane zrzuty Bawiloo) zamiast rysowanej makiety; filtry stylu pokazują tylko style, które mają szablony.
- **Sklepy testowe:** w kodzie nie ma nic, co je zakłada; istnieją tylko w lokalnej bazie deweloperskiej (zakładane przez skrypty E2E), więc nie było czego usuwać z repozytorium.
- **Testy:**
  - backend: `ThemeIT` (zamiast `ThemeSectionsIT`), `StorefrontIT`, `TemplateDocsIT`, `ThemeRegistryTest`, migracja V32 na danych deweloperskich;
  - storefront 31/31 (odpadły testy usuniętych komponentów, doszedł test stron stanu);
  - panel 93/93, build panelu, administratora i witryny OK;
  - E2E: 4 sklepy (strona główna, katalog, 404 z szablonu, brakujący plik), nieznany sklep, sklep nieopublikowany, panel (Wygląd sklepu, galeria, szczegóły szablonu, edytor) bez błędów w konsoli.
- **Ograniczenie:** teksty ze starego silnika (stary baner, pasek informacyjny, ustawienia social media) nie zostały przeniesione do dokumentu szablonu — nowy edytor ma własne sekcje.

## Sekcje zależne od panelu: baner z promocji, odliczanie z premiery, pasek darmowej dostawy (2026-11-29)

- **Zasada:** sekcje, które coś obiecują klientowi, biorą dane z panelu i nie da się w nich wpisać tych danych ręcznie. Schemat sekcji ma `"requires"` (`promotion`, `release`, `free_shipping`). Gdy danych brak, sekcja nie pojawia się w sklepie.
- **Komunikaty w edytorze:**
  - w podglądzie: ramka z powodem (widoczna tylko w edytorze);
  - w ustawieniach sekcji: komunikat, co ustawić, z przyciskiem do Promocji, Produktów albo Wysyłki (otwiera się w nowej karcie, a po powrocie listy i podgląd odświeżają się same);
  - w „Dodaj sekcję”: ostrzeżenie pod nazwą, np. „Brak promocji czasowej”.
- **Baner kampanii:**
  - wymaga promocji czasowej;
  - rabat (także „do −30%” przy różnych rabatach), odliczanie do końca i produkty pochodzą z promocji, a etykieta domyślnie to jej nazwa;
  - nowa opcja „Przed startem promocji”: nie pokazuj albo zapowiedź z odliczaniem do startu — o czasie sekcja sama renderuje się od nowa już z rabatem;
  - usunięte ręczne pola „Koniec kampanii” i „Wyróżnienie”; stare wartości w dokumentach są pomijane.
- **Odliczanie do dropu:**
  - liczy wyłącznie do premiery wybranego produktu (Produkty → „Premiera (drop)”); ręczna data usunięta;
  - lista produktów w edytorze pokazuje tylko produkty z nadchodzącą premierą, z datą;
  - pusty nagłówek oznacza nazwę produktu;
  - produkt już w sprzedaży albo bez premiery: sekcja ukryta (komunikat „Gdy odliczanie dobiegnie końca” działa na otwartej stronie).
- **Pasek darmowej dostawy (nowa sekcja wspólna, każdy szablon):**
  - próg to najniższy „Darmowa od” wśród aktywnych metod dostawy (`GET /storefront/store` → `freeShippingFromMinor`, w szablonie `shop.free_shipping_from`);
  - teksty z `{kwota}` / `{brakuje}`: pusty koszyk, brakuje do progu (z paskiem postępu), próg osiągnięty;
  - skrypt sklepu przelicza je po każdej zmianie koszyka.
- **Backend:**
  - `ProductRow.releaseAt` na liście produktów w panelu;
  - `ShippingMethods.freeShippingFrom()`;
  - `TemplatePackages.Section.requires`.
- **Testy:**
  - ProductReleaseIT, TemplateDocsIT, ModularityTests — zielone;
  - storefront 44/44, panel 93/93, build panelu OK;
  - E2E edytora na Velmirze: komunikaty, ostrzeżenie w „Dodaj sekcję”, pasek „Darmowa dostawa od 150 zł”, brak komunikatów i banera na żywym sklepie.
- **Ograniczenia:**
  - lista produktów z premierą w edytorze bierze 100 ostatnio zmienionych aktywnych produktów;
  - podgląd odświeża dane po powrocie do karty edytora (nie na bieżąco);
  - kalendarz okazji działa przez promocje: baner pokazuje promocję zaplanowaną z kalendarza, nie samą okazję.

## Kolory całego szablonu i każdej sekcji; baner w stylu szablonu (2026-11-29)

- **Baner kampanii:** jeden styl — szablonu (bez „Black Week / Wyprzedaż / własne”); kolory każdego elementu osobno: tło, tekst, etykieta i wyróżnienie, tekst etykiety, przycisk, tekst przycisku (puste = kolory szablonu). Nowe pole koloru w edytorze: próbnik, kod HEX, „Szablonu”.
- **Kolory szablonu (cały sklep):** w edytorze „Kolory szablonu” — role każdego szablonu (Velmira 10, Nordivo 8, Lullora 9, Bawiloo 11: tło strony, tło sekcji, tekst, tekst pomocniczy, kolor główny, akcenty, linie, cena promocyjna…). Zmiana działa w całym sklepie: nagłówek, sekcje, karty produktów, przyciski, koszyk, zamówienie; podgląd na żywo, cofanie, szkic i publikacja jak reszta edytora.
- **Kolory tej sekcji:** te same role dla jednej sekcji (np. granatowe „Odliczanie do dropu” przy zielonym sklepie).
- **Szablony:** CSS 4 szablonów przepisany na zmienne (`tools/template-colors.mjs`): role + 186 odcieni (gradienty, najechania, tła) liczonych z koloru roli; bez zmian kolorów wygląd 1:1 jak wcześniej.
- **Backend:** role w paczce szablonu i w odpowiedzi edytora, walidacja `colors` sklepu i sekcji (tylko role szablonu, `#rrggbb`), puste kolory w ustawieniach; ustawienia usunięte z szablonu są pomijane zamiast blokować zapis (sklepy z dawnym „Styl” banera).
- **Testy:** `TemplateDocsIT` ✔ (paleta, kolory sekcji, puste kolory, odrzucenia, pominięte stare ustawienie), sklep 43/43 (zmienne, odcienie, każda rola obecna w CSS, wstrzyknięcie odrzucone), panel ✔; E2E na sklepie Velmira: paleta (kolor główny i tło sekcji) zmienia baner, przyciski i karty; sekcja z własnymi kolorami; zapis szkicu, 0 błędów.

## „Dodaj sekcję”: gotowe podglądy WebP (2026-11-29)

- Kafelki okna „Dodaj sekcję” to teraz obrazki WebP dostarczane z szablonem (`templates/<nazwa>/assets/previews/`, 41 plików, ok. 15 KB każdy) — wczytują się od razu (~20–30 ms), bez renderowania kilkunastu stron naraz. Żywy podgląd zostaje tylko awaryjnie, gdy obrazka brak.
- Obrazki generuje `frontend/tools/section-previews.mjs` z danych demo szablonu (`/_shop/editor/section` działa teraz także w trybie demo `?szablon=KOD`; konwersja do WebP w Chromium, bez dodatkowych bibliotek). Opis w `docs/TEMPLATE_FORMAT.md`.
- **Testy:** E2E — 4 szablony, wszystkie kafelki obrazkami (8/9/14/10), 0 ramek, 0 błędów; panel i sklep budują się.

## Edytor produktu: opis z formatowaniem, cena z marżą, osobny magazyn (2026-11-29)

- **Opis z formatowaniem** (`sv-rich-text-editor`): akapit / nagłówek / podtytuł, pogrubienie, kursywa, listy punktowana i numerowana, link, usuwanie formatowania; wklejany tekst bez formatowania. Zapisuje ten sam podzbiór Markdown co strony i blog (`toMarkdown`), więc nic wklejonego nie wstrzyknie znaczników.
- **Sklep:** filtr Liquid `rich` (`richTextHtml` w shared-models: tekst escapowany, linki tylko http(s)/mailto/tel/względne) — opis w 4 szablonach jako `.shop-rich` (nagłówki, listy, linki w stylu szablonu, `_shared/shared.css`); meta description i JSON-LD z czystego tekstu (`plainText`). Stare opisy (zwykły tekst) wyglądają jak wcześniej.
- **Cena:** osobna karta — cena, cena przed obniżką (z notą Omnibus), koszt zakupu, a obok wyliczony **zysk i marża** (ujemne na czerwono).
- **Magazyn:** osobna karta — SKU, kod kreskowy, śledzenie stanu z wyraźnym „Dostępne N szt. · Zmień stan”, sprzedaż przy braku.
- **Status:** opis, co oznacza wybrany status, i „Zobacz w sklepie”; w nagłówku „Podgląd” (aktywny produkt w opublikowanym sklepie). Kategorie w przewijanej liście; poprawiony odstęp kart Paczka/SEO.
- **Testy:** panel 93/93 (Markdown z edytora, lista w akapicie z Chrome, obieg tam i z powrotem), sklep 41/41 (escapowanie, niebezpieczny link zostaje tekstem); E2E: nagłówek + pogrubienie + lista wpisane w edytorze → zapis → ten sam opis w sklepie Bawiloo, marża 53% dla 17,99/8,50 zł, 0 błędów konsoli.

## Przegląd: dowolny okres, porównanie okresów, szczegóły sprzedaży (2026-11-29)

- **Okienko wyboru okresu** (`sv-period-picker`, shared-ui): gotowe zakresy (dziś, wczoraj, 7/30/90 dni, ten i poprzedni miesiąc, ten i poprzedni rok), dowolny zakres na kalendarzu albo wpisany, porównanie z poprzednim okresem tej samej długości, z tymi samymi dniami rok wcześniej albo bez porównania; „Zastosuj”. Okres zapamiętany (gotowe zakresy przesuwają się z kalendarzem). Najwyżej 2 lata.
- **Raporty za dowolny okres** (`SalesReport`, dni polskie, oba końce włącznie, anulowane pominięte): `GET /reports/daily`, `/reports/summary`, `/reports/top-products` (`from`, `to`). Podsumowanie: przychód, zamówienia, sztuki, rabaty, wysyłka, anulowane, klienci (nowi = pierwsze zamówienie w historii sklepu przypada na okres; powracający), metody płatności, źródła zamówień, zwroty/reklamacje, koszyki z zamówieniem i porzucone (otwarte z produktami, bez ruchu od godziny).
- **Przegląd:** karty i wykres liczą wybrany okres i porównanie (wykres tygodniowy powyżej 62 dni); nowe karty „Szczegóły okresu” (sztuki, rabaty, nowi klienci, koszyki z zamówieniem i porzucone, zwroty, anulowane — każda ze zmianą, przy „mniej = lepiej” kolory odwrócone; podział klientów nowi/powracający) oraz „Płatności i źródła” (udział w przychodzie).
- **Testy:** `OrdersIT` (podsumowanie dnia z zamówieniem, pusty okres, długość dziennej serii, błędy okresu) ✔; panel 91/91 (zakresy, porównania, rok przestępny, etykiety); E2E: okienko, zakres z kalendarza + porównanie rok wcześniej, 90 dni, telefon bez poziomego przewijania, 0 błędów konsoli.
- **Czego nie liczymy:** odwiedzin sklepu i współczynnika konwersji — sklep nie zbiera jeszcze statystyk ruchu (wymaga zgody cookies i osobnego modułu).

## Przegląd sklepu: wskaźniki z porównaniem, wykres, najlepiej sprzedające się (2026-11-29)

- **Okres** 7 / 30 / 90 dni (zapamiętany w przeglądarce).
- **Karty wskaźników:** przychód, zamówienia, średnia wartość zamówienia — każda ze zmianą względem poprzedniego okresu tej samej długości (▲/▼ %, „nowe”, gdy wcześniej nic nie było); kliknięcie zmienia wykres. Czwarta karta: zamówienia do realizacji (prowadzi do listy) i ile czeka na płatność.
- **Wykres** wybranego wskaźnika z przerywaną linią poprzedniego okresu (dla 90 dni tygodniowo). Jedno zapytanie `orders/daily?days=2×okres`.
- **Najlepiej sprzedające się** produkty okresu (nowy endpoint `GET /orders/top-products?days=&limit=`, `SalesReport`: przychód po rabatach, sztuki, zdjęcie; anulowane pominięte) ze zdjęciem i paskiem udziału; **Ostatnie zamówienia** jako tabela z nagłówkami; **Niski stan** ze zdjęciami.
- Przewodnik konfiguracji pokazuje tylko nieukończone kroki („Pokaż ukończone”), „Do zrobienia” ma dzisiejszą sprzedaż w nagłówku.
- **Testy:** `OrdersIT` (top-products: suma = wartość zamówienia, kolejność) ✔, panel ✔; zrzuty z danymi testowymi (zamówienia utworzone przez API w lokalnej bazie), telefon bez poziomego przewijania, 0 błędów konsoli.

## Formularze panelu: jeden pasek „Niezapisane zmiany” i jeden nagłówek (2026-11-29)

- **Pasek niezapisanych zmian** (`sv-unsaved-bar`, shared-ui) we wszystkich formularzach:
  - produkt (nowy i edycja), promocja czasowa, rabat, klient, strona i wpis na blogu, Ustawienia (Ogólne, Dane firmy), Płatności, nowe zamówienie, konto użytkownika;
  - pojawia się dopiero po zmianie (po otwarciu formularza go nie ma), ma przyciski „Odrzuć” i „Zapisz” (dla nowych: „Dodaj produkt”, „Utwórz zamówienie”…), zastąpił przyciski zapisu w nagłówkach i trzy różne paski, które były wcześniej.
- **Nie da się wyjść bez zapisania albo odrzucenia:** strażnik trasy (`unsavedChangesGuard`, `canDeactivate`) blokuje linki, menu, przełączanie sklepu i przycisk „wstecz” przeglądarki (`canceledNavigationResolution: 'computed'` — historia zostaje na miejscu). Pasek wtedy trzęsie się i na czerwono prosi „Zapisz albo odrzuć zmiany, zanim wyjdziesz”. Zamknięcie karty z niezapisanymi zmianami pyta przeglądarka (`beforeunload`). Formularze z polami ngModel śledzi `FormChanges` (porównanie ze stanem po wczytaniu/zapisie).
- **Wspólny nagłówek edycji** (`sv-edit-header`) jak w rabatach: przycisk wstecz, okruszki (ikona działu / lista / element), tytuł ze statusem i akcje (Duplikuj, Usuń…) — w produkcie, promocji, kliencie, stronie/wpisie, zamówieniu i nowym zamówieniu.
- **Karty** (`sv-card` i karty edytora rabatów, także podsumowanie po prawej) mają cień jak w Shopify: miękki cień pod spodem i obwódkę ciemniejszą od dołu zamiast płaskiej ramki.
- **Testy:** panel 88/88; E2E dla 7 formularzy: brak paska po otwarciu, pasek po zmianie, zablokowane wyjście z ostrzeżeniem, „Odrzuć” przywraca wartości; „wstecz” w przeglądarce zablokowane, po odrzuceniu działa; 0 błędów konsoli.

## Edytor szablonu: podglądy sekcji, spokojniejszy wygląd; dawny układ nawigacji (2026-11-29)

- **„Dodaj sekcję” z podglądem:** szersze okno (3 kolumny), każda sekcja jako miniatura wyrenderowana przez sklep w stylu szablonu (z danymi sklepu i domyślną treścią, jaką szablon ma na swoich stronach), wyszukiwarka sekcji. Nowy adres SSR `/_shop/editor/section?type=…&podglad=<token>` (tylko z tokenem podglądu, bez nagłówka, stopki i nakładki edytora, `noindex`). Sekcje czekające na treść (np. odliczanie bez daty) pokazują się jak w edytorze.
- **Edytor:** lista sekcji z ikoną rodzaju sekcji, uchwyt przeciągania widoczny po najechaniu, nagłówki grup (Nagłówek / strona / Stopka), spokojne „Dodaj sekcję” i „Dodaj: element”; w ustawieniach pasek ikon (wyżej, niżej, powiel, ukryj, usuń) zamiast tekstowych „↑ ↓”, wskazówki z ikonami.
- **Nawigacja panelu:** na prośbę użytkownika wrócił dawny układ — przełącznik sklepu i konto tylko w Ustawieniach, a po wejściu w Ustawienia główny pasek zwęża się do ikon, obok kolumna ustawień. Zostały rozwijane podmenu z ikonami (Zamówienia, Produkty, Promocje, Klienci).
- **Testy:** panel i sklep (wyniki niżej w commicie), E2E: okno dodawania sekcji we wszystkich 4 szablonach (8/9/14/10 podglądów, 0 błędów), nawigacja (komputer i telefon, bez poziomego przewijania).

## Promocje: kalendarz okazji, grafiki, różne rabaty na produkty (2026-11-29)

- **Różne rabaty w jednej promocji:** przy „Wybranych produktach” każdy produkt może mieć własny rabat (np. −5%, −15%, −30%); puste pole = rabat domyślny promocji. Baza: `promotion_products.discount_value` + funkcja `promotion_value` (V31), używana przez widok `variant_prices` i przez cenę Omnibus. Trwającej promocji nie da się zmienić także w tych wartościach. API zwraca `valueMin`/`valueMax`, a sklep pokazuje w banerze kampanii „do −30%”.
- **Kalendarz okazji** (25 okazji): Black Week, Black Friday, Cyber Monday, 11.11, Mikołajki, Święta, wyprzedaż poświąteczna i zimowa, Dzień Babci i Dziadka, Walentynki, Dzień Kobiet, wiosna, Wielkanoc (liczona co rok), Majówka, Dzień Matki, Dziecka i Ojca, letnia wyprzedaż, powrót do szkoły, Dzień Chłopaka, Halloween oraz okazje bez daty (weekend zniżek, flash sale 24 h, urodziny sklepu, wyprzedaż). Na liście promocji widać 4 najbliższe okazje, a po rozwinięciu cały rok; okazja, która ma już promocję, linkuje do niej. „Zaplanuj promocję” albo wybór w edytorze uzupełnia nazwę, najbliższy termin i typowy rabat; wszystko można zmienić. Okazja zapisuje się w `promotions.occasion`.
- **Grafika promocji:** generowana (SVG) z okazji, rabatu („do −30%” przy różnych rabatach), terminu i nazwy sklepu. Każda okazja ma własne kolory i motyw. Grafika jest miniaturą na liście i podglądem w edytorze; można ją pobrać jako PNG: baner 1200×628 i post 1080×1080.
- **Testy:** `PromotionsIT` (nowy test: rabaty per produkt w cenach sklepu, walidacja, blokada przy trwającej promocji, `valueMax`) ✔; panel 88/88 (daty okazji, Black Friday, Wielkanoc, weekend, escapowanie w grafice); sklep 40/40 („do −30%”); E2E w przeglądarce (kalendarz, utworzenie promocji Black Week z rabatami 5/30/domyślny, pobranie PNG, telefon bez poziomego przewijania, 0 błędów konsoli).
- **Ograniczenia:** rabat per produkt tylko przy wybranych produktach (nie per kategoria). Grafika jest w panelu do pobrania; sklep jej sam nie wyświetla, bo baner kampanii ma styl szablonu.

## Strona szablonu z podglądem demo (2026-11-27)

- **Strona szablonu w panelu:** szczegóły, liczba sklepów korzystających z szablonu i żywy podgląd demo z przykładowymi produktami (komputer i telefon). Do tego „Otwórz w nowej karcie” i „Wybierz szablon”.
- **Demo:** osobne API z katalogiem szablonu (katalogi współdzielone między szablonami); koszyk, zamówienia i konta są wyłączone, strony mają noindex.
- **Edytor i sklep:** już bez przykładowych produktów, tylko produkty sprzedawcy.
- **E2E:**
  - galeria pokazuje licznik, strona szablonu ma podgląd z 14 produktami;
  - w demo przejście na stronę produktu działa, a „Dodaj do koszyka” pokazuje komunikat podglądu;
  - po wyborze edytor pokazuje 0 przykładów, a licznik wzrasta;
  - 0 błędów konsoli.

## Polecanie produktów (2026-11-27)

- **Moduł `recommendations` — gotowe listy** (`/storefront/collections/…`): bestsellery z wygaszaniem, promocje wg obniżki, ostatnie sztuki, najlepiej oceniane (średnia bayesowska), wróciły do sprzedaży i nowości, z filtrem kategorii.
- **Przy produkcie i w koszyku:**
  - „Często kupowane razem” — tylko prawdziwe pary, ze współczynnikiem osłabiającym bestsellery;
  - „Podobne”;
  - podpowiedzi do koszyka ułożone pod próg darmowej dostawy.
- **Witryna:**
  - nowe źródła w sekcji „Produkty”;
  - dwie sekcje na stronie produktu;
  - „Dodaj do zamówienia” w bocznym koszyku (z dodaniem jednym kliknięciem) i na stronie koszyka.
- **Testy i E2E:**
  - `RecommendationsIT` na prawdziwych zamówieniach: anulowane się nie liczą, promocje i ostatnie sztuki nie są „dopychane”, odświeżanie po zamówieniu;
  - E2E na Bawiloo: 4 zamówienia → bestsellery i „kupowane razem” zgodne z zamówieniami, „+ Dodaj” w koszyku, 0 błędów konsoli.
- **Opis:** [RECOMMENDATIONS.md](RECOMMENDATIONS.md). Etap 3 (personalizacja, statystyki) jeszcze nie jest zrobiony.

## Szablon Véra i grafiki szablonów (2026-11-27)

- **Grafiki szablonów jako odnośniki `tpl:<szablon>/<nazwa>`:**
  - pliki leżą przy kodzie (`resources/themes/`), są wspólne dla wszystkich sklepów i serwowane publicznie z cache;
  - edytor pokazuje je od razu, a sprzedawca może każde podmienić na własne (i przywrócić);
  - walidacja odrzuca nieznane odnośniki;
  - opis architektury: [THEMES.md](THEMES.md), licencje: [THEME_ASSETS.md](THEME_ASSETS.md).
- **Szablon Véra (pierwszy z własnym kodem):**
  - nagłówek, stopka i boczny koszyk z progiem darmowej dostawy;
  - karta produktu 3:4 z szybkim dodaniem do koszyka;
  - galeria strony produktu z pionowymi miniaturami;
  - samohostowane fonty Cormorant Garamond i Plus Jakarta Sans.
- **Nowe sekcje i opcje sekcji (dla wszystkich szablonów):**
  - „Kafelki ze zdjęciami” i „Baner na zdjęciu”;
  - baner „Magazyn” z drugim przyciskiem i kartą polecanego produktu;
  - nadtytuły;
  - filtry kategorii i sortowanie w sekcji produktów.
- **Przykładowe produkty szablonu:**
  - 8 produktów Véry widocznych tylko w podglądzie pustego sklepu; klienci ich nie widzą;
  - na życzenie można je dodać do sklepu jako zwykłe produkty (ze zdjęciami, rozmiarami i kategoriami);
  - miniatura Véry w galerii ma ciemny pasek, rozstrzelone logo, zdjęcia produktów i poprawiony widok telefonu;
  - E2E: pusty sklep → 8 przykładów i notka w podglądzie, zero przykładów na żywo → dodanie 8 produktów → podgląd pokazuje prawdziwe produkty; 0 błędów konsoli.
- **Szablon Bawiloo (zabawki, pierwsza, ciemna wersja):**
  - własny nagłówek, stopka i karta produktu; 24 grafiki; 16 przykładowych zabawek;
  - nowe opcje sekcji: baner „Radosny”, kafelki okrągłe z przyciskiem, druga linia nagłówka i opis, karuzela produktów, zdjęcie „kwiatek”, nadtytuły w obrazie z tekstem i newsletterze;
  - grafiki szablonu mogą być w WebP;
  - E2E: podgląd pustego sklepu pokazuje 14 przykładów → dodanie 16 produktów → strona sklepu: karuzela się przewija, „Do koszyka” otwiera boczny koszyk z progiem dostawy, telefon bez poziomego przewijania, 0 zapytań zewnętrznych, 0 błędów konsoli i HTTP.
- **Tylko dwa szablony: Véra i Bawiloo.**
  - Wycofane kody przechodzą na następcę razem z ustawieniami.
  - W Bawiloo „Ulubione zabawki dzieci” to prawdziwe kategorie w jednej linii z „Zobacz więcej”.
  - Przykładowe kategorie mają zdjęcia.
  - Miniatury w galerii: proporcje jak na stronie, ikony w nagłówku, falowana krawędź z łuków.
- **Jasne Bawiloo (nowy `index.html`, 2026-11-27):**
  - kremowe tło, białe karty, złoty nagłówek z ciemnym tekstem, stopka na kremowym tle;
  - kategorie jako zdjęcia bez tła (`cutouts`) w jednej linii z „Zobacz więcej”; grafiki kategorii wycięte z tła;
  - slider promocji z wyróżnionym produktem (`ui/spotlight-carousel.ts`): strzałki, kropki, klawiatura, przesuwanie, zapętlenie, komunikaty dla czytnika ekranu;
  - kolory tekstu dobierane do kontrastu (`--sf-on-accent`, `--sf-accent-ink`), więc działa też z kolorami sprzedawcy;
  - poprawka rekomendacji: pusta lista nie trafia do pamięci podręcznej (wcześniej w nowym sklepie bestsellery były puste przez 2 minuty po dodaniu produktów) — test `RecommendationsIT`;
  - E2E: szczegóły szablonu (8 slajdów w demo) → wybór → 16 przykładów → strona sklepu: slider (strzałka, ←, kropka, przesunięcie, klik w środek otwiera produkt), 6 kategorii z `multiply`, 6 bestsellerów, boczny koszyk; telefon: 3 kategorie → 6 po „Zobacz więcej”, bez poziomego przewijania; 0 błędów konsoli i 0 zapytań zewnętrznych.
  - Ograniczenie: sklepy z ciemnym Bawiloo zachowują zapisane kolory; jasna wersja po ponownym wyborze szablonu.
- **Koszyk do wyboru w edytorze (2026-11-28):** wysuwany panel albo osobna strona (`cartStyle`). Test `ThemeSectionsIT`. E2E: panel otwiera się po dodaniu produktu → zmiana na „Osobna strona” → w nagłówku link do `/koszyk`, panelu nie ma, potwierdzenie z linkiem na karcie i na stronie produktu; 0 błędów konsoli.
- **Poprawka:** lista produktów obsługuje `?promocje=tak`. Wcześniej linki „Promocje” z sekcji pokazywały wszystkie produkty.
- **E2E (Playwright, poza repo):**
  - **Przepływ:** sklep modowy z 8 produktami → wybór Véry w galerii → edytor → publikacja → strona główna (filtry: Akcesoria 2, Promocje 2) → szybkie dodanie produktu bez wariantów (boczny koszyk) → produkt z rozmiarami prowadzi na stronę produktu → dodanie z wyborem rozmiaru → `/produkty?promocje=tak`.
  - **Edytor:** podmiana zdjęcia banera na własne, zapis, przywrócenie zdjęcia szablonu.
  - **Wynik:** iPhone 13 bez poziomego przewijania, 0 błędów konsoli, 0 zapytań do zewnętrznych hostów (fonty z `/fonts`).
- **Ograniczenia:**
  - komponenty Véry są w paczce startowej witryny (+~40 kB, próg ostrzeżenia 600 kB); przy kolejnych szablonach — leniwe ładowanie;
  - kafelki z linkiem `https://` prowadzą do wszystkich produktów (obsługiwane są linki wewnętrzne);
  - pole „Wysokość” banera nie wpływa na układ „Magazyn”;
  - zdjęcia z HTML-a są z Unsplash — dobre jako start, ale sprzedawca powinien użyć własnych.

## Nawigacja panelu: porządek w menu, zdjęcia w Magazynie (2026-11-29)

- Wrócił poprzedni, ciemny pasek boczny (na prośbę użytkownika; wersja jasna z górnym paskiem była tylko chwilę). Z nowej wersji zostało:
  - **rozwijane podmenu z ikonami** (otwiera się po kliknięciu pozycji): Zamówienia → Wszystkie zamówienia, Zwroty i reklamacje; Produkty → Wszystkie produkty, Kategorie i marki, Magazyn, Opinie; Promocje → Promocje czasowe, Rabaty i kody; Klienci → Wszyscy klienci, Newsletter; „Sklep internetowy” bez zmian;
  - przełącznik sklepu (status, otwarcie sklepu, inne sklepy) zawsze na górze paska, konto na dole — wcześniej tylko w ustawieniach;
  - ustawienia w tej samej kolumnie (zamiast wąskiej kolumny ikon i drugiej kolumny), z „← Ustawienia”;
  - wyszukiwarka znajduje też podstrony.
- **Magazyn:** miniatura zdjęcia produktu przy każdym wariancie (API `inventory` zwraca `thumbnailUrl`).
- **Testy:** panel 81/81, admin 3/3, `CatalogIT` ✔; zrzuty (Magazyn z rozwiniętymi Produktami i zdjęciami, Rabaty i kody, Promocje czasowe, Ustawienia, telefon) — aktywne pozycje poprawne, bez poziomego przewijania, 0 błędów konsoli.

## Rabaty: rabat automatyczny, nowe warunki i spokojniejszy panel (2026-11-29)

- **Rabat automatyczny** (V30): bez kodu, z tytułem widocznym dla klienta; nalicza się sam w koszyku, który spełnia warunki. W koszyku działa jeden rabat: wpisany kod albo najkorzystniejszy rabat automatyczny. Klient może wpisać kod, który go zastąpi.
- **Nowe warunki:** minimalna liczba pozycji (obok minimalnej kwoty); „Kup X, otrzymaj Y” z osobnymi produktami „kupuje” i „otrzymuje”, warunkiem w sztukach albo w kwocie, rabatem procentowym, kwotowym od sztuki albo „za darmo” i limitem użyć na zamówienie (sztuka nigdy nie liczy się podwójnie); darmowa wysyłka tylko dla stawek do określonej kwoty.
- **Ochrona przy zamówieniu:** checkout wysyła też kwotę rabatu, którą klient widział — gdy rabat się zmienił (np. limit się wyczerpał), zamówienie nie powstaje (`PRICES_CHANGED`).
- **Panel (w duchu Shopify, nie kopia):** okno „Wybierz typ rabatu” — mniejsze, ciche wiersze, bez zielonej ramki fokusu na krzyżyku (fokus na samym oknie); lista jako spokojna tabela (tytuł, status, metoda, typ, wykorzystanie); edytor z okruszkami, sekcjami (Metoda kod/automatyczny, Wartość rabatu, Minimalne wymagania, Maksymalna liczba wykorzystań, Kombinacje, Harmonogram z „Ustaw datę zakończenia”), podsumowaniem z boku bez ramek (kod, typ, szczegóły, wykorzystanie, „Aktywny”) i paskiem „Niezapisany rabat — Odrzuć / Zapisz”.
- **Sklep:** rabat automatyczny w podsumowaniu zamówienia z tytułem i dopiskiem „naliczony automatycznie”, bez „Usuń”, z polem na kod pod spodem.
- **Testy:** `DiscountCodesIT` rozszerzony (automatyczny od 3 szt. z tytułem w zamówieniu, zmiana rabatu → 409, kup buty — otrzymaj skarpety −50% raz na zamówienie, warunek kwotowy „Przy zakupie za 150 zł, 1 szt. gratis”, darmowa wysyłka do 5 zł nie obejmuje kuriera za 10 zł); pełne `mvn verify` ✔; panel 81/81; witryna 39/39.
- **E2E:** okno typów → „Kup X, otrzymaj Y” (pasek niezapisanych zmian → Zapisz → przejście do zapisanego rabatu) → automatyczna darmowa dostawa od 200 zł z datą końca (podsumowanie: „Zakup od 200 zł | … | Aktywny od dzisiaj do 6 gru”) → kod LATO10 → tabela 3 rabatów; sklep: koszyk za 1519,20 zł pokazuje „Darmowa dostawa od 200 zł · naliczony automatycznie”, dostawa „Gratis”; telefon bez poziomego przewijania; 0 błędów konsoli.
- **Dalej (na prośbę użytkownika, później):** nowa, ładniejsza nawigacja panelu.

## Promocje w stylu każdego szablonu (2026-11-28)

- Baner kampanii: kolorowy panel + pod nim **karty produktów danego szablonu** (serduszko, dodawanie do koszyka, Omnibus) w jego siatce; liczba kolumn = liczba produktów (do 4). Naprawiony limit liczby produktów (ustawienie `count` nie docierało do szablonu).
- Odliczanie: produkt pokazany **kartą produktu szablonu** na jasnym podkładzie (Bawiloo — przerywana ramka z gwiazdką, Velmira — bez podkładu, Lullora — zaokrąglony, Nordivo — 12 px).
- Przyciski: kształt i typografia z szablonu (`pill`, `btn`, przycisk Bawiloo), kolory ze schematu sekcji — zawsze kontrastowe (wcześniej ciemny przycisk na ciemnym tle w Velmirze/Nordivo/Bawiloo).
- Pole kodu rabatowego: pole i przycisk szablonu w jednym rzędzie; etykiety promocji, premiery i zastosowanego kodu w kształcie i kolorach szablonu.
- **Błąd naprawiony:** niedomknięty blok `@media` w `shared.css` sprawiał, że część wspólnych stylów działała tylko na telefonach. Nowy test silnika sprawdza domknięcie nawiasów we wszystkich arkuszach szablonów.
- **Testy:** witryna 39/39; zrzuty (komputer i telefon) baneru, odliczania, notki promocji i podsumowania zamówienia w 4 szablonach, bez poziomego przewijania i błędów konsoli.

## Kody rabatowe (2026-11-28)

- **Panel → Promocje → Kody rabatowe** (zakładki „Promocje czasowe | Kody rabatowe”):
  - „Nowy kod” → okno **„Wybierz typ rabatu”**: Obniżka kwoty produktów, Kup X odbierz Y, Obniżka kwoty zamówienia, Darmowa wysyłka;
  - edytor dopasowany do typu: kod (z „Generuj”), wartość (procent/kwota, szybkie −5…−30%), „klient kupuje X, dostaje Y” (gratis / −50% / własny %), produkty (wszystkie / kategorie / wyszukane), warunki (minimalna wartość zamówienia, „nie łącz z przecenami”, limit użyć, raz na klienta), ważność od–do, włącznik;
  - podsumowanie jak dla klienta („Kup 2, kolejny gratis”, „−10% na zamówienie”) i liczba użyć; lista ze statusem (aktywny / zaplanowany / wygasł / wykorzystany / wyłączony);
  - ilustracje pustych stanów „Promocje” i „Kody rabatowe” w stylu panelu;
  - szczegóły zamówienia pokazują rabat i kod.
- **Serwer (V29):** rabat liczony z cen katalogu (z promocjami czasowymi), sprawdzany przy dodaniu kodu i ponownie przy składaniu zamówienia (z e-mailem — „raz na klienta”); rozłożony na pozycje, VAT od kwoty po rabacie; licznik użyć atomowy, anulowanie zamówienia oddaje użycie; zwroty liczą zapłaconą cenę. Kod nieważny w chwili zamówienia → `409 DISCOUNT_CODE_INVALID`, nic nie jest zamawiane. Wpisywanie kodów ograniczone (20 prób / 10 min z adresu).
- **Sklep (4 szablony):** w podsumowaniu zamówienia „Masz kod rabatowy?” (Enter zatwierdza kod, nie zamówienie), zastosowany kod z opisem i „Usuń”, wiersz „Rabat · KOD”, suma po rabacie, darmowa dostawa przelicza się na „Gratis”; kod, który przestał działać, pokazuje powód. Potwierdzenie zamówienia pokazuje rabat. Po zmianie kodu strona przeładowuje się z zachowaniem wpisanych danych.
- **Testy:** `DiscountCodesIT` (wszystkie 4 typy, minimalna kwota, kategorie, 2+1 z „dodaj jeszcze 1 szt.”, darmowa dostawa, VAT i rozłożenie na pozycje, raz na klienta + limit, zwrot użycia po anulowaniu, kod wyłączony przed zamówieniem → 409, izolacja sklepów); pełne `mvn verify` ✔; panel 81/81; witryna 38/38 (pole kodu, wiersz rabatu, suma, darmowa dostawa, powód problemu z escapowaniem — we wszystkich szablonach).
- **E2E (Playwright, Nordivo):** puste stany z ilustracjami → okno typów → „2PLUS1” (Kup X, odbierz Y) i „LATO10” (−10% od 100 zł) w edytorze → lista; sklep: zły kod → „Nie ma takiego kodu…”, `lato10` + Enter → −189,90 zł, do zapłaty 1709,10 zł, dane formularza zachowane → zamówienie z rabatem (licznik użyć 1) i rabat na potwierdzeniu; baner kampanii powiązany z promocją −20% na stronie głównej (rabat, odliczanie, produkty, link do listy promocji); telefon bez poziomego przewijania; 0 błędów konsoli.
- **Ograniczenia:** jeden kod na zamówienie; kody nie działają w zamówieniach dodawanych ręcznie w panelu; rabat kwotowy w konwencji cen sklepu (brutto/netto).

## Baner kampanii powiązany z promocją (2026-11-28)

- Nowy typ ustawienia sekcji `promotion` (wybór promocji w edytorze wyglądu, z jej stanem: trwa / zaplanowana / zakończona).
- „Baner kampanii” z wybraną promocją: widoczny tylko, gdy promocja trwa; odliczanie do jej końca; wyróżnienie = jej rabat („−20%”, „−30 zł”), jeśli pole jest puste; produkty = produkty objęte promocją; przycisk z domyślnym linkiem prowadzi do `/produkty?promocja=<id>` (lista tylko tych produktów). Usunięta promocja → zwykły baner.
- API sklepu: `GET /storefront/promotions/{id}`, `GET /storefront/products?promocja=<id>`.
- **Testy:** silnik — baner we wszystkich 4 szablonach (trwa / zaplanowana / zakończona / usunięta, rabat procentowy i kwotowy, link i produkty); `PromotionsIT` — publiczne dane promocji, filtr produktów, 404 dla nieznanej.

## Promocje czasowe (2026-11-28)

- **Panel → Promocje** (nowa pozycja menu w miejsce nieaktywnego „Rabaty”):
  - lista w zakładkach Trwające / Zaplanowane / Zakończone: rabat, zakres, termin, pasek upływu czasu, „Zakończ teraz”;
  - edytor w 3 krokach na jednym ekranie: **Rabat** (nazwa z podpowiedziami Black Friday / Black Week / …, procent z szybkim wyborem −10…−50% albo kwota), **Produkty** (cały sklep, kategorie z drzewa — z podkategoriami, albo wyszukiwane produkty), **Termin** (od razu albo zaplanowany start, koniec z szybkim wyborem: do końca dnia, do niedzieli, 3 dni, tydzień, 2 tygodnie; czas polski);
  - podsumowanie obok: przykładowa cena przed/po, „Ceny spadną … i wrócą … — promocja potrwa …”, liczba objętych produktów;
  - trwająca promocja: można zmienić nazwę i koniec, rabatu i produktów nie (zablokowane pola z wyjaśnieniem); zakończona: „Utwórz podobną”.
- **Serwer (V28):** cena promocyjna liczona w bazie w chwili zapytania (widok `variant_prices`), więc zaczyna i kończy działać co do sekundy — w katalogu, koszyku i zamówieniu. Kilka promocji na produkt: wygrywa najniższa cena (bez sumowania). Rabat kwotowy nie robi produktu darmowym.
- **Omnibus:** „najniższa cena z 30 dni” dla produktu w promocji liczy się od początku promocji i uwzględnia wcześniejsze promocje (także po ręcznej obniżce po promocji). Dlatego trwającej promocji nie da się „przepisać”, a zakończona zostaje 30 dni, zanim można ją usunąć.
- **Ochrona przy zamówieniu:** checkout wysyła kwotę, którą klient widział (`expectedSubtotalMinor`). Jeśli ceny się zmieniły (np. promocja skończyła się w trakcie wypełniania), serwer odrzuca zamówienie (`409 PRICES_CHANGED`, rezerwacje cofnięte), a strona przeładowuje się z nowymi cenami, komunikatem i zachowanymi danymi formularza.
- **Sklep (4 szablony):** pod ceną nazwa promocji i „promocja do …”; w ostatniej dobie licznik; po końcu komunikat. Lista „Promocje” (`?promocje=tak`) i kolekcja „promocje” obejmują produkty z promocji.
- **Testy:**
  - `PromotionsIT` (prawdziwy PostgreSQL): walidacja, zaplanowana nie zmienia cen, start → −25% w produkcie, liście i „promocjach”, podkategoria objęta, blokada zmiany trwającej, lepsza promocja wygrywa, kwota ≥ ceny ignorowana, `PRICES_CHANGED` bez zamówienia, koniec → zwykła cena i zamówienie 201, Omnibus po ręcznej obniżce = 70,00 (cena z promocji), usuwanie po 30 dniach, brak dostępu dla obcego konta;
  - pełne `mvn verify` ✔ (98 testów integracyjnych); panel 78/78 (nowe: obliczenia ceny, etykiety, terminy), witryna 36/36 (notka promocji we wszystkich szablonach, escapowanie nazwy).
- **E2E (Playwright, Nordivo):** pusta lista → nowa promocja (Black Week, −20%, Fotel Chester, tydzień) → podsumowanie „1519,20 zł / 1899,00 zł” → „Uruchom promocję” → lista „Trwające (1)” → edytor trwającej (rabat zablokowany, nazwa edytowalna) → sklep: 1519,20 zł, skreślone 1899 zł, Omnibus 1899,00 zł, „Black Week · promocja do 5 grudnia” → checkout, promocja kończy się w trakcie → komunikat, nowa kwota 1899,00 zł, dane zachowane, 0 zamówień; telefon bez poziomego przewijania, 0 błędów konsoli.
- **Ograniczenia:**
  - publiczne API katalogu ma cache do 30 s, więc wyświetlana cena może zmienić się do 30 s po starcie/końcu (koszyk i zamówienie liczą zawsze aktualnie, a kontrola kwoty chroni klienta);
  - Omnibus wcześniejszych promocji liczy się wg obecnego przypisania produktu do kategorii;
  - rabat kwotowy działa w tej samej konwencji co ceny sklepu (brutto albo netto);
  - kody rabatowe — osobny, kolejny krok; baner kampanii nie jest jeszcze powiązany z promocją (ma własny termin).

## Premiery produktów — drop (2026-11-28)

- **Panel (edytor produktu):** karta „Premiera (drop)” z przełącznikiem „Zaplanuj premierę”; po włączeniu dzień i godzina (czas polski), szybkie wybory (jutro 20:00, piątek 20:00, sobota 10:00, za tydzień), tryb przed premierą: „Zapowiedź z odliczaniem” albo „Ukryty do premiery”, podsumowanie „Sprzedaż ruszy … — za …”.
- **Backend (V27):** `products.release_at`, `release_preview`. Przed premierą serwer odrzuca dodanie do koszyka i złożenie zamówienia (`PRODUCT_NOT_RELEASED`, czas z zegara bazy, nie przeglądarki); linia w koszyku jest niedostępna, gdy premierę przesunięto. Produkt ukryty nie pojawia się w listach, wyszukiwarce, rekomendacjach, mapie strony ani pod swoim adresem (404). Premiera w przeszłości nie da się ustawić (poza niezmienioną, zapisaną wcześniej).
- **Sklep:** zamiast formularza zakupu ramka „Premiera” z licznikiem; o czasie formularz pojawia się sam (bez odświeżania). Na kartach zamiast „Do koszyka” plakietka „Premiera 29 lis, 20:00”. Sekcja odliczania bez daty, z wybranym produktem — liczy do jego premiery.
- **Testy:** `ProductReleaseIT` ✔ (zapowiedź, ukrycie, odmowa koszyka i zamówienia, przesunięta premiera, sprzedaż po czasie), test silnika (4 szablony), test panelu (czas warszawski zimą i latem). E2E (Playwright): zapis w panelu → zapowiedź w sklepie → odmowa koszyka → licznik dochodzi do zera i formularz się pojawia → dodanie do koszyka → tryb ukryty daje 404.

## Odliczanie i baner kampanii w stylu każdego szablonu (2026-11-28)

- Bawiloo: cyfry jako kolorowe klocki z cieniem 3D, konfetti, naklejka z gwiazdką na produkcie, przechylone karty produktów, Fredoka.
- Velmira: cienkie duże cyfry rozdzielone liniami, łukowe zdjęcia produktów, ciemna zieleń z poświatą, wersaliki z rozstrzałem.
- Lullora: okrągłe „bąbelki” cyfr, chmurki w tle, rabat w kole, białe karty z miętowymi zdjęciami.
- Nordivo: edytorska siatka licznika z liniami (2×2 na telefonie), numeracja 01–04, terakota, ceny kursywą szeryfową.
- Sprawdzone zrzutami (komputer i telefon) w 4 sklepach; brak poziomego przewijania; testy witryny 34/34 ✔.

## Loga kurierów i operatorów płatności w zamówieniu (2026-11-28)

- **Backend:** `/checkout/options` podaje `brand` sposobu dostawy (kurier usługi agregatora, np. `furgonetka:7001` → inpost, albo sam przewoźnik) i płatności online (operator) oraz `accepts` (BLIK/Visa/Mastercard — tylko to, co operator na pewno przyjmuje).
- **Sklep (4 szablony):** logo kuriera/operatora na kafelku wyboru, neutralne piktogramy dla odbioru osobistego, przelewu i pobrania, małe loga BLIK/kart; przycisk zamówienia mówi, dokąd prowadzi („Zamawiam i płacę przez Stripe”).
- **Testy:** test silnika (loga w 4 szablonach, odrzucony niebezpieczny kod marki), `CourierAggregatorsIT`, `StorePaymentsIT`, `OrdersIT`, `StripeConnectIT` ✔. E2E (Playwright): Stripe (atrapa) + Apaczka (DPD, InPost) w 4 sklepach → loga i napis przycisku na komputerze i telefonie, bez poziomego przewijania.

## Logowanie klientów przez Google (2026-11-28)

- **Panel (Integracje):** identyfikator i tajny klucz klienta OAuth sprzedawcy, przełącznik „Pokaż przycisk”, instrukcja dla Google Cloud z adresami przekierowania do skopiowania, „Usuń klucze”. Tajny klucz szyfrowany (AES-256-GCM) i nigdy nie zwracany.
- **Sklep:** przycisk „Zaloguj się przez Google” / „Załóż konto przez Google” w Bawiloo, Velmirze, Lullorze i Nordivo — tylko gdy klucze są zapisane i włączone; komunikaty błędów po powrocie z Google.
- **Backend:** migracja V26, PKCE + jednorazowy `state` w ciasteczku + `nonce`, łączenie z kontem po zweryfikowanym e-mailu (z ochroną przed przejęciem niepotwierdzonego konta).
- **Testy:** `GoogleSignInIT` ✔ (walidacja, szyfrowanie, start, podrobiony/powtórzony `state`, zły `nonce`, inne konto Google, przejęcie niepotwierdzonego konta), `AccountsIT` 5/5 ✔, testy witryny 33/33 ✔ (nowy: przycisk jako link w 4 szablonach, brak gdy wyłączone). E2E (Playwright): zapis kluczy w panelu → przycisk w sklepie; start przekierowuje do `accounts.google.com` z PKCE i ciasteczkiem; wyłączenie ukrywa przycisk.
- **Ograniczenie:** pełnego logowania z prawdziwym kontem Google nie dało się sprawdzić w tym środowisku (brak dostępu do Google i publicznej domeny); wymiana kodu testowana na atrapie endpointu tokenów.

## Silnik szablonów v2 — etap 5: odliczanie, kampanie, harmonogram (2026-11-28)

- **Sekcje wspólne** (`templates/_shared/`) w każdym szablonie, także w nagłówku i stopce:
  - „Odliczanie do dropu”:
    - czas liczony na serwerze (działa bez JavaScriptu) i odliczany co sekundę;
    - opcjonalny produkt dropu z ceną z katalogu;
    - po końcu: komunikat albo ukrycie;
  - „Baner kampanii”:
    - Black Week, wyprzedaż, kolory szablonu albo własne; duży blok albo pasek;
    - wyróżnienie rabatu; koniec kampanii z odliczaniem — potem baner znika sam;
    - produkty w promocji z ceną Omnibus.
  - Sekcje biorą kolory, zaokrąglenia, fonty i szerokość z `--shop-*`, ustawionych w każdym z 4 szablonów.
- **Harmonogram „Pokazuj od–do”** dla każdej sekcji:
  - czas polski (z czasem letnim) w silniku, backendzie i panelu;
  - poza oknem klienci nie widzą sekcji;
  - w edytorze: ikona zegara na liście i opis terminu w podglądzie.
- **Nowy typ ustawienia `datetime`** (pole daty i godziny w panelu).
- **Testy:**
  - `engine.spec.ts` (32): czas polski zimą, latem i przy zmianie czasu; okno harmonogramu; pozostały czas; sekcje wspólne we wszystkich szablonach; ukrywanie po końcu; podgląd zaplanowanej sekcji w edytorze;
  - `TemplateDocsIT`: sekcje wspólne w schemacie i w nagłówku, zapis harmonogramu, odrzucanie złych dat i odwróconych okien.
- **E2E (Velmira, Lullora, Nordivo, Bawiloo):**
  - na stronie głównej:
    - pasek wyprzedaży nad nagłówkiem;
    - odliczanie z produktem dropu, które tyka co sekundę;
    - Black Week z 4 produktami;
    - baner zaplanowany na za 20 dni jest niewidoczny;
  - zrzuty z komputera i telefonu;
  - edytor:
    - opis „Teraz ukryta · widoczna od …”;
    - „Pokazuj od–do” w ustawieniach sekcji;
    - „Dodaj do nagłówka” oferuje sekcje wspólne;
  - 0 błędów konsoli.
- **Ograniczenia:**
  - kody rabatowe nie istnieją jeszcze w zamówieniu, więc baner ich nie pokazuje;
  - harmonogram działa dla całych sekcji (nie pojedynczych elementów);
  - stan „zaplanowana/zakończona” na liście w panelu liczy się wg zegara przeglądarki.

## Silnik szablonów v2 — etap 4c: Nordivo i ceny na zdjęciu (2026-11-28)

- **Nordivo** (`templates/nordivo/`, meble) przeniesione z `nordivo-sklep-newsletter.html` 1:1:
  - zdjęcie aranżacji z cenami produktów, karuzela nowości, katalog z filtrem kategorii;
  - „Styl spotyka wygodę” z punktami, slider zestawów, redakcyjny newsletter, stopka;
  - wszystkie 15 typów stron w stylu szablonu.
- **Ceny na zdjęciu (punkty):**
  - nowy typ ustawienia `point`: `{x, y}` w % zdjęcia (0,1 %); opcjonalny punkt może być pusty;
  - każda cena to element sekcji: produkt (cena, link i nazwa z katalogu, bez wpisywania) i położenie;
  - opcjonalne osobne położenie na telefonie;
  - zdjęcie pokazujemy w całości, więc procenty trafiają w to samo miejsce na każdej szerokości ekranu;
  - po zmianie zdjęcia ceny przeciąga się w podglądzie;
  - ukryty albo usunięty produkt znika ze zdjęcia; w edytorze zostaje ramka „Wybierz produkt”.
- **Edytor:**
  - punkty (`{{ block | pin: 'position', 'position_mobile' }}` w `[data-shop-pin-area]`) przeciąga się myszą lub palcem w podglądzie (`shop:pin`) — w podglądzie telefonu zmienia się położenie na telefonie, jeśli jest ustawione;
  - w formularzu: pola „Od lewej / Od góry” i „Ustaw osobno” dla telefonu.
- **Tło dopasowane do zdjęcia:** slider zestawów i nagłówek baneru na telefonie biorą kolory z górnej krawędzi zdjęcia (skrypt szablonu). Tak zrobił projektant, ale u nas działa to dla każdego zdjęcia sprzedawcy.
- **Poważny błąd backendu naprawiony:**
  - przy wielu równoczesnych zapytaniach do jednego sklepu serwer przestawał odpowiadać;
  - przyczyna: odczyt z bazy wewnątrz blokady pamięci podręcznej (Caffeine `get(key, loader)`) przy wątkach wirtualnych Javy 21;
  - `shared/cache/Caches.get` ładuje poza blokadą; poprawione wszystkie takie miejsca (status sklepu, domeny, rekomendacje, rozliczenia, paczkomaty, statystyki szablonów);
  - test `CachesTest`.
- **Backend:**
  - preset `NORDIVO`;
  - 10 przykładowych mebli i 7 kategorii;
  - wycofany szablon „HOME” przechodzi na Nordivo;
  - zrzuty do galerii.
- **Testy:**
  - `engine.spec.ts` (28): klasy CSS, punkty;
  - `TemplateDocsIT`: zaokrąglanie i odrzucanie złych punktów;
  - `ThemeRegistryTest`, `ThemeSectionsIT`, `StorefrontIT`, `RecommendationsIT`, `CachesTest`; panel 71.
- **E2E:**
  - podgląd demo, komputer: wysokość 5516 px, jak oryginał;
  - telefon: zgodny, łącznie z osobnym położeniem ceny zestawu;
  - edytor: przeciągnięcie ceny → 30/40 % w formularzu i w szkicu; w podglądzie telefonu zmienia się tylko położenie na telefonie;
  - prawdziwy sklep: ceny 1199/3999/849 zł z katalogu, koszyk +/−, zamówienie → „Dziękujemy!”;
  - 0 błędów konsoli.
- **Różnice względem oryginału:**
  - lista „Wszystkie” w katalogu pokazuje bestsellery sklepu;
  - pod nazwą produktu jest pierwsza linia opisu;
  - stopka nie ma dopisku „sklep demonstracyjny”.

## Silnik szablonów v2 — etap 4b: Lullora (2026-11-28)

- **Lullora** (`templates/lullora/`, produkty dla maluszków) przeniesiona z `lullora-sklep-osobne-widoki.html` 1:1:
  - CSS projektu bez zmian; dodatki w bloku „Shopivo additions”;
  - strona główna: baner z wycięciami (clip-path z projektu), trzy kafelki, katalog z filtrem kategorii bez przeładowania, O nas w trzech kolumnach, polecane, „Dlaczego my”, FAQ, newsletter;
  - osobne widoki sklepu jak w projekcie (okruszki, nadtytuł, tytuł): katalog, produkt z „Może Ci się spodobać”, koszyk z podsumowaniem obok, ulubione, logowanie i rejestracja ze zdjęciem i zakładkami, zamówienie, potwierdzenie, konto, zwroty, opinie, blog, strony;
  - logowanie przez Google z projektu pominięte — sklep go nie obsługuje.
- **Silnik:** ustawienie `category_list` może mieć w schemacie `products_per_category` — każda kategoria dostaje swoje produkty (filtr albo zakładki katalogu bez przeładowania).
- **Poprawka:** ogólna trasa stron przechwytywała `/_shop/sections` i zwracała 404. Przez to koszyk w szablonach v2 nie odświeżał się po zmianie ilości (ilość zmieniała się dopiero po przeładowaniu). Teraz odświeża się od razu.
- **Galeria w panelu:** szablony v2 pokazują prawdziwe zrzuty demo (`tpl:<kod>/preview`, `preview-phone`) zamiast rysowanej miniatury. Velmira i Lullora mają też opisy w galerii (`theme-meta.ts`).
- **Backend:**
  - preset `LULLORA`;
  - 9 przykładowych produktów i 5 kategorii ze zdjęciami z projektu.
- **Testy:**
  - `engine.spec.ts` (26): klasy CSS Lullory, produkty kategorii w filtrze;
  - `ThemeRegistryTest`, `ThemeSectionsIT`, `StorefrontIT`, `TemplateDocsIT`, `RecommendationsIT`; panel 71.
- **E2E:**
  - podgląd demo, komputer i telefon: zgodne z oryginałem. Różnice:
    - „Polecane” pokazują produkty wg danych sklepu;
    - nie ma dopisku „Projekt demonstracyjny”;
    - „Moje konto” w stopce jest linkiem;
  - filtr „Zabawki” pokazuje 2 produkty, a serce zwiększa licznik ulubionych;
  - prawdziwy sklep:
    - 9 przykładowych produktów;
    - dodanie z katalogu;
    - koszyk: „+” → ilość 2 bez przeładowania;
    - zamówienie z przelewem → potwierdzenie;
  - to samo sprawdzone ponownie w Velmirze; 0 błędów konsoli.

## Silnik szablonów v2 — etap 4a: Velmira (2026-11-28)

- **Velmira** (`templates/velmira/`, kosmetyki) przeniesiona z `velmira-sklep-premium.html` 1:1:
  - CSS projektu bez zmian; dodatki tylko w bloku „Shopivo additions”;
  - sekcje: nagłówek z menu mobilnym, pasek informacyjny, slider z bocznym kafelkiem (slajdy jako elementy, opcjonalna automatyczna zmiana), pasek potrzeb, karuzela produktów z zakładkami (zakładka = źródło produktów), duże kafelki rytuałów, wyróżniony zestaw (nowy typ ustawienia `product` — cena i oszczędność liczone z produktu), kroki rytuału, konsystencje, O nas, FAQ, korzyści, newsletter, stopka;
  - wszystkie 15 typów stron w stylu szablonu (zamówienie, potwierdzenie, logowanie, konto, zwroty, opinie).
- **Backend:**
  - preset `VELMIRA` w galerii;
  - przykładowe kosmetyki (serum, żel, krem, zestaw) i kategorie (Nawilżanie, Oczyszczanie, Glow, Zestawy);
  - wycofany szablon „BEAUTY” przechodzi na Velmirę;
  - karta produktu ma `summary` (pierwsza linia opisu), pokazywane pod nazwą.
- **Podgląd z galerii (`?szablon=KOD`) działa w nowym silniku.** Pokazuje przykładowe produkty; koszyk, zamówienia i zapisy są wyłączone.
- **Skrypt sklepu** ustawia `data-count` na licznikach, więc szablon może ukryć zero (jak w projekcie Velmiry).
- **Testy:**
  - `engine.spec.ts` (24): klasy CSS Velmiry, tryb podglądu bez danych sklepu;
  - `ThemeRegistryTest`, `ThemeSectionsIT`, `StorefrontIT`, `TemplateDocsIT`, `RecommendationsIT`; panel 71.
- **E2E:**
  - podgląd demo, komputer: strona główna ma 6335 px wysokości, jak oryginał; różnice w zrzutach to brak etykiet „Nowość/Polecany” (sklep nie ma takich danych, etykieta pokazuje tylko rabat), oszczędność zestawu liczona z cen i stopka bez dopisku „Projekt demonstracyjny”;
  - telefon: zgodny;
  - prawdziwy sklep: 4 przykładowe produkty, dodanie z karuzeli, koszyk +/−, zamówienie z przelewem → „Dziękujemy!”, nr 1001;
  - 0 błędów konsoli.
- **Ograniczenia:**
  - domyślne linki do produktów i kategorii (np. `/produkt/zestaw-codziennej-pielegnacji`) działają w sklepie z przykładowymi produktami; sprzedawca podmienia je w edytorze;
  - zdjęcia z pliku projektu mają ok. 410 px (tyle zawiera HTML);
  - na telefonie karuzela przesuwa się o kartę, licząc 3 widoczne (tak jak w projekcie).

## Silnik szablonów v2 — etap 3: nowy edytor (2026-11-28)

- **Dokument sklepu:** zapisuje tylko zmienione strony. Walidacja w backendzie według schematów szablonu, szkic i publikacja, historia 30 publikacji z przywracaniem (V25).
- **Edycja na podglądzie:**
  - ramka i nazwa przy najechaniu, zaznaczanie kliknięciem;
  - pisanie tekstów w miejscu, wymiana zdjęć z biblioteki;
  - pasek akcji na stronie: wyżej, niżej, powiel, ukryj, usuń.
- **Panel:**
  - 15 stron do wyboru; sekcje i elementy z przeciąganiem; dodawanie sekcji i elementów;
  - formularz ustawień ze schematu;
  - cofnij i ponów, autozapis, widok komputer/tablet/telefon, historia, publikacja.
- **Wejście „Edytor wyglądu”:** szablony v2 otwierają nowy edytor, pozostałe poprzedni.
- **Testy:**
  - `TemplateDocsIT`: zapis, 10 rodzajów odrzuconych dokumentów, zdjęcie z biblioteki, konflikt wersji, podgląd kontra wersja publiczna, publikacja, przywracanie, izolacja sklepów, szablon starego silnika;
  - `template-doc.spec.ts`: operacje na układzie i cofanie;
  - `engine.spec.ts`: renderowanie dokumentu sklepu, ukryte sekcje, znaczniki edycji.
- **E2E edytora:**
  - napis w banerze wpisany na podglądzie zapisał się sam;
  - kliknięcie sekcji na stronie otworzyło jej ustawienia; tytuł korzyści zmieniony w panelu od razu był na podglądzie;
  - „O nas” przesunięte z paska na stronie; dodany slider; ukryty newsletter wrócił po „Cofnij”;
  - po publikacji sklep pokazuje zmiany; przełączenie na stronę produktu działa;
  - 0 błędów konsoli.

## Silnik szablonów v2 — etap 2: zamówienie, potwierdzenie, strony, blog (2026-11-28)

- **Zamówienie w wyglądzie szablonu** (`/zamowienie`):
  - dane z konta zalogowanego klienta i jego domyślny adres;
  - dostawy z progiem darmowej dostawy i paczkomaty (wyszukiwanie lub kod);
  - płatności z opłatą za pobranie; faktura na firmę; uwagi;
  - zgody z linkami do regulaminu i polityki prywatności;
  - captcha, gdy sklep ją włączył;
  - sumy liczone na bieżąco, walidacja jak na serwerze;
  - płatność online przekierowuje do operatora.
- **Potwierdzenie:** numer, pozycje, dane do przelewu, czekanie na płatność online i „Zapłać” ponownie. Token zamówienia jest w ciasteczku sesyjnym.
- **Strony informacyjne i blog:** treść jako dane (bez HTML od sprzedawcy), lista wpisów ze stronicowaniem.
- **E2E:**
  - zamówienie kurierem za pobraniem: 2 × 17,99 zł + 15 zł + 5 zł = 55,98 zł, nr 1001, koszyk pusty po zamówieniu;
  - zamówienie przelewem: dane do przelewu;
  - walidacja zaznacza 7 pól;
  - faktura, polityka prywatności, blog, telefon bez przewijania w bok;
  - 0 błędów konsoli.
- **Konto klienta w wyglądzie szablonu:**
  - logowanie z powrotem pod `?powrot=`, rejestracja (regulamin, captcha), potwierdzenie z maila (token z `#t=` znika z adresu), reset hasła;
  - konto z zakładkami: zamówienia, zwroty i reklamacje, opinie z gwiazdkami, adresy (dodaj, edytuj, usuń), ustawienia (dane, hasło, usunięcie konta);
  - zamówienie w koncie: ponowna płatność online, numer przesyłki, zgłoszenie zwrotu lub reklamacji z wyborem ilości.
- **Newsletter z maila:** potwierdzenie i wypisanie.
- **404 w wyglądzie szablonu** także dla nieznanych adresów; przed 404 sprawdzane są przekierowania 301 sklepu.
- **Poprawki:** skrypt i serwer wysyłają nagłówek `X-Requested-With`, który API wymaga przy koncie i newsletterze. Wcześniej zapis do newslettera z nowych stron byłby odrzucany.
- **E2E konta:**
  - gość trafia do logowania; rejestracja bez regulaminu jest blokowana; po rejestracji przychodzi mail z linkiem potwierdzającym;
  - dodawanie i edycja adresu, zapis danych;
  - zamówienie wypełnione z konta jest widoczne w koncie (nr 1003, 29,98 zł) i na stronie zamówienia;
  - wylogowanie, błędne hasło, powrót po zalogowaniu na `/konto?zakladka=adresy`;
  - reset hasła, newsletter bez tokenu, przekierowanie 301 i 404;
  - 0 błędów konsoli.
- **Opinia z zaproszenia e-mail** (`/opinia`):
  - zamówienie i produkty wczytuje przeglądarka, a token z linku nie trafia na serwer;
  - E2E: zamówienie oznaczone jako zrealizowane → przychodzi mail z zaproszeniem → token znika z adresu, podpis wpisuje się sam („Jan N.”) → bez oceny pojawia się błąd → opinia zostaje wysłana; bez tokenu pojawia się komunikat.
- **Sklep na szablonie v2 nie używa już aplikacji Angular na żadnej stronie.**

## Silnik szablonów v2 — etap 1 (2026-11-28)

- **Format szablonu** (`templates/<nazwa>/`, docs/TEMPLATE_FORMAT.md): HTML i CSS projektanta podzielone na sekcje Liquid z opisem ustawień; strony i grupy w JSON; wszystkie wpisy wypisywane są escapowane.
- **Silnik w serwerze witryny** (`frontend/apps/storefront/src/engine/`): LiquidJS, dane sklepu z API, trasy `/`, `/produkty`, `/szukaj`, `/kategoria/:slug`, `/produkt/:slug`, `/koszyk`, `/ulubione`, 404; inne ścieżki i sklepy idą do aplikacji Angular.
- **Skrypt sklepu** (`/_shop/runtime.js`): koszyk, ulubione, newsletter i filtry przez atrybuty `data-shop-*`; jeden koszyk ze stroną zamówienia; odświeżanie sekcji z serwera.
- **Bawiloo jasne premium** przeniesione 1:1: sekcje, slider promocji i dopasowanie menu ze skryptu projektu, fonty na serwerze sklepu.
- **Backend:**
  - zdjęcia z przezroczystością zostają przezroczyste (warianty PNG, migracja V24);
  - główny kolor zdjęcia trafia na karty produktów;
  - linie koszyka mają adres, zdjęcie i kolor produktu;
  - przykładowe zabawki mają zdjęcia z pliku projektu.
- **Testy:**
  - `engine.spec.ts`: pakiety, klasy CSS, walidacja ustawień, escapowanie, haki edytora;
  - `ImageProcessorTest`: przezroczystość i kolor zdjęcia;
  - E2E: szybkie dodanie, ulubione, slider, filtry bez przeładowania, strona produktu (2 szt.), koszyk (suma 47,97 zł, +/−, usuń), koszyk widoczny na stronie zamówienia, 404; 0 błędów konsoli.
- **Porównanie z oryginałem** (zrzuty z komputera i telefonu): strona główna, katalog i produkt zgodne. Różnice:
  - dopisek Omnibus;
  - kolory tła kart liczone ze zdjęć;
  - „Szybka dostawa” zamiast „Darmowa dostawa”.
- **Ograniczenia:**
  - edytor v2 — etap 3;
  - zamówienie i konto w wyglądzie szablonu — etap 2;
  - captcha newslettera w runtime — gdy sklep ma ją włączoną, zapis z runtime zostanie odrzucony (etap 2).

## Faza 4a — witryna sklepu i motywy (2026-11-26)

- **Pliki** (`media`): S3 (AWS/R2/MinIO) lub katalog lokalny (dev), zdjęcia produktów JPEG/PNG ≤ 10 MB, warianty
  400/1200 px, ochrona przed „bombami” obrazów, limit miejsca z planu, maks. 10 zdjęć na produkt.
- **Motywy** (`themes`): 8 presetów, ustawienia kolorów/kroju/zaokrągleń/układu/tekstów, szkic → podgląd (token 2 h)
  → publikacja; walidacja wszystkich wartości po stronie serwera.
- **Publikacja sklepu**: lista braków (dane sprzedawcy, produkt, dostawa, płatność), wyłączenie sklepu, blokada koszyka i
  checkoutu dla nieopublikowanego sklepu, blokada zmiany waluty po pierwszym produkcie/zamówieniu.
- **Witryna (Angular SSR)**: strona główna (3 układy), katalog/kategorie/wyszukiwarka z sortowaniem i stronicowaniem,
  karta produktu (galeria, warianty, dostępność, Omnibus), koszyk, checkout, potwierdzenie; stopka z danymi sprzedawcy;
  SEO (meta, canonical, OG, JSON-LD, sitemap, robots, prawdziwe kody 404/503), CSP.
- **Panel**: „Wygląd sklepu”, karta publikacji na Przeglądzie, zdjęcia w edytorze produktu, miniatury na liście produktów.
- Błędy znalezione w E2E i naprawione: kolory pochodne motywu (tło miniatur, obramowania) brały wartości domyślne
  zamiast motywu; krój pisma motywu nie był stosowany; nieistniejący produkt zwracał 200 zamiast 404 (odczyt zasobu w
  stanie błędu przerywał SSR); adresy w sitemap/robots budowane z wewnętrznego żądania (zły schemat/port) — teraz z
  `shopivo.storefront-url-template`.

| Ręczny przepływ E2E Fazy 4b (Playwright, poza repo) | panel: regulamin i polityka ze wzoru (ostrzeżenie, uzupełnienie, podgląd, publikacja) → wpis na blogu → przekierowanie → publikacja sklepu; klient: stopka → regulamin, blog → wpis, link do regulaminu w checkoucie, zamówienie; panel: podgląd wersji regulaminu zaakceptowanej w zamówieniu; `curl`: 301 ze starego adresu, 404 bez przekierowania, tytuł/opis SSR, JSON-LD `BlogPosting`; mobile bez poziomego przewijania, 0 błędów konsoli | ✔ |

| Ręczny przepływ E2E Fazy 4c (Playwright, poza repo) | zakup w sklepie → opłacenie, wysyłka, realizacja → e-mail z linkiem (Mailpit) → formularz opinii (token usunięty z paska adresu, walidacja oceny) → e-mail do sklepu → moderacja i odpowiedź w panelu → opinia, średnia, rozkład i „Zweryfikowany zakup” na karcie produktu; `curl`: JSON-LD `aggregateRating` w SSR; mobile bez poziomego przewijania; 0 błędów konsoli | ✔ |

| Ręczny przepływ E2E Fazy 4d (Playwright, poza repo) | rejestracja w sklepie (walidacja regulaminu) → e-mail (Mailpit) → aktywacja z hasłem (złe hasło odrzucone, token usunięty z adresu) → adres domyślny → checkout z danymi z konta → zamówienie widoczne na koncie → realizacja → opinia z konta („Do oceny”) → szczegóły zamówienia z numerem przesyłki → wylogowanie, złe hasło, logowanie → opinia w panelu; ciasteczko HttpOnly, SameSite=Lax, tylko domena sklepu; mobile bez poziomego przewijania | ✔ |

| Ręczny przepływ E2E Fazy 4e (Playwright, poza repo; Cloudflare niedostępny z tego środowiska — skrypt widgetu podstawiony w przeglądarce, backend z Turnstile wskazującym na lokalny serwer weryfikacji) | menu w panelu (wybór kategorii, własny adres odrzucony dla zewnętrznego URL, zmiana nazwy, kolejność, zapis) → menu w nagłówku sklepu → checkout: brak potwierdzenia blokowany w przeglądarce, token bota odrzucony przez serwer (400), token człowieka → zamówienie; rejestracja z CAPTCHA → aktywacja → oznaczenie „Konto” w panelu Klienci | ✔ |

| Ręczny przepływ E2E Fazy 5a (Playwright, poza repo; operator = symulator deweloperski wysyłający podpisane powiadomienie na prawdziwy endpoint) | panel: wybór operatora, sekret (pole puste po zapisie — sekret nie wraca), test połączenia, włączenie → sklep: „Płatność online” w checkoucie → przekierowanie → powiadomienie → „Płatność otrzymana” → panel: zamówienie opłacone z referencją operatora; 0 błędów konsoli | ✔ |

## Usprawnienia UX katalogu (2026-11-26)

- **Wygląd sklepu — galeria szablonów**: wszystkie 8 szablonów darmowych (nazwy: Atelier, Róża, Volt, Bajka, Ostoja,
  Sprint, Tor, Kruszec). Sklep bez wybranego szablonu trafia do galerii: karty z miniaturą sklepu (komputer + telefon,
  rysowaną z kolorów i układu szablonu), paleta, styl, cechy, „Polecany dla Twojej branży”, filtry stylu i branży,
  szczegóły w oknie. „Wybierz szablon” zmienia tylko szkic (teksty sprzedawcy zostają). Widok konfiguracji: karta
  „Twój szablon” z krokami (wybierz → dopasuj i zapisz → opublikuj), „Zmień szablon” wraca do galerii, ustawienia z
  objaśnieniami grup, ostrzeżenie o słabym kontraście tekstu, przycisk strony głównej wybierany z drzewa kategorii,
  podgląd „Na żywo” (natychmiast) i „W sklepie” (prawdziwy sklep ze szkicem, komputer/tablet/telefon).
  E2E: galeria → filtr → szczegóły → wybór → konfiguracja (kontrast) → zapis → podgląd w sklepie → publikacja → zmiana
  szablonu z zachowaniem tekstów; widoki mobilne bez przewijania w bok, 0 błędów konsoli.
- **Strony i dokumenty prawne**: zakładka „Strony” to lista — dokumenty prawne (postęp „x z 4 gotowe”, status,
  „Wymagany”, liczba brakujących informacji, „Utwórz ze wzoru” → od razu edytor) i pozostałe strony; kliknięcie
  wiersza otwiera edycję. Edytor dokumentu prawnego: panel „Dokument prawny ze wzoru” z listą braków, „Dane w
  dokumentach” (dane firmy, termin wysyłki z propozycjami, data obowiązywania, adres zwrotów, narzędzia statystyk i
  reklam — polityka prywatności opisuje tylko to, czego sklep używa) i „Wstaw aktualny wzór” (do przejrzenia przed
  zapisem, z ostrzeżeniem o nadpisaniu); każda strona ma zakładkę „W sklepie” — prawdziwa strona sklepu (także szkic)
  w widokach Komputer / Tablet / Telefon. Migracja V15, `LegalSettingsIT`; E2E: lista → utworzenie ze wzoru → edytor
  → dane → wzór → publikacja → podgląd na komputerze i telefonie, iPhone 13 bez przewijania w bok, 0 błędów konsoli.
- **Wczytywanie bez spinnerów**: wszędzie cieniowane szkielety (shimmer) w kształcie treści — lista, tabela, formularz,
  karty, szczegóły, cała strona panelu; karty statystyk z cieniowaniem zamiast „—”; przyciski w trakcie akcji mają
  przesuwający się połysk zamiast kółka; szkielet w `index.html` widoczny od pierwszej chwili (przed startem Angulara)
  w panelu i panelu admina; w sklepie klienta szkielety w kolorach motywu. Animacja wyłączona przy „ogranicz ruch”.
- **Logowanie i rejestracja** bez karty: spokojna strona z jedną kolumną, duży nagłówek, białe pola z obramowaniem,
  przycisk Google na górze (gdy skonfigurowany), pokazywanie hasła (ikona oka) w logowaniu, rejestracji i resecie
  hasła, bez powtarzania hasła, wskaźnik siły hasła. **Panel na całą szerokość** — bez ramki z marginesem na dużych
  ekranach i bez wąskiego, wyśrodkowanego kontenera treści. W kreatorze „Wstecz” po lewej, „Dalej” po prawej.
- **Kreator startowy** zamiast formularza w karcie: po pierwszym zalogowaniu 4 kroki na szarym tle, jedno pytanie na
  ekran, pasek postępu, „Dalej”/Enter, „Wstecz” (dane zostają): nazwa i adres sklepu (sprawdzanie dostępności) → branża
  (można pominąć) → dane firmy z walidacją NIP i kodu pocztowego (można „Uzupełnić później”) → e-mail do zamówień
  (wstępnie e-mail konta), ceny brutto/netto i podsumowanie. Sklep powstaje na końcu; jeśli zapis danych firmy się nie
  uda, sklep zostaje, a komunikat kieruje do Ustawień. Na telefonie przyciski przypięte do dołu ekranu.
  E2E: walidacje (pusta nazwa, zły NIP), automatyczny format kodu „31001” → „31-001”, powrót bez utraty danych,
  zapisane dane firmy i branża, widok mobilny bez poziomego przewijania, 0 błędów konsoli.
- **Branża sklepu** (35 typów) przy zakładaniu sklepu i w Ustawieniach (wyszukiwarka, siatka z ikonami, klawiatura).
  Na jej podstawie: gotowe zestawy wariantów, propozycja drzewa kategorii (jednym kliknięciem, istniejące pomijane,
  adresy podkategorii z nazwą rodzica), typowy rozmiar paczki, typ „cyfrowy” dla produktów cyfrowych. Migracja V14.
- **Zdjęcia produktu**: można je dodać już przy tworzeniu produktu (wysyłane po zapisie), przycisk „Dodaj zdjęcia”,
  duża strefa upuszczania, przeciągnij-i-upuść — reszta strony się rozmywa, a karta „Zdjęcia” dostaje przerywaną
  ramkę z ikoną; zmiana kolejności przeciąganiem (strzałki zostały dla klawiatury), walidacja typu i rozmiaru.
- **Kategorie**: prawdziwe drzewo (linie, zwijanie, licznik podkategorii) na stronie kategorii i w produkcie
  (wyszukiwarka, wybrane jako chipy ze ścieżką „Damskie › Sukienki”); rodzic w formularzu jako pełna ścieżka.
- **Warianty**: zestawy (rozmiary odzieży/obuwia/dziecięce, kolory z próbkami, pojemności, pamięć…) — najpierw te dla
  branży; wartości jako chipy (Enter, przecinek, wklejenie listy, Backspace), podpowiedzi brakujących wartości,
  masowa zmiana ceny i stanu (wszystkie lub np. tylko rozmiar XL).
- **Paczka**: gotowe rozmiary (koperta → gabaryt) z oznaczeniem typowego dla branży, kg i cm zamiast g i mm,
  informacja, czy paczka zmieści się w paczkomacie (A/B/C).
- **SEO**: podgląd wyniku Google na żywo, wartości automatyczne z nazwy i opisu, „Uzupełnij za mnie”, liczniki z
  zalecaną długością, wyjaśnienia „?” (także przy nazwie, cenie przed obniżką/Omnibus, SKU, EAN); pola opcjonalne
  oznaczone „(opcjonalnie)” w całym panelu.
- Testy: `StoreIndustryIT`, 13 nowych testów jednostkowych (drzewo, warianty, branże, SEO, jednostki, kolejność zdjęć);
  E2E (Playwright, poza repo): branża → propozycje kategorii → nowy produkt z 2 zdjęciami upuszczonymi przed zapisem,
  zestawy wariantów, masowa cena dla XL, paczka, SEO, kategoria z drzewa → zapis → zmiana kolejności zdjęć
  przeciąganiem; iPhone 13 bez poziomego przewijania; 0 błędów konsoli.

## Faza 5b — wysyłka InPost (2026-11-26)

- Moduł `shipping`: konto sprzedawcy w InPost ShipX (szyfrowane dane, sandbox, test, włączanie), powiązanie metody
  dostawy z przewoźnikiem, wybór paczkomatu w checkoucie (wyszukiwanie po kodzie/mieście, weryfikacja u przewoźnika),
  przesyłki z zamówienia (gabaryt A/B/C lub waga i wymiary, pobranie dla COD), etykieta PDF, śledzenie co 30 min,
  automatyczna realizacja zamówienia po doręczeniu, link „Śledź przesyłkę” w e-mailu.
- Testy: `InPostShipXCarrierTest` (5, lokalny serwer HTTP udający ShipX), `ShippingIT` (pełny przepływ + izolacja).
- E2E (Playwright, poza repo): symulator przewoźnika w panelu → powiązanie metody → klient wyszukuje i wybiera paczkomat
  (walidacja „Wybierz paczkomat.”) → potwierdzenie z punktem → panel: przesyłka, etykieta PDF, wysyłka, status „W drodze”;
  iPhone 13 bez poziomego przewijania; 0 błędów konsoli. E2E wykrył błąd: oznaczenie „Wysłane” bez numeru kasowało numer
  przewoźnika — naprawione i pokryte testem.

## Faza 5a — płatności online w sklepach (2026-11-26)

- Moduł `storepayments`: konto sprzedawcy u Przelewy24 / PayU / Tpay (szyfrowane dane, tryb sandbox, test połączenia,
  włączanie po teście), płatność przy zamówieniu i jej ponowienie (strona potwierdzenia, konto klienta), powiadomienia z
  weryfikacją podpisu kluczem sklepu, zgodnością kwoty i waluty, idempotencją; wpłata po anulowaniu oznaczona do zwrotu;
  nieopłacone zamówienia online anulowane po 24 h. Płatność online wystarcza do publikacji sklepu.
- Test integracyjny `StorePaymentsIT`: konfiguracja (sekret nie wraca w API), podrobiony podpis (400), zła kwota (bez
  zaksięgowania), powtórzone powiadomienie (jedno zaksięgowanie), wpłata po anulowaniu, izolacja sklepów.

## Domknięcie znanych ograniczeń (2026-11-26)
- **CSP witryny** z `script-src`: skrypty tylko z własnej domeny, Cloudflare Turnstile, skróty SHA-256 stałych skryptów
  z szablonu buildu (liczone przy starcie serwera) i jednorazowy `nonce` na odpowiedź dla skryptów SSR Angulara; bez
  `unsafe-inline`. Sprawdzone pełnymi scenariuszami E2E (sklep, treści, konta) — 0 naruszeń w konsoli.
- **Zdarzenia (outbox)**: ponowienia z rosnącą przerwą (5 min → maks. 6 h), najwyżej 10 prób; potem zdarzenie zostaje
  jako „martwe” i jest raportowane w logu raz dziennie; zakończone publikacje usuwane po 30 dniach (test `EventRedeliveryTest`).

## Konto klienta: ulubione, zwroty i reklamacje (2026-11-27)

- **Ulubione:** serduszko na kafelkach i karcie produktu, strona `/ulubione`, licznik w nagłówku. Gość trzyma ulubione w
  przeglądarce; po zalogowaniu trafiają na konto (dostępne na każdym urządzeniu).
- **Ostatnio oglądane:** pasek pod kartą produktu (tylko w przeglądarce klienta, bez śledzenia po stronie serwera).
- **Zwroty i reklamacje:** klient zgłasza je ze strony zamówienia (wybór produktów i liczby sztuk, rodzaj zgłoszenia,
  opis wady, rachunek do zwrotu); terminy: zwrot 14 dni od doręczenia, reklamacja 2 lata od wysyłki. Zakładka „Zwroty i
  reklamacje” w koncie pokazuje status i odpowiedź sklepu. W panelu nowa strona „Zwroty i reklamacje”: przyjęcie/odrzucenie
  z wiadomością, zakończenie; e-mail do klienta przy każdej zmianie, do sklepu przy nowym zgłoszeniu.
- Testy: `AccountsIT` (ulubione, karty produktów między sklepami, pełny przebieg zwrotu, walidacje, wersje, izolacja
  sklepów, koniec terminu na zwrot); ręczne E2E (Playwright): ulubione gościa → rejestracja → scalenie na koncie,
  ostatnio oglądane, zamówienie → wysyłka → zgłoszenie zwrotu → przyjęcie i zakończenie w panelu → status i 3 e-maile u
  klienta; telefon bez poziomego przewijania; 0 błędów konsoli.
- Naprawione w trakcie: `null` w parametrach aktualizacji (NPE), typ parametru `NULL` w PostgreSQL.

## Silnik wyglądu sklepu i edytor (2026-11-27)

- **Sekcje strony głównej** (10 typów, maks. 20): baner (3 układy, zdjęcie), zalety, kategorie ze zdjęciami, listy
  produktów (nowości / promocje / kategoria / wybrane), zdjęcie z tekstem, FAQ (z JSON-LD `FAQPage`), newsletter,
  opinie klientów, tekst, wpisy z bloga. Każdy szablon ma własny domyślny układ sekcji.
- **Nagłówek i stopka:** logo, styl (klasyczny/wyśrodkowany), przyklejony nagłówek, wyszukiwarka, pasek ogłoszeń;
  nawigacja w telefonie jako menu boczne albo dolny pasek; newsletter i media społecznościowe w stopce.
- **Edytor wyglądu** (pełny ekran, bez menu panelu): osobne widoki — lista sekcji, edycja sekcji, dodawanie sekcji,
  nagłówek, stopka, kolory, typografia; przeciąganie kolejności, ukrywanie, podgląd na żywo w 3 rozmiarach urządzeń,
  biblioteka zdjęć (przeciągnij i upuść), ostrzeżenie przed wyjściem bez zapisu, publikacja. „Wygląd sklepu” to teraz
  przegląd szablonu z wejściem do edytora i galerii.
- **Zdjęcia kategorii** w oknie edycji kategorii (przycisk lub przeciągnięcie) i miniatury w drzewie.
- **Newsletter:** double opt-in, potwierdzenie i wypis linkiem, lista w panelu (Rozwój → Newsletter) z licznikami,
  wyszukiwaniem, usuwaniem i eksportem potwierdzonych adresów do CSV.
- **Strony startowe:** „O nas”, „Kontakt”, „Najczęstsze pytania” — jednym kliknięciem jako szkic wypełniony danymi firmy.
- Testy: `ThemeSectionsIT`, `NewsletterIT`; ręczne E2E (Playwright, poza repo): edycja banera z podglądem na żywo,
  wgranie zdjęcia, dodanie FAQ, dolny pasek w telefonie, zapis; zdjęcie kategorii (dodanie/usunięcie), lista
  newslettera, utworzenie strony „Kontakt” — 0 błędów konsoli.
- Naprawione w trakcie: brak typów `THEME`/`CATEGORY` w ograniczeniu `media_assets` (409) → V16; wiązanie klasy banera
  nadpisywało odstępy; pasek edytora nie mieścił się na telefonie.

## Przegląd Faz 4b–4e (2026-11-26) — naprawione
Blokada kont klientów zastąpiona limitem per adres (bez możliwości blokowania cudzych kont i bez ujawniania, czy konto
istnieje), tokeny w linkach e-mail przeniesione do fragmentu adresu (nie trafiają do logów), skróty e-maili w kluczach
Redisa, opinie bez bezpośredniego SQL do tabel zamówień, usuwanie niepotwierdzonych rejestracji po 30 dniach, poprawne
linki z parametrami w menu i treści. Szczegóły: `docs/SECURITY.md` §13.

## Faza 4e — CAPTCHA i menu sklepu (2026-11-26)

- CAPTCHA Cloudflare Turnstile w checkoucie, rejestracji i resecie hasła (weryfikacja po stronie serwera; jednorazowe
  tokeny resetowane po każdej próbie). W produkcji obowiązkowa (aplikacja nie wystartuje bez kluczy).
- Menu nagłówka edytowane w panelu („Strony i blog” → Menu): kategorie, strony, blog, wszystkie produkty lub własny adres
  w sklepie; do 12 pozycji; tylko adresy w sklepie.
- Panel: oznaczenie klientów z potwierdzonym kontem (lista i karta klienta).
- Błędy znalezione w E2E i naprawione: serwer SSR nie przekazywał nagłówka `X-Captcha-Token` (test integracyjny trafiał
  bezpośrednio w API); widget był resetowany dopiero po odświeżeniu koszyka, co mogło skasować ponowne potwierdzenie.

## Integracje płatności i kurierów (2026-11-27)

- Stripe Connect (kreator Stripe zamiast kluczy, direct charges, webhook platformy), Furgonetka (logowanie OAuth) i Apaczka
  (podpis HMAC) jako agregatory — sprzedawca zaznacza kurierów i ceny, powstają gotowe sposoby dostawy. Szczegóły:
  `docs/INTEGRATIONS.md`; loga: `docs/BRAND_ASSETS.md`. Migracje V21–V22.
- Testy: `StripeConnectIT`, `CourierAggregatorsIT` (lokalne zamienniki API); E2E w panelu na lokalnym zamienniku:
  Stripe (połącz → weryfikacja → włącz), Apaczka (klucze → kurierzy → 2 sposoby dostawy), Furgonetka (logowanie → powrót).
- **Nie sprawdzone na prawdziwych API** (brak kluczy sandbox) — wymagane przed produkcją.

## Klienci w panelu (2026-11-27)

- Lista jak w Shopify: zaznaczanie, kolumny subskrypcja e-maili / lokalizacja / zamówienia / wydana kwota, tagi, filtr tagu,
  akcje „Dodaj tag” i „Eksportuj zaznaczonych”; przyciski Eksportuj (wszyscy / zaznaczeni / tylko subskrybenci), Importuj (CSV
  z przykładowym plikiem i raportem błędów), Dodaj klienta.
- Strona klienta (`klienci/nowy`, `klienci/:id`) zamiast okienka: dane, zgoda z datą i źródłem, adres domyślny, zamówienia,
  notatki, tagi, pasek „Niezapisane zmiany”.
- Backend: V19, `POST/PUT /customers`, tagi, import/eksport CSV (testy `CustomersIT`).
- Pominięte celowo: język powiadomień (e-maile są tylko po polsku), zgody SMS/WhatsApp (brak takich kanałów), segment opisywany
  przez AI, usuwanie klientów (wymaga procesu RODO powiązanego z zamówieniami).

## Faza 4d — konta klientów (2026-11-26)

- Moduł `accounts`: rejestracja z potwierdzeniem e-maila (link + hasło z rejestracji), logowanie z blokadą po 5 próbach,
  reset i zmiana hasła (wylogowanie innych sesji), usunięcie konta, adresy, historia zamówień po potwierdzonym e-mailu.
- Sklep: logowanie, rejestracja, aktywacja, reset hasła, „Moje konto” (zamówienia, do oceny, adresy, ustawienia),
  szczegóły zamówienia, ikona konta w nagłówku, dane z konta w checkoucie.
- Opinie: weryfikacja zakupu zaostrzona — tylko zamówienia zrealizowane **i opłacone** (lub za pobraniem), nigdy zwrócone;
  zalogowany klient ocenia tylko produkty z własnych takich zamówień.
- Błąd projektowy wykryty przed wdrożeniem i naprawiony: ponowna rejestracja niepotwierdzonego adresu mogła pozwolić
  przejąć konto po kliknięciu linku przez właściciela skrzynki — aktywacja wymaga teraz hasła z tej rejestracji (test).

## Faza 4c — opinie o produktach (2026-11-26)

- Moduł `reviews`: opinię może wystawić tylko kupujący — po realizacji zamówienia ze sklepu wysyłamy jednorazowy link
  (ważny 90 dni) z listą produktów z tego zamówienia; jedna opinia na produkt w zamówieniu.
- Moderacja w panelu („Opinie”: do moderacji / opublikowane / odrzucone), publiczna odpowiedź sklepu, e-mail o nowej opinii,
  przypomnienie w panelu, że nie wolno ukrywać opinii tylko dlatego, że są negatywne.
- Karta produktu: średnia, liczba, rozkład ocen, oznaczenie „Zweryfikowany zakup”, informacja o sposobie weryfikacji
  (wymóg dyrektywy Omnibus), dane strukturalne `AggregateRating` i `Review`.

## Faza 4b — strony, blog, dokumenty prawne, przekierowania (2026-11-26)

- **Strony i blog** (moduł `content`): strony informacyjne i wpisy, szkic/publikacja, podgląd w sklepie, SEO, link w
  stopce; treść w bezpiecznym podzbiorze Markdown (podgląd w panelu = renderowanie w sklepie).
- **Dokumenty prawne**: wzory regulaminu, polityki prywatności, zwrotów (z wzorem formularza odstąpienia) i dostawy
  wypełniane danymi firmy; wymagane do publikacji sklepu (bez znaczników „[uzupełnij…]”); niezmienne wersje; zamówienie
  zapisuje wersję zaakceptowanego regulaminu, widoczną w szczegółach zamówienia; linki w stopce i przy checkboxie.
- **Przekierowania 301**: ręczne w panelu i automatyczne po zmianie adresu produktu, kategorii, strony, wpisu;
  obsługa w serwerze SSR po 404.
- **Zdjęcia**: orientacja EXIF (zdjęcia z telefonu zapisywane prosto).

## Przegląd Fazy 4a (2026-11-26) — naprawione
Wyścigi przy uploadzie zdjęć (limit zdjęć, limit miejsca, osierocone pliki przy równoległym usunięciu produktu),
przetwarzanie zdjęć poza transakcją bazy i z limitem równoległości (ochrona pamięci), limity czasu klienta S3, limit
pobrań zdjęć, atomowy zapis szkicu motywu, ukrycie danych sprzedawcy przed publikacją, twardy wymóg klucza tokenów
podglądu, ochrona linku podglądu (usuwanie z adresu, `no-store`, `noindex`), ucieczka znaków w wyszukiwarce.
Szczegóły i testy: `docs/SECURITY.md` §12.

## Faza 3 — silnik e-commerce (2026-11-26)

- **Katalog** (`catalog`): produkty z opcjami i wariantami (generowane kombinacje), SKU/EAN z walidacją, ceny przed
  obniżką z informacją Omnibus, drzewo kategorii, marki, akcje masowe, duplikowanie, eksport CSV, limit produktów z planu.
- **Magazyn**: stany i rezerwacje, korekty z powodem i autorem, dziennik ruchów, niskie stany.
- **Sprzedaż** (`orders`, `customers`): koszyk i checkout storefrontu (API; interfejs sklepu w Fazie 4), przelew
  tradycyjny i pobranie, sposoby dostawy z progiem darmowej, numeracja zamówień, VAT, realizacja (opłacone → wysłane z
  numerem przesyłki → zrealizowane), anulowanie ze zwolnieniem towaru, auto-anulowanie nieopłaconych przelewów,
  e-maile do klienta i sklepu, zamówienia ręczne z panelu, klienci ze zgodami i eksportem.
- **Panel**: Produkty, edytor produktu, Kategorie i marki, Magazyn, Zamówienia, Szczegóły zamówienia, Nowe zamówienie,
  Klienci, Wysyłka, Płatności; Przegląd pokazuje prawdziwą sprzedaż, zamówienia i niskie stany.
- Błędy znalezione testami i naprawione: edycja samych wariantów nie podbijała wersji produktu (brak wykrycia równoległej
  edycji), błędna formuła Omnibus (uwzględniała cenę bieżącą), warianty nie generowały się po wpisaniu opcji w edytorze.

## Faza 2 — subskrypcje SaaS (2026-11-25)

Decyzje właściciela: **bez Stripe**; obsługa polskich operatorów (ADR-013). Pytanie „czy sklep na najtańszym planie z
dużym ruchem może kosztować więcej, niż płaci?” rozwiązane limitami jako danymi, fair use i raportem rentowności (ADR-014).

- **`payments`** — adaptery Przelewy24 (REST v1, SHA-384, obowiązkowa weryfikacja transakcji), PayU (REST 2.1, OAuth,
  `OpenPayu-Signature`), Tpay (Open API, `md5sum`) oraz symulator tylko dev/test (blokada startu w prod/staging).
  Ten sam zestaw adapterów posłuży sprzedawcom w Fazie 5.
- **`billing`** — administrator wybiera i konfiguruje operatora w panelu (dane szyfrowane, sekrety nie wracają do
  przeglądarki, test połączenia), linki płatności, odbiór powiadomień z deduplikacją i ponawianiem.
- **`subscriptions`** — plany/ceny/limity edytowalne (ceny „grandfathered”), 14 dni próby po utworzeniu sklepu,
  checkout (zachowuje dni próby), zmiana planu (wyżej od razu z proracją, niżej od końca okresu), rezygnacja/wznowienie,
  odnowienia (opłata 7 dni przed końcem + przypomnienia), 7 dni karencji, potem tryb **tylko do odczytu** (zapisy → 402,
  witryna sklepu niedostępna; płatność zawsze możliwa), kupony, VAT 23% (ceny netto), e-maile, historia.
- **Limity** — twarde (np. zespół → 402 `ENTITLEMENT_LIMIT`), fair use (zamówienia, odsłony) nigdy nie blokuje sklepu;
  wyjątki per sklep w panelu admina; zużycie liczone w Redisie i zapisywane do `tenant_usage`.
- **Panel sprzedawcy** — strona „Subskrypcja” (plany, płatności, historia, zużycie, limity) i baner stanu w każdym widoku.
- **Panel admina** — Subskrypcje (MRR/ARR, szczegóły, przedłużanie próby, wyjątki), Plany i limity, Kupony,
  Zużycie i rentowność, Operatorzy płatności; MRR/ARR na przeglądzie.
- Błędy znalezione testami i naprawione: zablokowane odnowienie przy zmianie końca okresu (stara otwarta opłata),
  kolejność INSERT/UPDATE w Hibernate przy wymianie opłaty (unikalny indeks), brak klienta HTTP dla adapterów w Boot 4,
  nieprawdziwa informacja o fakturach w UI.

## Faza 1 — co zrobiono

**Backend** (`backend/`, Spring Boot 4.1.3, Java 21, modularny monolit weryfikowany Spring Modulith):
- Moduły: `shared`, `users`, `authentication`, `tenants`, `stores`, `domains`, `audit`, `email`, `admin`.
- Flyway `V1__core_platform.sql`: 14 tabel, RLS na danych dzierżaw, rola aplikacji bez `BYPASSRLS`, dziennik audytu append-only.
- Izolacja dzierżaw: `TenantContext` + `TenantAwareDataSource` (zmienne sesji RLS) + Hibernate `@TenantId`; blokada przełączania kontekstu wewnątrz transakcji.
- Uwierzytelnianie: rejestracja (bez enumeracji kont), weryfikacja e-mail, logowanie, wylogowanie, reset/zmiana hasła, sesje w ciasteczku `__Host-` HttpOnly z rotacją, lista/unieważnianie sesji, CSRF (SPA), Argon2id, polityka haseł, blokada konta + limity Redis, TOTP + kody zapasowe, Google OAuth2 (profil `google`, wymaga poświadczeń — nieprzetestowane z prawdziwym Google).
- Sklepy: tworzenie sklepu jako 1 transakcja (dzierżawa + OWNER + sklep + ustawienia + subdomena), ustawienia ogólne, dane firmy (walidacja NIP i kodu pocztowego), blokada optymistyczna.
- Zespół: macierz ról/uprawnień, zaproszenia (tokeny wysyłane tylko e-mailem, w bazie hash), reguły ostatniego właściciela.
- Routing storefrontu: `GET /api/v1/storefront/store` rozpoznaje sklep po hoście.
- Panel admina (API): przegląd, sklepy, użytkownicy, zawieszanie/przywracanie, dziennik.
- E-maile transakcyjne (Thymeleaf, PL) przez outbox Spring Modulith z ponawianiem.
- Actuator (health/readiness/liveness/prometheus na osobnym porcie), Problem Details (RFC 9457), OpenAPI (dev).

**Frontend** (`frontend/`, Angular 22.3, standalone, zoneless, signals, Tailwind 4):
- `libs/shared-ui` (system projektowy), `libs/api-client` (HTTP, CSRF, błędy, sesja, guardy), `libs/shared-models`.
- `merchant-dashboard`: logowanie, MFA, rejestracja, weryfikacja, reset hasła, zaproszenia, onboarding sklepu (sprawdzanie dostępności adresu), lista sklepów, przegląd z realną listą „Pierwsze kroki”, ustawienia, zespół, dziennik, konto (profil, hasło, MFA z QR, sesje).
- `platform-admin`: logowanie + MFA, przegląd, sklepy, użytkownicy, dziennik.
- `storefront` (SSR): rozpoznanie sklepu po hoście, stany „w przygotowaniu” / 404 / 503 z poprawnymi kodami HTTP.

**Infrastruktura**: `docker-compose.yml` (Postgres, Redis, Mailpit, MinIO), `docker/backend.Dockerfile`, CI GitHub Actions, Dependabot.

## Błędy znalezione i naprawione podczas weryfikacji
- Sondy Actuatora blokowane przez Spring Security → poprawione + test `ActuatorIT`.
- Wyszukiwanie sklepów w panelu admina bez filtra → `500` (nietypowany `NULL` w JPQL) → poprawione + test regresyjny.
- Kolejność tras w panelu (`/` nie przekierowywał do logowania) → poprawione.

## Czarna strona główna i cennik wg projektu „sklepo v15” (2026-12-08)

- **Zakres.** Nowy, czarny wygląd mają tylko `/` i `/cennik`, zarówno w witrynie SSR, jak i w panelu. Pozostałe podstrony są dalej białe, ze wspólnym nagłówkiem.
  - Nagłówek na czarnych stronach ma ciemne tło. Karty menu i szuflada mobilna zostają białe.
- **Strona główna** (`landingBody`):
  - hero z 9 pływającymi zdjęciami (paralaksa przy przewijaniu);
  - formularz e-mail, który otwiera `/rejestracja?email=…`; panel wypełnia tam adres po walidacji (`emailFromQuery`);
  - 4 przypięte, nakładające się kroki: sklep, zamówienia, płatności, wyniki sprzedaży;
  - przesuwany pasek haseł;
  - sekcja szablonów z prawdziwą liczbą szablonów;
  - liczby, które są prawdą: liczba szablonów, 35 branż, 0% prowizji (tylko gdy żaden plan jej nie pobiera), dni okresu próbnego. Bez „24/7” i „360°” z makiety;
  - ściana logo integracji (`WALL_LOGOS`) na jasnych kafelkach, bo wiele logo marek jest ciemnych, bez dopisku „planowanych integracji”;
  - tabela „Sklepo vs osobne narzędzia”;
  - plany z `/api/v1/plans`;
  - czarna stopka wyłącznie z linkami do istniejących stron: bez ikon społecznościowych, regulaminu platformy i „O nas”.
- **Cennik** (`pricingBody`):
  - przełącznik „Miesięcznie / Rocznie”. Obie kwoty są w atrybutach `data-*`, bez skryptu widać cenę miesięczną. „Oszczędź do N%” jest liczone z cen;
  - karty planów z limitami i funkcjami z katalogu;
  - prawdziwe chipy zamiast „Hosting i SSL” i „Własna domena”;
  - pełne porównanie (te same grupy co wcześniej) z przyklejonym nagłówkiem planów;
  - FAQ o rozliczeniach.
- **Makieta płatności:** na grafice z projektu był PayPal, którego platforma nie obsługuje. Wiersz zamieniono na Tpay.
- **Animacje** (`startMotion` w `@shopivo/landing` dla panelu, ta sama logika w `landing.js` dla witryny):
  - wyłączone przy `prefers-reduced-motion`;
  - bez JS kroki stoją jeden pod drugim.
- **Kotwice.** Sekcje `#seo`, `#branze`, `#branza-*` i `#start` zniknęły ze strony głównej, więc linki do nich prowadzą teraz w inne miejsca:
  - menu „Branże” → `/szablony#katalog`;
  - „Marketing i SEO” → `/faq#marketing`;
  - kolumna „Branże” w białej stopce → filtry `/szablony?branza=…`;
  - „Jak zacząć” → `/faq#start`.
  - Nowy test pilnuje, że każdy link `/#…` z innych stron prowadzi do istniejącej sekcji.
- **CSS.** Style projektu są w `landing.css` z prefiksem klas `v-`, ograniczone do `.vx`, więc nie wpływają na białe strony. Usunięto reguły klas, których nie używa żadna strona: stara biała strona główna i nieużyte warianty projektu (93 → 73 kB).
  - Budżet `anyComponentStyle` panelu podniesiono do 76/80 kB. Strona główna panelu ładuje się leniwie, więc reszta panelu tego nie odczuwa.
- **Sprawdzone:**
  - testy witryny 50/50 i panelu 102/102; buildy obu aplikacji;
  - zrzuty przy 1440/1024/768/390 px dla `/` i `/cennik` (bez poziomego przewijania, 0 błędów JS) oraz kontrolnie dla białych podstron;
  - w panelu: kroki, przełącznik i przejście z formularza do rejestracji z wypełnionym e-mailem;
  - plany z prawdziwego backendu (profil dev).
- **Do decyzji.** Opisy planów w katalogu („Własna domena…”, „…narzędzia AI…”) i funkcje „Własna domena”, „Zaawansowane statystyki” i „Priorytetowe wsparcie” pochodzą z danych planów. Pokazujemy je tak, jak zwraca je API. Nie wiadomo, czy backend ma je egzekwować (`requireFeature`), czy opisy trzeba dopasować do tego, co działa.

## Nowy nagłówek landingu wg projektu „sklepo-header-v5” (2026-12-07)

- **Desktop (od 1024 px):** logo, wyśrodkowane „O nas”, „Produkty”, „Cennik”, gradientowa linia z dziubkiem pod otwartym menu oraz duże karty pod nią.
  - „O nas”: krótki wstęp, 3 linki i 2 karty ze zdjęciami („Rozpocznij sprzedaż online”, „Przenieś swój sklep”).
  - „Produkty”: 3 kolumny po 4 pozycje i 2 karty promo.
  - Menu otwiera się po najechaniu albo fokusie klawiatury, bez skryptu. Skrypt tylko domyka kartę po kliknięciu linku, obsługuje Escape i dotyk.
  - Od 1024 do 1199 px karty układają się w 2 kolumny, jak w projekcie.
- **Tablet i telefon (poniżej 1024 px):** zamiast rozwijanego paska pod nagłówkiem, który w projekcie robił się bardzo długi, jest hamburger i panel na pełną wysokość ekranu.
  - Rozwijane sekcje „O nas” i „Produkty”: pozycje w 2 kolumnach na tablecie, w 1 na telefonie, karty pod nimi.
  - Linki Cennik, Szablony, Blog, Kontakt.
  - Przyklejone na dole „Zaloguj się” i „Załóż sklep”.
  - Strona pod panelem się nie przewija. Wszystko działa na `<details>`, także w panelu (shadow root, bez skryptu strony).
- **Linki tylko do istniejących miejsc:** z projektu wypadły `/o-nas`, `/platforma`, `/integracje`, „Zrównoważony rozwój” i „Domeny” (własna domena jest dopiero przygotowywana). Zamiast nich są sekcje strony głównej, `/szablony`, `/blog`, `/kontakt` i artykuł o przenosinach sklepu. „Domeny” zastąpiły „Branże”.
- Rozmiary zmniejszone do skali reszty strony: nagłówek 72 px (64 px na tablecie i telefonie), linki 14 px, przycisk 42 px. Szerokość jest taka sama jak treść strony (1240 px), a nic nie rośnie na dużych ekranach. Karty mają mniejsze teksty, ikony i zdjęcia (250 px).
- Ikony w menu są te same co w nawigacji panelu: zaokrąglone Hugeicons (stroke-rounded, MIT), brane z `shared-ui/nav-icon-paths.ts`.
- Zdjęcia kart są w `libs/landing/assets/menu`. Logo jest SVG z kodu, nie obrazek z projektu.
- Test `landing.spec.ts` sprawdza każdy link w nagłówku (kotwice muszą istnieć na stronie) i obecność plików zdjęć.

## Nowe logo Sklepo (2026-12-07)

- Nowy znak: dwa zazębione, zaokrąglone kwadraty, różowy (#f514c4 → #ff4a66) i fioletowy (#6a28fa → #b74ff8), narysowane jako SVG. Napis „sklepo” z fioletową kropką (#9617ee).
- Podmienione w nagłówku i stopce landingu (`landing.css` `--mark`), w komponencie `sv-logo` (panel i admin), w faviconach SVG/ICO, ikonach PWA (192/512) i apple-touch-icon panelu i admina.
- Paski w kolorach logo (pasek czytania artykułu, pager bloga, pasek postępu kreatora sklepu) dostały nowy gradient.

## Wycofane: menu „Integracje” i „Platforma” na landingu (2026-12-07)

- Na prośbę właściciela usunięto oba rozwijane menu w nagłówku, strony `/integracje`, `/integracje/<slug>`, `/platforma` i `/platforma/<slug>`, ich zrzuty ekranu, trasy w panelu i wpisy w mapie strony.
- Nagłówek i stopka znowu prowadzą do sekcji strony głównej (`/#platforma`, `/#integracje`).
- Kolory kreatora sklepu i test łączenia logowania przez Google zostały bez zmian.

## Redesign interfejsu (2026-11-25)

Nowy system projektowy wg referencji „E-COM dashboard” (`docs/DESIGN_SYSTEM.md`), wspólna powłoka `sv-app-shell`
dla panelu sprzedawcy i admina, ikony Lucide, własne wykresy SVG. Panel sprzedawcy: pełna nawigacja z briefu
(moduły bez backendu oznaczone „Wkrótce”), przegląd z kartami KPI/wykresami w jawnym stanie „brak danych”.
Panel admina: realne dane (nowy endpoint `GET /api/v1/admin/stats/growth`, parametr okresu w `/overview`).
Zweryfikowano: build produkcyjny, CSP (0 naruszeń), 0 px poziomego przepełnienia na 390/900/1440 px, pełny przepływ
E2E w przeglądarce.

## Przegląd Faz 2–3 (2026-11-26) — naprawione
12 ustaleń (szczegóły: `SECURITY.md` §11), m.in.: limit rozmiaru żądań (DoS publicznego API), limit żądań API panelu na
użytkownika, błąd przyjęcia dostawy przy przedsprzedaży, realizacja zamówień przy wygasłej subskrypcji, blokada zmiany
waluty przy istniejących cenach, polskie komunikaty błędów, walidacja przekierowania do operatora, sprzątanie koszyków
i indeksy zadań (migracja V6). Nowe testy: `ReviewRegressionIT` (5), `BackorderIT` (1), test przekierowań (frontend).

## Przegląd bezpieczeństwa i gotowości produkcyjnej (2026-11-25) — naprawione

| # | Problem | Poprawka | Test |
|---|---|---|---|
| 1 | RLS `tenant_memberships` pozwalała usunąć własne członkostwo w obcym sklepie (wspólne `USING` dla DELETE) | `V2__security_hardening.sql` — osobne polityki SELECT/INSERT/UPDATE/DELETE | `RowLevelSecurityIT.ownMembershipInForeignTenant…` |
| 2 | CSRF: witryny `*.platforma` to ten sam „site”; możliwe podrzucenie ciasteczka i token z parametru `_csrf` | `__Host-XSRF-TOKEN` HttpOnly, token tylko z nagłówka, kod `CSRF_INVALID`, ADR-012 | `AuthenticationFlowIT.csrfCookieCannotBeTossed…` |
| 3 | Token CSRF czyszczony przy każdym uwierzytelnionym żądaniu (`SessionManagementFilter` + `CsrfAuthenticationStrategy`) — wcześniej maskowany przez klienta | zarządzanie sesją Spring Security wyłączone, jawna rotacja przy logowaniu/MFA/wylogowaniu | `csrfTokenStaysValidAcrossAuthenticatedRequests` + E2E w przeglądarce |
| 4 | Nieograniczony cache hostów (klucz kontrolowany przez atakującego) | walidacja hosta + Caffeine (20k, 30 s) | `StoreDomainsTest.normalizesAndRejectsHostHeaders` |
| 5 | Limit storefrontu omijalny zmianą `Host`; SSR nie przekazywał IP klienta (wspólny limit dla całego ruchu SSR) | klucz per IP; SSR przekazuje `X-Forwarded-For` przez `REQUEST_CONTEXT` | `api-origin.spec.ts` |
| 6 | Zgadywanie MFA przez otwieranie nowych sesji | dodatkowy limit per konto (10/15 min) i na wyłączanie MFA | `MfaIT.mfaVerificationIsRateLimited` |
| 7 | Administratorzy platformy bez wymaganego MFA | uprawnienia platformowe tylko przy włączonym MFA (konfigurowalne) | `PlatformStaffMfaIT` |
| 8 | Bootstrap admina podnosił uprawnienia istniejącemu, niezweryfikowanemu kontu | odmowa + log błędu | `PlatformAdminBootstrapTest` |
| 9 | `/actuator/prometheus` dostępny niezależnie od portu | reguła oparta na porcie zarządzania | `ActuatorIT` |
| 10 | Redis w readiness (awaria = wszystkie pody poza ruchem); aplikacja z hasłem właściciela schematu | readiness = `db`; `SHOPIVO_FLYWAY_ENABLED` + job migracji | konfiguracja + dokumentacja |
| 11 | Wyścig reguły „≥1 właściciel”; uprawnienia aktora odczytane przed zmianą | blokada pesymistyczna wiersza dzierżawy, ponowny odczyt aktora | istniejące testy zespołu |
| 12 | Naruszenia ograniczeń unikalności → 500 | globalnie 409 `CONFLICT` bez szczegółów | — |
| 13 | Outbox zdarzeń rósł bez końca | `completion-mode: delete` | — |
| 14 | Frontend: brak obsługi wygaśnięcia sesji; zła kolejność interceptorów | przekierowanie na logowanie z powrotem; łańcuch testowany w całości | `csrf.spec.ts` |
| 15 | Brak obrazów i nagłówków bezpieczeństwa dla SPA; inline'owany skrypt krytycznego CSS łamałby CSP | `docker/spa.Dockerfile` + nginx (CSP, HSTS, COOP), `inlineCritical: false` | build pod CSP w Chromium: 0 naruszeń |
| 16 | Brak kontekstu w logach | MDC `userId`, `tenantId` | — |
| 17 | IDOR: obiekty innego sklepu adresowane przez ścieżkę własnego sklepu | (było bezpieczne — potwierdzone testem) | `TenantIsolationIT.foreignResourceIds…` |

## Znane ograniczenia / dług do spłacenia
- Sesja jest odczytywana z bazy przy każdym żądaniu (2 zapytania po kluczu głównym) — cache Redis zaplanowany na Fazę 8.
- Walidacja Bean Validation wykonuje się przed `@PreAuthorize` (członkostwo jest już zweryfikowane filtrem, więc nie ujawnia danych innych sklepów).
- **Faza 2:** adaptery operatorów napisane wg publicznej dokumentacji i przetestowane na atrapie HTTP — **nie były
  uruchomione na sandboxach Przelewy24/PayU/Tpay** (brak kont testowych w tym środowisku). Wymagane przed produkcją.
- **Faza 2:** brak faktur VAT / KSeF (Q-06) — opłaty mają netto/VAT/brutto, ale dokumentu księgowego nie wystawiamy.
- **Faza 2:** brak płatności cyklicznych (karta/BLIK zapisany u operatora) — sprzedawca płaci za każdy okres z przypomnień.
- **Faza 2:** pamięć podręczna stanu subskrypcji jest per instancja (30 s) — po zmianie na innej replice dostęp
  aktualizuje się w ciągu 30 s. Model kosztów w raporcie rentowności to wartości szacunkowe do kalibracji.
- **Faza 2:** limity produktów, plików i AI są zdefiniowane, ale egzekwowane będą wraz z tymi modułami (Fazy 3–7);
  licznik zamówień ruszy z modułem zamówień.
- **Faza 3:** brak importu CSV, rabatów, zwrotów/reklamacji i kont klientów (zaplanowane w kolejnych fazach).
- **Faza 4b:** wzory dokumentów prawnych to punkt wyjścia, nie porada prawna — przed udostępnieniem sprzedawcom
  produkcyjnym powinien je przejrzeć prawnik (Q-08). Panel wyraźnie to komunikuje.
- **Faza 4b–4e:** brak zdjęć we wpisach bloga.
- **Faza 5a:** adaptery Przelewy24 / PayU / Tpay sprawdzone tylko na atrapach HTTP i symulatorze — **przed produkcją
  konieczny test na sandboxach operatorów** (wymaga kont testowych). Zwroty wykonuje sprzedawca w panelu operatora (zwrot
  przez API — Faza 5b). Brak raportu płatności w panelu (widoczne w historii zamówienia).
- **Szablony:** 8 szablonów na jednym silniku (ADR-016, ADR-023); miniatury w galerii są rysowane, nie są zrzutami
  prawdziwego sklepu.
- **Zwroty:** pieniądze sprzedawca zwraca sam (przelew / panel operatora) — platforma tylko prowadzi zgłoszenie; zgłoszenie
  wymaga konta klienta (gość może założyć konto na e-mail z zamówienia); brak etykiety zwrotnej przewoźnika.
- **Baner cookies:** nie dodany celowo — witryna nie ładuje skryptów analitycznych ani reklamowych, a ulubione / ostatnio
  oglądane / koszyk to funkcje, o które klient sam prosi. Baner zgody wejdzie razem z integracją analityki (Faza 7).
- Budżet ostrzeżenia rozmiaru witryny podniesiony z 500 do 520 kB (surowy rozmiar startowy po dodaniu ulubionych).
- **Edytor wyglądu:** sekcje tylko na stronie głównej (strony kategorii/produktu mają stały układ); brak cofania zmian
  (undo) poza „odrzuć niezapisane”; newsletter zbiera adresy, ale wysyłka kampanii jest poza zakresem (eksport CSV
  do zewnętrznego narzędzia); zdjęcia motywu nie mają pola tekstu alternatywnego (dekoracyjne, `alt=""`).
- **Dokumenty prawne:** odświeżenie ze wzoru zastępuje całą treść (bez scalania ręcznych zmian — panel ostrzega);
  podgląd w ramce wymaga ustawienia `SHOPIVO_PANEL_ORIGIN` w witrynie.
- **UX katalogu:** kategorie są sortowane alfabetycznie — brak zmiany kolejności (np. przeciąganiem w drzewie);
  zdjęcia nadal tylko JPEG/PNG (WebP/AVIF — później); podpowiedzi branżowe są stałą listą w panelu.
- **Faza 5b:** adapter InPost ShipX sprawdzony tylko na lokalnej atrapie API — **przed produkcją test na sandboxie
  ShipX** (wymaga konta). Brak DPD/DHL, anulowania przesyłki z panelu i zamawiania kuriera po odbiór zbiorczo (Faza 5c).
- **Faza 4e:** CAPTCHA przetestowana z lokalną atrapą Cloudflare (brak dostępu do Cloudflare z tego środowiska) — przed
  produkcją sprawdzić z prawdziwymi kluczami; przy niedostępności Cloudflare formularze działają bez CAPTCHA (świadomy
  wybór dostępności, z logiem); domeny własne sklepów trzeba dopisać w ustawieniach widgetu Turnstile.
- **Faza 4d:** zamówienie nie jest przypisywane do konta inaczej niż przez e-mail (zmiana e-maila konta nie jest jeszcze
  możliwa); brak logowania przez Google/Apple dla klientów.
- **Faza 4c:** zaproszenia do opinii tylko dla zamówień ze sklepu (nie z panelu) i tylko automatycznie po realizacji;
  brak gwiazdek na kafelkach produktów w listach; zatwierdzona opinia pojawia się w sklepie do 30 s później (cache API).
- **Faza 4b:** przekierowanie działa przy wejściu z zewnątrz (SSR); nawigacja wewnątrz aplikacji na stary adres pokaże 404.
- **Faza 4a:** zdjęcia: brak WebP/AVIF,
  przetwarzanie synchroniczne; pliki serwowane przez backend (CDN — Faza 6). Adapter S3 sprawdzony na emulatorze (moto),
  nie na prawdziwym R2/S3.
- **Faza 4a:** JSON-LD `Organization` jest tylko na stronie głównej.
- **Faza 3:** VAT od dostawy i opłaty za pobranie liczony stawką 23% (uproszczenie, patrz ADR-015).
- Lokalnie operatora trzeba raz skonfigurować w panelu admina (Rozliczenia → Operatorzy płatności → Symulator, dowolny sekret).
- Panel sprzedawcy nie ma jeszcze modułów produktów, zamówień itd. — nawigacja pokazuje wyłącznie działające sekcje.
- Dane dev: konto `admin@shopivo.local` / `Platforma!Lokalna-2026` tworzone **tylko** przy profilu `dev` lub zmiennych `SHOPIVO_BOOTSTRAP_*`.
- Regulamin/polityka prywatności — tylko checkbox akceptacji z wersją; treści wymagają prawnika (Q-08).
- Login CSRF: brak tokenu przed logowaniem jest akceptowalny (endpoint wymaga tokenu, który SPA pobiera); pełna
  separacja domen witryn (ADR-012) czeka na decyzję Q-03.
- `X-Forwarded-Host` od klienta musi być nadpisywany przez LB/Cloudflare (inaczej możliwe podanie dowolnego hosta
  sklepu — ujawnia tylko publiczne dane witryn, ale należy to skonfigurować).
- Obrazy Docker Hub bywały limitowane (429) w środowisku deweloperskim — w CI nie jest to problem.

## Następny krok
Silnik szablonów (etapy 0–6) jest skończony. Do zrobienia wg `IMPLEMENTATION_ROADMAP.md`:
**Faza 6** (domeny własne, SSL, infrastruktura produkcyjna), **Faza 7** (wysyłka newslettera, porzucone koszyki,
GA4/Meta Pixel, AI), **Faza 8** (E2E w repozytorium, wydajność, monitoring, RODO, pentest). Przed produkcją nadal:
Q-06 (faktury/KSeF), testy adapterów płatności i kurierów na sandboxach operatorów, cennik (Q-05), przegląd prawny wzorów (Q-08).

## Cała witryna Sklepo na czarno wg projektów „sklepo v18” i „sklepo kontakt” (2026-12-08)

- **Nagłówek z projektu na wszystkich stronach** (główna, cennik, szablony, blog, artykuł, FAQ, kontakt): menu „Sklep internetowy ▾” i „Możliwości ▾”, „Szablony sklepu”, Blog / Cennik / Kontakt, „Zaloguj się” i „Wypróbuj za darmo” (panel); poniżej 1200 px przycisk „Menu” z listą na cały ekran. Menu zamyka się kliknięciem obok, Escape i po wyborze linku (`landing.js` w witrynie, `startMotion` w panelu). Stary biały nagłówek z kartami „O nas / Produkty” i jego CSS usunięte.
- **Strona główna bliżej projektu**: liczby z projektu (01 panel, 24/7, 0 linii kodu, 360°) — wszystkie prawdziwe; ściana integracji na ciemnych kafelkach z ikonami z projektu (`assets/v18/brands`, bez PayPala, którego nie obsługujemy) i naszymi pozostałymi integracjami (PayU, Tpay, Stripe, BaseLinker, Furgonetka, Apaczka, Fakturownia, Ceneo, GLS, Poczta Polska, Google Zakupy) jako ikonki w tym samym stylu; teksty stopki jak w projekcie. Bez linków do nieistniejących stron (O nas, regulamin platformy, polityki) i bez profili społecznościowych (nie ma ich).
- **FAQ** (`/faq`): kategorie z liczbą pytań po lewej (podświetla się czytany temat), wyszukiwarka (wszystkie słowa, bez polskich znaków, z odmianą — „paczkomaty” znajduje „paczkomatu”) z przyciskiem czyszczenia, liczniki „N z M pytań”, „Rozwiń / Zwiń wszystkie”, link do pytania otwiera je. Treść to nasze prawdziwe odpowiedzi (nie przykładowe ceny z projektu). Logika w `startFaq` (panel) i `landing.js` (witryna).
- **Blog** (`/blog`): wstęp „Blog”, wyróżniony poradnik, kategorie jako zakładki (linki `?kategoria=`), wyszukiwarka z licznikiem, karty w dwóch kolumnach, 10 artykułów na stronę z dotychczasowym pagerem. **Bez newslettera z projektu** — Sklepo nie ma własnego newslettera, więc w jego miejscu jest prawdziwe wezwanie „Załóż sklep”.
- **Artykuł**: czarny układ z okruszkami, kategorią i czasem czytania, zdjęciem, spisem treści z postępem czytania (zostaje), treścią, notą o redakcji i powiązanymi artykułami.
- **Kontakt** (`/kontakt`): układ z projektu — tematy po lewej („Chcę otworzyć sklep”, „Mam już sklep”, „Chcę przenieść sklep”, „Chcę nawiązać współpracę”) ustawiają temat formularza; formularz wysyła się naprawdę (`POST /api/v1/contact`, Turnstile gdy włączony). Nazwa firmy i adres sklepu są opcjonalne i trafiają na początek wiadomości (API bez zmian, limit wpisanej wiadomości 4500 znaków, żeby całość zmieściła się w 5000); wymagana zgoda na użycie danych do odpowiedzi; licznik znaków. Bez dopisków „demo”.
- Budżet CSS komponentu panelu: 88 kB ostrzeżenie / 92 kB błąd (wspólny `landing.css` ma ~84 kB po usunięciu nieużywanych reguł).
- Testy: witryna 50/50, panel 102/102; buildy OK; sprawdzone w przeglądarce (1440 i 390 px, bez poziomego przewijania i błędów JS): wysyłka formularza (202), wyszukiwanie FAQ, menu, blog — w witrynie i w panelu.

## Logowanie i rejestracja na czarno wg projektów „bez headera” (2026-12-08)

- `auth-layout.ts`: czarne tło, wyśrodkowana kolumna 400 px, logo Sklepo zamiast nagłówka, stopka „© rok Sklepo · Pomoc · Kontakt”. Pola ciemne (#101010), przycisk główny jako biała pigułka, Google jako obrysowana pigułka z separatorem „lub”. Ten sam układ dotyczy też odzyskiwania hasła, weryfikacji e-mail i MFA.
- `login.page.ts`, `register.page.ts`: teksty i układ wg projektu. Logika bez zmian (API logowania, MFA, kody błędów OAuth, ponowna wysyłka weryfikacji, miernik siły hasła).
- Świadome odstępstwa od projektu:
  - rejestracja zostaje przy polach Imię/Nazwisko, bo wymaga ich API (nazwę sklepu ustawia kreator po zalogowaniu);
  - „Nie pamiętasz hasła?” prowadzi do prawdziwej strony `/przypomnij-haslo`;
  - zgoda nie linkuje do regulaminu ani polityki prywatności, bo platforma nie ma jeszcze takich stron;
  - przycisk Google pokazuje się tylko wtedy, gdy dostawca jest skonfigurowany.
- Testy: panel 102/102, `ng build merchant-dashboard` OK. Sprawdzone zrzuty przy szerokości 1440 i 390 px.

## Kwadratowe ikony w sekcji „Integracje” i wolniejsze przesuwanie (2026-12-08)

- Ścianę logotypów na stronie głównej tworzy teraz 26 kwadratowych ikon w stylu aplikacji: kolor marki jako tło, znak marki na środku. Ikona wypełnia cały kafelek. Pliki są w `libs/landing/assets/integrations/*.webp` (160×160 px, razem ok. 108 kB).
- Źródła ikon: glify z pakietu npm `simple-icons` 13.21.0 (Stripe, DPD, Apple Pay, Facebook, Instagram, Allegro) oraz logotypy pobrane wcześniej do `assets/brands`. Usunięte: małe wycinki z projektu (`assets/v18/brands`) i białe „chipy”.
- Dodane: Visa i Mastercard (karty obsługują podłączeni operatorzy płatności).
- Każdy z 4 rzędów ma własną kolejność ikon, więc rzędy się nie powtarzają.
- Przesuwanie jest ok. 2,4 raza wolniejsze: rzędy 110–132 s zamiast 46–55 s, pasek haseł 60 s zamiast 35 s. Przy ustawieniu „ogranicz ruch” animacja jest nadal wyłączona.
- Testy: storefront 50/50, panel 102/102, oba buildy OK. Sprawdzone zrzuty przy szerokości 1440 i 390 px, wszystkie ikony się ładują.

## Logowanie z witryny: sprawdzenie zgłoszenia (2026-12-09)

- Zgłoszenie: „Zaloguj się” nie prowadzi do widoku logowania. Po restarcie środowiska nie działały baza, backend, panel ani serwer witryny. Po ich ponownym uruchomieniu wszystko działa.
- Sprawdzone przeglądarką (Playwright), przy szerokości 1440 i 390 px:
  - link „Zaloguj się” na stronach `/`, `/cennik`, `/blog`, `/faq`, `/kontakt` i `/szablony`, zarówno w witrynie (SSR), jak i w panelu, otwiera `/logowanie`;
  - pełna ścieżka działa: rejestracja, mail w Mailpit, potwierdzenie adresu, logowanie, kreator „Nowy sklep”.
- Zmiana: zalogowany użytkownik, który wejdzie na `/logowanie` lub `/rejestracja`, trafia od razu na `/start`. Wcześniej szedł przez `/`, skąd był przekierowywany dalej. Strażnik `guestOnly(home)` w `api-client`; panel administratora dalej przekierowuje na `/`.
- Testy: panel 102/102, build panelu administratora OK.

## Strona „Szablony sklepu” na czarno wg projektu „sklepo szablony” (2026-12-09)

- `/szablony` (witryna i panel):
  - ścieżka okruszków, nagłówek „Szablony sklepów.”;
  - wyszukiwarka, sortowanie (Polecane, A–Z, Z–A);
  - filtry w lewej kolumnie: Branża (4 grupy z `TEMPLATE_FILTERS`) i Styl, z liczbą szablonów przy każdej opcji;
  - siatka kart: zrzut strony, nazwa, „Demo”, branże i styl, opis, „Zobacz demo ↗” i „Wybierz szablon”;
  - pełnoekranowy podgląd demo w oknie dialogowym z przełącznikiem komputer/telefon.
- W katalogu są tylko 4 prawdziwe szablony (Bawiloo, Lullora, Nordivo, Velmira). Przykładowych szablonów z projektu (Forma, Nord, Aura, District, Atelier, Signal) nie dodałem, bo nie istnieją.
- Style to krótki opis wyglądu, dopisany do `TEMPLATE_DETAILS`: Radosny, Delikatny, Minimalistyczny, Elegancki.
- `?branza=…` nadal działa: zaznacza filtr już w HTML z serwera.
- Bez JavaScriptu „Zobacz demo” otwiera sklep demo w nowej karcie.
- Usunięte z tej strony: sekcja pytań i końcowe CTA (ich miejsce zajmuje stopka z CTA, jak w projekcie). Stare style katalogu wycięte z CSS (`landing.css` ma ok. 87 kB, poniżej budżetu 88 kB).
- Logika jest wspólna dla witryny i panelu: czyste `filterTemplates()` plus `startTemplates(root)` w panelu; ten sam kod jest powtórzony w `landing.js` dla witryny.
- Serwer witryny:
  - strona platformy może osadzać host demo (`frame-src`);
  - odpowiedzi `?szablon=` dopuszczają osadzanie przez stronę platformy (`frame-ancestors`);
  - pliki demo (`/_shop`, `/_t`, zdjęcia przykładowe, fonty) nie wymagają już ciasteczka wybranego szablonu, bo w ramce przeglądarka może go nie wysłać;
  - „Zamknij” na pasku demo ma `target="_top"`.
- Jeśli CSP strony zablokuje ramkę (np. produkcyjny CSP panelu w `docker/nginx/spa.conf` ma tylko `frame-src https://challenges.cloudflare.com`), podgląd zamyka się i demo otwiera się w nowej karcie.
- Testy: storefront 50/50, panel 102/102, oba buildy OK. Sprawdzone w przeglądarce przy szerokości 1440 i 390 px: wyszukiwanie, filtry, stan pusty, „Wyczyść”, sortowanie, podgląd z demo (style i skrypty ładują się w ramce), widok telefonu, zamykanie.

## Szablony: dopracowane pole wyszukiwania, sortowanie i checkboxy (2026-12-09)

- Wyszukiwarka:
  - zaokrąglone pole na ciemnym tle;
  - delikatna ramka, jaśniejsza po najechaniu;
  - pierścień fokusu na całym polu (bez prostokątnej ramki wokół samego tekstu);
  - własny przycisk czyszczenia (×).
- Sortowanie: lista w tym samym stylu pigułki, z własną strzałką i ciemnymi opcjami.
- Filtry:
  - własne checkboxy: zaokrąglone kwadraty; zaznaczony jest biały z czarnym ptaszkiem, ma stan po najechaniu i fokus z klawiatury;
  - liczby przy opcjach w małych „plakietkach”, jaśniejszych przy zaznaczonej opcji.
- Na telefonie wyszukiwarka zajmuje całą szerokość, a sortowanie jest pod nią, po prawej.
- CSS: skrypt `dedupe_css.py` usunął 44 reguły z wcześniejszych wersji projektu, całkowicie nadpisane przez późniejsze reguły z tym samym selektorem w tym samym kontekście. Zrzuty stron `/`, `/cennik`, `/faq`, `/blog` i `/kontakt` przy szerokości 1440 i 390 px przed zmianą i po niej są identyczne piksel w piksel. `landing.css`: 89,8 → 86,5 kB (budżet 88 kB, bez ostrzeżeń).
- Testy: storefront 50/50, panel 102/102, buildy OK.

## Strona główna: sekcja „Prościej z założenia” czytelna na komputerze (2026-12-09)

- Problem: cztery bardzo duże liczby (do 140 px) w jednej kolumnie, z dużymi odstępami. Sekcja miała ok. 1235 px wysokości przy szerokości 1440 px, a nagłówek po lewej szybko znikał z ekranu.
- Zmiana:
  - liczby w siatce 2×2, rozmiar do 100 px;
  - opisy jaśniejsze (#b8b8b8) i większe (16 px);
  - nagłówek po lewej przyklejony podczas przewijania.

  Sekcja ma teraz ok. 628 px. Telefon (≤700 px) bez zmian: jedna kolumna.
- Sprawdzone zrzutami przy szerokości 1440, 1024 i 390 px. Testy storefront 50/50, buildy OK.

## Kontakt: dopracowana lista „Temat”, pola i zgoda (2026-12-09)

- Lista „Temat” na `/kontakt`: bez systemowego wyglądu (`appearance:none`), własna strzałka, ciemne opcje (`color-scheme:dark`), stan hover i miękki pierścień fokusu – spójnie z sortowaniem na `/szablony`.
- Pola tekstowe i textarea: płynne przejście ramki, hover i ten sam pierścień fokusu.
- Checkbox zgody: ten sam własny checkbox co filtry na `/szablony` (18 px, zaokrąglony, biały po zaznaczeniu z czarnym „ptaszkiem”), reguły współdzielone, bez nowych bajtów CSS ponad potrzebę (`landing.css` 87,8 kB < budżet 88 kB).
- Sprawdzone: zrzuty 1440/390 px, zaznaczanie zgody kliknięciem w etykietę; `ng build storefront`, `ng build merchant-dashboard` bez ostrzeżeń, `ng test storefront` 50/50.

## Strona główna: pasek „Marki, które sprzedają ze Sklepo” zamiast listy funkcji (2026-12-09)

- Sekcja „Jeden ekosystem. Wiele możliwości.” (przesuwające się nazwy funkcji) zastąpiona przesuwającym się paskiem logo marek z podpisem „Marki, które sprzedają ze Sklepo”. Pauza po najechaniu, logo rozjaśnia się po najechaniu, mniejsze na telefonie.
- 12 logo w `libs/landing/assets/klienci/*.svg` (białe, wektorowe, z krojów z licencją OFL zamienionych na krzywe – bez dociągania fontów). Lista w `CUSTOMER_BRANDS` (`libs/landing/src/index.ts`), nazwy także w ukrytej liście dla czytników ekranu.
- **Uwaga – do zrobienia przed publicznym startem:** to na razie wymyślone marki (na prośbę właściciela, jako zastępstwo na czas budowy). Pokazywanie ich jako klientów na publicznej stronie byłoby wprowadzaniem w błąd – trzeba je podmienić na prawdziwych klientów (za ich zgodą na użycie logo) albo usunąć sekcję.
- CSS: usunięte nieużywane reguły starego paska z nazwami; `landing.css` 87,9 kB (< 88 kB).
- Sprawdzone: zrzuty 1440/390 px; `ng test storefront` 50/50 (nowa asercja: każde logo istnieje i jest w pasku), `ng test merchant-dashboard` 102/102, buildy bez ostrzeżeń.

## Strona główna i cennik: animacje przy przewijaniu (2026-12-09)

- Bloki pod pierwszym ekranem (nagłówki sekcji, karty usług, statystyki, integracje, tabela porównania, plany, stopka) wjeżdżają z dołu z rozmyciem, kolejno, z małym opóźnieniem. Ukrywane są tylko elementy jeszcze niewidoczne, więc nic na ekranie nie mruga.
- Zdanie „Budowanie biznesu nie musi być skomplikowane…” rozświetla się słowo po słowie w miarę przewijania.
- Liczby w „Mniej narzędzi. Więcej możliwości.” liczą się od zera przy pierwszym pokazaniu, z zachowaniem formatu (01, 24/7, 360°); „0” zostaje bez animacji.
- Zdjęcia w „Twój sklep. Twoja marka.” i „Cały biznes w jednym panelu.” lekko przesuwają się w kadrze (paralaksa).
- Bez skryptu albo przy ustawieniu „ogranicz ruch” (`prefers-reduced-motion`) strona jest statyczna i w pełni widoczna. Zero nowych bajtów CSS (Web Animations API + style w linii), `landing.css` bez zmian.
- Wspólna logika: `startReveal` (wywoływane z `startMotion`, panel) i ta sama w `landing.js` (witryna SSR); `REVEAL_SELECTOR` i `countParts` w `@shopivo/landing`.
- Sprawdzone: Playwright na `/` i `/cennik` (1440 i 390 px) i w panelu (shadow root): po przewinięciu nic nie zostaje ukryte, liczby kończą na prawdziwych wartościach, brak błędów w konsoli. `ng test storefront` 51/51 (nowy test), `ng test merchant-dashboard` 102/102, buildy bez ostrzeżeń.

## Nagłówek: mega menu wg projektu „sklepo v32” (2026-12-09)

- „Sklep internetowy” i „Możliwości” w nagłówku czarnych stron otwierają pełnoszerokie menu pod nagłówkiem (wjazd z góry, przyciemnienie strony):
  - **Sklep internetowy:** trzy karty ze zdjęciami (Zacznij sprzedawać → rejestracja, Przenieś swój biznes → cennik, Twój sklep. Twój styl. → szablony) i boks „W jednej platformie” (Płatności online, Prezentacja produktów).
  - **Możliwości:** sześć grup z ikonami, boks „Najnowsze aktualizacje” z banerem i pasek „Rozwijaj swój biznes” (Integracje, Cennik, Wypróbuj za darmo / Załóż sklep).
- Treść zgodna z prawdą, zmieniona względem projektu: „Domeny” → „Strony i blog sklepu” (własna domena jeszcze w przygotowaniu), „Automatyzacje” → „Faktury” (Fakturownia), „E-mail marketing” → „Newsletter”, „Analityka sprzedaży” → „Wyniki sprzedaży”, „Najczęstsze pytania” → „Centrum pomocy”. Aktualności to prawdziwe zmiany (kody rabatowe i promocje czasowe, feedy Google/Ceneo/Meta, BaseLinker i Fakturownia). Baner zamiast „Nowe szablony z kolekcją wiosna–lato” (takiej kolekcji nie ma) mówi „N szablonów z podglądem na żywo” – liczba z listy szablonów, napis w HTML na grafice bez tekstu (wycięty fragment z laptopem).
- Działanie: myszą otwiera się po najechaniu (90 ms) i zamyka po zjechaniu (180 ms); kliknięcie przypina menu; Escape, kliknięcie obok i wybór linku zamykają. Bez skryptu działa jak `<details>` (klik). Na ekranach < 1200 px w menu „Menu” są dwie rozwijane grupy (+/−). `prefers-reduced-motion` wyłącza animacje.
- Grafiki w `libs/landing/assets/mega/*.webp` (z pliku projektu, 640 px, razem ~127 kB, ładowane leniwie).
- Style w nowym pliku `libs/landing/src/landing-nav.css` (5,8 kB) – osobno, bo `landing.css` jest przy limicie 88 kB na arkusz. Panel: `styleUrls` z oboma plikami; witryna SSR: drugi `<link>`, plik kopiowany przez `landing*.css` w `angular.json`, wersja w adresie liczona z obu plików. Usunięte nieużywane style starych rozwijanych list (`landing.css` 87,6 kB).
- Sprawdzone: Playwright 1440 px (najechanie, zjechanie, przypięcie kliknięciem, Escape, po przewinięciu strony), iPhone 13 (menu mobilne), panel (shadow root); bez błędów w konsoli. `ng test storefront` 51/51 (test nagłówka: grafiki istnieją, linki tylko do istniejących stron, brak nieprawdziwych pozycji), `ng test merchant-dashboard` 102/102, buildy bez ostrzeżeń budżetu.

## Mega menu: baner „Nowość” nie rozjeżdża się na węższych ekranach (2026-12-09)

- Baner w „Możliwości → Najnowsze aktualizacje” miał stałe proporcje (4,06:1), więc przy szerokościach ~1200–1400 px napis „4 szablony z podglądem na żywo” wychodził poza baner i nachodził na grafikę laptopa. Teraz baner rośnie z tekstem (min. 72 px), tekst zajmuje lewą część (53%), a grafika prawą (55%, wtopiona maską), z cieniem pod napisem.
- Sprawdzone: 1210, 1366, 1440 i 1920 px – wszystkie elementy banera mieszczą się w nim; pozycje elementów nagłówka przed i po rozwinięciu menu identyczne. `ng test storefront` 51/51, build panelu bez ostrzeżeń.

## Strona główna wg projektu „sklepo v35”, niebieska paleta i logo-kafelek (2026-12-09)

- **Nowe sekcje (v35):**
  - „Każdy biznes ma swój początek.” (`#rozwoj`, po pasku marek): duża karta ze zdjęciem „Otwórz swój pierwszy sklep.” → rejestracja; „Rozwijaj sprzedaż.” → porównanie planów; „Zmień platformę.” → formularz kontaktu z tematem „Migracja sklepu”. Etykiety bez wymyślonych nazw planów z projektu („Sklepo Start”, „Grow & Scale”) – „Nowy sklep”, „Rozwój sprzedaży”, „Migracja sklepu”.
  - „Wsparcie na każdym etapie sprzedaży.” (`#wsparcie`, po integracjach): Centrum pomocy (/faq), Kontakt (/kontakt), Blog (/blog) i trzy krótkie hasła.
- **Usunięta sekcja** „Od pierwszego produktu do kolejnego etapu wzrostu…” (dwie karty ze zdjęciami) razem z jej grafikami i paralaksą zdjęć w skrypcie; animacje wejścia obejmują nowe sekcje.
- **Paleta (na prośbę właściciela):** tło #050505, karty #141414, kolor marki #2E59AE, akcenty/ikony #548AE3, przyciski i nagłówki #FFFFFF, teksty drugorzędne #A3A3A3. Wszystkie fiolety i róże na czarnych stronach (`landing*.css`) przesunięte na niebieski z zachowaniem jasności; akcenty mega menu, etykiety, punktory, plakietka „Nowość” i notki w „Wsparciu” wprost w kolorach palety. Grafiki menu (baner z laptopem, przycisk na grafice produktu) przekolorowane z fioletu na niebieski. Sprawdzone: na /, /cennik, /szablony, /kontakt, /blog, /faq nie ma już żadnego fioletowego koloru w obliczonych stylach.
- **Logo:** z powrotem jeden zaokrąglony, lekko obrócony kafelek (jak przed „dwoma kwadratami”), teraz niebieski (#7FA9F0 → #548AE3 → #2E59AE) z delikatnym połyskiem; kropka w „sklepo.” #548AE3. Podmienione w witrynie (`--mark`), panelu i adminie (`LogoComponent`), favicony SVG/ICO, apple-touch i ikony PWA (192/512) obu aplikacji; gradient napisu w kreatorze sklepu w panelu też niebieski.
- Style nowych sekcji w `landing-sections.css` (5 kB, osobny arkusz jak `landing-nav.css`); `landing.css` po wyczyszczeniu 86 kB.
- Sprawdzone: zrzuty 1440/390 px, panel (logowanie), brak błędów w konsoli. `ng test storefront` 51/51 (nowe asercje: sekcje `#rozwoj`/`#wsparcie`, link migracji, brak usuniętej sekcji i nazw planów z projektu), `ng test merchant-dashboard` 102/102, buildy panelu, admina i witryny bez ostrzeżeń.

## Logo: kafelek w kilku odcieniach niebieskiego (2026-12-09)

- Znak Sklepo jak w poprzedniej (kolorowej) wersji ma kilka odcieni, teraz z niebieskiej palety: granat (#14265C/#1B3478) w lewym dolnym rogu, kolor marki #2E59AE w środku, błękit #5FD0FF w prawym górnym, jasny #9CC2FF w lewym górnym i #548AE3 przy prawym dolnym (gradient liniowy + cztery miękkie gradienty radialne, ten sam kształt: zaokrąglony, lekko obrócony kafelek).
- Podmienione w witrynie (`--mark`), panelu i adminie (`LogoComponent`), favicony SVG/ICO, apple-touch i ikony PWA obu aplikacji.
- Sprawdzone: zrzuty nagłówka witryny i strony logowania panelu; `ng test storefront` 51/51, buildy witryny, panelu i admina bez ostrzeżeń.

## Logo „D · indygo” i sprawdzenie stylów nagłówka (2026-12-09)

- Właściciel wybrał wariant D z pięciu propozycji: ten sam stożkowy kafelek co w kolorowym logu sprzed zmiany na „dwa kwadraty” (`conic-gradient`, zaokrąglenie 34/40/36/30 %, obrót −8°), tylko w odcieniach niebieskiego: #1E1B8F → #3B5BDB → #4DABF7 → #2E59AE → #5B6CFF → #A5C8FF.
- Witryna (`--mark` i `.mark` w `landing.css`, który zmalał do 85 kB) i `LogoComponent` (panel, admin) rysują kafelek w CSS; favicony SVG (osadzony PNG), ICO, apple-touch i ikony PWA 192/512 obu aplikacji wyrenderowane z tego samego kafelka.
- Zgłoszenie „header i nowe sekcje bez stylów”: na świeżo zbudowanych serwerach (panel 4200, witryna SSR 4000) mega menu i sekcje `#rozwoj`/`#wsparcie` mają style (sprawdzone obliczone style i zrzuty). Ich CSS jest w nowych plikach `landing-nav.css` i `landing-sections.css`, więc wymagany jest restart `ng serve` / przebudowa witryny i odświeżenie bez cache.
- Sprawdzone: `ng test storefront` 51/51, `ng test merchant-dashboard` 102/102, buildy witryny, panelu i admina bez ostrzeżeń, zrzuty nagłówka witryny i panelu.

## Panel: niebieskie akcenty zamiast fioletu, przycisk po potwierdzeniu e-maila (2026-12-09)

- „Zaloguj się” po potwierdzeniu adresu e-mail i po ustawieniu nowego hasła stał mały przy lewej krawędzi (brak klasy przycisku głównego). Teraz ma `sv-auth-primary`: biały, na całą szerokość kolumny, tekst wyśrodkowany.
- Ostatnie fiolety i róże w panelu zamienione na niebieską paletę logo: poświata w nawigacji sklepu, akcenty i obramowania na stronie Przegląd (kolor `primary`, pasek postępu konfiguracji, fokus), przesuwany gradient przycisków po najechaniu (Przegląd, „Podgląd” przy publikacji), akcent tworzenia sklepu i wyboru sklepu (wcześniej #8B2CF5) → #2E59AE / #24478C / #548AE3.
- Sprawdzone: skan obliczonych stylów wszystkich widoków z nawigacji panelu oraz /sklepy, /nowy-sklep, /ustawienia nie znajduje żadnego fioletowego koloru (kolory w danych — nazwy kolorów wariantów, grafiki okazji promocji — bez zmian). `ng test merchant-dashboard` 102/102, build panelu bez ostrzeżeń.

## Edytor wyglądu sklepu: dopracowany, spójny wygląd (2026-12-09)

- **Górny pasek** w trzech strefach: „Wyjdź”, nazwa szablonu i stan zapisu jako kropka z opisem (szkic zapisany / opublikowany / zapisywanie / błąd); pośrodku wybór edytowanej strony; po prawej cofnij/ponów, widok urządzenia, historia publikacji (ikona), nowy link „Podgląd” (szkic w nowej karcie bez nakładki edycji, ten sam token podglądu) i „Opublikuj” w kolorze marki #2E59AE zamiast zielonego.
- **Lista sekcji:** karta „Kolory szablonu” z próbkami, grupy z liczbą sekcji, zaznaczenie w błękicie z paskiem przy krawędzi, uchwyt do przeciągania i „ukryj” po najechaniu, czytelniejsze elementy sekcji, wyraźny przycisk „Dodaj sekcję”.
- **Podgląd:** tło w delikatną kropkę, ramka z cieniem, pod spodem plakietka „Komputer · 1280 px · 63%” (wczytywanie ze wskaźnikiem). Nakładka edycji w sklepie (`editor.js`) w kolorach marki: sekcja niebieska, element turkusowy, pływający pasek narzędzi z separatorem.
- **Panel ustawień:** przypięty nagłówek z nazwą, pasek działań pod nim, najpierw ustawienia sekcji, a „Pokazuj od–do” i „Kolory tej sekcji” jako rozwijane wiersze na dole (ze statusem); linki i przyciski zdjęć w błękicie zamiast zielonego; stan bez zaznaczenia z ikoną, wskazówkami i skrótami klawiszowymi.
- **Esc** zamyka panel kolorów albo odznacza sekcję (gdy nie jest otwarte okno).
- Na ekranach do 1365 px węższe kolumny boczne, więc podgląd jest większy.
- Sprawdzone zrzutami (1440 i 1280 px, zaznaczona sekcja, harmonogram, kolory, widok telefonu, Esc). `ng test merchant-dashboard` 102/102, `ng test storefront` 51/51, buildy panelu i witryny bez ostrzeżeń.

## Przegląd sklepu: spokojniejszy, „narzędziowy” wygląd (2026-12-09)

- Usunięte ozdobniki, przez które strona wyglądała szablonowo: pastelowe kolorowe ikonki w kartach wskaźników i w „Do zrobienia”, wielkie powitanie z podpisem „Oto podsumowanie…”, podpisy oczywistych sekcji, ilustracje w pustych stanach, gradient przesuwający się po przyciskach, kolorowa poświata na dole menu sklepu, gradientowa ramka „Podgląd”, kafelek z ikoną globu przy stanie sklepu.
- Nagłówek: data nad powitaniem (24 px), „Dodaj produkt” mniejszy. Stan sklepu: jeden wiersz z kropką (zielona = otwarty, bursztynowa = szkic), adresem i małymi przyciskami.
- Wskaźniki w jednym pasku podzielonym liniami; wybrany wskaźnik ma niebieski pasek u góry; zmiana procentowa jako kolorowy tekst ze strzałką (↑/↓) zamiast pigułki.
- Wykres: `sv-line-chart` ma tryb `kind="bar"` — przy danych dzień po dniu słupki (bieżący okres niebieski #2E59AE, poprzedni jako szerszy jasny słupek za nim) zamiast wygładzonej linii, która przy dniach bez sprzedaży robiła „szpilki”. Panel administratora dalej używa linii.
- Karty: zaokrąglenie 12 px, bez cienia, nagłówki 14,5 px; „Do zrobienia” z szarą ikoną i liczbą (bursztynową przy zwrotach i braku stanu); paski udziałów, bestsellerów i klientów w błękicie marki; linki „Wszystkie/Magazyn” niebieskie; statusy zamówień bez fioletu (Nowe — bursztynowe, W realizacji — niebieskie, Wysłane — szare).
- Sprawdzone zrzutami (1440 px ze sprzedażą i bez, 390 px). `ng test merchant-dashboard` 102/102, buildy panelu i admina bez ostrzeżeń.
