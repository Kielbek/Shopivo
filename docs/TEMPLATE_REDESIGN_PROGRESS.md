# Redesign sklepów

Baza 0a6d35c. W katalogu roboczym nie było niedokończonych zmian. Commit eeb7a776a8cad9a5c03497febb16bfcfa6515536 z codex/szablony-menu-newsletter-eeb7a7 włączony przez cherry-pick 50a8e58. Kolejność jest obowiązująca. Puste pole oznacza, że etap wymaga dalszej pracy, w tym weryfikacji.

| Etap | AutoMoto | District | Velmira | Nordivo | Lullora | Bawiloo |
|---|---|---|---|---|---|---|
| Kierunek i grafiki | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| index, nawigacja, wyszukiwarka, kolekcje, korzyści, promocje, opinie, blog, FAQ, newsletter, stopka | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| catalog, podkategorie, filtry, sortowanie, paginacja, brak wyników | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| product, galeria, zoom, warianty, Omnibus, dostawa, opinie, rekomendacje, premiery, powiadomienia | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| cart, favorites, panele boczne, puste stany, ilości, kupony, karty, darmowa dostawa | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| checkout, adresy, faktura, wysyłka, odbiór, płatność, order, statusy | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| auth, rejestracja, potwierdzenie, reset, nowe hasło, Google | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| account, profil, hasło, adresy, historia, account_order, zwroty, reklamacje, opinie, punkty | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| blog, kategorie, wpis, faq, kontakt, o nas, page, prawo, newsletter, review, not_found | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Stany puste, błędy, długie nazwy, dużo danych, klawiatura i dotyk | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Studio, szkic i publikacja, menu, SEO, waluty, języki, wyłączone funkcje | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Testy UI, pełny zakup, frontend, backend, zrzuty przed i po | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Commit ukończonego szablonu | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |

Szerokości dla każdego widoku w px: 1920, 1536, 1440, 1366, 1280, 1024, 820, 768, 430, 390, 375, 360, 320. Test samego renderowania nie zamyka testów interakcji.

## AutoMoto

Przejrzano publiczne karty Prestige, Impact, Dawn, Pipeline, Warehouse i Impulse, strony AUTODOC PL i FCP Euro. Kierunek: szybkie dotarcie do części przez wyszukiwarkę i kategorie, wyraźne ceny oraz autorska fotografia warsztatu. Nie obiecujemy dopasowania do VIN bez danych katalogowych.

### Pierwszy przegląd

- [x] Sprawdzono gałęzie i lokalne zmiany, włączono wcześniejsze menu i ilustracje.
- [x] Zapisano punkt odniesienia w /workspace/AutoMoto/przed (30 adresów, wszystkie 13 szerokości, 120 pełnych PNG przy 1440, 820, 390 i 320 px). Użyto rzeczywistego routera Express i Liquid z lokalnymi odpowiedziami testowymi. Adresy bez tokenu testują stan brakującego linku.
- [x] Dodano zdjęcie warsztatowe WebP 640, 960 i 1536 px, edycję zdjęcia, opisu i przycisku w Studio oraz własne logo nagłówka. Zachowano identyfikator district dla zapisanych dokumentów AutoMoto.
- [x] Poprawiono zgodność konstruktora PublicCategory dla danych demo po eeb7a77. Kategorie bez produktów są oznaczane również w danych przykładowych.
- [ ] Sprawdzić nowy układ na produkcyjnym dokumencie sklepu, w szczególności zakładki kolekcji, brak zdjęć i menu.
- [ ] Zweryfikować operacje na danych w lokalnym stosie. Nie zaliczać testów na atrapach jako zakupów.

### Etap roboczy AutoMoto 1.2

- [x] 46694f8 — zgodność danych demo, test ustawień menu i obsługa qrcode w audycie.
- [x] abfc537 — projekt AutoMoto, zdjęcie warsztatu WebP w trzech rozmiarach, opcje Studio, nawigacja, kolekcje, katalog, galeria, wybór wariantów, mobilny przycisk zakupu i style podstron. To etap prac, nie akceptacja motywu.
- [x] Storefront Angular 155/155 po wydłużeniu limitu do 60 s w lokalnej konfiguracji Vitest, jeden worker. Testy runtime 2/2. Audyt npm run template:check.
- [x] Backend uruchomiony na JDK 21. W przebiegu Maven 90 testów przeszło, 1 pominięto, 1 miał nieaktualne oczekiwanie dla menu. Po poprawce cały TemplatePackagesTest przeszedł 4/4. Pozostałe klasy nie były ponownie uruchamiane.
- [x] Chromium z testowym API i rzeczywistym silnikiem Liquid — menu mobilne, wyszukiwanie, kolekcje, rozwijane Więcej, filtry i sortowanie, galeria, powiększenie, warianty, przypięty przycisk, FAQ i walidacja logowania.
- [ ] Sprawdzić pozostałe interakcje, zwłaszcza odbiór w punkcie, płatności, formularze z otwartą klawiaturą, warianty konta i obsługę błędów.
- [x] Lokalny zakup w Chromium przez opublikowany sklep, API Spring, PostgreSQL, Redis i Mailpit. Produkt za 59,90 zł, koszyk, kurier, przelew tradycyjny, zamówienie 1001 za 74,90 zł, dwa e-maile, widok sprzedawcy i stan magazynowy 10 → 9. To test przelewu tradycyjnego, bez zewnętrznego operatora.
- [x] Studio — zmiana tytułu banera w interfejsie, zapis szkicu, akceptacja publikacji i odczyt nowego tytułu przez klienta.
- [x] 06fff50 — utrwalony test Playwright automoto-studio.spec.ts przeszedł na lokalnym stosie. Klient widzi pierwotny tytuł po zapisaniu szkicu i nowy po publikacji.
- [x] Chromium, 34 trasy i stany × 13 szerokości. Sprawdzone szerokość dokumentu i wczytanie obrazów, pełne zrzuty 1440, 820, 390 i 320 px. Testowe API, bez potwierdzania zachowania operatorów płatności ani fizycznej klawiatury ekranowej.

| Grupa | Widoki w galerii AutoMoto |
|---|---|
| Sklep | Strona główna, katalog, kategoria, wyszukiwanie, brak wyników, produkt, niedostępny produkt |
| Zakupy | Koszyk, pusty koszyk, puste ulubione, checkout, brak danych zamówienia, status |
| Dostęp | Logowanie, rejestracja, reset, nowe hasło, potwierdzenie konta |
| Konto | Historia, szczegóły zamówienia, profil, adresy, zwroty, punkty, opinie |
| Treści | Kontakt, FAQ, o nas, regulamin, blog, artykuł, nieprawidłowy link newslettera, brak zaproszenia do opinii, 404 |

### AutoMoto — weryfikacja karty klienta i galerii

- [x] 3142ef8 — rejestr pierwszej serii kontroli.
- [x] 0bd9bec — karta w kolorach AutoMoto, saldo i postęp, wymiana na rabat, lista kodów i historia. Na telefonie QR nad saldem. Pasek dolny zasłaniał część QR przy 320 px, więc jest ukryty na widoku z kartą.
- [x] jsQR odczytał zgodny numer karty ze zrzutów SVG w Chromium przy 13 szerokościach, dla konta przed i po osiągnięciu progu nagrody (26/26). Bez fizycznego skanera.
- [x] Galeria robocza AutoMoto w katalogu /workspace obejmuje 44 widoki i stany, 172 zrzuty po zmianach, 136 przed oraz 5 dodatkowych z testu zakupu i Studio. Menu i filtry mobilne pokazano tylko na telefonach. Formularz opinii i potwierdzenia newslettera przetestowano z lokalnymi odpowiedziami API. Przykładowe dane nie są częścią szablonu.
- [ ] Dalsza praca przed zatwierdzeniem AutoMoto obejmuje m.in. pozostałe warianty zakupu i konta, fizyczny skan, zewnętrzne integracje, duży katalog, wersje językowe, waluty i komplet materiałów graficznych. Pozostałe pięć motywów oczekuje w kolejności z tabeli.

### AutoMoto — katalog, płatności i waluty

- [x] e101250, 343c8fb — 1253 produkty w testowym API, długie nazwy, sortowanie, zmiana stron i kategorii, zachowanie identyfikatora kampanii i ścieżki premier. Paginacja respektuje dotychczasowy limit 500 stron silnika.
- [x] 1f82a0f — licznik premiery, rabat, zgłoszenie powrotu produktu częściowo i całkowicie niedostępnego. Chromium 320 px wysłał prawidłowe identyfikatory wariantów. Test odpowiedzi API był symulowany.
- [x] 7fecb7b — wyszukiwanie i wybór punktu, ręczna zmiana kodu, faktura firmowa, karta podarunkowa z rabatem. Na danych testowych 69,98 zł − 7 zł + 11,99 zł − 20 zł = 54,97 zł. Sprawdzono szerokość checkoutu fizycznego i cyfrowego w 13 rozmiarach oraz złożenie zamówień z lokalną atrapą API.
- [x] 44a593c, cecc893 — filtry cenowe, zmiana PLN na EUR, języki angielski i niemiecki, poprawne wyświetlanie waluty bazowej nagród. Trzy warianty konta × 13 szerokości, 39/39 odczytów QR przez jsQR.
- [x] Storefront 155/155, runtime 2/2, audyt kontraktów i 6 scenariuszy Playwright. Galeria robocza /workspace/AutoMoto-widoki.zip zawiera 55 widoków i stanów, 216 zrzutów po zmianach, 136 przed i 5 z testu lokalnego stosu. W katalogu /workspace/AutoMoto/qa znajdują się skrypty i logi.
- [ ] Do dalszej weryfikacji pozostają m.in. kompletność tłumaczeń, konfiguracje sprzedawców, brakujące materiały graficzne, dotyk z klawiaturą ekranową, zewnętrzne płatności i odbiory oraz operacje zwrotu i reklamacji. AutoMoto w toku.

### AutoMoto — obsługa po zakupie, sekcje Studio i nawigacja

- [x] 190ab15 — włączono 11 commitów z gałęzi zdalnej do 8aca424 włącznie. Zachowano poprawki obsługi kodów jednorazowych.
- [x] bca0d18 — formularz zwrotu i reklamacji pokazuje miniatury i warianty. Klient otrzymuje komunikat o zbyt krótkim opisie wady, braku pozycji lub błędnym numerze rachunku przed wysłaniem formularza. Test Playwright sprawdził wybór wariantu B, treść wysłaną do testowego API i fokus po potwierdzeniu. Pełne zrzuty zwrotu, walidacji, potwierdzenia i historii.
- [x] 6155929 — widoki o-nas i o-marce z konfigurowalnym zdjęciem, opisem i przyciskiem, nowa fotografia WebP w rozmiarach 640, 960 i 1536 px. Osobno sprawdzono regulamin. Zmienione domyślne treści opcjonalnych sekcji bez migracji zapisanych danych.
- [x] 905a680 — długi szyld i 37 niepustych kategorii głównych. Na 13 szerokościach Chromium sprawdzono przewijanie do ostatniego linku i zamknięcie klawiszem Escape. Podkategoria widoczna w filtrach, pusta kategoria pominięta. Ukryte wyłączone konta, FAQ, blog i formularz powiadomień.
- [x] Galeria robocza zawiera teraz 60 widoków i stanów, 236 aktualnych zrzutów, 136 sprzed zmian oraz 5 dodatkowych z lokalnego zakupu i Studio. Archiwum ZIP sprawdzone pod kątem integralności.

