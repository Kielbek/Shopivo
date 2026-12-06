/**
 * What the platform does, one page per area (/platforma/<slug>). Every point describes something the panel and the
 * store really do today (see docs/PROGRESS.md); "Dobrze wiedzieć" names the honest limits. Links lead only to pages and
 * integration guides that exist.
 */

export interface FeaturePoint { title: string; text: string; }

export interface PlatformFeature {
  slug: string;
  /** Name in the menu and on cards. */
  name: string;
  /** One line in the header menu. */
  menu: string;
  /** Column of the header menu. */
  group: 'design' | 'sell' | 'grow';
  /** SVG path (24×24, stroked) for the icon. */
  icon: string;
  eyebrow: string;
  title: string;
  lead: string;
  /** A real picture of the panel or the store (in /_sklepo/), when there is one. */
  image?: { src: string; width: number; height: number; alt: string };
  points: FeaturePoint[];
  steps: FeaturePoint[];
  limits: string[];
  /** Slugs of integration guides that belong here. */
  integrations: string[];
}

export const FEATURE_GROUPS: { code: PlatformFeature['group']; label: string }[] = [
  { code: 'design', label: 'Zaprojektuj sklep' },
  { code: 'sell', label: 'Prowadź sprzedaż' },
  { code: 'grow', label: 'Rozwijaj biznes' },
];

