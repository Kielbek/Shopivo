/** Public help. Screenshots use the merchant dashboard components with demo responses. */
// Reserve image space so deep links to later steps stay in view during lazy loading.
export const guideImageHeights: Record<string, number> = {
  allegro: 383, apaczka: 403, baselinker: 494, ceneo: 277, couriers: 1022, enabled: 194,
  fakturownia: 865, furgonetka: 264, 'google-merchant': 277, inpost: 403, list: 770, meta: 277,
  payment: 131, payu: 642, przelewy24: 642, ship: 1251, stripe: 203, tpay: 508,
};
type Step = [title: string, instruction: string, screenshot?: string];
interface Guide {
  prepare: string;
  steps: Step[];
  check: string;
  help: string;
}
const openTile = (name: string, image?: string): Step => [
  'Otwórz integrację w sklepie',
  `Wybierz właściwy sklep. W lewym menu kliknij **Ustawienia → Integracje**. W polu **Szukaj integracji** wpisz „${name}” i kliknij kafelek **${name}**.`, image,
];
const operatorHelp = 'Przycisk „Włącz w sklepie” pojawia się po weryfikacji. Jeśli test się nie powiedzie, sprawdź, czy wszystkie klucze pochodzą z jednego konta i odpowiadają ustawieniu trybu testowego.';
const payCheck = 'W koszyku sprawdź, czy pojawia się płatność online. Próbne zamówienie opłać tylko w środowisku testowym. W panelu otwórz Zamówienia i sprawdź status płatności.';
const keys: Record<string, string> = {
  payu: 'W panelu PayU wybierz sklep i jego punkt płatności. Przygotuj dane tego punktu, w tym identyfikator POS i klucze autoryzacyjne.',
  przelewy24: 'Zaloguj się do panelu sprzedawcy Przelewy24. Przygotuj identyfikatory konta i punktu płatności oraz klucze CRC i API.',
  tpay: 'W panelu akceptanta Tpay odszukaj dane dostępowe API. Przygotuj identyfikator klienta i przypisany do niego klucz tajny.',
};
const brokers: Step[] = [
  ['Wybierz usługi przewoźnika', 'Po autoryzacji otwórz **Wybierz kurierów** lub **Kurierzy i ceny**. Jeśli lista otworzyła się sama, przejdź od razu do właściwego przewoźnika. Zaznacz **Kurier pod drzwi** lub **Dostawa do punktu / paczkomatu**, zależnie od oferty. Na zrzucie widać przykład z Furgonetki.', 'couriers'],
  ['Ustal cenę i nazwę w koszyku', 'Wpisz kwotę w polu **Cena (brutto)** i sprawdź **Nazwę w sklepie**. Zachowaj zaznaczenie pozostałych usług, których nadal potrzebujesz. Kliknij **Zapisz kurierów**. Sklepo utworzy sposoby dostawy dla wybranych usług.'],
];
const brokerCheck = 'Otwórz Ustawienia → Wysyłka i dostawa. Sprawdź nazwy i ceny, a następnie dodaj produkt fizyczny do koszyka i przejdź do wyboru dostawy.';
const brokerHelp = 'Jeśli lista jest pusta, sprawdź aktywne usługi na koncie brokera. Włącz potrzebnego przewoźnika u brokera i ponownie otwórz listę w Sklepo.';
const feeds: Record<string, Step[]> = {
  'google-merchant': [
    ['Dodaj źródło w Merchant Center', 'W Google Merchant Center wybierz **Produkty → Źródła danych → Dodaj źródło**. Wybierz **Dodaj produkty z pliku**, a potem **Pobieraj plik z adresu URL**.'],
    ['Ustaw pobieranie', 'Wklej skopiowany adres i ustaw codzienne pobieranie. Dla oferty krajowej w złotych wybierz Polskę, język polski i PLN. Uzupełnij koszty w sekcji **Dostawa i zwroty**.'],
  ],
  meta: [
    ['Otwórz katalog Meta', 'W Commerce Managerze wybierz **Katalog → Źródła danych → Dodaj produkty → Lista danych (plik)**. Upewnij się, że pracujesz w katalogu właściwej marki.'],
    ['Zaplanuj odświeżanie', 'Wybierz **Zaplanowane pobieranie z adresu URL**, wklej skopiowany link i ustaw codzienną aktualizację. Facebook i Instagram mogą korzystać z jednego katalogu Meta.'],
  ],
  ceneo: [
    ['Dodaj adres w Ceneo', 'W panelu sklepu Ceneo wybierz **Integracja → Plik XML z ofertami**. Wklej skopiowany link do pliku XML i zatwierdź zmianę.'],
    ['Przypisz kategorie', 'Po pobraniu pliku dopasuj kategorie sklepu do kategorii Ceneo. Serwis sam pobiera aktualizacje, więc nie musisz ponownie wysyłać pliku po każdej zmianie ceny.'],
  ],
};
export function serviceGuide(code: string, name: string, group: string): Guide {
  if (code === 'inpost') return {
    prepare: 'Konto w Managerze Paczek InPost, ID organizacji i token API ShipX. W sklepie potrzebujesz uprawnień do zmiany ustawień.',
    steps: [
      openTile(name, 'list'),
      ['Skopiuj dane z InPost', 'W osobnej karcie zaloguj się do **Managera Paczek InPost**. Wejdź w **Moje konto → API**. Wybierz organizację obsługującą wysyłki i przygotuj jej ID oraz token ShipX. Token zachowaj dla siebie.'],
      ['Wprowadź dane konta', 'Wróć do Sklepo. W sekcji **Dane konta InPost** wpisz ID organizacji i wklej token ShipX. **Środowisko testowe (sandbox)** włącz tylko dla danych testowych. Kliknij **Zapisz i sprawdź połączenie**.', 'inpost'],
      ['Sprawdź status połączenia', 'Jeśli widzisz **Połączony — wyłączony**, kliknij **Włącz**. Gdy widzisz już **Połączony**, przejdź dalej. Status **Do sprawdzenia** oznacza, że trzeba wrócić do danych konta i ponowić weryfikację.', 'enabled'],
      ['Dodaj paczkomat do koszyka', 'Wejdź w **Ustawienia → Wysyłka i dostawa**. W sekcji **Sposoby dostawy** kliknij **Dodaj** lub **Sposób dostawy**, jeśli lista jest pusta. Wybierz **Paczkomat / automat**, uzupełnij nazwę i cenę brutto. W polu **Przewoźnik** wybierz **InPost**. Włącz **Dostępna przy zamówieniu** i kliknij **Dodaj sposób dostawy**.', 'ship'],
    ],
    check: 'Dodaj do koszyka produkt fizyczny. Przejdź do dostawy, wybierz nową metodę i wskaż paczkomat na mapie. Sprawdź nazwę punktu oraz cenę w podsumowaniu. Nie musisz zamawiać etykiety.',
    help: 'Brakuje InPost na liście przewoźników? Sprawdź, czy konto jest włączone i wybrano rodzaj „Paczkomat / automat”. Jeśli test połączenia zwraca błąd, sprawdź zgodność tokenu i ID organizacji oraz tryb sandbox.',
  };
  if (code === 'stripe') return {
    prepare: 'Dane firmy, rachunek do wypłat i dostęp do konta Stripe. Konto możesz też utworzyć przy łączeniu.',
    steps: [
      openTile(name),
      ['Uruchom kreator Stripe', 'Kliknij **Połącz ze Stripe**. W otwartym kreatorze zaloguj się lub utwórz konto, podaj dane firmy i uzupełnij informacje do wypłat.', 'stripe'],
      ['Sprawdź weryfikację', 'Po powrocie do Sklepo kliknij **Sprawdź status**. Jeśli widzisz **Dokończ zakładanie konta**, otwórz kreator i uzupełnij brakujące dane.'],
      ['Włącz płatności', 'Po zatwierdzeniu konta sprawdź, czy to właściwy sklep. Kliknij **Włącz w sklepie**. Poczekaj na status **Włączone w sklepie**.'],
    ],
    check: 'Przejdź do płatności w koszyku i sprawdź, czy możesz wybrać Stripe. Nie zatwierdzaj rzeczywistej transakcji podczas sprawdzania dostępności.',
    help: 'Jeżeli weryfikacja nadal trwa, sprawdź powiadomienia na koncie Stripe. Dostęp do wypłat i płatności może wymagać dodatkowych dokumentów.',
  };
  if (group === 'platnosci') return {
    prepare: keys[code],
    steps: [
      openTile(name),
      ['Wpisz dane operatora', `W sekcji **Dane konta ${name}** wklej wartości w odpowiadające im pola. Do prób użyj danych testowych i pozostaw **Tryb testowy (sandbox)** włączony. Jeśli w sklepie działa już inny operator, zapisanie danych go zastąpi.`, code],
      ['Sprawdź połączenie', 'Kliknij **Zapisz dane**, następnie **Sprawdź połączenie**. Zaczekaj na status **Gotowe do włączenia**.'],
      ['Włącz i przetestuj płatności', 'Wyłącznie w sklepie testowym kliknij **Włącz w sklepie**. Po udanej próbie do uruchomienia sprzedaży użyj kluczy produkcyjnych, wyłącz sandbox, ponownie zapisz dane, sprawdź połączenie i włącz płatności.', 'payment'],
    ], check: payCheck, help: operatorHelp,
  };
  if (group === 'metody') return {
    prepare: `Sprawdź u operatora, czy ${name} jest dostępne dla Twojego konta, kraju i waluty. Ta metoda nie ma osobnego kafelka w Sklepo.`,
    steps: [
      ['Znajdź swojego operatora', 'Wybierz **Ustawienia → Integracje → Płatności**. Otwórz kafelek operatora obsługującego płatności w Twoim sklepie. Jeśli go jeszcze nie masz, wybierz operatora z listy pod instrukcją i skonfiguruj konto.'],
      ['Sprawdź dostępne metody', `Zaloguj się do panelu operatora. W ustawieniach metod płatności sprawdź, czy **${name}** jest aktywne dla tego punktu sprzedaży. Jeśli nie, sprawdź warunki aktywacji u operatora.`],
      ['Sprawdź status w Sklepo', 'Wróć do kafelka operatora. Jeśli połączenie jest zweryfikowane i chcesz udostępnić płatności kupującym, kliknij **Włącz w sklepie**. Potwierdzeniem jest status **Włączone w sklepie**.', 'payment'],
    ],
    check: code === 'blik' ? 'W koszyku przejdź do płatności online. Poszukaj BLIKA wśród metod operatora. Do sprawdzenia dostępności nie potrzebujesz kodu z banku.'
      : code.endsWith('-pay') ? `Na urządzeniu z aktywnym portfelem ${name} i dodaną kartą sprawdź dostępne metody płatności. Nie zatwierdzaj obciążenia.`
      : `Wybierz płatność online i sprawdź, czy formularz operatora obsługuje karty ${name}. Nie wpisuj danych karty w ustawieniach sklepu.`,
    help: 'Metoda może pojawić się dopiero po przejściu na stronę operatora. Sprawdź też walutę, urządzenie, przeglądarkę oraz dostępność metody w wybranym środowisku.',
  };
  if (group === 'przewoznicy') return {
    prepare: `Aktywna usługa ${name} na koncie Furgonetki lub Apaczki. W Sklepo wybierasz przewoźnika na koncie brokera.`,
    steps: [
      ['Otwórz konto brokera', 'Przejdź do **Ustawienia → Integracje**. Wyszukaj **Furgonetka** lub **Apaczka** i kliknij odpowiedni kafelek.'],
      ['Połącz konto', 'W Furgonetce kliknij **Połącz konto** i zaloguj się. W Apaczce wpisz App ID i App Secret, następnie kliknij **Zapisz i sprawdź połączenie**. Jeśli konto jest już połączone, przejdź dalej.'],
      [`Znajdź ${name} na liście`, `Kliknij **Wybierz kurierów** lub **Kurierzy i ceny**. Odszukaj **${name}** i zaznacz dostępny rodzaj dostawy. Na zrzucie pokazujemy wybór usługi na przykładzie DHL w Furgonetce.`, 'couriers'],
      brokers[1],
    ], check: brokerCheck, help: brokerHelp,
  };
  if (code === 'apaczka' || code === 'furgonetka') return {
    prepare: code === 'apaczka' ? 'Konto Apaczki i para kluczy App ID oraz App Secret z panelu brokera.' : 'Dostęp do konta Furgonetki z aktywnymi usługami kurierskimi. Nie musisz kopiować kluczy API.',
    steps: [
      openTile(name),
      code === 'apaczka'
        ? ['Wprowadź klucze', 'Wpisz **App ID** i **App Secret**. Włącz środowisko testowe tylko dla kluczy sandbox. Kliknij **Zapisz i sprawdź połączenie**. Lista usług otworzy się po udanej weryfikacji.', 'apaczka']
        : ['Zaloguj się do Furgonetki', 'Zaznacz **Konto testowe** tylko wtedy, gdy masz takie konto. Kliknij **Połącz konto**, zaloguj się w Furgonetce i zaakceptuj połączenie z właściwym sklepem.', 'furgonetka'],
      ...brokers,
    ], check: brokerCheck, help: brokerHelp,
  };
  if (code === 'allegro') return {
    prepare: 'Konto firmowe na Allegro, domyślny cennik dostawy, warunki zwrotów i reklamacji oraz produkt z kodem EAN.',
    steps: [
      openTile(name),
      ['Zaloguj się do Allegro', 'Kliknij **Połącz z Allegro**. Zaloguj się jako sprzedawca i zatwierdź dostęp. Po powrocie sprawdź login obok statusu **Połączono**.', 'allegro'],
      ['Ustaw synchronizację', 'Jeżeli chcesz regularnie aktualizować ceny, stany i sprzedaż, włącz **Synchronizuj automatycznie co 15 minut**. Przycisk **Synchronizuj teraz** uruchamia pojedynczą aktualizację.'],
      ['Przygotuj pierwszą ofertę', 'W **Produktach** otwórz produkt z kodem EAN. Sprawdź cenę, dostępność oraz warunki na Allegro. Dopiero gdy chcesz opublikować ofertę, kliknij **Wystaw na Allegro**.'],
    ],
    check: 'Wróć do integracji i sprawdź nazwę konta oraz liczbę ofert ze sklepu. Do potwierdzenia samego połączenia nie musisz wystawiać produktu.',
    help: 'Jeżeli zamiast przycisku widzisz informację o niedostępności integracji, skontaktuj się z obsługą Sklepo. Przy błędzie wystawiania sprawdź EAN i domyślne warunki sprzedaży.',
  };
  if (code === 'baselinker') return {
    prepare: 'Konto BaseLinker (Base), dostęp do API oraz katalog z grupą cenową i magazynem.',
    steps: [
      openTile(name),
      ['Wygeneruj token', 'W BaseLinkerze otwórz **Moje konto → API** i wygeneruj token. Wróć do Sklepo, wklej go w **Token API BaseLinkera** i kliknij **Połącz**.', 'baselinker'],
      ['Wskaż katalog', 'Ustaw **Katalog w BaseLinkerze**, następnie **Grupę cenową** i **Magazyn**. W wybranych miejscach Sklepo będzie aktualizować ceny i stany. Sprawdź je przed synchronizacją.'],
      ['Zapisz połączenie', 'Kliknij **Zapisz**. Gdy chcesz przesłać dane, wybierz **Synchronizuj teraz**. Aby uruchomić cykliczne aktualizacje, zaznacz **Synchronizuj automatycznie co 15 minut** i zapisz zmianę.'],
    ],
    check: 'Po synchronizacji porównaj cenę i dostępny stan jednego produktu z jego odpowiednikiem w wybranym magazynie BaseLinkera.',
    help: 'Jeśli nie widzisz magazynu lub grupy cenowej, sprawdź wybrany katalog i dostęp do niego na koncie, z którego pochodzi token.',
  };
  if (code === 'fakturownia') return {
    prepare: 'Adres konta w Fakturowni, dane sprzedawcy i dostęp do ustawień integracji.',
    steps: [
      openTile(name),
      ['Pobierz kod autoryzacyjny', 'W Fakturowni otwórz **Ustawienia → Ustawienia konta → Integracja**. Skopiuj **Kod autoryzacyjny API**.'],
      ['Uzupełnij dane w Sklepo', 'W polu **Adres konta** wpisz tylko pierwszą część adresu. Dla mojafirma.fakturownia.pl będzie to „mojafirma”. Kod wklej w **Token API**.', 'fakturownia'],
      ['Ustaw zasady wystawiania', 'Wybierz **Kiedy wystawiać** i **Dla kogo**. Na początek możesz wybrać wystawianie ręczne. Włącz wysyłkę e-mailem tylko wtedy, gdy chcesz, by Fakturownia wysyłała faktury do klientów. Kliknij **Połącz**.'],
    ],
    check: 'Sprawdź status „Połączono” i zapisane zasady. Do weryfikacji połączenia nie musisz wystawiać faktury.',
    help: 'Sprawdź, czy w adresie konta nie ma pełnego adresu URL, a token pochodzi z tego samego konta. Zmiany po połączeniu zatwierdź przyciskiem „Zapisz”.',
  };
  const channel = code === 'instagram' || code === 'facebook' ? 'meta' : code;
  const tile = channel === 'meta' ? 'Facebook i Instagram' : name;
  return {
    prepare: `Opublikowany sklep z dostępnymi produktami i konto w usłudze ${tile}. Plik powstaje automatycznie.`,
    steps: [
      openTile(tile),
      ['Skopiuj adres pliku', 'Na stronie integracji kliknij ikonę **Kopiuj** po prawej stronie adresu. Użyj linku własnego sklepu, a nie adresu z przykładu.', channel],
      ...feeds[channel],
    ],
    check: 'Po pierwszym pobraniu sprawdź raport importu w serwisie i porównaj cenę, zdjęcie oraz dostępność kilku ofert ze sklepem.',
    help: 'Jeśli pobranie nie działa, otwórz adres pliku w oknie prywatnym. Sprawdź, czy sklep jest opublikowany, a produkty są dostępne do zakupu.',
  };
}