### AutoMoto – zamknięcie etapu po scaleniu a4159f5
- [x] Chromium z dotykiem, logowanie, rejestracja i checkout przy 390 i 320 px. Po zmniejszeniu wysokości do 340 px pole e-mail pozostaje dostępne. To symulacja klawiatury.
- [x] Playwright 15/15, storefront 155/155, runtime 4/4, template:check, Maven 91 zaliczonych i jeden pominięty test S3. Dodatkowo 18/18 testów integracyjnych z PostgreSQL i Redis.
- ✓ oznacza realizację w zakresie opisanych testów lokalnych. Bez fizycznych urządzeń, produkcyjnych płatności i rzeczywistego logowania u zewnętrznych operatorów. Zrzuty w /workspace/AutoMoto-widoki.zip.

## District 2.7.0

- [x] Lokalny stan odniesienia z szablonu sprzed zmian. 34 widoki przed zmianami. Dane przykładowe wyłącznie w zewnętrznym środowisku testowym.
- [x] Zdjęcie kampanii w WebP 640, 960 i 1536 px. Ustawienia zdjęcia, opisu, hasła i linku w Studio. Trzy konfigurowalne listy produktów z pominięciem pustych grup, wpisy blogowe, FAQ i edycja znaku sklepu. Własne menu i menu panelu. Widoczne nazwy, ceny, dostępność, rekomendacje i Omnibus.
- [x] Dialog filtrów, sterowanie klawiaturą i dotykiem, fokus po zamknięciu, podkategorie w selektorze, powiększenie, zmiana zdjęć strzałkami i gestem. Test 37 kategorii, długiego szyldu i dostępu do ostatniego linku, wyłączonych kont, FAQ, bloga i powiadomień. Katalog 1253 pozycji, promocje, premiery, warianty, niedostępność, brak wyników.
- [x] Panele koszyka i ulubionych, puste listy, rabat, karta, odbiór, checkout, potwierdzenie i status. Konto, logowanie i pozostałe formularze, zwroty, reklamacja z walidacją i historią. Zrzuty kart punktowych z saldem, nagrodami i wersją EN/EUR. jsQR odczytał oczekiwaną treść w 39 z 39 prób. Sprawdzono zmianę języka i waluty w aktywnych filtrach.
- [x] Widoki treści, blog i artykuł, FAQ, kontakt, regulamin, o nas, potwierdzenie i wypis z newslettera, formularz opinii i 404. Usunięta przykładowa treść FAQ ze stron z treścią. Własne pytania z panelu pod /faq.
- [x] Chromium, 13 szerokości dla podstawowego zestawu 34 widoków. Galeria /workspace/District-widoki.zip zawiera 60 widoków i stanów, 240 pełnych zrzutów po zmianach, 136 przed i 5 z testów rzeczywistej aplikacji. Archiwum zweryfikowane. Dodatkowe stany nie mają kompletu zrzutów porównawczych.
- [x] Studio i zakup na lokalnym Spring, PostgreSQL, Redis i Mailpit. Zapis szkicu bez zmiany na żywo, publikacja kampanii, zamówienie z przelewem, potwierdzenia po obu stronach, magazyn 10 → 9. Playwright 3/3 oraz runtime 15/15, testy storefront 155/155, runtime Node 4/4 i kontrakt szablonów. Opis siatki zaktualizowany w rejestrze, panelu i na stronie platformy.
- Granice testów jak w AutoMoto. Wiele stanów wymuszono danymi testowymi lub odpowiedziami lokalnego API. Nie testowano zewnętrznych operatorów na żywo. Przewijanie gestem sprawdzone przy 390 px, klawiatura z ograniczoną wysokością przy 320 i 390 px.
- [x] Maven Tests run: 92, Failures: 0, Errors: 0, Skipped: 1

Commity zamykające pierwsze etapy to 742d95b (AutoMoto, dokumentacja po weryfikacji) i 8a24f52 (District). W obu nowych galeriach produktów District i Velmira ujednolicono wartości opcji w danych testowych. Ponowne sprawdzenie wyboru wariantu i ilości na 320, 390, 820 i 1440 px.

## Velmira 3.8.0
- [x] Sesja zdjęciowa w WebP 640, 960 i 1536 px. Nowe proporcje kampanii, typografia, dotykowa obsługa slajdów i galerii, spójne formularze, nagłówki, konto i płatność. Dynamiczne kategorie z katalogu, pomijanie pustych zakładek, edycja logo i zdjęcia O nas. Usunięte z nowej konfiguracji odnośniki do przykładowych produktów, kolekcji i stron. Ręczne sekcje nadal obsługiwane. Formularze dostępu bez ilustracji newslettera. Osobna ilustracja 404.
- [x] 34 podstawowe widoki, 13 szerokości. Dodatkowo rozbudowane menu, wyłączone funkcje, katalog 1253 pozycji, EN/DE i EUR z filtrem i sortowaniem, stany produktu i koszyka, kody, paczkomat, zamówienie, formularz opinii i potwierdzanie newslettera, reklamacje, zwroty, klawiatura i gesty. Aktywne filtry jako formularz na komputerze i panel modalny na telefonie. Dekodowanie QR 39/39, sprawdzone wyszukiwanie, FAQ, powiększenie, warianty i ilość.
- [x] Zakup lokalny z kontrolą e-maili i stanu magazynowego. W Studio osobno sprawdzono szkic i publikację nadtytułu kampanii. Playwright 15/15, storefront 155/155 po przywróceniu wartości domyślnych zmiennych CSS, runtime 4/4, kontrakt szablonów, Maven 91 zaliczonych, 1 pominięty.
- [x] /workspace/Velmira-widoki.zip zawiera 60 widoków i stanów, 237 zrzutów po zmianach, 136 przed i 5 z pełnej aplikacji. Menu i mobilne filtry tylko w szerokościach, na których występują. Sprawdzono integralność archiwum. Te same ograniczenia środowiska testowego co dla District.

Commit Velmira 9442ff8.

## Nordivo 2.1.0
- [x] Aranżacja salonu w 3 rozmiarach WebP. Ceny z produktów ustawiane przez Studio, bez domyślnych identyfikatorów i fikcyjnych statystyk. Sprawdzono rozmieszczenie dwóch cen, odnośnik produktu oraz zmianę kategorii na stronie głównej. Dziennik pobiera wpisy sklepu. Własne logo i edytowalne zdjęcie na stronie O nas.
- [x] Miniatury, powiększenie, klawiatura i gesty, warianty, ilość i zakup na telefonie. Filtry od dołu do 800 px i otwarte na większych ekranach. Skorygowano 404 przy 320 px oraz długie nazwy w katalogu, premierach i promocjach. Filtry i duży katalog ponownie sprawdzone przy 1253 pozycjach.
- [x] Koszyk z rabatem i paskiem progu dostawy. Checkout, płatność, potwierdzenia, konto, reklamacje, zwroty, adresy i historia. Karta klienta w graficie i miedzi, poprawnie odczytano 39/39 kodów QR. Wersje językowe EN i DE z EUR, ustawienia wyłączonych funkcji, 37 kategorii. Wyszukiwarka i pytania FAQ, treści, blog, formularze i puste listy.
- [x] Chromium 13 szerokości. 34 widoki bazowe, w tym 404. Galeria /workspace/Nordivo-widoki.zip obejmuje 61 widoków i stanów, 241 plików po zmianach, 136 przed oraz 5 z lokalnego zakupu i Studio. ZIP zweryfikowany. Zakres symulacji jak w District.
- [x] Frontend 155/155, kontrakt, zakup w środowisku testowym oraz zapisanie i opublikowanie zmiany w Studio. Po restarcie usług pierwszy test zakupu zastał niegotowe API, po uruchomieniu backendu pełny przebieg przeszedł pomyślnie.
- [x] Runtime 4/4 i 15/15, Maven 91 zaliczonych, 1 pominięty.

## Lullora 2.1.0

Commit Nordivo fe53205.

- [x] Jasna mięta, rodzinna fotografia w trzech rozmiarach WebP, edytowalny baner, kolekcje, poradnik z artykułami, kategorie, newsletter i stopka. Wersja mobilna z fotografią nad tekstem. Ukrywanie pustej kolekcji.
- [x] Menu z 37 kategoriami, wyłączone funkcje, katalog i szukanie, sortowanie, filtr mobilny, obsługa lupy, galerie z klawiaturą i dotykiem, warianty, niedostępność, premiera, promocja i duży katalog. Poprawiono przepełnienie przy 430 px w sekcji o marce i na wąskich ekranach w kontakcie.
- [x] Koszyk, próg wysyłki, ulubione, formularze i zakup, zamówienie, konto, reklamacje, opinie, zwroty, newsletter, blog, FAQ, strony tekstowe i 404. Zielona karta z przeszyciem i białym polem QR. Odczytano 39/39 kodów, w tym w wersji angielskiej.
- [x] Lokalny zakup przelewem z testami poczty i panelu, edycja i publikacja baneru oraz niezależny test izolacji szkicu w Studio. Runtime 4/4 i 15/15. Zakres symulacji jak w District.
- [x] 34 podstawowe widoki w 13 szerokościach, 60 widoków i stanów w /workspace/Lullora-widoki.zip, 236 zrzutów po zmianach, 136 przed, 5 z pełnej aplikacji. ZIP zweryfikowany. Kontrakt, Angular 155/155, Maven 91 zaliczonych, 1 pominięty.

## Bawiloo 2.1.0

Commit Lullora 9397582. Przed Bawiloo scalono zmiany z gałęzi zdalnej do dedd278, commit scalenia df31c96.

- [x] Baner z fotografią dzieci i zabawek, trzy rozmiary WebP, złoty kolor i fala, nagłówek z wyszukiwarką oraz rozwijane menu. Sekcje bez produktów są ukrywane. Nowy sklep nie wymaga kategorii o nazwie „pluszaki” w promocjach. Artykuły na stronie głównej mają osobny układ dla jednego wpisu.
- [x] Katalog, filtry mobilne i stacjonarne, sortowanie, podkategorie, długie nazwy, 37 kategorii, 1253 produkty w danych testowych, wyłączone funkcje. Galeria, zoom, dotyk, klawiatura, warianty i dostępność, przycisk zakupu widoczny po przewinięciu formularza. Konto, zamówienia, opinie, zwroty, reklamacje, kupony, dostawa do punktu, blog, FAQ, strony tekstowe, newsletter i błędy.
- [x] Złota karta z odrębnym polem na QR, saldo, historia i wymiana. Odczyt 39/39 kodów QR. Wersje językowe EN i DE z EUR, logowanie i checkout z ograniczoną wysokością ekranu.
- [x] Test zakupu przelewem i publikacji baneru na lokalnym stosie po scaleniu. Osobny test izolacji szkicu Studio. Po dodaniu artykułów uzupełniono atrapę API o format odpowiedzi /posts i dostosowano oczekiwania testu do nowego zdjęcia oraz domyślnej kolekcji. Angular 155/155, runtime 4/4 i kontrakt szablonów.
- [x] 34 podstawowe widoki w 13 szerokościach Chromium, pełne zrzuty na 1440, 820, 390 i 320 px tam, gdzie jest dany stan. Karuzela działa po dotknięciu strzałki oraz z klawiaturą przy wszystkich 13 szerokościach. Sprawdzono panele boczne, zmianę liczby produktów w formularzu produktu i mobilne menu. 15/15 scenariuszy Playwright, Maven 91 zaliczonych, 1 pominięty test S3.
- [x] Galeria /workspace/Bawiloo-widoki.zip zawiera 60 widoków i stanów, 237 zrzutów po zmianach, 136 przed i 5 z pełnej aplikacji. Sprawdzono integralność ZIP.

## Podsumowanie lokalnej weryfikacji

