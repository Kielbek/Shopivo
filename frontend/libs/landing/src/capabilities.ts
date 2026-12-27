type Example = [title: string, text: string];
type Link = [title: string, url: string];
type Answer = [question: string, answer: string];

export interface Capability {
  slug: string;
  label: string;
  seoTitle: string;
  headline: string;
  scenario: {
    title: string;
    intro: string;
    rows: [label: string, detail: string][];
    related: string;
  };
  summary: string;
  workflow: string;
  examples: [Example, Example, Example];
  links: [Link, Link];
  answers: Answer[];
  calculator?: 'delivery' | 'discount' | 'average';
  /** Optional overview of every tool of this area, shown after the steps. */
  tools?: { title: string; intro: string; items: [string, string][] };
  /** Optional illustrated tour (image from /_sklepo/<id>.svg, e.g. raporty/sprzedaz), shown after the steps. */
  reports?: { title: string; intro: string; items: { id: string; title: string; text: string; points: string[] }[] };
}

export const capabilities: Capability[] = [
  {
    slug: 'zacznij-sprzedawac', label: 'Zacznij sprzedawać',
    seoTitle: 'Jak założyć sklep internetowy krok po kroku',
    headline: 'Twój pierwszy sklep internetowy',
    summary: 'Nadaj sklepowi nazwę, dodaj pierwszy produkt i sprawdź, jak wygląda zakup oczami klienta. Sklep opublikujesz, gdy wszystko będzie gotowe.',
    workflow: 'Od pomysłu do pierwszego zamówienia',
    examples: [
      ['Wybierz nazwę i adres', 'Po rejestracji potwierdź e-mail. W kreatorze wpisz nazwę marki i sprawdź proponowany adres. Możesz zacząć od adresu w domenie platformy.'],
      ['Przygotuj pierwszą ofertę', 'Na początek wystarczy jeden produkt. Dodaj zdjęcie, cenę brutto i liczbę dostępnych sztuk. Zapisz szkic, jeśli opis wymaga jeszcze pracy.'],
      ['Sprawdź zakupy przed publikacją', 'Uzupełnij dane firmy i dokumenty sklepu. Włącz płatność oraz dostawę, potem w podglądzie przejdź do podsumowania koszyka. W Przeglądzie wybierz „Opublikuj sklep”.'],
    ],
    scenario: {
      title: 'Pierwsza oferta pracowni ceramiki',
      intro: 'Klient nie może wziąć kubka do ręki. Pokaż, ile napoju się w nim mieści, jak leży w dłoni i kiedy dotrze do kupującego. Taki opis możesz przygotować jeszcze przed sesją zdjęciową.',
      rows: [
        ['Nazwa', 'Kubek z kamionki, błękitny, 350 ml'],
        ['Opis', 'Mieści dużą kawę z mlekiem. Każdy kubek szkliwimy ręcznie, więc odcień błękitu może się delikatnie różnić.'],
        ['Cena i wysyłka', '89 zł za sztukę. Wysyłamy w ciągu dwóch dni roboczych.'],
      ],
      related: 'zamowienia-i-produkty',
    },
    links: [['Instrukcja uruchomienia sklepu','/pomoc/start/pierwszy-sklep'],['Zobacz szablony','/szablony']],
    answers: [
      ['Ile kosztuje założenie sklepu internetowego?', 'Zacznij od ceny wybranego pakietu w cenniku Sklepoo. Do kosztów uruchomienia dolicz ewentualny zakup domeny, zdjęcia i przygotowanie opisów. Osobno policz koszty sprzedaży. Przykładowo przy 50 zamówieniach po 120 zł i założonej prowizji 1,5% operator pobierze 90 zł. Sprawdź stawkę w swojej umowie.'],
      ['Czy muszę od razu kupić domenę?', 'Możesz korzystać z adresu platformy. Własną domenę podłączysz później, jeśli funkcja jest aktywna i obejmuje ją wybrany plan.'],
      ['Czy potrzebuję programisty?', 'Szablon, kolory oraz kolejność sekcji ustawisz w edytorze wyglądu. Do dodania produktów i uruchomienia standardowego sklepu wystarczy panel.'],
      ['Jak sprawdzić, czy sklep jest publiczny?', 'Po publikacji otwórz adres sklepu w oknie prywatnym. Sprawdź kategorię, dodaj produkt do koszyka i przejdź do wyboru dostawy.'],
      ['Czy mogę otworzyć sklep z jednym produktem?', 'Tak. Skieruj klientów ze strony głównej prosto do oferty. Usuń z menu puste kategorie i pokaż zasady dostawy oraz zwrotów.'],
      ['Dlaczego klient nie może dodać produktu do koszyka?', 'Sprawdź, czy oferta jest opublikowana, a wybrany wariant ma cenę i dostępny zapas. Powtórz próbę bez logowania do panelu.'],
    ],
  },
  {
    slug: 'przenies-sklep', label: 'Przenieś swój biznes',
    seoTitle: 'Migracja sklepu internetowego i import produktów CSV',
    headline: 'Przenieś sklep internetowy do Sklepoo',
    summary: 'Przygotuj nowy sklep, gdy dotychczasowy nadal przyjmuje zamówienia. Zacznij od próbnego importu i zaplanuj moment zmiany domeny.',
    workflow: 'Plan przeprowadzki sklepu',
    examples: [
      ['Zrób kopię katalogu', 'Zachowaj oryginalny eksport i listę adresów produktów. Pobierz szablon CSV w Sklepoo. Dopasuj kolumny i sprawdź kilka produktów z różnymi wariantami, zanim wgrasz całość.'],
      ['Zachowaj działające linki', 'Zestaw stare ścieżki z nowymi. Jeśli produkt zmienia adres, dodaj przekierowanie 301. Przetestuj zwłaszcza linki z reklam, wyników Google i wiadomości do klientów.'],
      ['Przełącz domenę', 'Porównaj stany po ostatnich zamówieniach w starym sklepie. Sprawdź płatność, dostawę i dane firmy. Dopiero wtedy ustaw rekordy DNS według panelu i zweryfikuj HTTPS.'],
    ],
    scenario: {
      title: 'Jak zaplanować próbny import?',
      intro: 'Wybierz trzy produkty, które różnią się sposobem sprzedaży. Porównaj je w obu sklepach, zanim wgrasz cały plik. Zachowaj oryginalny eksport i pracuj na kopii.',
      rows: [
        ['Produkt prosty', 'Porównaj cenę brutto, zdjęcie główne i kod SKU z pierwotną ofertą.'],
        ['Produkt z wariantami', 'Sprawdź, czy rozmiar M ma własny zapas i czy wybór koloru zmienia właściwą pozycję.'],
        ['Produkt niedostępny', 'Spróbuj kupić ostatni wyprzedany wariant. Upewnij się, że sklep obsłuży go zgodnie z Twoimi zasadami.'],
      ],
      related: 'zacznij-sprzedawac',
    },
    links: [['Jak zaimportować CSV','/pomoc/produkty/import-csv'],['Jak ustawić przekierowania','/pomoc/wyglad/przekierowania']],
    answers: [
      ['Co z kontami i historią zamówień?', 'Import klientów jest osobną operacją. Plik produktów nie przenosi haseł ani historii transakcji. Zarchiwizuj dotychczasowe zamówienia i ustal zakres przenosin przed zmianą platformy.'],
      ['Czy import może zmienić istniejące produkty?', 'Tak. SKU lub identyfikator mogą wskazać istniejącą ofertę. Porównaj liczbę aktualizacji i nowych produktów w podsumowaniu przed zatwierdzeniem.'],
      ['Kiedy wyłączyć poprzedni sklep?', 'Po sprawdzeniu nowego adresu, zamówień i rozliczeń. Uwzględnij czas rozchodzenia zmian DNS i zapewnij sobie dostęp do historii sprzedaży oraz zwrotów.'],
      ['Jak zachować ruch z wyszukiwarki po migracji?', 'Zapisz stare adresy najlepiej odwiedzanych stron. Zachowaj je tam, gdzie to możliwe, a dla zmienionych ustaw przekierowania 301 na odpowiadające im produkty lub kategorie. Po migracji sprawdź błędy w Google Search Console.'],
      ['Co z zamówieniami złożonymi podczas przenosin?', 'Zanotuj godzinę eksportu. Przed przełączeniem domeny porównaj sprzedaż od tej chwili i zaktualizuj stany. Ustal, w którym sklepie zespół dokończy każdą rozpoczętą realizację.'],
    ],
  },
  {
    slug: 'kreator-sklepu', label: 'Kreator sklepu',
    seoTitle: 'Kreator sklepu internetowego i szablony bez kodowania',
    headline: 'Kreator sklepu internetowego bez kodowania',
    summary: 'Wybierz układ dla swojej kolekcji. Dodaj logo i zdjęcia, ustaw kolory oraz zdecyduj, co klient zobaczy na pierwszym ekranie.',
    workflow: 'Tak powstaje strona główna marki',
    examples: [
      ['Porównaj układy', 'Otwórz wersje demonstracyjne szablonów. Dla małej kolekcji sprawdź układ z dużą fotografią, a przy szerokim katalogu zwróć uwagę na menu kategorii.'],
      ['Ustaw znak marki', 'Wgraj ikonę sklepu w ustawieniach ogólnych. W edytorze wyglądu dopasuj logo, kolory i zdjęcie otwierające stronę.'],
      ['Poprowadź do kolekcji', 'Przenieś najważniejszą sekcję wyżej. Ustaw link z banera do kategorii i sprawdź, czy na telefonie widać nazwę kolekcji oraz przycisk.'],
    ],
    scenario: {
      title: 'Co pokazać na stronie głównej marki odzieżowej?',
      intro: 'Wyobraź sobie, że klient trafia do sklepu z reklamy lnianych koszul. Pierwsze zdjęcie powinno potwierdzić, że trafił we właściwe miejsce. Kolejne sekcje pomogą mu wybrać fason.',
      rows: [
        ['Pierwszy ekran', 'Zdjęcie koszuli na sylwetce i przycisk „Zobacz lniane koszule” prowadzący do kolekcji.'],
        ['Wybór fasonu', 'Pokaż obok siebie krój prosty i luźny. Podpisz zdjęcia, żeby różnica była czytelna także na telefonie.'],
        ['Przed zakupem', 'Podlinkuj przewodnik po rozmiarach i napisz, ile czasu zajmuje przygotowanie przesyłki.'],
      ],
      related: 'sprzedaz-mobilna',
    },
    links: [['Przejrzyj galerię szablonów','/szablony'],['Konfiguracja wyglądu','/pomoc/wyglad/szablon']],
    answers: [
      ['Czy mogę zmienić układ po otwarciu sklepu?', 'Tak. Przed zmianą zachowaj zrzut bieżącego wyglądu. Sprawdź układ sekcji i odnośniki po wybraniu nowego szablonu.'],
      ['Czy muszę dodawać produkty od początku?', 'Katalog pozostaje w sklepie. Po zmianie szablonu sprawdź kadrowanie zdjęć i prezentację wariantów.'],
      ['Jak dobrać zdjęcie na baner?', 'Zostaw wolne miejsce obok produktu. Sprawdź kadr na wąskim ekranie i dodaj nagłówek w edytorze, aby tekst zachował czytelność.'],
      ['Jak wybrać szablon do dużego katalogu?', 'Porównaj na telefonie, ile kroków dzieli stronę główną od konkretnej podkategorii. Sprawdź najdłuższe nazwy i zdjęcia produktów w różnych proporcjach.'],
      ['Dlaczego napis znika na zdjęciu?', 'Jasne fragmenty zdjęcia mogą zlewać się z tekstem po zmianie kadru. Wybierz spokojniejsze tło lub przenieś napis poza zdjęcie i sprawdź kontrast na obu ekranach.'],
    ],
  },
  {
    slug: 'strony-i-blog', label: 'Strony i blog sklepu',
    seoTitle: 'Blog firmowy i strony w sklepie internetowym',
    headline: 'Blog i strony w sklepie internetowym',
    summary: 'Opowiedz o pracowni, wyjaśnij zasady dostawy i pokaż, jak wybrać produkt. Połącz poradniki z konkretnymi ofertami.',
    workflow: 'Od poradnika do produktu',
    examples: [
      ['Dodaj stronę informacyjną', 'W sekcji Strony i blog utwórz stronę „Jak dobrać rozmiar”. Dodaj tabelę wymiarów i krótką instrukcję pomiaru. Umieść odnośnik w menu sklepu.'],
      ['Połącz wpis z ofertą', 'W zakładce Blog utwórz wpis z przykładami. Dodaj linki do pasujących modeli i sprawdź tytuły oraz opisy produktów w podglądzie Google.'],
      ['Zadbaj o stare odnośniki', 'Jeżeli zmieniasz adres popularnego poradnika, przekieruj poprzednią ścieżkę na aktualną. Sprawdź wejście z linku w starszym newsletterze.'],
    ],
    scenario: {
      title: 'Poradnik, który pomaga wybrać rozmiar',
      intro: 'Sklep z plakatami często słyszy pytanie, jaki format pasuje nad biurko. Odpowiedź może prowadzić do kilku produktów bez zamieniania całego wpisu w reklamę.',
      rows: [
        ['Tytuł wpisu', 'Jak dobrać plakat nad biurko o szerokości 120 cm?'],
        ['Prosta próba', 'Zaznacz taśmą na ścianie obrys 50 × 70 cm. Usiądź przy biurku i sprawdź, czy monitor nie zasłania dolnej krawędzi.'],
        ['Link do oferty', '„Zobacz plakaty 50 × 70 cm” prowadzi do prac w opisanym formacie.'],
      ],
      related: 'kreator-sklepu',
    },
    links: [['Dodaj stronę do menu','/pomoc/wyglad/strona'],['Przekierowania 301','/pomoc/wyglad/przekierowania']],
    answers: [
      ['Kiedy wybrać stronę, a kiedy wpis?', 'Stałe informacje, takie jak dostawa lub kontakt, umieść na stronie. Porady sezonowe i premiery kolekcji publikuj na blogu.'],
      ['Czy publikacja strony dodaje ją do menu?', 'Po zapisaniu strony sprawdź „Menu sklepu”. Dodaj pozycję z publicznym adresem i wybierz jej miejsce w nawigacji.'],
      ['Jak sprawdzić opublikowaną treść?', 'Otwórz publiczny link bez logowania. Kliknij odnośniki do produktów i upewnij się, że nie wymagają dostępu do panelu.'],
      ['Jak znaleźć tematy na blog sklepu?', 'Spisz pytania z wiadomości i zwrotów. Wybierz jedno, na które możesz odpowiedzieć własnym pomiarem, zdjęciem lub porównaniem produktów.'],
      ['Co zrobić z wpisem o wycofanej kolekcji?', 'Jeśli porada nadal jest aktualna, zachowaj adres i podmień linki na dostępne odpowiedniki. Wyjaśnij różnice, gdy nowy model ma inne wymiary lub materiał.'],
    ],
  },
  {
    slug: 'konta-klientow', label: 'Konta klientów',
    seoTitle: 'Konto klienta i zakupy bez rejestracji w sklepie',
    headline: 'Konto klienta i zakupy bez rejestracji',
    summary: 'Klient może kupić jako gość. Z kontem łatwiej wróci do wcześniejszego zamówienia i zgłosi zwrot, a Twój zespół odnajdzie sprawę w panelu.',
    workflow: 'Co dzieje się po zakupie?',
    examples: [
      ['Odszukaj zakup', 'Kiedy klient pyta o termin wysyłki, znajdź numer zamówienia i sprawdź status płatności oraz etap realizacji.'],
      ['Odpowiedz w wątku', 'W Wiadomościach wyszukaj numer zamówienia lub temat. Przed podaniem szczegółów zakupu zweryfikuj nadawcę.'],
      ['Obsłuż zgłoszenie', 'Zalogowany klient zgłasza zwrot lub reklamację ze swojego konta. W panelu porównaj zgłoszenie z zamówieniem i poinformuj klienta o kolejnych krokach.'],
    ],
    reports: {
      title: 'Od pierwszego zakupu do stałego klienta',
      intro: 'Klient kupuje jako gość albo z kontem. Na koncie widzi swoje zamówienia i zwroty, a Ty w panelu masz pełną kartotekę klienta.',
      items: [
        { id: 'konta/goscie', title: 'Gość albo konto', text: 'Sam decydujesz, czy konto jest opcjonalne, wymagane do zamówienia czy wyłączone. Zakupy jako gość działają zawsze, gdy konto nie jest wymagane.', points: ['Trzy tryby w ustawieniach koszyka', 'Wcześniejsze zakupy na ten sam adres e-mail widoczne na koncie', 'Wyłączenie kont nie usuwa danych ani zamówień'] },
        { id: 'konta/logowanie', title: 'Rejestracja i logowanie', text: 'Konto działa po potwierdzeniu adresu e-mail. Klient może też zalogować się przez Google, jeśli podłączysz własne klucze.', points: ['Potwierdzenie adresu przed pierwszym logowaniem', 'Reset hasła linkiem wysłanym e-mailem', 'Logowanie przez Google na Twoim kliencie OAuth'] },
        { id: 'konta/zamowienia', title: 'Zamówienia i adresy', text: 'Na koncie klient sprawdza status każdego zamówienia i jego pozycje. Nieopłacone zamówienie może opłacić ponownie.', points: ['Historia zamówień ze statusem płatności i wysyłki', 'Ponowna płatność za nieopłacone zamówienie', 'Zapisane adresy do szybszych zakupów'] },
        { id: 'konta/zwroty', title: 'Zwroty i reklamacje', text: 'Klient zgłasza odstąpienie od umowy albo reklamację prosto z zamówienia. Wybiera tylko te sztuki, których dotyczy zgłoszenie.', points: ['Odstąpienie od umowy i reklamacja', 'Wybór pozycji i liczby sztuk', 'Status zgłoszenia na koncie i w panelu'] },
        { id: 'konta/ulubione', title: 'Ulubione, opinie i punkty', text: 'Klient zapisuje produkty na później i ocenia to, co kupił. Przy włączonym programie lojalnościowym widzi swoje punkty.', points: ['Lista ulubionych produktów', 'Produkty z zamówień czekające na opinię', 'Saldo punktów i wymiana na kod rabatowy'] },
        { id: 'konta/kartoteka', title: 'Kartoteka klienta w panelu', text: 'Każdy klient ma swoją kartę z zamówieniami, wiadomościami i notatką. Tagi pomagają szybko znaleźć grupę klientów.', points: ['Aktywność: zamówienia i wiadomości w jednym miejscu', 'Tagi, notatki, import i eksport CSV', 'Kopia albo usunięcie danych na prośbę klienta (RODO)'] },
      ],
    },
    scenario: {
      title: 'Klient chce zwrócić jedną rzecz z zestawu zakupów',
      intro: 'W jednej paczce były dwie koszulki w różnych rozmiarach. Kupujący chce oddać tylko większą. Zacznij od potwierdzenia pozycji, żeby nie objąć zwrotem całego zamówienia.',
      rows: [
        ['Identyfikacja', 'Po potwierdzeniu tożsamości odszukaj numer zakupu i porównaj rozmiar z pozycją w zamówieniu.'],
        ['Zakres zwrotu', 'Zapisz, że zgłoszenie dotyczy jednej sztuki w rozmiarze L. Uwzględnij rabat z pierwotnego zakupu.'],
        ['Odpowiedź', 'Przekaż adres zwrotu, sposób oznaczenia przesyłki i informację, kiedy klient otrzyma kolejną wiadomość.'],
      ],
      related: 'zamowienia-i-produkty',
    },
    links: [['Obsługa wiadomości','/pomoc/zamowienia/wiadomosci'],['Procedura zwrotu','/pomoc/zamowienia/zwroty']],
    answers: [
      ['Czy zakup wymaga rejestracji?', 'Sklepoo obsługuje zakupy gościnne. Sprawdź ustawienia kont klientów w sekcji Koszyk i zamówienie.'],
      ['Jak pomóc osobie, która kupiła jako gość?', 'Udostępnij kontakt do sklepu. Po potwierdzeniu tożsamości kupującego odszukaj transakcję po numerze zamówienia.'],
      ['Czy konto oznacza zapis na newsletter?', 'Zgoda marketingowa jest odrębna. Przed wysyłką sprawdź status subskrypcji odbiorcy.'],
      ['Co sprawdzić, gdy klient nie widzi zakupu na koncie?', 'Ustal, czy zamówienie złożono po zalogowaniu i czy użyto tego samego adresu e-mail. Zakup gościnny odszukaj w panelu po numerze zamówienia.'],
      ['Jak bezpiecznie pomóc przy problemie z logowaniem?', 'Skieruj klienta do odzyskiwania hasła na stronie sklepu. Poproś o sprawdzenie folderu spam. Hasło i link resetujący powinny pozostać wyłącznie u klienta.'],
    ],
  },
  {
    slug: 'zamowienia-i-produkty', label: 'Zamówienia i produkty',
    seoTitle: 'Zarządzanie zamówieniami i wariantami produktów',
    headline: 'Produkty, warianty i zamówienia w sklepie',
    summary: 'Ustal ceny i zapasy każdego wariantu. Po zakupie sprawdź w zamówieniu dokładnie ten rozmiar i kolor, które wybrał klient.',
    workflow: 'Jedna kolekcja, wiele wariantów',
    examples: [
      ['Zbuduj ofertę', 'Dodaj do koszulki dwa kolory i trzy rozmiary. Na jednej karcie powstanie sześć kombinacji. Każdej przypisz właściwy stan i cenę.'],
      ['Sprawdź dostępny zapas', 'W Magazynie porównaj stan fizyczny i rezerwacje. Jeśli na półce jest 13 sztuk, a 3 czekają na spakowanie, dostępnych pozostaje 10.'],
      ['Przygotuj paczkę', 'Otwórz opłacone zamówienie, porównaj wariant i liczbę sztuk. Przyjmij zamówienie do realizacji i po nadaniu sprawdź status wysyłki.'],
    ],
    reports: {
      title: 'Od karty produktu do spakowanej paczki',
      intro: 'Katalog, magazyn i zamówienia są ze sobą połączone. Sprzedaż od razu zmniejsza dostępny zapas, a zwrot lub anulowanie go przywraca.',
      items: [
        { id: 'katalog/karta', title: 'Karta produktu', text: 'Wszystko, czego klient potrzebuje do decyzji, na jednej stronie. Zdjęcia dodasz przeciągnięciem i ułożysz w dowolnej kolejności.',
          points: ['Zdjęcia, opis z formatowaniem i kategorie w drzewie', 'Tytuł i opis dla Google z podglądem wyniku wyszukiwania', 'Tłumaczenia opisu i ceny w dodatkowych walutach', 'Polecane produkty albo wyłączenie produktu z poleceń'] },
        { id: 'katalog/warianty', title: 'Warianty', text: 'Rozmiary, kolory i inne opcje dodasz z gotowych zestawów dopasowanych do branży sklepu. Każda kombinacja ma własne dane.',
          points: ['Cena, kod SKU i stan każdego wariantu', 'Gotowe zestawy rozmiarów i kolorów', 'Waga i wymiary paczki z podpowiedziami', 'Wyprzedany wariant: pokaż, przesuń na koniec albo ukryj'] },
        { id: 'katalog/rodzaje', title: 'Nie tylko produkty fizyczne', text: 'W jednym sklepie sprzedasz zestawy, pliki do pobrania i karty podarunkowe. Nową kolekcję zapowiesz z odliczaniem.',
          points: ['Zestawy ze składników, z dostępnością liczoną ze stanów składników', 'Pliki cyfrowe z linkiem do pobrania po opłaceniu zamówienia', 'Karty podarunkowe sprzedawane jak zwykły produkt', 'Premiera: produkt ukryty albo zapowiedziany z licznikiem do startu'] },
        { id: 'katalog/magazyn', title: 'Magazyn i zmiany zbiorcze', text: 'Widzisz, ile sztuk jest na półce, ile czeka w zamówieniach i ile możesz jeszcze sprzedać. Każda zmiana stanu trafia do historii.',
          points: ['Na stanie, zarezerwowane i dostępne dla każdego wariantu', 'Przyjęcie dostawy, wydanie i inwentaryzacja z powodem zmiany', 'Alert o niskim stanie i powiadomienie klienta, gdy produkt wróci', 'Zbiorcza zmiana cen i stanów oraz import i eksport CSV'] },
        { id: 'katalog/zamowienia', title: 'Zamówienia', text: 'Lista dzieli zamówienia na kolejki, więc od razu widzisz, co czeka na płatność, a co na wysyłkę. Wszystkie zdarzenia zamówienia są na osi czasu.',
          points: ['Kolejki: czekają na przedpłatę, na realizację, do wysłania', 'Zamówienie dodane ręcznie, np. z telefonu lub wiadomości', 'Edycja pozycji i adresu po złożeniu zamówienia', 'Zwrot pieniędzy, faktura i wiadomość do klienta z poziomu zamówienia'] },
        { id: 'katalog/pakowanie', title: 'Realizacja i pakowanie', text: 'Przy wielu zamówieniach naraz pracujesz na jednej liście. Przy pakowaniu skaner kodów kreskowych sprawdzi, czy w paczce są właściwe produkty.',
          points: ['Lista produktów do zebrania z półek dla wielu zamówień', 'Pakowanie ze skanowaniem kodu lub zaznaczaniem ręcznym', 'Przesyłki i etykiety PDF dla zaznaczonych zamówień', 'Faktury dla zamówień z prośbą o fakturę'] },
      ],
    },
    scenario: {
      title: 'Jedna bluza, trzy osobne stany magazynowe',
      intro: 'Dwie granatowe bluzy wyglądają podobnie na zdjęciu. Osobny kod SKU dla każdego rozmiaru pozwala osobie pakującej paczkę sprawdzić właściwą sztukę na metce.',
      rows: [
        ['Granatowa S', 'BL-GR-S · 4 sztuki na półce A1.'],
        ['Granatowa M', 'BL-GR-M · 1 sztuka na półce A2. Po jej sprzedaży sprawdź dostępność rozmiaru M.'],
        ['Zielona M', 'BL-ZI-M · 6 sztuk na półce B2. Sprzedaż granatowej bluzy nie powinna zmienić tego stanu.'],
      ],
      related: 'wysylka-i-logistyka',
    },
    links: [['Konfiguracja wariantów','/pomoc/produkty/warianty'],['Realizacja zamówienia','/pomoc/zamowienia/realizacja']],
    answers: [
      ['Czy mogę wgrać cały katalog?', 'Tak. Pobierz szablon CSV i sprawdź, jakie pozycje zostaną dodane lub zaktualizowane przed importem.'],
      ['Jak dodać zamówienie telefoniczne?', 'Utwórz nowe zamówienie ręcznie. Wybierz produkty i warianty, podaj dane klienta i potwierdź z nim łączną kwotę.'],
      ['Jak kontrolować kończący się towar?', 'W magazynie wybierz konkretny wariant i ustaw próg niskiego stanu. Uwzględnij czas dostawy od dostawcy.'],
      ['Czy kod SKU powinien zawierać cenę?', 'Zostaw cenę w osobnym polu. W kodzie użyj stałych cech, takich jak model, kolor i rozmiar. Dzięki temu zmiana ceny nie wymaga wymiany etykiet.'],
      ['Jak ustalić próg niskiego stanu?', 'Pomnóż typową dzienną sprzedaż wariantu przez czas dostawy od dostawcy. Jeśli sprzedajesz dwie sztuki dziennie i czekasz pięć dni, zacznij od dziesięciu sztuk i dodaj zapas na opóźnienia.'],
    ],
  },
  {
    slug: 'wysylka-i-logistyka', label: 'Wysyłka i logistyka',
    seoTitle: 'Wysyłka w sklepie internetowym i darmowa dostawa',
    headline: 'Wysyłka i wybór dostawy w koszyku',
    summary: 'Połącz konto przewoźnika, dodaj odbiór osobisty i ustal próg bezpłatnej wysyłki. Klient pozna koszt, zanim zatwierdzi zakup.',
    workflow: 'Jak przygotować dostawę zamówienia?',
    examples: [
      ['Wybierz przewoźnika', 'Skonfiguruj bezpośrednie połączenie z InPost albo skorzystaj z brokera, np. Furgonetki lub Apaczki. Sprawdź dostępność usług na swoim koncie.'],
      ['Ustal koszt i czas dostawy', 'Nazwij metodę tak, jak ma ją widzieć klient. Podaj cenę brutto i przewidywany czas doręczenia. Wybierz, które metody obejmuje próg darmowej dostawy.'],
      ['Przekaż paczkę', 'Przed przygotowaniem etykiety sprawdź adres lub punkt odbioru. Po nadaniu porównaj status przesyłki z historią zamówienia.'],
    ],
    reports: {
      title: 'Od wyboru dostawy do numeru przesyłki',
      intro: 'Klient wybiera dostawę w koszyku, a Ty nadajesz paczkę z poziomu zamówienia. Etykieta i numer do śledzenia trafiają do zamówienia.',
      items: [
        { id: 'wysylka/sposoby', title: 'Sposoby dostawy', text: 'Każdy sposób dostawy nazwiesz i wycenisz po swojemu. Klient widzi go w koszyku, w zamówieniu i w e-mailach.', points: ['Kurier, paczkomat, poczta, odbiór osobisty albo dostawa elektroniczna', 'Cena brutto, przewidywany czas dostawy i krótki opis', 'Wysyłka za granicę do zaznaczonych krajów', 'Wyłączony sposób zostaje na później, a klienci go nie widzą'] },
        { id: 'wysylka/przewoznicy', title: 'Przewoźnicy', text: 'Połącz konto InPost albo skorzystaj z Furgonetki lub Apaczki. Wtedy przesyłkę utworzysz prosto z zamówienia.', points: ['Bezpośrednie połączenie z InPost', 'Furgonetka i Apaczka z wyborem kurierów', 'Sprawdzenie połączenia przy zapisie', 'Konto testowe do próby przed startem'] },
        { id: 'wysylka/punkty', title: 'Paczkomaty w koszyku', text: 'Przy dostawie do automatu klient wybiera punkt w trakcie zamówienia. Punkt zapisuje się w zamówieniu i na przesyłce.', points: ['Wyszukiwanie punktu w koszyku', 'Sprawdzenie, czy wybrany punkt istnieje', 'Punkt odbioru widoczny w szczegółach zamówienia'] },
        { id: 'wysylka/darmowa', title: 'Darmowa dostawa', text: 'Próg ustawiasz raz dla całego sklepu i wybierasz, które sposoby dostawy obejmuje.', points: ['Jeden próg kwoty brutto dla sklepu', 'Wybór sposobów dostawy objętych progiem', 'Pasek nad nagłówkiem z kwotą i informacją, ile brakuje', 'Próg w innych walutach liczony po kursie NBP'] },
        { id: 'wysylka/etykiety', title: 'Przesyłki i etykiety', text: 'Przesyłkę tworzysz w zamówieniu, z gabarytem albo wagą i wymiarami. Etykietę PDF pobierasz od razu.', points: ['Gabaryty paczkomatu albo waga i wymiary paczki', 'Nadanie w automacie albo odbiór przez kuriera', 'Pobranie na kwotę zamówienia', 'Numer przesyłki z linkiem do śledzenia'] },
        { id: 'wysylka/automaty', title: 'Wiele paczek naraz', text: 'Zaznacz zamówienia na liście, utwórz przesyłki i pobierz etykiety jednym kliknięciem. Resztę mogą zrobić reguły.', points: ['Przesyłki i etykiety dla zaznaczonych zamówień', 'Automatyczna przesyłka po opłaceniu zamówienia, z domyślną paczką', 'Status „wysłane” po odbiorze paczek przez przewoźnika', 'Alert, gdy status przesyłki długo się nie zmienia'] },
      ],
    },
    scenario: {
      title: 'Kiedy opłaca się darmowa dostawa?',
      intro: 'Przyjmijmy, że koszyk rośnie ze 150 do 200 zł. Przy marży 40% dodatkowe produkty dają 20 zł marży. Jeśli sklep przejmuje koszt wysyłki 14 zł, zostaje 6 zł więcej przed innymi kosztami.',
      rows: [
        ['Odbiór osobisty', '0 zł niezależnie od wartości zamówienia. Podaj adres i godziny odbioru.'],
        ['Automat paczkowy', '14 zł poniżej 200 zł i 0 zł od 200 zł. Sprawdź koszyki za 199,99 zł i za równe 200 zł.'],
        ['Kurier', '19 zł bez względu na kwotę. W komunikacie o darmowej dostawie wskaż, że oferta obejmuje tylko automaty.'],
      ],
      related: 'koszyk-i-platnosci',
    },
    links: [['Konfiguracja InPost','/integracje/inpost'],['Ustaw próg darmowej dostawy','/pomoc/zamowienia/dostawa']],
    calculator: 'delivery',
    answers: [
      ['Od jakiej kwoty ustawić darmową dostawę?', 'Zacznij od średniej wartości koszyka. Przy koszyku 150 zł i marży 40% potrzeba dodatkowych 35 zł sprzedaży, żeby pokryć wysyłkę za 14 zł. Próg 185 zł wyrówna ten koszt dla takiego zamówienia. Uwzględnij też paczki, które już dziś przekraczają próg.'],
      ['Czy mogę zaoferować odbiór osobisty?', 'Tak. Dodaj własny sposób dostawy. W nazwie lub opisie podaj miejsce, godziny odbioru i informację, kiedy można przyjść po zakup.'],
      ['Czy darmowa dostawa musi objąć wszystkich kurierów?', 'Przy ustawianiu progu wskazujesz metody, których dotyczy. Pozostałe mogą zachować standardową cenę.'],
      ['Dlaczego przy darmowej dostawie widać dopłatę?', 'Porównaj wybraną metodę z warunkami dostawy. Dodatkowa opłata za pobranie jest rozliczana oddzielnie.'],
      ['Czy próg darmowej dostawy warto sprawdzić z kodem rabatowym?', 'Tak. Dodaj do koszyka produkty za 210 zł i zastosuj rabat 20 zł. Sprawdź w podsumowaniu, czy przy wartości 190 zł metoda nadal jest bezpłatna. Opisz tę zasadę w warunkach oferty.'],
      ['Co zrobić, jeśli paczka nie mieści się w automacie?', 'Zmierz produkt już po zapakowaniu i porównaj wymiary z limitami przewoźnika. Dla dużego gabarytu zapewnij odpowiednią metodę kurierską i opisz ją przy ofercie.'],
    ],
  },
  {
    slug: 'faktury', label: 'Faktury',
    seoTitle: 'Automatyczne wystawianie faktur z Fakturownią',
    headline: 'Faktury do zamówień w Sklepoo',
    summary: 'Połącz Sklepoo z Fakturownią. Wybierz, dla jakich zakupów i kiedy wystawiać dokumenty oraz czy wysyłać je klientom e-mailem.',
    workflow: 'Od danych kupującego do faktury',
    examples: [
      ['Połącz konto Fakturowni', 'W panelu Fakturowni utwórz osobny token dla sklepu. W Sklepoo wpisz identyfikator konta i token, następnie wybierz zasady wystawiania.'],
      ['Zweryfikuj dane nabywcy', 'Przy ręcznym zamówieniu dla firmy wybierz fakturę na firmę. Sprawdź NIP, nazwę oraz adres nabywcy, zanim zatwierdzisz zakup.'],
      ['Sprawdź kwotę dokumentu', 'Porównaj produkty, rabaty i dostawę z podsumowaniem zamówienia. Jeśli masz włączone wystawianie automatyczne, przed ręczną operacją sprawdź, czy dokument już istnieje.'],
    ],
    reports: {
      title: 'Faktura do zamówienia bez przepisywania',
      intro: 'Sklepoo przekazuje zamówienie do Twojego konta w Fakturowni. Faktura powstaje tam, a link do niej widzisz przy zamówieniu.',
      items: [
        { id: 'faktury/polaczenie', title: 'Połączenie z Fakturownią', text: 'Wpisz adres swojego konta i kod autoryzacyjny API z ustawień Fakturowni. Kod zapisujemy zaszyfrowany i nie pokazujemy go ponownie.', points: ['Adres konta i token API', 'Licznik wystawionych faktur w ustawieniach', 'Po odłączeniu wystawione faktury zostają'] },
        { id: 'faktury/kiedy', title: 'Kiedy wystawiać', text: 'Faktura może powstać sama po opłaceniu zamówienia. Jeśli wolisz kontrolę, wystawiasz ją przyciskiem w zamówieniu.', points: ['Automatycznie po opłaceniu', 'Przy pobraniu po zrealizowaniu zamówienia', 'Albo tylko ręcznie, przyciskiem „Wystaw fakturę teraz”'] },
        { id: 'faktury/dla-kogo', title: 'Dla kogo', text: 'Wystawiaj faktury do wszystkich zamówień albo tylko wtedy, gdy klient o nią poprosi. Dane firmy klient wpisuje przy składaniu zamówienia.', points: ['Każde zamówienie', 'Tylko na prośbę klienta: firma i NIP', 'Pole danych do faktury w formularzu zamówienia'] },
        { id: 'faktury/pozycje', title: 'Kwoty jak w zamówieniu', text: 'Na fakturze są kwoty, które klient zapłacił. Rabat rozkłada się na pozycje, a każda ma stawkę VAT produktu.', points: ['Kwoty brutto po rabatach', 'Stawka VAT z karty produktu', 'Dostawa i opłata za pobranie jako osobne pozycje'] },
        { id: 'faktury/jedna', title: 'Jedna faktura na zamówienie', text: 'Numer zamówienia trafia do Fakturowni jako identyfikator. Druga faktura do tego samego zamówienia nie powstanie.', points: ['Ochrona przed podwójnym wystawieniem', 'Ponowna próba po nieudanym wystawieniu', 'Podgląd faktury prosto z zamówienia'] },
        { id: 'faktury/wysylka', title: 'Faktura u klienta', text: 'Po wystawieniu Fakturownia może wysłać fakturę na adres e-mail z zamówienia. Wysyłkę włączasz w ustawieniach.', points: ['Wysyłka e-mailem z Fakturowni', 'Adres kupującego z zamówienia', 'Waluta faktury zgodna z zamówieniem'] },
      ],
    },
    scenario: {
      title: 'Jak sprawdzić fakturę po rabacie?',
      intro: 'Klient kupił dwa zestawy po 120 zł, wykorzystał kod na 30 zł i zapłacił 15 zł za dostawę. Porównaj kwoty brutto z zamówienia z dokumentem w Fakturowni.',
      rows: [
        ['Towar', '2 × 120 zł daje 240 zł przed obniżką.'],
        ['Rabat', 'Po odjęciu 30 zł wartość produktów wynosi 210 zł.'],
        ['Razem z dostawą', '210 zł za produkty i 15 zł za wysyłkę daje 225 zł brutto. Tę kwotę porównaj z płatnością.'],
      ],
      related: 'koszyk-i-platnosci',
    },
    links: [['Instrukcja połączenia Fakturowni','/integracje/fakturownia'],['Sprawdź dostępność w planach','/cennik#porownanie']],
    answers: [
      ['Czy potrzebuję osobnego konta?', 'Tak. To połączenie wymaga konta w Fakturowni, uprawnień do integracji i odpowiedniego planu Sklepoo.'],
      ['Czy mogę zatwierdzać dokumenty ręcznie?', 'Tak. W ustawieniach połączenia wybierz ręczne wystawianie. To wygodny sposób na sprawdzenie danych pierwszych zamówień.'],
      ['Kto wysyła dokument do klienta?', 'Przy włączonej wysyłce e-mailem dokument wysyła Fakturownia. Sprawdź adres kupującego i ustawienia wysyłki przed uruchomieniem automatyzacji.'],
      ['Co zrobić, jeśli klient nie otrzymał faktury?', 'Najpierw odszukaj dokument w Fakturowni. Porównaj adres e-mail z zamówieniem i sprawdź ustawienia wysyłki. Jeżeli dokument istnieje, prześlij go ponownie bez wystawiania drugiej faktury.'],
      ['Jak uniknąć dwóch faktur za jedno zamówienie?', 'Ustal, kto wystawia dokumenty i w którym momencie. Przy przejściu na automatyczne wystawianie oznacz ostatnie ręcznie obsłużone zamówienie i sprawdź pierwsze dokumenty po zmianie.'],
    ],
  },
  {
    slug: 'sprzedaz-mobilna', label: 'Sprzedaż mobilna',
    seoTitle: 'Sprzedaż mobilna w sklepie internetowym',
    headline: 'Wygodne zakupy na telefonie',
    summary: 'Sprawdź drogę klienta od linku w telefonie przez wybór wariantu aż do płatności. Zacznij od mobilnego podglądu szablonu.',
    workflow: 'Trzy próby na własnym telefonie',
    examples: [
      ['Otwórz menu jedną ręką', 'W galerii wybierz podgląd sklepu i otwórz go na telefonie. Spróbuj dotrzeć do jednej kategorii bez korzystania z wyszukiwarki.'],
      ['Sprawdź wybór wariantu', 'Dodaj do oferty kilka opcji. Na telefonie wybierz kolor, zmień rozmiar i sprawdź, czy w koszyku widnieje właściwa kombinacja.'],
      ['Przejdź do płatności', 'Wypróbuj zakup gościnny i wybierz punkt odbioru. Sprawdź metody płatności obsługiwane przez urządzenie i operatora. Zatrzymaj się przed zatwierdzeniem zakupu.'],
    ],
    scenario: {
      title: 'Od relacji w social mediach do zakupu',
      intro: 'Klient otwiera link z relacji o konkretnych butach. Przechodzi do sklepu w przeglądarce wbudowanej w aplikację. Przetestuj taką samą ścieżkę na własnym telefonie.',
      rows: [
        ['Wejście z relacji', 'Link powinien prowadzić do pokazanego modelu. Sprawdź, czy na ekranie widać cenę i sposób wyboru rozmiaru.'],
        ['Wybór rozmiaru', 'Wybierz rozmiar 39 i dodaj buty do koszyka. Sprawdź, czy numer pojawił się obok właściwego koloru.'],
        ['Powrót do sklepu', 'Przy zakupie próbnym przejdź do aplikacji banku i wróć. Sprawdź status zamówienia przed ponowieniem płatności.'],
      ],
      related: 'koszyk-i-platnosci',
    },
    links: [['Otwórz galerię sklepów','/szablony'],['Porównaj operatorów','/funkcje/operatorzy-platnosci']],
    answers: [
      ['Czy klienci muszą instalować aplikację?', 'Sklep działa w przeglądarce telefonu. Do zakupów wystarczy otworzyć jego adres.'],
      ['Jak przygotować zdjęcia?', 'Na pierwszym zdjęciu pokaż cały produkt. Dodaj zbliżenie faktury lub detalu i sprawdź, jak szablon kadruje miniatury na liście.'],
      ['Czy każdy zobaczy te same portfele cyfrowe?', 'To zależy od urządzenia, przeglądarki i metod aktywnych u operatora płatności. Sprawdź sklep na różnych telefonach.'],
      ['Dlaczego sklep działa inaczej po wejściu z Instagrama?', 'Aplikacja może otworzyć link we własnej przeglądarce. Porównaj ten sam adres w Safari lub Chrome. Przy zgłoszeniu podaj model telefonu, wersję aplikacji i krok, na którym pojawia się różnica.'],
      ['Jak sprawdzić formularz dostawy na małym ekranie?', 'Wpisz długą nazwę ulicy i numer lokalu przy otwartej klawiaturze. Pozostaw jedno wymagane pole puste i upewnij się, że komunikat wyjaśnia, co trzeba poprawić.'],
    ],
  },
  {
    slug: 'koszyk-i-platnosci', label: 'Koszyk i płatności',
    seoTitle: 'Koszyk w sklepie internetowym, dostawa i płatności',
    headline: 'Koszyk i płatności bez niespodzianek',
    summary: 'Ustal warunki zamówienia. Daj klientom wybór dostawy i płatności, a w podsumowaniu pokaż cenę produktów, rabat i opłaty.',
    workflow: 'Co wpływa na kwotę do zapłaty?',
    examples: [
      ['Ustal zasady koszyka', 'Włącz pole kodu rabatowego lub ustaw minimalną wartość zamówienia. Do minimum liczy się wartość produktów po rabatach, bez kosztu dostawy.'],
      ['Dodaj sposoby dostawy', 'Wybierz metody dostępne za darmo po przekroczeniu progu. Sprawdź koszyk tuż poniżej i dokładnie na granicy progu.'],
      ['Wybierz płatności', 'Podłącz operatora lub podaj dane do przelewu. Jeśli oferujesz pobranie, sprawdź jego koszt oraz zgodność z wybranymi metodami dostawy.'],
    ],
    reports: {
      title: 'Od koszyka do opłaconego zamówienia',
      intro: 'Zasady koszyka, pola formularza i sposoby płatności ustawiasz w panelu. Klient widzi je w koszyku i przy składaniu zamówienia.',
      items: [
        { id: 'koszyk/zasady', title: 'Zasady koszyka', text: 'Ustal minimalną wartość zamówienia i limit sztuk jednego produktu. Pole kodu rabatowego włączysz albo ukryjesz jednym przełącznikiem.', points: ['Minimum liczone od produktów po rabatach, bez dostawy', 'Limit sztuk jednego produktu w zamówieniu', 'Do trzech podpowiedzi produktów w koszyku, także do progu darmowej dostawy'] },
        { id: 'koszyk/formularz', title: 'Formularz zamówienia', text: 'Decydujesz, o co pytasz klienta. Każde pole możesz dopasować do tego, co sprzedajesz.', points: ['Telefon wymagany, opcjonalny albo ukryty', 'Dane do faktury: firma i NIP', 'Uwagi do zamówienia i zgoda na newsletter'] },
        { id: 'koszyk/prezent', title: 'Zakup na prezent', text: 'Klient zaznacza pakowanie na prezent i dopisuje liścik. Każdą z tych opcji oferujesz za darmo albo za opłatą.', points: ['Pakowanie na prezent z własną ceną', 'Liścik do prezentu', 'Karta podarunkowa jako częściowa lub pełna zapłata'] },
        { id: 'koszyk/platnosci', title: 'Sposoby płatności', text: 'Płatności online działają przez podłączonego operatora. Obok możesz przyjmować przelew tradycyjny i pobranie.', points: ['Płatności online przez Stripe, Przelewy24, PayU albo Tpay', 'Przelew z terminem, po którym nieopłacone zamówienie się anuluje', 'Pobranie z opłatą doliczaną do zamówienia'] },
        { id: 'koszyk/porzucone', title: 'Porzucone koszyki', text: 'Sklep może przypomnieć o produktach zostawionych w koszyku. Wiadomość trafia tylko do osób, które zgodziły się na informacje handlowe.', points: ['Jedno przypomnienie na koszyk, po wybranym czasie', 'Lista produktów i przycisk powrotu do koszyka', 'Liczba przypomnień i zamówień z 30 dni'] },
        { id: 'koszyk/przerwa', title: 'Przerwa i weryfikacja wieku', text: 'Na urlop wstrzymasz przyjmowanie zamówień z komunikatem dla klientów. Sklep z towarem dla dorosłych zapyta o wiek.', points: ['Przerwa w zamówieniach z opisem i datą wznowienia', 'Pytanie o ukończone 18 lat przy pierwszym wejściu', 'Oświadczenie o wieku zapisane w historii zamówienia'] },
      ],
    },
    scenario: {
      title: 'Skąd bierze się kwota do zapłaty?',
      intro: 'Kupujący wrzuca do koszyka lampę za 180 zł i żarówkę za 20 zł. Ma kod na 10% zniżki wyłącznie na lampę. Zobacz, jak zmienia się suma przy wyborze dostawy.',
      rows: [
        ['Po wpisaniu kodu', 'Rabat wynosi 18 zł. Lampa kosztuje 162 zł, a żarówka nadal 20 zł.'],
        ['Odbiór osobisty', 'Przy bezpłatnym odbiorze klient płaci 182 zł.'],
        ['Przesyłka kurierska', 'Po doliczeniu 16 zł za kuriera klient płaci 198 zł. Sprawdź tę samą kwotę na stronie płatności.'],
      ],
      related: 'operatorzy-platnosci',
    },
    links: [['Ustaw przelew i pobranie','/pomoc/zamowienia/platnosci'],['Rozwiąż problem z kasą','/pomoc/zamowienia/blokada-kasy']],
    answers: [
      ['Jak sprawdzić, skąd biorą się porzucone koszyki?', 'Porzucony koszyk oznacza, że klient dodał produkty, ale nie zakończył zakupu. Sprawdź na telefonie, kiedy widać pełny koszt dostawy, czy można kupić bez konta i co dzieje się po powrocie z banku. Aby ustalić, na którym kroku odpada najwięcej osób, porównaj zdarzenia w swoim narzędziu analitycznym.'],
      ['Gdzie klient wpisze kod?', 'Włącz opcję Kody rabatowe w ustawieniach koszyka. Pole pojawi się w koszyku i przy składaniu zamówienia.'],
      ['Czy można na chwilę zatrzymać sprzedaż?', 'Tak. Włącz przerwę w zamówieniach, opisz powód i wpisz dzień wznowienia. Wcześniejsze zakupy nadal wymagają obsługi.'],
      ['Jak sprawdzić przelew tradycyjny?', 'Porównaj kwotę, tytuł i wpływ na rachunek przed oznaczeniem zamówienia jako opłaconego.'],
      ['Co sprawdzić, gdy kwota u operatora jest inna niż w koszyku?', 'Porównaj numer zamówienia, walutę, rabat i koszt dostawy z ostatnim podsumowaniem. Jeśli kwoty nadal się różnią, wstrzymaj kolejną próbę i wyjaśnij różnicę z operatorem.'],
      ['Dlaczego klient nie może przejść do płatności?', 'Przejdź ścieżkę z tym samym wariantem i metodą dostawy. Sprawdź dostępność produktu, wymagane pola, wybór punktu odbioru i aktywne sposoby płatności.'],
    ],
  },
  {
    slug: 'operatorzy-platnosci', label: 'Operatorzy płatności',
    seoTitle: 'Jak wybrać operatora płatności do sklepu internetowego?',
    headline: 'Operatorzy płatności online dla sklepu',
    summary: 'Porównaj sposoby podłączenia Przelewy24, PayU, Tpay i Stripe. Każdy operator ma własne zasady aktywacji, opłaty i terminy wypłat.',
    workflow: 'Jak podłączyć płatności online?',
    examples: [
      ['Porównaj dostępne metody', 'Sprawdź w umowie z operatorem dostępność BLIKA, kart, szybkich przelewów i portfeli. Porównaj także prowizje za transakcje oraz koszty zwrotów.'],
      ['Połącz konto', 'Wybierz instrukcję swojego operatora. Przykładowo w Przelewy24 sprawdzisz identyfikator sprzedawcy, punktu płatności oraz klucze CRC i API.'],
      ['Zweryfikuj rozliczenie', 'Przy testach odróżnij środowisko próbne od produkcyjnego. Sprawdź zgodność kwoty i statusu w obu panelach przed realizacją zamówienia.'],
    ],
    reports: {
      title: 'Płatności online od podłączenia do zwrotu',
      intro: 'Sklep ma jednego operatora płatności online. Pieniądze trafiają prosto na Twoje konto u operatora, Sklepoo ich nie przechowuje.',
      items: [
        { id: 'operatorzy/wybor', title: 'Jeden operator na sklep', text: 'Wybierasz Stripe, Przelewy24, PayU albo Tpay. Wybór innego operatora zastępuje poprzedniego, więc klient nie trafi na dwie różne bramki.', points: ['Cztery operatorzy do wyboru', 'Wypłaty według umowy z operatorem', 'Włączanie i wyłączanie płatności online w panelu'] },
        { id: 'operatorzy/stripe', title: 'Stripe bez przepisywania kluczy', text: 'Konto Stripe zakładasz w jego kreatorze, uruchamianym z panelu. Gdy Stripe zweryfikuje dane, włączasz płatności w sklepie.', points: ['Kreator Stripe z danymi firmy i rachunkiem do wypłat', 'Status weryfikacji konta w panelu', 'Karty, BLIK, Przelewy24, Apple Pay i Google Pay'] },
        { id: 'operatorzy/klucze', title: 'Przelewy24, PayU i Tpay', text: 'Wpisujesz dane ze swojego konta u operatora. Po zapisaniu panel nie pokazuje ich ponownie, tylko informację, które pola są uzupełnione.', points: ['Klucze tylko do zapisu', 'Przycisk „Sprawdź połączenie” przed włączeniem', 'Zmiana zapisanych danych w dowolnej chwili'] },
        { id: 'operatorzy/test', title: 'Tryb testowy', text: 'Przed startem przejdź zakup w środowisku testowym operatora. Płatności testowe nie są prawdziwe, a panel oznacza ten tryb.', points: ['Przełącznik trybu testowego (sandbox)', 'Oznaczenie „Tryb testowy” w ustawieniach', 'Wyłączenie trybu testowego przed startem sprzedaży'] },
        { id: 'operatorzy/statusy', title: 'Potwierdzenie płatności', text: 'Zamówienie zmienia status po powiadomieniu od operatora. Sklep przyjmuje tylko powiadomienia podpisane Twoimi danymi.', points: ['Kwota i waluta muszą zgadzać się z zamówieniem', 'Automatyczne sprawdzanie niedokończonych płatności', 'Płatność za anulowane zamówienie oznaczona do zwrotu'] },
        { id: 'operatorzy/zwroty', title: 'Zwroty z panelu', text: 'Zwrot płatności online zlecasz w zamówieniu, w całości albo w częściach. Panel pokazuje, ile pieniędzy można jeszcze zwrócić.', points: ['Zwroty częściowe, które się sumują', 'Nigdy więcej, niż klient zapłacił', 'Dziś dostępne dla płatności przez Stripe'] },
      ],
    },
    scenario: {
      title: 'Która oferta płatności kosztuje mniej?',
      intro: 'Porównaj dwie przykładowe oferty dla 100 transakcji po 80 zł. To symulacja bez abonamentu i opłat za zwroty. Do własnego porównania użyj stawek z umowy.',
      rows: [
        ['Oferta A', 'Przy prowizji 1,5% od 8 000 zł obrotu zapłacisz 120 zł.'],
        ['Oferta B', 'Przy prowizji 1% oraz 0,50 zł od każdej transakcji zapłacisz 80 zł i 50 zł, czyli 130 zł.'],
        ['Punkt równowagi', 'Przy koszyku za 100 zł obie opłaty wyniosą 1,50 zł. Powyżej tej kwoty korzystniejsza będzie oferta B.'],
      ],
      related: 'faktury',
    },
    links: [['Zestawienie płatności','/integracje#platnosci'],['Sprawdź status transakcji','/pomoc/zamowienia/status-platnosci']],
    answers: [
      ['Jakie płatności do sklepu internetowego wybrać na start?', 'Sprawdź, czy umowa obejmuje BLIK, karty i szybkie przelewy. Przy sprzedaży na telefonie porównaj też dostępność portfeli cyfrowych. Przed uruchomieniem sprawdź każdą metodę na urządzeniu, z którego korzystają klienci.'],
      ['Gdzie znajdę dane do połączenia?', 'Wybierz operatora na tej stronie. Instrukcja pokazuje, gdzie w jego panelu znaleźć wymagane dane i jak wprowadzić je do Sklepoo.'],
      ['Kto przekazuje pieniądze na moje konto?', 'Rozliczenie i harmonogram wypłat zależą od operatora, z którym zawierasz umowę. Sprawdź je bezpośrednio u niego.'],
      ['Czy przesyłać klucze obsłudze sklepu?', 'Nie. Wpisz je wyłącznie w odpowiednim formularzu integracji. Do diagnozy wystarczą opis kroku i komunikat błędu bez sekretów.'],
      ['Co poza prowizją warto porównać?', 'Sprawdź koszt aktywacji, abonament, warunki zwrotów, obsługiwane waluty i terminy wypłat. Dla małych koszyków szczególne znaczenie ma stała opłata za każdą transakcję.'],
      ['Płatność jest w banku, ale zamówienie czeka. Co sprawdzić?', 'Odszukaj transakcję u operatora po identyfikatorze i kwocie. Sprawdź, czy ma status zakończonej. Jeśli tak, a status zamówienia się nie zmienia, przekaż obsłudze oba identyfikatory i godzinę transakcji.'],
    ],
  },
  {
    slug: 'wyniki-sprzedazy', label: 'Wyniki sprzedaży',
    seoTitle: 'Średnia wartość koszyka i analiza sprzedaży sklepu',
    headline: 'Statystyki sprzedaży sklepu',
    summary: 'Sprzedaż, produkty, klienci, marketing, realizacja zamówień i ruch w sklepie w sześciu raportach. Porównuj okresy, sprawdzaj efekty promocji i decyduj na podstawie danych z własnego sklepu.',
    workflow: 'Jak ocenić wynik promocji',
    examples: [
      ['Porównaj dwa okresy', 'Zestaw tydzień promocji z poprzednim. Raport pokaże, czy przychód wzrósł dzięki większej liczbie zamówień, czy wyższym koszykom.'],
      ['Uwzględnij anulacje i zwroty', 'Sama suma sprzedaży nie mówi wszystkiego. Sprawdź anulowane zamówienia i zwrócone sztuki, zanim ocenisz skuteczność akcji.'],
      ['Sprawdź marżę', 'W raporcie produktów zobaczysz zysk i marżę. Rabat, który podniósł sprzedaż, nie zawsze podnosi zysk.'],
    ],
    calculator: 'average',
    reports: {
      title: 'Sześć raportów, które odpowiadają na konkretne pytania',
      intro: 'Statystyki znajdziesz w panelu sklepu. Każdy raport liczy dane z Twoich zamówień, produktów i odwiedzin, bez dodatkowych narzędzi.',
      items: [
        { id: 'raporty/sprzedaz', title: 'Sprzedaż', text: 'Ile sprzedajesz i skąd pochodzą zamówienia. Wykres pokazuje wybrany okres na tle poprzedniego, a raport wskazuje dzień z największą liczbą zamówień.',
          points: ['Wartość i liczba zamówień, średnia wartość zamówienia, sprzedane sztuki, kupujący', 'Sprzedaż według kategorii i marek', 'Metody płatności, sposoby dostawy i źródło zamówień', 'Anulowane zamówienia pokazane osobno, poza sprzedażą'] },
        { id: 'raporty/produkty', title: 'Produkty', text: 'Które produkty zarabiają, a które tylko zajmują miejsce w magazynie. Na podstawie tempa sprzedaży raport podpowiada, kiedy skończy się zapas.',
          points: ['Przychód, zysk i marża, gdy podasz koszt zakupu', 'Sprzedane i zwrócone sztuki, odsetek zwrotów', 'Produkty bez sprzedaży w wybranym okresie', 'Wartość zapasu oraz liczba dni, na które wystarczy towaru'] },
        { id: 'raporty/klienci', title: 'Klienci', text: 'Kto kupuje pierwszy raz, a kto wraca. Zobaczysz, ile zarabiasz na stałych klientach i po jakim czasie składają kolejne zamówienie.',
          points: ['Nowi i powracający klienci oraz przychód od każdej grupy', 'Odsetek kupujących ponownie i czas do drugiego zakupu', 'Wartość klienta i lista najlepszych kupujących', 'Kraje i miasta z adresów dostawy'] },
        { id: 'raporty/marketing', title: 'Marketing', text: 'Czy rabaty i e-maile przynoszą zamówienia. Każdy kod, promocja czasowa i kampania ma własny wiersz z przychodem.',
          points: ['Zamówienia z kodem rabatowym i suma udzielonych rabatów', 'Wyniki promocji czasowych', 'Kampanie e-mail: odbiorcy, kliknięcia i przychód', 'Odzyskane koszyki oraz zapisy i wypisy z newslettera'] },
        { id: 'raporty/realizacja', title: 'Realizacja', text: 'Jak szybko wysyłasz paczki i ile zamówień czeka. Najstarsze zamówienia są na górze listy, więc od razu wiesz, co spakować najpierw.',
          points: ['Czas do wysyłki i odsetek zamówień wysłanych na czas', 'Zamówienia czekające na wysyłkę i anulowane', 'Zwroty, reklamacje i czas decyzji o zwrocie', 'Nowe opinie i średnia ocena produktów'] },
        { id: 'raporty/ruch', title: 'Ruch i konwersja', text: 'Ile osób odwiedza sklep i na którym etapie rezygnuje z zakupu. Odwiedziny liczymy bez robotów wyszukiwarek i bez Twojego podglądu sklepu.',
          points: ['Ścieżka zakupu: wizyta, produkt, koszyk, zamówienie', 'Źródła wizyt, strony wejścia i kampanie z oznaczeniem UTM', 'Produkty często oglądane, ale rzadko kupowane', 'Frazy z wyszukiwarki sklepu, także te bez wyników'] },
      ],
    },
    tools: {
      title: 'Wspólne dla wszystkich raportów',
      intro: 'Te same ustawienia działają w każdej zakładce Statystyk, więc łatwo zestawić ze sobą różne raporty.',
      items: [
        ['Dowolny okres', 'Dziś, ostatnie 7, 30 lub 90 dni, bieżący i poprzedni miesiąc, rok albo własny zakres dat.'],
        ['Porównanie', 'Z poprzednim okresem tej samej długości albo z tym samym okresem rok wcześniej.'],
        ['Jak liczymy?', 'Przy każdym raporcie wyjaśnienie, które zamówienia i zdarzenia biorą udział w obliczeniach.'],
        ['Eksport do CSV', 'Pobierz dane raportu i przelicz je w arkuszu albo prześlij księgowej.'],
      ],
    },
    scenario: {
      title: 'Ten sam przychód, inna sprzedaż',
      intro: 'Sklep zarobił po 6 000 zł w dwa kolejne weekendy. Dopiero liczba zamówień i średni koszyk pokazują, co się zmieniło.',
      rows: [
        ['Weekend bez promocji', '30 zamówień, średni koszyk 200 zł, przychód 6 000 zł.'],
        ['Weekend z promocją', '40 zamówień, średni koszyk 150 zł, przychód 6 000 zł. Średni koszyk niższy o 25%.'],
        ['Wniosek', 'Promocja przyciągnęła więcej kupujących, ale przy tym samym przychodzie to 10 paczek więcej do spakowania i wysłania.'],
      ],
      related: 'rabaty-i-promocje',
    },
    links: [['Stany magazynowe','/pomoc/produkty/magazyn'],['Zaplanuj kolejną promocję','/pomoc/marketing/promocja']],
    answers: [
      ['Jak obliczyć średnią wartość koszyka?', 'Podziel sumę wartości wybranych zamówień przez ich liczbę. Do obu liczb zastosuj ten sam okres i te same filtry.'],
      ['Czy wyższa sprzedaż oznacza większy zysk?', 'Do oceny rentowności uwzględnij koszty towaru, reklam, płatności, wysyłki i zwrotów. Sama wartość zamówień nie pokazuje marży.'],
      ['Dlaczego warto porównać liczbę zamówień?', 'Dwa duże zakupy mogą podnieść średnią. Sprawdź, czy kampania przyciągnęła więcej kupujących i czy wzrost utrzymał się po jej zakończeniu.'],
      ['Jak porównać dwa okresy o różnej długości?', 'Podziel sprzedaż w każdym okresie przez liczbę dni. Dodatkowo porównaj te same dni tygodnia, szczególnie gdy większość zakupów przypada na weekend.'],
      ['Jak sprawdzić, czy jeden duży zakup zawyża średnią?', 'Odejmij wartość największego zamówienia od sumy i zmniejsz liczbę zamówień o jeden. Jeśli pozostały zakupy, ponownie policz średnią i porównaj ją z pierwotną.'],
    ],
  },
  {
    slug: 'newsletter', label: 'Newsletter',
    seoTitle: 'Newsletter w sklepie internetowym i kampanie e-mail',
    headline: 'Newsletter i kampanie e-mail',
    summary: 'Buduj listę subskrybentów z potwierdzonym zapisem i wysyłaj kampanie prosto z panelu. Po każdej wysyłce sprawdzisz kliknięcia i przychód.',
    workflow: 'Od zapisu do pierwszej kampanii',
    examples: [
      ['Dodaj formularz zapisu', 'Włącz sekcję newslettera w edytorze wyglądu i napisz w jednym zdaniu, co subskrybent będzie dostawać. Zapis potwierdza się linkiem z e-maila.'],
      ['Przygotuj kampanię', 'Wybierz odbiorców, wpisz temat i treść, dodaj zdjęcie oraz jeden przycisk do kolekcji lub promocji. Wyślij test na własny adres.'],
      ['Wyślij i sprawdź wyniki', 'Wyślij od razu albo zaplanuj termin. Po wysyłce zobaczysz kliknięcia i przychód z zamówień złożonych po kampanii.'],
    ],
    reports: {
      title: 'Wszystko, czego potrzebujesz do e-mail marketingu',
      intro: 'Lista subskrybentów, kampanie i wiadomości automatyczne działają w panelu sklepu. Nie musisz łączyć zewnętrznego programu do mailingu.',
      items: [
        { id: 'newsletter/zapis', title: 'Zapis z potwierdzeniem', text: 'Formularz zapisu dodasz jako sekcję w edytorze wyglądu, w stylu swojego szablonu. Zapis liczy się dopiero po kliknięciu linku z e-maila.',
          points: ['Sekcja newslettera w edytorze wyglądu sklepu', 'Potwierdzenie zapisu linkiem z wiadomości (double opt-in)', 'Status i data potwierdzenia przy każdym adresie', 'Eksport potwierdzonych adresów do CSV'] },
        { id: 'newsletter/kampania', title: 'Kampania w kilka minut', text: 'Zacznij od pustej wiadomości albo gotowego wzoru i uzupełnij własny tekst. Podgląd pokazuje wiadomość na komputerze, na telefonie i na liście w skrzynce.',
          points: ['Wzory: Nowości, Promocja i Poradnik', 'Zdjęcie główne, nagłówek, tekst z pogrubieniem i linkami', 'Produkty ze sklepu wstawione do treści', 'Przycisk do strony głównej, wszystkich produktów, promocji, kategorii lub własnego adresu'] },
        { id: 'newsletter/odbiorcy', title: 'Właściwi odbiorcy', text: 'Nie każda wiadomość jest dla wszystkich. Wybierz grupę, a panel pokaże, ile osób dostanie kampanię.',
          points: ['Wszyscy subskrybenci', 'Klienci, którzy złożyli co najmniej jedno zamówienie', 'Zapisani, którzy jeszcze nic nie kupili', 'Osoby, które kupiły produkt z wybranej kategorii'] },
        { id: 'newsletter/wysylka', title: 'Test i zaplanowana wysyłka', text: 'Zanim wyślesz kampanię, sprawdź ją we własnej skrzynce. Wysyłka idzie partiami w tle, więc możesz zamknąć stronę.',
          points: ['Test na wybrane adresy', 'Wysyłka od razu albo w wybranym dniu i godzinie', 'Zaplanowaną kampanię cofniesz do szkicu', 'Duplikowanie gotowej kampanii'] },
        { id: 'newsletter/wyniki', title: 'Wyniki każdej kampanii', text: 'Po wysyłce widzisz, kto kliknął i ile zamówień przyniosła wiadomość. Zamówienia łączymy z subskrybentem po adresie e-mail, anulowanych nie liczymy.',
          points: ['Wysłane wiadomości i te, które nie dotarły do serwera poczty', 'Kliknięcia, także według linku', 'Zamówienia i ich wartość po kampanii', 'Linki ze znacznikami UTM do własnej analityki'] },
        { id: 'newsletter/automaty', title: 'Wiadomości, które wysyłają się same', text: 'Ustawiasz je raz, a sklep wysyła je w odpowiednim momencie. Trafiają tylko do osób, które zgodziły się na informacje handlowe.',
          points: ['Powitanie z osobistym kodem na pierwsze zakupy i przypomnieniem przed jego wygaśnięciem', 'Zaproszenie do powrotu dla klientów, którzy przestali zamawiać', 'Przypomnienie o porzuconym koszyku z listą produktów', 'Wypis jednym kliknięciem w każdej wiadomości'] },
      ],
    },
    scenario: {
      title: 'Jak napisać wiadomość o powrocie kolekcji?',
      intro: 'Pracownia ceramiki znów ma w sprzedaży błękitne kubki. Odbiorcy znają produkt, więc już w pierwszym zdaniu dostają to, co najważniejsze: dostępność i termin wysyłki.',
      rows: [
        ['Temat wiadomości', 'Błękitne kubki wróciły do pracowni'],
        ['Treść', 'Właśnie wyjęliśmy z pieca kolejną partię. Kubki w dwóch rozmiarach, 250 i 350 ml, znów są dostępne. Zamówienia złożone do czwartku wyślemy w piątek.'],
        ['Przycisk', 'Zobacz oba rozmiary'],
      ],
      related: 'rabaty-i-promocje',
    },
    links: [['Sprawdź zapisy','/pomoc/marketing/newsletter'],['Zaplanuj kampanię','/pomoc/marketing/kampania']],
    answers: [
      ['Co to jest newsletter w sklepie internetowym?', 'To wiadomości e-mail wysyłane do osób, które zapisały się na listę. Mogą zapowiadać kolekcję, dostawę lub promocję. Sam zakup i otrzymanie potwierdzenia zamówienia nie oznaczają zapisu na newsletter.'],
      ['Co oznacza potwierdzony zapis?', 'Odbiorca otworzył link potwierdzający w wiadomości po zapisie. W panelu można sprawdzić status oraz datę potwierdzenia.'],
      ['Czy mogę przygotować wysyłkę wcześniej?', 'Tak. Wybierz termin wysyłki, sprawdź temat i odbiorców, a potem zatwierdź harmonogram. Przed wysyłką możesz cofnąć kampanię do szkicu.'],
      ['Jak pobrać listę subskrybentów?', 'W sekcji Newsletter wybierz Eksport potwierdzonych (CSV). Chroń plik przed dostępem nieuprawnionych osób i respektuj wypisanie z listy.'],
      ['Co sprawdzić przed wysyłką newslettera?', 'Otwórz wiadomość na telefonie. Sprawdź nazwę nadawcy, temat oraz linki do produktów i rezygnacji z subskrypcji. Upewnij się, że wskazane warianty są nadal dostępne.'],
      ['Co zrobić, jeśli nie dociera wiadomość potwierdzająca?', 'Sprawdź pisownię adresu oraz foldery spam i oferty. Powtórz próbę na własnej skrzynce. Jeśli problem się powtarza, zgłoś godzinę zapisu i domenę poczty do obsługi.'],
    ],
  },
  {
    slug: 'rabaty-i-promocje', label: 'Rabaty i promocje',
    seoTitle: 'Kody rabatowe i promocje w sklepie internetowym',
    headline: 'Kody rabatowe i promocje w sklepie',
    summary: 'Obniż cenę wybranej kolekcji na kilka dni albo daj nowym klientom kod do koszyka. Ustal warunki i sprawdź, ile zapłaci kupujący.',
    workflow: 'Dwie oferty, dwa sposoby naliczania',
    examples: [
      ['Zaplanuj obniżkę', 'W Promocjach czasowych wybierz produkty lub kategorię, wartość obniżki oraz daty. Sprawdź też podkategorie, które wejdą do promocji.'],
      ['Utwórz kod START10', 'W Rabatach i kodach wybierz kod rabatowy. Wpisz START10, ustaw 10% oraz minimalną wartość zakupu. Sprawdź czas obowiązywania.'],
      ['Przetestuj koszyk', 'Sprawdź widoczność pola na kod. Porównaj koszyk spełniający warunki i taki, w którym do progu brakuje złotówki.'],
    ],
    calculator: 'discount',
    reports: {
      title: 'Promocje, rabaty, karty i punkty w jednym miejscu',
      intro: 'Każde narzędzie znajdziesz w panelu w zakładce Promocje. Ceny i rabaty w sklepie zmieniają się same, zgodnie z ustawionymi terminami.',
      items: [
        { id: 'promocje/czasowe', title: 'Promocje czasowe', text: 'Obniżka na wybrane produkty albo całe kategorie od dnia do dnia. Ceny zmieniają się co do sekundy, bez ręcznego przełączania.',
          points: ['Rabat procentowy lub kwotowy, szybki wybór końca: do końca dnia, do niedzieli, tydzień', 'Kategoria obejmuje też swoje podkategorie', 'Najniższa cena z 30 dni przed promocją pokazana pod ceną (Omnibus)', 'Gdy działa kilka promocji, liczy się najniższa cena, rabaty się nie sumują'] },
        { id: 'promocje/rabaty', title: 'Cztery rodzaje rabatów', text: 'Rabat działa jako kod wpisywany w koszyku albo nalicza się sam, gdy koszyk spełnia warunki. Klient widzi jego nazwę w koszyku i przy kasie.',
          points: ['Obniżka wybranych produktów lub kategorii', 'Obniżka całego zamówienia', 'Kup X, otrzymaj Y: produkt za darmo lub taniej', 'Darmowa wysyłka, także tylko dla tańszych metod dostawy'] },
        { id: 'promocje/warunki', title: 'Warunki pod kontrolą', text: 'Ustal, kiedy rabat działa i ile razy można z niego skorzystać. Wyłączony albo wygasły rabat przestaje działać w sklepie.',
          points: ['Minimalna kwota zakupu albo minimalna liczba produktów', 'Łączny limit użyć i jedno użycie na klienta', 'Data rozpoczęcia i zakończenia', 'Łączenie z promocjami czasowymi albo tylko na produkty bez przeceny'] },
        { id: 'promocje/okazje', title: 'Kalendarz okazji i grafiki', text: 'Black Week, Dzień Matki, Mikołajki i inne okazje z gotowym terminem. Do każdej promocji panel przygotuje grafikę do mediów społecznościowych i newslettera.',
          points: ['Ponad 20 okazji w roku z podpowiedzią terminu', 'Grafika promocji w formatach 1200 × 628 i 1080 × 1080', 'Baner z odliczaniem w kolorach szablonu sklepu', 'Premiery: zapowiedź kolekcji z licznikiem do startu sprzedaży'] },
        { id: 'promocje/karty', title: 'Karty podarunkowe', text: 'Sprzedawaj karty jako produkt w sklepie albo wydawaj je w panelu, np. dla stałego klienta. Klient płaci kartą w kasie, a saldo zmniejsza się automatycznie.',
          points: ['Wartość od 1 zł do 20 000 zł, z datą ważności lub bez niej', 'Wysyłka kodu e-mailem z imieniem odbiorcy i wiadomością', 'Historia użyć i korekta salda, np. po zwrocie', 'Zwrot środków na kartę przy anulowaniu zamówienia'] },
        { id: 'promocje/lojalnosc', title: 'Program lojalnościowy', text: 'Klient zbiera punkty za zakupy i wymienia je na rabat przy kolejnym zamówieniu. Zakupy w sklepie stacjonarnym mogą trafiać na to samo konto.',
          points: ['Liczba punktów za 1 zł i wartość nagrody', 'Punkty dostępne od razu lub po czasie na zwrot', 'Karta z kodem QR na koncie klienta i zakupy przy kasie', 'Historia punktów i ręczna korekta z powodem widocznym dla klienta'] },
      ],
    },
    tools: {
      title: 'Więcej sposobów na zachętę do zakupu',
      intro: 'Te funkcje działają razem z promocjami i pomagają domknąć sprzedaż.',
      items: [
        ['Pasek darmowej dostawy', 'Klient widzi w koszyku, ile brakuje mu do darmowej wysyłki.'],
        ['Porzucone koszyki', 'Przypomnienie e-mailem z listą produktów i przyciskiem powrotu do koszyka.'],
        ['Kod na pierwsze zakupy', 'Osobisty kod w wiadomości powitalnej po zapisie na newsletter.'],
        ['Wyniki promocji', 'W Statystykach zobaczysz zamówienia z kodem, udzielone rabaty i sprzedaż w czasie promocji.'],
      ],
    },
    scenario: {
      title: 'Rabat kwotowy czy procentowy?',
      intro: 'Porównaj dwa osobne kody na te same produkty. Pierwszy obniża cenę o 20 zł, drugi o 10%. W przykładzie każdy koszyk spełnia warunki promocji, a dostawę liczymy osobno.',
      rows: [
        ['Koszyk za 120 zł', 'Po rabacie kwotowym klient zapłaci 100 zł. Przy zniżce 10% zapłaci 108 zł.'],
        ['Koszyk za 200 zł', 'Oba kody obniżają wartość produktów do 180 zł.'],
        ['Koszyk za 350 zł', 'Kod procentowy daje 35 zł oszczędności. Sprawdź, czy marża pokrywa taką obniżkę.'],
      ],
      related: 'wyniki-sprzedazy',
    },
    links: [['Jak ustawić kod','/pomoc/marketing/kod-rabatowy'],['Jak zaplanować promocję','/pomoc/marketing/promocja']],
    answers: [
      ['Czym różni się kod od obniżki czasowej?', 'Przy promocji czasowej cena zmienia się w wybranym okresie. Kod klient wpisuje w koszyku, a zniżka zależy od spełnienia warunków.'],
      ['Czy mogę zaoferować darmową dostawę?', 'Tak. Możesz przygotować rabat na dostawę lub ustawić stały próg darmowej wysyłki dla wybranych metod.'],
      ['Dlaczego kod nie zmienił kwoty?', 'Sprawdź datę, limit użyć, minimalną wartość i listę objętych produktów. Usuń spacje z początku oraz końca kodu.'],
      ['Jak sprawdzić minimalną wartość zamówienia dla kodu?', 'Przy progu 150 zł przygotuj koszyki za 149,99 zł, 150 zł i 150,01 zł. Powtórz próbę z produktem spoza promocji, żeby sprawdzić, które pozycje wliczają się do progu.'],
      ['Jak opisać warunki kodu w newsletterze?', 'Podaj kod, wysokość rabatu, produkty objęte akcją, minimalną kwotę i dokładny termin zakończenia. Jeżeli obowiązuje limit użyć lub wyłączenie innych promocji, dopisz je przy kodzie.'],
    ],
  },
];
