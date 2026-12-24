type Example = [title: string, text: string, screen: string];
type Link = [title: string, url: string];
type Answer = [question: string, answer: string];

export interface Capability {
  slug: string;
  label: string;
  headline: string;
  summary: string;
  workflow: string;
  examples: [Example, Example, Example];
  links: [Link, Link];
  answers: [Answer, Answer, Answer];
  calculator?: 'delivery' | 'discount' | 'average';
}

export const capabilities: Capability[] = [
  {
    slug: 'zacznij-sprzedawac', label: 'Zacznij sprzedawać',
    headline: 'Twój pierwszy sklep internetowy',
    summary: 'Nadaj sklepowi nazwę, dodaj pierwszy produkt i sprawdź, jak wygląda zakup oczami klienta. Sklep opublikujesz, gdy wszystko będzie gotowe.',
    workflow: 'Od pomysłu do pierwszego zamówienia',
    examples: [
      ['Wybierz nazwę i adres', 'Po rejestracji potwierdź e-mail. W kreatorze wpisz nazwę marki i sprawdź proponowany adres. Możesz zacząć od adresu w domenie platformy.', 'help-welcome'],
      ['Przygotuj pierwszą ofertę', 'Na początek wystarczy jeden produkt. Dodaj zdjęcie, cenę brutto i liczbę dostępnych sztuk. Zapisz szkic, jeśli opis wymaga jeszcze pracy.', 'help-product'],
      ['Sprawdź zakupy przed publikacją', 'Uzupełnij dane firmy i dokumenty sklepu. Włącz płatność oraz dostawę, potem w podglądzie przejdź do podsumowania koszyka. W Przeglądzie wybierz „Opublikuj sklep”.', 'help-shipping'],
    ],
    links: [['Instrukcja uruchomienia sklepu','/pomoc/start/pierwszy-sklep'],['Zobacz szablony','/szablony']],
    answers: [
      ['Czy muszę od razu kupić domenę?', 'Możesz korzystać z adresu platformy. Własną domenę podłączysz później, jeśli funkcja jest aktywna i obejmuje ją wybrany plan.'],
      ['Czy potrzebuję programisty?', 'Szablon, kolory oraz kolejność sekcji ustawisz w edytorze wyglądu. Do dodania produktów i uruchomienia standardowego sklepu wystarczy panel.'],
      ['Jak sprawdzić, czy sklep jest publiczny?', 'Po publikacji otwórz adres sklepu w oknie prywatnym. Sprawdź kategorię, dodaj produkt do koszyka i przejdź do wyboru dostawy.'],
    ],
  },
  {
    slug: 'przenies-sklep', label: 'Przenieś swój biznes',
    headline: 'Przenieś sklep do Sklepo',
    summary: 'Przygotuj nowy sklep, gdy dotychczasowy nadal przyjmuje zamówienia. Zacznij od próbnego importu i zaplanuj moment zmiany domeny.',
    workflow: 'Plan przeprowadzki sklepu',
    examples: [
      ['Zrób kopię katalogu', 'Zachowaj oryginalny eksport i listę adresów produktów. Pobierz szablon CSV w Sklepo. Dopasuj kolumny i sprawdź kilka produktów z różnymi wariantami, zanim wgrasz całość.', 'help-importfile'],
      ['Zachowaj działające linki', 'Zestaw stare ścieżki z nowymi. Jeśli produkt zmienia adres, dodaj przekierowanie 301. Przetestuj zwłaszcza linki z reklam, wyników Google i wiadomości do klientów.', 'help-redirect'],
      ['Przełącz domenę', 'Porównaj stany po ostatnich zamówieniach w starym sklepie. Sprawdź płatność, dostawę i dane firmy. Dopiero wtedy ustaw rekordy DNS według panelu i zweryfikuj HTTPS.', 'help-domains'],
    ],
    links: [['Jak zaimportować CSV','/pomoc/produkty/import-csv'],['Jak ustawić przekierowania','/pomoc/wyglad/przekierowania']],
    answers: [
      ['Co z kontami i historią zamówień?', 'Import klientów jest osobną operacją. Plik produktów nie przenosi haseł ani historii transakcji. Zarchiwizuj dotychczasowe zamówienia i ustal zakres przenosin przed zmianą platformy.'],
      ['Czy import może zmienić istniejące produkty?', 'Tak. SKU lub identyfikator mogą wskazać istniejącą ofertę. Porównaj liczbę aktualizacji i nowych produktów w podsumowaniu przed zatwierdzeniem.'],
      ['Kiedy wyłączyć poprzedni sklep?', 'Po sprawdzeniu nowego adresu, zamówień i rozliczeń. Uwzględnij czas rozchodzenia zmian DNS i zapewnij sobie dostęp do historii sprzedaży oraz zwrotów.'],
    ],
  },
  {
    slug: 'kreator-sklepu', label: 'Kreator sklepu',
    headline: 'Zaprojektuj sklep po swojemu',
    summary: 'Wybierz układ dla swojej kolekcji. Dodaj logo i zdjęcia, ustaw kolory oraz zdecyduj, co klient zobaczy na pierwszym ekranie.',
    workflow: 'Tak powstaje strona główna marki',
    examples: [
      ['Porównaj układy', 'Otwórz wersje demonstracyjne szablonów. Dla małej kolekcji sprawdź układ z dużą fotografią, a przy szerokim katalogu zwróć uwagę na menu kategorii.', 'help-themes'],
      ['Ustaw znak marki', 'Wgraj ikonę sklepu w ustawieniach ogólnych. W edytorze wyglądu dopasuj logo, kolory i zdjęcie otwierające stronę.', 'help-settings'],
      ['Poprowadź do kolekcji', 'Przenieś najważniejszą sekcję wyżej. Ustaw link z banera do kategorii i sprawdź, czy na telefonie widać nazwę kolekcji oraz przycisk.', 'help-categories'],
    ],
    links: [['Przejrzyj galerię szablonów','/szablony'],['Konfiguracja wyglądu','/pomoc/wyglad/szablon']],
    answers: [
      ['Czy mogę zmienić układ po otwarciu sklepu?', 'Tak. Przed zmianą zachowaj zrzut bieżącego wyglądu. Sprawdź układ sekcji i odnośniki po wybraniu nowego szablonu.'],
      ['Czy muszę dodawać produkty od początku?', 'Katalog pozostaje w sklepie. Po zmianie szablonu sprawdź kadrowanie zdjęć i prezentację wariantów.'],
      ['Jak dobrać zdjęcie na baner?', 'Zostaw wolne miejsce obok produktu. Sprawdź kadr na wąskim ekranie i dodaj nagłówek w edytorze, aby tekst zachował czytelność.'],
    ],
  },
  {
    slug: 'strony-i-blog', label: 'Strony i blog sklepu',
    headline: 'Odpowiadaj na pytania przed zakupem',
    summary: 'Opowiedz o pracowni, wyjaśnij zasady dostawy i pokaż, jak wybrać produkt. Połącz poradniki z konkretnymi ofertami.',
    workflow: 'Od poradnika do produktu',
    examples: [
      ['Dodaj stronę informacyjną', 'W sekcji Strony i blog utwórz stronę „Jak dobrać rozmiar”. Dodaj tabelę wymiarów i krótką instrukcję pomiaru. Umieść odnośnik w menu sklepu.', 'help-pages'],
      ['Połącz wpis z ofertą', 'W zakładce Blog utwórz wpis z przykładami. Dodaj linki do pasujących modeli i sprawdź tytuły oraz opisy produktów w podglądzie Google.', 'help-seo'],
      ['Zadbaj o stare odnośniki', 'Jeżeli zmieniasz adres popularnego poradnika, przekieruj poprzednią ścieżkę na aktualną. Sprawdź wejście z linku w starszym newsletterze.', 'help-redirect'],
    ],
    links: [['Dodaj stronę do menu','/pomoc/wyglad/strona'],['Przekierowania 301','/pomoc/wyglad/przekierowania']],
    answers: [
      ['Kiedy wybrać stronę, a kiedy wpis?', 'Stałe informacje, takie jak dostawa lub kontakt, umieść na stronie. Porady sezonowe i premiery kolekcji publikuj na blogu.'],
      ['Czy publikacja strony dodaje ją do menu?', 'Po zapisaniu strony sprawdź „Menu sklepu”. Dodaj pozycję z publicznym adresem i wybierz jej miejsce w nawigacji.'],
      ['Jak sprawdzić opublikowaną treść?', 'Otwórz publiczny link bez logowania. Kliknij odnośniki do produktów i upewnij się, że nie wymagają dostępu do panelu.'],
    ],
  },
  {
    slug: 'konta-klientow', label: 'Konta klientów',
    headline: 'Zakupy z kontem lub bez',
    summary: 'Klient może kupić jako gość. Z kontem łatwiej wróci do wcześniejszego zamówienia i zgłosi zwrot, a Twój zespół odnajdzie sprawę w panelu.',
    workflow: 'Co dzieje się po zakupie?',
    examples: [
      ['Odszukaj zakup', 'Kiedy klient pyta o termin wysyłki, znajdź numer zamówienia i sprawdź status płatności oraz etap realizacji.', 'help-order'],
      ['Odpowiedz w wątku', 'W Wiadomościach wyszukaj numer zamówienia lub temat. Przed podaniem szczegółów zakupu zweryfikuj nadawcę.', 'help-messages'],
      ['Obsłuż zgłoszenie', 'Zalogowany klient zgłasza zwrot lub reklamację ze swojego konta. W panelu porównaj zgłoszenie z zamówieniem i poinformuj klienta o kolejnych krokach.', 'help-returns'],
    ],
    links: [['Obsługa wiadomości','/pomoc/zamowienia/wiadomosci'],['Procedura zwrotu','/pomoc/zamowienia/zwroty']],
    answers: [
      ['Czy zakup wymaga rejestracji?', 'Sklepo obsługuje zakupy gościnne. Sprawdź ustawienia kont klientów w sekcji Koszyk i zamówienie.'],
      ['Jak pomóc osobie, która kupiła jako gość?', 'Udostępnij kontakt do sklepu. Po potwierdzeniu tożsamości kupującego odszukaj transakcję po numerze zamówienia.'],
      ['Czy konto oznacza zapis na newsletter?', 'Zgoda marketingowa jest odrębna. Przed wysyłką sprawdź status subskrypcji odbiorcy.'],
    ],
  },
  {
    slug: 'zamowienia-i-produkty', label: 'Zamówienia i produkty',
    headline: 'Od karty produktu do wysyłki',
    summary: 'Ustal ceny i zapasy każdego wariantu. Po zakupie sprawdź w zamówieniu dokładnie ten rozmiar i kolor, które wybrał klient.',
    workflow: 'Jedna kolekcja, wiele wariantów',
    examples: [
      ['Zbuduj ofertę', 'Dodaj do koszulki dwa kolory i trzy rozmiary. Na jednej karcie powstanie sześć kombinacji. Każdej przypisz właściwy stan i cenę.', 'help-options'],
      ['Sprawdź dostępny zapas', 'W Magazynie porównaj stan fizyczny i rezerwacje. Jeśli na półce jest 13 sztuk, a 3 czekają na spakowanie, dostępnych pozostaje 10.', 'help-stock'],
      ['Przygotuj paczkę', 'Otwórz opłacone zamówienie, porównaj wariant i liczbę sztuk. Przyjmij zamówienie do realizacji i po nadaniu sprawdź status wysyłki.', 'help-order'],
    ],
    links: [['Konfiguracja wariantów','/pomoc/produkty/warianty'],['Realizacja zamówienia','/pomoc/zamowienia/realizacja']],
    answers: [
      ['Czy mogę wgrać cały katalog?', 'Tak. Pobierz szablon CSV i sprawdź, jakie pozycje zostaną dodane lub zaktualizowane przed importem.'],
      ['Jak dodać zamówienie telefoniczne?', 'Utwórz nowe zamówienie ręcznie. Wybierz produkty i warianty, podaj dane klienta i potwierdź z nim łączną kwotę.'],
      ['Jak kontrolować kończący się towar?', 'W magazynie wybierz konkretny wariant i ustaw próg niskiego stanu. Uwzględnij czas dostawy od dostawcy.'],
    ],
  },
  {
    slug: 'wysylka-i-logistyka', label: 'Wysyłka i logistyka',
    headline: 'Wybór dostawy od razu w koszyku',
    summary: 'Połącz konto przewoźnika, dodaj odbiór osobisty i ustal próg bezpłatnej wysyłki. Klient pozna koszt, zanim zatwierdzi zakup.',
    workflow: 'Jak przygotować dostawę zamówienia?',
    examples: [
      ['Wybierz przewoźnika', 'Skonfiguruj bezpośrednie połączenie z InPost albo skorzystaj z brokera, np. Furgonetki lub Apaczki. Sprawdź dostępność usług na swoim koncie.', 'inpost'],
      ['Ustal koszt i czas dostawy', 'Nazwij metodę tak, jak ma ją widzieć klient. Podaj cenę brutto i przewidywany czas doręczenia. Wybierz, które metody obejmuje próg darmowej dostawy.', 'help-shipping'],
      ['Przekaż paczkę', 'Przed przygotowaniem etykiety sprawdź adres lub punkt odbioru. Po nadaniu porównaj status przesyłki z historią zamówienia.', 'help-order'],
    ],
    links: [['Konfiguracja InPost','/integracje/inpost'],['Ustaw próg darmowej dostawy','/pomoc/zamowienia/dostawa']],
    calculator: 'delivery',
    answers: [
      ['Czy mogę zaoferować odbiór osobisty?', 'Tak. Dodaj własny sposób dostawy. W nazwie lub opisie podaj miejsce, godziny odbioru i informację, kiedy można przyjść po zakup.'],
      ['Czy darmowa dostawa musi objąć wszystkich kurierów?', 'Przy ustawianiu progu wskazujesz metody, których dotyczy. Pozostałe mogą zachować standardową cenę.'],
      ['Dlaczego przy darmowej dostawie widać dopłatę?', 'Porównaj wybraną metodę z warunkami dostawy. Dodatkowa opłata za pobranie jest rozliczana oddzielnie.'],
    ],
  },
  {
    slug: 'faktury', label: 'Faktury',
    headline: 'Faktury na podstawie zamówień',
    summary: 'Połącz Sklepo z Fakturownią. Wybierz, dla jakich zakupów i kiedy wystawiać dokumenty oraz czy wysyłać je klientom e-mailem.',
    workflow: 'Od danych kupującego do faktury',
    examples: [
      ['Połącz konto Fakturowni', 'W panelu Fakturowni utwórz osobny token dla sklepu. W Sklepo wpisz identyfikator konta i token, następnie wybierz zasady wystawiania.', 'fakturownia'],
      ['Zweryfikuj dane nabywcy', 'Przy ręcznym zamówieniu dla firmy wybierz fakturę na firmę. Sprawdź NIP, nazwę oraz adres nabywcy, zanim zatwierdzisz zakup.', 'help-manual'],
      ['Sprawdź kwotę dokumentu', 'Porównaj produkty, rabaty i dostawę z podsumowaniem zamówienia. Jeśli masz włączone wystawianie automatyczne, przed ręczną operacją sprawdź, czy dokument już istnieje.', 'help-order'],
    ],
    links: [['Instrukcja połączenia Fakturowni','/integracje/fakturownia'],['Sprawdź dostępność w planach','/cennik#porownanie']],
    answers: [
      ['Czy potrzebuję osobnego konta?', 'Tak. To połączenie wymaga konta w Fakturowni, uprawnień do integracji i odpowiedniego planu Sklepo.'],
      ['Czy mogę zatwierdzać dokumenty ręcznie?', 'Tak. W ustawieniach połączenia wybierz ręczne wystawianie. To wygodny sposób na sprawdzenie danych pierwszych zamówień.'],
      ['Kto wysyła dokument do klienta?', 'Przy włączonej wysyłce e-mailem dokument wysyła Fakturownia. Sprawdź adres kupującego i ustawienia wysyłki przed uruchomieniem automatyzacji.'],
    ],
  },
  {
    slug: 'sprzedaz-mobilna', label: 'Sprzedaż mobilna',
    headline: 'Sklep gotowy na mały ekran',
    summary: 'Sprawdź drogę klienta od linku w telefonie przez wybór wariantu aż do płatności. Zacznij od mobilnego podglądu szablonu.',
    workflow: 'Trzy próby na własnym telefonie',
    examples: [
      ['Otwórz menu jedną ręką', 'W galerii wybierz podgląd sklepu i otwórz go na telefonie. Spróbuj dotrzeć do jednej kategorii bez korzystania z wyszukiwarki.', 'help-themes'],
      ['Sprawdź wybór wariantu', 'Dodaj do oferty kilka opcji. Na telefonie wybierz kolor, zmień rozmiar i sprawdź, czy w koszyku widnieje właściwa kombinacja.', 'help-options'],
      ['Przejdź do płatności', 'Wypróbuj zakup gościnny i wybierz punkt odbioru. Sprawdź metody płatności obsługiwane przez urządzenie i operatora. Zatrzymaj się przed zatwierdzeniem zakupu.', 'help-limits'],
    ],
    links: [['Otwórz galerię sklepów','/szablony'],['Porównaj operatorów','/funkcje/operatorzy-platnosci']],
    answers: [
      ['Czy klienci muszą instalować aplikację?', 'Sklep działa w przeglądarce telefonu. Do zakupów wystarczy otworzyć jego adres.'],
      ['Jak przygotować zdjęcia?', 'Na pierwszym zdjęciu pokaż cały produkt. Dodaj zbliżenie faktury lub detalu i sprawdź, jak szablon kadruje miniatury na liście.'],
      ['Czy każdy zobaczy te same portfele cyfrowe?', 'To zależy od urządzenia, przeglądarki i metod aktywnych u operatora płatności. Sprawdź sklep na różnych telefonach.'],
    ],
  },
  {
    slug: 'koszyk-i-platnosci', label: 'Koszyk i płatności',
    headline: 'Jasne koszty przed zakupem',
    summary: 'Ustal warunki zamówienia. Daj klientom wybór dostawy i płatności, a w podsumowaniu pokaż cenę produktów, rabat i opłaty.',
    workflow: 'Co wpływa na kwotę do zapłaty?',
    examples: [
      ['Ustal zasady koszyka', 'Włącz pole kodu rabatowego lub ustaw minimalną wartość zamówienia. Do minimum liczy się wartość produktów po rabatach, bez kosztu dostawy.', 'help-limits'],
      ['Dodaj sposoby dostawy', 'Wybierz metody dostępne za darmo po przekroczeniu progu. Sprawdź koszyk tuż poniżej i dokładnie na granicy progu.', 'help-shipping'],
      ['Wybierz płatności', 'Podłącz operatora lub podaj dane do przelewu. Jeśli oferujesz pobranie, sprawdź jego koszt oraz zgodność z wybranymi metodami dostawy.', 'help-payment'],
    ],
    links: [['Ustaw przelew i pobranie','/pomoc/zamowienia/platnosci'],['Rozwiąż problem z kasą','/pomoc/zamowienia/blokada-kasy']],
    answers: [
      ['Gdzie klient wpisze kod?', 'Włącz opcję Kody rabatowe w ustawieniach koszyka. Pole pojawi się w koszyku i przy składaniu zamówienia.'],
      ['Czy można na chwilę zatrzymać sprzedaż?', 'Tak. Włącz przerwę w zamówieniach, opisz powód i wpisz dzień wznowienia. Wcześniejsze zakupy nadal wymagają obsługi.'],
      ['Jak sprawdzić przelew tradycyjny?', 'Porównaj kwotę, tytuł i wpływ na rachunek przed oznaczeniem zamówienia jako opłaconego.'],
    ],
  },
  {
    slug: 'operatorzy-platnosci', label: 'Operatorzy płatności',
    headline: 'Wybierz płatności dla swoich klientów',
    summary: 'Porównaj sposoby podłączenia Przelewy24, PayU, Tpay i Stripe. Każdy operator ma własne zasady aktywacji, opłaty i terminy wypłat.',
    workflow: 'Jak podłączyć płatności online?',
    examples: [
      ['Porównaj dostępne metody', 'Sprawdź w umowie z operatorem dostępność BLIKA, kart, szybkich przelewów i portfeli. Porównaj także prowizje za transakcje oraz koszty zwrotów.', 'payment'],
      ['Połącz konto', 'Wybierz instrukcję swojego operatora. Przykładowo w Przelewy24 sprawdzisz identyfikator sprzedawcy, punktu płatności oraz klucze CRC i API.', 'przelewy24'],
      ['Zweryfikuj rozliczenie', 'Przy testach odróżnij środowisko próbne od produkcyjnego. Sprawdź zgodność kwoty i statusu w obu panelach przed realizacją zamówienia.', 'help-orders'],
    ],
    links: [['Zestawienie płatności','/integracje#platnosci'],['Sprawdź status transakcji','/pomoc/zamowienia/status-platnosci']],
    answers: [
      ['Gdzie znajdę dane do połączenia?', 'Wybierz operatora na tej stronie. Instrukcja pokazuje, gdzie w jego panelu znaleźć wymagane dane i jak wprowadzić je do Sklepo.'],
      ['Kto przekazuje pieniądze na moje konto?', 'Rozliczenie i harmonogram wypłat zależą od operatora, z którym zawierasz umowę. Sprawdź je bezpośrednio u niego.'],
      ['Czy przesyłać klucze obsłudze sklepu?', 'Nie. Wpisz je wyłącznie w odpowiednim formularzu integracji. Do diagnozy wystarczą opis kroku i komunikat błędu bez sekretów.'],
    ],
  },
  {
    slug: 'wyniki-sprzedazy', label: 'Wyniki sprzedaży',
    headline: 'Zobacz, skąd bierze się sprzedaż',
    summary: 'Porównaj wartość sprzedaży, liczbę zamówień i średni koszyk. Sprawdź, co zmieniło się po premierze kolekcji albo po weekendowej promocji.',
    workflow: 'Jak ocenić wynik kampanii?',
    examples: [
      ['Wybierz porównywalne okresy', 'Zestaw tydzień promocji z poprzednim tygodniem. Sprawdź, czy wartość sprzedaży wzrosła dzięki większej liczbie zakupów, czy wyższym koszykom.', 'sales-report'],
      ['Sprawdź zamówienia', 'Przejrzyj statusy płatności i realizacji. Zwróć uwagę na anulowane zamówienia i zwroty, zanim wyciągniesz wnioski z samej sumy sprzedaży.', 'help-orders'],
      ['Zaplanuj dostawę towaru', 'Dla często kupowanych wariantów porównaj dostępne sztuki z rezerwacjami. Zmień progi niskiego stanu tam, gdzie dostawa trwa dłużej.', 'help-stock'],
    ],
    calculator: 'average',
    links: [['Poznaj obsługę magazynu','/pomoc/produkty/magazyn'],['Zaplanuj kolejną promocję','/pomoc/marketing/promocja']],
    answers: [
      ['Jak liczyć średnią wartość zamówienia?', 'Podziel sumę wartości wybranych zamówień przez ich liczbę. Do obu liczb zastosuj ten sam okres i te same filtry.'],
      ['Czy wyższa sprzedaż oznacza większy zysk?', 'Do oceny rentowności uwzględnij koszty towaru, reklam, płatności, wysyłki i zwrotów. Sama wartość zamówień nie pokazuje marży.'],
      ['Dlaczego warto porównać liczbę zamówień?', 'Dwa duże zakupy mogą podnieść średnią. Sprawdź, czy kampania przyciągnęła więcej kupujących i czy wzrost utrzymał się po jej zakończeniu.'],
    ],
  },
  {
    slug: 'newsletter', label: 'Newsletter',
    headline: 'Daj znać, kiedy wróci kolekcja',
    summary: 'Zbieraj potwierdzone zapisy w sklepie i przygotuj kampanię e-mail. Pokaż nowe produkty osobom, które chcą otrzymywać wiadomości.',
    workflow: 'Od zapisu do pierwszej kampanii',
    examples: [
      ['Umieść formularz w sklepie', 'W edytorze wyglądu włącz sekcję newslettera. Wyjaśnij, jakich treści spodziewać się w skrzynce. Sprawdź zapis i link potwierdzający na własnym adresie.', 'help-newsletter'],
      ['Ułóż wiadomość', 'W Kampaniach e-mail wybierz szablon oraz grupę odbiorców. Wpisz temat, dodaj zdjęcie i jeden wyraźny link do kolekcji.', 'help-campaign'],
      ['Połącz kampanię z ofertą', 'Jeżeli wysyłasz kod dla subskrybentów, upewnij się, że jego termin oraz próg zakupu zgadzają się z wiadomością. Po wysyłce sprawdź kliknięcia.', 'help-codeform'],
    ],
    links: [['Sprawdź zapisy','/pomoc/marketing/newsletter'],['Zaplanuj kampanię','/pomoc/marketing/kampania']],
    answers: [
      ['Co oznacza potwierdzony zapis?', 'Odbiorca otworzył link potwierdzający w wiadomości po zapisie. W panelu można sprawdzić status oraz datę potwierdzenia.'],
      ['Czy mogę przygotować wysyłkę wcześniej?', 'Tak. Wybierz termin wysyłki, sprawdź temat i odbiorców, a potem zatwierdź harmonogram. Przed wysyłką możesz cofnąć kampanię do szkicu.'],
      ['Jak pobrać listę subskrybentów?', 'W sekcji Newsletter wybierz Eksport potwierdzonych (CSV). Chroń plik przed dostępem nieuprawnionych osób i respektuj wypisanie z listy.'],
    ],
  },
  {
    slug: 'rabaty-i-promocje', label: 'Rabaty i promocje',
    headline: 'Promocja na weekend czy kod na powitanie?',
    summary: 'Obniż cenę wybranej kolekcji na kilka dni albo daj nowym klientom kod do koszyka. Ustal warunki i sprawdź, ile zapłaci kupujący.',
    workflow: 'Dwie oferty, dwa sposoby naliczania',
    examples: [
      ['Zaplanuj obniżkę', 'W Promocjach czasowych wybierz produkty lub kategorię, wartość obniżki oraz daty. Sprawdź też podkategorie, które wejdą do promocji.', 'help-saleform'],
      ['Utwórz kod START10', 'W Rabatach i kodach wybierz kod rabatowy. Wpisz START10, ustaw 10% oraz minimalną wartość zakupu. Sprawdź czas obowiązywania.', 'help-codeform'],
      ['Przetestuj koszyk', 'Sprawdź widoczność pola na kod. Porównaj koszyk spełniający warunki i taki, w którym do progu brakuje złotówki.', 'help-limits'],
    ],
    calculator: 'discount',
    links: [['Jak ustawić kod','/pomoc/marketing/kod-rabatowy'],['Jak zaplanować promocję','/pomoc/marketing/promocja']],
    answers: [
      ['Czym różni się kod od obniżki czasowej?', 'Przy promocji czasowej cena zmienia się w wybranym okresie. Kod klient wpisuje w koszyku, a zniżka zależy od spełnienia warunków.'],
      ['Czy mogę zaoferować darmową dostawę?', 'Tak. Możesz przygotować rabat na dostawę lub ustawić stały próg darmowej wysyłki dla wybranych metod.'],
      ['Dlaczego kod nie zmienił kwoty?', 'Sprawdź datę, limit użyć, minimalną wartość i listę objętych produktów. Usuń spacje z początku oraz końca kodu.'],
    ],
  },
];