Bawiloo 129b020. Łącznie 361 pozycji w galeriach, 1427 zrzutów po zmianach, 816 przed i 30 z lokalnego zakupu oraz Studio. Indeks plików w środowisku roboczym jest w /workspace/Widoki-sklepow.md. Archiwa i fotografie testowe sklepów są poza repozytorium.

Znacznik w tabeli na początku dokumentu dotyczy zakresu lokalnego. Wcześniejsze wpisy stanowią dziennik etapów. W symulowanych stanach wykorzystywano testowe odpowiedzi API, a w testach zakupowych lokalne usługi, przelew i pocztę testową. Nie przeprowadzano transakcji produkcyjnych, zewnętrznego logowania Google ani prób na fizycznych urządzeniach. Testy rozmiarów i odczyt QR nie obejmują każdej kombinacji ustawień, tłumaczeń, klawiatur ani skanerów.

## Ilustracje pustych list

- [x] Sześć motywów SVG i osiem kontekstowych symboli. Koszyk, ulubione, brak wyników, zamówienia, adresy, opinie, zwroty, blog, checkout i dwa panele boczne.
- [x] 66 stanów na 13 szerokościach w Chromium na testowym API. Pusty checkout zweryfikowany osobno po usunięciu z danych testowych ciasteczka pełnego koszyka. 132 zrzuty w /workspace/Ilustracje-list.html oraz /workspace/Ilustracje-list.zip, sprawdzone ładowanie w galerii.
- [x] Testy obecności i braku ilustracji w panelach, Angular 155/155, runtime 4/4, kontrola kontraktu.

## Uniwersalne ilustracje i katalog odzieżowy

- [x] Sześć neutralnych motywów toreb i prezentów. Zmienione domyślne teksty wyszukiwarki, kategorii, nawigacji, koszyka, ulubionych, pomocy i stopek. Zachowano zapisane treści sprzedawców oraz edytowalne przykłady branżowe na stronach głównych.
- [x] Newsletter w Studio obsługuje domyślną kopertę, oryginalną ilustrację branżową, obraz ze sklepu lub brak grafiki. Regresja renderera dla wszystkich sześciu motywów.
- [x] Testowy katalog ubrań i 11 pustych stanów w każdym motywie, Chromium, 13 szerokości. 144 zrzuty w /workspace/Uniwersalne-motywy.html oraz /workspace/Uniwersalne-motywy.zip. Zweryfikowano ładowanie wszystkich obrazów. Angular 156/156, runtime 4/4 i kontrakt szablonów.

### Przywrócenie hero z 46694f8

- [x] Bawiloo 2.1.3, Velmira 3.8.3 i Nordivo 2.1.3. Przywrócono domyślne banery bez migracji zapisanych ustawień. Boczny baner Velmiry prowadzi do katalogu.
- [x] Lokalny storefront z danymi testowymi, 13 szerokości 320–1920 px bez przewijania poziomego, pełne zrzuty 320/390/820/1440, przełączanie trzech slajdów Velmiry. Kontrakt szablonów, runtime 4/4 i storefront 156/156.
- [ ] Ponowna publikacja przez Studio na istniejącym sklepie.

### District 2.7.3
- [x] Nagłówek i panele zakupowe bez przyciemniania strony. Sprawdzono otwieranie, pozycję i zamykanie klawiszem Escape na 13 szerokościach 320–1920 px, koszyk z produktem i puste ulubione. Pusty koszyk na 390 i 1280 px. Storefront 156/156, runtime 4/4.

### Volto 1.0.0 — elektronika

- [x] Nowy pakiet na bazie mechanizmów zakupowych AutoMoto. Odrębny baner, identyfikacja, zdjęcia, katalog demonstracyjny, rejestr i galeria z filtrem branżowym.
- [x] Start, katalog, produkt, koszyk, ulubione i checkout w lokalnym rendererze na danych testowych. 13 szerokości 320–1920 px, 18 pełnych zrzutów. Przełączanie kolekcji, wejście na produkt i panel koszyka na 390 i 1440 px.
- [x] Kontrakt, storefront 158/158, runtime 4/4, backend ThemeRegistryTest i TemplatePackagesTest 5/5.
- [ ] Publikacja w Studio i transakcja z płatnością na sklepie testowym.

### Fala Coffee 1.0.0

- [x] Osobny motyw palarni na bazie mechanizmów zakupowych Volto. Baner, menu, zdjęcia, osiem produktów demo, rejestr i galeria.
- [x] Lokalny renderer z testowym API. Start, katalog, produkt, pusty koszyk, ulubione i checkout na 13 szerokościach 320–1920 px. Dodatkowo pełny koszyk na trzech szerokościach. Sprawdzono menu, zakładki kolekcji, przejście na produkt i otwieranie panelu koszyka.
- [x] Storefront 160/160, runtime 4/4, backend ThemeRegistryTest i TemplatePackagesTest 5/5. Po korekcie odstępu logo sprawdzono 320, 360, 374, 375 i 390 px.
- [ ] Publikacja w Studio i rzeczywista płatność.

### Konto klienta we wszystkich ośmiu motywach

- [x] Wspólna nawigacja boczna, rozwijane menu mobilne, typografia motywów, lista i szczegóły zamówień, adresy, zwroty, opinie, ustawienia oraz punkty. Dodano tłumaczenia nowych napisów.
- [x] Lokalny storefront z testowym API. Siedem widoków na 13 szerokościach 320–1920 px na motyw, brak przewijania strony w poziomie. Sprawdzono otwieranie i zamykanie menu oraz formularza adresu. 112 pełnych zrzutów i 4 zrzuty porównawcze Fala Coffee.
- [x] Kontrakt motywów, storefront 160/160 i runtime 4/4.
- [ ] Zapis danych i zgłoszeń na rzeczywistym koncie klienta.

### Konto klienta — formularze i potwierdzenia po 876fa89

- [x] Osiem motywów. Osobne okna dodawania, edycji i usuwania adresu, edycji danych, zmiany hasła, usuwania konta i powiększania karty klienta. Na telefonie dłuższe formularze zajmują pełny ekran.
- [x] Chromium z testowym API. Powrót fokusu po zamknięciu, anulowanie, Escape i układ na telefonie, tablecie i komputerze. 160 zrzutów przy 390 i 1440 px.
- [x] Fala z symulowanymi odpowiedziami API. Błąd 422, zachowanie danych, ponowienie zapisu, edycja i usunięcie adresu, zapis profilu oraz zmiana hasła.
- [x] Kontrakt motywów, storefront 161/161, runtime 4/4.
- [ ] Rzeczywista sesja klienta z backendem i klawiatura ekranowa na fizycznym telefonie. Nie wykonywano trwałego usunięcia konta.

### Konto klienta — opinie, zwroty i reklamacje po 7b51daf

- [x] Osobne okna z kontekstem produktu lub zamówienia, wymagany opis wady tylko przy reklamacji, potwierdzenie przy właściwej pozycji.
- [x] Osiem motywów, Chromium na 13 szerokościach 320–1920 px, 80 zrzutów. Sprawdzono zamykanie klawiaturą, zmianę rodzaju zgłoszenia i zachowanie formularza po błędzie 422. Wysłanie opinii i reklamacji z ponowieniem na testowym API.
- [x] Kontrakt motywów, storefront 161/161, runtime 4/4. Testy renderowania obejmują dwa produkty do oceny i zamówienie z dostępną wyłącznie reklamacją.
- [ ] Weryfikacja z rzeczywistym backendem i dostarczeniem wiadomości e-mail.

### Karty produktów — wybór wariantów i opinie po 29fbd14

- [x] Osiem motywów. Jeden wybór kafelkami również dla wariantów bez zdefiniowanych osi. Powiązanie ceny, Omnibusa, SKU i dostępności. Licznik sztuk, przycisk zakupu i ulubione.
- [x] Ocena pod nazwą produktu, przejście do rozwijanych opinii także z linku #opinie. Szczegóły, opis i dostawa z danych sklepu.
- [x] Chromium z testowym API na 13 szerokościach 320–1920 px, 32 zrzuty pełnych stron. Sprawdzono zmianę ceny, niedostępny wariant, wybór bez osi, ulubione, ilość i dane wysyłane do koszyka. Odpowiedź koszyka była symulowana.
- [x] Kontrakt motywów, storefront 161/161 i runtime 4/4.

### Opinie z odpowiedzią i przegląd stanów pustych

- [x] Osiem motywów, lokalny renderer z testowymi danymi. Trzy oceny, odpowiedź sklepu i 32 zrzuty. Test szerokości sekcji i otwierania z odnośnika przy cenie.
- [x] Automatyczna kontrola 20 ścieżek na motyw przy 320, 390, 768 i 1440 px pod kątem przewijania i ramek. Nie obejmuje ręcznej oceny wszystkich stanów ani weryfikacji każdej strony za przekierowaniem. Zachowano motyw kuponu przy zastosowanym rabacie w Bawiloo.
- [x] Kontrakt motywów, 161 testów storefront i 4 runtime.

### Studio — niezależne sekcje strony głównej

- [x] AutoMoto, District, Fala i Volto. Oddzielne sekcje banera, kategorii, kolekcji i wpisów. Wspólny odczyt starych zapisów w Studio i rendererze. Gdy podział przekroczyłby 40 sekcji, pozostaje poprzedni układ.
- [x] Testy modelu edytora 5/5, storefront 161/161, kontrola kontraktu. Chromium z lokalnym testowym API dla czterech motywów. Sprawdzono domyślną stronę, dawne ustawienia, kolejność i ukrywanie banera. Osiem zrzutów.
- [ ] Publikacja na rzeczywistym koncie w Studio.

### Bąbel — nowy motyw napojów
- [x] Puszki WebP z przezroczystością na wspólnym malinowym tle. Cztery kolumny na komputerze i dwie na telefonie.

- [x] Żółty baner i malinowa kolekcja jako odrębne sekcje Studio. Grafika WebP, cztery zdjęcia smaków, font Fredoka, miniatury galerii oraz katalog demonstracyjny.
- [x] Lokalne dane testowe. Sprawdzone przejście z banera do katalogu i produktu, licznik oraz ulubione. Kontrola poziomego przewijania na 13 szerokościach. Storefront 163/163, rejestr i pakiety backendu 5/5.
- [ ] Pełny audyt pozostałych widoków, publikacja w Studio i zakup z rzeczywistym backendem.
- [x] Bąbel — newsletter z falą, własnym SVG, walidacją i grafiką ze Studio. Wspólny promień kontrolek. Lokalnie sprawdzono stronę główną, katalog i produkt na 13 szerokościach oraz koszyk, konto i checkout na 320, 390, 768 i 1440 px. Sprawdzono komunikat pustego formularza bez wysyłania zapisu.

### RYTM — odżywki sportowe

- [x] Osobny motyw w rejestrze, Studio i galerii. Dwa banery WebP, sekcja produktów i newsletter. Cztery przykładowe produkty.
- [x] Chromium z testowym API. Strona główna, katalog i produkt na 13 szerokościach. Zmiana ilości, ulubione, walidacja newslettera. Koszyk, konto i zamówienie na 320, 390, 768 i 1440 px.
- [ ] Pełny audyt pozostałych stron, edycja i publikacja w Studio oraz zakup z rzeczywistym backendem.

### VERRA — moda sportowa

- [x] Osobny motyw w rejestrze, galerii i Studio. Baner i karuzela jako niezależne sekcje. Cztery przykładowe produkty z rozmiarami XS–XL.
- [x] Testowe API i Chromium. Strona główna, katalog i produkt na 13 szerokościach. Sprawdzono karuzelę, wyszukiwanie, rozmiar, ilość, ulubione i walidację newslettera. Koszyk, konto i checkout na 320, 390, 768 i 1440 px.
- [ ] Pełny audyt pozostałych stron, publikacja w Studio i zakup z rzeczywistym backendem.

