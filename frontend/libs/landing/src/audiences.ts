export interface Audience {
  path: string;
  photo: string;
  alt: string;
  label: string;
  title: string;
  headline: string;
  intro: string;
  action: string;
  guide: string;
  steps: [string, string, string, string][];
  questions: [string, string][];
  closing: string;
}

export const audiences: Audience[] = [
  {
    path: '/sklep-internetowy-dla-rekodzielnikow', photo: 'pracownia',
    alt: 'Ceramiczka maluje kobaltowe pasy na kubku w swojej pracowni',
    label: 'Rękodzieło', title: 'Sklep internetowy dla rękodzielników',
    headline: 'Tworzysz ręcznie. Sprzedawaj na własnych zasadach.',
    intro: 'Otwórz sklep z rękodziełem. Pokaż, jak powstaje Twoja ceramika lub biżuteria, wystaw pojedyncze egzemplarze i zbieraj zamówienia na kolejne serie.',
    action: 'Policz koszty sprzedaży', guide: 'Jak sprzedawać rękodzieło w internecie?',
    steps: [
      ['Pokaż skalę i detale', 'Sfotografuj naszyjnik na szyi i z bliska. Podaj długość, rodzaj zapięcia i materiał. Przy ceramice przydadzą się pojemność i zdjęcie w dłoni.', 'Zbuduj stronę pracowni', 'kreator-sklepu'],
      ['Rozdziel unikaty i serie', 'Pojedynczej misie przypisz jedną sztukę. Jeśli kubki różnią się pojemnością, dodaj dwa warianty i dla każdego ustaw osobny zapas.', 'Zobacz, jak ustawić warianty', 'zamowienia-i-produkty'],
      ['Zaplanuj dzień wysyłki', 'Zmierz gotową paczkę z zabezpieczeniem. Koszt kartonu i wypełnienia uwzględnij w cenie, a termin nadania podaj przy produkcie.', 'Wybierz sposób dostawy', 'wysylka-i-logistyka'],
    ],
    questions: [
      ['Gdzie sprzedawać rękodzieło w internecie?', 'Na platformie z wieloma sprzedawcami klienci mogą znaleźć Twoją pracę obok podobnych ofert. We własnym sklepie decydujesz o układzie kolekcji i kierujesz do niej osoby z targów, newslettera lub mediów społecznościowych.'],
      ['Jak sprzedawać biżuterię przez internet?', 'Pokaż jeden wzór w różnych długościach. Przy każdym wariancie podaj cenę i dostępność. Dodaj wskazówki, jak zmierzyć nadgarstek lub dobrać długość łańcuszka.'],
      ['Co zrobić po sprzedaży ostatniego egzemplarza?', 'Sprawdź stan produktu po zakupie. Jeśli planujesz podobną serię, zaproś odwiedzających do newslettera i wyślij wiadomość po przygotowaniu kolejnej partii.'],
      ['Jak uwzględnić czas pracy w cenie?', 'Pomnóż liczbę godzin przez swoją stawkę. Pracę wspólną dla całej serii, np. przygotowanie szkliwa, rozdziel między gotowe sztuki. Dodaj koszt materiałów, pakowania i sprzedaży.'],
    ],
    closing: 'Otwórz drzwi swojej pracowni',
  },
  {
    path: '/butik-internetowy', photo: 'butik', alt: 'Projektantka prezentuje koszulę w swoim butiku',
    label: 'Butik internetowy', title: 'Jak założyć butik internetowy z odzieżą?',
    headline: 'Twoja kolekcja zasługuje na własny butik.',
    intro: 'Załóż butik internetowy z odzieżą. Pokaż kolory i rozmiary na jednej karcie produktu, kontroluj zapasy i obsługuj zwroty zamówień.',
    action: 'Sprawdź warianty', guide: 'Jak otworzyć butik internetowy?',
    steps: [
      ['Zacznij od jednej kolekcji', 'Wybierz motyw, który zostawia miejsce na zdjęcia sylwetek. W menu wydziel fasony, a na stronie głównej pokaż najnowszą sesję.', 'Zobacz szablony', '/szablony'],
      ['Zmierz gotowe ubrania', 'Dla każdego rozmiaru podaj szerokość pod pachami i długość. Napisz, czy wartości dotyczą ubrania mierzonego na płasko. Pokaż też wzrost osoby na zdjęciu.', 'Przygotuj przewodnik po rozmiarach', 'strony-i-blog'],
      ['Przygotuj obsługę zwrotów', 'Opisz sposób zgłoszenia i adres zwrotu. Po otrzymaniu paczki sprawdź stan ubrania oraz kod wariantu przed ponownym wprowadzeniem go do sprzedaży.', 'Sprawdź obsługę zwrotów', '/pomoc/zamowienia/zwroty'],
    ],
    questions: [
      ['Ile kosztuje założenie butiku internetowego?', 'Oddziel koszt pierwszej partii odzieży i sesji od stałych opłat za sklep. Przykładowo 30 koszul po 70 zł i sesja za 500 zł to 2 600 zł na start przed abonamentem, pakowaniem i promocją. Aktualne pakiety znajdziesz w cenniku.'],
      ['Jak uniknąć pomyłek przy pakowaniu?', 'Nadaj każdej parze koloru i rozmiaru osobny kod, np. KOS-BLU-M. Umieść ten sam kod na metce i porównaj go z pozycją w zamówieniu.'],
      ['Czy trzeba dodawać osobny produkt dla każdego koloru?', 'Jeden fason możesz opisać raz i dodać kolor oraz rozmiar jako cechy wariantów. Dla każdej dostępnej kombinacji uzupełnij jej stan.'],
      ['Jak pokazać nową kolekcję na Instagramie?', 'W relacji pokaż ubranie w ruchu, podaj rozmiar modelki i dodaj link do konkretnego fasonu. Sprawdź go w przeglądarce telefonu przed publikacją.'],
    ],
    closing: 'Pokaż pierwszą kolekcję',
  },
  {
    path: '/sprzedaz-na-instagramie', photo: 'relacja', alt: 'Twórczyni nagrywa telefonem relację o pomarańczowej torbie',
    label: 'Sprzedaż na Instagramie', title: 'Jak sprzedawać na Instagramie przez własny sklep?',
    headline: 'Zamień obserwujących w klientów.',
    intro: 'Pokaż produkt na Instagramie i dodaj link do sklepu. Klient wybierze dostawę i zapłaci na telefonie, a Ty znajdziesz zamówienie w Sklepoo.',
    action: 'Wypróbuj zakup na telefonie', guide: 'Od relacji do zamówienia',
    steps: [
      ['Pokaż produkt w użyciu', 'Nagraj, co mieści się w torbie. Przy ubraniach pokaż krój z dwóch stron, a przy rękodziele zbliżenie materiału. Na końcu podaj cenę.', 'Zobacz przykład butiku', '/butik-internetowy'],
      ['Dodaj link do relacji', 'Skopiuj publiczny adres produktu i wklej go w naklejce z linkiem. Jeśli pokazujesz kilka modeli, umieść odnośnik do kolekcji w profilu.', 'Przetestuj sklep na telefonie', 'sprzedaz-mobilna'],
      ['Sprawdź zamówienie', 'W wiadomościach odpowiadaj na pytania o szczegóły. Adres dostawy i wybór płatności zostaw w koszyku. Przed wysyłką sprawdź status płatności w panelu.', 'Zobacz koszyk i płatności', 'koszyk-i-platnosci'],
    ],
    questions: [
      ['Czy potrzebuję sklepu na Instagramie?', 'Do pokazanej ścieżki wystarczy publiczny link do oferty Sklepoo. Zakup odbywa się w przeglądarce. Nie wymaga to synchronizacji katalogu z Meta ani oznaczania produktów w postach.'],
      ['Jak sprzedawać rękodzieło na Instagramie?', 'Pokaż kolejne etapy pracy i zapowiedz datę premiery. W dniu sprzedaży udostępnij link do gotowej serii i sprawdź, czy liczba dostępnych sztuk odpowiada temu, co masz w pracowni.'],
      ['Jak sprzedawać ubrania na Instagramie?', 'Połącz relację z kartą konkretnego fasonu. Zamieść tam zdjęcia, tabelę wymiarów i warianty, aby kupujący mógł wybrać rozmiar bez wymiany wiadomości.'],
      ['Jak wrócić do klientów po zakończeniu relacji?', 'Dodaj do sklepu formularz newslettera. Opisz, jak często piszesz i co wysyłasz. Informacje o kolejnych premierach kieruj do osób, które potwierdziły zapis.'],
    ],
    closing: 'Dodaj sklep do swojego profilu',
  },
];
