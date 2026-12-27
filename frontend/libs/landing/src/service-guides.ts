/** Public help. Screenshots use the merchant dashboard components with demo responses. */
// Reserve image space so deep links to later steps stay in view during lazy loading.
export const guideImageHeights: Record<string, number> = {
  'help-codes': 424, 'help-newsletter': 423, 'help-sale': 465, 'help-seo': 799,
  'help-catalog': 443, 'help-product': 567, 'help-options': 979,
  allegro: 383, apaczka: 403, baselinker: 494, ceneo: 277, couriers: 1022, enabled: 194,
  fakturownia: 865, furgonetka: 264, 'google-merchant': 277, inpost: 403, list: 770, meta: 277,
  payment: 131, payu: 642, przelewy24: 642, ship: 1251, stripe: 203, tpay: 508,
};
type Step = [title: string, instruction: string, screenshot?: string, action?: [label: string, url: string]];
export interface Guide {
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
const paymentSetup: Record<string, Step[]> = {
  payu: [
    ['Wybierz sklep w PayU', 'W panelu menedżerskim PayU przejdź do **Płatności elektroniczne → Moje sklepy**. Przy właściwym sklepie kliknij **Punkty płatności**.', 'payu-pos'],
    ['Odczytaj klucze punktu płatności', 'Otwórz punkt **REST API** dla tego sklepu. W sekcji **Klucze konfiguracji** odszukaj **pos_id**, **Drugi klucz (MD5)**, **client_id** i **client_secret**. Użyj ikony oka, aby odczytać ukryte wartości. Wszystkie dane muszą pochodzić z tego samego punktu.', 'payu-klucze'],
  ],
  przelewy24: [
    ['Otwórz dane konta Przelewy24', 'Zaloguj się do panelu transakcyjnego. Wybierz **Moje konto → Moje dane** i otwórz **Dane konta → Ustawienia**. Sprawdź identyfikator sprzedawcy oraz identyfikator punktu, jeżeli korzystasz z kilku punktów sprzedaży.', 'p24-klucze'],
    ['Rozróżnij klucz CRC i klucz API', 'W sekcji **Dane API i konfiguracja** odczytaj **Klucz do CRC**. Przy **Klucz API** kliknij **pokaż**. W starszej wersji panelu może nosić nazwę **Klucz do raportów**. Skopiuj te wartości osobno. Nie generuj nowego klucza, jeżeli obecny obsługuje inne połączenie.'],
  ],
  tpay: [
    ['Otwórz klucze Open API', 'Zaloguj się do **Panelu Akceptanta** i wybierz **Integracja → API**. Znajdź sekcję **Klucze do Open API**. Jeśli masz już parę kluczy przeznaczoną dla tego sklepu i bezpiecznie zapisany sekret, możesz z niej skorzystać.', undefined, ['Otwórz Panel Akceptanta', 'https://panel.tpay.com/']],
    ['Dodaj i skopiuj klucz', 'Aby utworzyć nową parę, kliknij **Dodaj nowy klucz**. Skopiuj **Client ID** oraz **Secret** i wklej je do odpowiednich pól w Sklepoo. Hasło jest widoczne tylko przy pierwszym wygenerowaniu. Nie zamykaj okna przed skopiowaniem obu wartości.', undefined, ['Instrukcja autoryzacji Tpay', 'https://docs-api.tpay.com/pl/first-steps/authorization/']],
    ['Sprawdź ustawienia powiadomień', 'Wybierz **Ustawienia → Powiadomienia → URL do powiadomień**. Sprawdź opcję **Zezwól na nadpisanie adresu URL powiadomienia**. Umożliwia ona przekazanie adresu przez sklep. Przed zmianą na współdzielonym koncie sprawdź wymagania pozostałych integracji.', 'tpay-url'],
  ],
};
const apaczkaSteps: Step[] = [
  ['Dodaj integrację w Apaczce', 'Zaloguj się do Apaczki i przejdź do zakładki **Web API**. W sekcji **REST API** kliknij **Dodaj integrację**. Wpisz nazwę sklepu i zatwierdź przyciskiem **Dodaj integrację**.', 'apaczka-dodaj'],
  ['Skopiuj App Secret przed zamknięciem', 'W oknie **Twój klucz App Secret** kliknij **Kopiuj do schowka** i wklej wartość w **App Secret** w Sklepoo. Klucz wyświetla się tylko raz. Dopiero po skopiowaniu zamknij okno.', 'apaczka-secret'],
  ['Znajdź App ID', 'Wróć do listy **REST API**. Przy nazwie dodanej integracji znajdź kolumnę **App ID** i skopiuj identyfikator. Nie resetuj sekretu działającego połączenia, ponieważ stary klucz przestanie działać.', 'apaczka-id'],
  ['Sprawdź połączenie w Sklepoo', 'Uzupełnij **App ID** przy wklejonym już **App Secret**. Włącz środowisko testowe tylko dla kluczy sandbox. Kliknij **Zapisz i sprawdź połączenie**.', 'apaczka'],
];
const furgonetkaSteps: Step[] = [
  ['Rozpocznij łączenie', 'Zaznacz **Konto testowe** tylko wtedy, gdy masz takie konto. Kliknij **Połącz konto**. Otworzy się strona Furgonetki.', 'furgonetka'],
  ['Zaloguj się u brokera', 'W oknie Furgonetki wpisz e-mail lub numer telefonu i kliknij **Przejdź dalej**, albo użyj metody, którą zwykle się logujesz. Hasło wpisuj wyłącznie u operatora.', 'furgonetka-login'],
  ['Potwierdź dostęp', 'Jeśli dopiero zakładasz konto, przepisz kod weryfikacyjny z wiadomości w oknie Furgonetki. Po zalogowaniu sprawdź konto, zatwierdź połączenie ze sklepem i wróć do Sklepoo.', 'furgonetka-kod'],
];
const brokers: Step[] = [
  ['Wybierz usługi przewoźnika', 'Po autoryzacji otwórz **Wybierz kurierów** lub **Kurierzy i ceny**. Jeśli lista otworzyła się sama, przejdź od razu do właściwego przewoźnika. Zaznacz **Kurier pod drzwi** lub **Dostawa do punktu / paczkomatu**, zależnie od oferty. Na zrzucie widać przykład z Furgonetki.', 'couriers'],
  ['Ustal cenę i nazwę w koszyku', 'Wpisz kwotę w polu **Cena (brutto)** i sprawdź **Nazwę w sklepie**. Zachowaj zaznaczenie pozostałych usług, których nadal potrzebujesz. Kliknij **Zapisz kurierów**. Sklepoo utworzy sposoby dostawy dla wybranych usług.'],
];
const brokerCheck = 'Otwórz Ustawienia → Wysyłka i dostawa. Sprawdź nazwy i ceny, a następnie dodaj produkt fizyczny do koszyka i przejdź do wyboru dostawy.';
const brokerHelp = 'Jeśli lista jest pusta, sprawdź aktywne usługi na koncie brokera. Włącz potrzebnego przewoźnika u brokera i ponownie otwórz listę w Sklepoo.';
const feeds: Record<string, Step[]> = {
  'google-merchant': [
    ['Otwórz Merchant Center', 'Wybierz konto swojej firmy. W sekcji **Produkty → Wszystkie produkty** kliknij **Dodaj produkty**. Jeśli korzystasz z widoku źródeł danych, wybierz **Dodaj źródło**.', 'google-produkty', ['Otwórz Merchant Center', 'https://merchants.google.com/']],
    ['Wklej adres i ustaw pobieranie', 'Wybierz **Dodaj produkty z pliku → Podaj link do pliku**. Wklej adres ze Sklepoo. Przy harmonogramie wybierz codzienne pobieranie. Dla oferty krajowej sprawdź kraj i język, po czym kliknij **Dalej**. Koszty dostawy ustawisz w sekcji **Dostawa i zwroty**.', 'google-plik'],
  ],
  meta: [
    ['Wybierz źródło danych w Meta', 'W **Commerce Managerze** otwórz katalog swojej firmy. Wybierz **Katalog → Źródła danych → Dodaj produkty**. Zaznacz **Lista danych (Data feed)** i kliknij **Dalej**.', 'meta-zrodla', ['Otwórz Commerce Managera', 'https://business.facebook.com/commerce/']],
    ['Podaj link do katalogu', 'Wybierz **Użyj adresu URL (Use a URL)**, a następnie wklej link skopiowany ze Sklepoo. Plik jest publiczny, więc nie wpisuj tutaj loginu ani hasła do panelu. Kliknij **Dalej**.', 'meta-url'],
    ['Zaplanuj aktualizacje', 'Sprawdź nazwę źródła i walutę swojej oferty. W części **Harmonogram (Data feed schedule)** wybierz codzienne pobieranie, godzinę i strefę czasową. Kliknij **Prześlij (Upload)**. Facebook i Instagram mogą korzystać z jednego katalogu Meta.', 'meta-harmonogram'],
  ],
  ceneo: [
    ['Dodaj adres w Ceneo', 'Zaloguj się do panelu sklepu w Ceneo. Przejdź do **Zarządzanie sklepem → Aktualizacja oferty → Ustawienia**. W sekcji **Plik źródłowy** wklej adres XML ze Sklepoo i kliknij **Wyślij link**. Jeśli masz już źródło ofert, sprawdź je przed zastąpieniem.', 'ceneo-plik', ['Otwórz panel Ceneo', 'https://shops.ceneo.pl/']],
    ['Przypisz kategorie', 'Po pobraniu pliku dopasuj kategorie sklepu do kategorii Ceneo. Serwis sam pobiera aktualizacje, więc nie musisz ponownie wysyłać pliku po każdej zmianie ceny.'],
  ],
};
export function serviceGuide(code: string, name: string, group: string): Guide {
  if (code === 'inpost') return {
    prepare: 'Przygotuj dostęp do Managera Paczek i ustawień sklepu. Otwórz oba panele w osobnych kartach, żeby od razu wkleić ID organizacji i token ShipX.',
    steps: [
      openTile(name, 'list'),
      ['Otwórz dane firmy w InPost', 'W nowej karcie zaloguj się do **Managera Paczek**. Wybierz **Moje konto → Dane**. Uzupełnij adres firmy i dane do faktury. Następnie otwórz **Moje konto → API**. Dla środowiska testowego użyj osobnego konta sandbox.', 'inpost-menu', ['Otwórz Managera Paczek', 'https://manager.paczkomaty.pl/auth/login']],
      ['Rozwiń API ShipX', 'Jeżeli masz już token przeznaczony dla tego sklepu, przejdź do kopiowania danych. Aby utworzyć nowy, rozwiń **API ShipX** i kliknij **Generuj**. Sekcja **Geowidget** służy do obsługi mapy i ma osobny token.', 'inpost-generuj'],
      ['Wybierz zakres usług', 'Masz umowę kurierską? Zaznacz **Posiadam umowę na usługi kurierskie** i podaj numer klienta z umowy. Jeżeli korzystasz wyłącznie z usług paczkomatowych, pozostaw pole odznaczone. Kliknij **Generuj**.', 'inpost-umowa'],
      ['Skopiuj ID organizacji', 'Rozwiń **Ustawienia organizacji**. Przy **ID organizacji** kliknij **Kopiuj** i wklej liczbę w pole **ID organizacji** w Sklepoo. Numer klienta z umowy jest innym identyfikatorem.', 'inpost-id'],
      ['Odczytaj token ShipX', 'Wróć do **API ShipX** i kliknij **Pokaż token** przy właściwym wpisie. Skopiuj cały token, przełącz się do Sklepoo i wklej go w **Token API ShipX**. Nie przesyłaj go w wiadomości ani na zrzucie ekranu.', 'inpost-token'],
      ['Zapisz i sprawdź połączenie', 'Sprawdź oba pola w sekcji **Dane konta InPost**. **Środowisko testowe (sandbox)** włącz tylko dla danych testowych. Kliknij **Zapisz i sprawdź połączenie**.', 'inpost'],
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
      ['Uruchom kreator Stripe', 'Kliknij **Połącz ze Stripe**. Jeśli masz konto, zaloguj się i wybierz właściwą firmę. W przeciwnym razie zacznij rejestrację w kreatorze.', 'stripe'],
      ['Uzupełnij profil firmy w Stripe', 'W kroku **Business details** wpisz dane firmy i adres sklepu. Przejdź do danych rachunku do wypłat, uzupełnij wymagane informacje i sprawdź podsumowanie przed zatwierdzeniem. Zakres formularza zależy od kraju i typu działalności. Po zatwierdzeniu wróć do Sklepoo.', 'stripe-firma'],
      ['Sprawdź weryfikację', 'Po powrocie do Sklepoo kliknij **Sprawdź status**. Jeśli widzisz **Dokończ zakładanie konta**, otwórz kreator i uzupełnij brakujące dane.'],
      ['Włącz płatności', 'Po zatwierdzeniu konta sprawdź, czy to właściwy sklep. Kliknij **Włącz w sklepie**. Poczekaj na status **Włączone w sklepie**.'],
    ],
    check: 'Przejdź do płatności w koszyku i sprawdź, czy możesz wybrać Stripe. Nie zatwierdzaj rzeczywistej transakcji podczas sprawdzania dostępności.',
    help: 'Jeżeli weryfikacja nadal trwa, sprawdź powiadomienia na koncie Stripe. Dostęp do wypłat i płatności może wymagać dodatkowych dokumentów.',
  };
  if (group === 'platnosci') return {
    prepare: keys[code],
    steps: [
      openTile(name),
      ...paymentSetup[code],
      ['Wpisz dane operatora', `W sekcji **Dane konta ${name}** wklej wartości w odpowiadające im pola. Do prób użyj danych testowych i pozostaw **Tryb testowy (sandbox)** włączony. Jeśli w sklepie działa już inny operator, zapisanie danych go zastąpi.`, code],
      ['Sprawdź połączenie', 'Kliknij **Zapisz dane**, następnie **Sprawdź połączenie**. Zaczekaj na status **Gotowe do włączenia**.'],
      ['Włącz i przetestuj płatności', 'Wyłącznie w sklepie testowym kliknij **Włącz w sklepie**. Po udanej próbie do uruchomienia sprzedaży użyj kluczy produkcyjnych, wyłącz sandbox, ponownie zapisz dane, sprawdź połączenie i włącz płatności.', 'payment'],
    ], check: payCheck, help: operatorHelp,
  };
  if (group === 'metody') return {
    prepare: `Sprawdź u operatora, czy ${name} jest dostępne dla Twojego konta, kraju i waluty. Ta metoda nie ma osobnego kafelka w Sklepoo.`,
    steps: [
      ['Znajdź swojego operatora', 'Wybierz **Ustawienia → Integracje → Płatności**. Otwórz kafelek operatora obsługującego płatności w Twoim sklepie. Jeśli go jeszcze nie masz, wybierz operatora z listy pod instrukcją i skonfiguruj konto.'],
      ['Sprawdź metodę u operatora', `W PayU wybierz **Moje sklepy → Punkty płatności** i otwórz właściwy punkt. W **Dostępnych typach płatności** sprawdź pozycję **${code === 'visa' || code === 'mastercard' ? 'Karta płatnicza' : name}**. Kolumna **Autoodbiór** dotyczy odbierania wpłat. Aby potwierdzić dostępność ${name}, sprawdź warunki konta. Jeśli korzystasz z innego operatora, sprawdź jego ustawienia metod płatności.`, 'payu-metody', ['Metody płatności w Stripe', 'https://dashboard.stripe.com/settings/payment_methods']],
      ['Sprawdź status w Sklepoo', 'Wróć do kafelka operatora. Jeśli połączenie jest zweryfikowane i chcesz udostępnić płatności kupującym, kliknij **Włącz w sklepie**. Potwierdzeniem jest status **Włączone w sklepie**.', 'payment'],
    ],
    check: code === 'blik' ? 'W koszyku przejdź do płatności online. Poszukaj BLIKA wśród metod operatora. Do sprawdzenia dostępności nie potrzebujesz kodu z banku.'
      : code.endsWith('-pay') ? `Na urządzeniu z aktywnym portfelem ${name} i dodaną kartą sprawdź dostępne metody płatności. Nie zatwierdzaj obciążenia.`
      : `Wybierz płatność online i sprawdź, czy formularz operatora obsługuje karty ${name}. Nie wpisuj danych karty w ustawieniach sklepu.`,
    help: 'Metoda może pojawić się dopiero po przejściu na stronę operatora. Sprawdź też walutę, urządzenie, przeglądarkę oraz dostępność metody w wybranym środowisku.',
  };
  if (group === 'przewoznicy') return {
    prepare: `Aktywna usługa ${name} na koncie Furgonetki lub Apaczki. W Sklepoo wybierasz przewoźnika na koncie brokera.`,
    steps: [
      ['Otwórz konto brokera', 'Przejdź do **Ustawienia → Integracje**. Wyszukaj **Furgonetka** lub **Apaczka** i kliknij odpowiedni kafelek.'],
      ['Jeśli korzystasz z Furgonetki', 'Jeśli masz już aktywne konto brokera w Sklepoo, przejdź do wyboru usług. Dla **Furgonetki** kliknij **Połącz konto**, zaloguj się w oknie operatora i zatwierdź dostęp. Jeśli korzystasz z Apaczki, pomiń logowanie do Furgonetki.', 'furgonetka-login', ['Pełna instrukcja Furgonetki', '/integracje/furgonetka#konfiguracja']],
      ['Jeśli korzystasz z Apaczki', 'W panelu Apaczki otwórz **Web API → Dodaj integrację**. Nadaj połączeniu nazwę, skopiuj jednorazowo wyświetlony **App Secret** i odczytaj **App ID** z listy. Wklej oba klucze w Sklepoo i kliknij **Zapisz i sprawdź połączenie**.', 'apaczka-id', ['Pełna instrukcja Apaczki', '/integracje/apaczka#konfiguracja']],
      [`Znajdź ${name} na liście`, `Kliknij **Wybierz kurierów** lub **Kurierzy i ceny**. Odszukaj **${name}** i zaznacz dostępny rodzaj dostawy. Na zrzucie pokazujemy wybór usługi na przykładzie DHL w Furgonetce.`, 'couriers'],
      brokers[1],
    ], check: brokerCheck, help: brokerHelp,
  };
  if (code === 'apaczka' || code === 'furgonetka') return {
    prepare: code === 'apaczka' ? 'Dostęp do zakładki Web API w Apaczce. Otwórz oba panele w osobnych kartach.' : 'Dostęp do konta Furgonetki z aktywnymi usługami kurierskimi. Nie musisz kopiować kluczy API.',
    steps: [
      openTile(name),
      ...(code === 'apaczka' ? apaczkaSteps : furgonetkaSteps),
      ...brokers,
    ], check: brokerCheck, help: brokerHelp,
  };
  if (code === 'allegro') return {
    prepare: 'Konto firmowe na Allegro, domyślny cennik dostawy, warunki zwrotów i reklamacji oraz produkt z kodem EAN.',
    steps: [
      openTile(name),
      ['Sprawdź cennik w Allegro', 'Zaloguj się do konta sprzedawcy i wejdź w **Ustawienia dostawy → Cenniki dostaw**. Masz już właściwy cennik? Przejdź do łączenia konta. W przeciwnym razie kliknij **Dodaj nowy cennik**, wskaż kraj wysyłki i kliknij **Dalej**.', 'allegro-kraj'],
      ['Dokończ ustawienia dostawy', 'Sprawdź rynki sprzedaży i wybierz rodzaj cennika odpowiedni do przesyłek. Uzupełnij wymagane ustawienia, sprawdź podsumowanie i zapisz. Przygotuj również warunki zwrotów i reklamacji.', 'allegro-cennik'],
      ['Połącz konto sprzedawcy', 'Wróć do Sklepoo i kliknij **Połącz z Allegro**. W Allegro sprawdź login sprzedawcy oraz uprawnienia, o które prosi aplikacja. Po zatwierdzeniu dostępu sprawdź login obok statusu **Połączono**. Nie musisz generować własnego klucza API.', 'allegro'],
      ['Ustaw synchronizację', 'Jeżeli chcesz regularnie aktualizować ceny, stany i sprzedaż, włącz **Synchronizuj automatycznie co 15 minut**. Przycisk **Synchronizuj teraz** uruchamia pojedynczą aktualizację.'],
      ['Przygotuj pierwszą ofertę', 'W **Produktach** otwórz produkt z kodem EAN. Sprawdź cenę, dostępność oraz warunki na Allegro. Dopiero gdy chcesz opublikować ofertę, kliknij **Wystaw na Allegro**.'],
    ],
    check: 'Wróć do integracji i sprawdź nazwę konta oraz liczbę ofert ze sklepu. Do potwierdzenia samego połączenia nie musisz wystawiać produktu.',
    help: 'Jeżeli zamiast przycisku widzisz informację o niedostępności integracji, skontaktuj się z obsługą Sklepoo. Przy błędzie wystawiania sprawdź EAN i domyślne warunki sprzedaży.',
  };
  if (code === 'baselinker') return {
    prepare: 'Konto BaseLinker (Base), dostęp do API oraz katalog z grupą cenową i magazynem.',
    steps: [
      openTile(name),
      ['Otwórz zakładkę API w Base', 'Zaloguj się do Base. W menu konta wybierz **Moje konto → API**. Jeśli to pierwszy dostęp, wygeneruj token. Przy **Your API token** wybierz **Copy to clipboard**. Token daje dostęp do danych konta, dlatego wklej go wyłącznie w formularzu integracji.', 'base-api'],
      ['Połącz sklep z Base', 'Wróć do karty Sklepoo. Wklej skopiowaną wartość w **Token API BaseLinkera** i kliknij **Połącz**.', 'baselinker'],
      ['Wskaż katalog', 'Ustaw **Katalog w BaseLinkerze**, następnie **Grupę cenową** i **Magazyn**. W wybranych miejscach Sklepoo będzie aktualizować ceny i stany. Sprawdź je przed synchronizacją.'],
      ['Zapisz połączenie', 'Kliknij **Zapisz**. Gdy chcesz przesłać dane, wybierz **Synchronizuj teraz**. Aby uruchomić cykliczne aktualizacje, zaznacz **Synchronizuj automatycznie co 15 minut** i zapisz zmianę.'],
    ],
    check: 'Po synchronizacji porównaj cenę i dostępny stan jednego produktu z jego odpowiednikiem w wybranym magazynie BaseLinkera.',
    help: 'Jeśli nie widzisz magazynu lub grupy cenowej, sprawdź wybrany katalog i dostęp do niego na koncie, z którego pochodzi token.',
  };
  if (code === 'fakturownia') return {
    prepare: 'Adres konta w Fakturowni, dane sprzedawcy i dostęp do ustawień integracji.',
    steps: [
      openTile(name),
      ['Otwórz ustawienia w Fakturowni', 'Wybierz konto, dla którego chcesz wystawiać faktury. Kliknij **Ustawienia → Ustawienia konta → Integracja**. W sekcji **Kod autoryzacyjny API** wybierz **Zobacz APITokeny**.', 'fakturownia-integracja'],
      ['Dodaj osobny token', 'Na liście **Tokeny API** kliknij **Dodaj nowy Token**. Nie usuwaj istniejących tokenów używanych przez inne aplikacje.', 'fakturownia-lista'],
      ['Wybierz rodzaj i zapisz', 'W polu **Rodzaj** wybierz **Token**. W opisie możesz podać nazwę sklepu. Kliknij **Zapisz** i od razu skopiuj nową wartość. Fakturownia ukryje ją po pierwszym użyciu lub po 60 minutach, zależnie od tego, co nastąpi wcześniej.', 'fakturownia-typ'],
      ['Uzupełnij dane w Sklepoo', 'W polu **Adres konta** wpisz tylko pierwszą część adresu. Dla mojafirma.fakturownia.pl będzie to „mojafirma”. Kod wklej w **Token API**.', 'fakturownia'],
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