### Lunea — bielizna

- [x] Osobny motyw w rejestrze, Studio i galerii. Katalog z nawigacją kategorii, zdjęcia kampanii i 8 produktów demonstracyjnych z rozmiarami. Galeria pięciu ujęć dla pierwszego produktu.
- [x] Chromium z lokalnym testowym API. Strona główna, katalog i produkt na 13 szerokościach. Powiększenie, zmiana zdjęcia i rozmiaru, ilość, ulubione i walidacja newslettera. Koszyk, konto i checkout na 320, 390, 768 i 1440 px.
- [ ] Pełny audyt pozostałych stron, publikacja w Studio i zakup z rzeczywistym backendem.

### Newslettery — 12 motywów
- [x] Wspólny formularz i układy dopasowane do motywów. Zachowane pola Studio, grafiki, link do polityki prywatności i CAPTCHA.
- [x] Chromium z testowym API, 320, 390, 768, 1024 i 1440 px. Sprawdzono szerokość i komunikat po pustym zgłoszeniu we wszystkich motywach. 169 testów storefrontu i kontrola kontraktu.
- [ ] Zapis i potwierdzenie e-mail w środowisku z działającą pocztą.

### Maison — moda klasyczna
- [x] Osobny motyw, rejestr, dane demonstracyjne, podglądy, baner i kolekcja jako odrębne sekcje. Zdjęcia z cieniem okna.
- [x] Renderer na danych testowych, Chromium. Strona główna, katalog i produkt na 13 szerokościach 320–1920 px. Zmiana ilości, ulubione i walidacja newslettera. Koszyk, konto i checkout na 320, 390, 768 i 1440 px.
- [ ] Publikacja w Studio, rzeczywiste zamówienie, pozostałe widoki i stany.

### Sekcja odliczania do premiery
- [x] Oprawa sekcji w 13 motywach, data produktu i edytowalne opisy.
- [x] Chromium na danych testowych przy 320, 390, 768, 1024 i 1440 px. Zrzuty przy 390 i 1440 px. 171 testów storefrontu.
- [ ] Publikacja sekcji w Studio na rzeczywistym sklepie.

### AutoMoto 1.2.10 — nawigacja i wyszukiwanie
- [x] Menu kategorii, podpowiedzi z katalogu, mobilne liczniki, ikony pomocy.
- [x] Chromium z testowym API na 13 szerokościach 320–1920 px. Sprawdzono klawiaturę, mysz, emulację dotyku, brak wyników i awarię podpowiedzi.
- [ ] Kolejne etapy AutoMoto obejmują karty produktów, filtry, szczegóły produktu i ścieżkę zakupową. Do sprawdzenia także publikacja w Studio.

### AutoMoto 1.2.11 — katalog i karta produktu
- [x] Karty z szybkim podglądem, wyborem wariantu i ilości. Bez JavaScriptu link otwiera produkt.
- [x] Mobilny panel filtrów z jednym przyciskiem zatwierdzania, cena w mobilnym pasku zakupowym i nagłówek podobnych produktów.
- [x] Chromium z testowym API. Katalog i produkt bez poziomego przewijania przy 320, 360, 375, 390, 430, 768, 820, 1024, 1280, 1366, 1440, 1536 i 1920 px. Pełne zrzuty przed i po przy 390 i 1440 px.
- [x] Podgląd, wariant, ilość i Escape przy 320, 390 i 1440 px. Filtry kategorii i ceny przy 320 i 390 px. Dodanie dwóch sztuk wybranego wariantu z podglądu i otwarcie koszyka przy 390 px.
- [ ] Następny etap obejmuje koszyk i checkout. Pozostają testy z rzeczywistym backendem i publikacja w Studio.

### AutoMoto 1.2.12 — koszyk i zamówienie
- [x] Poprzednie etapy w 67cb4e5 oraz 4f95ccc. Teraz wspólny wskaźnik postępu, większe przyciski ilości, uproszczony nagłówek kasy, podsumowanie i potwierdzenie.
- [x] Obsługa kodu i karty w koszyku po odświeżeniu sekcji. Dodano sprawdzenie renderowania w engine.spec.ts.
- [x] Chromium z testowym API. Pusty i pełny koszyk, checkout i potwierdzenie przy 320, 360, 375, 390, 430, 768, 820, 1024, 1280, 1366, 1440, 1536 i 1920 px. Zrzuty przy 320, 390, 820 i 1440 px, panel boczny przy 390 i 1440 px.
- [x] 390 px, testowe API. Usunięcie i ponowne dodanie karty oraz kodu, zmiana ilości, walidacja, przełączenie faktury, zmiana dostawy, przelew tradycyjny i potwierdzenie z kwotą 83,19 zł.
- [ ] Pozostają prawdziwe integracje płatności i punktów odbioru, testy backendu, publikacja w Studio oraz dalszy przegląd konta i pozostałych stron AutoMoto.

### AutoMoto 1.2.13 — konto klienta
- [x] Poprzedni etap koszyka i zamówienia w 9f63bd0. Konto obejmuje nawigację, zamówienia, szczegóły, adresy, punkty i QR, zwroty, opinie oraz ustawienia.
- [x] Chromium z testowym API. Siedem widoków sprawdzono pod kątem przewijania poziomego w 13 szerokościach 320–1920 px. Zrzuty przed i po przy 320, 390, 820 i 1440 px. Dziewięć okien przy 320, 390 i 1440 px. Sprawdzono kopiowanie kodu.
- [x] Wspólna poprawka identyfikatora adresu. Test Playwright sprawdził POST po anulowaniu edycji i otwarciu nowego formularza. Kontrola kontraktu szablonów zakończona pomyślnie.
- [ ] Pozostają testy z rzeczywistym backendem, skanowanie QR urządzeniem sprzedawcy, publikacja w Studio i pozostałe widoki AutoMoto.

### AutoMoto 1.2.14 — pomoc, kontakt i poradniki
- [x] Poprzedni etap konta klienta w cc7aa4d. Nowe FAQ z wyszukiwaniem bez polskich znaków, tematami i linkami do pytań. Usunięta nieużywana kopia FAQ District.
- [x] Kontakt, blog, artykuł, O nas, treści informacyjne oraz 404 z ilustracją SVG i wyszukiwarką.
- [x] Chromium z testowym API. Siedem widoków bez poziomego przewijania przy 320, 360, 375, 390, 430, 768, 820, 1024, 1280, 1366, 1440, 1536 i 1920 px. Pełne zrzuty przed i po przy 320, 390, 820 i 1440 px.
- [x] 390 i 1440 px. Wyszukiwanie i filtrowanie FAQ, brak wyników, reset, rozwijanie, odnośnik do pytania, walidacja kontaktu i symulowana odpowiedź po wysyłce, przejście blog → artykuł → blog oraz wyszukiwanie z 404.
- [ ] Dalsza kontrola AutoMoto obejmuje m.in. uwierzytelnianie, ulubione, formularz oceny, potwierdzenie newslettera i testy integracji z backendem oraz Studio.

### AutoMoto 1.2.15 — dostęp do konta, ulubione, opinie i newsletter
- [x] Poprzedni etap pomocy i poradników w 436b5c0. Uproszczony nagłówek z logo, wspólne pole hasła, rejestracja i potwierdzanie konta, odzyskiwanie hasła, brak tokenu.
- [x] Ulubione z kartą katalogową i szybkim podglądem, pusty stan, formularz oceny z gwiazdkami, potwierdzenie i rezygnacja z newslettera oraz błędny link.
- [x] Chromium z testowym API. 12 widoków bez poziomego przewijania przy 320, 360, 375, 390, 430, 768, 820, 1024, 1280, 1366, 1440, 1536 i 1920 px. Pełne zrzuty przed i po przy 320, 390, 820 i 1440 px oraz 4 dodatkowe zrzuty interakcji.
- [x] Przy 390 i 1440 px sprawdzono pokazanie i ukrycie hasła, rejestrację, żądanie resetu, otwarcie nowej strony z tokenem i zmianę hasła, wysyłkę 4/5, szybki podgląd, Escape i usunięcie z ulubionych. 172 testy storefrontu oraz template:check przeszły.
- [ ] Sprawdzić integrację z backendem, Google, pocztą i publikacją w Studio. Silnik pobiera token przy ładowaniu dokumentu. Dopisanie samego fragmentu #t po otwarciu niepełnego adresu resetu nie odświeża formularza.

### AutoMoto — linki z e-maila i publikacja po 8c07cf3
- [x] Wspólny silnik rozpoznaje zmianę fragmentu z parametrem t na stronach potwierdzania konta, resetu, opinii i newslettera. Ponowne otwarcie linku w tej samej karcie wczytuje nowy dokument, aby poprzedni formularz nie zachował starego tokenu.
- [x] Nowe testy Playwright w automoto-account.spec.ts na lokalnym sklepie z backendem, PostgreSQL, Redis i Mailpit. Rejestracja i aktywacja, żądanie resetu, otwarcie pełnego linku po niepełnym, zmiana hasła, logowanie nowym hasłem, zapis i rezygnacja z newslettera.
- [x] Studio AutoMoto. Poprawiona nazwa sekcji „Baner główny” w teście. Szkic tytułu pozostaje niewidoczny dla klienta aż do publikacji, po niej storefront pokazuje nowy tytuł.
- [x] 28 pełnych zrzutów na danych lokalnych, siedem widoków przy 320, 390, 820 i 1440 px, bez poziomego przewijania. 12 testów backendu dla motywów i szablonów e-mail oraz 4 testy skryptu sklepu w Node.
- [x] 17 scenariuszy storefront-runtime w Chromium, uruchomionych partiami. Testy otwierają aktualne okna zmiany hasła i reklamacji. Sprawdzono walidację, potwierdzenie po zamknięciu okna oraz zmianę zaproszenia do opinii na inne zamówienie w tej samej karcie.
- [x] 12 testów integracyjnych AccountsIT, GoogleSignInIT, NewsletterIT i ReviewsIT. Ze względu na brak miejsca na drugą parę kontenerów użyto tymczasowej konfiguracji z osobną bazą automoto_it7 i indeksem Redis 14. Przywrócono oryginalną klasę testową. Google używał lokalnego serwera testowego.
- [ ] Pozostaje m.in. autoryzacja u zewnętrznego dostawcy Google, skanowanie QR urządzeniem sprzedawcy, płatności i wybór punktu odbioru z zewnętrznymi usługami.

### AutoMoto 1.2.16 — podkategorie w nagłówku
- [x] Poprzedni etap integracji konta i Studio w 84b3d16. Silnik łączy widoczne kategorie po identyfikatorze rodzica i zachowuje płaską listę do filtrowania.
- [x] AutoMoto zachowuje nagłówek i własne linki z panelu. Na komputerze podkategorie są w kolumnach, na telefonie w rozwijanych grupach. Escape zamyka kolejny poziom i przywraca fokus.
- [x] Chromium z testowym katalogiem. Trzy poziomy, ukrycie pustej kategorii, klawiatura i szerokość strony na 320, 360, 375, 390, 430, 768, 820, 1024, 1280, 1366, 1440, 1536 i 1920 px. Kliknięcie poza menu i przejście do kategorii 5W-30 na 390 i 1440 px. Zrzuty przy 320, 390, 820 i 1440 px.
- [x] 140 testów silnika Vitest, 4 testy Node oraz template:check. Nowy test sprawdza również dziecko dostarczone przed rodzicem.