export const PLATFORM_FEATURES: PlatformFeature[] = [
  {
    slug: 'edytor-wygladu', name: 'Edytor wyglądu', menu: 'Sekcje, kolory i podgląd na telefonie', group: 'design',
    icon: 'M4 5h16v11H4zM8 20h8M12 16v4M8 9h5M8 12h8',
    eyebrow: 'Edytor wyglądu i szablony', title: 'Zaprojektuj sklep po swojemu.',
    lead: 'Wybierz szablon, a potem układaj sekcje strony głównej, zmieniaj teksty, zdjęcia i kolory. Zmiany widzisz od razu — na komputerze i telefonie — i publikujesz, kiedy są gotowe.',
    image: { src: '/_sklepo/builder.webp', width: 1623, height: 879, alt: 'Edytor wyglądu sklepu: lista sekcji, podgląd strony i ustawienia stylu' },
    points: [
      { title: 'Gotowe szablony', text: 'Szablony dla różnych branż z przykładowymi produktami — od razu widzisz, jak będzie wyglądał sklep. Każdy jest dostępny w każdym planie.' },
      { title: 'Sekcje do ułożenia', text: 'Dodajesz sekcje z podglądem (slider, produkty, kategorie, baner kampanii, odliczanie, newsletter, FAQ…), zmieniasz ich kolejność i ukrywasz.' },
      { title: 'Kolory sklepu i sekcji', text: 'Paleta całego sklepu albo osobne kolory jednej sekcji. Przyciski zawsze zachowują czytelny kontrast.' },
      { title: 'Podgląd na telefonie', text: 'Przełączasz podgląd między komputerem a telefonem bez wychodzenia z edytora.' },
      { title: 'Szkic i publikacja', text: 'Pracujesz na szkicu; klienci widzą zmiany dopiero po publikacji. Poprzednie wersje zostają w historii.' },
      { title: 'Sekcje połączone z panelem', text: 'Baner kampanii pokazuje się sam, gdy trwa promocja, odliczanie bierze datę premiery produktu, a pasek darmowej dostawy — próg z ustawień wysyłki.' },
    ],
    steps: [
      { title: 'Wybierz szablon', text: 'W galerii szablonów obejrzyj podgląd i wybierz ten, który pasuje do Twojej marki.' },
      { title: 'Ułóż stronę główną', text: 'Dodaj sekcje, wpisz teksty, podmień zdjęcia i dobierz kolory.' },
      { title: 'Sprawdź na telefonie', text: 'Przełącz podgląd i zobacz sklep tak, jak zobaczą go klienci w telefonie.' },
      { title: 'Opublikuj', text: 'Jedno kliknięcie — i nowy wygląd jest w sklepie.' },
    ],
    limits: ['Edytor zmienia układ, treści i kolory szablonu — nie edytujesz w nim kodu HTML ani CSS.'],
    integrations: [],
  },
  {
    slug: 'produkty-i-magazyn', name: 'Produkty i magazyn', menu: 'Warianty, stany i drzewo kategorii', group: 'sell',
    icon: 'M3 8l9-5 9 5-9 5zM3 8v8l9 5 9-5V8M12 13v8',
    eyebrow: 'Katalog produktów', title: 'Produkty, warianty i magazyn w jednym miejscu.',
    lead: 'Dodawaj produkty ze zdjęciami i opisem, twórz warianty z gotowych zestawów dla Twojej branży i pilnuj stanów — sklep nie sprzeda towaru, którego nie masz.',
    image: { src: '/_sklepo/platforma/produkty.webp', width: 1600, height: 1058, alt: 'Edytor nowego produktu w panelu Sklepo: nazwa, opis, zdjęcia, status, premiera i organizacja' },
    points: [
      { title: 'Warianty bez przepisywania', text: 'Rozmiary, kolory, pojemności czy materiały wybierasz z gotowych zestawów dla branży — kombinacje wariantów tworzą się same.' },
      { title: 'Zdjęcia przeciągnij i upuść', text: 'Wiele zdjęć naraz, kolejność ustawiasz przeciąganiem. Zdjęcia z telefonu zapisują się prosto.' },
      { title: 'Opis z formatowaniem', text: 'Nagłówki, pogrubienia, listy i linki — wklejony tekst nie przenosi obcego formatowania.' },
      { title: 'Cena, zysk i marża', text: 'Obok ceny wpisujesz koszt zakupu, a panel liczy zysk i marżę. Cena przed obniżką z informacją wymaganą przez dyrektywę Omnibus.' },
      { title: 'Magazyn i rezerwacje', text: 'Stany per wariant, rezerwacje w trakcie zamówienia, korekty z powodem i autorem, dziennik ruchów i lista niskich stanów.' },
      { title: 'Kategorie, marki i akcje masowe', text: 'Drzewo kategorii z kategoriami startowymi dla branży, marki, duplikowanie produktów, akcje na wielu produktach i eksport CSV.' },
    ],
    steps: [
      { title: 'Dodaj produkt', text: 'Nazwa, zdjęcia, opis i cena — SEO uzupełni się samo.' },
      { title: 'Ustaw warianty', text: 'Wybierz opcje z zestawu dla branży albo wpisz własne.' },
      { title: 'Uzupełnij stany', text: 'Wpisz liczbę sztuk; sprzedaż i zwroty zmienią ją same.' },
      { title: 'Zaplanuj premierę (opcjonalnie)', text: 'Produkt może pojawić się w sklepie z licznikiem i ruszyć o wybranej godzinie.' },
    ],
    limits: ['Liczba produktów zależy od planu — limity znajdziesz w cenniku.'],
    integrations: ['baselinker', 'allegro'],
  },
  {
    slug: 'zamowienia-i-wysylka', name: 'Zamówienia i wysyłka', menu: 'Płatności, etykiety i śledzenie', group: 'sell',
    icon: 'M3 7h11v9H3zM14 10h4l3 3v3h-7M6.5 19a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM17.5 19a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z',
    eyebrow: 'Obsługa zamówień', title: 'Od zamówienia do paczki u klienta.',
    lead: 'Zamówienia, płatności i przesyłki obsługujesz w jednym panelu — także na telefonie. Status płatności zmienia się sam, a etykietę kuriera tworzysz jednym kliknięciem.',
    image: { src: '/_sklepo/dashboard.webp', width: 1659, height: 828, alt: 'Panel sklepu na laptopie i lista zamówień na telefonie' },
    points: [
      { title: 'Płatności online i tradycyjne', text: 'BLIK, karty i szybkie przelewy przez Twojego operatora, a także przelew tradycyjny i pobranie. Nieopłacone przelewy anulują się same po terminie.' },
      { title: 'Kurierzy i punkty odbioru', text: 'InPost bezpośrednio albo wielu kurierów przez Furgonetkę lub Apaczkę. Klient wybiera punkt na mapie w koszyku.' },
      { title: 'Etykiety i śledzenie', text: 'Przesyłka i etykieta PDF z poziomu zamówienia, numer do śledzenia trafia do zamówienia i do klienta.' },
      { title: 'Darmowa dostawa od progu', text: 'Próg ustawiasz w jednym miejscu — koszyk pokazuje klientowi, ile mu brakuje.' },
      { title: 'Statusy i e-maile', text: 'Opłacone → wysłane → zrealizowane; klient dostaje e-mail przy każdej zmianie, Ty — przy nowym zamówieniu.' },
      { title: 'Zamówienia ręczne', text: 'Zamówienie z telefonu albo od stałego klienta dodasz w panelu, z tym samym liczeniem VAT i rabatów.' },
    ],
    steps: [
      { title: 'Podłącz płatności', text: 'Wybierz operatora (Stripe, Przelewy24, PayU albo Tpay) i połącz konto.' },
      { title: 'Ustaw dostawę', text: 'Podłącz kuriera, zaznacz usługi i ceny, ustaw próg darmowej dostawy.' },
      { title: 'Przyjmuj zamówienia', text: 'Nowe zamówienia widzisz w panelu i w e-mailu.' },
      { title: 'Wyślij paczkę', text: 'Utwórz przesyłkę, wydrukuj etykietę — klient dostanie numer do śledzenia.' },
    ],
    limits: ['Sklep ma jednego operatora płatności online naraz.', 'Płatności i przesyłki wymagają Twoich kont u operatorów i kurierów — Sklepo nie pośredniczy w pieniądzach.'],
    integrations: ['stripe', 'przelewy24', 'payu', 'tpay', 'inpost', 'furgonetka', 'apaczka', 'fakturownia'],
  },
  {
    slug: 'zwroty-i-reklamacje', name: 'Zwroty i reklamacje', menu: 'Zgłoszenia klientów w jednym miejscu', group: 'sell',
    icon: 'M4 12a8 8 0 1 0 3-6.2M4 4v4h4',
    eyebrow: 'Zwroty i reklamacje', title: 'Zwroty bez maili w tę i z powrotem.',
    lead: 'Klient zgłasza zwrot albo reklamację ze strony zamówienia w swoim koncie, a Ty przyjmujesz ją lub odrzucasz w panelu. Obie strony dostają e-mail przy każdej zmianie.',
    image: { src: '/_sklepo/platforma/zwroty.webp', width: 1600, height: 1058, alt: 'Zwroty i reklamacje w panelu Sklepo: zakładki statusów i lista zgłoszeń' },
    points: [
      { title: 'Zgłoszenie z konta klienta', text: 'Klient wybiera produkty i liczbę sztuk, rodzaj zgłoszenia, opisuje wadę i podaje rachunek do zwrotu pieniędzy.' },
      { title: 'Terminy z przepisów', text: 'Zwrot do 14 dni od doręczenia, reklamacja do 2 lat od wysyłki — po terminie formularz się nie otworzy.' },
      { title: 'Decyzja w panelu', text: 'Przyjmujesz albo odrzucasz zgłoszenie z wiadomością dla klienta, a potem je kończysz.' },
      { title: 'Status dla klienta', text: 'W zakładce „Zwroty i reklamacje” klient widzi status i Twoją odpowiedź.' },
      { title: 'Powiadomienia e-mail', text: 'Ty dostajesz e-mail o nowym zgłoszeniu, klient — przy każdej zmianie statusu.' },
      { title: 'Wzór odstąpienia od umowy', text: 'Polityka zwrotów ze wzorem formularza odstąpienia powstaje z danych Twojej firmy.' },
    ],
    steps: [
      { title: 'Klient zgłasza', text: 'Ze strony zamówienia w swoim koncie.' },
      { title: 'Dostajesz e-mail', text: 'Zgłoszenie czeka w panelu w „Zwrotach i reklamacjach”.' },
      { title: 'Decydujesz', text: 'Przyjmij albo odrzuć z wiadomością.' },
      { title: 'Kończysz', text: 'Po odebraniu towaru i zwrocie pieniędzy zamknij zgłoszenie.' },
    ],
    limits: ['Pieniądze za zwrot oddajesz w panelu swojego operatora płatności, a w zamówieniu oznaczasz „Zwrócono”.'],
    integrations: [],
  },
  {
    slug: 'klienci-i-opinie', name: 'Klienci i opinie', menu: 'Konta klientów, opinie i newsletter', group: 'sell',
    icon: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM3 20a6 6 0 0 1 12 0M16 4.5a3.5 3.5 0 0 1 0 6.5M18 14a5 5 0 0 1 3 6',
    eyebrow: 'Klienci', title: 'Klienci, którzy wracają.',
    lead: 'Konta klientów z historią zamówień i ulubionymi, opinie tylko od kupujących, newsletter z potwierdzeniem zapisu i lista klientów z tagami w panelu.',
    image: { src: '/_sklepo/platforma/opinie.webp', width: 1600, height: 1058, alt: 'Opinie w panelu Sklepo: moderacja opinii z przypomnieniem o zasadach' },
    points: [
      { title: 'Konta klientów', text: 'Rejestracja z potwierdzeniem e-maila, historia zamówień, adresy, ulubione na każdym urządzeniu. Logowanie przez Google, jeśli je włączysz.' },
      { title: 'Opinie zweryfikowane', text: 'Opinię wystawia tylko kupujący — po realizacji zamówienia dostaje link. Karta produktu pokazuje średnią, rozkład ocen i „Zweryfikowany zakup”.' },
      { title: 'Moderacja i odpowiedzi', text: 'Opinie czekają na moderację; możesz publicznie odpowiedzieć. Negatywnych opinii nie wolno ukrywać tylko dlatego, że są negatywne — panel o tym przypomina.' },
      { title: 'Newsletter z potwierdzeniem', text: 'Zapis z potwierdzeniem e-mailem (double opt-in) i eksport listy subskrybentów.' },
      { title: 'Lista klientów', text: 'Tagi, filtr, notatki, zgody z datą i źródłem, import i eksport CSV.' },
      { title: 'Polecane produkty', text: 'Bestsellery, „Często kupowane razem” z prawdziwych zamówień i podpowiedzi w koszyku do progu darmowej dostawy.' },
    ],
    steps: [
      { title: 'Klient zakłada konto', text: 'Przy zakupie albo przez Google.' },
      { title: 'Kupuje i ocenia', text: 'Po realizacji zamówienia dostaje link do opinii.' },
      { title: 'Ty moderujesz', text: 'Publikujesz opinię i możesz odpowiedzieć.' },
      { title: 'Wraca', text: 'Z newslettera, ulubionych albo poleceń w sklepie.' },
    ],
    limits: ['E-maile do klientów wysyłamy po polsku.', 'Sklep nie zbiera jeszcze statystyk odwiedzin.'],
    integrations: ['logowanie-google'],
  },
  {
    slug: 'promocje-i-rabaty', name: 'Promocje i rabaty', menu: 'Promocje czasowe, kody i Omnibus', group: 'grow',
    icon: 'M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8zM7.5 7.5h.01',
    eyebrow: 'Promocje i rabaty', title: 'Promocje, które same się zaczynają i kończą.',
    lead: 'Zaplanuj Black Week z wyprzedzeniem, daj kod rabatowy dla newslettera albo darmową dostawę od kwoty. Ceny zmieniają się co do sekundy, a najniższa cena z 30 dni liczy się sama.',
    image: { src: '/_sklepo/platforma/promocje.webp', width: 1600, height: 1058, alt: 'Nowa promocja w panelu Sklepo: rabat −20%, cały sklep, podsumowanie ceny z Omnibus i grafika promocji' },
    points: [
      { title: 'Promocje czasowe', text: 'Procent albo kwota na cały sklep, kategorie lub wybrane produkty — każdy może mieć własny rabat. Start i koniec co do sekundy.' },
      { title: 'Kalendarz okazji', text: 'Black Friday, 11.11, Mikołajki, Walentynki, Dzień Matki i inne okazje z podpowiedzią nazwy i grafiką promocji do pobrania.' },
      { title: 'Kody rabatowe', text: 'Obniżka produktów, kwoty zamówienia, „Kup X, odbierz Y” i darmowa wysyłka, z limitem użyć, minimalną kwotą i „raz na klienta”.' },
      { title: 'Rabat automatyczny', text: 'Bez kodu — nalicza się sam w koszyku, który spełnia warunki, z tytułem widocznym dla klienta.' },
      { title: 'Omnibus bez liczenia', text: 'Przy promocji sklep pokazuje najniższą cenę z 30 dni przed obniżką — liczoną z historii cen, także po wcześniejszych promocjach.' },
      { title: 'Premiery produktów', text: 'Zapowiedź z licznikiem i sprzedaż od wybranej godziny — serwer nie przyjmie zamówienia przed czasem.' },
    ],
    steps: [
      { title: 'Wybierz okazję', text: 'Z kalendarza albo własną nazwę.' },
      { title: 'Ustaw rabat i produkty', text: 'Panel pokaże przykładową cenę przed i po.' },
      { title: 'Zaplanuj termin', text: 'Promocja ruszy i skończy się sama.' },
      { title: 'Pokaż w sklepie', text: 'Baner kampanii z odliczaniem jednym kliknięciem.' },
    ],
    limits: ['W koszyku działa jeden rabat: wpisany kod albo najkorzystniejszy rabat automatyczny.', 'Trwającej promocji nie można przepisać na inny rabat — to chroni poprawność ceny Omnibus.'],
    integrations: [],
  },
  {
    slug: 'seo-i-marketing', name: 'SEO i marketing', menu: 'Podgląd w Google, feedy i blog', group: 'grow',
    icon: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4',
    eyebrow: 'SEO i marketing', title: 'Nie tylko otwórz sklep. Daj się znaleźć.',
    lead: 'Tytuły i opisy dla Google uzupełniają się same, a podgląd wyniku wyszukiwania widzisz przy każdym produkcie. Mapa strony, przekierowania i pliki produktowe działają od razu.',
    points: [
      { title: 'Podgląd wyniku w Google', text: 'Tytuł i opis strony uzupełniają się z nazwy i opisu — poprawisz je, widząc, jak wynik będzie wyglądał w Google.' },
      { title: 'Przekierowania 301', text: 'Zmieniasz adres produktu, kategorii albo wpisu — stary adres przekierowuje sam. Ręczne przekierowania dodasz w panelu.' },
      { title: 'Mapa strony i dane produktu', text: 'Mapa strony i dane strukturalne produktu oraz opinii, które Google rozumie.' },
      { title: 'Pliki produktowe', text: 'Google Zakupy, Facebook i Instagram, Ceneo — plik z aktualnymi cenami i stanami tworzy się sam.' },
      { title: 'Strony i blog', text: 'Strony informacyjne i wpisy bloga w edytorze jak w edytorze tekstu, z podglądem i SEO.' },
      { title: 'Newsletter i polecanie', text: 'Zapisy z potwierdzeniem i sekcje polecanych produktów na stronie głównej i w koszyku.' },
    ],
    steps: [
      { title: 'Opisz produkty', text: 'SEO uzupełni się samo — sprawdź podgląd.' },
      { title: 'Opublikuj sklep', text: 'Mapa strony i pliki produktowe działają od razu.' },
      { title: 'Podłącz kanały', text: 'Google Zakupy, Meta albo Ceneo — wklej link do pliku.' },
      { title: 'Pisz na blogu', text: 'Poradniki ściągają klientów z wyszukiwarki.' },
    ],
    limits: ['Sklep nie zbiera jeszcze statystyk odwiedzin ani konwersji.'],
    integrations: ['google-merchant', 'meta', 'ceneo'],
  },
  {
    slug: 'przeglad-sprzedazy', name: 'Przegląd sprzedaży', menu: 'Przychód, zamówienia i bestsellery', group: 'grow',
    icon: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
    eyebrow: 'Raporty', title: 'Wiesz, jak idzie sprzedaż.',
    lead: 'Przychód, zamówienia i średnia wartość koszyka za dowolny okres, z porównaniem do poprzedniego — na jednym ekranie.',
    points: [
      { title: 'Dowolny okres', text: 'Dziś, 7, 30, 90 dni, miesiąc, rok albo własny zakres z kalendarza.' },
      { title: 'Porównanie', text: 'Z poprzednim okresem tej samej długości albo z tymi samymi dniami rok wcześniej.' },
      { title: 'Wskaźniki ze zmianą', text: 'Przychód, zamówienia i średnia wartość zamówienia ze strzałką zmiany.' },
      { title: 'Szczegóły okresu', text: 'Sprzedane sztuki, rabaty, nowi klienci, porzucone koszyki, zwroty i anulowane zamówienia.' },
      { title: 'Najlepiej sprzedające się', text: 'Ranking produktów w wybranym okresie.' },
      { title: 'Niskie stany', text: 'Produkty, które zaraz się skończą — zanim klient zobaczy „brak”.' },
    ],
    steps: [
      { title: 'Otwórz Przegląd', text: 'To pierwszy ekran panelu sklepu.' },
      { title: 'Wybierz okres', text: 'Gotowy zakres albo własny.' },
      { title: 'Porównaj', text: 'Z poprzednim okresem albo rokiem wcześniej.' },
      { title: 'Działaj', text: 'Uzupełnij stany bestsellerów albo zaplanuj promocję.' },
    ],
    limits: ['Raporty liczą zamówienia — sklep nie zbiera jeszcze statystyk odwiedzin i współczynnika konwersji.'],
    integrations: [],
  },
];

export function featureBySlug(slug: string | null | undefined): PlatformFeature | null {
  return PLATFORM_FEATURES.find((f) => f.slug === slug) ?? null;
}
