/**
 * The integrations the store can use, for the catalogue (Integracje) and each integration's own page, where it is
 * connected and set up (keys, sign-in, options). Payments and Shipping only summarise them and link here.
 */
export type IntegrationCategory = 'payments' | 'shipping' | 'marketplaces' | 'accounting' | 'marketing' | 'customers';

export interface IntegrationDef {
  /** Address of its own page (`/integracje/<slug>`) or the id used for its status. */
  slug: string;
  name: string;
  /** Logo key for `sv-brand-logo`. */
  brand: string;
  category: IntegrationCategory;
  /** One line on the tile. */
  summary: string;
  /** What the merchant gets — the integration's page. */
  features: string[];
  /** What is needed before connecting. */
  requires: string;
  /** The service's own site. */
  website: string;
}

export const CATEGORY_LABELS: Record<IntegrationCategory, string> = {
  payments: 'Płatności',
  shipping: 'Wysyłka',
  marketplaces: 'Marketplace\'y',
  accounting: 'Księgowość',
  marketing: 'Marketing i porównywarki',
  customers: 'Klienci',
};

export const CATEGORY_ORDER: IntegrationCategory[] = ['payments', 'shipping', 'marketplaces', 'accounting', 'marketing', 'customers'];

export const INTEGRATIONS: IntegrationDef[] = [
  {
    slug: 'stripe', name: 'Stripe', brand: 'stripe', category: 'payments', website: 'https://stripe.com/pl',
    summary: 'Karty, BLIK, Przelewy24, Apple Pay i Google Pay — konto zakładasz w kreatorze, bez kluczy.',
    features: ['Karty, BLIK, szybkie przelewy, Apple Pay i Google Pay', 'Pieniądze trafiają prosto na Twoje konto Stripe', 'Status płatności w zamówieniu aktualizuje się sam'],
    requires: 'Konto firmowe w Stripe (zakładasz je w trakcie łączenia).',
  },
  {
    slug: 'przelewy24', name: 'Przelewy24', brand: 'przelewy24', category: 'payments', website: 'https://www.przelewy24.pl',
    summary: 'BLIK, przelewy online, karty i raty przez Twoje konto Przelewy24.',
    features: ['BLIK, przelewy online, karty i raty', 'Środki na Twoim koncie Przelewy24', 'Status płatności w zamówieniu aktualizuje się sam'],
    requires: 'Konto sprzedawcy w Przelewy24 i klucze z jego panelu.',
  },
  {
    slug: 'payu', name: 'PayU', brand: 'payu', category: 'payments', website: 'https://poland.payu.com',
    summary: 'BLIK, przelewy, karty, PayPo i raty przez Twoje konto PayU.',
    features: ['BLIK, przelewy, karty, PayPo i raty', 'Środki na Twoim koncie PayU', 'Status płatności w zamówieniu aktualizuje się sam'],
    requires: 'Konto sprzedawcy w PayU i klucze punktu płatności.',
  },
  {
    slug: 'tpay', name: 'Tpay', brand: 'tpay', category: 'payments', website: 'https://tpay.com',
    summary: 'BLIK, przelewy, karty, Google Pay i Apple Pay przez Twoje konto Tpay.',
    features: ['BLIK, przelewy, karty, Google Pay i Apple Pay', 'Środki na Twoim koncie Tpay', 'Status płatności w zamówieniu aktualizuje się sam'],
    requires: 'Konto sprzedawcy w Tpay i klucze API.',
  },
  {
    slug: 'inpost', name: 'InPost', brand: 'inpost', category: 'shipping', website: 'https://inpost.pl',
    summary: 'Paczkomaty i kurier InPost bezpośrednio — wybór paczkomatu na mapie, etykiety i śledzenie.',
    features: ['Klient wybiera paczkomat na mapie w koszyku', 'Przesyłka i etykieta jednym kliknięciem w zamówieniu', 'Śledzenie przesyłki dla Ciebie i klienta'],
    requires: 'Konto w Managerze Paczek InPost — ID organizacji i token API ShipX (Moje konto → API).',
  },
  {
    slug: 'furgonetka', name: 'Furgonetka', brand: 'furgonetka', category: 'shipping', website: 'https://furgonetka.pl',
    summary: 'Wielu kurierów z jednego konta: InPost, DPD, DHL, GLS, UPS, FedEx, Poczta Polska, ORLEN Paczka.',
    features: ['Jedno konto — wielu kurierów i punkty odbioru', 'Zaznaczasz usługi i ceny, a sposoby dostawy tworzą się same', 'Etykiety i śledzenie w zamówieniu'],
    requires: 'Konto w Furgonetce (łączysz logując się — bez kluczy).',
  },
  {
    slug: 'apaczka', name: 'Apaczka', brand: 'apaczka', category: 'shipping', website: 'https://www.apaczka.pl',
    summary: 'Wielu kurierów z jednego konta i bez umów z każdym przewoźnikiem.',
    features: ['Jedno konto — wielu kurierów i punkty odbioru', 'Zaznaczasz usługi i ceny, a sposoby dostawy tworzą się same', 'Etykiety i śledzenie w zamówieniu'],
    requires: 'Konto w Apaczce oraz App ID i App Secret z jej panelu.',
  },
  {
    slug: 'allegro', name: 'Allegro', brand: 'allegro', category: 'marketplaces', website: 'https://allegro.pl',
    summary: 'Wystawiaj produkty na Allegro jednym przyciskiem; sprzedaż na Allegro zmniejsza stan w sklepie.',
    features: ['Logowanie na konto Allegro — bez kopiowania kluczy', 'Oferta łączy się z katalogiem Allegro po kodzie EAN', 'Ceny i stany ze sklepu aktualizują się co 15 minut', 'Sprzedaż na Allegro zmniejsza stan w sklepie'],
    requires: 'Konto firmowe na Allegro z domyślnym cennikiem dostawy, warunkami zwrotów i reklamacji; produkty z kodem EAN.',
  },
  {
    slug: 'baselinker', name: 'BaseLinker', brand: 'baselinker', category: 'marketplaces', website: 'https://base.com/pl-PL/',
    summary: 'Allegro, Amazon, eBay, Erli i inne marketplace\'y przez BaseLinkera (Base).',
    features: ['Produkty, ceny (z promocjami) i stany w katalogu BaseLinkera', 'Wystawianie na dziesiątki marketplace\'ów z jednego miejsca', 'Sprzedaż na marketplace\'ach zmniejsza stan w sklepie'],
    requires: 'Konto w BaseLinkerze i token API (Moje konto → API).',
  },
  {
    slug: 'fakturownia', name: 'Fakturownia', brand: 'fakturownia', category: 'accounting', website: 'https://fakturownia.pl',
    summary: 'Faktury VAT do zamówień — same po opłaceniu albo jednym kliknięciem.',
    features: ['Faktura automatycznie po opłaceniu zamówienia albo ręcznie', 'Dla każdego zamówienia lub tylko gdy klient prosi o fakturę', 'Wysyłka faktury klientowi e-mailem', 'KSeF — jeśli masz go włączonego w Fakturowni'],
    requires: 'Konto w Fakturowni i kod autoryzacyjny API (Ustawienia → Ustawienia konta → Integracja).',
  },
  {
    slug: 'google-merchant', name: 'Google Zakupy', brand: 'google-merchant', category: 'marketing', website: 'https://merchants.google.com/',
    summary: 'Twoje produkty w zakładce Zakupy Google i w reklamach produktowych.',
    features: ['Plik produktów tworzy się sam z aktualnych cen i stanów', 'Ceny z promocjami, dostępność i zdjęcia', 'Google pobiera plik codziennie — nic nie aktualizujesz ręcznie'],
    requires: 'Konto Google Merchant Center i opublikowany sklep.',
  },
  {
    slug: 'meta', name: 'Facebook i Instagram', brand: 'meta', category: 'marketing', website: 'https://business.facebook.com/commerce/',
    summary: 'Katalog produktów do sklepu na Facebooku i Instagramie oraz reklam dynamicznych.',
    features: ['Katalog Meta z aktualnych produktów, cen i stanów', 'Oznaczanie produktów w postach i reklamy dynamiczne', 'Codzienna aktualizacja bez Twojego udziału'],
    requires: 'Konto Meta Business (Commerce Manager) i opublikowany sklep.',
  },
  {
    slug: 'google-analytics', name: 'Google Analytics 4', brand: 'google', category: 'marketing', website: 'https://analytics.google.com/',
    summary: 'Statystyki odwiedzin i sprzedaży — po zgodzie klienta na cookies.',
    features: ['Ruch, źródła wejść i konwersje w GA4', 'Zdarzenia e-commerce: produkt, koszyk, zamówienie, zakup', 'Baner zgody i Consent Mode v2 w zestawie'],
    requires: 'Usługa Google Analytics 4 i jej identyfikator pomiaru (G-…).',
  },
  {
    slug: 'google-tag-manager', name: 'Google Tag Manager', brand: 'google', category: 'marketing', website: 'https://tagmanager.google.com/',
    summary: 'Własne tagi Google (Ads, GA4) bez zmian w sklepie — po zgodzie klienta.',
    features: ['Kontener GTM w każdej stronie sklepu', 'Zdarzenia e-commerce w dataLayer (format GA4)', 'Stan zgody przekazywany przez Consent Mode v2'],
    requires: 'Kontener Google Tag Manager typu „Sieć” (GTM-…).',
  },
  {
    slug: 'meta-pixel', name: 'Piksel Meta', brand: 'meta', category: 'marketing', website: 'https://www.facebook.com/business/tools/meta-pixel',
    summary: 'Pomiar reklam na Facebooku i Instagramie — po zgodzie klienta na cookies marketingowe.',
    features: ['PageView, ViewContent, AddToCart, InitiateCheckout, Purchase', 'Identyfikator zamówienia chroni przed podwójnym liczeniem', 'Ładowany wyłącznie po zgodzie marketingowej'],
    requires: 'Zbiór danych (piksel) w Meta Events Manager.',
  },
  {
    slug: 'ceneo', name: 'Ceneo', brand: 'ceneo', category: 'marketing', website: 'https://shops.ceneo.pl/',
    summary: 'Oferty Twojego sklepu w porównywarce cen Ceneo.',
    features: ['Plik XML z ofertami w formacie Ceneo', 'Tylko produkty dostępne teraz', 'Ceneo pobiera plik samo kilka razy dziennie'],
    requires: 'Konto sklepu na Ceneo i opublikowany sklep.',
  },
  {
    slug: 'logowanie-google', name: 'Logowanie przez Google', brand: 'google', category: 'customers', website: 'https://console.cloud.google.com/apis/credentials',
    summary: 'Klienci zakładają konto i logują się w sklepie jednym kliknięciem.',
    features: ['Przycisk „Zaloguj przez Google” w logowaniu i rejestracji', 'Twój własny projekt Google — klienci widzą nazwę Twojego sklepu', 'Dane logowania trafiają tylko do Ciebie'],
    requires: 'Projekt w Google Cloud z identyfikatorem klienta OAuth.',
  },
];

export function integrationBySlug(slug: string | null | undefined): IntegrationDef | null {
  return INTEGRATIONS.find((i) => i.slug === slug) ?? null;
}