### AutoMoto — odczyt karty klienta po 56240e4
- [x] Test Playwright na lokalnym panelu i sklepie z backendem. Skaner odczytał rzeczywisty obraz powiększonego kodu QR z widoku 390 px, otworzył właściwe konto i naliczył 75 pkt za paragon na 75 zł. Po odświeżeniu klient widział 75 pkt i wpis o zakupie stacjonarnym.
- [x] Osobny scenariusz loyalty.spec.ts dla zamówienia online, wymiany punktów i korekty w panelu.
- [ ] Obraz z kamery zastąpił strumień z canvas. Pozostaje próba na fizycznym telefonie w warunkach sklepowych.

### AutoMoto — paczkomaty po af7cd48
- [x] Wspólny formularz dostawy pokazuje wybrany punkt i przycisk zmiany. Nowe wyszukiwanie usuwa poprzedni kod, a wybór usuwa błąd i przenosi fokus. Dodano tłumaczenia dla pięciu języków.
- [x] Playwright z lokalnym backendem i testowym przewoźnikiem. Ręczny kod WAW01M, wyszukanie w Krakowie, zmiana KRA02M na KRA01M, walidacja braku punktu, zamówienie i potwierdzenie na 73,89 zł. Sprawdzono szerokość strony na 13 rozdzielczościach od 320 do 1920 px. 18 pełnych zrzutów przed zmianą i po niej.
- [x] 140 testów silnika, 7 scenariuszy Playwright dla wyszukiwania punktów i zakupów w sześciu motywach oraz template:check.
- [ ] Pozostaje weryfikacja z rzeczywistym InPost. Test wybrał przelew tradycyjny bez przesyłania pieniędzy.

### AutoMoto — potwierdzenie przelewu po d4e37f4
- [x] Wspólna sekcja potwierdzenia zamówienia. Kopiowanie numeru rachunku bez odstępów, tytułu i kwoty bez waluty. Po odmowie dostępu do schowka klient może ręcznie skopiować zaznaczoną wartość. Etykiety w sześciu językach.
- [x] AutoMoto w Chromium z lokalnym backendem i testowym przewoźnikiem. Zamówienie z przelewem tradycyjnym, sprawdzenie schowka i zaznaczenia tekstu, kontrola szerokości przy 13 rozmiarach ekranu. Osiem pełnych zrzutów przed i po przy 320, 390, 820 i 1440 px.
- [x] Vitest 140 testów, w tym kwota po użyciu karty podarunkowej we wszystkich motywach. Node 4 testy, TypeScript scenariusza oraz template:check.
- [ ] Do sprawdzenia na urządzeniach fizycznych. Nie wykonano przelewu bankowego.

### AutoMoto — status płatności online po 17819e4
- [x] Wspólny widok zamówienia odróżnia problem z połączeniem od potwierdzonego braku wpłaty. Przycisk sprawdzenia statusu nie inicjuje płatności. Zwrot i anulowanie kończą oczekiwanie. Po rozliczeniu zamówienia z kartą podarunkową podsumowanie nie sugeruje dopłaty.
- [x] Lokalny renderer AutoMoto i symulowane odpowiedzi API. Oczekiwanie, awaria, ponowienie, zapłata, anulowanie, zwrot. Kontrola poziomego przewijania przy 13 szerokościach 320–1920 px. 48 pełnych zrzutów przed i po przy 320, 390, 820 i 1440 px.
- [x] 140 testów Vitest, 4 Node, 9 Playwright (3 scenariusze statusów i zakupy w 6 motywach), TypeScript scenariuszy oraz template:check.
- [ ] Pozostaje weryfikacja powrotu z zewnętrznej bramki i jej powiadomień. Nie wykonano transakcji ani zwrotu pieniędzy.

### AutoMoto — szczegóły zamówienia i formularz zwrotu po aa70f3f
- [x] API konta i widok zamówienia pokazują rabat, kod oraz punkt odbioru. Kwota pobrana z karty podarunkowej pozostaje oddzielną pozycją. Wyłączenie opinii ukrywa link do oceny.
- [x] W zwrotach i reklamacjach można wpisać liczbę sztuk lub skorzystać z przycisków. Ponowne otwarcie zeruje wybór, a przy płatności online znika pole numeru rachunku.
- [x] Lokalny renderer AutoMoto z danymi testowymi, 13 szerokości 320–1920 px, 24 pełne zrzuty przed i po oraz 4 widoki otwartego okna. Sprawdzono szerokość dokumentu i okna oraz limit sztuk.
- [x] 140 testów Vitest, 4 Node, scenariusz Playwright z symulowanym API reklamacji, test backendu CustomerOrderTest, TypeScript storefront i template:check.
- [ ] Pozostaje test całego zgłoszenia z uruchomionym backendem i obsługą zgłoszenia przez sprzedawcę.

### AutoMoto — obsługa reklamacji po ce99c01
- [x] Historia zgłoszeń we wspólnym widoku konta. Warianty, ilości, wartość produktów, ostatnia odpowiedź sklepu oraz rozwijane zgłoszenie z datami. Zachowano dotychczasowe pole items dla istniejących motywów.
- [x] Zamknięto zadanie z poprzedniego etapu dotyczące obsługi przez sprzedawcę. Playwright z lokalnym backendem, panelem i Mailpit. Dwie sztuki w testowym zamówieniu. Sprzedawca przyjął pierwszą reklamację i oznaczył wymianę. Drugą odrzucił z uzasadnieniem po sprawdzeniu walidacji pustej odpowiedzi. Klient widział obie decyzje i właściwe wiadomości, a po pierwszej wymianie mógł zgłosić tylko jedną sztukę.
- [x] Sprawdzono szerokość dokumentu w 13 rozdzielczościach 320–1920 px. 32 pełne zrzuty przed i po dla 320, 390, 820 i 1440 px. Vitest 141, Node 4, Playwright 1 scenariusz, TypeScript storefront i testu, template:check.
- [ ] Wymiana była operacją na danych lokalnych. Rozliczenie pieniężne zwrotu u zewnętrznego operatora pozostaje do weryfikacji.

### AutoMoto — ocena po zakupie po b86f05c
- [x] Wspólny formularz ocen z konta. Na telefonie okno dopasowane do treści przy dolnej krawędzi. Numer zamówienia, gwiazdki SVG, obsługa klawiatury, potwierdzenie z oceną oraz aktualizacja licznika w obu nawigacjach po wysłaniu.
- [x] Playwright na lokalnym backendzie i panelu. Aktywacja konta przez Mailpit, zamówienie testowe, ocena 4/5, kontrola widocznych gwiazdek, zniknięcie produktu z listy, brak opinii przed publikacją, odpowiedź sprzedawcy i publikacja z oznaczeniem zakupu. Ponownie sprawdzono obsługę dwóch reklamacji.
- [x] 141 testów Vitest, 4 Node, 2 Playwright, TypeScript scenariuszy i template:check. Kontrola szerokości dokumentu dla 13 rozdzielczości, 40 zrzutów przed i po dla 320, 390, 820 i 1440 px. Do zdjęć po zmianie dodano zdjęcie filtra z zasobów AutoMoto do produktu testowego.
- [ ] Pozostaje osobna ścieżka opinii z zaproszenia e-mail bez logowania.

### AutoMoto — zdjęcia przy wystawianiu opinii po 1ae370f

- [x] Wspólna lista „Produkty do oceny”, okno oceny i strona z linku w e-mailu korzystają z miniatury produktu dostępnej w zamówieniu. Brak pliku lub błąd wczytania pozostawia tekst bez pustej ramki.
- [x] Test renderowania z produktem ze zdjęciem i bez zdjęcia dla 13 motywów. 141 testów Vitest, 4 testy runtime, kontrola kontraktów i TypeScript przeszły.
- [x] AutoMoto w Chromium, zakup przez sklep, e-mail, ocena, moderacja i odpowiedź. Trzy widoki bez przewijania poziomego na 13 szerokościach 320–1920 px. Pełne zrzuty 320, 390, 820 i 1440 px w /workspace/AutoMotoXVI.zip.
- [x] Pozostałe motywy sprawdzone w kolejnym etapie.

### Opinie we wszystkich 13 motywach po 45279dd

- [x] Poprawiono znikanie miniatury w zaproszeniu po załadowaniu zdjęcia z pamięci przeglądarki. Wspólny wybór oceny na koncie i w zaproszeniu ma obrys pustych gwiazdek, widoczny fokus, kolor motywu oraz wyższy kontrast w Bawiloo.
- [x] Chromium z silnikiem sklepu i testowym API. Lista, okno na koncie i zaproszenie w 13 motywach na 13 szerokościach 320–1920 px. Sprawdzono szerokość dokumentu, wczytanie miniatur, wybór myszą i klawiaturą oraz wypełnienie czterech gwiazdek. Galeria /workspace/Oceny.html i /workspace/Oceny.zip zawierają 117 zrzutów dla 390, 820 i 1440 px.
- [x] AutoMoto z lokalnym backendem i skrzynką testową. Ponowne otwarcie zaproszenia gościa, wybór oceny, wysyłka z konta, moderacja i odpowiedź. Przeszły Playwright, 141 testów Vitest, 4 testy runtime, TypeScript scenariusza i template:check.
- [x] Po be233e5 sprawdzono zakup bez konta, wystawienie opinii z e-maila, publikację w panelu, ponowne otwarcie zaproszenia i treść na stronie produktu w AutoMoto. Wspólne potwierdzenie w 13 motywach pokazuje przesłaną ocenę. Po ocenie wszystkich produktów znika pole podpisu i pojawia się powrót do sklepu. Zrzuty 390 px w /workspace/wyslano.jpg i /workspace/oceniono.jpg.

### Opinie o kilku produktach po 2d61a77

- [x] Wspólny formularz zaproszenia pokazuje postęp przy co najmniej dwóch produktach. Po ponownym otwarciu linku produkty bez oceny są pierwsze. W trakcie wpisywania kolejność pozostaje stała.
- [x] AutoMoto, lokalny backend i Playwright. Dwa różne produkty, zachowanie tekstu w drugim formularzu przy wysłaniu pierwszego, powrót z e-maila, wysłanie drugiej oceny, ukrycie podpisu i powrót do sklepu. Bez poziomego przewijania na 13 szerokościach 320–1920 px. Zrzuty 390, 820 i 1440 px w /workspace/Opinie-zamowienie.zip.
- [x] Cztery testy runtime, TypeScript scenariusza i kontrola kontraktów szablonów.

### AutoMoto — zwrot części zamówienia po 087d8cb

- [x] Wspólny formularz zwrotów i reklamacji pokazuje liczbę wybranych sztuk i pozwala zaznaczyć wszystkie dostępne sztuki. Przy jednej pozostałej sztuce nie pokazuje dodatkowej kontrolki. Historia wielu produktów wyświetla wartości pozycji przekazane przez API.
- [x] Playwright z lokalnym backendem w AutoMoto. Zwrot dwóch z trzech sztuk, przyjęcie przez sprzedawcę, weryfikacja odpowiedzi sklepu, historii, sumy oraz ograniczenia kolejnego zwrotu do jednej sztuki. Nie wykonywano operacji finansowej.
- [x] Trzy stany sprawdzone pod kątem szerokości dokumentu w 13 rozdzielczościach 320–1920 px. Zrzuty 390, 820 i 1440 px w /workspace/Zwrot-czesciowy.zip. 141 testów Vitest i 4 testy runtime.

### AutoMoto — zdjęcia w historii zwrotów i reklamacji po ac0b80c

