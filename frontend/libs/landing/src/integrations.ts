/**
 * The integrations Sklepo really offers (the same list as the panel's Integracje — the merchant panel's
 * integration-catalog.ts, kept equal by its tests) with a step-by-step guide for each: what is needed, where the keys
 * are in the provider's panel and what to do in Sklepo's panel. Provider paths are the ones the panel's forms name.
 * Screenshots: real ones of Sklepo's panel (`/_sklepo/integracje/<slug>.webp`, only where `shot` is set).
 */

/** Column of the header menu. */
export type GuideGroup = 'payments' | 'shipping' | 'sell';

export interface GuideStep {
  /** Where the step happens: in Sklepo's panel or in the provider's. */
  where: 'sklepo' | 'provider';
  title: string;
  /** Plain text; **bold** marks names of menus, buttons and fields. */
  text: string;
}

export interface IntegrationGuide {
  slug: string;
  name: string;
  /** File in /_sklepo/brands/. */
  logo: string;
  group: GuideGroup;
  /** Category label shown on cards. */
  kind: string;
  /** One line in the header menu. */
  menu: string;
  summary: string;
  features: string[];
  requires: string[];
  /** Time the connection takes, as the panel says. */
  time: string;
  /** How it connects: sign-in (no keys) or keys copied from the provider. */
  method: string;
  steps: GuideStep[];
  tips: string[];
  /** The provider's site (where the account is made). */
  website: string;
  /** A real screenshot of the integration in Sklepo's panel exists. */
  shot?: boolean;
}

/** The header menu's columns. */
export const GUIDE_GROUPS: { code: GuideGroup; label: string }[] = [
  { code: 'payments', label: 'Płatności i faktury' },
  { code: 'shipping', label: 'Wysyłka i klienci' },
  { code: 'sell', label: 'Sprzedawaj więcej' },
];

/** Sections of the /integracje page, by the integrations' kinds. */
export const GUIDE_SECTIONS: { id: string; label: string; kinds: string[] }[] = [
  { id: 'platnosci', label: 'Płatności', kinds: ['Płatności'] },
  { id: 'wysylka', label: 'Wysyłka', kinds: ['Wysyłka'] },
  { id: 'sprzedaz', label: 'Marketplace’y i marketing', kinds: ['Marketplace', 'Marketing'] },
  { id: 'firma', label: 'Faktury i konta klientów', kinds: ['Księgowość', 'Klienci'] },
];

const OPEN = (name: string): GuideStep => ({ where: 'sklepo', title: `Otwórz integrację w panelu Sklepo`,
  text: `W panelu sklepu wejdź w **Integracje** i wybierz **${name}**. Integracje znajdziesz też w skrócie w **Płatnościach** i **Wysyłce**.` });

