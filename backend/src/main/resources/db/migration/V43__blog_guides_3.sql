-- Sklepo blog guides 21-30 (written by the editorial team; Markdown subset of the blog editor, no covers).
-- Published in list order (the first is the newest). Later edits are made in the admin panel; a slug
-- that already exists is left as it is.

INSERT INTO platform_articles (id, slug, title, excerpt, category, cover, body, seo_title, seo_description, status, featured, published_at, created_at, updated_at)
VALUES (gen_random_uuid(), 'jak-otworzyc-sklep-internetowy', 'Jak otworzyć własny sklep internetowy krok po kroku?', 'Praktyczna procedura otwarcia sklepu: od decyzji, co sprzedajesz, przez konfigurację panelu, płatności i wysyłki, po testowe zamówienie i pierwszy tydzień po starcie. Z listą kontrolną do odhaczania.', 'START', NULL, $body$Otwarcie własnego sklepu internetowego to w praktyce kilkanaście konkretnych czynności wykonanych w dobrej kolejności. **Najpierw decyzje (co, komu, za ile i w jakiej formie prawnej), potem konfiguracja (platforma, produkty, płatności, wysyłka, dokumenty), na końcu testy i start.** Ten poradnik jest instrukcją wykonania: każdy krok kończy się czymś, co możesz odhaczyć.

Jeśli dopiero zastanawiasz się, czy w ogóle zakładać sklep i jakie formalności Cię czekają, zacznij od przeglądowego poradnika [Jak założyć sklep internetowy w 2027 roku?](/blog/jak-zalozyc-sklep-internetowy). Tutaj skupiamy się na tym, jak przejść przez cały proces od pustego konta do pierwszego zamówienia.

## Zanim zaczniesz: trzy decyzje na papierze

Zanim otworzysz panel jakiejkolwiek platformy, zapisz odpowiedzi na trzy pytania. Zajmie to godzinę, a oszczędzi wielu zmian po starcie.

- **Co sprzedajesz i komu?** Jedno zdanie, na przykład „ręcznie szyte torby z lnu dla osób, które jeżdżą rowerem do pracy”. To zdanie wróci przy nazwie sklepu, opisach, zdjęciach i reklamie.
- **Ile zarabiasz na jednej sprzedaży?** Cena minus koszt produktu, opakowania, prowizji za płatność i części wysyłki, którą pokrywasz. Jeśli zostaje kilka złotych, popraw cenę lub produkt teraz.
- **W jakiej formie prawnej sprzedajesz?** Działalność nierejestrowana, jednoosobowa działalność gospodarcza albo spółka. Od tego zależą dane w regulaminie, umowa z operatorem płatności i faktury.

Pomysł na produkt i sposoby sprawdzenia popytu opisujemy w artykule [Co sprzedawać w internecie w 2027 roku?](/blog/co-sprzedawac-w-internecie), a sprzedaż bez rejestracji firmy w poradniku [Sklep internetowy bez działalności gospodarczej](/blog/sklep-internetowy-bez-dzialalnosci).

## Krok 1. Załóż konto na platformie i ustaw dane sklepu

Wybierz platformę, na której sklep będzie działał. Dla pierwszego sklepu najprostsza jest platforma w abonamencie, bo nie musisz zajmować się serwerem, aktualizacjami ani certyfikatem SSL. Porównanie modeli znajdziesz w artykule [Jaka platforma do sklepu internetowego?](/blog/jaka-platforma-do-sklepu-internetowego), a zalety i wady samego modelu w poradniku [Sklep internetowy na abonament – zalety i wady](/blog/sklep-internetowy-na-abonament).

Po założeniu konta od razu uzupełnij dane, które pojawią się w wielu miejscach sklepu:

- nazwę sklepu i adres w internecie (wskazówki znajdziesz w artykule [Jak nazwać sklep internetowy?](/blog/jak-nazwac-sklep-internetowy)),
- dane firmy lub sprzedawcy: nazwa, adres, NIP (jeśli masz), e-mail i telefon kontaktowy,
- branżę, jeśli platforma na jej podstawie podpowiada kategorie i warianty,
- walutę i stawki VAT, jeśli jesteś czynnym podatnikiem VAT.

Do odhaczenia: dane firmy są kompletne i zgadzają się z wpisem w CEIDG lub KRS.

## Krok 2. Wybierz szablon i ustaw wygląd

Wybierz szablon najbliższy charakterowi Twoich produktów, a nie ten z najładniejszym zdjęciem demonstracyjnym. Zdjęcia i tak zastąpisz własnymi. Potem ustaw:

- logo (może być proste, z samego kroju pisma),
- dwa kolory: główny dla przycisków i pomocniczy,
- stronę główną: hasło z korzyścią, kategorie, kilka produktów, informację o dostawie i zwrotach,
- menu i stopkę z linkami do regulaminu, polityki prywatności, kontaktu i informacji o dostawie.

Każdą zmianę obejrzyj na telefonie. To tam robi zakupy większość klientów małych sklepów.

Do odhaczenia: strona główna wygląda dobrze na telefonie, a dane kontaktowe są widoczne bez szukania.

## Krok 3. Dodaj kategorie i pierwsze produkty

Zacznij od kilku do kilkunastu produktów i dopracuj je do końca, zamiast dodawać od razu sto pozycji z kopiowanym opisem. Każdy produkt powinien mieć:

- nazwę, którą wpisałby klient w wyszukiwarkę,
- kilka własnych zdjęć: całość, detal, skala (produkt w dłoni lub na osobie),
- opis z wymiarami, materiałem, zastosowaniem i pielęgnacją,
- cenę i stan magazynowy, a przy wariantach osobny stan dla każdego rozmiaru lub koloru,
- wagę i wymiary paczki, jeśli platforma liczy z nich koszt wysyłki,
- tytuł i opis dla Google.

Do odhaczenia: każdy produkt ma co najmniej trzy zdjęcia i opis, który odpowiada na pytanie „czy to będzie do mnie pasować?”.

## Krok 4. Podłącz płatności

Wybierz operatora płatności i złóż wniosek o umowę. Operator weryfikuje sprzedawcę i sklep, dlatego wniosek warto złożyć, gdy sklep ma już uzupełnione dane, regulamin i kilka produktów. Pusty sklep bywa powodem prośby o uzupełnienia.

Klienci w Polsce oczekują przede wszystkim BLIK-a i szybkich przelewów, a także płatności kartą. Dodatkowo możesz włączyć przelew tradycyjny lub płatność przy odbiorze, pamiętając, że pobranie zwiększa ryzyko nieodebranych paczek.

Do odhaczenia: płatności działają w trybie produkcyjnym, nie testowym.

## Krok 5. Ustaw wysyłkę

Zdecyduj, którymi przewoźnikami wysyłasz i ile płaci klient. Najczęstszy zestaw to automaty paczkowe i kurier. Ustal:

- ceny dostawy dla klienta (stałe lub zależne od wagi),
- próg darmowej dostawy, jeśli go wprowadzasz,
- czas wysyłki od zamówienia, który realnie utrzymasz, także w czasie urlopu,
- sposób generowania etykiet: ręcznie u przewoźnika albo z panelu sklepu przez integrację.

Do odhaczenia: koszt i czas dostawy są widoczne na stronie produktu lub w koszyku przed złożeniem zamówienia.

## Krok 6. Przygotuj dokumenty

Sklep internetowy zawiera z klientami umowy na odległość, więc potrzebuje regulaminu, polityki prywatności i informacji o prawie odstąpienia od umowy z formularzem. Dokumenty muszą odpowiadać temu, co naprawdę robisz: opisywać Twoje formy płatności, dostawy, terminy i adres do zwrotów.

Wzór wygenerowany przez platformę jest dobrym punktem wyjścia, ale przeczytaj go w całości i dopasuj. Przy produktach regulowanych, takich jak kosmetyki, żywność czy suplementy, warto dać dokumenty do sprawdzenia prawnikowi.

Do odhaczenia: regulamin, polityka prywatności, informacja o zwrotach i reklamacjach oraz strona z dostawą są opublikowane i podlinkowane w stopce.

## Krok 7. Zrób zamówienie testowe

To najważniejszy krok, który najczęściej się pomija. Złóż prawdziwe zamówienie przez cały proces, najlepiej z innego urządzenia:

- wybierz produkt z wariantem, dodaj go do koszyka, wybierz paczkomat i zapłać,
- sprawdź, czy przyszedł e-mail z potwierdzeniem i czy nie trafił do spamu,
- zmień status zamówienia, wygeneruj etykietę, wystaw dokument sprzedaży,
- zwróć pieniądze, tak jak przy odstąpieniu od umowy.

Do odhaczenia: całe zamówienie przeszło bez ręcznych obejść, a Ty wiesz, jak obsłużysz zwrot.

## Krok 8. Opublikuj sklep i zaplanuj pierwszy tydzień

Po publikacji sklep nie zacznie sprzedawać sam. Zaplanuj, gdzie pokażesz go jako pierwszy: znajomi i ich znajomi, grupy tematyczne, media społecznościowe, newsletter, marketplace na start. Pomysły na pierwsze zamówienia zebraliśmy w poradniku [Jak zdobyć pierwszego klienta?](/blog/jak-zdobyc-pierwszego-klienta).

W pierwszym tygodniu codziennie sprawdzaj zamówienia, wiadomości i płatności. Zapisuj każde pytanie klienta, bo to gotowa lista rzeczy do dopisania w opisach produktów.

## Przykład: harmonogram otwarcia sklepu w trzy tygodnie

Poniższy plan jest przykładowy, dla osoby, która prowadzi sklep po pracy. Kolejność jest ważniejsza niż dokładne terminy.

- **Tydzień 1:** decyzje z kartki, rejestracja firmy (jeśli zakładasz), konto na platformie, dane sklepu, szablon i wygląd. Wieczorem zdjęcia pierwszych produktów.
- **Tydzień 2:** produkty z opisami, kategorie, wniosek u operatora płatności, ustawienia wysyłki, dokumenty.
- **Tydzień 3:** zamówienie testowe, poprawki, publikacja, ogłoszenie startu w trzech wybranych miejscach.

Jeśli jakiś etap się wydłuża, najczęściej jest to weryfikacja u operatora płatności albo zdjęcia. Dlatego wniosek o płatności warto złożyć w połowie, a nie na końcu.

## Jak przygotować strony informacyjne, które budują zaufanie

Klient, który trafia do nowego sklepu, nie zna Cię. Zanim zapłaci, sprawdza zwykle kilka rzeczy: kto sprzedaje, jak się skontaktować, ile kosztuje dostawa i co zrobić, gdy produkt nie pasuje. Te informacje powinny być dostępne z każdej strony sklepu, najlepiej w stopce.

- **O nas:** kilka zdań o tym, kto prowadzi sklep, skąd pochodzą produkty i dlaczego je sprzedajesz. Zdjęcie pracowni, magazynu lub właściciela działa lepiej niż ogólne hasła.
- **Kontakt:** e-mail, telefon lub formularz oraz informacja, w jakich godzinach odpowiadasz.
- **Dostawa:** przewoźnicy, ceny, czas wysyłki i próg darmowej dostawy.
- **Zwroty i reklamacje:** jak odstąpić od umowy, dokąd wysłać paczkę, kto płaci za odesłanie i w jakim terminie oddasz pieniądze.
- **Płatności:** dostępne metody i informacja, kto obsługuje płatności online.

Dobrze przygotowane strony informacyjne zmniejszają liczbę pytań w skrzynce i dają klientowi poczucie, że po drugiej stronie jest prawdziwa firma.

## Jak ustawić podstawy SEO przed publikacją

Widoczność w Google buduje się tygodniami, ale kilka rzeczy warto zrobić przed startem, bo później trudniej je poprawić:

- **Adresy produktów i kategorii** powinny być krótkie i opisowe, na przykład z nazwą produktu w rodzaju „torba-lniana-rowerowa”, a nie przypadkowy ciąg znaków.
- **Tytuł i opis dla Google** każdego produktu i kategorii napisz własnymi słowami, z nazwą, którą wpisałby klient.
- **Opisy zdjęć** (tekst alternatywny) pomagają osobom korzystającym z czytników ekranu i wyszukiwarce grafik.
- **Mapa strony** powinna być dostępna dla wyszukiwarki, a sklep zgłoszony w Google Search Console.
- **Treść kategorii:** dwa lub trzy zdania pod nazwą kategorii, które pomogą klientowi wybrać produkt.

Pełny plan działań opisujemy w poradniku [SEO sklepu internetowego – kompletny poradnik](/blog/seo-sklepu-internetowego).

## Jak zorganizować obsługę zamówień od pierwszego dnia

Nawet przy kilku zamówieniach tygodniowo warto mieć stały rytm pracy. Ustal godzinę, o której codziennie sprawdzasz nowe zamówienia, pakujesz paczki i nadajesz je. Klient, który dostaje paczkę w obiecanym terminie, częściej wraca i poleca sklep.

Przygotuj miejsce do pakowania z kartonami w kilku rozmiarach, wypełniaczem, taśmą i drukarką etykiet lub dostępem do punktu, który drukuje etykiety z kodu. Zapisz krótką instrukcję: jak sprawdzić płatność, jak zmienić status, jak wygenerować etykietę i jak oznaczyć zamówienie jako wysłane. Ta instrukcja przyda się, gdy ktoś będzie Cię zastępował w czasie urlopu albo choroby.

Ustal też zasady odpowiedzi na wiadomości. Klient nie oczekuje odpowiedzi w minutę, ale oczekuje jej tego samego lub następnego dnia roboczego. Gotowe odpowiedzi na najczęstsze pytania, na przykład o termin wysyłki czy zwrot, oszczędzają czas i pomagają zachować spójny ton.

## Co mierzyć w pierwszym miesiącu

Po starcie łatwo skupić się tylko na liczbie zamówień. Warto śledzić kilka liczb więcej:

- **liczbę odwiedzin** i ich źródła: skąd przychodzą klienci,
- **współczynnik konwersji:** jaka część odwiedzających składa zamówienie,
- **średnią wartość koszyka,**
- **porzucone koszyki** i etap, na którym klienci rezygnują,
- **pytania klientów** zebrane w jednym pliku.

Po miesiącu te dane powiedzą Ci więcej niż jakakolwiek ogólna porada: czy problemem jest ruch, oferta, cena czy proces zakupu.

## Najczęstsze błędy przy otwieraniu sklepu

- **Start bez zamówienia testowego.** Klient jako pierwszy odkrywa, że e-mail nie dochodzi albo płatność kończy się błędem.
- **Regulamin niezgodny z praktyką.** Inne formy dostawy w regulaminie niż w koszyku to częsty powód sporów.
- **Koszt dostawy widoczny dopiero w ostatnim kroku.** To jedna z najczęstszych przyczyn porzucania koszyka.
- **Zbyt wiele produktów na start.** Lepiej mieć dwadzieścia dopracowanych niż dwieście półgotowych.
- **Brak planu na ruch.** Sklep bez promocji przypomina sklep stacjonarny w bramie bez szyldu.
- **Zbyt optymistyczny czas wysyłki.** Obiecaj czas, który utrzymasz w najgorszym tygodniu, a nie w najlepszym.

## Lista kontrolna przed otwarciem

- Dane firmy i kontakt są kompletne i widoczne.
- Szablon jest dopasowany, a strona główna sprawdzona na telefonie.
- Produkty mają własne zdjęcia, opisy, ceny, stany i dane SEO.
- Płatności działają w trybie produkcyjnym.
- Koszty i czas dostawy są widoczne przed zamówieniem.
- Regulamin, polityka prywatności, informacja o zwrotach i reklamacjach są opublikowane.
- Zamówienie testowe przeszło od koszyka do zwrotu pieniędzy.
- Masz plan na pierwszy tydzień promocji.

## Jak otworzyć sklep w Sklepo

W Sklepo przejdziesz przez te kroki w jednym panelu. Przy zakładaniu sklepu podajesz nazwę, adres i branżę, a sklep dostaje startowe kategorie i podpowiedzi wariantów. Szablon wybierasz z galerii [szablonów](/szablony) i dopasowujesz w edytorze wyglądu z podglądem na telefonie. Płatności podłączasz przez Przelewy24, PayU, Tpay lub Stripe, a wysyłki przez InPost, Furgonetkę lub Apaczkę. Wzory regulaminu i polityki prywatności wygenerujesz z danymi firmy, a potem sprawdzisz i dostosujesz. Ceny planów znajdziesz w [cenniku](/cennik), a odpowiedzi na częste pytania w [centrum pomocy](/faq).

## Najczęstsze pytania

### Ile kosztuje otwarcie sklepu internetowego?

Sam sklep na platformie w abonamencie kosztuje abonament i domenę, do tego dochodzą prowizje od płatności, wysyłki, księgowość i składki, jeśli prowadzisz firmę. Największą pozycją bywa towar na start. Szczegółowe zestawienie znajdziesz w artykule [Ile kosztuje sklep internetowy?](/blog/ile-kosztuje-sklep-internetowy).

### Czy mogę otworzyć sklep, zanim dostanę umowę z operatorem płatności?

Możesz przygotować cały sklep i opublikować go z przelewem tradycyjnym, a płatności online włączyć po weryfikacji. W praktyce lepiej poczekać kilka dni, bo brak szybkich płatności obniża liczbę zamówień.

### Ile produktów potrzebuję na start?

Tyle, ile jesteś w stanie dobrze opisać i sfotografować. Dla wielu małych sklepów dobry start to kilkanaście produktów, które tworzą spójną ofertę, a nie przypadkowy zestaw.

### Co zrobić po otwarciu sklepu?

Mierz, skąd przychodzą klienci, zbieraj pytania i opinie, a po kilku tygodniach popraw opisy i ceny na podstawie danych. Równolegle buduj widoczność w Google, o czym piszemy w poradniku [SEO sklepu internetowego](/blog/seo-sklepu-internetowego).

## Źródła

- [Rejestracja firmy w CEIDG – biznes.gov.pl](https://www.biznes.gov.pl)
- [Prawa konsumenta w zakupach internetowych – UOKiK](https://prawakonsumenta.uokik.gov.pl)
- [Ustawa o prawach konsumenta – Internetowy System Aktów Prawnych](https://isap.sejm.gov.pl)
- [Ochrona danych osobowych – Urząd Ochrony Danych Osobowych](https://uodo.gov.pl)
- [Podstawy SEO – Google Search Central](https://developers.google.com/search/docs)
$body$,
        'Jak otworzyć sklep internetowy? Instrukcja krok po kroku', 'Jak otworzyć własny sklep internetowy: kolejność kroków, konfiguracja płatności i wysyłek, dokumenty, testowe zamówienie i pierwszy tydzień po starcie. Lista kontrolna.', 'PUBLISHED', false, now() - interval '0 minutes', now(), now())
ON CONFLICT (slug) DO NOTHING;

INSERT INTO platform_articles (id, slug, title, excerpt, category, cover, body, seo_title, seo_description, status, featured, published_at, created_at, updated_at)
VALUES (gen_random_uuid(), 'tani-sklep-internetowy', 'Tani sklep internetowy – jak zacząć z małym budżetem?', 'Jak uruchomić sklep internetowy przy małym budżecie, nie oszczędzając na tym, co decyduje o sprzedaży. Gdzie ciąć koszty, czego nie ciąć, przykładowy budżet startowy i najczęstsze pułapki taniego startu.', 'START', NULL, $body$Tani sklep internetowy to taki, w którym **koszty stałe są niskie, a pieniądze idą tam, gdzie wpływają na sprzedaż: w produkt, zdjęcia i opisy**. Najwięcej da się zaoszczędzić na technice i projekcie graficznym, bo gotowa platforma z szablonem zastępuje pracę programisty i projektanta. Najmniej warto oszczędzać na jakości oferty i na dokumentach, bo te błędy kosztują najdrożej.

W tym poradniku nie podajemy cenników konkretnych firm, bo zmieniają się często. Pokazujemy, jak myśleć o budżecie i jak policzyć własny.

## Gdzie naprawdę leżą koszty sklepu

Koszty sklepu dzielą się na trzy grupy:

- **Jednorazowe:** konfiguracja sklepu, logo, zdjęcia, dokumenty, pierwszy towar.
- **Stałe:** abonament platformy, domena, księgowość, składki (jeśli prowadzisz firmę), narzędzia.
- **Zmienne:** prowizje od płatności, wysyłki, opakowania, zwroty, reklama.

Przy małym budżecie najważniejsze jest, żeby koszty stałe były niskie, bo płacisz je także w miesiącu bez zamówień. Koszty zmienne rosną razem ze sprzedażą, więc wystarczy, że zmieścisz je w cenie produktu. Pełne zestawienie składników znajdziesz w artykule [Ile kosztuje sklep internetowy?](/blog/ile-kosztuje-sklep-internetowy).

## Na czym oszczędzać

- **Projekt graficzny.** Gotowy szablon z edytorem wyglądu wystarczy na start. Indywidualny projekt ma sens, gdy wiesz już, co działa, i budujesz rozpoznawalną markę. Porównanie dróg do gotowego sklepu znajdziesz w artykule [Gotowy sklep internetowy – jak wybrać najlepsze rozwiązanie?](/blog/gotowy-sklep-internetowy).
- **Programista.** Platforma w abonamencie zajmuje się serwerem, aktualizacjami i bezpieczeństwem. Nie potrzebujesz nikogo do utrzymania sklepu.
- **Logo.** Prosty znak z samego kroju pisma w kolorze marki wygląda profesjonalnie i nic nie kosztuje.
- **Plan platformy.** Zacznij od najniższego planu, który ma potrzebne Ci funkcje, i zmień go, gdy czegoś zabraknie.
- **Płatne dodatki.** Zanim kupisz aplikację lub wtyczkę, sprawdź, czy platforma nie ma tej funkcji w standardzie.
- **Zapas towaru.** Mniejsze, częstsze zamówienia u dostawcy, przedsprzedaż lub produkcja na zamówienie zamiast magazynu na rok.

## Czego nie ciąć

- **Zdjęć produktów.** Nie potrzebujesz fotografa, ale potrzebujesz czasu: dobre światło dzienne, jednolite tło, kilka ujęć każdego produktu. To największa dźwignia sprzedaży w małym sklepie.
- **Opisów.** Własny opis z wymiarami i odpowiedziami na pytania klientów jest darmowy, a pracuje latami, także w Google.
- **Dokumentów prawnych.** Regulamin skopiowany z innego sklepu może opisywać inne formy dostawy, a nawet inną firmę. Wzór dopasuj do siebie, a przy produktach regulowanych skonsultuj z prawnikiem.
- **Opakowania.** Tanie, ale bezpieczne. Uszkodzona paczka oznacza koszt wymiany i złą opinię.
- **Szybkich płatności.** BLIK i szybkie przelewy kosztują prowizję, ale bez nich wielu klientów nie dokończy zakupu.

## Przykład: budżet startowy małego sklepu

Poniższe kwoty są przykładowe i zaokrąglone. Pokazują proporcje, a nie ceny konkretnych usług, więc podstaw własne stawki.

Sklep z ręcznie robioną biżuterią, prowadzony po pracy w ramach działalności nierejestrowanej. Na start właścicielka przeznacza 2000 zł:

- materiały na pierwsze 30 sztuk biżuterii: 900 zł,
- opakowania, woreczki, karty produktu: 250 zł,
- abonament platformy i domena na pierwsze miesiące: kwota z cennika wybranej platformy,
- lampa i tło do zdjęć: 150 zł,
- rezerwa na wysyłki, zwroty i małe testy reklam: reszta budżetu.

Najważniejsze w tym przykładzie jest to, że ponad połowa pieniędzy idzie w produkt i jego prezentację, a technika jest kosztem miesięcznym, a nie jednorazową inwestycją w projekt. Rezerwa chroni przed sytuacją, w której pierwszy zwrot albo uszkodzona paczka blokuje dalszą sprzedaż.

## Sprzedaż bez zamrażania pieniędzy w towarze

Przy małym budżecie największym kosztem jest zwykle zapas. Są sposoby, żeby go ograniczyć:

- **Przedsprzedaż** z jasnym terminem wysyłki. Klient płaci teraz, Ty zamawiasz materiał lub towar pod konkretne zamówienia.
- **Produkcja na zamówienie**, jeśli robisz produkty sam. Pamiętaj o informacji o czasie realizacji przed zakupem.
- **Dropshipping lub nadruk na zamówienie**, gdzie towar wysyła dostawca. Marża jest niższa, a odpowiedzialność wobec klienta zostaje po Twojej stronie.
- **Mała pierwsza seria** i domówienia tego, co się sprzedaje.

Więcej o tych modelach piszemy w poradniku [Jak założyć sklep internetowy bez magazynu?](/blog/sklep-internetowy-bez-magazynu).

## Tanie kanały pozyskania klientów

Płatna reklama może szybko zjeść mały budżet. Na start lepiej sprawdzają się kanały, które kosztują głównie czas:

- **sieć kontaktów** i polecenia pierwszych klientów,
- **grupy i fora tematyczne**, w których pomagasz, a nie spamujesz linkami,
- **media społecznościowe** z treściami pokazującymi produkt w użyciu i proces powstawania,
- **bezpłatne wyniki w Google Zakupach** po podłączeniu pliku produktowego,
- **poradniki na blogu sklepu**, które przyciągają ruch z wyszukiwarki miesiącami,
- **newsletter** od pierwszego dnia.

Plan na pierwszy miesiąc znajdziesz w artykule [Jak zdobyć pierwszego klienta?](/blog/jak-zdobyc-pierwszego-klienta).

## Pułapki pozornie taniego startu

- **Darmowy sklep z ograniczeniami.** Brak własnej domeny, reklamy platformy, wysoka prowizja od sprzedaży albo brak eksportu danych mogą kosztować więcej niż abonament. Piszemy o tym w artykule [Darmowy sklep internetowy – czy naprawdę się opłaca?](/blog/darmowy-sklep-internetowy).
- **Tani hosting i darmowe oprogramowanie** bez kogoś, kto je aktualizuje. Pierwsza awaria albo włamanie kosztują więcej niż rok abonamentu.
- **Najtańszy dostawca** bez próbki. Reklamacje i zwroty szybko zjadają oszczędność.
- **Najniższa cena na rynku.** Konkurowanie ceną z dużymi sklepami przy małej skali kończy się pracą za darmo.
- **Brak rezerwy.** Pierwszy zwrot, uszkodzona paczka albo opóźnienie dostawy towaru mogą zatrzymać sklep, jeśli wszystkie pieniądze poszły w zapas.

## Jak zrobić dobre zdjęcia produktów bez fotografa

Zdjęcia to miejsce, w którym mały budżet najłatwiej nadrobić czasem. Wystarczy telefon z dobrym aparatem, światło dzienne i kilka prostych zasad:

- **Światło:** fotografuj przy oknie, w dzień, bez bezpośredniego słońca. Białą kartką lub tekturą po drugiej stronie produktu rozjaśnisz cienie.
- **Tło:** jednolite, jasne, takie samo dla wszystkich produktów. Brystol wygięty w łuk od ściany do blatu daje tło bez widocznej krawędzi.
- **Stabilność:** statyw lub podparcie telefonu zapobiegnie poruszonym zdjęciom.
- **Ujęcia:** całość z przodu, bok lub tył, detal materiału, produkt w dłoni albo na osobie dla skali, produkt w użyciu.
- **Spójność:** te same proporcje kadru i podobna odległość od produktu na wszystkich zdjęciach.

Zrób najpierw zdjęcia jednego produktu, wgraj je do sklepu i obejrzyj na telefonie. Dopiero gdy wyglądają dobrze, sfotografuj resztę w tych samych ustawieniach.

## Jak pisać opisy, które sprzedają

Opis produktu nie musi być długi, ale musi odpowiadać na pytania, które klient zadałby w sklepie stacjonarnym. Prosty układ, który sprawdza się w większości branż:

- **pierwsze zdanie:** dla kogo jest produkt i jaki problem rozwiązuje,
- **najważniejsze cechy:** materiał, wymiary, pojemność, waga,
- **zastosowanie:** gdzie i jak go używać,
- **pielęgnacja lub przechowywanie,**
- **co jest w zestawie** i czego w nim nie ma.

Zbieraj pytania od pierwszych klientów i dopisuj odpowiedzi do opisów. Po kilku tygodniach opisy będą lepsze niż u konkurencji, która skopiowała tekst od producenta.

## Jak policzyć, ile możesz wydać na reklamę

Zanim wydasz pierwszą złotówkę na reklamę, policz, ile możesz zapłacić za jedno zamówienie, żeby nie dokładać do sprzedaży. Prosty sposób:

- policz marżę na zamówieniu: cena netto minus koszt produktu, opakowania, płatności i części wysyłki,
- zdecyduj, jaką część tej marży możesz przeznaczyć na pozyskanie klienta.

### Przykład: limit kosztu reklamy

Liczby są przykładowe. Średnie zamówienie to 90 zł netto, koszt produktu i opakowania 35 zł, płatność i dopłata do wysyłki 8 zł. Marża wynosi 47 zł. Jeśli chcesz zostawić sobie co najmniej 25 zł, na reklamę możesz przeznaczyć do 22 zł na jedno zamówienie. Jeśli testowa kampania za 200 zł przyniesie 5 zamówień, koszt jednego to 40 zł, czyli za dużo. Zanim zwiększysz budżet, popraw kampanię, stronę produktu albo wybierz inny kanał.

Przy małym budżecie lepiej robić krótkie testy po kilkadziesiąt złotych i wyciągać wnioski niż wydać całą kwotę na jedną kampanię.

## Jak rozwijać sklep krok po kroku

Mały budżet nie oznacza, że sklep zostanie mały. Oznacza, że rośnie z pieniędzy, które zarabia. Praktyczna kolejność inwestycji wygląda często tak:

- najpierw lepsze zdjęcia i opisy produktów, które już się sprzedają,
- potem większa partia towaru, który sprzedaje się najlepiej, często w lepszej cenie hurtowej,
- następnie stały, niewielki budżet na reklamę z policzonym limitem kosztu zamówienia,
- na końcu rozszerzenie oferty o produkty uzupełniające.

Każdą inwestycję oceniaj po kilku tygodniach. Jeśli nie przynosi efektu, wróć do poprzedniego kroku, zamiast dokładać pieniędzy.

## Najczęstsze błędy przy małym budżecie

- Wydanie całego budżetu na projekt sklepu przed sprawdzeniem, czy produkt się sprzedaje.
- Kupowanie płatnych dodatków „na zapas”.
- Oszczędzanie na zdjęciach, które decydują o zakupie.
- Reklama bez policzonej marży i bez wiedzy, ile możesz zapłacić za jedno zamówienie.
- Brak oddzielenia pieniędzy sklepu od domowego budżetu, przez co trudno ocenić, czy sklep zarabia.

## Tani start w Sklepo

Sklepo działa w abonamencie: nie płacisz za projekt ani programistę, a w planie masz hosting, aktualizacje i szablony z edytorem wyglądu. Płatności, wysyłki, kody rabatowe, newsletter z potwierdzeniem zapisu i pliki produktowe do Google Zakupów są w panelu, bez płatnych wtyczek do każdej funkcji. Aktualne ceny i limity planów znajdziesz w [cenniku](/cennik), a pytania o plany i rozliczenia w [centrum pomocy](/faq).

## Najczęstsze pytania

### Jaki jest najtańszy sposób na sklep internetowy?

Najtańszy w kosztach stałych jest zwykle najniższy plan platformy w abonamencie z gotowym szablonem albo sprzedaż na marketplace. Pamiętaj jednak o prowizjach: marketplace nie ma abonamentu lub ma niski, ale pobiera prowizję od każdej sprzedaży.

### Czy da się otworzyć sklep bez pieniędzy?

Bez żadnych pieniędzy trudno, bo potrzebujesz przynajmniej produktu, opakowań i abonamentu lub prowizji. Z bardzo małym budżetem da się zacząć od przedsprzedaży, produkcji na zamówienie albo sprzedaży kilku sztuk na marketplace, żeby sfinansować kolejne kroki.

### Kiedy warto zainwestować więcej?

Gdy masz dane: wiesz, które produkty się sprzedają, skąd przychodzą klienci i ile możesz wydać na pozyskanie jednego zamówienia. Wtedy inwestycja w zapas, reklamę czy projekt graficzny ma uzasadnienie, a nie jest zgadywaniem.

### Czy tani sklep będzie wyglądał nieprofesjonalnie?

Nie musi. Profesjonalny wygląd zależy bardziej od spójnych zdjęć, czytelnych opisów i kompletnych informacji o dostawie i zwrotach niż od indywidualnego projektu.

## Źródła

- [Działalność nierejestrowana i zakładanie firmy – biznes.gov.pl](https://www.biznes.gov.pl)
- [Ulga na start i preferencyjne składki – Zakład Ubezpieczeń Społecznych](https://www.zus.pl)
- [Prawa konsumenta przy zwrotach i reklamacjach – UOKiK](https://prawakonsumenta.uokik.gov.pl)
- [Google Merchant Center – bezpłatne informacje o produktach](https://support.google.com/merchants)
$body$,
        'Tani sklep internetowy – jak zacząć z małym budżetem', 'Tani sklep internetowy: na czym oszczędzać, a na czym nie, przykładowy budżet na start, sprzedaż bez zapasu towaru i pułapki pozornie tanich rozwiązań.', 'PUBLISHED', false, now() - interval '1 minutes', now(), now())
ON CONFLICT (slug) DO NOTHING;

INSERT INTO platform_articles (id, slug, title, excerpt, category, cover, body, seo_title, seo_description, status, featured, published_at, created_at, updated_at)
VALUES (gen_random_uuid(), 'darmowy-sklep-internetowy', 'Darmowy sklep internetowy – czy naprawdę się opłaca?', '„Darmowy sklep” zwykle oznacza darmowy start z ograniczeniami albo darmowe oprogramowanie, za którego utrzymanie płacisz sam. Sprawdzamy, gdzie są ukryte koszty, kiedy darmowe rozwiązanie ma sens i jak policzyć, co się opłaca.', 'START', NULL, $body$Całkowicie darmowy sklep internetowy w praktyce nie istnieje. **„Darmowy” oznacza zwykle jedno z trzech: darmowy plan platformy z ograniczeniami i prowizją, darmowe oprogramowanie open source, za którego hosting i utrzymanie płacisz sam, albo sprzedaż na marketplace bez abonamentu, ale z prowizją od każdej transakcji.** Każde z tych rozwiązań może mieć sens, ale tylko wtedy, gdy policzysz, ile naprawdę kosztuje.

Uprzedzamy: to blog Sklepo, a Sklepo nie jest darmowe, działa w abonamencie. Dlatego piszemy uczciwie także o sytuacjach, w których darmowe rozwiązanie będzie dla Ciebie lepsze.

## Trzy rodzaje „darmowych” sklepów

### 1. Darmowy plan platformy

Niektóre platformy oferują bezpłatny plan albo bezterminowe konto z ograniczeniami. Typowe ograniczenia to:

- adres w domenie platformy zamiast własnej domeny,
- logo lub reklama platformy w sklepie,
- limit liczby produktów lub zamówień,
- prowizja od każdej sprzedaży, często wyższa niż w płatnych planach,
- brak części funkcji, na przykład kodów rabatowych, integracji czy eksportu danych.

Model biznesowy jest prosty: platforma zarabia na prowizji albo na tym, że wraz ze wzrostem sklepu przejdziesz na płatny plan.

### 2. Darmowe oprogramowanie open source

Oprogramowanie sklepu możesz pobrać bez opłat licencyjnych, ale musisz je gdzieś zainstalować i utrzymywać. Płacisz za hosting i domenę, często za płatne moduły i szablony, a przede wszystkim za czas: aktualizacje bezpieczeństwa, kopie zapasowe, naprawę konfliktów po aktualizacjach. Jeśli nie robisz tego sam, płacisz programiście.

### 3. Marketplace bez abonamentu

Na wielu marketplace'ach możesz wystawiać produkty bez stałej opłaty albo z niską opłatą, ale płacisz prowizję od sprzedaży i działasz według zasad platformy. Klient pozostaje klientem marketplace'u, a nie Twoim. Porównanie znajdziesz w artykule [Własny sklep internetowy czy Allegro – co wybrać?](/blog/wlasny-sklep-czy-allegro).

## Ukryte koszty darmowych rozwiązań

- **Prowizja od sprzedaży.** Przy małej sprzedaży jest niewidoczna, przy rosnącej szybko przewyższa abonament.
- **Brak własnej domeny.** Adres w domenie platformy jest trudniejszy do zapamiętania i budowania marki. Zmiana adresu później oznacza przekierowania i ryzyko utraty pozycji w Google.
- **Płatne dodatki.** Darmowa baza z płatnymi modułami do płatności, wysyłek i faktur może kosztować więcej niż płatny plan z tymi funkcjami w standardzie.
- **Czas.** Godziny spędzone na konfiguracji, aktualizacjach i obejściach to koszt, nawet jeśli nie płacisz nikomu.
- **Bezpieczeństwo.** Nieaktualizowane oprogramowanie to ryzyko wycieku danych klientów, za które odpowiadasz jako administrator danych.
- **Koszt wyjścia.** Jeśli darmowy plan nie pozwala wyeksportować produktów i klientów, przeprowadzka będzie trudna.

## Przykład: kiedy darmowy plan przestaje być darmowy

Poniższe liczby są przykładowe i służą pokazaniu metody. Podstaw prowizje i ceny z cenników platform, które porównujesz.

Platforma A ma darmowy plan z prowizją 3% od każdej sprzedaży. Platforma B kosztuje 100 zł miesięcznie bez prowizji od sprzedaży. W obu przypadkach płacisz dodatkowo operatorowi płatności, więc tę opłatę pomijamy.

- Przy sprzedaży 1000 zł miesięcznie platforma A kosztuje 30 zł, a B 100 zł. Darmowy plan jest tańszy.
- Przy sprzedaży 3333 zł miesięcznie obie kosztują tyle samo, około 100 zł.
- Przy sprzedaży 8000 zł miesięcznie platforma A kosztuje 240 zł, a B nadal 100 zł.

Punkt, w którym płatny plan staje się tańszy, liczysz prosto: abonament podzielony przez prowizję procentową. W przykładzie to 100 zł podzielone przez 0,03, czyli około 3333 zł sprzedaży miesięcznie. Jeśli planujesz przekroczyć ten próg w ciągu kilku miesięcy, warto od razu policzyć koszt przeprowadzki.

## Kiedy darmowe rozwiązanie ma sens

- **Test pomysłu.** Chcesz sprawdzić, czy ktokolwiek kupi Twój produkt, zanim zainwestujesz w cokolwiek.
- **Bardzo mała, okazjonalna sprzedaż**, na przykład kilka sztuk rękodzieła w miesiącu.
- **Masz kompetencje techniczne** i lubisz zajmować się serwerem, a Twój czas jest tańszy niż abonament.
- **Sprzedajesz głównie na marketplace** i nie planujesz budować własnej marki.

## Kiedy lepiej zapłacić

- Gdy budujesz markę i chcesz mieć własną domenę od pierwszego dnia.
- Gdy sprzedaż rośnie i prowizja przewyższa abonament.
- Gdy potrzebujesz polskich płatności, przewoźników i faktur bez płatnych dodatków.
- Gdy chcesz mieć pewność, że ktoś inny odpowiada za aktualizacje i bezpieczeństwo serwera.
- Gdy zależy Ci na pełnym eksporcie danych i swobodzie zmiany platformy.

## Ile naprawdę kosztuje darmowe oprogramowanie sklepu

Darmowe oprogramowanie open source jest często wybierane przez osoby, które chcą mieć pełną kontrolę. Warto rozpisać, co składa się na jego koszt w praktyce:

- **Hosting:** serwer musi obsłużyć ruch w szczytach sprzedaży, na przykład w okresie świątecznym. Najtańsze pakiety bywają za słabe dla sklepu.
- **Domena i certyfikat SSL:** certyfikat bywa bezpłatny, ale ktoś musi go skonfigurować i pilnować odnowienia.
- **Szablon:** darmowe szablony są dostępne, ale często potrzebują dopracowania. Płatne szablony mają licencję na jedną domenę lub rok aktualizacji.
- **Moduły:** płatności, przewoźnicy, faktury, porównywarki, kody rabatowe. Każdy moduł to osobny dostawca, licencja i aktualizacje.
- **Aktualizacje:** oprogramowanie, moduły i szablon trzeba aktualizować, a każda aktualizacja może wywołać konflikt.
- **Kopie zapasowe:** konfiguracja, przechowywanie i, co najważniejsze, regularne sprawdzanie, czy kopię da się przywrócić.
- **Bezpieczeństwo:** monitorowanie luk, silne hasła, ograniczenie dostępu do panelu.

Jeśli masz umiejętności techniczne i lubisz tę pracę, to rozsądny wybór. Jeśli każdą z tych rzeczy musisz zlecać, policz koszt programisty w skali roku i porównaj z abonamentem.

## Odpowiedzialność za dane klientów

Niezależnie od tego, czy sklep jest darmowy, czy płatny, jako sprzedawca jesteś administratorem danych osobowych klientów. Odpowiadasz za to, żeby były przetwarzane zgodnie z RODO i odpowiednio zabezpieczone.

W darmowym planie platformy dane przetwarza dostawca, więc powinien udostępnić umowę powierzenia przetwarzania danych. Sprawdź, czy ją masz i gdzie przechowywane są dane. Przy samodzielnym hostingu odpowiadasz za bezpieczeństwo serwera, aktualizacje i kopie zapasowe. Wyciek danych może oznaczać obowiązek zgłoszenia naruszenia do Prezesa UODO i powiadomienia klientów.

Te obowiązki nie znikają przy darmowym rozwiązaniu. Często są nawet trudniejsze do spełnienia, bo mniej rzeczy dzieje się automatycznie.

## Jak przetestować pomysł bez kosztów stałych

Jeśli głównym powodem wyboru darmowego rozwiązania jest test pomysłu, rozważ też inne drogi, które nie wymagają budowania sklepu:

- **Przedsprzedaż w mediach społecznościowych:** pokazujesz prototyp i zbierasz zamówienia z zaliczką albo zapisy na listę.
- **Sprzedaż na marketplace:** wystawiasz kilka ofert i sprawdzasz, czy ktoś kupuje w Twojej cenie.
- **Targi i kiermasze:** rozmowa z klientem twarzą w twarz daje informacje, których nie dostaniesz z internetu.
- **Okres próbny płatnej platformy:** jeśli platforma go oferuje, sprawdzisz pełne funkcje bez kosztu.

Wynik testu pomoże zdecydować, czy inwestować w sklep, i jaki plan wybrać.

## Lista kontrolna przed wyborem darmowego rozwiązania

- Znam prowizję od sprzedaży i wiem, przy jakim obrocie przewyższy abonament.
- Wiem, czy mogę podłączyć własną domenę.
- Sprawdziłem, które funkcje są płatne osobno.
- Mogę wyeksportować produkty, klientów i zamówienia.
- Wiem, kto odpowiada za aktualizacje i bezpieczeństwo.
- Mam umowę powierzenia danych z dostawcą platformy.

## Co zrobić, gdy wyrośniesz z darmowego planu

Jeśli zaczynasz od darmowego rozwiązania, zaplanuj od razu, kiedy i jak z niego wyjdziesz. Ustal próg, na przykład miesięczną sprzedaż, przy której prowizja przewyższy abonament, albo liczbę produktów, przy której limit zacznie przeszkadzać. Gdy go osiągniesz, nie odkładaj decyzji o kolejne miesiące, bo każdy miesiąc to wyższa prowizja i więcej danych do przeniesienia.

Przeprowadzkę przygotuj w kilku krokach:

- wyeksportuj produkty, klientów i, jeśli to możliwe, historię zamówień,
- zapisz adresy wszystkich produktów i kategorii, które mają ruch z Google,
- przenieś dane do nowego sklepu i sprawdź je na próbce produktów,
- ustaw przekierowania 301 ze starych adresów na nowe,
- poinformuj stałych klientów, na przykład w newsletterze, o nowym adresie.

Im wcześniej zaczniesz korzystać z własnej domeny, tym łatwiejsza będzie zmiana platformy, bo adres sklepu pozostanie ten sam.

## Najczęstsze błędy

- **Wybór tylko dlatego, że darmowe.** Bez porównania prowizji, funkcji i kosztu wyjścia.
- **Budowanie marki na adresie w cudzej domenie.** Późniejsza zmiana adresu kosztuje pracę i ruch.
- **Pomijanie bezpieczeństwa** przy samodzielnym hostingu.
- **Brak eksportu danych.** Sprawdź go przed startem, a nie przed przeprowadzką.

## Darmowy sklep a Sklepo

Sklepo nie ma darmowego planu na zawsze: działa w abonamencie, a w cenie są hosting, aktualizacje, szablony z edytorem i polskie integracje. Jeśli plany mają okres próbny, sprawdzisz sklep przed pierwszą płatnością. Szczegóły, w tym to, czy pobieramy prowizję od sprzedaży, znajdziesz w [cenniku](/cennik) i w [centrum pomocy](/faq). Jeśli na początek wolisz darmowy marketplace, to rozsądny wybór do testu pomysłu, a własny sklep możesz uruchomić, gdy sprzedaż się ustabilizuje.

## Najczęstsze pytania

### Czy darmowy sklep może mieć własną domenę?

To zależy od platformy. Wiele darmowych planów pozwala tylko na adres w domenie platformy, a własna domena jest dostępna w płatnych planach. Sprawdź to przed startem, bo zmiana adresu później wymaga przekierowań.

### Czy darmowy sklep jest legalny?

Tak, sam sklep jest legalny. Obowiązki sprzedawcy są jednak takie same jak w płatnym: regulamin, polityka prywatności, prawo odstąpienia od umowy, reklamacje i obowiązki podatkowe.

### Czy WordPress z wtyczką sklepu jest darmowy?

Oprogramowanie jest bezpłatne, ale potrzebujesz hostingu, domeny, często płatnych rozszerzeń i kogoś, kto dba o aktualizacje i bezpieczeństwo. Policz ten koszt razem z czasem, zanim uznasz rozwiązanie za darmowe.

### Jak przejść z darmowego planu na płatną platformę?

Wyeksportuj produkty i klientów, przenieś je do nowego sklepu i ustaw przekierowania 301 ze starych adresów na nowe. Plan przeprowadzki opisujemy w poradniku [Jak przenieść sklep internetowy?](/blog/jak-przeniesc-sklep-internetowy).

## Źródła

- [Obowiązki administratora danych – Urząd Ochrony Danych Osobowych](https://uodo.gov.pl)
- [Prawa konsumenta w zakupach internetowych – UOKiK](https://prawakonsumenta.uokik.gov.pl)
- [Przenoszenie witryny ze zmianą adresów URL – Google Search Central](https://developers.google.com/search/docs/crawling-indexing/site-move-with-url-changes)
- [Zakładanie i prowadzenie firmy – biznes.gov.pl](https://www.biznes.gov.pl)
$body$,
        'Darmowy sklep internetowy – czy to się opłaca?', 'Darmowy sklep internetowy: darmowe plany, open source i marketplace. Ukryte koszty, prowizje, ograniczenia i przykład porównania z płatnym abonamentem.', 'PUBLISHED', false, now() - interval '2 minutes', now(), now())
ON CONFLICT (slug) DO NOTHING;

INSERT INTO platform_articles (id, slug, title, excerpt, category, cover, body, seo_title, seo_description, status, featured, published_at, created_at, updated_at)
VALUES (gen_random_uuid(), 'sklep-internetowy-na-abonament', 'Sklep internetowy na abonament – zalety i wady', 'Sklep w modelu SaaS to wygoda i przewidywalne koszty, ale też zależność od dostawcy i jego zasad. Zestawiamy zalety i wady, pokazujemy, co sprawdzić w umowie, i liczymy przykładowe porównanie z własnym oprogramowaniem.', 'START', NULL, $body$Sklep internetowy na abonament to model, w którym **płacisz platformie stałą opłatę miesięczną lub roczną, a ona zapewnia oprogramowanie, serwer, aktualizacje, bezpieczeństwo i część integracji**. Ten model nazywa się SaaS (software as a service). Jego największą zaletą jest to, że możesz zająć się sprzedażą zamiast techniką. Największą wadą jest zależność od dostawcy: jego cennika, funkcji i zasad.

Ten artykuł pisze zespół platformy działającej w abonamencie, więc tym bardziej staramy się uczciwie pokazać obie strony. Szersze porównanie typów platform znajdziesz w poradniku [Jaka platforma do sklepu internetowego?](/blog/jaka-platforma-do-sklepu-internetowego).

## Jak działa sklep w abonamencie

Zakładasz konto, wybierasz plan i budujesz sklep w panelu przez przeglądarkę. Nie instalujesz niczego na serwerze. Dostawca:

- utrzymuje serwery i dba o dostępność sklepu,
- aktualizuje oprogramowanie i łata luki bezpieczeństwa,
- zapewnia certyfikat SSL i kopie zapasowe,
- rozwija funkcje i integracje, z których korzystasz bez programisty.

Ty odpowiadasz za treść sklepu: produkty, ceny, zdjęcia, dokumenty, obsługę zamówień i klientów. Prawnie to Ty jesteś sprzedawcą i administratorem danych klientów, a platforma przetwarza je w Twoim imieniu na podstawie umowy powierzenia.

## Zalety sklepu na abonament

- **Szybki start.** Sklep z gotowym szablonem możesz uruchomić w kilka dni, a nawet w jeden dzień, jeśli masz przygotowane produkty i dokumenty.
- **Przewidywalne koszty.** Wiesz, ile zapłacisz w każdym miesiącu, bez nagłych faktur za naprawę po aktualizacji.
- **Brak utrzymania technicznego.** Aktualizacje, bezpieczeństwo i kopie zapasowe są po stronie dostawcy.
- **Gotowe integracje.** Płatności, przewoźnicy, faktury, porównywarki cen i marketplace są zwykle dostępne w panelu.
- **Skalowanie.** Gdy rośnie liczba zamówień, nie musisz zmieniać serwera. Zmieniasz najwyżej plan.
- **Nowe funkcje bez wdrożeń.** Platforma rozwija produkt dla wszystkich klientów jednocześnie.

## Wady sklepu na abonament

- **Zależność od dostawcy.** Zmiana cennika, wycofanie funkcji lub zakończenie działalności platformy wpływa bezpośrednio na Twój sklep.
- **Ograniczona elastyczność.** Nie zmienisz dowolnie kodu. Nietypowy proces zakupowy może być trudny albo niemożliwy.
- **Koszt w długim okresie.** Abonament płacisz co miesiąc, także w miesiącach słabej sprzedaży.
- **Możliwe prowizje.** Niektóre platformy pobierają dodatkowo procent od sprzedaży, zwłaszcza w niższych planach.
- **Płatne dodatki.** W części platform integracje lub szablony są płatne osobno, więc realny koszt jest wyższy niż cena planu.
- **Koszt przeprowadzki.** Jeśli eksport danych jest ograniczony, zmiana platformy wymaga dużo pracy.

## Abonament a własne oprogramowanie

Alternatywą jest oprogramowanie instalowane na własnym serwerze (open source lub licencja) albo sklep pisany na zamówienie. Daje pełną kontrolę nad kodem, ale przenosi na Ciebie hosting, aktualizacje, bezpieczeństwo i wsparcie techniczne.

Model abonamentowy zwykle lepiej pasuje, gdy:

- prowadzisz mały lub średni sklep bez własnego zespołu technicznego,
- Twój proces sprzedaży jest typowy: koszyk, płatność, wysyłka, zwrot,
- chcesz szybko wystartować i testować ofertę.

Własne oprogramowanie lepiej pasuje, gdy masz nietypowe potrzeby (rozbudowane konfiguratory, integracje z systemami produkcyjnymi), zespół techniczny lub budżet na stałą opiekę programisty.

## Przykład: porównanie kosztów w skali roku

Liczby są przykładowe i zaokrąglone, żeby pokazać metodę. Podstaw stawki z ofert, które naprawdę porównujesz.

Właściciel sklepu porównuje dwa warianty na rok:

- **Wariant A, abonament:** 12 opłat miesięcznych po 150 zł, czyli 1800 zł rocznie. Bez prowizji od sprzedaży, z integracjami w cenie.
- **Wariant B, własne oprogramowanie:** hosting 600 zł rocznie, płatne moduły i szablon 900 zł jednorazowo, opieka programisty przy aktualizacjach 6 godzin rocznie po 150 zł, czyli 900 zł. Razem 2400 zł w pierwszym roku.

W drugim roku wariant B może być tańszy, bo moduły są już kupione. Ale wystarczy jedna awaria po aktualizacji, która wymaga kilku dodatkowych godzin pracy, żeby porównanie się odwróciło. W kalkulacji warto też uwzględnić własny czas: godziny poświęcone technice to godziny, których nie poświęcasz na sprzedaż.

## Co sprawdzić przed wyborem platformy w abonamencie

- **Pełna cena:** plan, prowizje od sprzedaży, płatne dodatki, opłaty za dodatkowych użytkowników lub produkty.
- **Okres rozliczenia:** miesięczny czy roczny, zasady zmiany planu i wypowiedzenia.
- **Eksport danych:** czy wyeksportujesz produkty, klientów i zamówienia w otwartym formacie, na przykład CSV.
- **Własna domena:** czy jest dostępna w Twoim planie.
- **Polskie integracje:** operatorzy płatności, przewoźnicy, faktury, porównywarki.
- **Umowa powierzenia danych:** kto przetwarza dane klientów i gdzie.
- **Bezpieczeństwo konta:** logowanie dwuetapowe, role zespołu, dziennik zdarzeń.
- **Wsparcie:** kanał kontaktu, język, czas odpowiedzi.

## Bezpieczeństwo w modelu abonamentowym

W sklepie na abonament dostawca odpowiada za bezpieczeństwo serwera i oprogramowania, ale część odpowiedzialności zostaje po Twojej stronie. Najczęstszą drogą do włamania nie jest luka w platformie, tylko przejęte hasło do panelu.

- **Logowanie dwuetapowe:** włącz je dla siebie i dla każdego członka zespołu.
- **Osobne konta:** każda osoba loguje się na własne konto, nigdy na wspólne hasło.
- **Role i uprawnienia:** osoba pakująca zamówienia nie potrzebuje dostępu do płatności i ustawień.
- **Dziennik zdarzeń:** sprawdzaj od czasu do czasu, kto i kiedy zmieniał ustawienia.
- **Usuwanie dostępów:** gdy współpraca się kończy, usuń konto tej osoby tego samego dnia.

Dane klientów, do których ma dostęp zespół, to dane, za które odpowiadasz jako administrator. Proste zasady dostępu ograniczają ryzyko i ułatwiają wykazanie, że dbasz o ich ochronę.

## Jak testować platformę przed decyzją

Większość platform pozwala sprawdzić panel przed pierwszą płatnością, w okresie próbnym albo w wersji demonstracyjnej. Wykorzystaj ten czas na konkretne zadania, a nie tylko na oglądanie szablonów:

- dodaj trzy prawdziwe produkty, w tym jeden z wariantami,
- dopasuj szablon do swoich zdjęć i obejrzyj go na telefonie,
- sprawdź, jak wygląda koszyk i proces zamówienia z perspektywy klienta,
- przejrzyj, jak dodaje się kod rabatowy, stronę informacyjną i wpis na blogu,
- znajdź eksport produktów i klientów,
- zadaj pytanie wsparciu i zobacz, jak szybko i konkretnie odpowiada.

Po takim teście wiesz więcej niż po przeczytaniu kilku porównań. Zapisz, co było proste, a co wymagało szukania w dokumentacji.

## Jak przygotować się na zmiany po stronie dostawcy

Zależność od dostawcy jest największą wadą modelu abonamentowego, ale da się ją ograniczyć:

- **Regularny eksport danych.** Raz w miesiącu wyeksportuj produkty i klientów do CSV i przechowuj kopię u siebie.
- **Własna domena.** Gdy domena jest Twoja, zmiana platformy nie zmienia adresu, pod którym znają Cię klienci.
- **Własne treści.** Zdjęcia i opisy trzymaj także w swoim archiwum, nie tylko w panelu platformy.
- **Znajomość warunków.** Przeczytaj regulamin dotyczący zmian cennika, okresu wypowiedzenia i przechowywania danych po rezygnacji.
- **Mapa adresów.** Zapisuj adresy najważniejszych stron, żeby przy przeprowadzce ustawić przekierowania.

### Przykład: koszt przeprowadzki z dobrym i złym przygotowaniem

Przykład poglądowy. Sklep z 300 produktami zmienia platformę. Jeśli właściciel ma aktualny eksport CSV, własną domenę i listę adresów, przeprowadzka to głównie import danych, dopasowanie szablonu i ustawienie przekierowań. Jeśli eksport nie był możliwy, a sklep działał na adresie w domenie platformy, trzeba ręcznie przepisać produkty, a ruch z Google zaczyna się częściowo od nowa. Różnica w nakładzie pracy może być wielokrotna.

## Lista kontrolna przed podpisaniem abonamentu

- Policzyłem pełny koszt w skali roku, z prowizjami i dodatkami.
- Przetestowałem panel na własnych produktach.
- Wiem, jak wyeksportować dane i robię to regularnie.
- Domena jest zarejestrowana na mnie.
- Mam umowę powierzenia przetwarzania danych.
- Włączyłem logowanie dwuetapowe i ustawiłem role zespołu.

## Abonament miesięczny, roczny czy z prowizją

Platformy rozliczają się w różny sposób i warto rozumieć, co oznacza każdy model:

- **Abonament miesięczny:** najwyższa elastyczność. Możesz zmienić plan lub zrezygnować bez długiego zobowiązania. Zwykle najdroższy w przeliczeniu na rok.
- **Abonament roczny:** zwykle niższy koszt w przeliczeniu na miesiąc, ale płacisz z góry i wiążesz się na dłużej. Dobry wybór, gdy wiesz, że zostajesz na platformie.
- **Niski abonament z prowizją od sprzedaży:** tani na start, droższy przy rosnącej sprzedaży. Policz punkt, w którym prowizja przewyższy różnicę w cenie planów.
- **Plany z limitami:** limit produktów, zamówień, użytkowników lub sklepów. Sprawdź, co się dzieje po przekroczeniu limitu: automatyczna zmiana planu, dopłata czy blokada.

Najrozsądniej wybrać plan, który odpowiada obecnej skali, i sprawdzić, jak łatwo przejść na wyższy, gdy sklep urośnie.

## Najczęstsze błędy przy wyborze abonamentu

- Porównywanie tylko ceny planu bez prowizji i płatnych dodatków.
- Wybór najwyższego planu „na zapas”, zanim wiesz, czego potrzebujesz.
- Brak sprawdzenia eksportu danych przed startem.
- Budowanie sklepu na adresie w domenie platformy, gdy planujesz własną markę.
- Brak włączonego logowania dwuetapowego do panelu, w którym są dane klientów.

## Abonament w Sklepo

Sklepo działa w modelu abonamentowym. W planie masz hosting, aktualizacje, szablony z edytorem, płatności przez Przelewy24, PayU, Tpay i Stripe, wysyłki przez InPost, Furgonetkę i Apaczkę, faktury przez Fakturownię oraz pliki produktowe do Google Zakupów, Ceneo i Meta. Eksportujesz produkty i klientów do CSV, a panel zabezpieczysz logowaniem dwuetapowym i rolami zespołu. Aktualne ceny, okresy rozliczeń i limity planów znajdziesz w [cenniku](/cennik), a zasady zmiany i rezygnacji z planu w [centrum pomocy](/faq).

## Najczęstsze pytania

### Czy sklep na abonament należy do mnie?

Należą do Ciebie treści, dane produktów, klientów i zamówień oraz Twoja marka i domena. Oprogramowanie należy do dostawcy. Dlatego tak ważny jest eksport danych, który pozwala przenieść sklep w inne miejsce.

### Co się stanie, gdy przestanę płacić abonament?

To zależy od regulaminu platformy. Zwykle sklep zostaje wyłączony dla klientów, a dane są przechowywane przez określony czas. Sprawdź te zasady przed wyborem i regularnie eksportuj dane.

### Czy abonament roczny się opłaca?

Bywa tańszy w przeliczeniu na miesiąc, ale wiąże Cię na dłużej. Na początku często lepszy jest plan miesięczny, a roczny wtedy, gdy wiesz już, że zostajesz na platformie.

### Czy mogę przenieść sklep z abonamentu na inną platformę?

Tak, jeśli wyeksportujesz dane i ustawisz przekierowania adresów. Plan przeprowadzki opisujemy w poradniku [Jak przenieść sklep internetowy?](/blog/jak-przeniesc-sklep-internetowy).

## Źródła

- [Powierzenie przetwarzania danych – Urząd Ochrony Danych Osobowych](https://uodo.gov.pl)
- [RODO – rozporządzenie 2016/679 w EUR-Lex](https://eur-lex.europa.eu/eli/reg/2016/679/oj)
- [Prawa konsumenta w zakupach internetowych – UOKiK](https://prawakonsumenta.uokik.gov.pl)
- [Zakładanie i prowadzenie firmy – biznes.gov.pl](https://www.biznes.gov.pl)
$body$,
        'Sklep internetowy na abonament – zalety, wady, koszty', 'Sklep internetowy na abonament (SaaS): zalety i wady, co sprawdzić przed wyborem platformy, eksport danych, prowizje i przykładowe porównanie z własnym oprogramowaniem.', 'PUBLISHED', false, now() - interval '3 minutes', now(), now())
ON CONFLICT (slug) DO NOTHING;

INSERT INTO platform_articles (id, slug, title, excerpt, category, cover, body, seo_title, seo_description, status, featured, published_at, created_at, updated_at)
VALUES (gen_random_uuid(), 'gotowy-sklep-internetowy', 'Gotowy sklep internetowy – jak wybrać najlepsze rozwiązanie?', '„Gotowy sklep” może oznaczać platformę z szablonem, sklep wdrożony przez agencję albo kupno działającego biznesu. Porównujemy te trzy drogi, pokazujemy, co sprawdzić przed decyzją, i podpowiadamy, jak nie przepłacić.', 'START', NULL, $body$Gotowy sklep internetowy to hasło, pod którym kryją się trzy różne rzeczy: **platforma z gotowym szablonem, którą konfigurujesz sam, sklep wdrożony „pod klucz” przez agencję lub freelancera oraz kupno istniejącego, działającego sklepu.** Każda droga ma inny koszt, inne ryzyko i inny podział obowiązków. Dobry wybór zależy od tego, ile masz czasu, budżetu i doświadczenia oraz czego oczekujesz od sklepu za rok.

## Trzy rodzaje gotowego sklepu

### Platforma z gotowym szablonem

Zakładasz konto na platformie, wybierasz szablon, dopasowujesz kolory i treści, dodajesz produkty i podłączasz płatności. Sklep jest „gotowy” w tym sensie, że nie trzeba go programować ani projektować od zera. Pracę konfiguracyjną wykonujesz sam albo z pomocą kogoś zaufanego.

- **Dla kogo:** nowe marki, mali i średni sprzedawcy, osoby, które chcą mieć kontrolę i niskie koszty startu.
- **Ryzyko:** niewielkie, bo możesz zacząć mało i zmienić platformę, jeśli eksportujesz dane.

### Sklep pod klucz od agencji

Agencja lub freelancer konfiguruje sklep za Ciebie: na platformie w abonamencie albo na oprogramowaniu instalowanym na serwerze. Dostajesz sklep z wgranymi produktami, podłączonymi płatnościami i często z indywidualnymi elementami graficznymi.

- **Dla kogo:** firmy, które mają budżet, a nie mają czasu, albo potrzebują nietypowych rozwiązań.
- **Ryzyko:** zależność od wykonawcy przy każdej zmianie, jeśli nie zadbasz o dostęp i dokumentację.

### Kupno działającego sklepu

Kupujesz istniejący biznes: domenę, sklep, stany magazynowe, często listę klientów i konta w mediach społecznościowych. Płacisz za historię sprzedaży i rozpoznawalność.

- **Dla kogo:** osoby z kapitałem i doświadczeniem w ocenie biznesu.
- **Ryzyko:** największe. Możesz kupić sklep z zawyżonymi wynikami, zależny od jednego kanału reklamy lub z problemami prawnymi.

## Porównanie w praktyce

- **Czas do startu:** platforma z szablonem od jednego dnia do kilku tygodni, agencja od kilku tygodni do kilku miesięcy, kupno sklepu od razu po przejęciu, ale z czasem na analizę.
- **Koszt na start:** platforma niski, agencja średni lub wysoki, kupno sklepu najwyższy.
- **Kontrola:** platforma pełna nad treścią, agencja zależna od umowy, kupno pełna po przejęciu.
- **Wiedza, którą zdobywasz:** przy platformie najwięcej, bo wszystko konfigurujesz sam.

## Co sprawdzić w platformie z szablonem

- Czy szablon dobrze wygląda na telefonie z Twoimi zdjęciami, a nie tylko z demonstracyjnymi.
- Czy możesz edytować sekcje strony głównej, kolory, nagłówek i stopkę bez programisty.
- Czy są polskie płatności, przewoźnicy i faktury.
- Czy możesz podłączyć własną domenę.
- Czy wyeksportujesz produkty i klientów.
- Ile kosztuje plan z potrzebnymi funkcjami i czy są prowizje.

Szersze porównanie znajdziesz w artykule [Najlepsze platformy e-commerce w 2027 roku](/blog/najlepsze-platformy-e-commerce).

## Co zapisać w umowie z agencją

- **Zakres prac:** liczba produktów do wgrania, integracje, strony informacyjne, liczba poprawek.
- **Własność:** domena, konto na platformie i konta w narzędziach powinny być zarejestrowane na Ciebie, a nie na wykonawcę.
- **Dostępy:** pełne dane logowania do wszystkiego po zakończeniu prac.
- **Prawa do grafik i zdjęć:** licencja lub przeniesienie praw autorskich.
- **Odbiór:** lista testów, które sklep musi przejść, w tym zamówienie testowe i zwrot.
- **Wsparcie po starcie:** czas, zakres i stawka za zmiany.

## Co sprawdzić przy kupnie działającego sklepu

- **Wyniki sprzedaży** potwierdzone danymi z operatora płatności i dokumentami księgowymi, a nie tylko zrzutami ekranu.
- **Źródła ruchu:** czy sprzedaż nie zależy od jednej kampanii reklamowej lub jednego marketplace'u.
- **Marża po wszystkich kosztach**, w tym reklamie, zwrotach i wysyłce.
- **Prawa do marki:** czy nazwa nie narusza cudzego znaku towarowego i czy możesz ją przejąć. Sprawdź bazy Urzędu Patentowego RP i EUIPO.
- **Dane osobowe klientów:** czy przekazanie bazy jest zgodne z RODO i ze zgodami, które klienci wyrazili.
- **Dostawcy:** czy umowy przechodzą na nowego właściciela.
- **Zobowiązania:** zaległe reklamacje, spory, zaległości podatkowe.

Przy kupnie biznesu warto skorzystać z pomocy prawnika i księgowego. To wydatek mały w porównaniu z ryzykiem.

## Przykład: wybór między platformą a agencją

Liczby są przykładowe i służą porównaniu, a nie wycenie usług.

Pani Anna prowadzi stacjonarną kwiaciarnię i chce sprzedawać online kompozycje suszone. Ma około 40 produktów i budżet 5000 zł.

- **Wariant agencja:** wdrożenie za 4000 zł plus abonament platformy. Zostaje 1000 zł na zdjęcia i promocję. Każda zmiana na stronie wymaga kontaktu z agencją.
- **Wariant platforma samodzielnie:** abonament, dwa dni pracy nad konfiguracją, 1500 zł na fotografa do zdjęć produktów, reszta na promocję i opakowania.

Przy prostym asortymencie wariant drugi daje lepsze zdjęcia, budżet na promocję i umiejętność samodzielnej obsługi sklepu. Agencja miałaby więcej sensu przy nietypowym konfiguratorze bukietów albo integracji z systemem kasowym.

## Jak ocenić szablon, zanim go wybierzesz

Szablon decyduje o tym, jak klient porusza się po sklepie. Wybór warto oprzeć na kilku praktycznych pytaniach, a nie tylko na pierwszym wrażeniu:

- **Czy pasuje do liczby produktów?** Szablon z dużymi zdjęciami i jednym produktem na ekranie sprawdzi się przy małej, starannie wybranej ofercie. Przy setkach produktów ważniejsze są filtry i przejrzyste listy.
- **Czy pasuje do zdjęć, które masz?** Szablony z dużymi, pełnoekranowymi grafikami wymagają zdjęć dobrej jakości w poziomie. Jeśli masz zdjęcia na białym tle, wybierz układ, który je eksponuje.
- **Czy menu mieści Twoje kategorie?** Sprawdź, jak wygląda menu z Twoją liczbą kategorii, także na telefonie.
- **Czy karta produktu ma miejsce na ważne informacje?** Warianty, tabelę rozmiarów, informacje o dostawie i zwrotach, opinie.
- **Czy możesz zmienić kolejność sekcji strony głównej?** Na start inne sekcje są ważne niż po roku sprzedaży.

Najlepszy test: wgraj do szablonu trzy własne produkty z prawdziwymi zdjęciami i opisami, a potem przejdź przez zakup na telefonie.

## Jak zlecić pracę, żeby nie stracić kontroli

Jeśli zdecydujesz się na pomoc agencji lub freelancera, kilka zasad ochroni Cię przed zależnością:

- **Ty zakładasz konta,** a wykonawcy dajesz dostęp jako współpracownikowi z odpowiednią rolą. Nie odwrotnie.
- **Poproś o dokumentację** zmian: co zostało ustawione, gdzie i dlaczego.
- **Ustal etapy płatności** powiązane z odbiorem konkretnych elementów.
- **Zachowaj kopie** grafik, zdjęć i tekstów w swoim archiwum.
- **Po zakończeniu prac** zmień hasła i usuń dostępy, których wykonawca już nie potrzebuje.

Dobry wykonawca nie ma nic przeciwko takim zasadom. Jeśli ktoś chce zarejestrować domenę lub konto na siebie „dla wygody”, potraktuj to jako sygnał ostrzegawczy.

## Wycena działającego sklepu w praktyce

Przy kupnie istniejącego sklepu sprzedający często podaje cenę jako wielokrotność miesięcznego lub rocznego zysku. Zanim zaczniesz negocjować, sprawdź, czy ten zysk jest prawdziwy i powtarzalny:

- porównaj wyniki z kilku ostatnich lat lub przynajmniej kilkunastu miesięcy, a nie tylko z najlepszego sezonu,
- sprawdź, czy zysk uwzględnia wynagrodzenie osoby, która prowadzi sklep,
- ustal, jaka część sprzedaży pochodzi od powracających klientów, a jaka z płatnej reklamy,
- poproś o dane z operatora płatności i dokumenty księgowe,
- sprawdź opinie o sklepie w niezależnych miejscach.

### Przykład: dwa sklepy o tym samym zysku

Przykład poglądowy. Dwa sklepy pokazują taki sam zysk miesięczny. Pierwszy ma 40% zamówień od powracających klientów i ruch z Google. Drugi prawie całą sprzedaż zawdzięcza jednej kampanii reklamowej, która dopiero od kilku miesięcy przynosi wyniki. Pierwszy sklep jest wart więcej, bo jego zysk jest bardziej odporny na zmiany. Przy drugim po przejęciu możesz odkryć, że kampania przestała działać.

## Co zrobić po wyborze rozwiązania

Niezależnie od drogi, pierwsze tygodnie wyglądają podobnie: dopracowanie oferty, test zakupów, publikacja i promocja. Kolejność kroków opisujemy w poradniku [Jak otworzyć własny sklep internetowy krok po kroku?](/blog/jak-otworzyc-sklep-internetowy), a koszty, które warto zaplanować, w artykule [Ile kosztuje sklep internetowy?](/blog/ile-kosztuje-sklep-internetowy).

## Najczęstsze błędy

- **Wybór po wyglądzie demo.** Szablon z cudzymi zdjęciami zawsze wygląda lepiej niż z własnymi.
- **Domena zarejestrowana na wykonawcę.** Przy rozstaniu tracisz adres sklepu.
- **Brak testu przed odbiorem.** Błędy wychodzą przy pierwszych klientach.
- **Kupno sklepu bez weryfikacji danych.** Zrzut ekranu z panelu to nie dowód sprzedaży.
- **Przepłacanie za funkcje, których nie użyjesz.** Zacznij od tego, co potrzebne, i rozbudowuj.

## Lista kontrolna wyboru

- Wiem, ile mam czasu i budżetu na start.
- Sprawdziłem szablon z własnymi zdjęciami na telefonie.
- Domena i konta są zarejestrowane na mnie.
- Znam pełny koszt: abonament, prowizje, dodatki, usługi.
- Mogę wyeksportować dane.
- Wiem, kto i za ile wprowadzi zmiany po starcie.

## Gotowy sklep w Sklepo

Sklepo to platforma z gotowymi szablonami, którą konfigurujesz samodzielnie. Szablony przejrzysz w [galerii szablonów](/szablony), a w edytorze zmienisz sekcje, kolory, nagłówek i stopkę z podglądem na telefonie. Przy zakładaniu sklepu wybierasz branżę i dostajesz startowe kategorie. Nie wdrażamy sklepów pod klucz jako agencja, ale możesz dodać do panelu współpracownika z odpowiednią rolą. Ceny planów są w [cenniku](/cennik), a pytania o start możesz zadać przez stronę [kontakt](/kontakt).

## Najczęstsze pytania

### Czy gotowy sklep może wyglądać unikalnie?

Tak, jeśli zadbasz o własne zdjęcia, logo, kolory i teksty. Klienci rozpoznają sklep po treści i produktach, a nie po układzie sekcji.

### Ile trwa uruchomienie gotowego sklepu?

Na platformie z szablonem możesz wystartować nawet w jeden dzień, jeśli masz przygotowane zdjęcia, opisy i dokumenty. Plan takiego dnia opisujemy w artykule [Jak założyć sklep internetowy w jeden dzień?](/blog/sklep-internetowy-w-jeden-dzien).

### Czy warto kupić gotowy sklep na sprzedaż?

Tylko po dokładnej weryfikacji wyników, źródeł ruchu, praw do marki i zgodności przekazania danych klientów. Bez tego ryzykujesz zakup problemów, a nie biznesu.

### Czy mogę zacząć sam, a później zlecić rozbudowę?

Tak. To częsta i rozsądna droga: najpierw sprawdzasz ofertę na gotowym szablonie, a gdy wiesz, czego potrzebujesz, zlecasz konkretne prace.

## Źródła

- [Wyszukiwarka znaków towarowych – Urząd Patentowy RP](https://uprp.gov.pl)
- [eSearch plus – baza znaków towarowych UE, EUIPO](https://euipo.europa.eu)
- [Prawo autorskie – ustawa w Internetowym Systemie Aktów Prawnych](https://isap.sejm.gov.pl)
- [Przekazywanie danych osobowych – Urząd Ochrony Danych Osobowych](https://uodo.gov.pl)
$body$,
        'Gotowy sklep internetowy – jak wybrać rozwiązanie?', 'Gotowy sklep internetowy: platforma z szablonem, wdrożenie przez agencję czy kupno działającego sklepu. Porównanie, lista kontrolna i najczęstsze pułapki.', 'PUBLISHED', false, now() - interval '4 minutes', now(), now())
ON CONFLICT (slug) DO NOTHING;

INSERT INTO platform_articles (id, slug, title, excerpt, category, cover, body, seo_title, seo_description, status, featured, published_at, created_at, updated_at)
VALUES (gen_random_uuid(), 'sklep-internetowy-w-jeden-dzien', 'Jak założyć sklep internetowy w jeden dzień?', 'Sklep da się uruchomić w jeden dzień, jeśli wcześniej przygotujesz produkty, zdjęcia i decyzje. Pokazujemy, co zrobić przed tym dniem, plan godzina po godzinie i czego nie da się przyspieszyć.', 'START', NULL, $body$Sklep internetowy można uruchomić w jeden dzień, ale tylko pod warunkiem, że **dzień startu poświęcasz na konfigurację, a nie na podejmowanie decyzji i robienie zdjęć**. Platforma z gotowym szablonem pozwala złożyć sklep w kilka godzin. Najdłużej trwają rzeczy, które nie zależą od platformy: zdjęcia, opisy, dokumenty, rejestracja firmy i weryfikacja u operatora płatności.

Poniżej znajdziesz plan w dwóch częściach: co przygotować w poprzednich dniach i jak rozplanować sam dzień startu. Pełną listę formalności omawiamy w poradniku [Jak założyć sklep internetowy w 2027 roku?](/blog/jak-zalozyc-sklep-internetowy), a szczegółową procedurę krok po kroku w artykule [Jak otworzyć własny sklep internetowy krok po kroku?](/blog/jak-otworzyc-sklep-internetowy).

## Czego nie zrobisz w jeden dzień

Uczciwie: kilka rzeczy ma własny czas, na który nie masz wpływu.

- **Rejestracja działalności.** Wniosek w CEIDG złożysz online w kilkanaście minut, ale wpis i nadanie numerów mogą potrwać. Jeśli sprzedajesz w ramach działalności nierejestrowanej, ten krok odpada, o czym piszemy w artykule [Sklep internetowy bez działalności gospodarczej](/blog/sklep-internetowy-bez-dzialalnosci).
- **Weryfikacja u operatora płatności.** Operator sprawdza sprzedawcę i sklep. Zwykle trwa to od kilku godzin do kilku dni roboczych.
- **Umowa z przewoźnikiem.** Konto biznesowe u przewoźnika lub w serwisie pośrednika zwykle zakłada się szybko, ale umowa z indywidualnymi stawkami trwa dłużej.
- **Własna domena.** Rejestracja jest szybka, ale zmiany DNS mogą potrzebować czasu, zanim adres zacznie działać wszędzie.
- **Widoczność w Google.** Indeksowanie nowej strony to kwestia dni lub tygodni, nie godzin.

Dlatego „sklep w jeden dzień” oznacza w praktyce: jeden dzień konfiguracji plus kilka dni wcześniejszych przygotowań i oczekiwania.

## Przygotowania przed dniem startu

Na kilka dni przed startem przygotuj:

- **Decyzje:** nazwę sklepu, formę prawną, ceny, koszty dostawy, próg darmowej dostawy, czas wysyłki.
- **Zdjęcia:** po trzy do pięciu zdjęć każdego produktu, w jednym stylu, przycięte do tych samych proporcji.
- **Opisy:** w pliku tekstowym, z nazwą, wymiarami, materiałem, wariantami i ceną.
- **Logo:** nawet proste, w formacie PNG z przezroczystym tłem.
- **Dane firmy:** nazwa, adres, NIP, e-mail i telefon, numer rachunku.
- **Wniosek u operatora płatności:** złożony wcześniej, jeśli operator pozwala na to przed publikacją sklepu.
- **Adres do zwrotów** i zasady zwrotów, które utrzymasz.

## Plan dnia godzina po godzinie

Plan jest przykładowy, dla sklepu z kilkunastoma produktami. Godziny są orientacyjne.

### 9:00–10:00. Konto i dane sklepu

Załóż konto na platformie, ustaw nazwę, adres sklepu i branżę. Uzupełnij dane firmy, kontakt, walutę i stawki VAT.

### 10:00–11:30. Wygląd

Wybierz szablon, wgraj logo, ustaw kolory. Na stronie głównej dodaj hasło z korzyścią, kategorie, wybrane produkty i informację o dostawie. Ustaw menu i stopkę. Sprawdź wszystko na telefonie.

### 11:30–14:00. Produkty

Utwórz kategorie i dodaj produkty z przygotowanych plików: zdjęcia, opisy, ceny, warianty, stany magazynowe, wagę. Dla każdego produktu uzupełnij tytuł i opis dla Google. Jeśli masz dużo produktów, sprawdź, czy platforma pozwala na import z pliku.

### 14:00–14:30. Przerwa

Poważnie. Po przerwie łatwiej wyłapać literówki i błędy w cenach.

### 14:30–15:30. Płatności i wysyłka

Podłącz operatora płatności i przewoźników. Ustaw ceny dostawy, próg darmowej dostawy i czas wysyłki. Sprawdź, czy koszty dostawy widać przed złożeniem zamówienia.

### 15:30–16:30. Dokumenty i strony informacyjne

Wygeneruj regulamin, politykę prywatności oraz informacje o zwrotach i dostawie. Przeczytaj je w całości i dopasuj do tego, co naprawdę oferujesz. Dodaj stronę „O nas” z kilkoma zdaniami o tym, kto stoi za sklepem.

### 16:30–17:30. Zamówienie testowe

Złóż zamówienie z innego urządzenia: wariant produktu, paczkomat, płatność. Sprawdź e-maile, zmień status zamówienia, wygeneruj etykietę i zrób zwrot pieniędzy. Popraw to, co nie zadziałało.

### 17:30–18:00. Publikacja i ogłoszenie

Opublikuj sklep i ogłoś start tam, gdzie są Twoi pierwsi odbiorcy: znajomi, media społecznościowe, grupy tematyczne. Pomysły znajdziesz w artykule [Jak zdobyć pierwszego klienta?](/blog/jak-zdobyc-pierwszego-klienta).

## Przykład: co zrobić, gdy płatności nie są jeszcze aktywne

Sytuacja przykładowa: o 15:00 okazuje się, że operator płatności nie zakończył weryfikacji. Masz trzy wyjścia:

- opublikować sklep z przelewem tradycyjnym i płatnością przy odbiorze, a płatności online włączyć po weryfikacji,
- opublikować sklep w trybie zapowiedzi i zbierać zapisy do newslettera na start sprzedaży,
- przesunąć publikację o dzień lub dwa i nie tracić pierwszych klientów na brak BLIK-a.

Najczęściej najlepsza jest druga opcja: sklep wygląda gotowo, a lista zapisanych osób daje pierwszy ruch w dniu, gdy płatności zadziałają.

## Jak przygotować pliki z produktami, żeby dzień startu poszedł szybko

Największą różnicę w tempie pracy robi porządek w materiałach. Na kilka dni przed startem przygotuj folder na komputerze z podfolderem dla każdego produktu. W każdym podfolderze umieść:

- zdjęcia ponumerowane w kolejności, w jakiej mają się pojawić w sklepie (pierwsze to zdjęcie główne),
- plik tekstowy z nazwą, opisem, ceną, wagą i wymiarami paczki,
- listę wariantów, na przykład rozmiarów i kolorów, ze stanem każdego z nich,
- tytuł i opis dla Google, od razu w odpowiedniej długości.

Przy takim przygotowaniu dodanie produktu to kopiowanie i wklejanie, a nie wymyślanie opisu na bieżąco. Dobrze jest też zmniejszyć zdjęcia przed wgraniem, jeśli mają bardzo duże rozmiary: sklep będzie ładował się szybciej, a wgrywanie zajmie mniej czasu.

## Jak przygotować dokumenty wcześniej

Dokumenty prawne to część, którą najczęściej robi się w pośpiechu. Przygotuj wcześniej odpowiedzi na pytania, które pojawią się w regulaminie i polityce prywatności:

- pełna nazwa firmy, adres, NIP, e-mail i telefon,
- adres do zwrotów, jeśli jest inny niż adres firmy,
- metody płatności i operatorzy, którzy je obsługują,
- przewoźnicy i czas wysyłki,
- czy sprzedajesz także firmom,
- z jakich narzędzi korzystasz, na przykład do newslettera czy analityki, bo trzeba o nich poinformować w polityce prywatności.

Z takimi odpowiedziami wygenerujesz i dopasujesz dokumenty w kilkadziesiąt minut. Informacje o prawach konsumenta przy zakupach online przygotował UOKiK, a o obowiązkach informacyjnych wobec osób, których dane przetwarzasz, piszą materiały UODO.

## Co zrobić w pierwszym tygodniu po starcie

Szybki start oznacza, że część rzeczy dopracujesz już po publikacji. Zaplanuj pierwszy tydzień:

- **Dzień 1–2:** odpowiadaj na wiadomości, wysyłaj pierwsze zamówienia, zapisuj pytania klientów.
- **Dzień 3:** uzupełnij opisy produktów o odpowiedzi na te pytania.
- **Dzień 4:** zgłoś sklep i mapę strony w Google Search Console.
- **Dzień 5:** podłącz plik produktowy do Google Merchant Center, żeby produkty mogły pojawić się w bezpłatnych wynikach Zakupów Google.
- **Dzień 6–7:** przejrzyj statystyki i porzucone koszyki, popraw to, co blokuje zakupy.

### Przykład: co sprawdzić w statystykach po tygodniu

Sytuacja przykładowa: w pierwszym tygodniu sklep miał 400 odwiedzin i 4 zamówienia, czyli 1% odwiedzających kupiło. Większość ruchu przyszła z jednego wpisu w mediach społecznościowych, a połowa osób, które dodały produkt do koszyka, zrezygnowała na etapie dostawy. To sygnał, żeby sprawdzić, czy koszt dostawy nie zaskakuje klientów, i rozważyć próg darmowej dostawy. Sama liczba zamówień nie powiedziałaby tego.

## Kiedy lepiej nie startować w jeden dzień

Szybki start nie zawsze jest dobrym pomysłem. Lepiej dać sobie więcej czasu, gdy:

- sprzedajesz produkty regulowane, takie jak kosmetyki, żywność czy suplementy, które wymagają dodatkowych dokumentów i oznakowania,
- masz kilkaset produktów z wariantami,
- planujesz duży start z kampanią reklamową, bo błędy kosztują wtedy więcej,
- nie masz jeszcze ustalonych zasad zwrotów i reklamacji.

O wymaganiach dla kosmetyków piszemy w poradniku [Jak sprzedawać kosmetyki przez internet?](/blog/jak-sprzedawac-kosmetyki-przez-internet).

## Minimalny zestaw, bez którego nie publikuj

Jeśli dzień się przedłuża i musisz coś odłożyć, odłóż dodatkowe produkty, wpisy na blogu czy rozbudowaną stronę główną. Nie odkładaj natomiast rzeczy, bez których sprzedaż jest ryzykowna albo niezgodna z prawem:

- danych sprzedawcy i kontaktu widocznych w sklepie,
- informacji o cenie z podatkami i o kosztach dostawy przed zamówieniem,
- regulaminu, polityki prywatności oraz informacji o prawie odstąpienia od umowy i reklamacjach,
- działającej co najmniej jednej formy płatności,
- przetestowanego e-maila z potwierdzeniem zamówienia.

Sklep z dziesięcioma produktami i kompletnymi informacjami jest lepszy niż sklep z setką produktów i brakującym regulaminem. Resztę dodasz w kolejnych dniach, a klienci zobaczą, że sklep się rozwija.

## Najczęstsze błędy przy szybkim starcie

- **Robienie zdjęć w dniu startu.** To zajmuje zwykle więcej czasu niż cała konfiguracja.
- **Kopiowanie regulaminu z innego sklepu.** Szybko, ale z cudzymi danymi i zasadami.
- **Pominięcie zamówienia testowego.** Oszczędzasz godzinę, a ryzykujesz pierwszych klientów.
- **Za dużo produktów naraz.** W jeden dzień lepiej dodać kilkanaście dopracowanych niż sto szkiców.
- **Brak planu promocji.** Sklep opublikowany wieczorem bez ogłoszenia nie dostanie odwiedzających.

## Lista kontrolna przed publikacją

- Dane firmy i kontakt są uzupełnione.
- Strona główna i produkty dobrze wyglądają na telefonie.
- Każdy produkt ma zdjęcia, opis, cenę i stan.
- Płatności działają albo masz plan B.
- Koszty i czas dostawy są widoczne przed zamówieniem.
- Regulamin, polityka prywatności, zwroty i dostawa są opublikowane.
- Zamówienie testowe przeszło do końca.
- Wiesz, gdzie ogłosisz start.

## Sklep w jeden dzień w Sklepo

W Sklepo przy zakładaniu sklepu wybierasz branżę i dostajesz startowe kategorie. Szablon z [galerii](/szablony) dopasujesz w edytorze z podglądem na telefonie, a wzory regulaminu i polityki prywatności wygenerujesz z danymi firmy. Płatności podłączysz przez Przelewy24, PayU, Tpay lub Stripe, a etykiety InPost, Furgonetki i Apaczki wygenerujesz z panelu. Klientów możesz zaimportować z pliku CSV. Ceny planów znajdziesz w [cenniku](/cennik), a odpowiedzi na pytania o start w [centrum pomocy](/faq).

## Najczęstsze pytania

### Czy naprawdę da się założyć sklep w jeden dzień?

Konfigurację na platformie z szablonem tak. Rejestracja firmy, weryfikacja płatności i przygotowanie zdjęć zwykle wymagają wcześniejszych dni, dlatego warto je zrobić przed dniem startu.

### Czy mogę sprzedawać od pierwszego dnia bez firmy?

Jeśli spełniasz warunki działalności nierejestrowanej, możesz sprzedawać bez rejestracji firmy. Sprawdź aktualny limit przychodu na biznes.gov.pl, bo zależy od płacy minimalnej.

### Co zrobić w drugim dniu po starcie?

Sprawdzić statystyki, odpowiedzieć na wiadomości i poprawić to, o co pytają klienci. Po tygodniu warto zacząć pracę nad widocznością w Google, o czym piszemy w poradniku [SEO sklepu internetowego](/blog/seo-sklepu-internetowego).

## Źródła

- [Rejestracja działalności w CEIDG – biznes.gov.pl](https://www.biznes.gov.pl)
- [Prawa konsumenta w zakupach internetowych – UOKiK](https://prawakonsumenta.uokik.gov.pl)
- [Jak Google indeksuje strony – Google Search Central](https://developers.google.com/search/docs/fundamentals/how-search-works)
$body$,
        'Sklep internetowy w jeden dzień – plan godzina po godzinie', 'Jak założyć sklep internetowy w jeden dzień: co przygotować wcześniej, plan pracy godzina po godzinie, czego nie przyspieszysz i lista kontrolna przed publikacją.', 'PUBLISHED', false, now() - interval '5 minutes', now(), now())
ON CONFLICT (slug) DO NOTHING;

INSERT INTO platform_articles (id, slug, title, excerpt, category, cover, body, seo_title, seo_description, status, featured, published_at, created_at, updated_at)
VALUES (gen_random_uuid(), 'jak-zaczac-sprzedawac-w-internecie', 'Jak zacząć sprzedawać w internecie od zera?', 'Od czego zacząć sprzedaż online, gdy nie masz produktu, klientów ani doświadczenia. Pięć etapów: wybór produktu, test popytu, pierwszy kanał sprzedaży, formalności i budowanie powtarzalnej sprzedaży.', 'START', NULL, $body$Sprzedaż w internecie od zera najlepiej zacząć **od małego testu: jeden produkt lub krótka seria, jeden kanał sprzedaży i jasno policzona marża**. Dopiero gdy pierwsze osoby spoza grona znajomych kupią i nie zwrócą produktu, warto inwestować w większy zapas, własny sklep z rozbudowaną ofertą czy reklamę. Ten poradnik prowadzi przez pięć etapów, od pomysłu do powtarzalnej sprzedaży.

## Etap 1. Wybierz, co sprzedajesz

Masz trzy podstawowe drogi:

- **Produkty własne:** rękodzieło, produkty z własnej pracowni, własna marka produkowana u wykonawcy. Wyższa marża, więcej pracy.
- **Odsprzedaż:** towar kupowany od hurtowni lub producenta. Szybszy start, większa konkurencja cenowa.
- **Produkty cyfrowe i usługi:** wzory, kursy, szablony, konsultacje. Brak wysyłki, ale inne zasady prawa odstąpienia od umowy.

Dobry pierwszy produkt ma trzy cechy: znasz go lepiej niż przeciętny klient, da się go bezpiecznie wysłać i zostawia marżę po wszystkich kosztach. Inspiracje znajdziesz w artykułach [30 pomysłów na sklep internetowy](/blog/pomysly-na-sklep-internetowy) i [Co sprzedawać w internecie w 2027 roku?](/blog/co-sprzedawac-w-internecie), a źródła towaru w poradniku [Jak znaleźć dostawców do sklepu internetowego?](/blog/jak-znalezc-dostawcow-do-sklepu).

## Etap 2. Sprawdź, czy ktoś tego szuka

Zanim kupisz zapas, sprawdź popyt tanimi metodami:

- wpisz nazwę produktu w wyszukiwarkę i zobacz podpowiedzi oraz pytania, które zadają ludzie,
- sprawdź, czy podobne produkty sprzedają się na marketplace i ile kosztują,
- zapytaj w grupach tematycznych, ale o problem, a nie o to, czy ktoś kupi Twój produkt,
- pokaż prototyp lub zdjęcia kilku osobom z grupy docelowej i zapytaj, ile by zapłaciły,
- uruchom przedsprzedaż krótkiej serii.

Najmocniejszym sygnałem popytu jest zapłacone zamówienie od obcej osoby. Deklaracje znajomych są miłe, ale nie są dowodem.

## Etap 3. Policz marżę, zanim ustalisz cenę

Wiele osób ustala cenę, patrząc na konkurencję, i dopiero później odkrywa, że na każdej sprzedaży traci. Policz od dołu:

- koszt produktu lub materiałów,
- opakowanie i wypełniacz,
- prowizję operatora płatności,
- część kosztu wysyłki, którą pokrywasz,
- prowizję marketplace, jeśli tam sprzedajesz,
- rezerwę na zwroty i reklamacje,
- podatek i składki, jeśli prowadzisz działalność.

### Przykład: kalkulacja ceny

Liczby są przykładowe. Ręcznie robiona świeca w szkle:

- materiały: 14 zł,
- opakowanie: 4 zł,
- prowizja za płatność przy cenie 69 zł: około 1,50 zł,
- dopłata do darmowej dostawy: 5 zł,
- rezerwa na stłuczki i zwroty: 2 zł.

Koszty to około 26,50 zł. Przy cenie 69 zł brutto i sprzedaży bez VAT zostaje około 42,50 zł na Twoją pracę, podatek i rozwój. Jeśli płacisz VAT, cena netto jest niższa, więc marża też. Gdyby świeca kosztowała 39 zł, po kosztach zostałoby około 12,50 zł, czyli za mało, żeby utrzymać sprzedaż przy reklamie. Więcej o tej branży piszemy w poradniku [Jak sprzedawać świece sojowe?](/blog/jak-sprzedawac-swiece-sojowe).

## Etap 4. Wybierz pierwszy kanał sprzedaży

Na start wybierz jeden główny kanał i opanuj go, zamiast prowadzić pięć naraz.

- **Marketplace:** gotowy ruch i zaufanie kupujących, ale prowizje, zasady platformy i konkurencja cenowa obok Twojej oferty.
- **Media społecznościowe:** dobry kanał dla produktów wizualnych, ale sprzedaż w wiadomościach prywatnych trudno skalować. Piszemy o tym w artykule [Jak sprzedawać na Instagramie?](/blog/jak-sprzedawac-na-instagramie).
- **Własny sklep internetowy:** własna marka, dane klientów i brak prowizji od sprzedaży, ale ruch musisz zbudować sam.

Często najlepsze jest połączenie: media społecznościowe przyciągają ludzi, a sprzedaż odbywa się w sklepie, który przyjmuje płatności i automatycznie wysyła potwierdzenia. Szczegółowe porównanie znajdziesz w artykule [Własny sklep internetowy czy Allegro – co wybrać?](/blog/wlasny-sklep-czy-allegro).

## Etap 5. Załatw formalności proporcjonalnie do skali

Przy pierwszych sprzedażach nie zawsze musisz zakładać firmę. Jeśli Twój przychód nie przekracza limitu działalności nierejestrowanej i spełniasz pozostałe warunki, możesz sprzedawać bez rejestracji. Limit zależy od płacy minimalnej, więc sprawdź jego aktualną wysokość na biznes.gov.pl. Szczegóły opisujemy w poradniku [Sklep internetowy bez działalności gospodarczej](/blog/sklep-internetowy-bez-dzialalnosci).

Niezależnie od formy prawnej, sprzedając konsumentom przez internet, musisz:

- podać swoje dane i dane kontaktowe,
- poinformować o cenie z podatkami i kosztach dostawy przed zakupem,
- umożliwić odstąpienie od umowy w ustawowym terminie, poza wyjątkami z ustawy,
- przyjmować reklamacje,
- chronić dane osobowe klientów.

## Plan na pierwsze 90 dni

Plan przykładowy, do dopasowania do Twojego tempa.

- **Dni 1–30:** wybór produktu, test popytu, kalkulacja ceny, zdjęcia, uruchomienie jednego kanału sprzedaży, pierwsze zamówienia od sieci kontaktów.
- **Dni 31–60:** zbieranie opinii, poprawa opisów i zdjęć, newsletter, regularne publikacje w mediach społecznościowych, pierwsze sprzedaże obcym osobom.
- **Dni 61–90:** decyzja na podstawie danych (jak je policzyć, pokazujemy w artykule [Czy sklep internetowy się opłaca w 2027 roku?](/blog/czy-sklep-internetowy-sie-oplaca)): rozszerzyć ofertę, zmienić ceny, dodać kanał sprzedaży albo zmienić produkt. Pierwszy mały test reklamy, gdy znasz marżę.

## Jak zdobyć pierwsze opinie i zaufanie

Na początku nikt Cię nie zna, a klienci w internecie kupują chętniej tam, gdzie widzą dowody, że inni byli zadowoleni. Zaufanie buduje się kilkoma prostymi działaniami:

- **Pokazuj kulisy:** proces powstawania produktu, pakowanie zamówień, miejsce pracy. To dowód, że za sklepem stoi prawdziwa osoba.
- **Proś o opinie:** kilka dni po dostarczeniu paczki napisz do klienta z prośbą o ocenę. Nie oferuj nagrody za pozytywną opinię, bo opinie muszą być prawdziwe i niezależne od nagrody.
- **Publikuj opinie uczciwie:** także te mniej pochlebne, z Twoją odpowiedzią. Ukrywanie negatywnych opinii przy jednoczesnym zapewnianiu, że są prawdziwe, może wprowadzać w błąd.
- **Odpowiadaj szybko:** na wiadomości, komentarze i reklamacje.
- **Pokaż dane firmy i kontakt:** w stopce sklepu, a nie tylko w regulaminie.

Pamiętaj, że jeśli informujesz, że opinie pochodzą od klientów, którzy kupili produkt, musisz mieć sposób na sprawdzenie tego. Zasady prezentowania opinii wyjaśnia UOKiK.

## Jak obsłużyć pierwsze zwroty i reklamacje

Zwroty i reklamacje to normalna część sprzedaży w internecie. Dobrze obsłużone budują zaufanie bardziej niż sama sprzedaż. Przygotuj się zawczasu:

- **Odstąpienie od umowy:** konsument może zwykle odstąpić od umowy zawartej na odległość w ciągu 14 dni bez podania przyczyny. Wyjątki, na przykład dla produktów wykonanych według specyfikacji klienta, określa ustawa o prawach konsumenta.
- **Zwrot pieniędzy:** musisz oddać pieniądze w ustawowym terminie, w tym koszt najtańszej oferowanej dostawy do klienta.
- **Reklamacja:** odpowiadasz za zgodność towaru z umową. Na reklamację konsumenta trzeba odpowiedzieć w ustawowym terminie, inaczej uznaje się ją za uzasadnioną.
- **Procedura:** zapisz, jak przyjmujesz zwrot, sprawdzasz towar i oddajesz pieniądze.

Każdy zwrot to też informacja. Jeśli klienci często zwracają produkt z tego samego powodu, popraw opis, zdjęcia albo tabelę rozmiarów.

## Jak przejść od przypadkowej do powtarzalnej sprzedaży

Pierwsze zamówienia często przychodzą od znajomych i z jednorazowych akcji. Powtarzalna sprzedaż wymaga stałych źródeł klientów:

- **Newsletter:** zbieraj adresy od pierwszego dnia, za zgodą i z potwierdzeniem zapisu. To kanał, za który nie płacisz przy każdym kontakcie.
- **Regularne treści:** stały rytm publikacji w mediach społecznościowych i na blogu sklepu.
- **Widoczność w wyszukiwarce:** dopracowane opisy produktów i kategorii, poradniki odpowiadające na pytania klientów.
- **Stali klienci:** kody rabatowe na kolejny zakup, informacja o nowościach, dobra obsługa.

### Przykład: skąd przychodzą zamówienia po trzech miesiącach

Przykład poglądowy. W pierwszym miesiącu sklep miał 12 zamówień, prawie wszystkie od znajomych i z jednego wpisu w mediach społecznościowych. W trzecim miesiącu miał 30 zamówień: część z newslettera, część z wyszukiwarki, część od klientów, którzy wrócili. Liczba zamówień wzrosła, ale ważniejsze jest to, że sprzedaż przestała zależeć od jednego wpisu. To moment, w którym można zacząć testować płatną reklamę.

## Najczęstsze błędy początkujących

- **Duży zapas przed testem.** Pieniądze zamrożone w towarze, który się nie sprzedaje.
- **Cena bez kalkulacji.** Sprzedaż, która wygląda na sukces, a przynosi stratę.
- **Pięć kanałów naraz.** Każdy prowadzony połowicznie.
- **Brak zdjęć w użyciu.** Klient nie wie, jak produkt wygląda w jego życiu.
- **Rezygnacja po dwóch tygodniach.** Sprzedaż online zwykle rośnie stopniowo, a pierwsze tygodnie służą nauce.
- **Ignorowanie pytań klientów.** Każde pytanie to brakujące zdanie w opisie produktu.

## Lista kontrolna na start

- Mam jeden produkt lub krótką serię i wiem, dla kogo jest.
- Sprawdziłem popyt czymś więcej niż opinią znajomych.
- Znam marżę po wszystkich kosztach.
- Wybrałem jeden główny kanał sprzedaży.
- Wiem, czy potrzebuję firmy, i znam obowiązki wobec konsumentów.
- Mam plan na pierwsze 90 dni.

## Start sprzedaży w Sklepo

W Sklepo możesz zacząć od kilku produktów i rozbudowywać ofertę. Przedsprzedaż obsłużysz premierą produktu z odliczaniem albo opcją „Sprzedawaj, gdy brak w magazynie”. Newsletter z potwierdzeniem zapisu pomoże zbierać zainteresowanych jeszcze przed startem, a kody rabatowe nagrodzą pierwszych klientów. Gdy zechcesz sprzedawać także na Allegro, wystawisz produkty z panelu, a sprzedaż z Allegro zmniejszy stan w sklepie. Ceny planów znajdziesz w [cenniku](/cennik), a odpowiedzi na częste pytania w [centrum pomocy](/faq).

## Najczęstsze pytania

### Co najłatwiej sprzedawać w internecie na początek?

Najłatwiej sprzedaje się to, co dobrze znasz, co da się bezpiecznie wysłać i ma wyraźną grupę odbiorców. Lekkie, niezbyt kruche produkty bez szczególnych wymogów prawnych ułatwiają start.

### Ile pieniędzy potrzebuję, żeby zacząć?

To zależy od produktu. Przy przedsprzedaży i produkcji na zamówienie wystarczy budżet na materiały, opakowania i abonament lub prowizje. Wskazówki znajdziesz w artykule [Tani sklep internetowy – jak zacząć z małym budżetem?](/blog/tani-sklep-internetowy).

### Kiedy założyć własny sklep, jeśli sprzedaję na marketplace?

Gdy masz powracających klientów, chcesz budować markę i zbierać dane kontaktowe, albo gdy prowizje stają się dużym kosztem. Wiele firm prowadzi oba kanały równolegle.

### Czy muszę mieć regulamin, jeśli sprzedaję tylko na Instagramie?

Obowiązki informacyjne wobec konsumenta istnieją niezależnie od kanału. Regulamin i polityka prywatności to najprostszy sposób, żeby je spełnić.

## Źródła

- [Działalność nierejestrowana – biznes.gov.pl](https://www.biznes.gov.pl)
- [Ustawa o prawach konsumenta – Internetowy System Aktów Prawnych](https://isap.sejm.gov.pl)
- [Prawa konsumenta w zakupach internetowych – UOKiK](https://prawakonsumenta.uokik.gov.pl)
- [Podatki dla przedsiębiorców – podatki.gov.pl](https://www.podatki.gov.pl)
- [Ochrona danych osobowych – Urząd Ochrony Danych Osobowych](https://uodo.gov.pl)
$body$,
        'Jak zacząć sprzedawać w internecie od zera? Poradnik', 'Jak zacząć sprzedawać w internecie od zera: wybór produktu, test popytu, pierwszy kanał sprzedaży, formalności, liczenie marży i plan na pierwsze 90 dni.', 'PUBLISHED', false, now() - interval '6 minutes', now(), now())
ON CONFLICT (slug) DO NOTHING;

INSERT INTO platform_articles (id, slug, title, excerpt, category, cover, body, seo_title, seo_description, status, featured, published_at, created_at, updated_at)
VALUES (gen_random_uuid(), 'czy-sklep-internetowy-sie-oplaca', 'Czy sklep internetowy się opłaca w 2027 roku?', 'Czy sklep się opłaca, zależy od marży, kosztu pozyskania klienta i tego, czy klienci wracają. Pokazujemy, jak policzyć opłacalność własnego sklepu, gdzie sklepy tracą pieniądze i kiedy lepiej zmienić model.', 'MANAGEMENT', NULL, $body$Sklep internetowy opłaca się wtedy, gdy **z każdego zamówienia zostaje marża, która pokrywa koszt pozyskania klienta i koszty stałe, a część klientów wraca bez dodatkowej reklamy**. Nie ma jednej odpowiedzi dla wszystkich, bo opłacalność zależy od produktu, cen, kanałów pozyskania klientów i Twojego czasu. Da się ją jednak policzyć, zanim zainwestujesz duże pieniądze, i regularnie sprawdzać po starcie.

Nie podajemy tu ogólnych statystyk rynku ani obietnic zarobków. Pokazujemy liczby, które musisz znać we własnym sklepie, i sposób ich liczenia.

## Pięć liczb, które decydują o opłacalności

- **Marża na zamówieniu.** Cena netto minus koszt produktu, opakowania, płatności, części wysyłki i średnich zwrotów.
- **Koszty stałe miesięcznie.** Abonament, domena, księgowość, składki, narzędzia, Twoje wynagrodzenie, jeśli je liczysz.
- **Koszt pozyskania zamówienia.** Ile średnio wydajesz na reklamę i promocję na jedno zamówienie.
- **Średnia wartość koszyka.** Ile średnio kupuje klient w jednym zamówieniu.
- **Powroty klientów.** Jaka część klientów kupuje ponownie i jak często.

Gdy znasz te liczby, pytanie „czy się opłaca” zamienia się w proste rachunki.

## Jak policzyć próg rentowności

Próg rentowności to liczba zamówień miesięcznie, przy której sklep wychodzi na zero. Wzór:

**koszty stałe / (marża na zamówieniu – koszt pozyskania zamówienia)**

### Przykład: sklep z akcesoriami dla psów

Liczby są przykładowe i uproszczone, bez podatku dochodowego.

- średni koszyk: 120 zł netto,
- koszt towaru: 50 zł,
- opakowanie, płatność, dopłata do wysyłki i zwroty: 15 zł,
- marża na zamówieniu: 120 – 50 – 15 = 55 zł,
- koszt pozyskania zamówienia z reklam: 25 zł,
- koszty stałe: abonament, księgowość, składki i narzędzia razem 2200 zł miesięcznie.

Na każdym zamówieniu z reklamy zostaje 55 – 25 = 30 zł. Próg rentowności to 2200 / 30, czyli około 74 zamówienia miesięcznie. Dopiero kolejne zamówienia przynoszą zysk.

Jeśli 30% zamówień pochodzi od powracających klientów, dla których koszt pozyskania jest bliski zera, średni wynik na zamówieniu rośnie, a próg spada. Dlatego klienci, którzy wracają, są tak ważni dla opłacalności.

## Gdzie sklepy tracą pieniądze

- **Za niska marża.** Konkurowanie ceną z dużymi sklepami przy małej skali.
- **Ukryte koszty dostawy.** Darmowa dostawa bez wliczenia jej w cenę lub próg koszyka.
- **Zwroty.** W odzieży i obuwiu zwroty mogą być znaczną częścią zamówień. Każdy zwrot to koszt wysyłki, obsługi i czasem utraty wartości towaru.
- **Reklama bez pomiaru.** Wydatki bez wiedzy, które kampanie przynoszą zamówienia.
- **Zamrożony towar.** Zapas, który się nie sprzedaje, to pieniądze, których nie możesz wydać na to, co działa.
- **Niepoliczony czas właściciela.** Sklep, który „zarabia”, bo właściciel pracuje w nim za darmo po kilkadziesiąt godzin tygodniowo.

## Jak zwiększyć opłacalność

- **Podnieś średni koszyk:** zestawy, produkty uzupełniające, próg darmowej dostawy trochę powyżej średniego koszyka.
- **Zmniejsz zwroty:** tabele rozmiarów, zdjęcia w skali, opisy odpowiadające na pytania klientów.
- **Postaw na powroty:** newsletter, kody dla stałych klientów, dobra obsługa i szybka wysyłka.
- **Rozwijaj bezpłatny ruch:** treści na blogu, SEO, bezpłatne wyniki w Google Zakupach. O SEO piszemy w poradniku [SEO sklepu internetowego](/blog/seo-sklepu-internetowego).
- **Negocjuj koszty:** stawki u przewoźnika, warunki u dostawców, przy większej skali prowizje płatności.
- **Usuń produkty, które nie zarabiają:** mniej pozycji z lepszą marżą bywa lepsze niż szeroka oferta.

## Czynniki, które warto śledzić w 2027 roku

Zamiast przewidywać rynek, warto obserwować kilka obszarów, które wpływają na koszty i obowiązki sklepów:

- **Przepisy konsumenckie i informacyjne,** na przykład zasady podawania najniższej ceny z 30 dni przed obniżką. Aktualne wyjaśnienia publikuje UOKiK.
- **Wymagania dostępności cyfrowej** dla części sklepów internetowych, wynikające z europejskiego aktu o dostępności i polskiej ustawy go wdrażającej. Sprawdź, czy dotyczą Twojej firmy, bo przewidziane są wyłączenia dla mikroprzedsiębiorstw w niektórych obszarach.
- **Koszty pozyskania klienta** w Twoich kanałach reklamowych, mierzone co miesiąc.
- **Ceny wysyłek i opakowań,** które zmieniają się w trakcie roku.

## Sygnały, że model trzeba zmienić

- Po kilku miesiącach regularnej pracy nie zbliżasz się do progu rentowności.
- Każde zamówienie wymaga płatnej reklamy, a klienci nie wracają.
- Zwroty zjadają większość marży.
- Sprzedajesz tylko w promocjach.

Zmiana nie musi oznaczać zamknięcia sklepu. Czasem wystarczy zmiana produktu, ceny, kanału sprzedaży albo przejście na model bez magazynu, o którym piszemy w artykule [Jak założyć sklep internetowy bez magazynu?](/blog/sklep-internetowy-bez-magazynu).

## Wartość klienta w czasie

Opłacalność sklepu najlepiej widać, gdy patrzysz nie na pojedyncze zamówienie, ale na to, ile klient przynosi w dłuższym okresie. Ta liczba nazywa się wartością klienta w czasie (często skracaną jako LTV).

Uproszczony wzór:

**średnia marża na zamówieniu × średnia liczba zamówień jednego klienta w danym okresie**

### Przykład: dwa sklepy z tym samym kosztem pozyskania

Liczby są przykładowe. Oba sklepy płacą 40 zł za pozyskanie nowego klienta, a marża na zamówieniu wynosi 35 zł.

- **Sklep A** sprzedaje produkty kupowane raz, na przykład meble ogrodowe. Klient składa średnio 1,1 zamówienia w ciągu roku. Wartość klienta to około 38,50 zł, czyli mniej niż koszt pozyskania.
- **Sklep B** sprzedaje kawę. Klient składa średnio 4 zamówienia w ciągu roku. Wartość klienta to 140 zł, czyli trzy i pół razy więcej niż koszt pozyskania.

Sklep A musi podnieść marżę na zamówieniu, obniżyć koszt pozyskania albo sprzedawać produkty uzupełniające. Sklep B może pozwolić sobie na wyższy koszt pozyskania, bo klient zwraca się przy kolejnych zakupach.

Wartość klienta policzysz w arkuszu, gdy wyeksportujesz listę zamówień lub klientów i sprawdzisz, ilu klientów kupiło więcej niż raz.

## Jak zbudować prosty arkusz opłacalności

Nie potrzebujesz specjalistycznego oprogramowania. Wystarczy arkusz z kilkoma kolumnami uzupełnianymi raz w miesiącu:

- przychód netto,
- koszt sprzedanych towarów,
- koszty zmienne: płatności, wysyłki, opakowania, zwroty,
- wydatki na reklamę w podziale na kanały,
- koszty stałe,
- liczba zamówień i liczba nowych klientów,
- wynik: przychód minus wszystkie koszty.

Z tych danych policzysz marżę na zamówieniu, koszt pozyskania klienta i próg rentowności. Po kilku miesiącach zobaczysz trend, a nie tylko pojedynczy wynik. Jeśli prowadzisz pełną księgowość lub korzystasz z biura rachunkowego, część danych dostaniesz z zestawień księgowych.

## Opłacalność a podatki i składki

Wynik w arkuszu to jeszcze nie pieniądze, które zostaną Ci w kieszeni. Od zysku zapłacisz podatek dochodowy, a prowadząc działalność gospodarczą także składki na ubezpieczenia społeczne i zdrowotne. Ich wysokość zależy od formy opodatkowania i sytuacji, na przykład od tego, czy korzystasz z ulgi na start lub preferencyjnych składek.

Przy ocenie opłacalności uwzględnij:

- formę opodatkowania i jej wpływ na podatek od zysku,
- składki, które płacisz niezależnie od sprzedaży w danym miesiącu,
- VAT, jeśli jesteś czynnym podatnikiem: cena brutto zawiera podatek, który oddajesz do urzędu.

Aktualne zasady sprawdzisz na podatki.gov.pl i zus.pl, a wybór formy opodatkowania warto skonsultować z księgowym.

## Kiedy sklep jest opłacalny, choć jeszcze nie zarabia

Brak zysku w pierwszych miesiącach nie zawsze jest złym sygnałem. Sklep może być na dobrej drodze, jeśli:

- marża na zamówieniu jest dodatnia po kosztach zmiennych,
- rośnie udział powracających klientów,
- rośnie ruch, za który nie płacisz,
- koszt pozyskania klienta spada z miesiąca na miesiąc.

Takie sygnały oznaczają, że problemem jest skala, a nie model biznesowy. Jeśli żaden z nich nie występuje, warto przemyśleć produkt, cenę albo kanał sprzedaży.

## Jak porównać sklep z innymi sposobami zarabiania

Ostatnie pytanie, które warto zadać przy ocenie opłacalności, dotyczy alternatyw. Jeśli prowadzisz sklep sam, Twój czas ma wartość. Policz, ile godzin tygodniowo poświęcasz na sklep, i podziel zysk przez tę liczbę. Wynik to Twoja realna stawka godzinowa.

### Przykład: stawka godzinowa właściciela

Liczby są przykładowe. Sklep przynosi 3000 zł zysku miesięcznie przed podatkiem dochodowym, a właściciel pracuje w nim 25 godzin tygodniowo, czyli około 100 godzin miesięcznie. Stawka wynosi około 30 zł za godzinę. Jeśli po roku zysk wzrośnie do 6000 zł przy tej samej liczbie godzin, dzięki powracającym klientom i ruchowi z wyszukiwarki, stawka się podwoi. Jeśli zysk rośnie tylko razem z liczbą godzin, warto zastanowić się, które zadania zautomatyzować lub zlecić.

To porównanie nie jest jedynym kryterium. Sklep buduje też wartość, której nie widać w miesięcznym wyniku: markę, bazę klientów, wiedzę o rynku. Te elementy mają znaczenie, gdy myślisz o rozwoju lub sprzedaży biznesu w przyszłości.

## Najczęstsze błędy w ocenie opłacalności

- Patrzenie na przychód zamiast na marżę.
- Liczenie tylko kosztu towaru, bez płatności, wysyłki i zwrotów.
- Pomijanie kosztów stałych w miesiącach słabej sprzedaży.
- Ocena po pierwszym miesiącu, bez danych o powrotach klientów.
- Brak oddzielenia pieniędzy sklepu od prywatnych.

## Lista kontrolna opłacalności

- Znam marżę na zamówieniu po wszystkich kosztach.
- Znam koszty stałe i próg rentowności.
- Wiem, ile kosztuje mnie jedno zamówienie z każdego kanału.
- Mierzę, ilu klientów wraca.
- Raz w miesiącu sprawdzam wyniki i usuwam to, co nie zarabia.

## Mierzenie wyników w Sklepo

W panelu Sklepo widzisz zamówienia i klientów, a dane klientów wyeksportujesz do CSV, żeby policzyć powroty w arkuszu. Kody rabatowe z limitem użyć i datami pomagają mierzyć skuteczność akcji, a newsletter z potwierdzeniem zapisu buduje bazę do ponownej sprzedaży bez kosztu reklamy. Pliki produktowe do Google Zakupów, Ceneo i Meta podłączysz bez dodatkowych wtyczek. Koszt platformy do Twojej kalkulacji znajdziesz w [cenniku](/cennik). Pełne zestawienie kosztów prowadzenia sklepu opisujemy w poradniku [Ile kosztuje sklep internetowy?](/blog/ile-kosztuje-sklep-internetowy).

## Najczęstsze pytania

### Ile można zarobić na sklepie internetowym?

Nie ma uczciwej, ogólnej odpowiedzi. Zarobek to liczba zamówień pomnożona przez marżę po kosztach pozyskania, minus koszty stałe. Policz go dla własnych liczb, korzystając z wzoru na próg rentowności.

### Po jakim czasie sklep zaczyna zarabiać?

To zależy od produktu, budżetu i kanałów. Ważniejsze od czasu jest to, czy z miesiąca na miesiąc zbliżasz się do progu rentowności i czy rośnie udział powracających klientów.

### Czy mały sklep ma szansę z dużymi graczami?

Tak, jeśli nie konkuruje wyłącznie ceną. Małe sklepy wygrywają specjalizacją, wiedzą o produkcie, obsługą i marką, z którą klienci się utożsamiają.

### Czy opłaca się prowadzić sklep obok etatu?

Może, jeśli realnie policzysz czas. Model z przedsprzedażą, produkcją na zamówienie lub towarem wysyłanym przez dostawcę ogranicza pracę i ryzyko na start.

## Źródła

- [Informowanie o obniżkach cen (Omnibus) – UOKiK](https://uokik.gov.pl)
- [Europejski akt o dostępności – dyrektywa 2019/882 w EUR-Lex](https://eur-lex.europa.eu/eli/dir/2019/882/oj)
- [Ustawa o zapewnianiu spełniania wymagań dostępności – Internetowy System Aktów Prawnych](https://isap.sejm.gov.pl)
- [Podatki dla przedsiębiorców – podatki.gov.pl](https://www.podatki.gov.pl)
- [Składki przedsiębiorcy – Zakład Ubezpieczeń Społecznych](https://www.zus.pl)
$body$,
        'Czy sklep internetowy się opłaca w 2027? Jak to policzyć', 'Czy sklep internetowy się opłaca: jak policzyć marżę, próg rentowności, koszt pozyskania klienta i wartość klienta. Przykładowe wyliczenia i sygnały ostrzegawcze.', 'PUBLISHED', false, now() - interval '7 minutes', now(), now())
ON CONFLICT (slug) DO NOTHING;

INSERT INTO platform_articles (id, slug, title, excerpt, category, cover, body, seo_title, seo_description, status, featured, published_at, created_at, updated_at)
VALUES (gen_random_uuid(), 'wlasny-sklep-czy-allegro', 'Własny sklep internetowy czy Allegro – co wybrać?', 'Allegro daje gotowy ruch, własny sklep daje markę i relację z klientem. Porównujemy koszty, kontrolę, dane klientów i ryzyko, liczymy przykład prowizji i pokazujemy, jak prowadzić oba kanały bez sprzedawania towaru, którego nie masz.', 'MANAGEMENT', NULL, $body$Wybór między własnym sklepem a Allegro nie musi być wyborem „albo, albo”. **Allegro daje dostęp do kupujących, którzy już szukają produktów, ale pobiera prowizje i stawia własne zasady. Własny sklep wymaga zbudowania ruchu, ale daje markę, relację z klientem i niezależność.** Wiele firm zaczyna na Allegro, a z czasem przenosi część sprzedaży do własnego sklepu, albo prowadzi oba kanały równolegle.

Nie podajemy stawek prowizji Allegro, bo zależą od kategorii i zmieniają się. Sprawdź aktualny cennik w serwisie, zanim zaczniesz liczyć.

## Czym różnią się oba modele

### Allegro

Wystawiasz oferty na platformie, na której klienci już robią zakupy. Płacisz zwykle prowizję od sprzedaży i opłaty za wybrane usługi, a w zamian dostajesz ruch, zaufanie do platformy i gotowy proces zakupu.

- Klient jest klientem Allegro: kontaktujesz się z nim w ramach zasad platformy.
- Twoja oferta stoi obok ofert konkurencji, często z porównaniem ceny.
- Zasady sprzedaży, ocen, wysyłki i zwrotów ustala platforma.

### Własny sklep

Sprzedajesz pod własną marką i domeną. Płacisz za platformę sklepu oraz prowizje operatora płatności, a ruch musisz zbudować sam: przez SEO, media społecznościowe, newsletter, reklamę i porównywarki.

- Klient jest Twoim klientem i możesz budować z nim relację, na przykład przez newsletter za jego zgodą.
- Nie ma ofert konkurencji obok Twojego produktu.
- Zasady sprzedaży ustalasz sam, w granicach prawa.

## Porównanie punkt po punkcie

- **Ruch na start:** Allegro ma go od razu, własny sklep zaczyna od zera.
- **Koszty:** na Allegro głównie prowizje od sprzedaży, rosnące razem z obrotem. W sklepie głównie koszty stałe i koszt pozyskania ruchu.
- **Marka:** na Allegro klient pamięta często „kupiłem na Allegro”. We własnym sklepie zapamiętuje Twoją nazwę.
- **Dane klientów:** we własnym sklepie budujesz własną bazę. Na marketplace korzystasz z danych zgodnie z zasadami platformy.
- **Kontrola:** we własnym sklepie decydujesz o wyglądzie, cenach, promocjach i procesie zakupu.
- **Ryzyko:** na Allegro zmiana zasad, prowizji lub zawieszenie konta może zatrzymać sprzedaż. We własnym sklepie ryzykiem jest brak ruchu.

## Przykład: kiedy prowizja zaczyna ważyć

Liczby są przykładowe, a stawka prowizji umowna. Podstaw aktualną stawkę dla swojej kategorii.

Sklep sprzedaje produkt za 100 zł. Przyjmijmy prowizję marketplace 10% i koszt pozyskania zamówienia we własnym sklepie 15 zł (reklama i promocja w przeliczeniu na zamówienie).

- **Allegro:** z każdej sprzedaży platforma pobiera 10 zł. Przy 300 sprzedażach miesięcznie to 3000 zł prowizji.
- **Własny sklep:** pozyskanie 300 zamówień kosztuje 4500 zł reklamy. Do tego koszty stałe sklepu.

W tym przykładzie Allegro jest tańsze. Ale gdy 40% zamówień we własnym sklepie pochodzi od powracających klientów z newslettera i z bezpłatnego ruchu z Google, koszt pozyskania spada, a własny sklep zaczyna być tańszy. Dlatego decyzja zależy od tego, czy umiesz budować ruch, który nie wymaga płacenia za każde zamówienie.

## Kiedy zacząć od Allegro

- Testujesz produkt i chcesz szybko sprawdzić popyt.
- Sprzedajesz produkty, których ludzie szukają po nazwie lub numerze katalogowym.
- Nie masz budżetu ani czasu na budowanie ruchu od zera.
- Konkurujesz dostępnością i szybką wysyłką.

## Kiedy postawić na własny sklep

- Budujesz markę z rozpoznawalnym stylem lub historią.
- Sprzedajesz produkty własne, których nie da się łatwo porównać ceną.
- Masz lub budujesz społeczność w mediach społecznościowych.
- Klienci kupują wielokrotnie i chcesz mieć z nimi bezpośredni kontakt.
- Prowizje stają się dużym kosztem w porównaniu z kosztem pozyskania ruchu.

## Strategia dwóch kanałów

Prowadzenie obu kanałów jest częste, ale wymaga porządku:

- **Wspólny stan magazynowy.** Najważniejsze, żeby nie sprzedać tej samej sztuki dwa razy. Stany powinny się aktualizować po sprzedaży w każdym kanale.
- **Spójne ceny.** Różnice cen między kanałami są dozwolone, ale duże mogą zniechęcić klientów do zakupów we własnym sklepie.
- **Wartość dodana w sklepie.** Pełna oferta, zestawy, program dla stałych klientów, poradniki. Powód, żeby kupić bezpośrednio.
- **Zgodność z zasadami marketplace.** Sprawdź regulamin platformy, zanim zaczniesz kierować klientów z marketplace do sklepu, bo wiele platform to ogranicza.
- **Jeden proces wysyłki.** Etykiety i statusy w jednym miejscu oszczędzają czas.

## Jak zbudować ruch do własnego sklepu

Największą przewagą marketplace jest ruch, który już tam jest. Własny sklep potrzebuje kilku źródeł ruchu, które razem dają stabilną sprzedaż:

- **Wyszukiwarka:** dopracowane opisy produktów i kategorii, poradniki na blogu, techniczne podstawy SEO. Efekty przychodzą po tygodniach i miesiącach, ale nie płacisz za każde wejście. Szczegóły w poradniku [SEO sklepu internetowego](/blog/seo-sklepu-internetowego).
- **Zakupy Google i porównywarki cen:** plik produktowy pozwala pokazać ofertę w bezpłatnych wynikach Zakupów Google i w porównywarkach, gdzie klienci już porównują produkty.
- **Media społecznościowe:** treści pokazujące produkt w użyciu i kulisy marki. Pomysły znajdziesz w artykule [Jak sprzedawać na Instagramie?](/blog/jak-sprzedawac-na-instagramie).
- **Newsletter:** kontakt z klientami, którzy już kupili lub wyrazili zainteresowanie, bez opłaty za każde wyświetlenie.
- **Płatna reklama:** szybki ruch, ale z kosztem każdego kliknięcia. Uruchamiaj ją, gdy znasz marżę i limit kosztu zamówienia.

Na start wybierz dwa źródła i rozwijaj je konsekwentnie, zamiast próbować wszystkiego naraz.

## Zasady sprzedaży na marketplace, o których warto pamiętać

Sprzedając na marketplace, działasz według dwóch zestawów reguł: przepisów prawa i regulaminu platformy. Przepisy konsumenckie obowiązują Cię tak samo jak we własnym sklepie: informacja o sprzedawcy, prawo odstąpienia od umowy, reklamacje, informowanie o najniższej cenie przy obniżkach. Regulamin platformy może dodawać własne wymagania, na przykład dotyczące czasu wysyłki, odpowiedzi na wiadomości czy prezentacji ofert.

Od kilku lat duże platformy internetowe mają też obowiązki wynikające z unijnego aktu o usługach cyfrowych, w tym dotyczące weryfikacji sprzedawców i przejrzystości zasad. W praktyce oznacza to, że platforma może prosić o dodatkowe dane firmy lub dokumenty. Przygotuj je wcześniej, żeby nie wstrzymywały sprzedaży.

## Jak przenosić klientów do własnego sklepu zgodnie z zasadami

Wiele firm chce, żeby klienci z marketplace wracali bezpośrednio do ich sklepu. Robi się to głównie przez markę, a nie przez bezpośrednie wiadomości:

- **Rozpoznawalna marka na produktach i opakowaniach.** Klient, który zapamięta nazwę, sam ją wyszuka.
- **Spójna obecność w mediach społecznościowych** i wyszukiwarce, gdzie klient znajdzie sklep.
- **Szersza oferta w sklepie:** zestawy, nowości, produkty niedostępne na marketplace.
- **Treści, które pomagają:** poradniki, instrukcje, inspiracje.

Zanim dodasz do paczek materiały kierujące do sklepu, sprawdź regulamin marketplace, bo część platform ogranicza takie działania wobec klientów pozyskanych na platformie.

### Przykład: podział sprzedaży po roku

Przykład poglądowy. Sklep z akcesoriami kuchennymi zaczął od sprzedaży na marketplace, gdzie realizował prawie wszystkie zamówienia. Równolegle uruchomił własny sklep z poradnikami i newsletterem. Po roku własny sklep obsługiwał około jednej trzeciej zamówień, głównie od powracających klientów i z wyszukiwarki. Marketplace nadal przynosi nowych klientów, ale firma nie zależy już od jednego kanału. Taki podział nie jest celem dla każdego, ale pokazuje, jak dwa kanały mogą się uzupełniać.

## Jak policzyć koszt zamówienia w obu kanałach

Prawdziwe porównanie kanałów wymaga policzenia pełnego kosztu zamówienia, a nie tylko prowizji. Dla każdego kanału zsumuj:

- prowizję platformy lub operatora płatności,
- opłaty za wyróżnienia ofert lub reklamę w danym kanale,
- koszt wysyłki, który pokrywasz, uwzględniając wymagania kanału, na przykład darmową dostawę,
- koszt zwrotów, które mogą różnić się między kanałami,
- czas obsługi: wiadomości, wystawianie ofert, aktualizacja cen.

Powtarzaj to porównanie co kilka miesięcy. Prowizje, koszty reklamy i zachowania klientów się zmieniają, a kanał, który był tańszy na początku, nie musi nim pozostać. Dane do porównania zbierzesz z rozliczeń platform, raportów reklamowych i listy zamówień.

## Najczęstsze błędy

- **Całkowita zależność od jednego marketplace'u.** Zmiana zasad lub problem z kontem zatrzymuje cały biznes.
- **Osobne stany w dwóch kanałach.** Sprzedaż towaru, którego już nie ma.
- **Własny sklep bez planu na ruch.** Sklep otwarty „na zapas”, do którego nikt nie trafia.
- **Liczenie tylko prowizji.** Bez kosztu reklamy, czasu i zwrotów porównanie jest niepełne.
- **Ignorowanie wymogów platformy** dotyczących czasu wysyłki i obsługi zwrotów.

## Lista kontrolna decyzji

- Znam aktualną prowizję w mojej kategorii.
- Znam koszt pozyskania zamówienia we własnym sklepie lub umiem go oszacować.
- Wiem, czy moi klienci kupują wielokrotnie.
- Mam plan na wspólne stany magazynowe, jeśli prowadzę dwa kanały.
- Wiem, czym własny sklep będzie się wyróżniał.

## Allegro i własny sklep w Sklepo

W Sklepo prowadzisz własny sklep pod własną marką, a produkty wystawisz na Allegro z listy jednym przyciskiem. Sprzedaż z Allegro zmniejsza stan w sklepie, więc nie sprzedasz tej samej sztuki dwa razy. Jeśli korzystasz z BaseLinkera, możesz go podłączyć do sklepu. Ruch do sklepu budujesz przez pliki produktowe dla Google Zakupów, Ceneo i Meta, newsletter oraz kody rabatowe dla stałych klientów. Ceny planów znajdziesz w [cenniku](/cennik), a pytania o integracje zadasz w [centrum pomocy](/faq) lub przez stronę [kontakt](/kontakt).

## Najczęstsze pytania

### Czy mogę sprzedawać te same produkty na Allegro i we własnym sklepie?

Tak. Najważniejsze, żeby stany magazynowe były wspólne lub synchronizowane, a oferty zgodne z zasadami obu kanałów.

### Czy własny sklep jest tańszy niż Allegro?

Nie zawsze. Własny sklep nie pobiera prowizji od sprzedaży w takim modelu jak marketplace, ale wymaga wydatków na ruch. Tańszy jest ten kanał, w którym niższy jest łączny koszt pozyskania i obsługi zamówienia.

### Czy mogę przenieść klientów z Allegro do własnego sklepu?

Regulamin marketplace może ograniczać kierowanie klientów poza platformę i wykorzystanie ich danych. Sprawdź aktualne zasady i buduj bazę klientów własnego sklepu niezależnie, na przykład przez newsletter na stronie sklepu.

### Od czego zacząć, jeśli nie mam żadnej sprzedaży?

Od testu popytu tam, gdzie najszybciej dotrzesz do kupujących. Plan opisujemy w poradniku [Jak zacząć sprzedawać w internecie od zera?](/blog/jak-zaczac-sprzedawac-w-internecie).

## Źródła

- [Prawa konsumenta w zakupach internetowych – UOKiK](https://prawakonsumenta.uokik.gov.pl)
- [Akt o usługach cyfrowych – rozporządzenie 2022/2065 w EUR-Lex](https://eur-lex.europa.eu/eli/reg/2022/2065/oj)
- [Ochrona danych osobowych – Urząd Ochrony Danych Osobowych](https://uodo.gov.pl)
- [Podatki dla przedsiębiorców – podatki.gov.pl](https://www.podatki.gov.pl)
$body$,
        'Własny sklep czy Allegro? Porównanie kosztów i ryzyka', 'Własny sklep internetowy czy Allegro: porównanie kosztów, prowizji, kontroli, danych klientów i ryzyka. Przykład wyliczenia i strategia sprzedaży w obu kanałach.', 'PUBLISHED', false, now() - interval '8 minutes', now(), now())
ON CONFLICT (slug) DO NOTHING;

INSERT INTO platform_articles (id, slug, title, excerpt, category, cover, body, seo_title, seo_description, status, featured, published_at, created_at, updated_at)
VALUES (gen_random_uuid(), 'jak-nazwac-sklep-internetowy', 'Jak nazwać sklep internetowy?', 'Dobra nazwa sklepu jest łatwa do zapamiętania, wolna jako domena i nie narusza cudzego znaku towarowego. Pokazujemy sposoby wymyślania nazw, test w pięciu krokach i różnicę między nazwą firmy a marką sklepu.', 'MARKETING', NULL, $body$Dobra nazwa sklepu internetowego jest **krótka, łatwa do wymówienia i zapisania, pasuje do tego, co sprzedajesz dziś i za kilka lat, jest wolna jako domena i nie narusza cudzego znaku towarowego**. Nazwę wymyśla się raz, a zmienia trudno: jest w domenie, logo, opakowaniach, profilach społecznościowych i w pamięci klientów. Warto poświęcić jej kilka dni i przejść prosty test, zanim zarejestrujesz domenę.

## Nazwa firmy a nazwa sklepu

To dwie różne rzeczy, które często się myli:

- **Firma przedsiębiorcy** to nazwa, pod którą działasz prawnie. W jednoosobowej działalności gospodarczej musi zawierać Twoje imię i nazwisko, a może zawierać dodatkowe określenia, na przykład „Anna Kowalska Pracownia Lnu”.
- **Nazwa sklepu (marka)** to nazwa, pod którą znają Cię klienci, na przykład „Lniany Kosz”. Może być zupełnie inna niż firma przedsiębiorcy.

W regulaminie i w danych sprzedawcy musisz podać pełne dane firmy, a w logo, domenie i reklamie używasz marki. Zasady dotyczące nazwy firmy opisuje Kodeks cywilny, a praktyczne wyjaśnienia znajdziesz na biznes.gov.pl.

## Cechy dobrej nazwy

- **Krótka.** Łatwiej ją zapamiętać, zmieścić w logo i wpisać na telefonie.
- **Łatwa do zapisania ze słuchu.** Test radiowy: czy ktoś, kto usłyszy nazwę, wpisze ją poprawnie?
- **Bez ryzykownych polskich znaków w domenie.** Nazwa z „ł” czy „ż” może być piękna, ale w adresie zwykle zapisuje się ją bez nich. Upewnij się, że wersja bez znaków diakrytycznych też się dobrze czyta.
- **Pojemna.** „Swiece-Lawendowe” utrudni sprzedaż świec o innym zapachu. Nazwa nie powinna zamykać drogi do rozszerzenia oferty.
- **Wyróżniająca się.** Nazwa złożona tylko z opisowych słów, jak „Sklep z ubraniami”, jest trudna do zapamiętania i do ochrony jako znak towarowy.
- **Bez negatywnych skojarzeń,** także w językach krajów, do których możesz kiedyś sprzedawać.

## Sposoby na wymyślenie nazwy

- **Słowa z Twojej branży w nowym połączeniu:** materiał + przedmiot, miejsce + rzemiosło.
- **Metafora lub skojarzenie:** nazwa opisuje uczucie lub efekt, a nie produkt.
- **Twoje imię lub historia:** dobre przy rękodziele i markach osobistych, ale utrudnia sprzedaż sklepu w przyszłości.
- **Słowo z innego języka** o czytelnym znaczeniu, jeśli łatwo je wymówić po polsku.
- **Neologizm:** nowe, krótkie słowo. Łatwe do ochrony i domeny, ale trzeba więcej pracy, żeby nadać mu znaczenie.

Zapisz co najmniej 20–30 propozycji, zanim zaczniesz je oceniać. Najlepsze nazwy rzadko pojawiają się jako pierwsze.

## Test nazwy w pięciu krokach

1. **Test wymowy i zapisu.** Powiedz nazwę trzem osobom i poproś, żeby ją zapisały. Jeśli zapisują inaczej, nazwa będzie gubić klientów.
2. **Test pamięci.** Zapytaj te osoby po dwóch dniach, czy pamiętają nazwę.
3. **Test domeny.** Sprawdź, czy wolna jest domena .pl, a jeśli planujesz sprzedaż za granicą, także inne końcówki. Wolność domeny .pl sprawdzisz w wyszukiwarce na stronie NASK dns.pl lub u rejestratora.
4. **Test znaków towarowych.** Sprawdź bazy Urzędu Patentowego RP i EUIPO dla klas towarów, które sprzedajesz. Szukaj nie tylko identycznych nazw, ale też podobnych w brzmieniu.
5. **Test profili.** Sprawdź, czy nazwa jest dostępna w mediach społecznościowych, z których będziesz korzystać.

## Przykład: od listy do decyzji

Przykład fikcyjny. Właścicielka pracowni szyjącej lniane torby zapisała 25 propozycji. Po teście wymowy odpadły nazwy z trudnymi zbitkami spółgłosek. Po teście domeny zostały cztery. W bazie znaków towarowych jedna z nich okazała się bardzo podobna do zarejestrowanego znaku w klasie toreb, więc odpadła mimo wolnej domeny. Z trzech pozostałych wybrała tę, którą po dwóch dniach pamiętały wszystkie pytane osoby.

Wniosek: wolna domena nie oznacza, że możesz używać nazwy. To dwa osobne sprawdzenia.

## Czy rejestrować znak towarowy?

Rejestracja nie jest obowiązkowa, ale daje wyłączne prawo do używania nazwy dla określonych towarów i ułatwia walkę z podróbkami i kopiowaniem marki. Rozważ ją, gdy:

- inwestujesz w markę, opakowania i reklamę,
- planujesz sprzedaż na marketplace, gdzie ochrona marki może wymagać zarejestrowanego znaku,
- planujesz sprzedaż w innych krajach Unii, gdzie przydatny może być znak unijny w EUIPO.

Zgłoszenie w Urzędzie Patentowym RP dotyczy ochrony w Polsce, a w EUIPO w całej Unii. Opłaty zależą od liczby klas, więc sprawdź aktualne stawki na stronach urzędów. Przy wątpliwościach warto skorzystać z pomocy rzecznika patentowego.

## Jak sprawdzić znak towarowy krok po kroku

Sprawdzenie znaków towarowych brzmi poważnie, ale podstawowe wyszukiwanie możesz zrobić samodzielnie:

- **Ustal klasy towarów.** Znaki towarowe rejestruje się dla konkretnych towarów i usług pogrupowanych w klasy klasyfikacji nicejskiej. Odzież, biżuteria, kosmetyki czy świece należą do różnych klas. Sprawdź, do których klas należą Twoje produkty, i dodaj klasę usług sprzedaży, jeśli prowadzisz sklep z wieloma markami.
- **Przeszukaj bazę UPRP.** Urząd Patentowy RP udostępnia wyszukiwarkę zgłoszonych i zarejestrowanych znaków w Polsce.
- **Przeszukaj bazy unijne.** EUIPO udostępnia wyszukiwarkę znaków towarowych Unii Europejskiej, a TMview pozwala przeszukać wiele krajowych baz jednocześnie.
- **Szukaj podobieństw.** Nie tylko identycznych nazw, ale też podobnych w brzmieniu, pisowni i znaczeniu. Znak „Lnianka” i „Lnianko” w tej samej klasie mogą być uznane za podobne.
- **Sprawdź internet.** Firmy mogą używać nazwy bez rejestracji, a wcześniejsze używanie także może mieć znaczenie prawne.

Wynik takiego wyszukiwania nie jest opinią prawną. Jeśli znajdziesz podobny znak albo planujesz duże inwestycje w markę, skonsultuj się z rzecznikiem patentowym.

## Jak zarejestrować domenę i chronić ją

Gdy nazwa przejdzie test, zarejestruj domenę od razu, zanim zrobi to ktoś inny. Kilka praktycznych wskazówek:

- **Rejestruj na siebie lub swoją firmę,** nigdy na agencję czy znajomego, który „pomoże”.
- **Rozważ kilka wariantów:** domenę .pl, wariant z myślnikiem i bez, popularne literówki, jeśli są tanie. Przekierujesz je na główny adres.
- **Włącz automatyczne odnowienie** i podaj aktualny e-mail. Wygaśnięcie domeny może oznaczać jej utratę.
- **Zabezpiecz konto u rejestratora** silnym hasłem i logowaniem dwuetapowym.

Rejestr domen .pl prowadzi NASK, a domeny rejestrujesz u jednego z partnerów rejestratora. Na stronie dns.pl sprawdzisz, czy domena jest wolna, i znajdziesz informacje o zasadach rejestracji.

## Nazwa a widoczność w Google

Często pada pytanie, czy nazwa sklepu powinna zawierać słowo kluczowe, na przykład „swiece” albo „bizuteria”. Krótka odpowiedź: nie musi. Widoczność w wyszukiwarce zależy przede wszystkim od treści, jakości strony i tego, czy odpowiada na potrzeby użytkownika, a nie od słowa w domenie.

Słowo opisowe w nazwie może pomóc klientom zrozumieć, czym się zajmujesz, ale może też ograniczać rozwój oferty i utrudniać ochronę marki. Lepiej postawić na wyróżniającą się nazwę i dobrze opisać produkty, kategorie i stronę główną. Wskazówki znajdziesz w dokumentacji Google Search Central i w naszym poradniku [SEO sklepu internetowego](/blog/seo-sklepu-internetowego).

## Nazwa w praktyce: logo, opakowania, profil

Po wyborze nazwy zadbaj o spójność we wszystkich miejscach, w których klient ją zobaczy:

- **Logo:** czytelne w małym rozmiarze, na przykład w karcie przeglądarki i na zdjęciu profilowym.
- **Opakowania i naklejki:** nazwa i adres sklepu, żeby klient wiedział, gdzie wrócić.
- **Profile w mediach społecznościowych:** ta sama nazwa lub jej najbliższy wariant.
- **Stopka e-maili:** nazwa sklepu, adres strony i dane kontaktowe.
- **Dane sprzedawcy:** pełna firma przedsiębiorcy w regulaminie i na dokumentach sprzedaży.

### Przykład: spójna marka w małym sklepie

Przykład fikcyjny. Sklep „Lniany Kosz” prowadzony przez firmę „Anna Kowalska Pracownia Lnu” używa marki w domenie, logo, na naklejkach i w mediach społecznościowych. Pełna nazwa firmy pojawia się w regulaminie, polityce prywatności, na fakturach i w stopce sklepu. Klient zapamiętuje „Lniany Kosz”, a jednocześnie wie, kto jest sprzedawcą i z kim zawiera umowę.

## Najczęstsze błędy przy wyborze nazwy

- **Sprawdzenie tylko domeny.** Nazwa może naruszać cudzy znak towarowy, nawet gdy domena jest wolna.
- **Nazwa zbyt wąska.** Trudno rozwinąć ofertę pod nazwą jednego produktu.
- **Nazwa podobna do znanej marki.** Ryzyko sporu i wrażenie podróbki.
- **Zbyt długa lub z myślnikami.** Trudna do podania przez telefon i łatwa do pomylenia.
- **Wybór w pojedynkę.** Bez testu na kilku osobach nie wiesz, jak nazwę słyszą inni.
- **Zmiana nazwy po starcie bez przekierowań.** Utrata ruchu z Google i zdezorientowani klienci.

## Lista kontrolna

- Mam co najmniej 20 propozycji.
- Nazwa przeszła test wymowy, zapisu i pamięci.
- Domena .pl jest wolna i zarejestrowana na mnie.
- Sprawdziłem bazy UPRP i EUIPO w moich klasach towarów.
- Nazwa jest dostępna w mediach społecznościowych.
- Wiem, jak nazwa firmy będzie wyglądać w danych sprzedawcy.

## Nazwa sklepu w Sklepo

W Sklepo nazwę sklepu i adres ustawiasz przy zakładaniu, a dane firmy, z imieniem i nazwiskiem przedsiębiorcy, uzupełniasz osobno i trafiają do regulaminu oraz polityki prywatności. Logo i kolory marki dopasujesz w edytorze wyglądu wybranego [szablonu](/szablony). Podłączenie własnej domeny przygotowujemy, a aktualny stan opisujemy w [centrum pomocy](/faq). Jeśli prowadzisz kilka marek, na jednym koncie utworzysz kilka sklepów. Po zmianie adresów w sklepie ustawisz przekierowania 301. Ceny planów znajdziesz w [cenniku](/cennik).

## Najczęstsze pytania

### Czy nazwa sklepu musi być taka sama jak nazwa firmy?

Nie. W jednoosobowej działalności firma musi zawierać imię i nazwisko, ale sklep może działać pod inną marką. W danych sprzedawcy i dokumentach podajesz pełną firmę przedsiębiorcy.

### Czy mogę użyć w nazwie znanej marki, którą sprzedaję?

Używanie cudzego znaku w nazwie sklepu lub domeny może naruszać prawa jego właściciela i wprowadzać klientów w błąd co do powiązań z marką. Bezpieczniej wybrać własną nazwę i opisywać markowe produkty w ofercie.

### Co zrobić, gdy domena .pl jest zajęta?

Rozważ inną odmianę nazwy, dodanie słowa związanego z branżą albo inną nazwę. Unikaj nazw różniących się od zajętej domeny jedną literą, bo klienci będą trafiać pod cudzy adres.

### Jak zmienić nazwę działającego sklepu?

Zarejestruj nową domenę, ustaw przekierowania 301 ze starych adresów, poinformuj klientów i zaktualizuj profile. Plan zmian adresów opisujemy w poradniku [Jak przenieść sklep internetowy?](/blog/jak-przeniesc-sklep-internetowy).

## Źródła

- [Firma przedsiębiorcy – biznes.gov.pl](https://www.biznes.gov.pl)
- [Wyszukiwarka znaków towarowych i zgłoszenia – Urząd Patentowy RP](https://uprp.gov.pl)
- [Znak towarowy Unii Europejskiej – EUIPO](https://euipo.europa.eu)
- [Wyszukiwarka domen .pl – NASK](https://www.dns.pl)
- [Kodeks cywilny – Internetowy System Aktów Prawnych](https://isap.sejm.gov.pl)
$body$,
        'Jak nazwać sklep internetowy? Pomysły, test i formalności', 'Jak nazwać sklep internetowy: sposoby na nazwę, test zapamiętywalności, sprawdzenie domeny .pl i znaków towarowych w UPRP i EUIPO, nazwa firmy a marka sklepu.', 'PUBLISHED', false, now() - interval '9 minutes', now(), now())
ON CONFLICT (slug) DO NOTHING;