- [x] Historia zgłoszeń korzysta z aktualnych zdjęć dostępnych na pozycjach zamówienia. Zdjęcia są dopasowane po ID pozycji. Brak zdjęcia lub błąd pobrania nie pozostawia pustego pola.
- [x] Test renderowania dla 13 motywów ze zdjęciem i bez zdjęcia, 141 testów Vitest, 4 testy runtime, kontrola kontraktów i TypeScript.
- [x] AutoMoto w Chromium z lokalnym backendem. Zgłoszenie częściowego zwrotu, dwa różne załadowane zdjęcia, wartości, przyjęcie przez sprzedawcę i kontrola pozostałych sztuk. Historia bez przewijania poziomego na 13 szerokościach 320–1920 px. Pełne zrzuty /workspace/zwrot-foto-historia-{390,820,1440}.jpg.

### AutoMoto — status zgłoszenia przy produkcie po cf012d6

- [x] Szczegóły zamówienia pokazują zgłoszenia według identyfikatora pozycji, od najnowszego. Każde ma numer, rodzaj, liczbę sztuk, status i osobno rozwijaną odpowiedź, jeśli sklep jej udzielił. API zwraca jedynie dane przeznaczone dla klienta.
- [x] AutoMoto z lokalnym backendem w Chromium. Dwie reklamacje tego samego produktu (wymiana i odrzucenie) oraz częściowy zwrot dwóch produktów. Oba testy Playwright przeszły. Kontrola szerokości dokumentu na 13 szerokościach 320–1920 px, pełne zrzuty /workspace/sprawy-{reklamacje,zwrot}-{390,1440}.jpg.
- [x] Testy renderowania dla 13 szablonów, w tym brak odpowiedzi i bezpieczne wyświetlanie treści sklepu. 141 testów Vitest, TypeScript storefrontu i scenariusza oraz kontrola kontraktów przeszły.

### AutoMoto — zgłoszenia na liście zamówień po 58152fb

- [x] Historia zamówień pokazuje rodzaj, numer i status każdego zgłoszenia oraz informację o odpowiedzi. Jedno zapytanie dla zamówień klienta, bez pobierania treści odpowiedzi na liście. Odnośnik rozwija właściwą odpowiedź w szczegółach zamówienia.
- [x] W Chromium z lokalnym backendem i panelem sprzedawcy sprawdzono dwie reklamacje jednego produktu oraz jedno zgłoszenie dotyczące dwóch produktów. Bez poziomego przewijania na 13 szerokościach 320–1920 px. Pełne zrzuty 390, 820 i 1440 px w /workspace/Zgloszenia-zamowienia.zip.
- [x] Test renderowania 13 motywów, 141 testów Vitest, 4 testy runtime, TypeScript, kontrola kontraktów i metoda testowa CustomerOrderTest uruchomiona lokalnie.

### AutoMoto — wyszukiwanie w historii konta po 8f11eac

- [x] Wspólne widoki zamówień i zgłoszeń mają wyszukiwarkę oraz filtry dostępnych statusów. Wyszukiwanie zamówień uwzględnia wszystkie produkty i warianty, również poza pierwszymi czterema miniaturami. Przy 50 wpisach klient widzi informację o limicie CustomerAccounts.
- [x] Chromium, AutoMoto z danymi testowymi, lista zamówień, brak wyników i filtrowane zgłoszenia na 13 szerokościach 320–1920 px. Sprawdzono numer reklamacji, zamówienia, pisownię bez polskich znaków, przecięcie filtrów i reset. Dziewięć pełnych zrzutów w Historia-filtry.zip.
- [x] Playwright dla wyszukiwania i resetu, 141 testów Vitest, 4 testy runtime, TypeScript storefrontu i specyfikacji, template:check.
- [ ] Sprawdzenie wizualne filtrów w pozostałych motywach oraz na rzeczywistym koncie z pełną historią.

### Historia konta — weryfikacja po 5b97fbe

- [x] District, Velmira, Nordivo, Lullora, Bawiloo, Bąbel, Fala, Lunea, Maison, Rytm, Verra i Volto. Lokalny silnik z testowym API w Chromium. Lista, brak wyników i filtrowane zgłoszenia bez przewijania poziomego na 13 szerokościach od 320 do 1920 px. Sprawdzono numer zamówienia i reklamacji, produkt spoza widocznych miniatur, status i reset.
- [x] Usunięto fałszywe dopasowania numerów do roku i kwoty. Obsługa #1082. Dwa testy Playwright obejmują też 50 testowych zamówień, długi kod produktu i ukrycie filtrów przy jednym statusie. 141 testów Vitest, 4 runtime, TypeScript specyfikacji i template:check przeszły.
- [x] Historia-13-motywow.zip zawiera 78 pełnych zrzutów (390 i 1440 px, w tym wcześniejsze AutoMoto) i index.html. Sprawdzono załadowanie oraz szerokość każdego obrazu w galerii.
- [x] Test z lokalnym kontem i 51 zamówieniami opisano poniżej.

### Historia zamówień po 5fed36e — nawigacja między stronami

- [x] API konta przyjmuje limit i offset, domyślnie zwraca 50 pozycji. Sortowanie po dacie i numerze. Storefront pobiera 10 wpisów i jeden dodatkowy do wykrycia kolejnej strony. Wdrożyć backend przed storefrontem.
- [x] AutoMoto, lokalny backend, panel sprzedawcy, potwierdzone konto testowe i 51 zakupów. Po poprawce renderowania linków ponowne logowanie na to samo konto, kontrola kolejności na stronach 1–6, cofnięcie i przekierowanie z pustej strony 7. Pierwszą i ostatnią stronę sprawdzono na 13 szerokościach. Zrzuty historia-strona-{1,6}-{390,1440}.jpg.
- [x] Test linków w 13 motywach, 142 testy Vitest, 2 testy Playwright filtrów, TypeScript, template:check, kompilacja zmienionych klas Java i metoda CustomerOrderTest.
- [x] Wyszukiwanie poza bieżącą stroną opisano poniżej.

### Wyszukiwanie zamówień po 028b64b

- [x] Endpoint /account/orders/history ogranicza wyniki do sklepu i zweryfikowanego adresu klienta. Dopasowanie numeru zamówienia lub zgłoszenia, nazwy, wariantu i SKU oraz statusu przed paginacją. Zachowano umowę /account/orders. Wdrożyć backend przed storefrontem.
- [x] Formularz GET działa bez JavaScript. Strony zachowują zapytanie i status. Wspólny test renderowania 13 motywów, 142 testy Vitest, 4 runtime, TypeScript, template:check, kompilacja zmienionych klas Java.
- [x] AutoMoto w Chromium, lokalny backend i wcześniejsze konto testowe z 51 zakupami. Z pierwszej strony znaleziono #1001, sprawdzono brak dopasowań, wyszukiwanie słów w odwrotnej kolejności, zmianę strony, zmianę statusu, reset i przejście przez 6 stron. Trzy stany sprawdzone na 13 szerokościach, zrzuty szukaj-{wynik,druga,brak}-{390,1440}.jpg.
- [x] Usunięto ograniczenie zakładek zgłoszeń i opinii do 50 ostatnich zamówień. W widoku zamówień pozostaje limit przewijania 500 stron, wyszukiwanie działa przed tym limitem.

### Starsze zgłoszenia i oceny po eb4468d

- [x] Wspólny backend wyszukuje zwroty, reklamacje i produkty do oceny po sklepie i zweryfikowanym adresie klienta. Pobiera grupowo pozycje i zdjęcia. Nie pobiera pełnych zamówień w obu zakładkach.
- [x] AutoMoto, lokalny backend, Chromium. Na istniejącym koncie z 51 zakupami sprawdzono najstarszy zakup, reklamację i zwrot po jednej sztuce (po 49 zł), przesłanie oceny 4/5 i brak produktu do ponownej oceny po odświeżeniu. Na drugim koncie sprawdzono różne miniatury dwóch produktów w obu zakładkach, łączną wartość 178 zł, odpowiedź sklepu i historię zgłoszenia.
- [x] Pięć stanów na 13 szerokościach, pełne zrzuty zakup-{ocena,sprawy,wyslana}-{390,1440}.jpg i produkty-{zwroty,opinie}-{390,1440}.jpg. TypeScript, 142 testy Vitest, kompilacja zmienionych klas Java i trzy metody z CustomerOrderTest i CustomerHistoryTest. W scenariuszu Playwright użyto przygotowanych wcześniej kont zamiast ponownego zakładania sklepu.
- [x] Zgłoszenia i produkty do oceny mają osobną paginację po 6 pozycji.

### Zdjęcia w podsumowaniu po 33c390b

- [x] Potwierdzenie zamówienia wykorzystuje imageUrl z API. Wspólne miniatury w kasie, na potwierdzeniu i w szczegółach konta. Ikona torby dla produktów bez zdjęcia.
- [x] 142 testy Vitest wraz z renderowaniem 13 motywów. AutoMoto z lokalnym backendem, rzeczywisty zakup testowy dwóch produktów za pobraniem i częściowy zwrot. Dekodowanie dwóch różnych zdjęć w trzech widokach, kontrola szerokości od 320 do 1920 px, pełne zrzuty foto-{kasa,potwierdzenie,konto}-{390,820,1440}.jpg.

### Paginacja po 7b1f7e7

- [x] Konto we wszystkich 13 motywach. Wyszukiwanie zgłoszeń przed podziałem na strony, licznik wszystkich produktów do oceny i korekta przesunięcia po dodaniu opinii. Zachowano wcześniejsze API oraz limit 500 zgłoszeń.
- [x] 143 testy Vitest, 4 testy runtime, TypeScript oraz template:check.
- [x] AutoMoto na lokalnym backendzie i storefront. Playwright sprawdził 7 zamówień, wyszukanie starszego zgłoszenia, przejście do siódmego produktu po ocenie pierwszego oraz powrót z pustej ostatniej strony. Kontrola szerokości na 13 rozdzielczościach, 8 pełnych zrzutów na 390 i 1440 px.
- [ ] Powtórzyć testy wizualne i zakupowe na pozostałych motywach. Wdrożyć backend przed storefrontem.

### Zdjęcia i nawigacja po 39ee04d

- [x] Wspólna miniatura w kasie, historii i szczegółach zamówienia oraz na potwierdzeniu. Jeżeli pobranie zdjęcia zawiedzie, pojawia się ikona torby. Zachowano etykietę dla czytników ekranu w historii i liczbę sztuk w kasie.
- [x] AutoMoto na lokalnym API z błędem 404 dla pierwszego produktu i poprawnym zdjęciem drugiego. Testy częściowego zwrotu i paginacji zaliczone. District z dwoma kurtkami, zakupem za pobraniem przez API, częściowym zwrotem, wyszukiwaniem zgłoszeń i ocenami. Sprawdzono 13 szerokości, zapisano 21 pełnych zrzutów District.
- [x] Test porównawczy w frontend/e2e/automoto-account.spec.ts. Ustaw E2E_ORDER_THEMES na kody oddzielone przecinkami, np. VELMIRA,NORDIVO, i wybierz test „Motywy: zdjęcia”. Publikuje kolejne motywy w tym samym sklepie testowym, zachowując koszyk i zamówienie. Sprawdza CSS aktywnego motywu, dekodowanie i pozycję zdjęć, szerokość strony i przejście na stronę starszych zgłoszeń i ocen.
- [ ] Pełne przejście przez formularz kasy i płatność w każdym motywie osobno. Test wspólnego zamówienia tego nie obejmuje.
- [x] Velmira, Nordivo, Lullora, Bawiloo, Volto, Fala, Babel, Rytm, Verra, Lunea i Maison. Zaliczone 7 widoków na 13 szerokościach w każdym motywie, 154 pełne zrzuty. Razem z AutoMoto i District archiwum zawiera 192 zdjęcia, w tym 10 dodatkowych ujęć tabletowych. Sprawdzono w Chromium wszystkie 182 odnośniki galerii mobilnej i desktopowej.