export const INTEGRATION_GUIDES: IntegrationGuide[] = [
  {
    slug: 'stripe', name: 'Stripe', logo: 'stripe.svg', group: 'payments', kind: 'Płatności', website: 'https://stripe.com/pl',
    menu: 'Karty, BLIK i Przelewy24 bez kluczy',
    summary: 'Karty, BLIK, Przelewy24, Apple Pay i Google Pay. Konto Stripe zakładasz w kreatorze, bez kopiowania kluczy API.',
    features: ['Karty, BLIK, szybkie przelewy, Apple Pay i Google Pay', 'Pieniądze trafiają prosto na Twoje konto Stripe', 'Status płatności w zamówieniu aktualizuje się sam'],
    requires: ['Dane firmy (NIP, adres) i rachunek bankowy do wypłat', 'Dokument tożsamości osoby reprezentującej firmę — Stripe prosi o niego w kreatorze'],
    time: 'ok. 10 minut', method: 'Kreator Stripe — bez kluczy API',
    steps: [
      OPEN('Stripe'),
      { where: 'sklepo', title: 'Kliknij „Połącz ze Stripe”', text: 'Przeniesiemy Cię do bezpiecznego kreatora Stripe. Konto zakładasz tam — nie musisz niczego kopiować.' },
      { where: 'provider', title: 'Uzupełnij dane w kreatorze Stripe', text: 'Podaj dane firmy, osoby reprezentującej i **rachunek bankowy**, na który Stripe będzie wypłacać pieniądze. Jeśli masz już konto Stripe, zaloguj się nim.' },
      { where: 'sklepo', title: 'Wróć do panelu i sprawdź status', text: 'Po zakończeniu kreatora wracasz do Sklepo automatycznie. Gdy Stripe zweryfikuje konto, status zmieni się na aktywny — możesz go odświeżyć przyciskiem **Sprawdź status**.' },
      { where: 'sklepo', title: 'Zrób zamówienie testowe', text: 'Złóż zamówienie w swoim sklepie i zapłać. Opłacone zamówienie zmieni status samo, bez Twojego udziału.' },
    ],
    tips: ['Jeśli link kreatora wygaśnie, panel utworzy nowy automatycznie — wystarczy kliknąć **Dokończ zakładanie konta**.', 'Sklep ma jednego operatora płatności online — połączenie Stripe zastąpi innego operatora.'],
  },
  {
    slug: 'przelewy24', name: 'Przelewy24', logo: 'przelewy24.png', group: 'payments', kind: 'Płatności', website: 'https://www.przelewy24.pl',
    shot: true,
    menu: 'BLIK, przelewy, karty i raty',
    summary: 'BLIK, przelewy online, karty i raty przez Twoje własne konto Przelewy24.',
    features: ['BLIK, przelewy online, karty i raty', 'Środki trafiają na Twoje konto Przelewy24', 'Status płatności w zamówieniu aktualizuje się sam'],
    requires: ['Konto sprzedawcy w Przelewy24 (umowa z Przelewy24)'],
    time: 'ok. 5 minut', method: 'Klucze z panelu Przelewy24',
    steps: [
      { where: 'provider', title: 'Zaloguj się do panelu Przelewy24', text: 'Wejdź w **Moje dane → Dane API i konfiguracja**. Znajdziesz tam **ID sprzedawcy**, **Klucz do raportów (API)** i **Klucz CRC**.' },
      OPEN('Przelewy24'),
      { where: 'sklepo', title: 'Wpisz dane konta', text: 'Uzupełnij **ID sprzedawcy**, **ID sklepu (POS)** — zwykle taki sam jak ID sprzedawcy — **Klucz do raportów (API)** i **Klucz CRC**.' },
      { where: 'sklepo', title: 'Przetestuj w trybie testowym', text: 'Nowe połączenie zapisuje się z włączonym **Trybem testowym (sandbox)** — płatności nie są prawdziwe. Użyj kluczy z konta testowego Przelewy24, złóż zamówienie próbne, a potem wpisz klucze produkcyjne i wyłącz tryb testowy.' },
    ],
    tips: ['Adres powiadomień o płatnościach przekazujemy Przelewy24 automatycznie — nie musisz go nigdzie wpisywać.', 'Klucze zapisujemy zaszyfrowane i nigdy ich nie pokazujemy. Aby je zmienić, wpisz nowe.'],
  },
  {
    slug: 'payu', name: 'PayU', logo: 'payu.svg', group: 'payments', kind: 'Płatności', website: 'https://poland.payu.com',
    shot: true,
    menu: 'BLIK, przelewy, karty i PayPo',
    summary: 'BLIK, przelewy, karty, PayPo i raty przez Twoje własne konto PayU.',
    features: ['BLIK, przelewy, karty, PayPo i raty', 'Środki trafiają na Twoje konto PayU', 'Status płatności w zamówieniu aktualizuje się sam'],
    requires: ['Konto sprzedawcy w PayU z punktem płatności (POS) typu REST API'],
    time: 'ok. 5 minut', method: 'Klucze punktu płatności PayU',
    steps: [
      { where: 'provider', title: 'Znajdź klucze punktu płatności', text: 'W panelu PayU otwórz swój sklep, a w nim **punkt płatności**. W kluczach konfiguracyjnych znajdziesz **Id punktu płatności (pos_id)**, **Drugi klucz (MD5)** oraz dane OAuth: **client_id** i **client_secret**.' },
      OPEN('PayU'),
      { where: 'sklepo', title: 'Wpisz cztery klucze', text: 'Uzupełnij **Id punktu płatności (pos_id)**, **OAuth client_id**, **OAuth client_secret** i **Drugi klucz (MD5)** — ten ostatni służy do sprawdzania, czy powiadomienie o płatności naprawdę przyszło z PayU.' },
      { where: 'sklepo', title: 'Przetestuj w trybie testowym', text: 'Z włączonym **Trybem testowym (sandbox)** użyj kluczy z konta sandbox PayU i złóż zamówienie próbne. Potem wpisz klucze produkcyjne i wyłącz tryb testowy.' },
    ],
    tips: ['Adres powiadomień przekazujemy PayU automatycznie z każdą płatnością.', 'Sklep ma jednego operatora płatności online — połączenie PayU zastąpi innego operatora.'],
  },
  {
    slug: 'tpay', name: 'Tpay', logo: 'tpay.png', group: 'payments', kind: 'Płatności', website: 'https://tpay.com',
    shot: true,
    menu: 'BLIK, przelewy, Google i Apple Pay',
    summary: 'BLIK, przelewy, karty, Google Pay i Apple Pay przez Twoje własne konto Tpay.',
    features: ['BLIK, przelewy, karty, Google Pay i Apple Pay', 'Środki trafiają na Twoje konto Tpay', 'Status płatności w zamówieniu aktualizuje się sam'],
    requires: ['Konto sprzedawcy w Tpay'],
    time: 'ok. 5 minut', method: 'Klucze Open API z panelu Tpay',
    steps: [
      { where: 'provider', title: 'Wygeneruj klucze Open API', text: 'W panelu Tpay wejdź w **Integracja → API → Klucze** i skopiuj **Client ID** oraz **Secret**. Zanotuj też swoje **ID sprzedawcy**.' },
      { where: 'provider', title: 'Skopiuj kod bezpieczeństwa', text: 'W **Ustawienia → Powiadomienia** znajdziesz **Kod bezpieczeństwa** — dzięki niemu sprawdzamy, że powiadomienie o płatności pochodzi z Tpay.' },
      OPEN('Tpay'),
      { where: 'sklepo', title: 'Wpisz dane i przetestuj', text: 'Uzupełnij **ID sprzedawcy**, **Client ID**, **Secret** i **Kod bezpieczeństwa**. Z włączonym **Trybem testowym** złóż zamówienie próbne, potem wyłącz tryb testowy.' },
    ],
    tips: ['Klucze zapisujemy zaszyfrowane i nigdy ich nie pokazujemy.', 'Sklep ma jednego operatora płatności online — połączenie Tpay zastąpi innego operatora.'],
  },
  {
    slug: 'fakturownia', name: 'Fakturownia', logo: 'fakturownia.svg', group: 'payments', kind: 'Księgowość', website: 'https://fakturownia.pl',
    shot: true,
    menu: 'Faktury VAT do zamówień',
    summary: 'Faktury VAT do zamówień — wystawiają się same po opłaceniu albo jednym kliknięciem w zamówieniu.',
    features: ['Faktura automatycznie po opłaceniu zamówienia albo ręcznie', 'Dla każdego zamówienia lub tylko, gdy klient prosi o fakturę', 'Wysyłka faktury klientowi e-mailem', 'KSeF — jeśli masz go włączonego w Fakturowni'],
    requires: ['Konto w Fakturowni'],
    time: 'ok. 2 minuty', method: 'Kod autoryzacyjny API Fakturowni',
    steps: [
      { where: 'provider', title: 'Sprawdź adres swojego konta', text: 'Zaloguj się w Fakturowni. Adres konta to np. **mojafirma.fakturownia.pl** — w Sklepo wpiszesz pierwszą część, czyli **mojafirma**.' },
      { where: 'provider', title: 'Skopiuj kod autoryzacyjny API', text: 'W **Ustawienia → Ustawienia konta → Integracja** skopiuj **Kod autoryzacyjny API**.' },
      OPEN('Fakturownia'),
      { where: 'sklepo', title: 'Wklej dane i wybierz, kiedy wystawiać faktury', text: 'Wpisz **Adres konta** i **Token API**. Wybierz **Kiedy wystawiać** (automatycznie po opłaceniu albo tylko ręcznie) i **Dla kogo** (każde zamówienie albo tylko, gdy klient prosi o fakturę).' },
    ],
    tips: ['Przy płatności za pobraniem faktura wystawia się po realizacji zamówienia.', 'Po odłączeniu wystawione faktury zostają w Fakturowni i przy zamówieniach.'],
  },
  {
    slug: 'inpost', name: 'InPost', logo: 'inpost.svg', group: 'shipping', kind: 'Wysyłka', website: 'https://inpost.pl',
    shot: true,
    menu: 'Paczkomaty i kurier InPost',
    summary: 'Paczkomaty i kurier InPost bezpośrednio — wybór paczkomatu na mapie, etykiety i śledzenie przesyłek.',
    features: ['Klient wybiera paczkomat na mapie w koszyku', 'Przesyłka i etykieta jednym kliknięciem w zamówieniu', 'Śledzenie przesyłki dla Ciebie i klienta'],
    requires: ['Konto firmowe w Managerze Paczek InPost z dostępem do API ShipX'],
    time: 'ok. 5 minut', method: 'ID organizacji i token API ShipX',
    steps: [
      { where: 'provider', title: 'Skopiuj dane API z Managera Paczek', text: 'W Managerze Paczek InPost wejdź w **Moje konto → API**. Skopiuj **ID organizacji** i **Token API ShipX**.' },
      OPEN('InPost'),
      { where: 'sklepo', title: 'Wklej dane konta', text: 'Wpisz **ID organizacji** i **Token API ShipX**. Do prób możesz zapisać konto w trybie **Sandbox** z danymi testowymi InPost.' },
      { where: 'sklepo', title: 'Nadaj pierwszą przesyłkę', text: 'W zamówieniu z dostawą InPost utwórz przesyłkę i pobierz etykietę. Numer do śledzenia zapisze się w zamówieniu.' },
    ],
    tips: ['Nadawcą przesyłek są dane firmy z **Ustawień sklepu** — uzupełnij je przed pierwszą wysyłką.'],
  },
  {
    slug: 'furgonetka', name: 'Furgonetka', logo: 'furgonetka.svg', group: 'shipping', kind: 'Wysyłka', website: 'https://furgonetka.pl',
    menu: 'Wielu kurierów z jednego konta',
    summary: 'Wielu kurierów z jednego konta: InPost, DPD, DHL, GLS, UPS, FedEx, Poczta Polska i ORLEN Paczka.',
    features: ['Jedno konto — wielu kurierów i punkty odbioru', 'Zaznaczasz usługi i ceny, a sposoby dostawy tworzą się same', 'Etykiety i śledzenie w zamówieniu'],
    requires: ['Konto w Furgonetce'],
    time: 'ok. 3 minuty', method: 'Logowanie do Furgonetki — bez kluczy',
    steps: [
      OPEN('Furgonetka'),
      { where: 'sklepo', title: 'Kliknij „Połącz z Furgonetką”', text: 'Przeniesiemy Cię na stronę logowania Furgonetki. Nie kopiujesz żadnych kluczy.' },
      { where: 'provider', title: 'Zaloguj się i zezwól na dostęp', text: 'Zaloguj się swoim kontem Furgonetki i potwierdź dostęp dla Sklepo. Wrócisz do panelu automatycznie.' },
      { where: 'sklepo', title: 'Zaznacz kurierów i ustaw ceny', text: 'Na liście usług zaznacz te, które chcesz oferować, wybierz rodzaj (**kurier** albo **punkt odbioru**) i wpisz cenę dla klienta. Sposoby dostawy w koszyku utworzą się same.' },
    ],
    tips: ['Odznaczona usługa znika z koszyka, ale zostaje w historii zamówień.', 'Nadawcą przesyłek są dane firmy z **Ustawień sklepu**.'],
  },
  {
    slug: 'apaczka', name: 'Apaczka', logo: 'apaczka.png', group: 'shipping', kind: 'Wysyłka', website: 'https://www.apaczka.pl',
    shot: true,
    menu: 'Kurierzy bez osobnych umów',
    summary: 'Wielu kurierów z jednego konta, bez podpisywania umów z każdym przewoźnikiem.',
    features: ['Jedno konto — wielu kurierów i punkty odbioru', 'Zaznaczasz usługi i ceny, a sposoby dostawy tworzą się same', 'Etykiety i śledzenie w zamówieniu'],
    requires: ['Konto w Apaczce'],
    time: 'ok. 5 minut', method: 'App ID i App Secret z panelu Apaczki',
    steps: [
      { where: 'provider', title: 'Skopiuj klucze API z panelu Apaczki', text: 'W panelu Apaczki wejdź w **Ustawienia → API** i skopiuj **App ID** oraz **App Secret**.' },
      OPEN('Apaczka'),
      { where: 'sklepo', title: 'Wklej klucze', text: 'Wpisz **App ID** i **App Secret**. Do prób możesz zapisać konto w trybie **Sandbox** z kluczami z panelu testowego Apaczki.' },
      { where: 'sklepo', title: 'Zaznacz kurierów i ustaw ceny', text: 'Zaznacz usługi, które chcesz oferować, wybierz rodzaj (**kurier** albo **punkt odbioru**) i wpisz cenę dla klienta. Sposoby dostawy utworzą się same.' },
    ],
    tips: ['W sandboksie Apaczki nie działa śledzenie przesyłek — to ograniczenie samej Apaczki.', 'Nadawcą przesyłek są dane firmy z **Ustawień sklepu**.'],
  },
  {
    slug: 'logowanie-google', name: 'Logowanie przez Google', logo: 'google.png', group: 'shipping', kind: 'Klienci', website: 'https://console.cloud.google.com/apis/credentials',
    menu: 'Konto klienta jednym kliknięciem',
    summary: 'Klienci zakładają konto i logują się w Twoim sklepie jednym kliknięciem.',
    features: ['Przycisk „Zaloguj przez Google” w logowaniu i rejestracji', 'Twój własny projekt Google — klienci widzą nazwę Twojego sklepu', 'Dane logowania trafiają tylko do Ciebie'],
    requires: ['Konto Google', 'Opublikowany sklep — adres przekierowania powstaje razem z domeną'],
    time: 'ok. 5 minut', method: 'Identyfikator i tajny klucz klienta OAuth',
    steps: [
      { where: 'provider', title: 'Utwórz projekt w Google Cloud', text: 'Otwórz **Google Cloud Console → Dane logowania** i utwórz projekt, np. z nazwą sklepu.' },
      { where: 'provider', title: 'Skonfiguruj ekran zgody OAuth', text: 'Wybierz typ **Zewnętrzny**, wpisz nazwę sklepu i swój e-mail, dodaj zakresy **email**, **profile** i **openid**. Opublikuj aplikację (status **W produkcji**).' },
      { where: 'provider', title: 'Utwórz identyfikator klienta OAuth', text: 'Kliknij **Utwórz dane logowania → Identyfikator klienta OAuth**, typ **Aplikacja internetowa**. W polu **Autoryzowane identyfikatory URI przekierowania** wklej adres, który pokazuje panel Sklepo (przycisk **Kopiuj**).' },
      OPEN('Logowanie przez Google'),
      { where: 'sklepo', title: 'Wklej klucze i włącz logowanie', text: 'Skopiuj z Google **Identyfikator klienta** (kończy się na „.apps.googleusercontent.com”) i **Tajny klucz klienta**, wklej je w panelu i włącz logowanie.' },
    ],
    tips: ['Konta z Google i z hasłem to te same konta — łączymy je po potwierdzonym adresie e-mail.', 'Masz kilka domen? Panel pokazuje adres przekierowania dla każdej — dodaj wszystkie w Google.'],
  },
  {
    slug: 'allegro', name: 'Allegro', logo: 'allegro.svg', group: 'sell', kind: 'Marketplace', website: 'https://allegro.pl',
    menu: 'Oferty i stany z jednego magazynu',
    summary: 'Wystawiaj produkty na Allegro jednym przyciskiem; sprzedaż na Allegro zmniejsza stan w sklepie.',
    features: ['Logowanie na konto Allegro — bez kopiowania kluczy', 'Oferta łączy się z katalogiem Allegro po kodzie EAN', 'Ceny i stany ze sklepu aktualizują się co 15 minut', 'Sprzedaż na Allegro zmniejsza stan w sklepie'],
    requires: ['Konto firmowe na Allegro', 'Domyślny cennik dostawy, warunki zwrotów i reklamacji na Allegro', 'Produkty z kodem EAN'],
    time: 'ok. 3 minuty', method: 'Logowanie do Allegro — bez kluczy',
    steps: [
      { where: 'provider', title: 'Przygotuj konto na Allegro', text: 'Upewnij się, że na koncie sprzedawcy masz **domyślny cennik dostawy** oraz **warunki zwrotów i reklamacji** — nowe oferty je przejmą.' },
      OPEN('Allegro'),
      { where: 'sklepo', title: 'Kliknij „Połącz z Allegro”', text: 'Zaloguj się na Allegro kontem sprzedawcy i potwierdź dostęp. Wrócisz do panelu automatycznie.' },
      { where: 'sklepo', title: 'Wystaw pierwszy produkt', text: 'Na stronie produktu z kodem **EAN** kliknij **Wystaw na Allegro**. Cena i stan będą się aktualizować same co 15 minut.' },
    ],
    tips: ['Po odłączeniu oferty zostają na Allegro, ale przestajemy aktualizować ich ceny i stany.', 'Sprzedajesz na wielu marketplace’ach? Zobacz integrację z BaseLinkerem.'],
  },
  {
    slug: 'baselinker', name: 'BaseLinker', logo: 'baselinker.svg', group: 'sell', kind: 'Marketplace', website: 'https://base.com/pl-PL/',
    shot: true,
    menu: 'Allegro, Amazon, eBay, Erli i inne',
    summary: 'Allegro, Amazon, eBay, Erli i inne marketplace’y przez BaseLinkera (Base).',
    features: ['Produkty, ceny (z promocjami) i stany w katalogu BaseLinkera', 'Wystawianie na dziesiątki marketplace’ów z jednego miejsca', 'Sprzedaż na marketplace’ach zmniejsza stan w sklepie'],
    requires: ['Konto w BaseLinkerze'],
    time: 'ok. 2 minuty', method: 'Token API BaseLinkera',
    steps: [
      { where: 'provider', title: 'Wygeneruj token API', text: 'Zaloguj się w BaseLinkerze, wejdź w **Moje konto → API** i wygeneruj token.' },
      OPEN('BaseLinker'),
      { where: 'sklepo', title: 'Wklej token i wybierz katalog', text: 'Wklej **Token API BaseLinkera**, a potem wybierz **Katalog**, **Grupę cenową** (tu trafi cena ze sklepu — brutto, z promocją) i **Magazyn** (tu trafi wolny stan).' },
      { where: 'provider', title: 'Wystawiaj na marketplace’ach w BaseLinkerze', text: 'Produkty pojawią się w katalogu BaseLinkera. Stamtąd wystawiasz je na Allegro, Amazonie i innych kanałach, a zamówienia z marketplace’ów obsługujesz w BaseLinkerze.' },
    ],
    tips: ['Sprzedaże liczymy od chwili połączenia.', 'Po odłączeniu produkty zostają w BaseLinkerze, ale przestajemy aktualizować ich ceny i stany.'],
  },
  {
    slug: 'google-merchant', name: 'Google Zakupy', logo: 'google-merchant.png', group: 'sell', kind: 'Marketing', website: 'https://merchants.google.com/',
    menu: 'Produkty w zakładce Zakupy Google',
    summary: 'Twoje produkty w zakładce Zakupy Google i w reklamach produktowych.',
    features: ['Plik produktów tworzy się sam z aktualnych cen i stanów', 'Ceny z promocjami, dostępność i zdjęcia', 'Google pobiera plik codziennie — nic nie aktualizujesz ręcznie'],
    requires: ['Konto Google Merchant Center', 'Opublikowany sklep'],
    time: 'ok. 5 minut', method: 'Link do pliku produktów',
    steps: [
      OPEN('Google Zakupy'),
      { where: 'sklepo', title: 'Skopiuj link do pliku produktów', text: 'Panel pokazuje gotowy link do pliku. Plik działa po opublikowaniu sklepu.' },
      { where: 'provider', title: 'Dodaj źródło danych w Merchant Center', text: 'W Merchant Center wejdź w **Produkty → Źródła danych → Dodaj źródło → Dodaj produkty z pliku**. Wybierz **Pobieraj plik z adresu URL**, wklej link i ustaw pobieranie codziennie.' },
      { where: 'provider', title: 'Ustaw kraj i dostawę', text: 'Kraj: **Polska**, język: **polski**, waluta: **PLN**. Koszty dostawy ustawisz w Merchant Center w **Dostawa i zwroty**.' },
    ],
    tips: ['Ten sam plik przyjmuje katalog Meta (Facebook i Instagram).'],
  },
  {
    slug: 'meta', name: 'Facebook i Instagram', logo: 'meta.svg', group: 'sell', kind: 'Marketing', website: 'https://business.facebook.com/commerce/',
    menu: 'Katalog do sklepu i reklam Meta',
    summary: 'Katalog produktów do sklepu na Facebooku i Instagramie oraz reklam dynamicznych.',
    features: ['Katalog Meta z aktualnych produktów, cen i stanów', 'Oznaczanie produktów w postach i reklamy dynamiczne', 'Codzienna aktualizacja bez Twojego udziału'],
    requires: ['Konto Meta Business (Commerce Manager)', 'Opublikowany sklep'],
    time: 'ok. 5 minut', method: 'Link do pliku produktów',
    steps: [
      OPEN('Facebook i Instagram'),
      { where: 'sklepo', title: 'Skopiuj link do pliku produktów', text: 'Panel pokazuje gotowy link. Meta przyjmuje ten sam plik co Google — nie trzeba niczego zmieniać.' },
      { where: 'provider', title: 'Dodaj źródło danych w Commerce Managerze', text: 'Wejdź w **Katalog → Źródła danych → Dodaj produkty → Lista danych (plik)**. Wybierz **Zaplanowane pobieranie z adresu URL**, wklej link i ustaw codzienną aktualizację.' },
    ],
    tips: ['Plik działa po opublikowaniu sklepu — wcześniej Meta nie może go pobrać.'],
  },
  {
    slug: 'ceneo', name: 'Ceneo', logo: 'ceneo.svg', group: 'sell', kind: 'Marketing', website: 'https://shops.ceneo.pl/',
    menu: 'Oferty w porównywarce cen',
    summary: 'Oferty Twojego sklepu w porównywarce cen Ceneo.',
    features: ['Plik XML z ofertami w formacie Ceneo', 'Tylko produkty dostępne teraz', 'Ceneo pobiera plik samo kilka razy dziennie'],
    requires: ['Konto sklepu na Ceneo', 'Opublikowany sklep'],
    time: 'ok. 3 minuty', method: 'Link do pliku XML',
    steps: [
      OPEN('Ceneo'),
      { where: 'sklepo', title: 'Skopiuj link do pliku XML', text: 'Panel pokazuje gotowy link do pliku z ofertami w formacie Ceneo.' },
      { where: 'provider', title: 'Wklej link w panelu Ceneo', text: 'W panelu sklepu Ceneo wejdź w **Integracja → Plik XML z ofertami** i wklej link. Ceneo pobiera go samo kilka razy dziennie.' },
      { where: 'provider', title: 'Przypisz kategorie', text: 'Kategorie sklepu przypiszesz do kategorii Ceneo w ich panelu.' },
    ],
    tips: ['W pliku są tylko produkty dostępne teraz — wyprzedane wracają same, gdy uzupełnisz stan.'],
  },
];

export function guideBySlug(slug: string | null | undefined): IntegrationGuide | null {
  return INTEGRATION_GUIDES.find((g) => g.slug === slug) ?? null;
}
