-- Sklepo's first 20 blog guides (written by the editorial team; Markdown subset of the blog editor, no covers).
-- Published in list order (the first is the newest and featured). Later edits are made in the admin panel; a slug
-- that already exists is left as it is.

INSERT INTO platform_articles (id, slug, title, excerpt, category, cover, body, seo_title, seo_description, status, featured, published_at, created_at, updated_at)
VALUES (gen_random_uuid(), 'jak-zalozyc-sklep-internetowy', 'Jak założyć sklep internetowy w 2027 roku?', 'Od pomysłu i formy prawnej, przez wybór platformy, płatności i wysyłkę, po regulamin i pierwszą sprzedaż. Kompletna lista kroków dla osób, które otwierają swój pierwszy sklep.', 'START', NULL, $body$Założenie sklepu internetowego w 2027 roku to kilka decyzji, które warto podjąć w dobrej kolejności: **co i komu sprzedajesz, w jakiej formie prawnej, na jakiej platformie, jak przyjmujesz płatności i wysyłasz paczki, jakie dokumenty musisz udostępnić klientom**. Sam sklep da się uruchomić w jeden weekend. Najwięcej czasu zajmuje zwykle przygotowanie oferty: zdjęć, opisów i cen.

Poniżej znajdziesz kroki w kolejności, która pozwala uniknąć poprawek po starcie, wraz z formalnościami, o których łatwo zapomnieć.

## Krok 1. Sprawdź pomysł, zanim wydasz pieniądze

Zanim wybierzesz platformę, odpowiedz sobie na trzy pytania: **kto kupi Twój produkt, dlaczego u Ciebie, a nie u konkurencji, i ile realnie zarobisz na jednej sprzedaży**. Najprostszy test to policzenie marży jednostkowej: cena sprzedaży brutto minus VAT (jeśli jesteś płatnikiem), koszt zakupu lub wytworzenia, opakowanie, prowizja operatora płatności i część kosztu wysyłki, którą pokrywasz sam.

Jeśli po tym rachunku zostaje kilka złotych, sklep nie udźwignie reklam ani zwrotów. Wtedy lepiej zmienić produkt, dostawcę albo cenę teraz niż po starcie. Inspiracje i sposoby sprawdzania popytu opisujemy w artykule [Co sprzedawać w internecie w 2027 roku?](/blog/co-sprzedawac-w-internecie).

## Krok 2. Wybierz formę prawną

W Polsce masz w praktyce trzy drogi:

- **Działalność nierejestrowana** – dla osób, które sprawdzają pomysł na małą skalę. Obowiązuje limit przychodu w kwartale (75% minimalnego wynagrodzenia), a wszystkie prawa konsumentów obowiązują Cię tak samo jak firmę. Szczegóły w poradniku [Sklep internetowy bez działalności gospodarczej](/blog/sklep-internetowy-bez-dzialalnosci).
- **Jednoosobowa działalność gospodarcza (JDG)** – najczęstszy wybór. Rejestracja w CEIDG jest bezpłatna i odbywa się przez internet. Na start możesz skorzystać z ulgi na start (pierwsze miesiące bez składek społecznych), a potem z preferencyjnych składek.
- **Spółka (najczęściej z o.o.)** – gdy zakładasz sklep ze wspólnikami albo chcesz ograniczyć osobistą odpowiedzialność. Wymaga pełnej księgowości, więc koszty prowadzenia są wyższe.

Formę opodatkowania (skala, podatek liniowy, ryczałt) i ewentualną rejestrację do VAT najlepiej ustalić z księgowym. Zwolnienie podmiotowe z VAT ma limit roczny, a sprzedaż niektórych towarów, na przykład wyrobów z metali szlachetnych, nie korzysta z niego od pierwszej złotówki.

## Krok 3. Wybierz platformę sklepu

Masz do wyboru gotowe platformy w abonamencie (SaaS) i oprogramowanie, które instalujesz na własnym serwerze (open source). Dla pierwszego sklepu zwykle lepiej sprawdza się abonament: aktualizacje, bezpieczeństwo, certyfikat SSL i kopie zapasowe są po stronie dostawcy, a Ty zajmujesz się sprzedażą. Jak przejść przez to bez znajomości kodu, opisujemy w artykule [Jak założyć sklep internetowy bez programowania?](/blog/sklep-internetowy-bez-programowania).

Przy wyborze sprawdź przede wszystkim:

- czy platforma ma polskie płatności (BLIK, szybkie przelewy) i polskich przewoźników,
- czy ma informację o najniższej cenie z 30 dni przy promocjach (wymóg dyrektywy Omnibus),
- jak wygląda edycja wyglądu bez programisty,
- co dzieje się z Twoimi danymi, gdy zechcesz odejść.

Porównanie konkretnych rozwiązań znajdziesz w artykule [Najlepsze platformy e-commerce w 2027 roku](/blog/najlepsze-platformy-e-commerce), a listę kryteriów w poradniku [Jaka platforma do sklepu internetowego?](/blog/jaka-platforma-do-sklepu-internetowego).

## Krok 4. Domena i nazwa sklepu

Nazwa powinna być krótka, łatwa do przeliterowania przez telefon i niezajęta jako znak towarowy w Twojej branży. Zanim ją wybierzesz, sprawdź bazę Urzędu Patentowego RP i EUIPO oraz dostępność domeny i nazw profili w mediach społecznościowych. Domena .pl kosztuje zwykle niewiele w pierwszym roku. Zwróć uwagę na cenę odnowienia, która bywa kilka razy wyższa.

## Krok 5. Oferta: zdjęcia, opisy i ceny

To etap, od którego zależy najwięcej. Kilka zasad, które działają niezależnie od branży:

- **Zdjęcia** – jasne, w jednakowym formacie, z kilkoma ujęciami produktu: z bliska, w użyciu, z wymiarami.
- **Opisy** – zacznij od tego, do czego produkt służy i dla kogo jest. Potem podaj parametry: materiał, wymiary, skład, sposób pielęgnacji. Pisz własnymi słowami, bez kopiowania opisu producenta, bo Google nie premiuje treści powielonych w setkach sklepów.
- **Warianty** – rozmiary i kolory jako warianty jednego produktu, z osobnym stanem magazynowym.
- **Ceny** – z kosztem dostawy policzonym z góry. Gdy kiedyś ogłosisz obniżkę, musisz pokazać najniższą cenę z 30 dni przed nią.

## Krok 6. Płatności

Klienci w Polsce oczekują przede wszystkim BLIK-a i szybkich przelewów, a coraz częściej także płatności kartą i portfeli (Apple Pay, Google Pay). Operator płatności (na przykład Przelewy24, PayU, Tpay albo Stripe) zawiera z Tobą umowę i pobiera prowizję od transakcji. Porównując oferty, sprawdź prowizję od BLIK-a i kart, opłaty stałe oraz czas wypłaty środków.

Dobrą praktyką na start jest też zwykły przelew na konto. Nie kosztuje nic, choć wydłuża czas realizacji zamówienia.

## Krok 7. Wysyłka

Ustal, jakimi metodami wysyłasz (automaty paczkowe, kurier, odbiór osobisty), od jakiej kwoty wysyłka jest darmowa i ile czasu potrzebujesz na nadanie. Masz dwie drogi: umowę bezpośrednio z przewoźnikiem albo broker (na przykład Furgonetka lub Apaczka), który daje dostęp do wielu kurierów w jednym miejscu, bez minimalnych wolumenów.

Pamiętaj o opakowaniach. Firma, która wysyła towar w kartonach i foliach, w wielu przypadkach jest „wprowadzającym produkty w opakowaniach” i musi uzyskać wpis do rejestru BDO. Sprawdź, czy dotyczy to Ciebie.

## Krok 8. Dokumenty i obowiązki prawne

Sklep, który sprzedaje konsumentom, musi przed startem mieć:

- **regulamin sklepu** – z danymi sprzedawcy, procesem zamówienia, kosztami dostawy, prawem odstąpienia od umowy i procedurą reklamacji,
- **politykę prywatności** – zgodną z RODO, z informacją, jakie dane zbierasz i komu je przekazujesz (operator płatności, przewoźnik, biuro rachunkowe),
- **informację o prawie odstąpienia** – konsument może zwrócić towar kupiony przez internet w ciągu 14 dni bez podania przyczyny, z ustawowymi wyjątkami,
- **dane producenta i informacje o bezpieczeństwie produktu** w ofercie – od grudnia 2024 roku wymaga tego unijne rozporządzenie o ogólnym bezpieczeństwie produktów (GPSR).

Wzory dokumentów są dobrym punktem wyjścia, ale regulamin musi opisywać Twój sklep: Twoje metody dostawy, terminy i zasady. Przy nietypowych produktach (żywność, kosmetyki, suplementy, produkty dla dzieci) skonsultuj go z prawnikiem.

## Krok 9. Uruchom sklep i zdobądź pierwsze zamówienia

Zanim ogłosisz start, złóż testowe zamówienie z każdą metodą płatności i dostawy, sprawdź e-maile, które dostaje klient, i obejrzyj sklep na telefonie. To na nim robi zakupy większość klientów.

Pierwsze zamówienia rzadko przychodzą same z wyszukiwarki. Zwykle dają je bliscy, społeczność w mediach społecznościowych, grupy tematyczne i marketplace'y. Konkretne sposoby opisujemy w artykule [Jak zdobyć pierwszego klienta?](/blog/jak-zdobyc-pierwszego-klienta). Równolegle zadbaj o podstawy SEO, które zaczynają działać po kilku miesiącach: [SEO sklepu internetowego – kompletny poradnik](/blog/seo-sklepu-internetowego).

## Lista kontrolna przed startem

1. Policzona marża na każdym produkcie, z dostawą i prowizją płatności.
2. Wybrana forma prawna i forma opodatkowania (po rozmowie z księgowym).
3. Domena i nazwa sprawdzone pod kątem znaków towarowych.
4. Co najmniej kilkanaście produktów z dobrymi zdjęciami i własnymi opisami.
5. Aktywne płatności i przetestowane zamówienie.
6. Metody dostawy, koszty i czas nadania opisane w sklepie.
7. Regulamin, polityka prywatności, informacja o zwrotach i reklamacjach.
8. Dane producenta i informacje o bezpieczeństwie w ofertach.
9. Sprawdzony wygląd na telefonie.

## Jak zrobić to w Sklepo

W Sklepo zakładasz konto, wybierasz jedną z 35 branż i dostajesz kategorie oraz warianty produktów dopasowane do tego, co sprzedajesz. Wygląd zmieniasz w edytorze na gotowym [szablonie](/szablony), bez programowania. Płatności (Przelewy24, PayU, Tpay, Stripe) i wysyłki (InPost, Furgonetka, Apaczka) włączasz w panelu, a najniższa cena z 30 dni pokazuje się przy promocjach automatycznie. Aktualne plany znajdziesz w [cenniku](/cennik).

## Najczęstsze pytania

### Ile kosztuje założenie sklepu internetowego?

Najmniejszy sklep na platformie w abonamencie to koszt abonamentu, domeny i prowizji od płatności. Do tego dochodzą księgowość i składki, jeśli prowadzisz firmę. Szczegółowe zestawienie znajdziesz w artykule [Ile kosztuje sklep internetowy?](/blog/ile-kosztuje-sklep-internetowy).

### Czy mogę założyć sklep bez firmy?

Tak, w ramach działalności nierejestrowanej, dopóki przychód w żadnym kwartale nie przekroczy 75% minimalnego wynagrodzenia i spełniasz pozostałe warunki z ustawy Prawo przedsiębiorców.

### Ile trwa założenie sklepu?

Technicznie od kilku godzin do kilku dni. Rejestracja firmy przez internet trwa zwykle jeden dzień, a umowa z operatorem płatności od jednego do kilku dni roboczych, bo operator weryfikuje sklep i regulamin.

## Źródła

- [Prawo przedsiębiorców i ustawa o prawach konsumenta – Internetowy System Aktów Prawnych](https://isap.sejm.gov.pl)
- [Rozporządzenie (UE) 2023/988 w sprawie ogólnego bezpieczeństwa produktów (GPSR)](https://eur-lex.europa.eu/eli/reg/2023/988/oj)
- [Rejestracja firmy i działalność nierejestrowana – biznes.gov.pl](https://www.biznes.gov.pl)
- [Prawa konsumenta w zakupach internetowych – UOKiK](https://prawakonsumenta.uokik.gov.pl)
- [Rejestr BDO – Ministerstwo Klimatu i Środowiska](https://bdo.mos.gov.pl)
$body$,
        'Jak założyć sklep internetowy w 2027? Poradnik krok po kroku', 'Jak założyć sklep internetowy w 2027 roku: forma prawna, platforma, płatności, wysyłka, regulamin, RODO i pierwsza sprzedaż. Lista kroków bez pomijania formalności.', 'PUBLISHED', true, now() - interval '0 minutes', now(), now())
ON CONFLICT (slug) DO NOTHING;

INSERT INTO platform_articles (id, slug, title, excerpt, category, cover, body, seo_title, seo_description, status, featured, published_at, created_at, updated_at)
VALUES (gen_random_uuid(), 'ile-kosztuje-sklep-internetowy', 'Ile kosztuje sklep internetowy?', 'Abonament platformy, domena, prowizje od płatności, wysyłki, księgowość, ZUS i marketing. Rozbijamy koszty sklepu na stałe i zmienne, żeby łatwo było policzyć własny budżet.', 'START', NULL, $body$Na pytanie „ile kosztuje sklep internetowy” nie ma jednej kwoty, ale da się je rozbić na składniki, które policzysz sam. **Koszty sklepu dzielą się na stałe (płacisz je co miesiąc, nawet bez zamówień) i zmienne (rosną z każdym zamówieniem).** Przy małym sklepie najważniejsze jest, żeby koszty stałe były niskie, a koszty zmienne uwzględnione w cenie produktu.

W tym artykule nie podajemy cenników konkretnych firm, bo zmieniają się kilka razy w roku. Zamiast tego pokazujemy, co trzeba wliczyć i gdzie sprawdzić aktualne stawki.

## Koszty jednorazowe na start

- **Projekt i konfiguracja sklepu** – na platformie z gotowymi szablonami możesz zrobić to sam, bez kosztów. Indywidualny projekt graficzny i wdrożenie przez agencję to wydatek od kilku do kilkudziesięciu tysięcy złotych.
- **Zdjęcia produktów** – samodzielnie (telefon, dobre światło dzienne, jasne tło) albo u fotografa produktowego, który zwykle liczy stawkę za zdjęcie lub za dzień pracy.
- **Logo i identyfikacja** – od darmowego, prostego logotypu z samego kroju pisma po zlecenie dla projektanta.
- **Dokumenty prawne** – wzór regulaminu i polityki prywatności albo regulamin przygotowany lub sprawdzony przez prawnika. Przy produktach regulowanych (kosmetyki, żywność, suplementy) ta druga opcja jest rozsądniejsza.
- **Towar na start** – często największa pozycja, jeśli kupujesz zapas. Można ją ograniczyć, sprzedając w przedsprzedaży, na zamówienie albo bez magazynu ([jak to zrobić](/blog/sklep-internetowy-bez-magazynu)).

## Koszty stałe co miesiąc

### Platforma sklepu

Platformy w abonamencie (SaaS) kosztują zwykle od kilkudziesięciu do kilkuset złotych miesięcznie, w zależności od planu, liczby produktów i funkcji. W cenie jest hosting, certyfikat SSL, aktualizacje i kopie zapasowe. Przy porównaniu sprawdź, czy platforma pobiera **prowizję od sprzedaży**, oprócz abonamentu, i ile kosztują dodatki: aplikacje, szablony i integracje.

Oprogramowanie open source (na przykład WooCommerce czy PrestaShop) jest bezpłatne, ale płacisz za serwer, płatne wtyczki lub moduły i czas osoby, która dba o aktualizacje i bezpieczeństwo. Przy policzeniu tego czasu sklep „za darmo” często okazuje się droższy od abonamentu.

### Domena

Domena .pl lub .com to koszt roczny. Promocyjna cena w pierwszym roku bywa symboliczna, ale odnowienie kosztuje zwykle od kilkudziesięciu do ponad stu złotych rocznie. Sprawdzaj cenę odnowienia, nie tylko rejestracji.

### Księgowość i ZUS

Jeśli prowadzisz jednoosobową działalność, dochodzą:

- **biuro rachunkowe albo program do księgowości** – biuro liczy zwykle według liczby dokumentów, a sklep generuje ich sporo, bo każda sprzedaż to dokument,
- **składki ZUS** – przez pierwsze miesiące możesz skorzystać z ulgi na start (płacisz tylko składkę zdrowotną), potem z preferencyjnych składek i „małego ZUS-u plus”, jeśli spełniasz warunki,
- **składka zdrowotna** – jej wysokość zależy od formy opodatkowania i dochodu.

Aktualne kwoty składek sprawdzisz na stronie ZUS. Zmieniają się co roku, dlatego nie podajemy ich tutaj.

Na start możesz też sprzedawać bez firmy, w ramach [działalności nierejestrowanej](/blog/sklep-internetowy-bez-dzialalnosci). Wtedy nie płacisz ZUS-u, ale obowiązuje Cię limit przychodu.

### Narzędzia dodatkowe

Program do fakturowania (jeśli wystawiasz faktury), poczta w domenie, narzędzie do newslettera, czasem program do obróbki zdjęć. Część z nich ma darmowe plany dla małych firm.

## Koszty zmienne – od każdego zamówienia

### Prowizje od płatności

Operatorzy płatności pobierają prowizję od każdej transakcji. Zwykle jest to procent od kwoty, czasem z opłatą stałą, a stawki różnią się między BLIK-iem, przelewem i kartą. Przy małej skali różnice są niewielkie, ale przy setkach zamówień miesięcznie warto negocjować. Aktualne stawki znajdziesz w cennikach operatorów: Przelewy24, PayU, Tpay, Stripe.

### Wysyłka i opakowania

Koszt nadania paczki zależy od przewoźnika, gabarytu i tego, czy masz umowę bezpośrednią, czy korzystasz z brokera. Do tego dochodzą kartony, wypełniacze, taśma i etykiety. Jeśli oferujesz darmową dostawę, ten koszt musi być w cenie produktu albo w progu kwotowym zamówienia.

### Zwroty

Klient kupujący przez internet ma 14 dni na odstąpienie od umowy bez podania przyczyny. W branżach takich jak odzież zwroty to stała pozycja budżetu: koszt odesłania (jeśli go pokrywasz), czas na obsługę i towar, którego czasem nie da się sprzedać jako nowego.

### Marketing

Reklamy w Google i Meta rozliczane są za kliknięcie lub wyświetlenie. Tu nie ma dolnej ani górnej granicy, ale jest prosta zasada: **koszt pozyskania zamówienia musi być niższy niż zysk na tym zamówieniu**. Tańsze kanały na start opisujemy w artykule [Jak zdobyć pierwszego klienta?](/blog/jak-zdobyc-pierwszego-klienta).

## Jak policzyć koszt jednego zamówienia

Weź średnie zamówienie w swoim sklepie i policz:

1. Cena brutto zapłacona przez klienta.
2. Minus VAT, jeśli jesteś czynnym podatnikiem VAT.
3. Minus koszt towaru (zakup lub materiały i Twój czas).
4. Minus prowizja operatora płatności.
5. Minus wysyłka i opakowanie, w części, której nie płaci klient.
6. Minus średni koszt zwrotów (procent zamówień, które wracają, razy koszt jednego zwrotu).
7. Minus koszt reklamy przypadający na jedno zamówienie.

To, co zostaje, ma pokryć koszty stałe: abonament, księgowość, ZUS i Twoje wynagrodzenie. Jeśli koszty stałe to na przykład 1500 zł miesięcznie, a z jednego zamówienia zostaje 30 zł, potrzebujesz 50 zamówień miesięcznie, żeby wyjść na zero.

## Przykładowe budżety

Zamiast podawać „średnie koszty”, które nie pasują do nikogo, pokażemy trzy typowe scenariusze:

- **Test pomysłu bez firmy** – platforma w najtańszym planie, domena, płatności przelewem i BLIK-iem, wysyłka przez brokera bez umowy, zdjęcia telefonem. Koszty stałe ograniczają się do abonamentu i domeny.
- **Mały sklep na JDG** – do powyższego dochodzą księgowość, składki ZUS (z ulgami na początku) i niewielki budżet reklamowy.
- **Sklep z magazynem i reklamą** – większy zapas towaru, profesjonalne zdjęcia, stały budżet na kampanie, czasem pomoc przy obsłudze zamówień.

## Najczęstsze pytania

### Czy sklep internetowy można prowadzić za darmo?

Darmowe są niektóre programy open source i darmowe plany niektórych platform, zwykle z ograniczeniami albo prowizją od sprzedaży. Zawsze zapłacisz za płatności, wysyłkę i domenę, a przy oprogramowaniu na własnym serwerze także za hosting.

### Co jest tańsze: Allegro czy własny sklep?

Na marketplace płacisz prowizję od każdej sprzedaży, a we własnym sklepie przede wszystkim abonament i marketing. Wiele firm łączy oba kanały: marketplace daje ruch na start, a własny sklep buduje markę i bazę stałych klientów.

### Ile trzeba mieć pieniędzy na start?

Tyle, żeby pokryć koszty jednorazowe i kilka miesięcy kosztów stałych bez zamówień. Największą pozycją jest zwykle towar. Jeśli go ograniczysz (przedsprzedaż, produkcja na zamówienie, dropshipping), próg wejścia spada do kilkuset złotych.

## Ile kosztuje sklep w Sklepo

W Sklepo płacisz abonament według wybranego planu, a [szablony](/szablony), edytor wyglądu i integracje z polskimi płatnościami i przewoźnikami są w panelu. Aktualne ceny planów i to, co obejmują, znajdziesz w [cenniku](/cennik). Prowizje operatora płatności i koszty wysyłki rozliczasz bezpośrednio z ich dostawcami.

## Źródła

- [Składki i ulgi dla przedsiębiorców – ZUS](https://www.zus.pl)
- [Podatki w działalności gospodarczej – podatki.gov.pl](https://www.podatki.gov.pl)
- [Ustawa o prawach konsumenta – Internetowy System Aktów Prawnych](https://isap.sejm.gov.pl)
$body$,
        'Ile kosztuje sklep internetowy? Koszty stałe i zmienne', 'Ile kosztuje sklep internetowy: platforma, domena, prowizje od płatności, wysyłka, księgowość, ZUS i reklama. Jak policzyć budżet na start i koszt jednego zamówienia.', 'PUBLISHED', false, now() - interval '1 minutes', now(), now())
ON CONFLICT (slug) DO NOTHING;

INSERT INTO platform_articles (id, slug, title, excerpt, category, cover, body, seo_title, seo_description, status, featured, published_at, created_at, updated_at)
VALUES (gen_random_uuid(), 'najlepsze-platformy-e-commerce', 'Najlepsze platformy e-commerce w 2027 roku', 'Shopify, WooCommerce, PrestaShop, Shoper, IdoSell i Sklepo – czym się różnią, dla kogo są i na co uważać przy wyborze. Uczciwe porównanie modeli, a nie ranking z ukrytą reklamą.', 'START', NULL, $body$Nie ma jednej najlepszej platformy e-commerce, są platformy lepiej lub gorzej dopasowane do Twojego sklepu. **Najważniejsza decyzja to wybór modelu: gotowa platforma w abonamencie (SaaS) czy oprogramowanie open source na własnym serwerze.** Dopiero potem porównuje się konkretne rozwiązania.

Uprzedzamy: to blog Sklepo, więc piszemy także o naszej platformie. Staraliśmy się opisać każde rozwiązanie rzetelnie, łącznie z tym, czego Sklepo jeszcze nie ma. Ceny pomijamy, bo zmieniają się często. Sprawdź je na stronach producentów.

## SaaS czy open source?

**Platforma SaaS** to sklep w abonamencie. Dostawca utrzymuje serwery, aktualizacje, bezpieczeństwo i certyfikat SSL, a Ty logujesz się do panelu i sprzedajesz. Zalety to szybki start i brak prac technicznych. Wady: ograniczone zmiany poza tym, na co pozwala platforma, i zależność od dostawcy.

**Open source** to oprogramowanie, które instalujesz na własnym hostingu. Masz pełną kontrolę i możesz zmienić wszystko, ale odpowiadasz za aktualizacje, kopie zapasowe, wydajność i bezpieczeństwo. W praktyce potrzebujesz programisty albo agencji na stałe.

Dla pierwszego sklepu i małych firm zwykle lepszy jest SaaS. Open source wybiera się, gdy sklep ma nietypowe procesy, a firma ma budżet na rozwój.

## Shopify

Globalna platforma SaaS z bardzo dużym ekosystemem aplikacji i szablonów. Dobrze sprawdza się w sprzedaży zagranicznej i przy markach, które chcą rozbudowywać sklep o dodatkowe funkcje.

- **Mocne strony:** dojrzały produkt, ogromny wybór aplikacji, sprzedaż na wiele rynków.
- **Na co uważać:** część polskich rozwiązań (płatności, przewoźnicy, faktury) działa przez aplikacje firm trzecich, które mają własne opłaty. Łączny koszt warto policzyć razem z aplikacjami.

## WooCommerce

Darmowa wtyczka sklepu do WordPressa, popularna wśród firm, które już mają stronę na WordPressie albo prowadzą rozbudowanego bloga.

- **Mocne strony:** elastyczność, ogromna liczba wtyczek, łatwe łączenie sklepu z treściami.
- **Na co uważać:** odpowiedzialność za hosting, aktualizacje WordPressa, wtyczek i motywu oraz za bezpieczeństwo. Przy większym ruchu potrzebny jest wydajny serwer.

## PrestaShop

Oprogramowanie open source przeznaczone wyłącznie do e-commerce, z wieloma modułami i szablonami.

- **Mocne strony:** rozbudowane funkcje sklepowe, wiele gotowych modułów, pełna kontrola nad kodem.
- **Na co uważać:** wiele modułów jest płatnych, aktualizacje między wersjami bywają pracochłonne, potrzebne jest wsparcie techniczne.

## Shoper

Polska platforma SaaS, od lat popularna wśród małych i średnich sklepów w Polsce.

- **Mocne strony:** polskie płatności, przewoźnicy i integracje, polskie wsparcie, rozbudowany ekosystem dodatków.
- **Na co uważać:** sprawdź, które funkcje są w abonamencie, a które w płatnych dodatkach lub wyższych planach.

## IdoSell

Polska platforma SaaS skierowana do sklepów rosnących i dużych, z rozbudowanymi funkcjami magazynowymi i sprzedażą wielokanałową.

- **Mocne strony:** bardzo szeroki zakres funkcji, obsługa dużych katalogów i wielu kanałów sprzedaży.
- **Na co uważać:** wdrożenie i nauka panelu wymagają więcej czasu, a dla małego sklepu część możliwości może być zbędna.

## Sklepo

Nasza platforma SaaS dla sklepów, które chcą szybko wystartować z polskimi płatnościami i wysyłkami, bez programowania.

- **Co jest w panelu:** edytor wyglądu z gotowymi [szablonami](/szablony) (kolory całego sklepu i każdej sekcji osobno, podgląd na telefonie), produkty z wariantami i magazynem, zamówienia, zwroty, opinie, promocje i kody rabatowe z najniższą ceną z 30 dni, SEO z podglądem wyniku w Google, przekierowaniami 301 i mapą strony, pliki produktowe dla Google Zakupów, Ceneo i Meta. Do tego płatności (Przelewy24, PayU, Tpay, Stripe), wysyłki (InPost, Furgonetka, Apaczka), Allegro, BaseLinker i Fakturownia.
- **Czego jeszcze nie ma:** na start dostępne są cztery szablony, nie ma też sklepu z aplikacjami firm trzecich ani importu produktów z pliku CSV (import CSV działa dla klientów).
- **Ceny:** w [cenniku](/cennik).

## Jak porównywać platformy – 7 pytań

1. **Ile kosztuje całość?** Abonament plus prowizja od sprzedaży plus płatne dodatki plus praca programisty.
2. **Czy są polskie płatności i przewoźnicy?** BLIK, szybkie przelewy, automaty paczkowe, kurierzy, najlepiej bez płatnych pośredników.
3. **Czy platforma spełnia polskie i unijne wymogi?** Najniższa cena z 30 dni przy promocjach, dane producenta w ofercie (GPSR), obsługa zwrotów.
4. **Jak wygląda zmiana wyglądu?** Czy zrobisz ją sam w edytorze, czy potrzebujesz programisty?
5. **Jak wygląda SEO?** Własne tytuły i opisy, przyjazne adresy, przekierowania 301, mapa strony, dane strukturalne produktów.
6. **Jakie są kanały sprzedaży?** Marketplace'y, porównywarki, media społecznościowe.
7. **Jak odejść?** Czy wyeksportujesz produkty, klientów i zamówienia, gdy zechcesz zmienić platformę?

Szczegółowe omówienie tych kryteriów znajdziesz w artykule [Jaka platforma do sklepu internetowego?](/blog/jaka-platforma-do-sklepu-internetowego).

## Podsumowanie

- **Pierwszy sklep, mały katalog, sprzedaż w Polsce:** platforma SaaS z polskimi integracjami w standardzie.
- **Sprzedaż za granicę i rozbudowa aplikacjami:** globalne SaaS.
- **Sklep z treściami i własnym zespołem technicznym:** WooCommerce.
- **Nietypowe procesy i budżet na rozwój:** open source albo platforma dla dużych sklepów.

Zanim podpiszesz umowę, przetestuj panel w okresie próbnym: dodaj kilka produktów, złóż testowe zamówienie i sprawdź, ile kroków zajmuje Ci codzienna praca.

## Najczęstsze pytania

### Która platforma jest najtańsza?

Najtańsza jest ta, przy której łączny koszt (abonament, prowizje, dodatki, praca techniczna) jest najniższy dla Twojej skali. Darmowe oprogramowanie na własnym serwerze rzadko jest najtańsze, gdy policzysz czas na jego utrzymanie.

### Czy można później zmienić platformę?

Tak, ale wymaga to przeniesienia danych i przekierowań adresów, żeby nie stracić pozycji w Google. Opisujemy to w poradniku [Jak przenieść sklep internetowy?](/blog/jak-przeniesc-sklep-internetowy).

## Źródła

- [Dyrektywa Omnibus i informacja o najniższej cenie – UOKiK](https://www.uokik.gov.pl)
- [Rozporządzenie (UE) 2023/988 w sprawie ogólnego bezpieczeństwa produktów (GPSR)](https://eur-lex.europa.eu/eli/reg/2023/988/oj)
$body$,
        'Najlepsze platformy e-commerce 2027 – porównanie', 'Porównanie platform e-commerce w 2027 roku: SaaS i open source, Shopify, WooCommerce, PrestaShop, Shoper, IdoSell i Sklepo. Dla kogo jest każda i na co uważać.', 'PUBLISHED', false, now() - interval '2 minutes', now(), now())
ON CONFLICT (slug) DO NOTHING;

INSERT INTO platform_articles (id, slug, title, excerpt, category, cover, body, seo_title, seo_description, status, featured, published_at, created_at, updated_at)
VALUES (gen_random_uuid(), 'co-sprzedawac-w-internecie', 'Co sprzedawać w internecie w 2027 roku?', 'Jak znaleźć produkt, który ma popyt, marżę i da się go wysłać bez kłopotów. Kryteria wyboru, darmowe sposoby sprawdzania popytu i kategorie, w których małe sklepy mają szansę.', 'START', NULL, $body$Dobry produkt do sprzedaży w internecie spełnia jednocześnie cztery warunki: **ma popyt, który da się sprawdzić, daje marżę wystarczającą na reklamę i zwroty, łatwo go wysłać i masz powód, dla którego klient kupi go właśnie u Ciebie**. Trend z mediów społecznościowych bez tych warunków to zwykle krótka przygoda.

Zamiast listy „produktów, które sprzedają się najlepiej”, kopiowanej z roku na rok, pokazujemy, jak samodzielnie ocenić pomysł. Jeśli szukasz inspiracji, zajrzyj do artykułu [30 pomysłów na sklep internetowy](/blog/pomysly-na-sklep-internetowy), a koszty policzysz z pomocą poradnika [Ile kosztuje sklep internetowy?](/blog/ile-kosztuje-sklep-internetowy).

## Cztery kryteria dobrego produktu

### 1. Popyt, który da się zmierzyć

Ludzie muszą już szukać tego produktu lub rozwiązywanego przez niego problemu. Sprawdzisz to bezpłatnie:

- **Google Trends** – czy zainteresowanie rośnie, spada, czy jest sezonowe,
- **podpowiedzi wyszukiwarki** – co Google podpowiada po wpisaniu nazwy produktu,
- **Allegro i inne marketplace'y** – liczba ofert, liczba sprzedanych sztuk przy ofertach i opinie,
- **grupy i fora tematyczne** – o co ludzie pytają, na co narzekają w istniejących produktach.

### 2. Marża

Policz marżę na jednej sztuce: cena sprzedaży netto minus koszt zakupu lub wytworzenia, opakowanie, prowizja od płatności i dopłata do wysyłki. Przy produktach tanich, kosztujących kilkanaście złotych, wysyłka i prowizje zjadają większość zysku. Dlatego lepiej sprzedawać je w zestawach albo jako uzupełnienie droższych.

### 3. Logistyka

Najłatwiejsze w sprzedaży są produkty małe, lekkie, nietłukące się i niepsujące. Duże gabaryty, szkło, produkty chłodzone i towary z datą ważności wymagają specjalnego pakowania i wyższych stawek wysyłki, a każda szkoda w transporcie obniża marżę.

### 4. Przewaga

Klient porówna Cię z Allegro, Amazonem i sieciówkami. Musisz dać mu powód, by kupił u Ciebie: własną markę lub produkt, którego nie ma gdzie indziej, specjalizację i wiedzę (na przykład sklep tylko z akcesoriami do jednej rasy psów), personalizację, lepsze doradztwo albo szybszą obsługę w niszy.

## Gdzie mały sklep ma szansę

Duże sklepy wygrywają ceną i asortymentem. Małe wygrywają tym, czego dużym trudno się nauczyć:

- **Produkty własne i rękodzieło** – świece, biżuteria, ceramika, odzież szyta w małych seriach. Zobacz [jak sprzedawać rękodzieło](/blog/jak-sprzedawac-rekodzielo).
- **Nisze z pasją** – hobby, w których klienci są gotowi zapłacić więcej za dobór i wiedzę (wędkarstwo, akwarystyka, gry planszowe, modelarstwo).
- **Biżuteria autorska** – mała, lekka i tania w wysyłce. Zobacz, [jak sprzedawać własną biżuterię](/blog/jak-sprzedawac-wlasna-bizuterie).
- **Personalizacja** – grawer, nadruk z imieniem, produkty na prezent.
- **Produkty dla konkretnej grupy** – rodzice wcześniaków, osoby z alergiami, właściciele małych mieszkań.
- **Odzież i butiki z selekcją** – nie tani asortyment, ale wyselekcjonowana kolekcja i styl. Opisujemy to w poradniku [jak założyć butik internetowy](/blog/jak-zalozyc-butik-internetowy).

## Produkty, przy których potrzebne są dodatkowe formalności

Niektóre kategorie mają własne przepisy. To nie znaczy, że trzeba je omijać, ale trzeba je znać przed startem:

- **kosmetyki** – unijne rozporządzenie o produktach kosmetycznych, osoba odpowiedzialna, ocena bezpieczeństwa i zgłoszenie w portalu CPNP ([poradnik o kosmetykach](/blog/jak-sprzedawac-kosmetyki-przez-internet)),
- **żywność i suplementy** – zatwierdzenie lub wpis do rejestru u Państwowej Inspekcji Sanitarnej, wymogi dotyczące etykiet,
- **zabawki i produkty dla dzieci** – oznakowanie CE i normy bezpieczeństwa,
- **wyroby z metali szlachetnych** – obowiązek badania i oznaczenia cechą probierczą, z wyjątkami dla bardzo lekkich wyrobów,
- **świece zapachowe** – informacje o bezpieczeństwie i, w zależności od składu olejków, oznakowanie zgodne z przepisami o klasyfikacji mieszanin ([poradnik o świecach](/blog/jak-sprzedawac-swiece-sojowe)).

Każdy produkt sprzedawany konsumentom w UE podlega też rozporządzeniu o ogólnym bezpieczeństwie produktów (GPSR). Oferta musi zawierać dane producenta i informacje potrzebne do bezpiecznego użycia.

## Jak przetestować pomysł tanio

1. **Przedsprzedaż** – pokaż produkt (prototyp, wizualizację) i zbierz zamówienia z terminem wysyłki, zanim kupisz towar.
2. **Mała seria** – zamów minimum od dostawcy albo wyprodukuj kilkanaście sztuk i sprawdź reakcję.
3. **Marketplace jako test** – wystaw kilka produktów na Allegro lub Vinted, zanim zainwestujesz w markę.
4. **Działalność nierejestrowana** – możesz sprzedawać bez rejestracji firmy, dopóki mieścisz się w limicie przychodu ([zasady](/blog/sklep-internetowy-bez-dzialalnosci)).

## Najczęstsze błędy

- Wybór produktu tylko dlatego, że „wszyscy go sprzedają” – wtedy konkurujesz wyłącznie ceną.
- Pominięcie kosztów wysyłki i zwrotów w kalkulacji marży.
- Zakup dużej partii towaru przed sprawdzeniem popytu.
- Brak sprawdzenia wymogów prawnych dla kategorii.
- Kopiowanie opisów i zdjęć producenta, przez co sklep niczym się nie wyróżnia, także w Google.

## Najczęstsze pytania

### Czy warto sprzedawać produkty z Chin?

Może się opłacać, ale to Ty odpowiadasz wobec klienta za zgodność i bezpieczeństwo produktu. Przy imporcie spoza UE dochodzą cło, VAT i obowiązki wynikające z GPSR, w tym wskazanie podmiotu odpowiedzialnego w UE. Zamów próbki, sprawdź dokumenty i certyfikaty, zanim kupisz partię.

### Lepiej mieć dużo produktów czy mało?

Na start lepiej mniej produktów z dobrymi zdjęciami i opisami niż setki pozycji bez treści. Dobrze opisany, wąski asortyment łatwiej wypromować i lepiej radzi sobie w wyszukiwarce.

## Źródła

- [Google Trends](https://trends.google.com)
- [Rozporządzenie (UE) 2023/988 w sprawie ogólnego bezpieczeństwa produktów (GPSR)](https://eur-lex.europa.eu/eli/reg/2023/988/oj)
- [Rozporządzenie (WE) nr 1223/2009 dotyczące produktów kosmetycznych](https://eur-lex.europa.eu/eli/reg/2009/1223/oj)
- [Prawo probiercze – Internetowy System Aktów Prawnych](https://isap.sejm.gov.pl)
$body$,
        'Co sprzedawać w internecie w 2027? Jak wybrać produkt', 'Co sprzedawać w internecie w 2027 roku: jak sprawdzić popyt, policzyć marżę, ocenić konkurencję i logistykę. Kategorie z szansą dla małych sklepów i błędy na start.', 'PUBLISHED', false, now() - interval '3 minutes', now(), now())
ON CONFLICT (slug) DO NOTHING;

INSERT INTO platform_articles (id, slug, title, excerpt, category, cover, body, seo_title, seo_description, status, featured, published_at, created_at, updated_at)
VALUES (gen_random_uuid(), 'sklep-internetowy-bez-programowania', 'Jak założyć sklep internetowy bez programowania?', 'Gotowa platforma, szablon, edytor wyglądu i integracje, które włączasz jednym kliknięciem. Co zrobisz sam bez znajomości kodu, a kiedy naprawdę potrzebujesz programisty.', 'START', NULL, $body$Sklep internetowy bez programowania zakładasz na **platformie w abonamencie (SaaS)**. Wygląd ustawiasz w edytorze na gotowym szablonie, produkty dodajesz przez formularz, a płatności i wysyłki włączasz w panelu. Nie potrzebujesz serwera, znajomości HTML ani instalowania czegokolwiek. Programista przydaje się dopiero przy nietypowych integracjach lub funkcjach, których platforma nie oferuje.

## Dlaczego platforma SaaS, a nie WordPress czy PrestaShop

Oprogramowanie open source jest darmowe, ale trzeba je zainstalować na serwerze, aktualizować i zabezpieczać. Nawet jeśli instalator robi większość pracy, prędzej czy później trafisz na konflikt wtyczek, błąd po aktualizacji albo problem z wydajnością. Wtedy potrzebny jest ktoś techniczny.

Na platformie SaaS te sprawy są po stronie dostawcy: hosting, certyfikat SSL, kopie zapasowe, aktualizacje bezpieczeństwa, a często także zgodność z nowymi przepisami (na przykład informacja o najniższej cenie z 30 dni). Ty zajmujesz się ofertą i klientami.

## Krok po kroku: sklep bez kodu

### 1. Załóż konto i wybierz branżę

Większość platform pozwala zacząć od okresu próbnego. Wybór branży przy zakładaniu sklepu pomaga, jeśli platforma podpowiada na jego podstawie kategorie i rodzaje wariantów, na przykład rozmiary dla odzieży i pojemności dla kosmetyków.

### 2. Wybierz szablon

Szablon to gotowy układ sklepu: nagłówek, strona główna, karta produktu, koszyk. Wybieraj szablon pod kątem struktury, a nie zdjęć z prezentacji. Zdjęcia i kolory zmienisz, ale układ zostaje. Sprawdź podgląd na telefonie, bo większość klientów kupuje właśnie na nim.

### 3. Dopasuj wygląd w edytorze

W edytorze wizualnym zmieniasz bez kodu:

- logo, kolory i kroje pisma,
- kolejność i zawartość sekcji strony głównej (baner, kategorie, polecane produkty, opinie, newsletter),
- teksty i zdjęcia w sekcjach,
- menu i stopkę.

Dobra zasada: dwa kolory marki plus neutralne tło i jeden krój pisma do nagłówków. Im mniej dekoracji, tym lepiej widać produkty.

### 4. Dodaj produkty

Każdy produkt to nazwa, opis, zdjęcia, cena, stan magazynowy i, jeśli trzeba, warianty (rozmiar, kolor). Wypełnij też pola, które pomagają w wyszukiwarce: tytuł i opis dla Google oraz przyjazny adres strony. Więcej o tym w artykule [SEO sklepu internetowego](/blog/seo-sklepu-internetowego).

### 5. Włącz płatności i wysyłki

Na dobrej platformie operatorów płatności i przewoźników podłączasz w panelu: logujesz się na konto operatora albo wklejasz klucze z jego panelu. Programista nie jest potrzebny. Sprawdź, czy platforma obsługuje BLIK, szybkie przelewy i automaty paczkowe bez dodatkowych wtyczek.

### 6. Uzupełnij strony informacyjne

Regulamin, polityka prywatności, zwroty i reklamacje, kontakt, a także „o nas”, które buduje zaufanie, szczególnie w małym sklepie. Platformy często mają wzory dokumentów. Pamiętaj, żeby dopasować je do swoich zasad.

### 7. Przetestuj i opublikuj

Złóż testowe zamówienie z każdą metodą płatności i dostawy, sprawdź e-maile do klienta i wygląd na telefonie. Potem podłącz domenę i opublikuj sklep.

## Co zrobisz bez programisty, a do czego go potrzebujesz

**Bez programisty:**

- cały wygląd w ramach szablonu i edytora,
- produkty, kategorie, warianty, promocje i kody rabatowe,
- płatności, wysyłki, faktury, integracje z marketplace'ami dostępne na platformie,
- podstawowe SEO, przekierowania, mapa strony,
- pliki produktowe dla porównywarek i reklam produktowych.

**Z programistą:**

- integracja z Twoim własnym systemem (na przykład z hurtownią bez gotowego połączenia),
- niestandardowy konfigurator produktu,
- funkcje, których platforma nie ma, jeśli udostępnia API.

Jeśli od początku wiesz, że potrzebujesz kilku nietypowych integracji, rozważ platformę z otwartym API albo rozwiązanie open source. Porównanie znajdziesz w artykule [Najlepsze platformy e-commerce w 2027 roku](/blog/najlepsze-platformy-e-commerce).

## Najczęstsze błędy przy sklepie „bez kodu”

- **Wybór platformy po wyglądzie szablonu** zamiast po funkcjach: płatnościach, wysyłkach, SEO i kosztach dodatków.
- **Przeładowanie strony głównej** sliderami i animacjami, które spowalniają sklep na telefonie.
- **Brak testowego zamówienia** przed publikacją.
- **Brak planu na ruch** – sklep bez kodu nadal potrzebuje klientów. Zobacz [jak zdobyć pierwszego klienta](/blog/jak-zdobyc-pierwszego-klienta).

## Sklep bez programowania w Sklepo

W Sklepo wybierasz jeden z gotowych [szablonów](/szablony) i zmieniasz go w edytorze: sekcje strony głównej, kolory całego sklepu i każdej sekcji osobno, nagłówek i stopkę, z podglądem na komputerze i telefonie oraz zapisem szkicu przed publikacją. Płatności, wysyłki, Allegro, BaseLinkera i Fakturownię podłączasz w panelu w zakładce integracji. Tytuły i opisy dla Google uzupełniają się automatycznie, a Ty możesz je poprawić z podglądem wyniku wyszukiwania. Plany znajdziesz w [cenniku](/cennik).

## Najczęstsze pytania

### Czy sklep bez kodu będzie wolniejszy?

Nie musi. Szybkość zależy od platformy, szablonu i zdjęć. Największy wpływ ma zwykle waga zdjęć i liczba elementów na stronie głównej, a nie to, czy sklep zbudowano bez kodu.

### Czy mogę później przejść na własny projekt?

Tak. Jeśli sklep urośnie, możesz zamówić indywidualny projekt na tej samej platformie albo przenieść się na inną. Opisujemy to w artykule [Jak przenieść sklep internetowy?](/blog/jak-przeniesc-sklep-internetowy).

## Źródła

- [Wytyczne Google dotyczące SEO dla początkujących – Google Search Central](https://developers.google.com/search/docs/fundamentals/seo-starter-guide)
- [Prawa konsumenta w zakupach internetowych – UOKiK](https://prawakonsumenta.uokik.gov.pl)
$body$,
        'Sklep internetowy bez programowania – jak go założyć', 'Jak założyć sklep internetowy bez programowania: platforma SaaS, szablon, edytor wyglądu, płatności i wysyłki bez kodu. Kiedy potrzebny jest programista.', 'PUBLISHED', false, now() - interval '4 minutes', now(), now())
ON CONFLICT (slug) DO NOTHING;

INSERT INTO platform_articles (id, slug, title, excerpt, category, cover, body, seo_title, seo_description, status, featured, published_at, created_at, updated_at)
VALUES (gen_random_uuid(), 'sklep-internetowy-z-odzieza', 'Jak założyć sklep internetowy z odzieżą?', 'Model biznesowy, dostawcy, tabele rozmiarów, etykiety ze składem, zdjęcia i zwroty. Co trzeba przygotować, żeby sklep odzieżowy zarabiał mimo zwrotów i konkurencji sieciówek.', 'INDUSTRIES', NULL, $body$Sklep internetowy z odzieżą zakładasz tak jak każdy inny sklep: firma, platforma, płatności, wysyłka. Branża modowa ma jednak swoje wyzwania. **Największe z nich to zwroty, dopasowanie rozmiarów i konkurencja sieciówek.** Sklep, który od początku dobrze opisuje rozmiary, ma przemyślany asortyment i dobre zdjęcia, wygrywa z tymi, którzy konkurują tylko ceną.

Ogólne kroki zakładania sklepu opisujemy w artykule [Jak założyć sklep internetowy w 2027 roku?](/blog/jak-zalozyc-sklep-internetowy). Tutaj skupiamy się na tym, co specyficzne dla odzieży.

## Wybierz model biznesowy

- **Odsprzedaż z hurtowni** – kupujesz gotowe kolekcje od polskich lub zagranicznych hurtowni. Szybki start, ale ten sam towar ma wielu sprzedawców, więc trudno się wyróżnić.
- **Własna marka szyta w Polsce** – projektujesz, a szwalnia szyje małe serie. Wyższy koszt jednostkowy, ale unikalny produkt i większa kontrola jakości.
- **Nadruk na zamówienie (print on demand)** – koszulki i bluzy z Twoimi projektami drukowane po zamówieniu. Brak magazynu, ale niższa marża.
- **Second hand i vintage** – każdy produkt jest jedyny w swoim rodzaju, więc każdy wymaga zdjęć i opisu.
- **Butik z selekcją** – starannie dobrane rzeczy od kilku marek pod konkretny styl. Opisujemy to w poradniku [Jak założyć butik internetowy?](/blog/jak-zalozyc-butik-internetowy).

## Dostawcy

Przy hurtowniach sprawdź minimalne zamówienie, możliwość dobierania rozmiarów, terminy dostaw kolejnych partii i to, czy dostawca udostępnia zdjęcia (i na jakich zasadach możesz ich używać). Przy szwalniach zamów próbki, zapytaj o minimalne serie na model, tolerancje wymiarów i czas realizacji. Więcej o szukaniu i sprawdzaniu partnerów w artykule [Jak znaleźć dostawców do sklepu internetowego?](/blog/jak-znalezc-dostawcow-do-sklepu).

## Oznakowanie: skład i pielęgnacja

Wyroby włókiennicze sprzedawane w UE muszą mieć informację o składzie surowcowym zgodnie z rozporządzeniem (UE) nr 1007/2011. Skład podaje się nazwami włókien i procentami, na przykład „95% bawełna, 5% elastan”. Informacja o składzie musi być dostępna dla kupującego **przed zakupem**, więc w sklepie internetowym podajesz ją w opisie produktu, a nie tylko na metce.

Instrukcja prania nie jest w UE obowiązkowa w tym samym trybie co skład, ale klienci jej oczekują, a wpływa ona na liczbę reklamacji. Podawaj ją w każdym opisie.

Pamiętaj też o danych producenta i informacjach o bezpieczeństwie wymaganych przez GPSR. Przy odzieży dziecięcej dochodzą dodatkowe wymogi, na przykład zakaz sznurków w niektórych miejscach ubrań dla małych dzieci (norma EN 14682).

## Rozmiary – najważniejsza część opisu

Większość zwrotów w modzie wynika ze złego rozmiaru. Ograniczysz je, jeśli:

- **podajesz wymiary konkretnego produktu w centymetrach** (szerokość pod pachami, długość, długość rękawa), a nie tylko ogólną tabelę „S–M–L”,
- **piszesz, jak leży krój** (oversize, dopasowany, regularny) i jaki rozmiar nosi modelka lub model, z jej lub jego wzrostem,
- **dodajesz instrukcję mierzenia** – jak zmierzyć ulubioną rzecz z szafy i porównać z tabelą,
- **zbierasz pytania klientów** i dopisujesz odpowiedzi do opisów.

Każdy rozmiar i kolor powinien być osobnym wariantem z własnym stanem magazynowym, żeby klient nie zamówił czegoś, czego już nie ma.

## Zdjęcia

Klient nie może dotknąć materiału, więc zdjęcia muszą go zastąpić:

- ujęcie całości na jednolitym tle,
- zdjęcie na modelu lub modelce, pokazujące, jak rzecz leży,
- zbliżenie na fakturę materiału, szwy i detale,
- zdjęcie tyłu i, jeśli ma to znaczenie, metki ze składem.

Zachowaj ten sam kadr, tło i światło we wszystkich produktach. Lista kategorii wygląda wtedy spójnie, a sklep jak marka, nie jak tablica ogłoszeń.

## Zwroty

Konsument ma 14 dni na odstąpienie od umowy zawartej przez internet bez podania przyczyny i kolejne 14 dni na odesłanie towaru. Ty musisz zwrócić pieniądze za produkt i najtańszy oferowany sposób dostawy. Koszt odesłania pokrywa konsument, chyba że w regulaminie zdecydujesz inaczej.

Wlicz zwroty w ceny. Przygotuj prosty proces: formularz zwrotu, jasną instrukcję, szybki zwrot pieniędzy. To buduje zaufanie i zachęca do kolejnych zakupów. Konsument odpowiada za zmniejszenie wartości rzeczy, jeśli korzystał z niej w sposób wykraczający poza sprawdzenie charakteru, cech i funkcjonowania.

## Marketing w modzie

- **Instagram i TikTok** – moda sprzedaje się obrazem, a krótkie wideo pokazujące, jak rzecz leży w ruchu, działa lepiej niż statyczne zdjęcie. Zobacz [jak sprzedawać na Instagramie](/blog/jak-sprzedawac-na-instagramie).
- **Stylizacje** – łącz produkty w zestawy i pokazuj je w sklepie i mediach społecznościowych.
- **Newsletter** – informuj o nowych kolekcjach i dostawach. Stali klienci w modzie wracają, jeśli wiedzą, kiedy pojawia się coś nowego.
- **SEO kategorii** – „sukienki lniane”, „bluzy oversize damskie”: dobrze opisane kategorie z unikalnym tekstem zbierają ruch latami ([SEO sklepu](/blog/seo-sklepu-internetowego)).

## Sklep odzieżowy w Sklepo

Przy zakładaniu sklepu w Sklepo wybierasz branżę „Odzież” i dostajesz kategorie na start (damskie z podkategoriami, męskie, bielizna, wyprzedaż) oraz gotowe zestawy wariantów: rozmiary, kolory i materiały. Każdy wariant ma własny stan magazynowy, a zwroty obsługujesz w panelu zamówień. Zobacz [szablony](/szablony) i [cennik](/cennik).

## Najczęstsze pytania

### Czy mogę sprzedawać ubrania bez firmy?

Tak, w ramach działalności nierejestrowanej, dopóki mieścisz się w limicie przychodu. Obowiązki wobec konsumentów, w tym zwroty i reklamacje, są takie same jak w firmie ([szczegóły](/blog/sklep-internetowy-bez-dzialalnosci)).

### Czy mogę używać zdjęć z hurtowni?

Tylko jeśli hurtownia wyraźnie na to pozwala. Pamiętaj też, że te same zdjęcia ma wielu sklepów, więc nie wyróżnisz się nimi ani w oczach klientów, ani w Google.

## Źródła

- [Rozporządzenie (UE) nr 1007/2011 w sprawie nazw włókien i etykietowania wyrobów włókienniczych](https://eur-lex.europa.eu/eli/reg/2011/1007/oj)
- [Rozporządzenie (UE) 2023/988 w sprawie ogólnego bezpieczeństwa produktów (GPSR)](https://eur-lex.europa.eu/eli/reg/2023/988/oj)
- [Ustawa o prawach konsumenta – Internetowy System Aktów Prawnych](https://isap.sejm.gov.pl)
- [Prawo odstąpienia od umowy – UOKiK](https://prawakonsumenta.uokik.gov.pl)
$body$,
        'Jak założyć sklep internetowy z odzieżą – poradnik', 'Jak założyć sklep z odzieżą: model biznesowy, dostawcy, tabele rozmiarów, oznakowanie składu, zdjęcia, zwroty i marketing w branży modowej.', 'PUBLISHED', false, now() - interval '5 minutes', now(), now())
ON CONFLICT (slug) DO NOTHING;

INSERT INTO platform_articles (id, slug, title, excerpt, category, cover, body, seo_title, seo_description, status, featured, published_at, created_at, updated_at)
VALUES (gen_random_uuid(), 'jak-zalozyc-butik-internetowy', 'Jak założyć butik internetowy?', 'Butik to nie mały sklep z ubraniami, tylko wyselekcjonowana kolekcja z wyraźnym stylem. Jak zbudować koncept, dobrać asortyment, kupować dostawy i sprzedawać, żeby klientki wracały.', 'INDUSTRIES', NULL, $body$Butik internetowy różni się od zwykłego sklepu odzieżowego tym, że **sprzedaje styl i selekcję, a nie asortyment**. Klientka przychodzi do butiku, bo ufa Twojemu gustowi: wie, że znajdzie tu dopasowane do siebie rzeczy, bez przekopywania się przez tysiące produktów. Dlatego zakładanie butiku zaczyna się od konceptu, a dopiero potem od platformy.

Formalności i ogólne kroki opisujemy w artykułach [Jak założyć sklep internetowy w 2027 roku?](/blog/jak-zalozyc-sklep-internetowy) i [Jak założyć sklep internetowy z odzieżą?](/blog/sklep-internetowy-z-odzieza). Tutaj skupiamy się na tym, co sprawia, że butik działa.

## 1. Koncept: dla kogo i w jakim stylu

Zapisz w dwóch–trzech zdaniach, dla kogo jest butik i czym się wyróżnia. Na przykład: „Minimalistyczne ubrania z naturalnych tkanin dla kobiet 30+, które pracują w biurze i nie lubią sezonowych trendów”. Taki opis pomaga w każdej decyzji: co zamówić, jakie zdjęcia zrobić, jakim językiem pisać opisy, gdzie się reklamować.

Sprawdź też, kto już sprzedaje w podobnym stylu. Nisza nie musi być pusta. Ważne, żebyś mogła lub mógł zaproponować coś innego: inny przedział cen, lepsze doradztwo, polskich producentów, większe rozmiary.

## 2. Selekcja asortymentu

- **Mniej modeli, przemyślane kolory** – kilkanaście–kilkadziesiąt modeli, które da się ze sobą łączyć, wygląda lepiej niż sto przypadkowych rzeczy.
- **Pełna rozmiarówka w kluczowych modelach** – lepiej mieć pięć modeli w każdym rozmiarze niż dwadzieścia w dwóch.
- **Bestsellery i nowości** – kilka stałych modeli, które zawsze są dostępne, plus mniejsze, regularne dostawy nowości.
- **Dodatki** – biżuteria, torebki, paski i szale podnoszą wartość koszyka i ułatwiają stylizacje.

## 3. Dostawcy i zatowarowanie

Butiki najczęściej kupują towar od polskich producentów i hurtowni (także na targach i w hurtowniach stacjonarnych) oraz od zagranicznych hurtowni, a niektóre szyją własne kolekcje w małych szwalniach.

Na start zamawiaj ostrożnie: kilka sztuk z modelu w kluczowych rozmiarach i dokładnie obserwuj, co się sprzedaje. Dopiero bestsellery zamawiaj ponownie. Zapytaj dostawców o możliwość dobierania pojedynczych rozmiarów, terminy kolejnych partii i zasady zwrotu wadliwego towaru. Więcej w artykule [Jak znaleźć dostawców do sklepu internetowego?](/blog/jak-znalezc-dostawcow-do-sklepu).

## 4. Zdjęcia i opisy w stylu butiku

Zdjęcia to Twoja witryna. W butiku działają:

- **spójna sesja** – to samo światło, tło i styl dla całej kolekcji,
- **stylizacje** – produkt pokazany w zestawie, z dodatkami,
- **zbliżenia na materiał** – klientka chce zobaczyć splot, grubość tkaniny, guziki,
- **wymiary i informacje o modelce** – wzrost i rozmiar, który ma na sobie.

Opisy pisz tak, jak rozmawiasz z klientką w sklepie stacjonarnym: do czego założyć daną rzecz, jak leży, z czym ją połączyć. Do tego obowiązkowo skład surowcowy i wymiary w centymetrach.

## 5. Obsługa klientek

W butiku przewagą jest relacja. Odpowiadaj szybko na pytania o rozmiar i dopasowanie: przez czat, Instagram, e-mail. Dodawaj do paczek odręczne podziękowanie albo karteczkę z propozycją stylizacji. Ułatw zwroty i wymianę rozmiaru. Klientka, która sprawnie wymieniła rozmiar, częściej wraca, niż ta, która musiała walczyć o zwrot.

## 6. Dropy kolekcji i newsletter

Wiele butików sprzedaje w rytmie „dropów”: nowa dostawa pojawia się w określonym dniu i o określonej godzinie, zapowiedziana wcześniej w mediach społecznościowych i w newsletterze. Taki rytm buduje oczekiwanie i przyzwyczaja klientki do regularnych odwiedzin.

Zbieraj adresy e-mail od pierwszego dnia, oczywiście za zgodą i z potwierdzeniem zapisu. Newsletter to kanał, którego nie zabierze Ci żaden algorytm.

## 7. Marketing

- **Instagram i TikTok** – stylizacje, przymierzanie, kulisy pakowania, nowe dostawy. Zobacz [jak sprzedawać na Instagramie](/blog/jak-sprzedawac-na-instagramie).
- **Transmisje na żywo** – prezentacja nowej kolekcji z możliwością zadawania pytań.
- **Współprace** – z twórczyniami, które pasują do Twojej grupy docelowej. Pamiętaj o oznaczaniu treści reklamowych.
- **SEO** – opisane kategorie typu „sukienki lniane” czy „marynarki oversize” zbierają ruch z wyszukiwarki przez lata ([SEO sklepu](/blog/seo-sklepu-internetowego)).

## Butik w Sklepo

W Sklepo możesz pokazać styl butiku bez programisty: w edytorze ustawiasz kolory, układ i sekcje strony głównej, a [szablon](/szablony) dopasowujesz do swojej marki. Zapowiedź dropu pokażesz w banerze z odliczaniem powiązanym z promocją. Każdy rozmiar i kolor ma osobny stan magazynowy, a newsletter z potwierdzeniem zapisu zbiera adresy od pierwszego dnia. Plany znajdziesz w [cenniku](/cennik).

## Najczęstsze pytania

### Ile produktów potrzeba na start butiku?

Nie ma jednej liczby. Ważniejsze, żeby oferta wyglądała na kompletną kolekcję, a kluczowe modele były w pełnej rozmiarówce. Kilkanaście dobrze sfotografowanych modeli wystarczy na start.

### Butik czy sklep na Vinted i Allegro?

Marketplace daje ruch, ale nie buduje marki: klientka pamięta platformę, a nie Ciebie. Wiele butików zaczyna od marketplace'ów i mediów społecznościowych, a własny sklep traktuje jako miejsce, do którego kieruje stałe klientki.

## Źródła

- [Rozporządzenie (UE) nr 1007/2011 w sprawie nazw włókien i etykietowania wyrobów włókienniczych](https://eur-lex.europa.eu/eli/reg/2011/1007/oj)
- [Oznaczanie treści reklamowych w mediach społecznościowych – UOKiK](https://www.uokik.gov.pl)
$body$,
        'Jak założyć butik internetowy? Koncept, towar, sprzedaż', 'Jak założyć butik internetowy: koncept i grupa docelowa, selekcja asortymentu, dostawcy, zdjęcia, obsługa klientek, dropy kolekcji i marketing.', 'PUBLISHED', false, now() - interval '6 minutes', now(), now())
ON CONFLICT (slug) DO NOTHING;

INSERT INTO platform_articles (id, slug, title, excerpt, category, cover, body, seo_title, seo_description, status, featured, published_at, created_at, updated_at)
VALUES (gen_random_uuid(), 'jak-sprzedawac-kosmetyki-przez-internet', 'Jak sprzedawać kosmetyki przez internet?', 'Odsprzedaż gotowych kosmetyków i sprzedaż własnych produkcji to dwie różne ścieżki prawne. Wyjaśniamy obowiązki dystrybutora i osoby odpowiedzialnej, etykiety, CPNP i zasady opisów.', 'INDUSTRIES', NULL, $body$Sprzedaż kosmetyków przez internet jest legalna dla każdej firmy, ale zakres obowiązków zależy od tego, **czy odsprzedajesz gotowe kosmetyki innych marek, czy wprowadzasz na rynek własne produkty**. Odsprzedawca jest dystrybutorem z kilkoma obowiązkami kontrolnymi. Producent lub właściciel marki musi wskazać osobę odpowiedzialną, mieć ocenę bezpieczeństwa i zgłosić produkt w unijnym portalu CPNP, zanim go sprzeda.

Podstawą jest unijne rozporządzenie (WE) nr 1223/2009 dotyczące produktów kosmetycznych, uzupełnione w Polsce ustawą o produktach kosmetycznych. Ten artykuł porządkuje najważniejsze obowiązki, ale nie zastępuje konsultacji ze specjalistą do spraw regulacji kosmetycznych, zwłaszcza przy własnej marce.

## Ścieżka 1: odsprzedaż gotowych kosmetyków

Jeśli kupujesz kosmetyki od producenta lub hurtowni działającej w UE i sprzedajesz je w niezmienionej formie, jesteś **dystrybutorem**. Przed udostępnieniem produktu sprawdź, czy:

- etykieta zawiera wymagane informacje (między innymi osobę odpowiedzialną, nominalną zawartość, datę minimalnej trwałości lub okres po otwarciu, środki ostrożności, numer partii i wykaz składników),
- informacje wymagane przepisami są podane **w języku polskim**,
- data minimalnej trwałości nie minęła.

Musisz też przechowywać i transportować kosmetyki tak, by nie traciły właściwości (temperatura, światło), i reagować na informacje o niebezpiecznych produktach, współpracując z osobą odpowiedzialną i organami nadzoru.

Kupuj tylko z pewnych źródeł. Kosmetyki z równoległego importu, bez polskich etykiet, albo podróbki to realne ryzyko kar i utraty zaufania klientów.

## Ścieżka 2: własna marka lub produkcja

Jeśli produkujesz kosmetyki (także ręcznie, na przykład mydła, balsamy, świece do masażu) albo zlecasz produkcję pod własną marką, wprowadzasz produkt na rynek. Wtedy potrzebujesz:

1. **Osoby odpowiedzialnej** – podmiotu z UE, który odpowiada za zgodność produktu. Zwykle jest nim producent lub właściciel marki.
2. **Raportu bezpieczeństwa produktu kosmetycznego (CPSR)** – oceny bezpieczeństwa przygotowanej przez osobę z odpowiednimi kwalifikacjami. Dotyczy to każdej receptury, także mydła robionego w domu.
3. **Dokumentacji produktu (PIF)** – opis produktu, raport bezpieczeństwa, metoda produkcji z deklaracją zgodności z dobrą praktyką produkcji (GMP), dowody na deklarowane działanie.
4. **Zgłoszenia w portalu CPNP** – przed wprowadzeniem produktu na rynek.
5. **Produkcji zgodnej z dobrą praktyką produkcji** – w praktyce opartej na normie ISO 22716.
6. **Obowiązków z polskiej ustawy o produktach kosmetycznych**, w tym wobec Państwowej Inspekcji Sanitarnej, jeśli produkujesz w Polsce.

To oznacza koszty, które warto policzyć przed startem marki: ocena bezpieczeństwa każdej receptury, badania (na przykład stabilności i, przy niektórych produktach, czystości mikrobiologicznej), projekt etykiety zgodny z przepisami.

## Opisy produktów: co wolno obiecywać

Deklaracje marketingowe kosmetyków muszą spełniać wspólne kryteria: zgodność z prawem, prawdziwość, dowody, uczciwość. W praktyce:

- **nie przypisuj kosmetykom działania leczniczego** – „leczy trądzik” czy „usuwa łuszczycę” to deklaracje produktów leczniczych, nie kosmetyków,
- **miej dowody na deklaracje** typu „redukuje zmarszczki o…” albo „nawilża przez 24 godziny”,
- **uważaj na hasła „bez…”** – „bez parabenów” w sposób sugerujący, że inne produkty są niebezpieczne, jest uznawane za nieuczciwe.

W sklepie podawaj pełny skład (INCI), pojemność, sposób użycia, przeciwwskazania i środki ostrożności. Klientki z alergiami szukają składu przed zakupem. To także dobra treść dla wyszukiwarki.

## Zwroty kosmetyków

Konsument może odstąpić od umowy w ciągu 14 dni, ale prawo przewiduje wyjątek dla rzeczy dostarczonych w zapieczętowanym opakowaniu, których po otwarciu nie można zwrócić ze względu na ochronę zdrowia lub ze względów higienicznych, jeśli opakowanie zostało otwarte. Żeby z niego skorzystać, kosmetyki muszą być faktycznie zapieczętowane (folia, plomba), a regulamin powinien o tym informować.

## Wysyłka

- Pakuj płyny w szczelne woreczki i zabezpieczaj pompki.
- Unikaj długiego przechowywania paczek w wysokiej temperaturze. Latem wybieraj szybkie metody dostawy.
- Perfumy i produkty w aerozolu mogą podlegać ograniczeniom przewoźników. Sprawdź regulamin przewoźnika przed wysyłką.

## Marketing kosmetyków

- **Treści edukacyjne** – rutyny pielęgnacyjne, składniki, dobór kosmetyku do typu skóry. To naturalny temat na bloga i media społecznościowe.
- **Zestawy** – rytuały pielęgnacyjne i zestawy prezentowe podnoszą wartość koszyka.
- **Próbki** – dołączane do zamówień zachęcają do kolejnych zakupów.
- **Opinie** – klienci kosmetyków bardzo często czytają opinie przed zakupem. Zbieraj je po realizacji zamówienia.

## Kosmetyki w Sklepo

W Sklepo wybierasz branżę „Kosmetyki” i dostajesz kategorie na start (pielęgnacja twarzy, makijaż, włosy, ciało, zestawy) oraz warianty pojemności, odcieni i zapachów. Opinie klientów zbierasz automatycznie po realizacji zamówienia. Szablon Velmira powstał z myślą o sklepach kosmetycznych: zobacz [szablony](/szablony).

## Najczęstsze pytania

### Czy mogę sprzedawać kosmetyki bez firmy?

Odsprzedaż w ramach działalności nierejestrowanej jest możliwa przy zachowaniu limitu przychodu. Przy własnej produkcji obowiązki osoby odpowiedzialnej (ocena bezpieczeństwa, CPNP, GMP) dotyczą Cię niezależnie od formy prawnej.

### Czy mydło robione w domu też jest kosmetykiem?

Tak, jeśli jest przeznaczone do mycia ciała, jest produktem kosmetycznym i podlega tym samym wymogom co kosmetyki fabryczne, w tym ocenie bezpieczeństwa i zgłoszeniu w CPNP.

## Źródła

- [Rozporządzenie (WE) nr 1223/2009 dotyczące produktów kosmetycznych](https://eur-lex.europa.eu/eli/reg/2009/1223/oj)
- [Rozporządzenie Komisji (UE) nr 655/2013 – wspólne kryteria deklaracji dotyczących produktów kosmetycznych](https://eur-lex.europa.eu/eli/reg/2013/655/oj)
- [Ustawa o produktach kosmetycznych i ustawa o prawach konsumenta – Internetowy System Aktów Prawnych](https://isap.sejm.gov.pl)
- [Państwowa Inspekcja Sanitarna – gov.pl](https://www.gov.pl/web/gis)
$body$,
        'Jak sprzedawać kosmetyki przez internet – przepisy', 'Jak sprzedawać kosmetyki przez internet: odsprzedaż a własna marka, osoba odpowiedzialna, ocena bezpieczeństwa, CPNP, etykiety i dozwolone deklaracje.', 'PUBLISHED', false, now() - interval '7 minutes', now(), now())
ON CONFLICT (slug) DO NOTHING;

INSERT INTO platform_articles (id, slug, title, excerpt, category, cover, body, seo_title, seo_description, status, featured, published_at, created_at, updated_at)
VALUES (gen_random_uuid(), 'jak-sprzedawac-wlasna-bizuterie', 'Jak sprzedawać własną biżuterię?', 'Od wyceny i zdjęć po cechy probiercze, alergeny i wysyłkę drobnych przedmiotów. Co musisz wiedzieć, zanim zaczniesz sprzedawać biżuterię własnego projektu w internecie.', 'INDUSTRIES', NULL, $body$Sprzedaż własnej biżuterii przez internet opiera się na trzech filarach: **zdjęciach, które oddają skalę i fakturę, cenie, która uwzględnia Twój czas, i formalnościach, które zależą od materiału**. Biżuteria ze srebra, złota i platyny podlega w Polsce prawu probierczemu, a biżuteria modowa z metali nieszlachetnych – ograniczeniom dotyczącym między innymi niklu, kadmu i ołowiu.

## Wycena biżuterii

Najczęstszy błąd początkujących to cena oparta tylko na koszcie materiałów. Policz:

1. **Materiały** – metal, kamienie, zapięcia, łańcuszki, według rzeczywistego zużycia, z odpadem.
2. **Czas pracy** – realna stawka godzinowa razy czas wykonania, także szlifowanie, polerowanie, czyszczenie.
3. **Koszty stałe** – narzędzia, prąd, platforma sklepu, zdjęcia, rozłożone na liczbę sztuk w miesiącu.
4. **Opakowanie** – pudełko, woreczek, karta z opisem, ochrona w kopercie.
5. **Prowizje i marketing** – płatności, ewentualnie marketplace, reklama.
6. **Marża** – Twój zysk ponad wynagrodzenie za czas.

Jeśli planujesz sprzedawać hurtowo do butików albo na zasadzie komisu, cena detaliczna musi zostawić miejsce na ich marżę.

## Prawo probiercze: srebro, złoto, platyna

Wyroby z metali szlachetnych wprowadzane do obrotu w Polsce co do zasady muszą być zbadane i oznaczone **cechą probierczą** przez urząd probierczy. Ustawa Prawo probiercze przewiduje wyjątki, między innymi dla wyrobów o bardzo małej masie. Progi i pozostałe zwolnienia sprawdź w aktualnym tekście ustawy albo zapytaj bezpośrednio w okręgowym urzędzie probierczym. Urzędy podlegają Głównemu Urzędowi Miar.

W praktyce oznacza to, że:

- jeśli robisz biżuterię ze srebra próby 925, wyroby powyżej progu zwolnienia oddajesz do urzędu probierczego przed sprzedażą,
- w opisie produktu podajesz metal i próbę, a nie ogólnik „kolor srebrny”,
- „posrebrzane” i „pozłacane” to co innego niż srebro i złoto. Opisuj to precyzyjnie, bo wprowadzenie klienta w błąd co do materiału to nieuczciwa praktyka rynkowa.

Pamiętaj też o VAT: dostawa wyrobów z metali szlachetnych nie korzysta ze zwolnienia podmiotowego z VAT. Jeśli sprzedajesz biżuterię srebrną, porozmawiaj o tym z księgowym przed startem.

## Biżuteria modowa: nikiel, kadm, ołów

Unijne rozporządzenie REACH ogranicza uwalnianie niklu z wyrobów, które mają bezpośredni i długotrwały kontakt ze skórą (kolczyki, naszyjniki, bransoletki, pierścionki), oraz zawartość kadmu i ołowiu w częściach biżuterii. Kupuj komponenty od dostawców, którzy deklarują zgodność z REACH, i przechowuj ich deklaracje. Jeśli kupujesz z Chin, poproś o wyniki badań dla konkretnej partii.

Do tego dochodzi rozporządzenie GPSR. W ofercie podajesz dane producenta, czyli swoje, oraz ostrzeżenia, na przykład że drobne elementy nie są przeznaczone dla dzieci.

## Zdjęcia biżuterii

Biżuterię trudno sfotografować, bo jest mała, błyszczy i odbija otoczenie. Kilka zasad:

- **Rozproszone światło** – namiot bezcieniowy lub kalka na oknie zamiast bezpośredniego słońca.
- **Ujęcie na tle i na modelce lub modelu** – samo tło nie pokazuje skali.
- **Zdjęcie z miarką albo dłonią** – rozmiar kolczyka „1,5 cm” mało komu cokolwiek mówi.
- **Makro** – detale, faktura, zapięcie.
- **Spójność** – to samo tło dla całej kolekcji, żeby sklep wyglądał jak marka.

## Opisy produktów

W opisie podaj materiał i próbę, wymiary w milimetrach lub centymetrach, wagę (szczególnie przy kolczykach), rodzaj zapięcia, długość łańcuszka i możliwość regulacji, informacje o kamieniach (naturalne, syntetyczne, szkło) oraz pielęgnację. Dopisz historię: inspirację, technikę, to, że każdy egzemplarz jest wykonany ręcznie. To wyróżnia Cię na tle masowej produkcji i daje unikalną treść dla Google.

Przy pierścionkach dodaj instrukcję pomiaru rozmiaru i informację, czy robisz rozmiar na zamówienie.

## Wysyłka drobnych przedmiotów

Biżuteria mieści się w kopertach i najmniejszych gabarytach paczek, więc wysyłka jest tania. Zadbaj o to, żeby produkt nie przesuwał się w opakowaniu i nie zgubił się przy otwieraniu: pudełko w kopercie bąbelkowej albo kartonik. Przy droższych wyrobach wybieraj przesyłki z możliwością śledzenia i rozważ ubezpieczenie.

Pamiętaj o zwrotach. Kolczyki to produkt, przy którym klienci pytają o higienę. Wyjątek od prawa odstąpienia dotyczy rzeczy w zapieczętowanym opakowaniu, których po otwarciu nie można zwrócić ze względu na ochronę zdrowia lub ze względów higienicznych. Jeśli chcesz z niego korzystać, kolczyki muszą być faktycznie zapieczętowane, a regulamin musi o tym informować.

## Gdzie sprzedawać

- **Własny sklep** – pełna kontrola nad marką, cenami i danymi klientów.
- **Instagram i TikTok** – biżuteria świetnie wygląda w krótkich filmach: proces tworzenia, przymierzanie, pakowanie. Zobacz [jak sprzedawać na Instagramie](/blog/jak-sprzedawac-na-instagramie).
- **Targi rękodzieła i concept store’y** – kontakt z klientem na żywo i źródło stałych odbiorców.
- **Marketplace'y** – dodatkowy kanał, szczególnie na start.

Więcej o sprzedaży rękodzieła przeczytasz w poradniku [Jak sprzedawać rękodzieło przez internet?](/blog/jak-sprzedawac-rekodzielo).

## Biżuteria w Sklepo

W Sklepo wybierasz branżę „Biżuteria” (albo „Jubiler” dla złota i srebra) i dostajesz kategorie na start (naszyjniki, kolczyki, bransoletki, pierścionki, zestawy) oraz gotowe warianty: kruszec i próba (srebro 925, złoto 333 i 585, stal chirurgiczna), kolor, długość łańcuszka i rozmiar pierścionka. Przy wysyłce panel podpowiada gabaryt koperty. Zobacz [szablony](/szablony) i [cennik](/cennik).

## Najczęstsze pytania

### Czy mogę sprzedawać biżuterię bez firmy?

Tak, w ramach działalności nierejestrowanej, dopóki mieścisz się w limicie przychodu. Obowiązki wynikające z prawa probierczego, REACH i praw konsumenta dotyczą Cię niezależnie od formy prawnej.

### Czy biżuteria z żywicy i stali chirurgicznej wymaga cech probierczych?

Nie, cechy probiercze dotyczą wyrobów z metali szlachetnych. Biżuteria z innych materiałów podlega jednak ograniczeniom REACH (nikiel, kadm, ołów) i ogólnym wymogom bezpieczeństwa.

## Źródła

- [Ustawa Prawo probiercze – Internetowy System Aktów Prawnych](https://isap.sejm.gov.pl)
- [Główny Urząd Miar – urzędy probiercze](https://www.gum.gov.pl)
- [Rozporządzenie (WE) nr 1907/2006 (REACH), załącznik XVII – ograniczenia](https://eur-lex.europa.eu/eli/reg/2006/1907/oj)
- [Rozporządzenie (UE) 2023/988 w sprawie ogólnego bezpieczeństwa produktów (GPSR)](https://eur-lex.europa.eu/eli/reg/2023/988/oj)
$body$,
        'Jak sprzedawać własną biżuterię w internecie – poradnik', 'Jak sprzedawać własną biżuterię: wycena, zdjęcia, opisy, prawo probiercze i cechy na srebrze i złocie, nikiel i kadm, wysyłka, sklep internetowy i media społecznościowe.', 'PUBLISHED', false, now() - interval '8 minutes', now(), now())
ON CONFLICT (slug) DO NOTHING;

INSERT INTO platform_articles (id, slug, title, excerpt, category, cover, body, seo_title, seo_description, status, featured, published_at, created_at, updated_at)
VALUES (gen_random_uuid(), 'pomysly-na-sklep-internetowy', '30 pomysłów na sklep internetowy', 'Trzydzieści pomysłów w sześciu grupach – od produktów własnych, przez nisze hobbystyczne, po usługi i produkty cyfrowe. Przy każdym piszemy, na co uważać i od czego zacząć.', 'START', NULL, $body$Pomysł na sklep internetowy najłatwiej znaleźć tam, gdzie łączy się **Twoja wiedza lub pasja, problem konkretnej grupy klientów i produkt, który da się wysłać z zyskiem**. Poniżej zebraliśmy 30 pomysłów w sześciu grupach. To nie ranking „najbardziej dochodowych biznesów”, bo takie zestawienia rzadko mówią coś o Twojej sytuacji. Przy każdym pomyśle piszemy, od czego zacząć i na co uważać.

Zanim wybierzesz, przeczytaj, [jak ocenić produkt pod kątem popytu, marży i logistyki](/blog/co-sprzedawac-w-internecie).

## Produkty, które robisz sama lub sam

1. **Świece sojowe i woski zapachowe** – niski próg wejścia, ale potrzebne testy spalania i odpowiednie oznakowanie. Szczegóły w poradniku [jak sprzedawać świece sojowe](/blog/jak-sprzedawac-swiece-sojowe).
2. **Biżuteria autorska** – mała, lekka, tania w wysyłce. Przy srebrze i złocie pamiętaj o prawie probierczym ([poradnik](/blog/jak-sprzedawac-wlasna-bizuterie)).
3. **Ceramika użytkowa** – kubki, misy, doniczki. Wysoka wartość postrzegana, ale wymaga solidnego pakowania. Przy naczyniach do żywności sprawdź wymogi dla materiałów mających kontakt z żywnością.
4. **Odzież szyta w małych seriach** – lniane sukienki, dresy, ubranka dziecięce. Etykiety ze składem są obowiązkowe ([sklep z odzieżą](/blog/sklep-internetowy-z-odzieza)).
5. **Dekoracje i makramy** – dobre na start w ramach działalności nierejestrowanej, z produkcją na zamówienie.
6. **Kosmetyki naturalne** – duży popyt, ale też najwięcej formalności: ocena bezpieczeństwa i zgłoszenie w CPNP ([kosmetyki](/blog/jak-sprzedawac-kosmetyki-przez-internet)).

## Nisze hobbystyczne

7. **Akcesoria wędkarskie dla konkretnej metody połowu** – klienci cenią wiedzę i dobór sprzętu.
8. **Gry planszowe i akcesoria (koszulki na karty, organizery)** – społeczność chętnie kupuje u pasjonatów.
9. **Materiały do rękodzieła** – włóczki, koraliki, formy do świec. Klientami są inni twórcy.
10. **Modelarstwo i figurki** – wąska nisza z lojalnymi klientami i wysoką średnią wartością koszyka.
11. **Akwarystyka i terrarystyka** – sprzęt i dekoracje. Sprzedaż zwierząt to osobne, ostrzej regulowane zagadnienie.
12. **Akcesoria do kawy i herbaty** – drippery, młynki, wagi. Dobry temat na treści edukacyjne.

## Personalizacja i prezenty

13. **Grawerowane prezenty** – deski, breloki, biżuteria z imieniem. Personalizowany produkt nie podlega zwrotowi w ramach prawa odstąpienia, co trzeba jasno opisać.
14. **Nadruki na zamówienie** – koszulki, kubki, torby. Możesz zacząć bez magazynu, z drukarnią działającą w modelu print on demand.
15. **Zestawy prezentowe** – skomponowane z produktów lokalnych producentów. Liczy się kuratorstwo i opakowanie.
16. **Plakaty i grafiki** – w tym mapy miejsc ważnych dla klienta. Lekkie w wysyłce, ale wymagają sztywnego opakowania.
17. **Albumy i księgi pamiątkowe** – ślub, narodziny dziecka. Wysoka wartość emocjonalna.

## Dom i codzienność

18. **Organizacja małych mieszkań** – organizery, półki, rozwiązania do szaf. Konkretny problem, łatwy do opisania w treściach.
19. **Rośliny i akcesoria** – doniczki, podłoża, nawozy. Wysyłka żywych roślin wymaga doświadczenia i sezonowego planowania.
20. **Tekstylia domowe z naturalnych tkanin** – pościel lniana, ręczniki. Dobre marże przy własnej marce.
21. **Produkty dla alergików** – pościel antyalergiczna, środki czystości bez zapachu. Kluczowe są rzetelne opisy, bez obietnic medycznych.
22. **Zero waste** – woskowijki, szczoteczki bambusowe, produkty wielokrotnego użytku. Klienci sprawdzają wiarygodność deklaracji ekologicznych, więc nie przesadzaj w opisach.

## Zwierzęta

23. **Akcesoria dla jednej rasy lub grupy zwierząt** – na przykład dla chartów, kotów rasowych, małych psów. Specjalizacja wygrywa z marketami.
24. **Smycze i obroże szyte ręcznie** – personalizacja i kolory.
25. **Przysmaki naturalne** – produkcja karmy i przysmaków wymaga zatwierdzenia lub rejestracji zakładu u Inspekcji Weterynaryjnej.
26. **Legowiska i ubranka** – produkty o wyższej cenie, dobre do sprzedaży w mediach społecznościowych.

## Produkty cyfrowe i wiedza

27. **Szablony i planery do druku** – brak wysyłki i magazynu. Pamiętaj, że przy treściach cyfrowych prawo odstąpienia wygasa po rozpoczęciu dostarczania za zgodą konsumenta, o czym trzeba go poinformować.
28. **Kursy i warsztaty online** – połączenie wiedzy z produktem, na przykład zestaw do robienia świec z instrukcją wideo.
29. **Wzory do szycia i robótek** – dla społeczności twórców.

## Model bez własnego towaru

30. **Sklep z towarem wysyłanym przez dostawcę (dropshipping)** – niski próg wejścia, ale to Ty odpowiadasz wobec klienta za dostawę, zwroty i reklamacje. Opisujemy to w artykule [Jak założyć sklep internetowy bez magazynu?](/blog/sklep-internetowy-bez-magazynu).

## Jak wybrać jeden pomysł z listy

Wypisz trzy pomysły, które pasują do Twoich umiejętności i zainteresowań, i oceń każdy w skali 1–5:

- **popyt** – czy ludzie tego szukają (Google Trends, Allegro, grupy tematyczne),
- **marża** – ile zostaje po kosztach i wysyłce,
- **przewaga** – czym będziesz się wyróżniać,
- **formalności** – ile pracy wymagają przepisy dla danej kategorii,
- **logistyka** – rozmiar, kruchość, sezonowość.

Wybierz pomysł z najwyższą sumą i przetestuj go małym kosztem: przedsprzedażą, krótką serią albo kilkoma ofertami na marketplace.

## Najczęstsze pytania

### Jaki sklep internetowy na start, jeśli nie mam pomysłu?

Zacznij od tego, na czym się znasz albo co sam kupujesz regularnie. Wiedza o produkcie i klientach to przewaga, której nie da się szybko skopiować.

### Czy można zacząć bez firmy?

Tak, wiele z tych pomysłów da się przetestować w ramach działalności nierejestrowanej. Zasady opisujemy w artykule [Sklep internetowy bez działalności gospodarczej](/blog/sklep-internetowy-bez-dzialalnosci).

## Źródła

- [Google Trends](https://trends.google.com)
- [Ustawa o prawach konsumenta – wyjątki od prawa odstąpienia (art. 38) – Internetowy System Aktów Prawnych](https://isap.sejm.gov.pl)
$body$,
        '30 pomysłów na sklep internetowy (z oceną wymagań)', '30 pomysłów na sklep internetowy w 6 grupach: produkty własne, nisze, personalizacja, dom, zwierzęta, cyfrowe. Przy każdym: od czego zacząć i jakie formalności sprawdzić.', 'PUBLISHED', false, now() - interval '9 minutes', now(), now())
ON CONFLICT (slug) DO NOTHING;

INSERT INTO platform_articles (id, slug, title, excerpt, category, cover, body, seo_title, seo_description, status, featured, published_at, created_at, updated_at)
VALUES (gen_random_uuid(), 'jak-sprzedawac-rekodzielo', 'Jak sprzedawać rękodzieło przez internet?', 'Wycena czasu pracy, zdjęcia, opisy, produkcja na zamówienie, działalność nierejestrowana i kanały sprzedaży. Jak zamienić pasję w regularną sprzedaż bez przepalania budżetu.', 'INDUSTRIES', NULL, $body$Rękodzieło sprzedaje się w internecie dzięki **historii twórcy, dobrym zdjęciom i uczciwej wycenie czasu pracy**. Klient kupuje nie tylko przedmiot, ale też to, że jest unikatowy i zrobiony przez konkretną osobę. Dlatego w sprzedaży rękodzieła ważniejsze od ceny jest to, czy pokażesz, kto, jak i dlaczego go wykonał.

## Wycena: nie sprzedawaj poniżej kosztów

Rękodzielnicy najczęściej wyceniają za nisko, bo pomijają swój czas. Prosta formuła:

**cena = materiały + (czas pracy × stawka godzinowa) + udział kosztów stałych + opakowanie + marża**

- **Materiały** – policz zużycie z odpadem, nie tylko „ile poszło na ten egzemplarz”.
- **Czas** – licz wszystko: przygotowanie, wykonanie, wykończenie, zdjęcia i pakowanie.
- **Stawka** – nie mniejsza niż wynagrodzenie, jakie chcesz realnie zarabiać.
- **Koszty stałe** – narzędzia, prąd, platforma, reklama, podzielone przez liczbę sztuk w miesiącu.

Jeśli wynik wydaje się „za wysoki”, nie obniżaj ceny od razu. Zastanów się, jak lepiej pokazać wartość produktu (zdjęcia, opis, opakowanie) albo jak skrócić czas wykonania (seria zamiast pojedynczych sztuk, prostszy wariant w ofercie).

## Forma prawna

Wiele osób zaczyna sprzedaż rękodzieła w ramach **działalności nierejestrowanej**. Możesz sprzedawać bez rejestracji firmy, dopóki przychód w żadnym kwartale nie przekroczy 75% minimalnego wynagrodzenia, a w ciągu ostatnich 60 miesięcy nie prowadziłaś lub nie prowadziłeś działalności gospodarczej. Prowadzisz uproszczoną ewidencję sprzedaży, a dochód rozliczasz w zeznaniu rocznym. Szczegóły w artykule [Sklep internetowy bez działalności gospodarczej](/blog/sklep-internetowy-bez-dzialalnosci).

Gdy sprzedaż rośnie, rejestrujesz jednoosobową działalność w CEIDG. Na start możesz skorzystać z ulgi na start i preferencyjnych składek.

Niezależnie od formy prawnej obowiązują Cię prawa konsumenta: regulamin, 14 dni na odstąpienie od umowy (z wyjątkiem produktów wykonanych według specyfikacji klienta lub służących zaspokojeniu jego zindywidualizowanych potrzeb), reklamacje i RODO.

## Produkty na zamówienie i personalizacja

Rękodzieło często powstaje na zamówienie: z imieniem, w wybranym kolorze, w rozmiarze klienta. To zaleta, bo nie musisz mrozić pieniędzy w zapasie. Pamiętaj tylko, żeby:

- jasno podać **czas realizacji** w ofercie i w potwierdzeniu zamówienia,
- zebrać wszystkie dane do personalizacji w zamówieniu (pole tekstowe, wybór koloru),
- poinformować w regulaminie, że produkty personalizowane nie podlegają zwrotowi w ramach prawa odstąpienia,
- nie przyjmować więcej zamówień, niż jesteś w stanie zrobić w obiecanym czasie.

## Zdjęcia i opisy

Zdjęcia rękodzieła muszą pokazać trzy rzeczy: **jak produkt wygląda, jak duży jest i jak wygląda w użyciu**. Fotografuj przy świetle dziennym, na spokojnym tle, z kilku stron. Dodaj zdjęcie w dłoni lub we wnętrzu i zbliżenie na detale wykonania.

W opisie napisz:

- z czego produkt jest wykonany i jaką techniką,
- wymiary i wagę,
- jak o niego dbać,
- czy każdy egzemplarz jest inny (drobne różnice to cecha rękodzieła, a nie wada – napisz o tym wprost),
- krótką historię: inspirację, czas wykonania, pracownię.

Pisz własnymi słowami. Unikalny opis to także treść, którą Google może pokazać w wynikach wyszukiwania.

## Gdzie sprzedawać rękodzieło

### Własny sklep internetowy

Daje kontrolę nad marką, ceną i kontaktem z klientem, bez prowizji od każdej sprzedaży dla marketplace'u. Wymaga jednak samodzielnego przyciągania ruchu. Jak to zrobić, piszemy w artykule [Jak zdobyć pierwszego klienta?](/blog/jak-zdobyc-pierwszego-klienta).

### Instagram, TikTok i Pinterest

Rękodzieło świetnie wygląda w krótkich filmach: proces powstawania, pakowanie, kulisy pracowni. Media społecznościowe budują rozpoznawalność, a sklep zamyka sprzedaż. Zobacz [jak sprzedawać na Instagramie](/blog/jak-sprzedawac-na-instagramie).

### Marketplace'y z rękodziełem i ogólne

Dają dostęp do klientów, którzy już szukają rękodzieła, ale pobierają prowizję i utrudniają budowanie relacji. Dobrze sprawdzają się jako dodatkowy kanał.

### Targi i jarmarki

Bezpośredni kontakt z klientami, feedback na żywo i okazja, żeby zebrać adresy e-mail (za zgodą) i obserwujących. Rozdawaj wizytówki z adresem sklepu.

## Budowanie stałych klientów

- **Newsletter** – informuj o nowych kolekcjach i terminach przyjmowania zamówień przed świętami.
- **Karteczka w paczce** – podziękowanie i zaproszenie do zostawienia opinii.
- **Kolekcje sezonowe** – walentynki, Dzień Matki, święta. Planuj je z kilkutygodniowym wyprzedzeniem.
- **Opinie** – proś o nie po dostarczeniu zamówienia i pokazuj je w sklepie.

## Rękodzieło w Sklepo

W Sklepo możesz wybrać branżę „Rękodzieło” i dostać kategorie na start (ceramika, biżuteria handmade, dekoracje, tekstylia, na zamówienie) oraz warianty koloru, materiału i wymiarów. Szablon Nordivo pasuje do produktów do domu i rękodzieła. Opinie zbierasz automatycznie po realizacji zamówienia, a newsletter ma potwierdzenie zapisu. Zobacz [szablony](/szablony) i [cennik](/cennik).

## Najczęstsze pytania

### Czy muszę płacić podatek od sprzedaży rękodzieła?

Tak. Dochód z działalności nierejestrowanej wykazujesz w rocznym zeznaniu PIT i opodatkowujesz według skali. W firmie zależy to od wybranej formy opodatkowania.

### Czy mogę sprzedawać rękodzieło spożywcze, na przykład ciasteczka?

Sprzedaż żywności wymaga zatwierdzenia lub wpisu do rejestru zakładów u Państwowej Inspekcji Sanitarnej i spełnienia wymogów higienicznych, także przy małej produkcji. Zacznij od kontaktu z lokalną stacją sanepidu.

## Źródła

- [Działalność nierejestrowana – biznes.gov.pl](https://www.biznes.gov.pl)
- [Ustawa Prawo przedsiębiorców (art. 5) i ustawa o prawach konsumenta – Internetowy System Aktów Prawnych](https://isap.sejm.gov.pl)
- [Prawa konsumenta w zakupach internetowych – UOKiK](https://prawakonsumenta.uokik.gov.pl)
$body$,
        'Jak sprzedawać rękodzieło przez internet – poradnik', 'Jak sprzedawać rękodzieło przez internet: wycena czasu pracy, zdjęcia i opisy, sprzedaż na zamówienie, działalność nierejestrowana i kanały sprzedaży.', 'PUBLISHED', false, now() - interval '10 minutes', now(), now())
ON CONFLICT (slug) DO NOTHING;

INSERT INTO platform_articles (id, slug, title, excerpt, category, cover, body, seo_title, seo_description, status, featured, published_at, created_at, updated_at)
VALUES (gen_random_uuid(), 'jak-sprzedawac-swiece-sojowe', 'Jak sprzedawać świece sojowe?', 'Testy spalania, dobór knota, olejki zapachowe a oznakowanie, ostrzeżenia, wycena i wysyłka. Co trzeba przygotować, zanim wystawisz pierwszą świecę sojową w sklepie internetowym.', 'INDUSTRIES', NULL, $body$Sprzedaż świec sojowych zaczyna się od **bezpiecznego produktu, czyli przetestowanego spalania i dobranego knota, oraz poprawnego oznakowania**, a dopiero potem od sklepu i zdjęć. Świeca to produkt z otwartym ogniem, a świeca zapachowa zawiera mieszaninę olejków, która może wymagać ostrzeżeń na etykiecie. Gdy te elementy są dopracowane, świece są wdzięcznym produktem do sprzedaży w internecie: lekkie, dobrze wyglądają na zdjęciach i często kupuje się je na prezent.

## Bezpieczeństwo: testy spalania

Każde połączenie wosku, naczynia, knota, olejku i barwnika spala się inaczej. Zanim zaczniesz sprzedawać, przetestuj każdą wersję:

- **Średnica płomienia i wysokość** – płomień nie powinien być za duży ani kopcić.
- **Basen wosku** – czy po kilku godzinach roztapia się cała powierzchnia, czy świeca „tuneluje”.
- **Temperatura naczynia** – szkło nie może nagrzewać się tak, że grozi pęknięciem lub poparzeniem.
- **Koniec spalania** – co się dzieje, gdy wosku zostaje mało. Zostaw bezpieczną warstwę na dnie.
- **Zapach na zimno i na ciepło** – jak świeca pachnie przed zapaleniem i w trakcie spalania.

Zapisuj wyniki testów (data, partia, knot, procent olejku, czas spalania). To Twoja dokumentacja na wypadek reklamacji i podstawa powtarzalnej produkcji. Wosk sojowy zwykle potrzebuje też czasu na „dojrzewanie” przed pierwszym zapaleniem. Producenci wosków podają zalecenia dla swoich produktów.

## Olejki zapachowe i oznakowanie

Olejki zapachowe to mieszaniny chemiczne. Dostawca powinien udostępnić do nich:

- **kartę charakterystyki (SDS)** – z klasyfikacją zagrożeń i zwrotami H,
- **certyfikat IFRA** – z maksymalnym dopuszczalnym stężeniem olejku w świecach.

Na tej podstawie ustalasz, czy Twoja świeca wymaga oznakowania zgodnego z rozporządzeniem CLP (na przykład piktogramu i zwrotów ostrzegawczych dotyczących działania uczulającego), i jakie informacje umieścić na etykiecie. Zależy to od składu i stężenia olejku. Jeśli nie masz pewności, poproś dostawcę olejku o gotowy wzór etykiety dla Twojego stężenia. Wielu dostawców go udostępnia.

## Ostrzeżenia i GPSR

Na świecach powszechnie stosuje się ostrzeżenia dotyczące bezpiecznego użytkowania, często w postaci piktogramów według normy EN 15494: nie zostawiaj płonącej świecy bez nadzoru, trzymaj z dala od dzieci i zwierząt, nie stawiaj w pobliżu łatwopalnych przedmiotów, przycinaj knot.

Od grudnia 2024 roku obowiązuje rozporządzenie o ogólnym bezpieczeństwie produktów (GPSR). W ofercie w sklepie internetowym podajesz:

- dane producenta (Twoje) i adres kontaktowy,
- informacje identyfikujące produkt (nazwa, rodzaj, zdjęcie, partia),
- ostrzeżenia i informacje o bezpieczeństwie – te same, które są na etykiecie, czytelne przed zakupem.

## Wycena świec

Policz koszt jednej świecy: wosk, olejek, knot, naczynie, wieczko, etykieta, opakowanie wysyłkowe i Twój czas (topienie, zalewanie, studzenie, poprawki, pakowanie). Do tego dolicz udział kosztów stałych i marżę. Świece kupowane na prezent dobrze sprzedają się w zestawach, na przykład z zapałkami i nożyczkami do knota, które podnoszą wartość zamówienia.

## Zdjęcia i opisy

- Pokaż świecę zapaloną i zgaszoną, w naczyniu i we wnętrzu.
- Podaj pojemność lub wagę wosku, wymiary naczynia, szacowany czas palenia i nuty zapachowe (głowy, serca, bazy).
- Opisz, jak dbać o świecę: pierwsze palenie do roztopienia całej powierzchni, przycinanie knota, czas jednorazowego palenia.
- Nie przypisuj świecom działania leczniczego („leczy bezsenność”). Pisz o nastroju i zapachu, nie o terapii.

## Wysyłka

Świece w szkle wymagają solidnego pakowania: karton dopasowany do produktu, wypełniacz z każdej strony, wieczko chroniące powierzchnię. Latem wosk sojowy może mięknąć w nagrzanym samochodzie kuriera lub w automacie paczkowym. Wybieraj szybkie metody dostawy, a w upały poinformuj o tym klientów.

## Marketing świec

- **Sezonowość** – największy popyt przypada zwykle na jesień i okres przedświąteczny. Planuj kolekcje i zapas wcześniej.
- **Zapachy z historią** – nazwy i opisy, które przywołują miejsca i wspomnienia, sprzedają lepiej niż „wanilia 200 ml”.
- **Prezenty firmowe** – świece z personalizowaną etykietą dla firm to dobry kanał B2B.
- **Instagram i TikTok** – proces produkcji, zalewanie wosku, pakowanie. Zobacz [jak sprzedawać na Instagramie](/blog/jak-sprzedawac-na-instagramie).

Więcej o sprzedaży produktów robionych ręcznie przeczytasz w artykule [Jak sprzedawać rękodzieło przez internet?](/blog/jak-sprzedawac-rekodzielo).

## Świece w Sklepo

W Sklepo każdy zapach i pojemność to wariant z własnym stanem magazynowym. Ostrzeżenia i dane producenta dodasz w opisie produktu, a zestawy prezentowe i promocje sezonowe ustawisz w panelu, z odliczaniem do końca akcji i najniższą ceną z 30 dni. Zobacz [szablony](/szablony) i [cennik](/cennik).

## Najczęstsze pytania

### Czy mogę sprzedawać świece bez firmy?

Tak, w ramach działalności nierejestrowanej, dopóki mieścisz się w limicie przychodu. Wymogi bezpieczeństwa i oznakowania dotyczą Cię niezależnie od formy prawnej.

### Czy świece sojowe to kosmetyki?

Zwykłe świece zapachowe nie są kosmetykami. Inaczej jest ze „świecami do masażu”, które po roztopieniu nakłada się na skórę – te są produktami kosmetycznymi i podlegają rozporządzeniu o kosmetykach, w tym ocenie bezpieczeństwa i zgłoszeniu w CPNP.

## Źródła

- [Rozporządzenie (WE) nr 1272/2008 (CLP) w sprawie klasyfikacji, oznakowania i pakowania mieszanin](https://eur-lex.europa.eu/eli/reg/2008/1272/oj)
- [Rozporządzenie (UE) 2023/988 w sprawie ogólnego bezpieczeństwa produktów (GPSR)](https://eur-lex.europa.eu/eli/reg/2023/988/oj)
- [Rozporządzenie (WE) nr 1223/2009 dotyczące produktów kosmetycznych](https://eur-lex.europa.eu/eli/reg/2009/1223/oj)
$body$,
        'Jak sprzedawać świece sojowe – przepisy i sprzedaż', 'Jak sprzedawać świece sojowe: testy spalania, knot, olejki zapachowe i oznakowanie CLP, ostrzeżenia, GPSR, wycena, zdjęcia i bezpieczna wysyłka.', 'PUBLISHED', false, now() - interval '11 minutes', now(), now())
ON CONFLICT (slug) DO NOTHING;

INSERT INTO platform_articles (id, slug, title, excerpt, category, cover, body, seo_title, seo_description, status, featured, published_at, created_at, updated_at)
VALUES (gen_random_uuid(), 'sklep-internetowy-bez-dzialalnosci', 'Sklep internetowy bez działalności gospodarczej', 'Działalność nierejestrowana pozwala sprzedawać bez rejestracji firmy, ale ma limit przychodu i warunki. Wyjaśniamy, kto może z niej skorzystać, jakie obowiązki zostają i kiedy założyć firmę.', 'START', NULL, $body$Tak, w Polsce możesz prowadzić sklep internetowy bez rejestrowania firmy, w ramach **działalności nierejestrowanej**. Warunki są dwa: **przychód w żadnym kwartale nie może przekroczyć 75% minimalnego wynagrodzenia**, a w ciągu ostatnich 60 miesięcy nie możesz prowadzić działalności gospodarczej. Nie płacisz wtedy składek ZUS z tego tytułu, ale musisz prowadzić uproszczoną ewidencję sprzedaży, rozliczyć dochód w zeznaniu rocznym i przestrzegać wszystkich praw konsumenta.

Ten artykuł opisuje ogólne zasady wynikające z ustawy Prawo przedsiębiorców i przepisów podatkowych. Przed startem sprawdź aktualne kwoty na biznes.gov.pl, a przy nietypowej sytuacji zapytaj doradcę podatkowego.

## Kto może prowadzić działalność nierejestrowaną

Z działalności nierejestrowanej może skorzystać osoba fizyczna, która:

- w ciągu ostatnich 60 miesięcy nie wykonywała działalności gospodarczej,
- nie przekracza limitu przychodu w żadnym kwartale,
- nie wykonuje działalności w ramach spółki cywilnej,
- nie prowadzi działalności wymagającej koncesji, zezwolenia lub wpisu do rejestru działalności regulowanej (na przykład sprzedaży alkoholu).

Zwykła sprzedaż rękodzieła, ubrań czy książek przez internet zazwyczaj mieści się w tych warunkach. Przy produktach z wymogami rejestracyjnymi (żywność, suplementy, kosmetyki) sprawdź osobno, czy dodatkowe obowiązki nie wykluczają tej formy.

## Limit przychodu

Limit wynosi **75% kwoty minimalnego wynagrodzenia za pracę w danym kwartale**. Od 2024 roku jest liczony kwartalnie, a nie miesięcznie. Ponieważ minimalne wynagrodzenie zmienia się co roku, zmienia się też limit. Aktualną kwotę sprawdzisz na biznes.gov.pl na początku roku.

Ważne: liczy się **przychód**, czyli kwoty należne za sprzedane produkty, a nie dochód po odjęciu kosztów. Jeśli w danym kwartale przekroczysz limit, Twoja działalność staje się działalnością gospodarczą od dnia przekroczenia. Masz wtedy 7 dni na złożenie wniosku o wpis do CEIDG.

## Jakie obowiązki zostają

### Ewidencja sprzedaży

Prowadzisz uproszczoną ewidencję sprzedaży: dzień po dniu zapisujesz przychody. Wystarczy prosty arkusz lub zeszyt. Wzór ewidencji jest dostępny na stronach rządowych.

### Podatek dochodowy

Dochód (przychód minus koszty, na przykład zakup materiałów) wykazujesz w rocznym zeznaniu PIT-36 jako przychody z innych źródeł i opodatkowujesz według skali podatkowej. W trakcie roku nie płacisz zaliczek.

### VAT

Działalność nierejestrowana nie zwalnia automatycznie z VAT. Zwykle korzystasz ze zwolnienia podmiotowego ze względu na niski obrót, ale zwolnienie nie obejmuje niektórych towarów, na przykład wyrobów z metali szlachetnych. Sprawdź, czy Twoje produkty nie znajdują się na liście wyłączeń w art. 113 ust. 13 ustawy o VAT.

### Rachunki i faktury

Na żądanie klienta musisz wystawić rachunek (jeśli nie jesteś podatnikiem VAT) albo fakturę. Rachunek możesz wystawić także bez żądania.

### Prawa konsumenta

Sklep bez firmy to nadal sklep. Musisz mieć:

- **regulamin sklepu** z danymi sprzedawcy (Twoje imię, nazwisko i adres do kontaktu),
- **politykę prywatności** zgodną z RODO,
- obsługę **odstąpienia od umowy w ciągu 14 dni** i **reklamacji** na takich samych zasadach jak firmy,
- **informację o najniższej cenie z 30 dni** przy ogłaszaniu obniżek,
- dane producenta i informacje o bezpieczeństwie w ofertach (GPSR).

## Sklep bez firmy w praktyce

### Platforma sklepu

Możesz założyć sklep na dowolnej platformie. W danych sprzedawcy wpisujesz swoje imię, nazwisko i adres zamiast nazwy firmy. Sprawdź, czy platforma pozwala na to bez numeru NIP.

### Płatności online

Operatorzy płatności (bramki) mają różne podejście do sprzedawców bez firmy. Część z nich obsługuje działalność nierejestrowaną, część wymaga NIP-u. Zanim wybierzesz operatora, sprawdź jego warunki dla osób fizycznych. Alternatywą na start jest przelew tradycyjny na konto.

### Wysyłka

Brokerzy przesyłek (na przykład Furgonetka czy Apaczka) pozwalają nadawać paczki także osobom prywatnym, bez umowy z kurierem.

## Kiedy założyć firmę

Rozważ rejestrację jednoosobowej działalności, gdy:

- zbliżasz się do limitu przychodu,
- chcesz odliczać koszty i VAT od większych zakupów,
- potrzebujesz umowy z operatorem płatności, który wymaga NIP-u,
- chcesz sprzedawać firmom i wystawiać faktury na dużą skalę.

Jednoosobowa działalność też ma udogodnienia na start: ulgę na start (do 6 miesięcy bez składek społecznych, płacisz tylko składkę zdrowotną) i preferencyjne składki przez kolejne 24 miesiące.

## Najczęstsze pytania

### Czy przy sklepie bez firmy muszę mieć regulamin?

Tak. Obowiązki informacyjne wobec konsumentów nie zależą od tego, czy masz zarejestrowaną firmę.

### Czy limit dotyczy przychodu z całego roku?

Nie, limit dotyczy przychodu w każdym kwartale osobno. Przekroczenie go w jednym kwartale wystarczy, żeby działalność stała się gospodarczą.

### Czy mogę mieć sklep bez firmy i pracować na etacie?

Tak, praca na etacie nie wyklucza działalności nierejestrowanej, o ile spełniasz pozostałe warunki.

Więcej o kolejnych krokach przeczytasz w artykule [Jak założyć sklep internetowy w 2027 roku?](/blog/jak-zalozyc-sklep-internetowy), a o kosztach w poradniku [Ile kosztuje sklep internetowy?](/blog/ile-kosztuje-sklep-internetowy). Pomysły, które łatwo przetestować bez firmy, znajdziesz w zestawieniu [30 pomysłów na sklep internetowy](/blog/pomysly-na-sklep-internetowy).

## Źródła

- [Ustawa Prawo przedsiębiorców (art. 5) – Internetowy System Aktów Prawnych](https://isap.sejm.gov.pl)
- [Działalność nierejestrowana – biznes.gov.pl](https://www.biznes.gov.pl)
- [Rozliczenie PIT – podatki.gov.pl](https://www.podatki.gov.pl)
- [Ulga na start i preferencyjne składki – ZUS](https://www.zus.pl)
$body$,
        'Sklep internetowy bez działalności – zasady i limit', 'Sklep internetowy bez działalności gospodarczej: kto może sprzedawać bez firmy, limit przychodu, ewidencja, podatek, VAT i kiedy założyć firmę.', 'PUBLISHED', false, now() - interval '12 minutes', now(), now())
ON CONFLICT (slug) DO NOTHING;

INSERT INTO platform_articles (id, slug, title, excerpt, category, cover, body, seo_title, seo_description, status, featured, published_at, created_at, updated_at)
VALUES (gen_random_uuid(), 'sklep-internetowy-bez-magazynu', 'Jak założyć sklep internetowy bez magazynu?', 'Dropshipping, nadruk na zamówienie, produkcja na zamówienie i fulfillment. Cztery modele sprzedaży bez własnego magazynu, ich koszty, ryzyka i obowiązki wobec klienta.', 'MANAGEMENT', NULL, $body$Sklep internetowy bez magazynu prowadzisz w jednym z czterech modeli: **dropshipping (towar wysyła dostawca), nadruk na zamówienie (print on demand), produkcja na zamówienie albo fulfillment (Twój towar przechowuje i wysyła firma zewnętrzna)**. W każdym z nich nie trzymasz towaru w domu, ale nadal jesteś sprzedawcą, który odpowiada przed klientem za dostawę, zwroty i reklamacje.

## Model 1: dropshipping

Klient zamawia w Twoim sklepie, a Ty przekazujesz zamówienie hurtowni, która wysyła towar bezpośrednio do klienta. Płacisz hurtowni dopiero za sprzedany produkt.

**Zalety:** niski próg wejścia, brak zamrożonego kapitału, szeroki asortyment od pierwszego dnia.

**Wady i ryzyka:**

- **niska marża** – ten sam towar ma wielu sklepów, więc konkurencja odbywa się ceną,
- **brak kontroli nad jakością i pakowaniem** – klient ocenia Ciebie, nie hurtownię,
- **stany magazynowe** – jeśli nie są synchronizowane, sprzedajesz towar, którego już nie ma,
- **zwroty** – musisz ustalić z hurtownią, dokąd klient odsyła towar i kto pokrywa koszt.

Najlepiej sprawdza się dropshipping od **polskich lub unijnych hurtowni** z automatyczną aktualizacją stanów i cen oraz krótkim czasem wysyłki.

### Dropshipping z Chin

Krótko: to model z najwyższym ryzykiem. Długi czas dostawy, cło i VAT przy imporcie, trudne zwroty, a przede wszystkim odpowiedzialność za zgodność i bezpieczeństwo produktu. Od grudnia 2024 roku rozporządzenie GPSR wymaga, by produkt sprzedawany w UE miał wskazany podmiot odpowiedzialny z siedzibą w UE. Jeśli wprowadzasz do obrotu towar spoza UE, wiele obowiązków spada na Ciebie.

## Model 2: nadruk na zamówienie (print on demand)

Przygotowujesz projekty graficzne, a drukarnia drukuje je na koszulkach, kubkach czy plakatach dopiero po zamówieniu i wysyła do klienta.

**Zalety:** własne, unikalne produkty bez inwestycji w zapas, łatwe testowanie nowych wzorów.

**Na co uważać:** marża jest niższa niż przy własnej produkcji, czas realizacji dłuższy (druk plus wysyłka), a jakość zależy od drukarni. Zamów próbki przed startem. Pamiętaj o prawach autorskich do grafik. Nie używaj cudzych postaci, logotypów ani zdjęć bez licencji.

## Model 3: produkcja na zamówienie

Produkujesz dopiero wtedy, gdy klient zamówi: rękodzieło, meble na wymiar, odzież szyta pod rozmiar. Kupujesz tylko materiały, a towaru gotowego nie trzymasz.

**Na co uważać:** jasno podaj czas realizacji. Produkty wykonane według specyfikacji klienta nie podlegają zwrotowi w ramach prawa odstąpienia, ale produkty z oferty robione „na zamówienie” w standardowym wariancie – już tak. Ta różnica musi być jasno opisana w regulaminie.

## Model 4: fulfillment

Kupujesz towar, ale przechowuje go i wysyła firma fulfillmentowa. Ty zajmujesz się sprzedażą i marketingiem.

**Zalety:** pełna kontrola nad produktem i marżą przy braku własnego magazynu, profesjonalne pakowanie, możliwość szybkiego skalowania.

**Na co uważać:** opłaty za składowanie, przyjęcie towaru, kompletację i zwroty. Opłaca się zwykle od kilkudziesięciu–kilkuset zamówień miesięcznie.

## Twoje obowiązki niezależnie od modelu

Klient zawiera umowę z Tobą, nie z hurtownią czy drukarnią. To Ty:

- odpowiadasz za **zgodność towaru z umową** (reklamacje) przez dwa lata,
- obsługujesz **odstąpienie od umowy w ciągu 14 dni**,
- podajesz w ofercie **rzetelny czas dostawy**,
- zapewniasz w ofercie **dane producenta i informacje o bezpieczeństwie** (GPSR),
- masz **regulamin i politykę prywatności** obejmujące przekazywanie danych dostawcy.

Te obowiązki uregulujesz w umowie z dostawcą: kto pokrywa koszty zwrotów i reklamacji, w jakim czasie dostawca wysyła zamówienie, jak przekazuje numery przesyłek.

## Jak wybrać dostawcę

Zamów próbki i złóż testowe zamówienie na swój adres, żeby sprawdzić czas wysyłki i pakowanie. Zapytaj o format pliku z produktami (XML, CSV), częstotliwość aktualizacji stanów, zasady zwrotów i reklamacji, minimalne zamówienia oraz to, czy dostawca może wysyłać paczki bez swoich materiałów reklamowych. Więcej w artykule [Jak znaleźć dostawców do sklepu internetowego?](/blog/jak-znalezc-dostawcow-do-sklepu).

## Sklep bez magazynu w Sklepo

Sklepo nie ma dziś gotowej integracji z hurtowniami dropshippingowymi ani importu produktów z plików XML lub CSV, więc produkty i stany dostawcy trzeba wprowadzać ręcznie. Dlatego lepiej sprawdzi się u nas model z produkcją na zamówienie, nadrukiem na zamówienie (zamówienie przekazujesz drukarni) albo z mniejszym, wyselekcjonowanym asortymentem. Sprzedaż na Allegro i w innych kanałach połączysz przez BaseLinkera.

## Najczęstsze pytania

### Czy dropshipping jest legalny?

Tak, to zwykła sprzedaż z wysyłką realizowaną przez dostawcę. Kluczowe jest to, że wobec klienta jesteś sprzedawcą ze wszystkimi obowiązkami.

### Czy mogę prowadzić dropshipping bez firmy?

W ramach działalności nierejestrowanej jest to możliwe, dopóki mieścisz się w limicie przychodu. Pamiętaj jednak, że przy dropshippingie liczy się przychód (cała kwota zapłacona przez klienta), a nie tylko Twoja marża, więc limit wyczerpuje się szybko ([zasady](/blog/sklep-internetowy-bez-dzialalnosci)).

## Źródła

- [Rozporządzenie (UE) 2023/988 w sprawie ogólnego bezpieczeństwa produktów (GPSR)](https://eur-lex.europa.eu/eli/reg/2023/988/oj)
- [Ustawa o prawach konsumenta – Internetowy System Aktów Prawnych](https://isap.sejm.gov.pl)
- [Prawa konsumenta w zakupach internetowych – UOKiK](https://prawakonsumenta.uokik.gov.pl)
- [VAT w handlu elektronicznym i imporcie – podatki.gov.pl](https://www.podatki.gov.pl)
$body$,
        'Sklep internetowy bez magazynu – 4 modele i ryzyka', 'Sklep internetowy bez magazynu: dropshipping, print on demand, produkcja na zamówienie i fulfillment. Koszty, marża i odpowiedzialność wobec klienta.', 'PUBLISHED', false, now() - interval '13 minutes', now(), now())
ON CONFLICT (slug) DO NOTHING;

INSERT INTO platform_articles (id, slug, title, excerpt, category, cover, body, seo_title, seo_description, status, featured, published_at, created_at, updated_at)
VALUES (gen_random_uuid(), 'jaka-platforma-do-sklepu-internetowego', 'Jaka platforma do sklepu internetowego?', 'Dziesięć kryteriów, które pozwolą wybrać platformę dopasowaną do Twojego sklepu, a nie do reklamy. Z pytaniami, które warto zadać dostawcy, zanim podpiszesz umowę.', 'START', NULL, $body$Najlepsza platforma do sklepu internetowego to ta, **na której codzienna praca zajmuje Ci najmniej czasu, łączny koszt jest przewidywalny, a dane możesz zabrać ze sobą, gdy zechcesz odejść**. Wybieraj platformę po kryteriach, a nie po wyglądzie szablonów w reklamie. Szablon zmienisz w kilka minut, a przeniesienie sklepu na inną platformę to tygodnie pracy.

Jeśli chcesz zobaczyć konkretne platformy, przeczytaj [przegląd platform e-commerce w 2027 roku](/blog/najlepsze-platformy-e-commerce). Tutaj skupiamy się na tym, jak je oceniać.

## 1. Model: SaaS czy open source

Platforma w abonamencie (SaaS) zdejmuje z Ciebie hosting, aktualizacje i bezpieczeństwo. Oprogramowanie open source daje pełną kontrolę, ale wymaga technicznego wsparcia. Jeśli nie masz w zespole programisty i nie planujesz mieć, wybierz SaaS. Zobacz też, [jak założyć sklep bez programowania](/blog/sklep-internetowy-bez-programowania).

## 2. Całkowity koszt

Porównuj sumę wszystkich kosztów w skali roku, nie samą cenę abonamentu:

- abonament w planie, który faktycznie Ci wystarczy (limity produktów, zamówień, użytkowników),
- **prowizję od sprzedaży**, jeśli platforma ją pobiera,
- płatne dodatki: aplikacje, szablony, integracje,
- koszty pracy programisty przy open source.

Zapytaj: „Ile zapłacę, jeśli moja sprzedaż wzrośnie dwukrotnie?”. Platforma z prowizją od obrotu może być tania na start i droga przy rozwoju.

## 3. Polskie płatności

BLIK, szybkie przelewy i płatności kartą to standard. Sprawdź, czy platforma ma gotowe integracje z polskimi operatorami (Przelewy24, PayU, Tpay) lub z operatorem, który obsługuje polskie metody, i czy działają bez płatnych pośredników.

## 4. Wysyłka

Automaty paczkowe, kurierzy, odbiór osobisty. Ważne, czy etykiety wygenerujesz z panelu i czy numer przesyłki trafi automatycznie do klienta. Integracja z brokerem przesyłek daje dostęp do wielu przewoźników bez osobnych umów.

## 5. Zgodność z przepisami

Platforma powinna wspierać Cię w obowiązkach, które dotyczą każdego sklepu w UE:

- **informacja o najniższej cenie z 30 dni** przy obniżkach (dyrektywa Omnibus),
- **obsługa zwrotów i reklamacji** w panelu,
- **pola na dane producenta i informacje o bezpieczeństwie** (GPSR),
- zgody i polityka prywatności zgodne z RODO, potwierdzanie zapisu do newslettera.

## 6. Edycja wyglądu

Czy zmienisz układ strony głównej, kolory, menu i stopkę bez programisty? Czy jest podgląd na telefonie i możliwość zapisania szkicu przed publikacją? Przetestuj edytor w okresie próbnym na własnych zdjęciach i tekstach.

## 7. SEO

Sprawdź, czy możesz ustawić własny tytuł i opis każdego produktu i kategorii, czy adresy są czytelne, czy platforma obsługuje przekierowania 301, generuje mapę strony i dane strukturalne produktów. Więcej w artykule [SEO sklepu internetowego](/blog/seo-sklepu-internetowego).

## 8. Kanały sprzedaży i integracje

Marketplace'y (Allegro, Amazon), porównywarki (Ceneo), reklamy produktowe (Google Zakupy, Meta), program do faktur, system do zarządzania sprzedażą wielokanałową. Sprawdź, które integracje są wbudowane, a które wymagają płatnych dodatków.

## 9. Eksport danych i możliwość odejścia

Zapytaj, czy wyeksportujesz produkty, klientów i zamówienia w standardowym formacie i czy przy rezygnacji zachowasz domenę. To ważny sygnał uczciwości dostawcy. Jak wygląda zmiana platformy, opisujemy w poradniku [Jak przenieść sklep internetowy?](/blog/jak-przeniesc-sklep-internetowy).

## 10. Wsparcie i rozwój

Jak szybko odpowiada pomoc techniczna i w jakim języku? Czy platforma się rozwija, na przykład czy dodaje funkcje wymagane nowymi przepisami? Czy ma dokumentację i poradniki?

## Pytania do zadania przed podpisaniem umowy

1. Czy pobieracie prowizję od sprzedaży? Ile?
2. Które integracje są w cenie, a które płatne?
3. Jakie są limity w moim planie i co się dzieje po ich przekroczeniu?
4. Jak wyeksportuję dane, gdy zechcę odejść?
5. Kto odpowiada za bezpieczeństwo danych klientów i gdzie są przechowywane?
6. Jak szybko odpowiada wsparcie?

## Prosta metoda wyboru

Wybierz dwie–trzy platformy, które spełniają kryteria 3–5. W okresie próbnym na każdej dodaj pięć produktów, ustaw wygląd i złóż testowe zamówienie. Zmierz, ile czasu to zajęło i ile razy musiałaś lub musiałeś szukać pomocy. Wybierz tę, na której praca szła najsprawniej.

## Sklepo w tych kryteriach

Sklepo to platforma SaaS z abonamentem bez dodatkowych aplikacji. Polskie płatności (Przelewy24, PayU, Tpay, a także Stripe), wysyłki (InPost, Furgonetka, Apaczka), Allegro, BaseLinker, Fakturownia i pliki produktowe dla Google Zakupów, Ceneo i Meta są w panelu. Najniższa cena z 30 dni, zwroty, przekierowania 301 i mapa strony działają od razu. Uczciwie: na start mamy cztery [szablony](/szablony) i nie mamy importu produktów z pliku. Plany i limity znajdziesz w [cenniku](/cennik).

## Najczęstsze pytania

### Czy platforma ma znaczenie dla pozycji w Google?

Ma znaczenie techniczne: szybkość, poprawne adresy, mapa strony, dane strukturalne. Ale to treść i oferta decydują, czy sklep będzie widoczny. Dobra platforma nie przeszkadza, słaba utrudnia.

### Czy zmiana platformy jest trudna?

Wymaga przeniesienia danych i ustawienia przekierowań, żeby nie stracić ruchu z Google. Przy kilkudziesięciu produktach to kilka dni pracy, przy tysiącach warto mieć plan i pomoc.

## Źródła

- [Wytyczne Google dotyczące SEO – Google Search Central](https://developers.google.com/search/docs/fundamentals/seo-starter-guide)
- [Informacja o cenach i dyrektywa Omnibus – UOKiK](https://www.uokik.gov.pl)
- [Rozporządzenie (UE) 2023/988 w sprawie ogólnego bezpieczeństwa produktów (GPSR)](https://eur-lex.europa.eu/eli/reg/2023/988/oj)
$body$,
        'Jaka platforma do sklepu internetowego? 10 kryteriów', 'Jaka platforma do sklepu internetowego: SaaS czy open source, całkowity koszt, polskie płatności, Omnibus i GPSR, SEO, edytor, integracje i eksport danych.', 'PUBLISHED', false, now() - interval '14 minutes', now(), now())
ON CONFLICT (slug) DO NOTHING;

INSERT INTO platform_articles (id, slug, title, excerpt, category, cover, body, seo_title, seo_description, status, featured, published_at, created_at, updated_at)
VALUES (gen_random_uuid(), 'jak-przeniesc-sklep-internetowy', 'Jak przenieść sklep internetowy?', 'Migracja sklepu na nową platformę bez utraty klientów i pozycji w Google: inwentaryzacja, przeniesienie danych, mapa przekierowań 301, testy i plan na dzień przełączenia.', 'MANAGEMENT', NULL, $body$Przeniesienie sklepu internetowego na nową platformę składa się z pięciu etapów: **inwentaryzacji, przeniesienia danych, mapy przekierowań 301, testów i przełączenia domeny z monitoringiem**. Najczęstszy błąd to pominięcie przekierowań. Wtedy stare adresy produktów z Google prowadzą do błędu 404, a sklep traci ruch, który budował latami.

## Etap 1: inwentaryzacja

Zanim cokolwiek przeniesiesz, spisz, co masz:

- **produkty** – liczba, warianty, zdjęcia, opisy, parametry, kody EAN i SKU,
- **kategorie** – struktura drzewa i opisy kategorii,
- **klienci** – konta, adresy, zgody marketingowe,
- **zamówienia** – historia, którą musisz zachować (do rozliczeń i reklamacji),
- **treści** – strony informacyjne, blog, regulamin, polityka prywatności,
- **adresy URL** – lista wszystkich adresów indeksowanych w Google (z mapy strony, z Google Search Console, z narzędzia do crawlowania),
- **integracje** – płatności, kurierzy, marketplace'y, faktury, piksele i tagi analityczne.

Pobierz też z Google Search Console listę stron z największą liczbą kliknięć. To adresy, których przekierowania musisz sprawdzić szczególnie dokładnie.

## Etap 2: przeniesienie danych

### Produkty

Produkty przenosi się zwykle przez eksport do pliku CSV lub XML ze starej platformy i import do nowej. Czasem robi to integrator albo system do sprzedaży wielokanałowej. Sprawdź po imporcie warianty, stany, zdjęcia (czy mają dobrą jakość i kolejność) i opisy (czy formatowanie się nie rozjechało).

To dobry moment na porządki: usuń produkty, których od dawna nie ma i nie będzie, popraw opisy skopiowane od producenta i uzupełnij brakujące parametry.

### Klienci i zgody

Dane klientów przenosisz na podstawie umowy z nimi. Zgody marketingowe przenosisz tylko te, które faktycznie masz, z informacją, kiedy i jak zostały wyrażone. Nie zakładaj automatycznie, że wszyscy klienci chcą dostawać newsletter. Hasła klientów zwykle nie dają się przenieść, bo są zaszyfrowane jednokierunkowo. Poinformuj klientów, że przy pierwszym logowaniu na nowej platformie trzeba ustawić nowe hasło.

### Zamówienia

Historia zamówień jest potrzebna do reklamacji (dwa lata odpowiedzialności za zgodność towaru z umową) i rozliczeń. Jeśli nowa platforma nie importuje zamówień, zachowaj eksport ze starej platformy i dostęp do niej przez okres potrzebny do rozliczeń.

## Etap 3: mapa przekierowań 301

Dla każdego starego adresu ustal nowy:

- produkt → ten sam produkt na nowej platformie,
- kategoria → odpowiadająca kategoria,
- produkt, którego już nie ma → najbliższa kategoria albo podobny produkt, a nie strona główna,
- stare strony informacyjne → nowe odpowiedniki.

Przekierowanie musi być **trwałe (301)** i prowadzić bezpośrednio do celu, bez łańcuchów przekierowań. Mapę zapisz w arkuszu (stary adres, nowy adres) i wgraj do nowej platformy.

## Etap 4: testy przed przełączeniem

Na nowej platformie, jeszcze pod tymczasowym adresem, sprawdź:

1. Zamówienie testowe z każdą metodą płatności i dostawy.
2. E-maile do klienta (potwierdzenie, wysyłka, zwrot).
3. Przekierowania – przynajmniej dla najważniejszych adresów z Search Console.
4. Tytuły i opisy SEO, dane strukturalne, mapę strony.
5. Wygląd na telefonie.
6. Tagi analityczne i piksele reklamowe.
7. Regulamin i politykę prywatności (zaktualizowane o nowych dostawców usług).

## Etap 5: przełączenie domeny i monitoring

Przełączenie zaplanuj na okres najmniejszego ruchu i nie w trakcie promocji. Po zmianie DNS:

- zgłoś nową mapę strony w Google Search Console,
- przez kilka tygodni obserwuj raport stron z błędami 404 i dopisuj brakujące przekierowania,
- porównuj ruch i sprzedaż z okresem przed migracją,
- **nie wyłączaj starej platformy od razu** – zostaw dostęp do danych na wypadek, gdyby czegoś brakowało.

Przejściowe wahania pozycji po migracji są normalne. Jeśli przekierowania są poprawne, ruch zwykle wraca do poprzedniego poziomu.

## Najczęstsze błędy

- Przekierowanie wszystkich starych adresów na stronę główną.
- Zmiana adresów, struktury kategorii i domeny jednocześnie – zmieniaj jak najmniej naraz.
- Brak eksportu historii zamówień przed wyłączeniem starej platformy.
- Przeniesienie zgód marketingowych bez dowodu ich wyrażenia.
- Migracja w szczycie sezonu.

## Przeniesienie sklepu do Sklepo

W Sklepo przekierowania 301 dodajesz w panelu, a mapa strony i dane strukturalne produktów generują się automatycznie. Klientów zaimportujesz z pliku CSV. Importu produktów z pliku jeszcze nie mamy, więc jeśli planujesz przenieść większy katalog, [napisz do nas](/kontakt?temat=MIGRATION#formularz): podaj, z jakiej platformy przechodzisz i ile masz produktów, a podpowiemy, jak zacząć. Plany znajdziesz w [cenniku](/cennik).

## Najczęstsze pytania

### Ile trwa przeniesienie sklepu?

Zależy od liczby produktów, integracji i treści. Mały sklep da się przenieść w kilka dni, duży wymaga kilku tygodni z testami.

### Czy stracę pozycje w Google?

Przy poprawnych przekierowaniach 301 i zachowanych treściach ryzyko jest niewielkie. Krótkotrwałe wahania są normalne. Największe straty powodują brakujące przekierowania i usunięte opisy.

## Źródła

- [Przenoszenie witryny ze zmianą adresów URL – Google Search Central](https://developers.google.com/search/docs/crawling-indexing/site-move-with-url-changes)
- [Przekierowania i wyszukiwarka Google – Google Search Central](https://developers.google.com/search/docs/crawling-indexing/301-redirects)
- [RODO – Urząd Ochrony Danych Osobowych](https://uodo.gov.pl)
$body$,
        'Jak przenieść sklep internetowy bez utraty SEO', 'Jak przenieść sklep internetowy na nową platformę: plan migracji, eksport danych, zgody RODO, przekierowania 301, testy i monitoring po przeniesieniu.', 'PUBLISHED', false, now() - interval '15 minutes', now(), now())
ON CONFLICT (slug) DO NOTHING;

INSERT INTO platform_articles (id, slug, title, excerpt, category, cover, body, seo_title, seo_description, status, featured, published_at, created_at, updated_at)
VALUES (gen_random_uuid(), 'seo-sklepu-internetowego', 'SEO sklepu internetowego – kompletny poradnik', 'Słowa kluczowe, struktura kategorii, opisy produktów, tytuły i meta opisy, dane strukturalne, szybkość, linkowanie wewnętrzne, treści poradnikowe i bezpłatne wyniki w Google Zakupach.', 'MARKETING', NULL, $body$SEO sklepu internetowego to praca nad tym, żeby **strony kategorii i produktów odpowiadały na to, czego szukają klienci, były technicznie dostępne dla Google i budziły zaufanie**. W sklepie najwięcej ruchu z wyszukiwarki zbierają zwykle kategorie (zapytania typu „sukienki lniane damskie”) i produkty (konkretne modele), a poradniki przyciągają osoby na wcześniejszym etapie decyzji.

Opieramy się na oficjalnych wytycznych Google Search Central, a nie na „trikach”. Google wielokrotnie podkreśla, że nagradza treści tworzone dla ludzi, a nie dla algorytmu.

## 1. Słowa kluczowe: jak szukają Twoi klienci

Zacznij od listy fraz, którymi klienci opisują Twoje produkty. Źródła:

- **podpowiedzi Google** i sekcja „Podobne pytania”,
- **Google Search Console** – frazy, na które sklep już się wyświetla (po kilku tygodniach od startu),
- **Planer słów kluczowych Google Ads** – przybliżona liczba wyszukiwań,
- **język klientów** – pytania w wiadomościach, opiniach, na forach i w grupach.

Przypisz frazy do stron: ogólne i średnio szczegółowe (na przykład „świece sojowe”, „świece sojowe zapachowe”) do kategorii, konkretne (nazwa modelu, zapach, pojemność) do produktów, pytania („jak dbać o świecę sojową”) do poradników. Jedna fraza – jedna strona. Dwie strony walczące o tę samą frazę osłabiają się nawzajem.

## 2. Struktura kategorii

Kategorie to najważniejsze strony SEO sklepu (przykłady dla branży modowej znajdziesz w poradniku [Jak założyć sklep internetowy z odzieżą?](/blog/sklep-internetowy-z-odzieza)). Kilka zasad:

- kategorie odpowiadają temu, jak klienci szukają, a nie wewnętrznej logice magazynu,
- struktura jest płytka – do każdego produktu da się dojść w dwóch–trzech kliknięciach,
- adresy są czytelne i stałe: /kategoria/swiece-sojowe zamiast /c?id=123,
- każda kategoria ma **krótki, unikalny tekst**: czym się różnią produkty, jak wybrać, dla kogo są. Krótki akapit nad listą i więcej pod nią, bez upychania słów kluczowych.

## 3. Opisy produktów

Opis producenta skopiowany do sklepu to ta sama treść co w setkach innych sklepów. Google nie ma powodu wyróżnić akurat Twojej strony. Napisz własny opis:

- do czego służy produkt i dla kogo jest,
- konkretne parametry (wymiary, skład, materiał, pojemność, kompatybilność),
- odpowiedzi na pytania, które zadają klienci,
- informacje, które wynikają z Twojego doświadczenia: jak produkt sprawdza się w użyciu, z czym go łączyć, czego unikać.

Ostatni punkt to właśnie „doświadczenie” (Experience) z wytycznych E-E-A-T, które Google stosuje do oceny jakości treści.

## 4. Tytuły i meta opisy

**Tytuł strony** (title) to najważniejszy pojedynczy element na stronie. Powinien zawierać główną frazę i być zrozumiały dla człowieka, na przykład „Świece sojowe zapachowe ręcznie robione | Nazwa sklepu”. Długie tytuły Google przycina, więc najważniejsze słowa umieść na początku.

**Meta opis** nie wpływa bezpośrednio na pozycję, ale decyduje, czy ktoś kliknie wynik. Napisz w nim, co klient znajdzie na stronie i dlaczego warto wejść: na przykład czas wysyłki, wybór, korzyść.

Każda strona powinna mieć unikalny tytuł i opis. Przy setkach produktów pomaga automatyczne uzupełnianie z nazwy i kategorii, które potem poprawiasz przy najważniejszych stronach.

## 5. Dane strukturalne

Dane strukturalne (schema.org w formacie JSON-LD) opisują Google, że strona to produkt z ceną, dostępnością i opiniami. Dzięki nim wynik może pokazać cenę, dostępność i gwiazdki. Ważne, żeby dane strukturalne zgadzały się z tym, co widzi klient na stronie. Rozbieżności (na przykład inna cena) mogą wyłączyć rozszerzone wyniki.

Do tego dane okruszków (BreadcrumbList) pomagają Google zrozumieć strukturę sklepu.

## 6. Technika

- **Szybkość** – kompresuj zdjęcia (format WebP lub AVIF), ograniczaj ciężkie slidery i skrypty. Większość klientów kupuje na telefonie, więc testuj na telefonie.
- **Indeksowanie** – mapa strony (sitemap.xml) zgłoszona w Search Console, plik robots.txt, który nie blokuje ważnych stron.
- **Kanoniczne adresy** – ten sam produkt dostępny pod kilkoma adresami (filtry, parametry) powinien wskazywać adres kanoniczny.
- **Przekierowania 301** – gdy zmieniasz adres produktu lub usuwasz produkt, przekieruj stary adres na najbliższy odpowiednik. Przy zmianie platformy to najważniejszy krok – opisujemy go w poradniku [Jak przenieść sklep internetowy?](/blog/jak-przeniesc-sklep-internetowy).
- **HTTPS** – obowiązkowe.

## 7. Linkowanie wewnętrzne

Linkuj z poradników do kategorii i produktów, z produktów do kategorii i produktów powiązanych. Treść linku powinna opisywać cel („świece sojowe do salonu”), a nie „kliknij tutaj”. Linki wewnętrzne pomagają Google odkryć strony i zrozumieć, które są najważniejsze.

## 8. Treści poradnikowe

Blog sklepu przyciąga osoby, które dopiero szukają rozwiązania: „jak wybrać materac dla dziecka”, „jak dbać o lnianą pościel”. Dobry poradnik:

- odpowiada na pytanie na początku, a potem rozwija temat,
- opiera się na Twoim doświadczeniu z produktami, a nie przepisanych ogólnikach,
- podaje źródła przy faktach, przepisach i danych,
- linkuje do produktów i kategorii, które naturalnie pasują do tematu.

Nie publikuj treści tylko po to, żeby „było dużo”. Kilka naprawdę pomocnych poradników jest warte więcej niż dziesiątki krótkich wpisów bez wartości.

## 9. Opinie i zaufanie (E-E-A-T)

Google ocenia, czy sklep jest wiarygodny. Pomagają w tym:

- pełne dane firmy, kontakt, regulamin, zasady zwrotów,
- prawdziwe opinie klientów (nigdy kupione ani pisane samodzielnie – to także nieuczciwa praktyka rynkowa),
- strona „o nas” pokazująca ludzi i historię sklepu,
- autor i data przy poradnikach.

## 10. Google Zakupy i pliki produktowe

Produkty mogą bezpłatnie pojawiać się w zakładce Zakupy w Google i w innych miejscach wyszukiwarki. Wystarczy konto Google Merchant Center i plik produktowy (feed) z aktualnymi cenami i stanami. Ten sam plik wykorzystasz w płatnych kampaniach produktowych, a podobne pliki – w porównywarkach (Ceneo) i katalogu Meta ([jak sprzedawać na Instagramie](/blog/jak-sprzedawac-na-instagramie)). Bezpłatne wyniki w Zakupach to też jeden ze sposobów, [jak zdobyć pierwszych klientów](/blog/jak-zdobyc-pierwszego-klienta), zanim zadziała klasyczne SEO.

## Najczęstsze błędy SEO w sklepach

- Kopiowanie opisów producenta.
- Kategorie bez żadnego tekstu albo z blokiem słów kluczowych na dole strony.
- Usunięte produkty bez przekierowania (błędy 404 w Search Console).
- Te same tytuły na wielu stronach.
- Ciężkie zdjęcia i slidery spowalniające stronę na telefonie.
- Kupowanie linków – ryzyko kary ręcznej od Google.

## SEO w Sklepo

W Sklepo tytuły i opisy dla Google uzupełniają się automatycznie, a przy każdym produkcie i kategorii widzisz podgląd wyniku wyszukiwania i możesz je poprawić. Sklep generuje mapę strony, plik robots.txt i dane strukturalne produktów oraz okruszków. Przekierowania 301 ustawisz w panelu. Pliki produktowe dla Google Merchant Center, Ceneo i Meta aktualizują się automatycznie. Zobacz [cennik](/cennik).

## Najczęstsze pytania

### Po jakim czasie widać efekty SEO?

Zwykle po kilku miesiącach. Nowa domena potrzebuje czasu, żeby Google ją poznał, a pozycje rosną wraz z liczbą dobrych treści i wzmianek o sklepie.

### Czy blog w sklepie jest potrzebny?

Nie zawsze, ale pomaga dotrzeć do osób na wcześniejszym etapie decyzji i buduje wiarygodność. Warto go prowadzić, jeśli masz wiedzę, którą możesz się podzielić.

## Źródła

- [Podstawy SEO – Google Search Central](https://developers.google.com/search/docs/fundamentals/seo-starter-guide)
- [Tworzenie przydatnych, wiarygodnych treści – Google Search Central](https://developers.google.com/search/docs/fundamentals/creating-helpful-content)
- [Dane strukturalne produktu – Google Search Central](https://developers.google.com/search/docs/appearance/structured-data/product)
- [Wytyczne dotyczące e-commerce – Google Search Central](https://developers.google.com/search/docs/specialty/ecommerce)
- [Google Merchant Center](https://merchants.google.com)
$body$,
        'SEO sklepu internetowego – kompletny poradnik 2027', 'SEO sklepu internetowego krok po kroku: słowa kluczowe, kategorie, opisy produktów, tytuły, dane strukturalne, szybkość, blog i Google Zakupy.', 'PUBLISHED', false, now() - interval '16 minutes', now(), now())
ON CONFLICT (slug) DO NOTHING;

INSERT INTO platform_articles (id, slug, title, excerpt, category, cover, body, seo_title, seo_description, status, featured, published_at, created_at, updated_at)
VALUES (gen_random_uuid(), 'jak-zdobyc-pierwszego-klienta', 'Jak zdobyć pierwszego klienta?', 'Pierwsze zamówienia rzadko przychodzą z Google. Przychodzą od ludzi, którzy Cię znają, ze społeczności, marketplace''ów i współprac. Konkretny plan na pierwsze tygodnie po starcie sklepu.', 'MARKETING', NULL, $body$Pierwszego klienta sklepu internetowego zdobywa się zwykle **przez ludzi i miejsca, w których już jesteś: znajomych, społeczności tematyczne, media społecznościowe i marketplace'y**, a nie przez wyszukiwarkę. SEO działa po kilku miesiącach, a reklama bez opinii i bez sprawdzonej oferty szybko przepala budżet. Pierwsze tygodnie warto więc poświęcić na kanały, które nie wymagają ani czasu, ani dużych pieniędzy.

## Zanim zaczniesz szukać klientów

Sprawdź, czy sklep jest gotowy na ruch:

- opis „o nas” i dane kontaktowe – nowy sklep budzi mniej zaufania niż znana marka, więc pokaż, kto za nim stoi,
- jasne koszty i czas dostawy, widoczne przed koszykiem,
- jasne zasady zwrotów,
- przetestowane zamówienie z każdą metodą płatności,
- dobre zdjęcia i opisy przynajmniej kluczowych produktów.

## 1. Twoja sieć kontaktów

Pierwsze zamówienia najczęściej składają osoby, które Cię znają. Nie chodzi o proszenie o litość, tylko o poinformowanie: napisz osobiście do znajomych i byłych współpracowników, opublikuj informację o starcie na swoich profilach, poproś o udostępnienie. Pierwsi klienci z tej grupy dadzą Ci coś cenniejszego niż przychód: **szczere opinie i zdjęcia produktów w użyciu**.

## 2. Społeczności tematyczne

Grupy na Facebooku, fora, serwery Discord, subreddity, lokalne grupy mieszkańców. Zasada jest prosta: **najpierw pomagasz, potem sprzedajesz**. Odpowiadaj na pytania, dziel się wiedzą, a o sklepie wspominaj tam, gdzie regulamin grupy na to pozwala (wiele grup ma dni ogłoszeń). Nachalne wklejanie linków kończy się usunięciem z grupy.

## 3. Media społecznościowe

Wybierz jeden lub dwa kanały, w których są Twoi klienci, i publikuj regularnie. Na start sprawdzają się:

- **kulisy** – jak powstaje produkt, jak pakujesz zamówienia, dlaczego założyłaś lub założyłeś sklep,
- **pokazanie produktu w użyciu** – krótkie wideo działa lepiej niż zdjęcie z białym tłem,
- **odpowiedzi na pytania** – każde pytanie klienta to pomysł na post.

Więcej w poradniku [Jak sprzedawać na Instagramie?](/blog/jak-sprzedawac-na-instagramie).

## 4. Marketplace jako start

Allegro, Vinted, Etsy czy Amazon mają ruch od pierwszego dnia. Wystawienie tam części oferty daje pierwsze zamówienia i opinie, a dobrze zapakowana paczka z wizytówką sklepu zachęca do kolejnych zakupów bezpośrednio u Ciebie. Pamiętaj o regulaminach marketplace'ów, które zwykle ograniczają kierowanie klientów poza platformę w komunikacji na niej.

## 5. Współprace

- **Twórcy w Twojej niszy** – nawet niewielkie konta z zaangażowaną społecznością potrafią sprzedawać lepiej niż duże. Treści sponsorowane i barterowe muszą być oznaczone jako reklama, zgodnie z rekomendacjami UOKiK.
- **Lokalne firmy i sklepy stacjonarne** – sprzedaż w komis, wspólne akcje, zestawy z produktami innych marek.
- **Targi i jarmarki** – kontakt z klientami na żywo i okazja, by zebrać obserwujących i adresy e-mail (za zgodą).

## 6. Mała reklama na próbę

Gdy masz już kilka zamówień i opinii, możesz przetestować reklamę z niewielkim budżetem. Zanim zaczniesz, policz, **ile możesz wydać na pozyskanie jednego zamówienia**, żeby na nim zarobić. Na start sprawdzają się:

- **reklamy produktowe w Google** (dla produktów, których ludzie szukają z nazwy lub kategorii),
- **reklamy w Meta** (dla produktów, które sprzedają się obrazem i emocją),
- **remarketing** – reklama dla osób, które już były w sklepie.

Mierz sprzedaż, a nie kliknięcia. Wyłączaj to, co nie przynosi zamówień.

## 7. Bezpłatne wyniki w Google Zakupach

Produkty mogą bezpłatnie wyświetlać się w zakładce Zakupy w Google. Wystarczy konto Google Merchant Center i plik produktowy. To jeden z niewielu kanałów, który daje ruch z wyszukiwarki szybko, zanim zadziała klasyczne SEO ([poradnik SEO](/blog/seo-sklepu-internetowego)).

## 8. Zamień pierwszego klienta w stałego

Pierwsze zamówienia obsłuż wyjątkowo starannie:

- wyślij szybciej, niż obiecujesz,
- dodaj odręczne podziękowanie,
- po dostarczeniu poproś o opinię,
- zaproś do newslettera, jeśli klient wyraził na to zgodę.

Pozyskanie nowego klienta kosztuje zwykle więcej niż kolejne zamówienie od zadowolonego klienta. Dlatego opinie i newsletter warto budować od pierwszego dnia.

## Plan na pierwsze 30 dni

1. **Tydzień 1** – informacja o starcie do znajomych i na profilach, pierwsze zamówienia, prośby o opinie.
2. **Tydzień 2** – aktywność w 2–3 społecznościach tematycznych, regularne posty w mediach społecznościowych.
3. **Tydzień 3** – wystawienie części oferty na marketplace, konto Google Merchant Center.
4. **Tydzień 4** – pierwsza współpraca z twórcą lub lokalną firmą, ewentualnie test małej reklamy.

## W Sklepo

W Sklepo opinie klientów zbierasz automatycznie po realizacji zamówienia, newsletter ma potwierdzenie zapisu, a pliki produktowe dla Google Merchant Center, Ceneo i Meta aktualizują się same. Pierwszą promocję z kodem rabatowym ustawisz w panelu. Zobacz [cennik](/cennik).

## Najczęstsze pytania

### Ile czasu trwa zdobycie pierwszego klienta?

Przy aktywnym informowaniu znajomych i społeczności pierwsze zamówienie często przychodzi w pierwszych dniach. Bez żadnych działań sklep może nie mieć zamówień miesiącami, nawet jeśli jest dopracowany.

### Czy warto dawać rabaty na start?

Rabat startowy może pomóc, ale nie powinien być jedynym argumentem. Lepiej działa ograniczona czasowo oferta dla pierwszych klientów połączona z prośbą o opinię. Pamiętaj, że przy obniżce musisz pokazać najniższą cenę z 30 dni.

## Źródła

- [Oznaczanie treści reklamowych przez influencerów – UOKiK](https://www.uokik.gov.pl)
- [Bezpłatne informacje o produktach w Google – Google Merchant Center](https://merchants.google.com)
$body$,
        'Jak zdobyć pierwszego klienta w sklepie internetowym', 'Jak zdobyć pierwszego klienta w sklepie internetowym: znajomi, społeczności, media społecznościowe, marketplace, współprace, mała reklama i opinie.', 'PUBLISHED', false, now() - interval '17 minutes', now(), now())
ON CONFLICT (slug) DO NOTHING;

INSERT INTO platform_articles (id, slug, title, excerpt, category, cover, body, seo_title, seo_description, status, featured, published_at, created_at, updated_at)
VALUES (gen_random_uuid(), 'jak-sprzedawac-na-instagramie', 'Jak sprzedawać na Instagramie?', 'Konto firmowe, profil, który sprzedaje, rolki i relacje, katalog produktów, współprace z twórcami i oznaczanie reklam. Jak zamienić obserwujących w klientów własnego sklepu.', 'MARKETING', NULL, $body$Sprzedaż na Instagramie polega na **budowaniu uwagi treściami i kierowaniu jej do sklepu, w którym klient kończy zakup**. Instagram świetnie pokazuje produkty w ruchu i ludzi, którzy za nimi stoją. Zamówienie najwygodniej sfinalizować we własnym sklepie, gdzie są koszyk, płatności, wysyłka i regulamin. Poniżej opisujemy, jak połączyć te dwa światy.

## 1. Konto firmowe i profil, który sprzedaje

Przełącz konto na profesjonalne (firmowe lub twórcy), żeby mieć dostęp do statystyk, przycisków kontaktowych i reklam. Następnie dopracuj profil:

- **nazwa i zdjęcie profilowe** – rozpoznawalne logo lub twarz założycielki czy założyciela, jeśli to oni są marką,
- **bio** – w jednym zdaniu: co sprzedajesz, dla kogo i co Cię wyróżnia, plus ważna informacja (na przykład czas wysyłki),
- **link** – do sklepu albo do strony z najważniejszymi linkami; kieruj na konkretną kategorię lub nowość, a nie zawsze na stronę główną,
- **wyróżnione relacje** – nowości, opinie klientów, jak zamawiać, wysyłka i zwroty, kulisy.

## 2. Treści, które sprzedają

### Rolki (krótkie wideo)

Rolki mają największy zasięg poza obecnymi obserwującymi. Sprawdzają się:

- produkt w użyciu, pokazany w kilka sekund,
- proces powstawania (szczególnie przy rękodziele),
- „przed i po”, przymierzanie, porównanie wariantów,
- odpowiedź na pytanie klienta,
- kulisy pakowania zamówień.

Pierwsze sekundy decydują, czy ktoś obejrzy dalej. Zaczynaj od efektu, nie od logo.

### Posty i karuzele

Karuzele dobrze sprawdzają się w treściach edukacyjnych: „jak dobrać rozmiar”, „5 sposobów na stylizację”, „jak dbać o…”. Takie treści się zapisuje i udostępnia, co zwiększa zasięg.

### Relacje

Codzienna, mniej dopracowana komunikacja: nowe dostawy, ankiety („który kolor wprowadzić?”), pytania, odliczanie do premiery. Relacje budują relację z obecnymi obserwującymi i to oni najczęściej kupują.

## 3. Katalog produktów i oznaczanie produktów

Instagram pozwala połączyć konto z katalogiem produktów w Meta (Commerce Manager). Katalog możesz zasilać plikiem produktowym ze sklepu, który aktualizuje ceny i dostępność. Zależnie od tego, jakie funkcje zakupowe Meta udostępnia dla Twojego kraju i konta, możesz oznaczać produkty w postach i rolkach. Po kliknięciu klient widzi produkt i przechodzi do Twojego sklepu. Dostępność funkcji zmienia się, dlatego sprawdź aktualne możliwości w Commerce Managerze.

Ten sam katalog wykorzystasz w reklamach dynamicznych, które pokazują osobom odwiedzającym sklep produkty, które oglądały.

## 4. Współprace z twórcami

Współprace działają najlepiej, gdy twórca rzeczywiście pasuje do Twojej grupy docelowej, a nie gdy ma po prostu dużo obserwujących. Mniejsze konta z zaangażowaną społecznością często dają lepszy efekt niż duże.

**Oznaczanie reklam jest obowiązkowe.** Według rekomendacji UOKiK treści, za które twórca dostał wynagrodzenie, produkt lub inną korzyść, muszą być wyraźnie oznaczone jako reklama, na przykład dopiskiem „reklama” lub „materiał reklamowy” na początku opisu i użyciem funkcji oznaczania współpracy. Odpowiedzialność za ukrytą reklamę może dotyczyć także marki, nie tylko twórcy.

## 5. Obsługa wiadomości

Na Instagramie klienci pytają przez wiadomości prywatne o rozmiar, dostępność i czas wysyłki. Odpowiadaj szybko i przygotuj gotowe odpowiedzi na najczęstsze pytania. Jeśli te same pytania się powtarzają, dopisz odpowiedzi do opisów produktów w sklepie. To zmniejszy liczbę wiadomości i pomoże klientom, którzy nie pytają.

Gdy klient chce kupić przez wiadomość, wyślij mu link do produktu w sklepie zamiast przyjmować zamówienie „na słowo”. W sklepie akceptuje regulamin, wybiera płatność i dostawę, a Ty masz zamówienie w systemie.

## 6. Reklamy

Gdy treści organiczne działają, reklama może je wzmocnić:

- promowanie postów i rolek, które już dobrze radzą sobie organicznie,
- kampanie do osób podobnych do obecnych klientów,
- remarketing produktów z katalogu.

Zanim zwiększysz budżet, sprawdzaj, ile zamówień przyniosła kampania, a nie ile miała polubień. Zainstaluj piksel Meta lub API konwersji, żeby mierzyć zakupy, i pamiętaj o zgodzie na pliki cookie.

## 7. Mierzenie efektów

Linki w bio, relacjach i współpracach oznaczaj parametrami UTM, żeby w statystykach sklepu widzieć, ile zamówień przyszło z Instagrama i z której współpracy. Mierz liczbę zamówień, wartość koszyka i koszt pozyskania klienta. Obserwujący i polubienia są tylko pośrednim wskaźnikiem.

## Instagram i Sklepo

Sklepo generuje plik produktowy dla katalogu Meta, który aktualizuje ceny i dostępność, więc katalog na Instagramie i Facebooku zgadza się ze sklepem. Kody rabatowe dla twórców ustawisz w panelu, a odliczanie do premiery kolekcji pokażesz na banerze w sklepie. Zobacz [szablony](/szablony) i [cennik](/cennik).

## Najczęstsze pytania

### Ile obserwujących trzeba mieć, żeby sprzedawać?

Nie ma progu. Sklep z kilkuset zaangażowanymi obserwującymi może sprzedawać więcej niż konto z dziesiątkami tysięcy przypadkowych osób. Liczy się dopasowanie odbiorców i regularność.

### Czy sprzedaż tylko przez Instagram bez sklepu ma sens?

Na start da się, ale obsługa zamówień przez wiadomości szybko staje się męcząca, a regulamin, płatności i zwroty i tak musisz zapewnić. Własny sklep porządkuje sprzedaż i nie zależy od zmian algorytmu.

## Źródła

- [Rekomendacje dotyczące oznaczania treści reklamowych przez influencerów – UOKiK](https://www.uokik.gov.pl)
- [Meta Business – Commerce Manager i katalog produktów](https://business.facebook.com)
$body$,
        'Jak sprzedawać na Instagramie? Poradnik dla sklepów', 'Jak sprzedawać na Instagramie: konto firmowe, bio i link do sklepu, rolki, relacje, katalog produktów Meta, współprace, oznaczanie reklam i mierzenie sprzedaży.', 'PUBLISHED', false, now() - interval '18 minutes', now(), now())
ON CONFLICT (slug) DO NOTHING;

INSERT INTO platform_articles (id, slug, title, excerpt, category, cover, body, seo_title, seo_description, status, featured, published_at, created_at, updated_at)
VALUES (gen_random_uuid(), 'jak-znalezc-dostawcow-do-sklepu', 'Jak znaleźć dostawców do sklepu internetowego?', 'Producenci, hurtownie, importerzy, targi i platformy B2B. Gdzie szukać dostawców, jak ich sprawdzić, o co zapytać przed pierwszym zamówieniem i co zapisać w umowie.', 'MANAGEMENT', NULL, $body$Dostawców do sklepu internetowego znajdziesz **u producentów, w hurtowniach i u dystrybutorów, na targach branżowych i na platformach B2B**. Ważniejsze od samego znalezienia jest sprawdzenie dostawcy: czy firma istnieje, czy towar ma wymagane dokumenty, jak wygląda jakość próbek i czy warunki współpracy pozwalają Ci zarobić. Zły dostawca to reklamacje, puste stany magazynowe i opinie, które obciążają Twój sklep, a nie jego.

## Rodzaje dostawców

- **Producent** – najniższa cena i największa kontrola nad produktem, ale zwykle wyższe minimalne zamówienia. Przy produktach pod własną marką (private label) to jedyna droga.
- **Hurtownia lub dystrybutor** – mniejsze minimalne zamówienia, szeroki asortyment wielu marek, szybka dostawa. Wyższa cena niż u producenta.
- **Importer** – sprowadza towar spoza UE i bierze na siebie formalności importowe. Dobre rozwiązanie, jeśli nie chcesz sam importować.
- **Hurtownia dropshippingowa** – wysyła towar bezpośrednio do Twoich klientów. Opisujemy ten model w artykule [Jak założyć sklep internetowy bez magazynu?](/blog/sklep-internetowy-bez-magazynu).
- **Rzemieślnicy i małe pracownie** – unikalne produkty w małych seriach, dobre dla butików i sklepów z selekcją.

## Gdzie szukać

1. **Wyszukiwarka** – frazy typu „hurtownia [produkt]”, „producent [produkt] Polska”, „[produkt] dla sklepów”. Wielu producentów ma strefę B2B, ale nie pozycjonuje jej mocno, więc sprawdź kilka stron wyników.
2. **Targi branżowe** – w Polsce i za granicą. Możesz obejrzeć i dotknąć produkty, porozmawiać z właścicielami i zebrać kontakty w jeden dzień.
3. **Platformy B2B** – katalogi hurtowni i producentów, także międzynarodowe. Przy dostawcach spoza UE zachowaj szczególną ostrożność.
4. **Etykiety produktów** – produkt, który Ci się podoba, ma na opakowaniu dane producenta lub importera.
5. **Izby gospodarcze i stowarzyszenia branżowe** – często mają bazy członków.
6. **Polecenia** – inni sprzedawcy z niekonkurencyjnych branż, grupy przedsiębiorców.

## Jak sprawdzić dostawcę

- **Rejestry** – polską firmę sprawdzisz w CEIDG lub KRS, a numer VAT unijnej firmy w systemie VIES.
- **Opinie i historia** – jak długo firma działa, co piszą o niej inni sprzedawcy.
- **Próbki** – zamów je zawsze, nawet za opłatą. Sprawdź jakość, wymiary, opakowanie i zgodność z opisem.
- **Dokumenty zgodności** – deklaracje zgodności i oznakowanie CE tam, gdzie są wymagane (zabawki, elektronika), karty charakterystyki dla mieszanin chemicznych, dla kosmetyków potwierdzenie zgłoszenia w CPNP i dane osoby odpowiedzialnej, dla tekstyliów skład surowcowy.
- **Dane do GPSR** – od grudnia 2024 roku w ofercie musisz podać dane producenta i informacje o bezpieczeństwie. Dostawca powinien Ci je przekazać. Przy produktach spoza UE ważne jest, kto jest podmiotem odpowiedzialnym w UE.
- **Testowe zamówienie** – małe pierwsze zamówienie pokaże, jak dostawca dotrzymuje terminów i jak pakuje towar.

## O co zapytać przed współpracą

1. Jakie jest minimalne zamówienie (kwotowo i ilościowo) i czy można łączyć warianty?
2. Jaki jest czas realizacji zamówienia i dostawy?
3. Jakie są ceny przy większych ilościach?
4. Jakie są warunki płatności: przedpłata, termin płatności po kilku zamówieniach?
5. Jak wygląda obsługa reklamacji i towaru wadliwego?
6. Czy udostępniacie zdjęcia i opisy i czy mogę ich używać? Na jakich zasadach?
7. Czy macie plik z produktami i stanami (XML, CSV)? Jak często jest aktualizowany?
8. Czy jest wyłączność terytorialna lub ograniczenia sprzedaży na marketplace'ach?
9. Czy obowiązuje minimalna cena odsprzedaży? (Narzucanie minimalnych cen detalicznych jest co do zasady zakazane przez prawo konkurencji, ale cena sugerowana jest dopuszczalna).

## Co zapisać w umowie

Nawet przy małej współpracy warto mieć pisemne ustalenia: ceny i zasady ich zmiany, terminy dostaw, procedurę reklamacji i zwrotu wadliwego towaru, kto ponosi koszty transportu, zasady korzystania ze zdjęć i znaków towarowych oraz okres wypowiedzenia. Przy dropshippingu dodatkowo: czas wysyłki do klienta, przekazywanie numerów przesyłek, obsługa zwrotów i ochrona danych osobowych Twoich klientów (umowa powierzenia przetwarzania).

## Import spoza UE

Zakup bezpośrednio od producentów spoza UE może dać niższe ceny, ale dochodzą cło, VAT przy imporcie, spedycja, odprawa celna i odpowiedzialność za zgodność produktu z przepisami UE. Jeśli to Twój pierwszy import, rozważ współpracę z agencją celną lub importerem i zacznij od małej partii.

## Najczęstsze błędy

- Wybór dostawcy wyłącznie po cenie, bez próbek.
- Brak dokumentów zgodności dla produktów, które ich wymagają.
- Jeden dostawca kluczowego produktu bez planu B.
- Kopiowanie zdjęć dostawcy bez zgody.
- Ustalenia tylko telefoniczne.

## Dostawcy i Sklepo

W Sklepo stany magazynowe prowadzisz w panelu z historią ruchów, więc widzisz, kiedy zamówić towar ponownie. Każdy wariant może mieć kod SKU i EAN, a sprzedaż z Allegro i innych kanałów przez BaseLinkera zmniejsza stan w sklepie automatycznie. Importu produktów z plików dostawców jeszcze nie mamy. Zobacz [cennik](/cennik).

## Najczęstsze pytania

### Czy hurtownie sprzedają małym sklepom?

Tak, wiele hurtowni ma niskie minimalne zamówienia dla firm. Zwykle wymagają NIP-u, więc przy działalności nierejestrowanej wybór może być ograniczony.

### Jak negocjować ceny na start?

Na początku masz małe wolumeny, więc lepiej negocjować warunki (niższe minimum, termin płatności, zdjęcia) niż cenę. Lepsze ceny pojawią się, gdy zamówienia będą regularne.

## Źródła

- [Wyszukiwarka firm CEIDG – biznes.gov.pl](https://www.biznes.gov.pl)
- [Wyszukiwarka KRS – Ministerstwo Sprawiedliwości](https://ekrs.ms.gov.pl)
- [VIES – weryfikacja numeru VAT w UE](https://ec.europa.eu/taxation_customs/vies/)
- [Rozporządzenie (UE) 2023/988 w sprawie ogólnego bezpieczeństwa produktów (GPSR)](https://eur-lex.europa.eu/eli/reg/2023/988/oj)
- [Porozumienia ograniczające konkurencję – UOKiK](https://www.uokik.gov.pl)
$body$,
        'Jak znaleźć dostawców do sklepu internetowego?', 'Jak znaleźć dostawców do sklepu internetowego: producenci, hurtownie, targi, platformy B2B, weryfikacja w rejestrach, próbki, dokumenty i umowa.', 'PUBLISHED', false, now() - interval '19 minutes', now(), now())
ON CONFLICT (slug) DO NOTHING;