### Stopki po d643c29

- [x] Wspólny szablon shop-footer w 13 motywach, zachowane schematy sekcji Studio, ustawienia marki i warianty wizualne. W kasie i logowaniu wersja skrócona. Na telefonie miejsce na dolny pasek AutoMoto, Volto i District.
- [x] Filtrowanie powtarzających się adresów i niedostępnych stron prawnych. Dokumenty dostępne w jednym miejscu. Nowy układ domyślnych kolumn w dziewięciu motywach, bez migracji zapisanych grup.
- [x] 144 testy Vitest, 4 testy runtime, TypeScript (aplikacja i testy) i template:check. Lokalny renderer z testowym API, 23 adresy na każdy motyw, kontrola szerokości stopki strony głównej od 320 do 1920 px. Sprawdzenie renderowania nie zastępuje testu zawartości każdej podstrony.
- [ ] Sprawdzenie publikacji niestandardowych kolumn w Studio na sklepie sprzedawcy.

### Ulubione na koncie i koszyk — 13 motywów

- [x] Osobna strona Ulubionych, powrót z logowania, zapamiętanie klikniętego serca, dobrowolny import listy z urządzenia.
- [x] Pełny koszyk gościa i klienta, zmiana ilości, kody i podsumowanie. AutoMoto i Volto domyślnie kierują do koszyka. Pozostałe motywy zachowują panel. Studio steruje tylko koszykiem.
- [x] Chromium z testowym API w 13 motywach. Przekierowanie gościa, zdjęcia i szerokość obu stron od 320 do 1920 px, 52 pełne zrzuty. W District także logowanie z serca, ponowne wczytanie, usunięcie, import i zmiana liczby sztuk w koszyku gościa.
- [x] TypeScript aplikacji i testów, 144 testy silnika, 4 testy runtime, kontrola kontraktu.
- [ ] Uruchomić scenariusz e2e AutoMoto z uruchomionym backendem i sprawdzić publikację ustawień w Studio.

### Nagłówki i rozwijana nawigacja

- [x] „Więcej” przy przycisku na desktopie, układ jedno- lub dwukolumnowy, obsługa klawiatury. W District osobny układ linków. W sześciu motywach z menu „Sklep” lub „Menu” osobne skróty do pomocy i konta.
- [x] Chromium z testowym API i menu 12 linków. Sprawdzone otwarcie, geometria panelu i Escape na 13 szerokościach w każdym z 13 motywów.
- [x] 145 testów silnika, 4 testy runtime, kontrola kontraktu szablonów i TypeScript spec.

### Nagłówki — czytelność i obsługa menu

- [x] Panel „Więcej” wyśrodkowany względem przycisku w granicach ekranu, kolejność kolumnowa, strzałki kierunkowe i pełne nazwy linków w panelu. Oznaczenie aktywnego adresu i ikona zamknięcia w przyciskach menu.
- [x] Chromium z testowym API w 13 motywach na 13 szerokościach. Dodatkowo Nordivo z bardzo długą etykietą, nawigacja między kolumnami i kliknięcie poza panelem. 145 testów silnika oraz 4 runtime.

### Mobilne menu boczne

- [x] Wszystkie 13 motywów korzysta z wysuwanego po lewej panelu przy mobilnym przycisku menu do 800 px. Panel przenosi oryginalne elementy nawigacji, zachowuje podkategorie i wyszukiwarki, blokuje przewijanie strony i respektuje ograniczenie ruchu.
- [x] Chromium z testowym API, 320, 360, 375, 390, 430 i 768 px. W Lullorze przy 768 px widoczna pozostaje nawigacja desktopowa. Sprawdzone ponowne otwieranie, Escape, tło, przycisk zamknięcia oraz symulowany gest. 145 testów silnika, 4 runtime i kontrakt.

### Menu mobilne tylko z kategoriami

- [x] We wszystkich 13 motywach boczny panel zawiera wyłącznie drzewo kategorii, niezależne od pozycji menu na komputerze. District zachowuje rozmycie i oddzielne wyszukiwanie z dolnego paska.
- [x] Testy Chromium z testowym katalogiem na 6 szerokościach, z dotychczasowym desktopowym menu Lullory przy 768 px. Sprawdzone podkategorie, pomijanie pustych gałęzi, brak dodatkowych odnośników i formularzy, osobna wyszukiwarka District. 145 testów silnika, 4 runtime oraz kontrakt.

## Zakup wybranych pozycji koszyka — 13 motywów

- [x] Wybór wariantów, zaznaczanie wszystkich, ilości, produkty na później i podsumowanie wybranych pozycji.
- [x] Checkout sprawdza aktualność wyboru. Po zamówieniu pozostałe pozycje przechodzą do nowego koszyka. Przy wdrożeniu wymagana migracja Flyway V129.
- [x] Chromium z testowym API — koszyk w 13 szerokościach i przejście do podsumowania w każdym motywie. Pełne zrzuty 390 i 1440 px.
- [x] TypeScript, kontrakt szablonów, 146 testów silnika, 4 testy runtime, 26 OrdersIT na osobnej bazie PostgreSQL z Redis. Po testach wizualnych skorygowano licznik sztuk w checkout i sprawdzono testem silnika.
- [ ] Weryfikacja na środowisku docelowym po migracji. Bez rzeczywistej płatności.

## Kasa i synchronizacja koszyka

- [x] Informacja o liczbie odłożonych pozycji i powrót z kasy do pełnego koszyka. Dodano tłumaczenia dla pięciu języków.
- [x] Ostrzeżenie przy zmianie koszyka w drugiej karcie, blokada wysłania nieaktualnego zamówienia i sprawdzanie zmian po odtworzeniu strony z pamięci przeglądarki.
- [x] Chromium z testowym API w 13 motywach. Sprawdzono szerokość kasy dla 13 rozdzielczości, zmianę wyboru w drugiej karcie, blokadę przycisku i powrót do koszyka. Pełne zrzuty 390 i 1440 px. TypeScript, kontrakt, 146 testów silnika i 4 testy runtime przeszły.

## Konto klienta — zamówienia, opinie, zwroty, nagrody i adresy

- [x] Historia zamówień zachowuje filtry i stronę. Szczegóły pokazują etapy, punkty i link HTTPS od przewoźnika. Ponowienie dodaje warianty do koszyka z aktualną kontrolą dostępności.
- [x] Lista własnych recenzji, moderacja, odpowiedzi, edycja i maksymalnie dwa załączniki JPEG po przetworzeniu. Edycja przekazuje opinię do ponownej moderacji.
- [x] Dwa kroki zwrotu lub reklamacji, termin z API, orientacyjna wartość produktów po rabatach, zdjęcia w panelu sprzedawcy, komunikat po wysłaniu.
- [x] Podsumowanie konta, mobilna nawigacja, ochrona formularzy, wartość dostępnych nagród, postęp do kolejnego progu, kopiowanie i stosowanie kodów oraz filtry historii punktów.
- [x] Chromium z testowym API we wszystkich 13 motywach przy 13 szerokościach. Sprawdzono szerokość stron i okien, powrót z filtrami, kroki zwrotu, adresy, edycję, filtry punktów i powiększanie QR. 169 zrzutów. Dodatkowe próby wysyłania danych w Velmirze z przechwyceniem żądań w przeglądarce.
- [x] 146 testów silnika, 4 testy runtime, TypeScript storefrontu, Angular ngc panelu i kontrakty szablonów. AccountsIT i ReviewsIT — 9 testów na osobnej bazie PostgreSQL z Redis, z lokalnym uruchomieniem JUnit i zmienioną konfiguracją testowych usług. Zweryfikowano zdjęcia, kontrolę własności recenzji i kwoty produktów.
- [ ] Wdrożenie wymaga Flyway V130. Pozostaje test całego połączenia storefrontu z docelowym API, rzeczywistym przewoźnikiem i panelem. Zdjęcia są przechowywane w bazie, warto monitorować wielkość odpowiedzi przy dużych listach opinii.

## Karta produktu — galeria, zakup mobilny i historia oglądania

Zakres obejmuje AutoMoto, District, Velmira, Nordivo, Lullora, Bawiloo, Volto, Fala, Babel, Rytm, Verra, Lunea i Maison.

- [x] Wspólna obsługa miniatur, gestów, klawiatury, licznika zdjęć oraz powrotu do elementu otwierającego galerię. Zachowano układ zdjęć Lunei.
- [x] Mobilny pasek pokazuje cenę i wariant po przewinięciu głównego przycisku. Korzysta z formularza produktu. Niedostępne warianty zachowują możliwość wyboru do powiadomień.
- [x] Domyślna strona produktu zawiera osobną sekcję „Ostatnio oglądane”. Silnik przekazuje historię do renderera, pomija bieżący produkt i ukrywa pustą sekcję. W sklepie z własnym zapisanym układem można ją dodać w Studio. Bez migracji układów.
- [x] Chromium z testowym API i rzeczywistym rendererem. Sprawdzenie szerokości dokumentu przy 320, 360, 375, 390, 430, 768, 820, 1024, 1280, 1366, 1440, 1536 i 1920 px. Na 390 px sprawdzono zmianę ceny przy zmianie rozmiaru, blokadę niedostępnego wariantu, gesty, powiększenie, klawiaturę, historię oraz pojedyncze żądanie dodania do koszyka z właściwym wariantem.
- [x] Zrzuty dla każdego motywu. Pełny widok przed zmianami na 390 px, po zmianach na 390 i 1440 px, powiększenie oraz pasek zakupu.
- [ ] Do sprawdzenia na żywym środowisku pozostaje publikacja zmodyfikowanego układu Studio i zakup z docelowym API. Termin wysyłki pochodzi z ustawień sklepu. Brak danych przewoźnika o czasie przewozu do wyliczenia doręczenia.
- [x] Commit `7b8fc33`. Po uwzględnieniu zmian z `f9b1a46` przeszło 146 testów silnika, 4 testy runtime oraz kontrola kontraktu szablonów.

### Aktualizacja galerii
- [x] 13 motywów. Usunięto dodatkowy pasek mobilny, pozostawiając główny formularz. Pełnoekranowy podgląd z przybliżeniem, gestami i klawiaturą. Chromium z testowym API przy 390 i 1440 px, 26 zrzutów.

### Audyt AutoMoto — katalog i wyszukiwarka
- [x] Historia czterech zapytań w karcie, czyszczenie, dopasowanie kategorii, skróty przy braku wyników i powrót do karty produktu po nawigacji wstecz.
- [x] Kontrola szerokości w Chromium dla 13 rozmiarów na katalogu, produkcie, koncie, pustym koszyku i braku wyników. Dane testowe. Sprawdzono zapamiętanie i usunięcie zapytania oraz offset po powrocie na 390 px.
- [ ] Pozostają pełny koszyk, checkout, warianty i zdjęcia na listingu, literówki, podstrony konta, pozostałe widoki i kolejne motywy.

### AutoMoto — karty i zakup części koszyka
- [x] Poprawiono przełączanie ujęć na kartach. Dodatkowe zdjęcie pojawia się po wczytaniu. W koszyku można zapisać produkt w ulubionych niezależnie od zaznaczenia do zakupu.
- [x] Chromium z testowym API. Weryfikacja koszyka i kasy na 13 szerokościach, zapis do ulubionych, zaznaczenie wszystkich i żadnej pozycji, wybór jednej, zmiana liczby sztuk, usuwanie i weryfikacja pozycji przekazanych do kasy.
- [ ] Pozostaje finalizacja płatności z docelowym API, audyt konta i pozostałe widoki.

### AutoMoto — konto i obsługa posprzedażowa
- [x] Usunięty dodatkowy przycisk kopiowania nagrody. Wspólny formularz zwrotu i reklamacji pokazuje wybrane pozycje w kroku 2. Załączniki można dodawać kolejno i usuwać pojedynczo.
- [x] Chromium z testowym API. 13 szerokości dla konta, szczegółów zamówienia, obu list opinii, edycji recenzji, zwrotu, punktów i dodawania adresu. Sprawdzono powrót z filtrami, cofnięcie kroku, QR, ostrzeżenie o utracie danych, ponowienie zakupu, nagrodę, reklamację i opinie z dwoma zdjęciami. Żądania zapisu przechwycono w teście.
- [ ] Do sprawdzenia z docelowym API i urządzeniami pozostają zapis, moderacja, odczyt QR skanerem i integracja z przewoźnikiem.

### Mobilny koszyk i pełnoekranowa karta klienta — 13 motywów
- [x] Na stronie koszyka gest w lewo odsłania czerwony przycisk usuwania. Powrót w prawo zamyka akcję. Zachowano zwykły przycisk.
- [x] Chromium z testowym API we wszystkich motywach przy 390 px. Otwarcie, zamknięcie, ponowne otwarcie i usunięcie jednej z trzech pozycji, a także podgląd QR w pionie i poziomie. AutoMoto dodatkowo przy 320 px.
- [x] ZXing odczytał właściwy identyfikator testowy z 14 zrzutów QR. Przeszło 146 testów silnika, 4 testy runtime i kontrola kontraktów.
- [ ] Pozostaje test fizycznym skanerem i na telefonach z iOS oraz Androidem.

### AutoMoto — pomoc i treści
- [x] FAQ pozwala rozszerzyć wyszukiwanie na inne tematy bez utraty frazy. Poradniki i dokumenty z kilkoma nagłówkami H2 mają spis treści. Wspólny formularz kontaktowy wskazuje błędne pole i umieszcza przy nim komunikat.
- [x] Chromium z testowym API. FAQ, blog, artykuł, kontakt, O nas, regulamin i 404 na 13 szerokościach. Sprawdzono zmianę tematu, rozwijanie i zwijanie pytań, reset, skok do nagłówka i walidację czterech pól bez wysyłki.
- [ ] Pozostaje weryfikacja publikacji Studio, wysyłki i dostarczenia wiadomości oraz rzeczywistych integracji.

### District — nagłówek i katalog
- [x] Mobilne podpowiedzi kategorii i produktów, licznik koszyka, osobna ikona katalogu, etykiety filtrów, odświeżanie aktywnej kategorii i obsługa niedostępnego zdjęcia kategorii.
- [x] Test Chromium z testowym API przy 13 szerokościach dla katalogu i filtrów. Na 390 px sprawdzono menu, podpowiedzi z wynikami i bez nich, Escape, zmianę kategorii i otwarcie koszyka z dolnego paska.
- [ ] Pozostają pozostałe widoki District oraz sprawdzenie sklepu z docelowym API i Studio.

### District 2.7.13 — od wariantu do kasy

- [x] Proste narożniki zdjęcia i miniatur, zapisywanie z koszyka do ulubionych przy aktywnych kontach.
- [x] Wspólny wybór wariantów otwiera powiadomienie dla niedostępnego rozmiaru. Powrót do dostępnego zamyka automatycznie otwarty formularz.
- [x] District, Chromium i testowe API, 13 szerokości 320–1920 px. Produkt, koszyk i kasa bez poziomego przewijania. Sprawdzone ceny S/M, powiadomienie, ulubione, zmiana ilości, zachowanie wpisanego kodu i przekazanie wyłącznie zaznaczonych pozycji.
- [ ] Sprawdzić wysyłkę powiadomienia i płatność z docelowym backendem.

### District 2.7.14 — konto klienta

- [x] Aktywna zakładka, skróty powitalne, szczegóły zamówienia i dostęp do dolnego menu na stronie punktów.
- [x] Chromium z testowym API, 13 szerokości 320–1920 px. Konto, zamówienie, formularz zwrotu, obie listy opinii, edycja opinii, punkty, powiększenie QR i dodanie adresu bez poziomego przepełnienia.
- [x] Powrót do wyszukiwania, ostrzeżenie o niezapisanym adresie i zamykanie QR przez Escape. 146 testów silnika.
- [ ] Potwierdzić skanowanie rzeczywistej karty i zapis formularzy na backendzie.

### District 2.7.15 — dostęp do konta

- [x] Nazwa sklepu z odnośnikiem do strony głównej, podgląd hasła, widoczny fokus, instrukcja resetowania.
- [x] Chromium, 13 szerokości 320–1920 px. Logowanie, rejestracja, potwierdzenie, odzyskiwanie i nowe hasło. Podgląd i ukrywanie hasła, przejście gościa z ulubionych do logowania i powrót po zalogowaniu na testowym API. 146 testów silnika.
- [ ] Rzeczywista wysyłka wiadomości, aktywacja i Google OAuth.

### Rejestracja klientów — 13 motywów

- [x] Potwierdzenie hasła, lokalna ocena siły i komunikat niezgodności. Potwierdzenie nie trafia do API. Wskaźnik również przy zmianie i resetowaniu hasła.
- [x] Serwer dopuszcza popularne hasła klientów, wymaga 6–128 znaków i cyfry, zachowuje ograniczenie dotyczące nazwy z adresu e-mail. Bez zmian dla kont sprzedawców i logowania.
- [x] Chromium z testowym API we wszystkich 13 motywach przy 13 szerokościach. Trzy poziomy siły, różne hasła, brak cyfry i wysłanie zgodnych haseł. 146 testów silnika, 4 runtime oraz 3 metody PasswordPolicyTest uruchomione bezpośrednio w Javie.
- [ ] Pełny test integracyjny AccountsIT z bazą i pocztą.
- [x] 13 motywów w Chromium. Ukryte wymagania hasła, osobne błędy długości i braku cyfry po próbie wysłania oraz ich znikanie po korekcie.
- [x] Rejestracja w 13 motywach. Błąd użycia nazwy z e-maila, korekta adresu, symulowana odpowiedź HTTP 422 WEAK_PASSWORD przy polu oraz powrót fokusu.

### Potwierdzenia wysyłki wiadomości — 13 motywów
- [x] Adres z wysłanego formularza i korekta po rejestracji lub prośbie o reset. Hasła czyszczone po rejestracji.
- [x] 26 scenariuszy w Chromium z symulowanym API. Powrót do adresu, ponowienie resetu i ukrycie logowania Google w potwierdzeniu District. 146 testów silnika i 4 runtime.
- [ ] Dostarczenie wiadomości i ponowne przejście CAPTCHA na działającym sklepie.

### Niepełne i wygasłe linki — 13 motywów
- [x] Aktywacja konta i reset hasła. Przejście do rejestracji, ponownego resetu lub logowania. Ukrycie nieaktualnych instrukcji i formularza.
- [x] Chromium z symulowanym INVALID_TOKEN, kontrole szerokości 320, 390, 768 i 1440 px. Osobno WRONG_PASSWORD w District zachowuje formularz.
- [ ] Sprawdzenie z rzeczywistymi linkami z poczty.

### District 2.7.16 — FAQ i kontakt
- [x] Tematy w siatce mobilnej, odmiana liczby pytań, wyszukiwanie słów w dowolnej kolejności także po temacie, otwieranie odpowiedzi po zmianie fragmentu adresu.
- [x] Wspólny układ kontaktu bez pustej kolumny, gdy dostępny jest tylko formularz.
- [x] District na testowym API w Chromium, 13 szerokości. Filtr tematu, rozwijanie, brak wyników, reset, odnośnik do pytania i przejście do kontaktu. Testy silnika 146/146.
- [ ] Wysyłka formularza i pozostałe motywy z różnymi konfiguracjami kontaktu.

### Etap 1 — galeria produktu
- [x] Wspólna galeria. Przeciąganie powiększonego zdjęcia myszą, rozróżnienie kliknięcia i gestu oraz przywrócenie fokusu po zmianie układu Lunea.
- [x] Chromium z testowym API. AutoMoto 13 szerokości. 13 szablonów przy 390 i 1440 px, gest dotykowy w Chromium, strzałki, przesuwanie myszą, powrót z powiększenia i Escape. Testowy plik oleju ma 356 × 356 px.
- [ ] Fizyczny telefon i gest dwoma palcami, zdjęcia przypisane do wariantów, pozostałe elementy karty produktu.

### Etap 1 — zdjęcia opcji wariantów
- [x] Edycja produktu, sekcja Warianty → Zdjęcia wariantów przy co najmniej dwóch zapisanych zdjęciach. Powiązanie wartości opcji z UUID zdjęcia przechowywane w JSON opcji. Import zachowuje przypisania.
- [x] 13 szablonów, Chromium 390 px i testowe API. Wybór dostępnego i niedostępnego wariantu oraz powrót, zdjęcie główne, powiększenie, cena, blokada zakupu. 146 testów silnika i 4 runtime. Kompilacja panelu, storefrontu i zmienionych klas Java.
- [ ] Zapis i odczyt przez panel z rzeczywistą bazą, publikacja oraz test na urządzeniu. Przypisanie dotyczy wartości opcji, nie kombinacji kilku cech.

### Etap 1 — tabela rozmiarów
- [x] Edycja produktu → Warianty → Tabela rozmiarów. Opis wymiarów do 200 znaków dla każdej wartości opcji. Brak danych ukrywa tabelę, puste lub usunięte wartości nie tworzą wierszy.
- [x] 13 szablonów, 13 szerokości 320–1920 px, Chromium i dane testowe. Wybór z tabeli, zmiana ceny, ponowne otwarcie, Escape i powrót fokusu. Kompilacja panelu, storefrontu i zmienionych klas Java, testy silnika i runtime.
- [ ] Zapis i odczyt na działającym sklepie z bazą. Następnie dostępność i przewidywana dostawa.

### Tabela rozmiarów we wszystkich 13 motywach
- [x] Miniatura produktu, kolumny zgodnych pomiarów, zachowanie opisów swobodnych, wyróżnienie całego wiersza i mobilny panel od dołu.
- [x] Playwright na danych testowych, 13 motywów × 13 szerokości. Wybór rozmiaru, aktualizacja ceny, ponowne otwarcie, Escape i szerokość okna.
- [x] 147 testów silnika i 4 runtime, kontrola szablonów i TypeScript storefrontu.
- [x] Długie tabele z przyklejonymi nagłówkami, powrotem do wybranego wiersza i opisem niedostępności. Sprawdzono 12 rozmiarów przy 390 × 667 w 13 motywach.

### Etap 1 — dostępność i termin wysyłki
- [x] Stan wybranego wariantu, ostatnie sztuki i ukrywanie terminu przed wyborem oraz przy braku dostępności.
- [x] 13 motywów, testowe API, zmiany wariantu na telefonie i kontrola szerokości przy 320, 390, 768 i 1440 px. 147 testów silnika, 4 runtime i kontrola szablonów.
- [ ] Sprawdzić rzeczywiste ustawienia magazynu i wysyłki. Termin doręczenia wymaga danych o czasie transportu.

### Etap 1 — powiadomienia o dostępności
- [x] Formularz powiązany z opcjami produktu, zachowanie adresu e-mail i ulubionych, ukrycie zakupu dla niedostępnego wariantu.
- [x] 13 motywów na testowym API. Zmiana dwóch niedostępnych rozmiarów przez dostępny, szerokości 320, 390, 768 i 1440 px. 147 testów silnika i 4 runtime oraz kontrola szablonów.
- [ ] Potwierdzić zapis i dostarczenie e-maila z rzeczywistym backendem i CAPTCHA.
