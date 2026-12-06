/**
 * Sklepo's home page, shared by the storefront server (the platform's main domain) and the merchant panel (its "/").
 * Everything on it is real: plans and prices from the plan catalogue (`/api/v1/plans`), the templates of the template
 * packages (TEMPLATES — kept equal to templates/<name>/template.json by the storefront's tests), the integrations the
 * panel offers; calls to action lead to the panel's sign-up and sign-in. Styles: landing.css; images: assets/ (served
 * at /_sklepo/ by both apps).
 */
import { Inline, parseRichText } from '@shopivo/shared-models';
import { GUIDE_GROUPS, GUIDE_SECTIONS, INTEGRATION_GUIDES, IntegrationGuide, guideBySlug } from './integrations';
import { FEATURE_GROUPS, PLATFORM_FEATURES, PlatformFeature, featureBySlug } from './platform';

export * from './integrations';
export * from './platform';

export interface PriceView { interval: 'MONTH' | 'YEAR'; currency: string; amountMinor: number; monthlyAmountMinor: number; }
export interface PlanView { code: string; name: string; description: string | null; trialDays: number; prices: PriceView[]; entitlements: Record<string, string>; }
export interface PlansResponse { plans: PlanView[]; entitlements: { key: string; label: string; kind: 'LIMIT' | 'FAIR_USE' | 'NUMBER' | 'FEATURE' }[]; vatRateBps: number; currency: string; }

/** Plans are cached for five minutes (the API itself is cached publicly for as long). */

export interface LandingTemplate { code: string; name: string; description: string; }

/** The template packages (templates/<name>/template.json: code in lower case, name, description). */
export const TEMPLATES: LandingTemplate[] = [
  { code: 'bawiloo', name: 'Bawiloo', description: 'Radosny, jasny sklep z zabawkami: złoty nagłówek, kategorie ze zdjęciami bez tła, slider promocji i ilustrowane korzyści.' },
  { code: 'lullora', name: 'Lullora', description: 'Jasny sklep dla rodziców i maluszków: zieleń i mięta, zdjęcie z wycięciami, katalog z filtrem kategorii na stronie głównej, osobne widoki sklepu.' },
  { code: 'nordivo', name: 'Nordivo', description: 'Jasny sklep meblowy: zdjęcie aranżacji z cenami produktów, karuzela nowości, katalog z filtrem kategorii, slider zestawów i redakcyjny newsletter.' },
  { code: 'velmira', name: 'Velmira', description: 'Spokojny, premium sklep z kosmetykami: szałwiowa zieleń, duży slider, karuzela produktów z zakładkami, rytuały krok po kroku i FAQ.' },
];

export const LANDING_TITLE = 'Sklepo — platforma e-commerce dla Twojej marki';
export const LANDING_DESCRIPTION = 'Załóż sklep internetowy w Sklepo: gotowe szablony z edytorem wyglądu, produkty i magazyn, zamówienia, zwroty, promocje, SEO oraz polskie płatności i kurierzy w jednym panelu.';

const INTEGRATIONS: { name: string; logo: string; kind: string }[] = [
  { name: 'Przelewy24', logo: 'przelewy24.png', kind: 'Płatności' },
  { name: 'PayU', logo: 'payu.svg', kind: 'Płatności' },
  { name: 'Tpay', logo: 'tpay.png', kind: 'Płatności' },
  { name: 'Stripe', logo: 'stripe.svg', kind: 'Płatności' },
  { name: 'InPost', logo: 'inpost.svg', kind: 'Wysyłka' },
  { name: 'Furgonetka', logo: 'furgonetka.svg', kind: 'Wysyłka' },
  { name: 'Apaczka', logo: 'apaczka.png', kind: 'Wysyłka' },
  { name: 'Allegro', logo: 'allegro.svg', kind: 'Marketplace' },
  { name: 'BaseLinker', logo: 'baselinker.svg', kind: 'Marketplace' },
  { name: 'Fakturownia', logo: 'fakturownia.svg', kind: 'Księgowość' },
  { name: 'Google Zakupy', logo: 'google-merchant.png', kind: 'Marketing' },
  { name: 'Facebook i Instagram', logo: 'meta.svg', kind: 'Marketing' },
  { name: 'Ceneo', logo: 'ceneo.svg', kind: 'Marketing' },
  { name: 'Logowanie przez Google', logo: 'google.png', kind: 'Klienci' },
];

const faq = (noFee: boolean): [string, string][] => [
  ['Ile kosztuje sklep w Sklepo?', `Płacisz abonament wybranego planu — miesięcznie albo rocznie, taniej. Ceny w cenniku są netto, VAT doliczamy przy płatności.${noFee ? ' Sklepo nie pobiera prowizji od Twojej sprzedaży;' : ''} Operator płatności, którego podłączysz, rozlicza swoje opłaty bezpośrednio z Tobą.`],
  ['Czy mogę najpierw wypróbować?', 'Tak. Każdy plan zaczyna się okresem próbnym — zakładasz konto, tworzysz sklep i sprawdzasz wszystko przed pierwszą płatnością.'],
  ['Czy potrzebuję programisty?', 'Nie. Wybierasz szablon, a w edytorze wyglądu zmieniasz sekcje, teksty, zdjęcia i kolory, widząc od razu podgląd na komputerze i telefonie. Zmiany publikujesz jednym przyciskiem.'],
  ['Jakie płatności i wysyłki mogę podłączyć?', 'Płatności online przez Przelewy24, PayU, Tpay lub Stripe, a do tego przelew tradycyjny i pobranie. Wysyłki przez InPost, Furgonetkę lub Apaczkę — z etykietami generowanymi z zamówienia.'],
  ['Czy sklep jest gotowy pod polskie przepisy?', 'W panelu wygenerujesz wzory regulaminu i polityki prywatności z danymi Twojej firmy (do sprawdzenia i dostosowania), a sklep pokazuje najniższą cenę z 30 dni przed obniżką, obsługuje zwroty i reklamacje.'],
  ['Czy mogę mieć własną domenę?', 'Każdy sklep od razu działa pod adresem w domenie Sklepo. Podłączenie własnej domeny przygotowujemy — w planach, które ją obejmują, pojawi się w ustawieniach sklepu.'],
];

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function money(minor: number, currency: string): string {
  const v = minor / 100;
  const s = new Intl.NumberFormat('pl-PL', { minimumFractionDigits: Number.isInteger(v) ? 0 : 2, maximumFractionDigits: 2 }).format(v);
  return `${s} ${currency === 'PLN' ? 'zł' : currency}`;
}

function count(n: number): string {
  return new Intl.NumberFormat('pl-PL').format(n);
}

function plural(n: number, one: string, few: string, many: string): string {
  if (n === 1) return one;
  const d = n % 10, t = n % 100;
  return d >= 2 && d <= 4 && (t < 12 || t > 14) ? few : many;
}

/** The plan's limits in plain words (−1 = no limit). */
function limits(e: Record<string, string>): string[] {
  const out: string[] = [];
  const n = (k: string) => (e[k] === undefined ? null : Number(e[k]));
  const products = n('products.max');
  if (products !== null) out.push(products < 0 ? 'Produkty bez limitu' : `Do ${count(products)} ${plural(products, 'produktu', 'produktów', 'produktów')}`);
  const staff = n('staff.max');
  if (staff !== null) out.push(staff < 0 ? 'Zespół bez limitu' : `${count(staff)} ${plural(staff, 'osoba', 'osoby', 'osób')} w zespole`);
  const storage = n('storage.max_mb');
  if (storage !== null) out.push(storage < 0 ? 'Miejsce na pliki bez limitu' : `${storage >= 1024 ? `${count(Math.round(storage / 1024))} GB` : `${count(storage)} MB`} na zdjęcia i pliki`);
  const orders = n('orders.monthly.fair_use');
  if (orders !== null) out.push(orders < 0 ? 'Zamówienia bez limitu' : `Do ${count(orders)} zamówień miesięcznie`);
  return out;
}

function pricing(data: PlansResponse | null, panelUrl: string): string {
  if (!data || !data.plans.length) {
    return `<p class="center muted">Aktualne plany i ceny zobaczysz po założeniu konta. <a class="textlink" href="${esc(panelUrl)}/rejestracja">Załóż konto</a></p>`;
  }
  const features = data.entitlements.filter((d) => d.kind === 'FEATURE');
  const vat = data.vatRateBps / 100;
  const featured = data.plans.length >= 3 ? 1 : -1;
  return `<div class="pricing">${data.plans.map((p, i) => {
    const month = p.prices.find((x) => x.interval === 'MONTH');
    const year = p.prices.find((x) => x.interval === 'YEAR');
    const head = month ?? year;
    const items = [...limits(p.entitlements), ...features.filter((f) => p.entitlements[f.key] === 'true').map((f) => f.label)];
    return `<article class="plan${i === featured ? ' featured' : ''}">
      <div><h3>${esc(p.name)}</h3>${p.description ? `<p>${esc(p.description)}</p>` : ''}</div>
      ${head ? `<div><div class="price">${money(head.monthlyAmountMinor, head.currency)}<small> / mies.</small></div>
        <p class="price-note">netto, + ${count(vat)}% VAT${year && month ? ` · rocznie ${money(year.amountMinor, year.currency)} (${money(year.monthlyAmountMinor, year.currency)} / mies.)` : year ? ' · płatność roczna' : ''}</p></div>` : ''}
      <ul>${items.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
      <a class="btn${i === featured ? '' : ' out'}" href="${esc(panelUrl)}/rejestracja">${p.trialDays > 0 ? `Wypróbuj ${p.trialDays} ${plural(p.trialDays, 'dzień', 'dni', 'dni')} za darmo` : 'Wybierz plan'}</a>
    </article>`;
  }).join('')}</div>`;
}

/** Catalogue entries with nothing behind them on the platform yet (no premium themes, no AI tools) — not compared. */
const NOT_COMPARED = new Set(['themes.premium', 'ai.monthly_credits']);
/** Shown in their own rows of the "Ceny i limity" group. */
const LIMIT_KEYS = new Set(['products.max', 'staff.max', 'storage.max_mb', 'orders.monthly.fair_use', 'storefront.requests.monthly.fair_use', 'fees.transaction_bps']);
const FEATURE_HINTS: Record<string, string> = {
  'domains.custom': 'Każdy sklep działa pod adresem w domenie Sklepo. Podłączenie własnej domeny przygotowujemy.',
  'marketing.tools': 'Promocje czasowe, kody rabatowe i baner kampanii z odliczaniem.',
  'integrations.external': 'Allegro, BaseLinker, Fakturownia oraz pliki produktowe dla Google Zakupów, Ceneo i Facebooka.',
  'support.priority': 'Twoje zgłoszenia obsługujemy w pierwszej kolejności.',
};

type Cell = string | boolean;
interface CompareRow { label: string; hint?: string; cell: (p: PlanView) => Cell; }

/** A panel feature: in every plan, or in the plans whose catalogue entry `key` is on. */
function feature(label: string, key?: string, hint?: string): CompareRow {
  return { label, hint, cell: (p) => (key ? p.entitlements[key] === 'true' : true) };
}

function limitCell(raw: string | undefined, unit: (n: number) => string): Cell {
  if (raw === undefined) return '—';
  const n = Number(raw);
  return n < 0 ? 'Bez limitu' : unit(n);
}

/** Every difference between the plans, then everything each plan includes — the long table under the plan cards. */
function compare(data: PlansResponse | null): string {
  if (!data || !data.plans.length) return '';
  const plans = data.plans;
  const known = new Map(data.entitlements.map((e) => [e.key, e]));
  const price = (p: PlanView, i: 'MONTH' | 'YEAR') => p.prices.find((x) => x.interval === i);
  const label = (key: string, fallback: string) => known.get(key)?.label ?? fallback;
  const groups: [string, CompareRow[]][] = [
    ['Ceny i limity', [
      { label: 'Abonament miesięczny', hint: 'Netto, płatny co miesiąc.', cell: (p) => { const m = price(p, 'MONTH'); return m ? money(m.amountMinor, m.currency) : '—'; } },
      { label: 'Abonament roczny', hint: 'Netto, płatny raz w roku.', cell: (p) => { const y = price(p, 'YEAR'); return y ? `${money(y.amountMinor, y.currency)}<small>${money(y.monthlyAmountMinor, y.currency)} / mies.</small>` : '—'; } },
      { label: 'Oszczędzasz przy płatności rocznej', cell: (p) => { const m = price(p, 'MONTH'), y = price(p, 'YEAR');
        return m && y && m.amountMinor * 12 > y.amountMinor ? money(m.amountMinor * 12 - y.amountMinor, y.currency) : '—'; } },
      { label: 'Okres próbny', hint: 'Bez płatności — sprawdzasz wszystko przed pierwszym rachunkiem.', cell: (p) => p.trialDays > 0 ? `${p.trialDays} ${plural(p.trialDays, 'dzień', 'dni', 'dni')}` : '—' },
      { label: 'Prowizja Sklepo od sprzedaży', hint: 'Opłaty operatora płatności rozliczasz bezpośrednio z nim.', cell: (p) => { const bps = Number(p.entitlements['fees.transaction_bps'] ?? 0);
        return bps === 0 ? 'Bez prowizji' : `${count(bps / 100)}%`; } },
      { label: label('products.max', 'Produkty'), hint: 'Twardy limit: po jego osiągnięciu nowy produkt doda się po zmianie planu.', cell: (p) => limitCell(p.entitlements['products.max'], count) },
      { label: label('staff.max', 'Osoby w zespole'), cell: (p) => limitCell(p.entitlements['staff.max'], count) },
      { label: 'Miejsce na zdjęcia i pliki', cell: (p) => limitCell(p.entitlements['storage.max_mb'], (n) => (n >= 1024 ? `${count(Math.round(n / 1024))} GB` : `${count(n)} MB`)) },
      { label: label('orders.monthly.fair_use', 'Zamówienia miesięcznie'), hint: 'Limit orientacyjny: sklep i klienci nigdy nie są blokowani — po przekroczeniu odezwiemy się z propozycją planu.',
        cell: (p) => limitCell(p.entitlements['orders.monthly.fair_use'], count) },
      { label: label('storefront.requests.monthly.fair_use', 'Odsłony sklepu miesięcznie'), hint: 'Limit orientacyjny, jak przy zamówieniach.',
        cell: (p) => limitCell(p.entitlements['storefront.requests.monthly.fair_use'], count) },
    ]],
    ['Funkcje planu', data.entitlements.filter((e) => !LIMIT_KEYS.has(e.key) && !NOT_COMPARED.has(e.key)).map((e): CompareRow => ({
      label: e.label, hint: FEATURE_HINTS[e.key],
      cell: (p) => { const v = p.entitlements[e.key]; return e.kind === 'FEATURE' ? v === 'true' : limitCell(v, count); },
    }))],
    ['Sklep i wygląd', [
      feature(`${TEMPLATES.length} szablony sklepu`, undefined, TEMPLATES.map((t) => t.name).join(', ') + ' — szablon zmienisz w każdej chwili.'),
      feature('Edytor sekcji z podglądem na komputerze i telefonie'),
      feature('Kolory całego szablonu i każdej sekcji osobno'),
      feature('Szkic, publikacja i historia zmian wyglądu'),
      feature('Adres sklepu w domenie Sklepo'),
      feature('Strony informacyjne i blog'),
      feature('Wzory regulaminu i polityki prywatności', undefined, 'Z danymi Twojej firmy — do sprawdzenia i dostosowania.'),
      feature('Zgody cookies w sklepie'),
    ]],
    ['Produkty i magazyn', [
      feature('Warianty produktów z gotowymi zestawami', undefined, 'Rozmiary, kolory, pojemności i inne — dopasowane do branży.'),
      feature('Kategorie startowe dla 35 branż'),
      feature('Drzewo kategorii ze zdjęciami'),
      feature('Stany magazynowe'),
      feature('Zdjęcia produktów: przeciąganie, kolejność, galeria'),
      feature('Najniższa cena z 30 dni przed obniżką (Omnibus)'),
    ]],
    ['Sprzedaż i klienci', [
      feature('Koszyk i zamówienie w sklepie'),
      feature('Obsługa zamówień w panelu, także na telefonie'),
      feature('Zwroty i reklamacje'),
      feature('Konto klienta: adresy, ulubione, zwroty'),
      feature('Logowanie klientów przez Google'),
      feature('Opinie o produktach'),
      feature('Newsletter z potwierdzeniem zapisu i eksportem'),
    ]],
    ['Płatności i wysyłka', [
      feature('Płatności online: Przelewy24, PayU, Tpay, Stripe'),
      feature('Przelew tradycyjny i pobranie'),
      feature('Wysyłki InPost, Furgonetka i Apaczka', undefined, 'Etykiety generowane z zamówienia.'),
    ]],
    ['Marketing i SEO', [
      feature('Tytuły i opisy dla Google uzupełniane automatycznie, z podglądem wyniku'),
      feature('Mapa strony i dane produktu dla wyszukiwarek'),
      feature('Przekierowania 301 po zmianie adresu'),
      feature('Promocje czasowe', 'marketing.tools'),
      feature('Kody rabatowe', 'marketing.tools'),
      feature('Baner kampanii z odliczaniem', 'marketing.tools'),
    ]],
    ['Integracje', [
      feature('Allegro', 'integrations.external', 'Wystawianie produktów i zamówienia z Allegro w panelu.'),
      feature('BaseLinker', 'integrations.external', 'Produkty, stany i zamówienia z innych kanałów.'),
      feature('Fakturownia', 'integrations.external', 'Faktury do zamówień.'),
      feature('Google Zakupy, Ceneo, Facebook i Instagram', 'integrations.external', 'Pliki produktowe aktualizowane automatycznie.'),
    ]],
    ['Bezpieczeństwo i zespół', [
      feature('Weryfikacja dwuetapowa (2FA)'),
      feature('Zespół z rolami i uprawnieniami'),
      feature('Klucze integracji przechowywane zaszyfrowane'),
    ]],
  ];
  const featured = plans.length >= 3 ? 1 : -1;
  const cls = (i: number) => (i === featured ? ' class="hl"' : '');
  const cellHtml = (c: Cell) => (c === true ? '<span class="yes">✓</span><span class="sr-only">tak</span>'
    : c === false ? '<span class="no">—</span><span class="sr-only">nie</span>' : c);
  return `<div class="compare"><div class="compare-head"><h3>Porównaj plany.<br>Wybierz świadomie.</h3>
  <p>Wszystkie różnice między planami i wszystko, co dostajesz w każdym z nich.</p></div>
  <table><caption class="sr-only">Porównanie planów Sklepo</caption>
  <thead><tr><th scope="col">Funkcjonalność</th>${plans.map((p, i) => { const m = price(p, 'MONTH') ?? price(p, 'YEAR');
    return `<th scope="col"${cls(i)}>${esc(p.name)}${m ? `<small>${money(m.monthlyAmountMinor, m.currency)} / mies.</small>` : ''}</th>`; }).join('')}</tr></thead>
  ${groups.filter(([, rows]) => rows.length).map(([title, rows]) => `<tbody><tr class="group"><th scope="rowgroup" colspan="${plans.length + 1}">${esc(title)}</th></tr>
  ${rows.map((r) => `<tr><th scope="row">${esc(r.label)}${r.hint ? `<small>${esc(r.hint)}</small>` : ''}</th>${plans.map((p, i) => `<td${cls(i)}>${cellHtml(r.cell(p))}</td>`).join('')}</tr>`).join('')}</tbody>`).join('')}
  </table></div>`;
}

const ARROW = '<span aria-hidden="true">↗</span>';

export interface LandingData {
  plans: PlansResponse | null;
  templates: LandingTemplate[];
  /** The panel's address ('' when the page is shown by the panel itself: links stay on its origin). */
  panelUrl: string;
  /** A merchant with a panel session: the header leads to the panel instead of sign-in. */
  signedIn?: boolean;
}

/** The page's content (header to footer), without the document around it. */
/** The industries shown on the page: what the panel really sets up for each one (starter categories, variant presets). */
const INDUSTRIES = [
  { code: 'moda', name: 'Moda i odzież', alt: 'Bluza, czapka i sneakersy obok podglądu sklepu odzieżowego',
    text: 'Rozmiary XS–XXL, kolory i materiały gotowe do wariantów. Kategorie damskie, męskie i wyprzedaż na start.' },
  { code: 'kosmetyki', name: 'Kosmetyki', alt: 'Krem i kosmetyk w butelce obok podglądu karty produktu',
    text: 'Pojemności, odcienie i zapachy jako warianty. Kategorie pielęgnacji, makijażu i zestawów.' },
  { code: 'dom', name: 'Dom i wnętrza', alt: 'Pomarańczowy fotel, lampa i wazon obok podglądu sklepu wnętrzarskiego',
    text: 'Kolory, wymiary i materiały w wariantach. Kategorie dekoracji, tekstyliów i oświetlenia.' },
  { code: 'elektronika', name: 'Elektronika', alt: 'Słuchawki i etui ze słuchawkami obok podglądu sklepu z elektroniką',
    text: 'Pamięć, kolor i okres gwarancji jako warianty. Kategorie smartfonów, audio i RTV.' },
];

/**
 * The integrations section's moving logo wall: the services that work with Sklepo — payment operators and the methods
 * they bring, couriers (directly and through Furgonetka / Apaczka), marketplaces, invoicing and product feeds.
 */
const WALL_LOGOS: { name: string; file: string }[] = [
  { name: 'Przelewy24', file: 'przelewy24.png' }, { name: 'InPost', file: 'inpost.svg' }, { name: 'Allegro', file: 'allegro.svg' },
  { name: 'BLIK', file: 'blik.jpg' }, { name: 'DPD', file: 'dpd.svg' }, { name: 'Google Zakupy', file: 'google-merchant.png' },
  { name: 'PayU', file: 'payu.svg' }, { name: 'BaseLinker', file: 'baselinker.svg' }, { name: 'UPS', file: 'ups.svg' },
  { name: 'Apple Pay', file: 'applepay.svg' }, { name: 'Facebook i Instagram', file: 'meta.svg' }, { name: 'Furgonetka', file: 'furgonetka.svg' },
  { name: 'Tpay', file: 'tpay.png' }, { name: 'DHL', file: 'dhl.svg' }, { name: 'Ceneo', file: 'ceneo.svg' }, { name: 'Visa', file: 'visa.svg' },
  { name: 'Fakturownia', file: 'fakturownia.svg' }, { name: 'Orlen Paczka', file: 'orlen.svg' }, { name: 'Stripe', file: 'stripe.svg' },
  { name: 'Apaczka', file: 'apaczka.png' }, { name: 'Google Pay', file: 'googlepay.svg' }, { name: 'GLS', file: 'gls.svg' },
  { name: 'Mastercard', file: 'mastercard.svg' }, { name: 'Logowanie przez Google', file: 'google.png' }, { name: 'FedEx', file: 'fedex.svg' },
  { name: 'Poczta Polska', file: 'poczta.svg' },
];

export function landingBody(d: LandingData): string {
  const panel = esc(d.panelUrl);
  const trial = trialDays(d);
  const noFee = noFeeOf(d);
  return `${siteHeader(d, 'home')}
<main id="main">
<section class="hero"><div class="wrap hero-grid"><div>
  <span class="eyebrow">Platforma e-commerce</span>
  <h1>Twój sklep.<br>Twój biznes.<br>Więcej możliwości.</h1>
  <p>Stwórz sklep internetowy, który wyróżnia Twoją markę. Zarządzaj produktami, zamówieniami i sprzedażą z jednego miejsca.</p>
  <div class="actions"><a class="btn" href="${panel}/rejestracja">Załóż sklep ${ARROW}</a><a class="btn out" href="#platforma">Zobacz możliwości</a></div>
  ${trial > 0 ? `<p class="micro">${trial} ${plural(trial, 'dzień', 'dni', 'dni')} za darmo${noFee ? ' · bez prowizji od sprzedaży' : ''} · rezygnujesz kiedy chcesz</p>` : ''}
</div><div class="hero-art"><img src="/_sklepo/hero.webp" width="565" height="363" alt="Przedsiębiorczyni przy laptopie, obok podgląd sklepu na telefonie i powiadomienie o nowym zamówieniu" fetchpriority="high"></div></div></section>

<section class="trust" aria-label="Integracje"><div class="wrap trust-in"><strong>Działa z usługami, których używasz</strong>
  <ul class="logos">${INTEGRATIONS.filter((i) => ['Przelewy24', 'PayU', 'InPost', 'Allegro', 'BaseLinker', 'Fakturownia'].includes(i.name))
    .map((i) => `<li><img src="/_sklepo/brands/${i.logo}" alt="${esc(i.name)}" loading="lazy"></li>`).join('')}</ul></div></section>

<section class="section" id="platforma"><div class="wrap split"><div class="visual"><img src="/_sklepo/builder.webp" width="1623" height="879" loading="lazy" alt="Edytor wyglądu sklepu: lista sekcji, podgląd strony i ustawienia stylu"></div>
  <div class="copy"><span class="eyebrow">Edytor wyglądu</span><h2>Zaprojektuj sklep po swojemu.</h2>
  <p>Dodawaj i układaj sekcje strony głównej, zmieniaj teksty, zdjęcia i kolory — każdej sekcji osobno albo całego sklepu naraz. Podgląd na komputerze i telefonie widzisz od razu, a zmiany publikujesz, kiedy są gotowe.</p>
  <div class="checks"><span>Sekcje do dodania i ułożenia</span><span>Kolory sklepu i sekcji</span><span>Podgląd na telefonie</span><span>Szkic i publikacja</span></div>
  <a class="btn" href="/szablony">Zobacz szablony ${ARROW}</a></div></div></section>

<section class="section inspire" id="branze"><div class="wrap"><div class="headrow"><div><span class="eyebrow">Inspiracje i branże</span><h2>Piękne sklepy.<br>Różne historie.</h2>
  <p>Przy zakładaniu sklepu wybierasz jedną z 35 branż — dostajesz kategorie na start i gotowe warianty produktów, które pasują do tego, co sprzedajesz.</p></div>
  <a class="btn white" href="/szablony">Zobacz szablony ${ARROW}</a></div>
  <div class="tiles">${INDUSTRIES.map((i) => `<article class="industry" id="branza-${i.code}"><img src="/_sklepo/branze/${i.code}.webp" width="400" height="313" loading="lazy" alt="${esc(i.alt)}"><h3>${esc(i.name)}</h3><p>${esc(i.text)}</p></article>`).join('')}</div></div></section>
<section class="section" id="funkcje"><div class="wrap split reverse"><div class="copy"><span class="eyebrow">Zarządzanie sprzedażą</span><h2>Cała sprzedaż.<br>Jedno miejsce.</h2>
  <p>Od katalogu produktów przez obsługę zamówień po zwroty i faktury — codzienna praca sklepu w jednym panelu, także na telefonie.</p>
  <div class="checks"><span>Produkty, warianty i magazyn</span><span>Zamówienia i etykiety wysyłek</span><span>Zwroty i reklamacje</span><span>Klienci, opinie i newsletter</span><span>Promocje i kody rabatowe</span><span>Zespół z uprawnieniami</span></div>
  <a class="btn" href="${panel}/rejestracja">Załóż sklep ${ARROW}</a></div>
  <div class="visual"><img src="/_sklepo/dashboard.webp" width="1659" height="828" loading="lazy" alt="Panel sklepu na laptopie i lista zamówień na telefonie"></div></div></section>

<section class="section seo" id="seo"><div class="wrap split"><div class="copy"><span class="eyebrow">SEO i marketing</span><h2>Nie tylko otwórz sklep.<br>Daj się znaleźć.</h2>
  <p>Tytuły i opisy dla Google uzupełniają się same, a podgląd wyniku wyszukiwania widzisz przy każdym produkcie i kategorii. Mapa strony, przekierowania po zmianie adresu i pliki produktowe dla Google Zakupów, Ceneo i Facebooka działają od razu.</p>
  <div class="checks"><span>Podgląd wyniku w Google</span><span>Przekierowania 301</span><span>Mapa strony i dane produktu</span><span>Feedy produktowe</span></div></div>
  <div class="seo-art" aria-hidden="true"><div class="serp"><small>sklep.pl › kategoria › kremy</small><h3>Krem nawilżający z kwasem hialuronowym</h3><p>Lekka formuła na co dzień. Sprawdź skład i dostępne pojemności — wysyłka w 24 h.</p></div>
  <div class="editor"><b>SEO produktu</b><label>Tytuł strony</label><div class="field">Krem nawilżający z kwasem hialuronowym</div><label>Opis</label><div class="field">Lekka formuła na co dzień. Sprawdź skład…</div></div></div></div></section>

<section class="section soft" id="integracje"><div class="wrap"><div class="headrow"><div><span class="eyebrow">Integracje</span><h2>Połącz narzędzia.<br>Uprość codzienność.</h2>
  <p>Płatności, kurierzy, marketplace'y, księgowość i marketing — podłączasz je w panelu, a dane dostępowe przechowujemy zaszyfrowane.</p></div>
  <a class="btn out" href="/integracje">Instrukcje krok po kroku ${ARROW}</a></div>
  <ul class="sr">${WALL_LOGOS.map((l) => `<li>${esc(l.name)}</li>`).join('')}</ul>
  <div class="logo-wall" aria-hidden="true">${[0, 7, 14, 20].map((shift) => {
    const row = [...WALL_LOGOS.slice(shift), ...WALL_LOGOS.slice(0, shift)];
    // Twice in a row: the track moves by half its width and starts over without a jump
    return `<div class="logo-track">${[...row, ...row].map((l) => `<span class="logo-tile"><img src="/_sklepo/brands/${l.file}" alt="" loading="lazy"></span>`).join('')}</div>`;
  }).join('')}</div></div></section>

<section class="section" id="start"><div class="wrap steps"><div><span class="eyebrow">Jak zacząć</span><h2>Od pomysłu do<br>pierwszego zamówienia.</h2>
  <p style="margin-top:20px">Sklep zakładasz w kilka minut. Przykładowe produkty szablonu pomogą zobaczyć, jak będzie wyglądał, zanim dodasz własne.</p>
  <div class="actions"><a class="btn" href="${panel}/rejestracja">Załóż konto ${ARROW}</a></div></div>
  <ol class="steplist"><li class="step"><span class="num">01</span><div><h3>Załóż konto i sklep</h3><p>Podaj nazwę i branżę — sklep od razu dostaje adres w domenie Sklepo.</p></div></li>
  <li class="step"><span class="num">02</span><div><h3>Wybierz szablon</h3><p>Dopasuj sekcje, zdjęcia i kolory w edytorze wyglądu.</p></div></li>
  <li class="step"><span class="num">03</span><div><h3>Dodaj produkty</h3><p>Zdjęcia, warianty, stany magazynowe i kategorie.</p></div></li>
  <li class="step"><span class="num">04</span><div><h3>Podłącz płatności i wysyłkę</h3><p>Uzupełnij regulamin, opublikuj sklep i przyjmuj zamówienia.</p></div></li></ol></div></section>

<section class="section soft" id="cennik"><div class="wrap"><div class="center"><span class="eyebrow">Cennik</span><h2>Plan dla Twojego biznesu.</h2>
  <p style="margin-top:14px">${noFee ? 'Bez prowizji od sprzedaży. ' : ''}Plan zmienisz w każdej chwili w panelu sklepu.</p></div>${pricing(d.plans, d.panelUrl)}${d.plans?.plans.length ? `<p class="center compare-link"><a class="btn out" href="/cennik#porownanie">Porównaj plany szczegółowo ${ARROW}</a></p>` : ''}</div></section>

<section class="section support" id="wsparcie"><div class="wrap"><header class="support-intro"><div><span class="eyebrow"><span class="dot" aria-hidden="true"></span>Wsparcie i rozwój</span>
  <h2>Twój biznes. Nie musisz<br>rozwijać go w pojedynkę.</h2></div><p>Od pierwszych kroków po kolejne etapy sprzedaży — wszystko, czego potrzebujesz do prowadzenia sklepu, masz pod ręką.</p></header>
  <div class="support-items">
  <article><svg viewBox="0 0 48 48" aria-hidden="true"><path d="M8 25v-5a16 16 0 0 1 32 0v5M8 24H6a3 3 0 0 0-3 3v6a3 3 0 0 0 3 3h7V24zm32 0h2a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3h-7V24zM39 36v2a5 5 0 0 1-5 5h-7"/><rect x="21" y="40" width="7" height="5" rx="2"/></svg>
    <h3>Odpowiedzi, kiedy ich potrzebujesz</h3><p>Najczęstsze pytania o próbny okres, płatności, wysyłki, przepisy i własną domenę — w jednym miejscu.</p><a href="/faq">Centrum pomocy <span aria-hidden="true">↗</span></a></article>
  <article><svg viewBox="0 0 48 48" aria-hidden="true"><rect x="5" y="5" width="15" height="15" rx="3"/><rect x="5" y="28" width="15" height="15" rx="3"/><rect x="28" y="28" width="15" height="15" rx="3"/><path d="M35.5 5v15M28 12.5h15"/></svg>
    <h3>Twój sklep, Twoje narzędzia</h3><p>Płatności, kurierzy, marketplace'y, faktury i pliki produktowe podłączasz w panelu, bez programisty.</p><a href="/integracje">Poznaj integracje <span aria-hidden="true">↗</span></a></article>
  <article><svg viewBox="0 0 48 48" aria-hidden="true"><path d="M24 12C18 6 10 6 4 9v29c7-3 14-2 20 3 6-5 13-6 20-3V9c-6-3-14-3-20 3zm0 0v29M10 17c3-1 6 0 9 2m-9 5c3-1 6 0 9 2m10-7c3-2 6-3 9-2m-9 9c3-2 6-3 9-2"/></svg>
    <h3>Podpowiedzi tam, gdzie pracujesz</h3><p>Opisy dla Google z podglądem wyniku, podpowiedzi wagi i wymiarów paczki, gotowe warianty dla Twojej branży.</p><a href="#seo">SEO i marketing <span aria-hidden="true">↗</span></a></article>
  <article><svg viewBox="0 0 48 48" aria-hidden="true"><rect x="4" y="7" width="40" height="34" rx="4"/><path d="M4 16h40M10 11.5h.1m5 0h.1m5 0h.1M11 23h12v11H11zM29 24h8m-8 5h8m-8 5h5"/></svg>
    <h3>Dobry start od pierwszego dnia</h3><p>Wybierz szablon, dopasuj wygląd i zobacz, jak będzie wyglądał Twój sklep, zanim go opublikujesz.</p><a href="/szablony">Odkryj szablony <span aria-hidden="true">↗</span></a></article>
  </div></div></section>

<section class="section" id="faq"><div class="wrap"><h2 class="center">Najczęściej zadawane pytania</h2><div class="faq">${faq(noFee).map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}</div>
  <p class="center" style="margin-top:32px"><a class="btn out" href="/faq">Zobacz wszystkie pytania ${ARROW}</a></p></div></section>

<section class="end"><div class="wrap"><h2>Twój kolejny krok<br>w e-commerce.</h2><p>Stwórz miejsce, w którym Twoja marka może się rozwijać.</p>
  <div class="actions"><a class="btn" href="${panel}/rejestracja">Załóż sklep ${ARROW}</a></div></div></section>
</main>
${siteFooter(d, 'home')}`;
}

// ---------------------------------------------------------------------------------------------- shared parts

/** The site's pages. On the home page section links stay "#…"; on the others they lead back to "/#…". */
export type LandingPage = 'home' | 'cennik' | 'kontakt' | 'szablony' | 'blog' | 'artykul' | 'faq' | 'integracje' | 'integracja' | 'platforma' | 'funkcja';

/** Title and description of each sub-page (the home page has LANDING_TITLE / LANDING_DESCRIPTION). */
export const PAGE_META: Record<Exclude<LandingPage, 'home' | 'artykul' | 'integracja' | 'funkcja'>, { title: string; description: string }> = {
  platforma: { title: 'Możliwości platformy — edytor, sprzedaż, promocje i SEO | Sklepo',
    description: 'Co potrafi Sklepo: edytor wyglądu i szablony, produkty i magazyn, zamówienia i wysyłki, zwroty, klienci i opinie, promocje z Omnibusem, SEO i raporty sprzedaży.' },
  integracje: { title: 'Integracje — płatności, kurierzy, Allegro i faktury | Sklepo',
    description: 'Integracje Sklepo: Stripe, Przelewy24, PayU, Tpay, InPost, Furgonetka, Apaczka, Allegro, BaseLinker, Fakturownia, Google Zakupy, Meta i Ceneo — z instrukcją krok po kroku.' },
  szablony: { title: 'Szablony sklepów internetowych | Sklepo',
    description: 'Szablony sklepów Sklepo: gotowe układy dla różnych branż z edytorem wyglądu, kolorami i podglądem na telefonie. Dostępne w każdym planie.' },
  blog: { title: 'Blog e-commerce — poradniki o sprzedaży online | Sklepo',
    description: 'Praktyczne poradniki o zakładaniu sklepu internetowego, marketingu, SEO i prowadzeniu sprzedaży online.' },
  cennik: { title: 'Cennik — plany sklepu internetowego | Sklepo',
    description: 'Plany Sklepo: ceny miesięczne i roczne, limity produktów i zespołu oraz szczegółowe porównanie funkcji każdego planu.' },
  faq: { title: 'Najczęściej zadawane pytania — centrum pomocy | Sklepo',
    description: 'Odpowiedzi na pytania o Sklepo: zakładanie sklepu, szablony, produkty, płatności, wysyłki, marketing, SEO, przepisy i plany.' },
  kontakt: { title: 'Kontakt — porozmawiajmy o Twoim sklepie | Sklepo',
    description: 'Napisz do zespołu Sklepo: pytania o ofertę i plany, pomoc techniczna oraz przeniesienie sklepu z innej platformy.' },
};

function trialDays(d: LandingData): number {
  return d.plans?.plans.reduce((m, p) => Math.max(m, p.trialDays), 0) ?? 0;
}

/** No plan takes a share of sales (fees.transaction_bps = 0 everywhere) — only then the pages say so. */
function noFeeOf(d: LandingData): boolean {
  return !!d.plans?.plans.length && d.plans.plans.every((p) => Number(p.entitlements['fees.transaction_bps'] ?? 0) === 0);
}

const brand = (cls = '') => `<a class="brand${cls}" href="/" aria-label="Sklepo — strona główna"><span class="mark" aria-hidden="true"></span><span aria-hidden="true">sklepo.</span></a>`;

function siteHeader(d: LandingData, page: LandingPage, readingBar = false): string {
  const panel = esc(d.panelUrl);
  const s = page === 'home' ? '' : '/';
  const cur = (...p: LandingPage[]) => (p.includes(page) ? ' aria-current="page"' : '');
  const link = (integrations: string, platform = `<a href="/platforma"${cur('platforma', 'funkcja')}>Platforma</a>`) => `${platform}<a href="/szablony"${cur('szablony')}>Szablony</a>${integrations}<a href="/cennik"${cur('cennik')}>Cennik</a><a href="/blog"${cur('blog', 'artykul')}>Blog</a><a href="/kontakt"${cur('kontakt')}>Kontakt</a>`;
  const links = link(`<a href="/integracje"${cur('integracje', 'integracja')}>Integracje</a>`);
  return `<a class="skip" href="#main">Przejdź do treści</a>
<header class="nav"><div class="wrap navin">${brand()}
  <nav class="navlinks" aria-label="Menu główne">${link(integrationsMenu(cur('integracje', 'integracja')), platformMenu(cur('platforma', 'funkcja')))}</nav>
  <details class="menu"><summary aria-label="Menu"><span aria-hidden="true">☰</span></summary>
    <nav class="menulinks" aria-label="Menu główne (telefon)">${links}${d.signedIn ? '' : `<a href="${panel}/logowanie">Zaloguj się</a>`}</nav>
  </details>
  <div class="navcta">${d.signedIn
    ? `<a class="btn" href="${panel}/start">Przejdź do panelu ${ARROW}</a>`
    : `<a class="login" href="${panel}/logowanie">Zaloguj się</a><a class="btn" href="${panel}/rejestracja">Załóż sklep ${ARROW}</a>`}</div>
</div>${readingBar ? '<div class="read-bar" aria-hidden="true"><span data-read-bar></span></div>' : ''}</header>`;
}

function siteFooter(d: LandingData, page: LandingPage): string {
  const panel = esc(d.panelUrl);
  const s = page === 'home' ? '' : '/';
  return `<footer><div class="wrap">
  <div class="foottop"><div><h2>Twój biznes. Twoje możliwości.</h2><p>Stwórz własny sklep i rozwijaj sprzedaż online.</p></div>
    <a class="btn white" href="${panel}/rejestracja">Załóż sklep ${ARROW}</a></div>
  <div class="footgrid"><div class="footintro">${brand(' light')}<p>Platforma e-commerce dla przedsiębiorców i marek, które chcą sprzedawać na własnych zasadach.</p></div>
  <nav aria-label="Platforma"><h3>Platforma</h3><a href="/platforma/edytor-wygladu">Edytor wyglądu</a><a href="/platforma">Funkcjonalności</a><a href="/szablony">Szablony sklepów</a><a href="/platforma/seo-i-marketing">SEO i marketing</a><a href="/integracje">Integracje</a><a href="/cennik">Cennik</a></nav>
  <nav aria-label="Branże"><h3>Branże</h3>${INDUSTRIES.map((i) => `<a href="${s}#branza-${i.code}">${esc(i.name)}</a>`).join('')}</nav>
  <nav aria-label="Pomoc"><h3>Pomoc</h3><a href="${s}#start">Jak zacząć</a><a href="/faq">Najczęstsze pytania</a><a href="/blog">Blog</a><a href="/kontakt">Kontakt</a></nav>
  <nav aria-label="Konto"><h3>Konto</h3><a href="${panel}/rejestracja">Załóż sklep</a>${d.signedIn ? `<a href="${panel}/start">Twój panel</a>` : `<a href="${panel}/logowanie">Zaloguj się</a>`}</nav></div>
  <div class="footbottom"><span>© ${new Date().getFullYear()} Sklepo</span><span class="lang">Polski · PL · PLN</span></div></div></footer>`;
}

function endCta(panel: string): string {
  return `<section class="end"><div class="wrap"><h2>Twój kolejny krok<br>w e-commerce.</h2><p>Stwórz miejsce, w którym Twoja marka może się rozwijać.</p>
  <div class="actions"><a class="btn" href="${panel}/rejestracja">Załóż sklep ${ARROW}</a></div></div></section>`;
}

// ---------------------------------------------------------------------------------------------- /cennik

/** Questions about money only (the home page has the full list). */
function pricingFaq(d: LandingData): [string, string][] {
  const noFee = noFeeOf(d), trial = trialDays(d);
  const yearCheaper = !!d.plans?.plans.length && d.plans.plans.every((p) => {
    const m = p.prices.find((x) => x.interval === 'MONTH'), y = p.prices.find((x) => x.interval === 'YEAR');
    return !!m && !!y && y.monthlyAmountMinor < m.monthlyAmountMinor;
  });
  const out: [string, string][] = [
  faq(noFee)[0],
  ['Jak działa okres próbny?', trial > 0
    ? `Nowy sklep przez ${trial} ${plural(trial, 'dzień', 'dni', 'dni')} działa bez opłat. Przed końcem okresu próbnego wybierasz plan i płacisz za niego w panelu sklepu.`
    : 'Plan wybierasz i opłacasz w panelu sklepu po założeniu konta.'],
  ['Czy mogę zmienić plan później?', 'Tak, w panelu sklepu. Wyższy plan działa od razu — dopłacasz różnicę, a niewykorzystana część obecnego okresu jest zaliczana. Niższy plan zaczyna obowiązywać od końca opłaconego okresu.'],
  ];
  if (yearCheaper) out.push(['Czy płatność roczna się opłaca?', 'Tak — w płatności rocznej każdy miesiąc kosztuje mniej. Ile oszczędzasz w każdym planie, pokazuje tabela porównania.']);
  return out;
}

/** The pricing page: plan cards, the detailed comparison (sticky plan header) and pricing questions. */
export function pricingBody(d: LandingData): string {
  const panel = esc(d.panelUrl);
  const noFee = noFeeOf(d);
  const trial = trialDays(d);
  return `${siteHeader(d, 'cennik')}
<main id="main">
<section class="subhero"><div class="wrap"><span class="eyebrow">Cennik</span><h1>Plan dla Twojego<br>biznesu.</h1>
  <p>${noFee ? 'Bez prowizji od sprzedaży. ' : ''}${trial > 0 ? `Każdy plan zaczynasz od ${trial} ${plural(trial, 'dnia', 'dni', 'dni')} za darmo. ` : ''}Plan zmienisz w każdej chwili w panelu sklepu.</p></div></section>
<section class="section soft tight" id="plany"><div class="wrap">${pricing(d.plans, d.panelUrl)}</div></section>
${d.plans?.plans.length ? `<section class="section" id="porownanie"><div class="wrap"><div class="center"><span class="eyebrow">Porównanie</span><h2>Wszystko, co dostajesz<br>w każdym planie.</h2>
  <p style="margin-top:14px">Ceny, limity i funkcje planów prosto z naszego cennika — te same, które obowiązują w panelu.</p></div>${compare(d.plans)}</div></section>` : ''}
<section class="section soft" id="pytania"><div class="wrap"><h2 class="center">Pytania o cennik</h2><div class="faq">${pricingFaq(d).map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}</div>
  <p class="center muted" style="margin-top:28px">Nie znalazłeś odpowiedzi? <a class="textlink" href="/kontakt?temat=OFFER#formularz">Napisz do nas</a></p></div></section>
${endCta(panel)}
</main>
${siteFooter(d, 'cennik')}`;
}

// ---------------------------------------------------------------------------------------------- /faq

export interface FaqGroup { id: string; title: string; intro: string; icon: string; items: [string, string][]; }

/**
 * The help centre: every answer describes what the platform really does today (panel, storefront and integrations).
 * Answers are our own text; "[label](/path)" becomes a link. Plan facts (trial, fees, yearly price) come from the plans.
 */
export function faqGroups(d: LandingData): FaqGroup[] {
  const noFee = noFeeOf(d), trial = trialDays(d), money = pricingFaq(d);
  return [
    { id: 'start', title: 'Zakładanie sklepu', intro: 'Konto, pierwszy sklep i okres próbny.', icon: 'M5 12h14M12 5l7 7-7 7', items: [
      ['Jak założyć sklep w Sklepo?', 'Zakładasz konto i potwierdzasz adres e-mail. Potem podajesz nazwę sklepu, adres w internecie i branżę — na jej podstawie dostajesz startowe kategorie i podpowiedzi wariantów. Wybierasz szablon, dodajesz produkty, podłączasz płatności i wysyłki, a na koniec publikujesz sklep.'],
      ['Ile trwa uruchomienie sklepu?', 'Sam sklep skonfigurujesz w kilka godzin. Najwięcej czasu zajmują zwykle zdjęcia i opisy produktów oraz weryfikacja u operatora płatności, która trwa od jednego do kilku dni roboczych. Kolejne kroki opisujemy w poradniku [Jak założyć sklep internetowy?](/blog/jak-zalozyc-sklep-internetowy).'],
      money[1],
      ['Czy potrzebuję programisty?', 'Nie. Szablon wybierasz z galerii, a w edytorze wyglądu zmieniasz sekcje, teksty, zdjęcia i kolory, widząc od razu podgląd na komputerze i telefonie. Produkty, zamówienia i ustawienia obsługujesz w panelu bez kodu.'],
      ['Czy muszę mieć firmę, żeby sprzedawać?', 'Sklepo nie wymaga firmy do założenia konta, ale sprzedaż to działalność, która ma swoje zasady. Możesz prowadzić jednoosobową działalność, spółkę albo — w małej skali — działalność nierejestrowaną. Operatorzy płatności mają własne wymagania co do danych sprzedawcy. Więcej w poradniku [Sklep internetowy bez działalności gospodarczej](/blog/sklep-internetowy-bez-dzialalnosci).'],
      ['Czy mogę prowadzić kilka sklepów na jednym koncie?', 'Tak. Na jednym koncie możesz założyć kilka sklepów i przełączać się między nimi w panelu. Każdy sklep ma własne produkty, zamówienia, wygląd i plan.'],
      ['Mam sklep na innej platformie. Czy mogę go przenieść?', 'Tak. Klientów zaimportujesz z pliku CSV, a stare adresy stron przekierujesz na nowe przekierowaniami 301, żeby nie stracić ruchu z Google. Przy większym sklepie [napisz do nas](/kontakt?temat=MIGRATION#formularz) — podpowiemy, od czego zacząć. Plan przeprowadzki opisujemy w poradniku [Jak przenieść sklep internetowy?](/blog/jak-przeniesc-sklep-internetowy).'],
    ] },
    { id: 'wyglad', title: 'Wygląd i szablony', intro: 'Szablony, edytor wyglądu i strony sklepu.', icon: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z', items: [
      ['Ile szablonów mogę wybrać?', `W galerii jest ${d.templates.length} ${plural(d.templates.length, 'szablon', 'szablony', 'szablonów')} dla różnych branż, dostępnych w każdym planie. Każdy obejrzysz na żywo jako działający sklep demonstracyjny — zobacz [katalog szablonów](/szablony).`],
      ['Co zmienię w edytorze wyglądu?', 'Kolejność i zawartość sekcji strony głównej i podstron, teksty, zdjęcia, przyciski, nagłówek z logo i menu, stopkę oraz paletę kolorów całego szablonu — a w razie potrzeby kolory każdej sekcji osobno. Zmiany widzisz w podglądzie na komputerze i telefonie, a klienci zobaczą je dopiero po publikacji.'],
      ['Czy mogę później zmienić szablon?', 'Tak, w panelu w sekcji Wygląd. Produkty, kategorie, strony, wpisy na blogu, klienci i zamówienia nie zależą od szablonu, więc zostają bez zmian. Wygląd nowego szablonu dopasowujesz w edytorze.'],
      ['Czy sklep dobrze działa na telefonie?', 'Tak. Szablony są zaprojektowane z myślą o telefonach, a edytor ma osobny podgląd mobilny, w którym sprawdzisz każdą zmianę przed publikacją.'],
      ['Czy mogę dodać własne strony i blog?', 'Tak. W sekcji Treści tworzysz strony informacyjne (na przykład O nas, Dostawa, FAQ sklepu) i wpisy na blogu sklepu w edytorze z podglądem, a w edytorze menu decydujesz, co pokazuje się w nawigacji i stopce.'],
      ['Czy mogę używać własnego logo i zdjęć?', 'Tak. Logo, zdjęcia sekcji, kategorii i produktów wgrywasz w panelu. Zdjęcia produktów przeciągasz prosto do edytora, a kolejność ustawiasz, przesuwając je myszką. Ze zdjęć usuwamy dane EXIF, na przykład lokalizację z telefonu.'],
    ] },
    { id: 'produkty', title: 'Produkty i magazyn', intro: 'Katalog, warianty, stany i premiery.', icon: 'M21 8 12 3 3 8v8l9 5 9-5zM3 8l9 5 9-5M12 13v8', items: [
      ['Ile produktów mogę dodać?', 'To zależy od planu — limity każdego planu znajdziesz w [cenniku](/cennik). Gdy sklep urośnie, zmienisz plan w panelu bez przenoszenia danych.'],
      ['Jak działają warianty?', 'Produkt może mieć warianty, na przykład rozmiar i kolor. Gotowe zestawy wartości dobieramy do branży sklepu, a każdy wariant ma osobny stan magazynowy, więc klient nie kupi rozmiaru, którego już nie ma.'],
      ['Czy mogę sprzedawać produkty, których nie mam w magazynie?', 'Tak. Przy wariancie możesz włączyć sprzedaż, gdy brak towaru w magazynie — przydaje się przy produkcji na zamówienie i przedsprzedaży. Domyślnie sklep nie sprzeda więcej, niż masz na stanie.'],
      ['Czy mogę zapowiedzieć premierę produktu?', 'Tak. Produkt możesz ustawić jako premierę (drop) z datą — sklep pokaże zapowiedź z licznikiem, a sprzedaż ruszy w wybranym momencie.'],
      ['Jak uporządkować produkty w kategorie?', 'Kategorie tworzysz jako drzewo z podkategoriami, z własnym opisem, zdjęciem i ustawieniami SEO. Przy zakładaniu sklepu dostajesz startowe kategorie dopasowane do branży, które możesz zmienić.'],
      ['Czy mogę wyeksportować produkty?', 'Tak, listę produktów pobierzesz z panelu jako plik CSV. Klientów możesz zarówno eksportować, jak i importować z pliku CSV.'],
      ['Jak pilnować stanów przy sprzedaży w kilku miejscach?', 'Sprzedaż na Allegro przez integrację zmniejsza stan w sklepie, a BaseLinker synchronizuje produkty, stany i zamówienia z innymi marketplace’ami. Dzięki temu jeden towar nie zostanie sprzedany dwa razy.'],
    ] },
    { id: 'zamowienia', title: 'Płatności, wysyłka i zamówienia', intro: 'Jak klienci płacą, jak wysyłasz paczki.', icon: 'M3 7h13v10H3zM16 10h4l1 3v4h-5M7 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM18 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4z', items: [
      ['Jakie płatności mogę podłączyć?', 'Płatności online przez Przelewy24, PayU, Tpay lub Stripe — BLIK, szybkie przelewy, karty, a u części operatorów także Google Pay, Apple Pay i raty. Do tego przelew tradycyjny i płatność przy odbiorze. Umowę zawierasz bezpośrednio z wybranym operatorem.'],
      ['Kiedy dostaję pieniądze za zamówienia?', 'Płatności online trafiają do operatora płatności, z którym masz umowę, i to on wypłaca je na Twoje konto według swoich zasad. Sklepo nie przechowuje pieniędzy Twoich klientów.'],
      ['Jakich kurierów mogę używać?', 'InPost bezpośrednio — z wyborem paczkomatu na mapie w koszyku — oraz Furgonetkę i Apaczkę, które dają dostęp do wielu przewoźników z jednego konta (między innymi DPD, DHL, GLS, UPS, FedEx, Poczta Polska, ORLEN Paczka). Etykiety generujesz z zamówienia, a klient dostaje numer do śledzenia.'],
      ['Czy klient musi zakładać konto, żeby kupić?', 'Nie. Klient może złożyć zamówienie bez konta, podając tylko dane do wysyłki. Jeśli chce, zakłada konto w sklepie — także jednym kliknięciem przez Google — i widzi historię zamówień, adresy, ulubione produkty i swoje zwroty.'],
      ['Jak obsługuję zwroty?', 'Klient zgłasza zwrot na swoim koncie w sklepie, a Ty widzisz zgłoszenia w panelu w sekcji Zwroty i prowadzisz je do końca. Sklep informuje o prawie do odstąpienia od umowy w ciągu 14 dni.'],
      ['Czy mogę dodać zamówienie ręcznie?', 'Tak. Zamówienie złożone telefonicznie albo w wiadomości wprowadzisz w panelu — trafi na tę samą listę, z tymi samymi statusami i wysyłką.'],
      ['Jak wystawiam faktury?', 'Przez integrację z Fakturownią — faktura VAT do zamówienia powstaje sama po opłaceniu albo jednym kliknięciem w panelu.'],
    ] },
    { id: 'marketing', title: 'Marketing i SEO', intro: 'Promocje, newsletter, Google i marketplace’y.', icon: 'M3 11l18-8-8 18-2-8z', items: [
      ['Jak przygotować promocję?', 'W sekcji Promocje ustawiasz obniżkę na wybrane produkty lub kategorie z datą początku i końca. Sklep sam pokazuje cenę promocyjną, najniższą cenę z 30 dni przed obniżką, baner kampanii i licznik do końca promocji w stylu Twojego szablonu.'],
      ['Czy mogę tworzyć kody rabatowe?', 'Tak — procentowe, kwotowe albo na darmową dostawę, z datami ważności, minimalną wartością koszyka i limitem użyć. Klient wpisuje kod w koszyku.'],
      ['Jak działa newsletter?', 'Klienci zapisują się w sklepie i potwierdzają zapis linkiem w e-mailu (double opt-in), więc masz dowód zgody. Listę subskrybentów eksportujesz z panelu do wybranego narzędzia do wysyłki.'],
      ['Jak Sklepo pomaga w SEO?', 'Każdy produkt, kategoria i strona ma własny adres, tytuł i opis SEO z podglądem wyniku w Google i podpowiedziami. Sklep ma mapę strony i plik robots.txt, a w panelu ustawisz przekierowania 301. Wiedzę o pozycjonowaniu zebraliśmy w poradniku [SEO sklepu internetowego](/blog/seo-sklepu-internetowego).'],
      ['Czy mogę pokazywać produkty w Google Zakupach i na Ceneo?', 'Tak. Sklep udostępnia pliki produktowe dla Google Merchant Center (zakładka Zakupy i reklamy produktowe), Ceneo oraz katalog dla Facebooka i Instagrama.'],
      ['Czy mogę sprzedawać na Allegro?', 'Tak. Po połączeniu konta Allegro wystawiasz produkty jednym przyciskiem, a sprzedaż na Allegro zmniejsza stan w sklepie. Inne marketplace’y, takie jak Amazon, eBay czy Erli, obsłużysz przez BaseLinker.'],
      ['Czy klienci mogą wystawiać opinie?', 'Tak. Opinie trafiają do panelu, gdzie je publikujesz albo odrzucasz. Pamiętaj, żeby nie ukrywać opinii tylko dlatego, że są krytyczne — klienci i przepisy oczekują rzetelności.'],
    ] },
    { id: 'prawo', title: 'Przepisy i bezpieczeństwo', intro: 'Regulamin, RODO, Omnibus i ochrona konta.', icon: 'M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z', items: [
      ['Czy dostanę regulamin i politykę prywatności?', 'W panelu wygenerujesz wzory regulaminu sklepu (z informacją o prawie odstąpienia od umowy), polityki prywatności oraz stron Zwroty i reklamacje i Dostawa i płatności — z danymi Twojej firmy. To punkt wyjścia: sprawdź je i dostosuj do swojej działalności, a przy produktach regulowanych najlepiej daj je do przejrzenia prawnikowi.'],
      ['Czy sklep spełnia wymagania dyrektywy Omnibus?', 'Przy każdej obniżce sklep sam pokazuje najniższą cenę z 30 dni przed obniżką — liczoną z historii cen, a nie wpisywaną ręcznie.'],
      ['Kto odpowiada za dane klientów mojego sklepu?', 'Ty jesteś administratorem danych swoich klientów, a Sklepo przetwarza je w Twoim imieniu, żeby sklep mógł działać. Dane każdego sklepu są oddzielone od innych sklepów na poziomie bazy danych. Pytania o powierzenie przetwarzania danych [wyślij nam](/kontakt?temat=OTHER#formularz).'],
      ['Jak zabezpieczyć konto w panelu?', 'Włącz logowanie dwuetapowe z aplikacją uwierzytelniającą — przy logowaniu poza hasłem podasz 6-cyfrowy kod. Dostaniesz też kody zapasowe na wypadek utraty telefonu.'],
      ['Czy mogę dać dostęp pracownikom?', 'Tak. W sekcji Zespół zapraszasz osoby i nadajesz im rolę: administrator, menedżer, menedżer produktów, obsługa zamówień albo obsługa klienta. Każda rola widzi tylko to, czego potrzebuje. Liczba osób w zespole zależy od planu.'],
      ['Czy widzę, kto co zmienił w sklepie?', 'Tak. Dziennik zdarzeń pokazuje, kto i kiedy zmienił ustawienia, produkty czy zamówienia, razem z adresem IP.'],
    ] },
    { id: 'plany', title: 'Plany i rozliczenia', intro: 'Cennik, zmiana planu i domena.', icon: 'M3 5h18v14H3zM3 10h18M7 15h4', items: [
      money[0],
      ...money.slice(2),
      ['Czy Sklepo pobiera prowizję od sprzedaży?', noFee ? 'Nie. Płacisz tylko abonament planu. Opłaty za płatności online pobiera operator płatności, z którym masz umowę, według swojego cennika.' : 'Wysokość opłat od sprzedaży w każdym planie znajdziesz w szczegółowym porównaniu w [cenniku](/cennik). Opłaty za płatności online pobiera dodatkowo operator płatności według swojego cennika.'],
      ['Czy mogę mieć własną domenę?', 'Każdy sklep od razu działa pod adresem w domenie Sklepo. Podłączenie własnej domeny przygotowujemy — w planach, które ją obejmują, pojawi się w ustawieniach sklepu.'],
      ['Co się dzieje po okresie próbnym?', trial > 0 ? 'Przed końcem okresu próbnego wybierasz plan i opłacasz go w panelu sklepu. Wszystko, co przygotujesz w okresie próbnym — produkty, wygląd, ustawienia — zostaje.' : 'Plan wybierasz i opłacasz w panelu sklepu. Wszystko, co przygotujesz przed płatnością, zostaje w sklepie.'],
    ] },
  ];
}

/** "[label](/path)" in our own answers becomes a link (the text is escaped first). */
function faqAnswer(a: string): string {
  return esc(a).replace(/\[([^\]]+)\]\((\/[^)\s]*)\)/g, '<a class="textlink" href="$2">$1</a>');
}

function faqSlug(s: string): string {
  return s.toLocaleLowerCase('pl').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 70);
}

const faqIcon = (path: string) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`;

/** Structured data of the help centre (FAQPage) for search engines; links become plain text. */
export function faqJsonLd(d: LandingData): string {
  const plain = (a: string) => a.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1');
  const data = { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faqGroups(d).flatMap((g) => g.items).map(([q, a]) => ({
    '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: plain(a) } })) };
  return `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`;
}

/** The help centre: search, topic tiles, a sticky topic list and every question grouped by topic. */
export function faqBody(d: LandingData): string {
  const panel = esc(d.panelUrl);
  const groups = faqGroups(d);
  const total = groups.reduce((n, g) => n + g.items.length, 0);
  return `${siteHeader(d, 'faq')}
<main id="main">
<section class="subhero help-hero"><div class="wrap"><span class="eyebrow">Centrum pomocy</span><h1>Najczęściej zadawane<br>pytania.</h1>
  <p>Odpowiedzi o zakładaniu sklepu, wyglądzie, produktach, płatnościach, marketingu i przepisach — w jednym miejscu.</p>
  <label class="help-search"><span class="sr">Szukaj w pytaniach</span><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><input type="search" placeholder="Czego szukasz? Np. paczkomaty, faktury, domena" data-faq-search autocomplete="off"></label>
  <p class="help-count" data-faq-count data-all="${total} ${plural(total, 'odpowiedź', 'odpowiedzi', 'odpowiedzi')} w ${groups.length} tematach" aria-live="polite">${total} ${plural(total, 'odpowiedź', 'odpowiedzi', 'odpowiedzi')} w ${groups.length} tematach</p></div></section>
<section class="section help-topics-wrap tight" data-faq-topics><div class="wrap"><div class="help-topics">${groups.map((g) => `<a class="help-topic" href="#${g.id}">${faqIcon(g.icon)}<b>${esc(g.title)}</b><span>${esc(g.intro)}</span><small>${g.items.length} ${plural(g.items.length, 'pytanie', 'pytania', 'pytań')}</small></a>`).join('')}</div></div></section>
<section class="section help"><div class="wrap help-grid">
  <nav class="help-nav" aria-label="Tematy pytań"><h2>Tematy</h2><ol>${groups.map((g) => `<li><a href="#${g.id}">${esc(g.title)}<span>${g.items.length}</span></a></li>`).join('')}</ol>
    <div class="help-nav-box"><b>Nie ma tu Twojego pytania?</b><a class="btn" href="/kontakt?temat=SUPPORT#formularz">Napisz do nas ${ARROW}</a></div></nav>
  <div class="help-list">${groups.map((g) => `<section class="help-group" id="${g.id}" data-faq-group><h2>${esc(g.title)}</h2><div class="faq">${g.items.map(([q, a]) => {
    const id = `${g.id}-${faqSlug(q)}`;
    return `<details id="${id}" data-faq-item data-search="${esc(`${q} ${a.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')}`.toLocaleLowerCase('pl'))}"><summary>${esc(q)}</summary><div class="faq-a"><p>${faqAnswer(a)}</p><a class="faq-link" href="#${id}" aria-label="Link do pytania: ${esc(q)}">#</a></div></details>`;
  }).join('')}</div></section>`).join('')}
    <div class="help-empty" data-faq-empty hidden><h3>Nie znaleźliśmy pytań pasujących do wyszukiwania.</h3><p>Spróbuj innego słowa albo napisz do nas — odpowiemy na podany adres e-mail.</p><a class="btn out" href="/kontakt?temat=SUPPORT#formularz">Napisz do nas ${ARROW}</a></div>
  </div>
</div></section>
<section class="section soft help-more"><div class="wrap"><h2 class="center">Nadal szukasz odpowiedzi?</h2><div class="quick-items">
  <article>${ICONS.support}<h3>Pomoc techniczna</h3><p>Masz sklep w Sklepo i coś nie działa? Opisz problem i podaj adres sklepu.</p><a href="/kontakt?temat=SUPPORT#formularz">Zgłoś problem <span aria-hidden="true">↗</span></a></article>
  <article>${ICONS.offer}<h3>Oferta i plany</h3><p>Pomożemy dobrać plan do liczby produktów, zespołu i skali sprzedaży.</p><a href="/kontakt?temat=OFFER#formularz">Zapytaj o ofertę <span aria-hidden="true">↗</span></a></article>
  <article>${ICONS.grid}<h3>Poradniki na blogu</h3><p>Formalności, koszty, SEO, marketing i sprzedaż w konkretnych branżach.</p><a href="/blog">Czytaj poradniki <span aria-hidden="true">↗</span></a></article>
</div></div></section>
${endCta(panel)}
</main>
${siteFooter(d, 'faq')}`;
}

/** The blog's search (the panel; the platform domain runs the same in landing.js): looks through every page of the
 * list; an empty search brings back the current page and its pager. */
export function filterBlog(root: Document | ShadowRoot, query: string): void {
  const q = query.toLocaleLowerCase('pl').trim();
  const list = root.querySelector<HTMLElement>('.posts[data-current-page]') ?? root.querySelector<HTMLElement>('.posts');
  const current = list?.dataset['currentPage'];
  let shown = 0;
  list?.querySelectorAll<HTMLElement>('.post').forEach((p) => {
    p.hidden = q ? !(p.dataset['search'] ?? '').includes(q) : !!current && !!p.dataset['page'] && p.dataset['page'] !== current;
    if (q && !p.hidden) shown++;
  });
  const empty = root.querySelector<HTMLElement>('[data-blog-empty]');
  if (empty) empty.hidden = !q || shown > 0;
  const pager = root.querySelector<HTMLElement>('[data-blog-pager]');
  if (pager) pager.hidden = !!q;
}

/** The help centre's search (the panel; the platform domain runs the same in landing.js): hides what does not match. */
export function filterFaq(root: Document | ShadowRoot, query: string): void {
  const q = query.toLocaleLowerCase('pl').trim();
  let shown = 0;
  root.querySelectorAll<HTMLElement>('[data-faq-group]').forEach((g) => {
    let inGroup = 0;
    g.querySelectorAll<HTMLDetailsElement>('[data-faq-item]').forEach((it) => {
      it.hidden = !!q && !(it.dataset['search'] ?? '').includes(q);
      if (!it.hidden) inGroup++;
    });
    g.hidden = inGroup === 0;
    shown += inGroup;
  });
  const topics = root.querySelector<HTMLElement>('[data-faq-topics]');
  if (topics) topics.hidden = !!q;
  const empty = root.querySelector<HTMLElement>('[data-faq-empty]');
  if (empty) empty.hidden = shown > 0;
  const count = root.querySelector<HTMLElement>('[data-faq-count]');
  if (count) count.textContent = q ? `Znalezione: ${shown} ${plural(shown, 'odpowiedź', 'odpowiedzi', 'odpowiedzi')}` : count.dataset['all'] ?? count.textContent;
}

// ---------------------------------------------------------------------------------------------- /kontakt

/** Topics of the contact form (the backend's ContactMessages.Topic). */
export const CONTACT_TOPICS = [
  { code: 'OFFER', label: 'Oferta i cennik' },
  { code: 'SUPPORT', label: 'Pomoc techniczna' },
  { code: 'MIGRATION', label: 'Migracja sklepu' },
  { code: 'PARTNERSHIP', label: 'Współpraca' },
  { code: 'OTHER', label: 'Inny temat' },
] as const;

export type ContactTopic = (typeof CONTACT_TOPICS)[number]['code'];

export interface ContactPageData extends LandingData {
  /** Pre-selected topic (?temat=… in the address). */
  topic?: string | null;
  /** Cloudflare Turnstile site key when the platform has bot protection on (GET /api/v1/contact). */
  captchaSiteKey?: string | null;
}

const ICONS = {
  offer: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z"/><circle cx="7.5" cy="7.5" r="1.5"/></svg>',
  support: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 13v-1a8 8 0 0 1 16 0v1M4 13h2.5v6H5a1 1 0 0 1-1-1v-5zm16 0h-2.5v6H19a1 1 0 0 0 1-1v-5zM17.5 19a3 3 0 0 1-3 2.5H12"/></svg>',
  migration: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h13l-3-3M20 17H7l3 3"/></svg>',
  faq: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6M12 17h.01"/></svg>',
  price: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18M7 15h4"/></svg>',
  grid: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>',
};

/** The contact page: channels on the left, the form (sent to POST /api/v1/contact by the page's script) on the right. */
export function contactBody(d: ContactPageData): string {
  const panel = esc(d.panelUrl);
  const topic = CONTACT_TOPICS.some((t) => t.code === d.topic) ? d.topic : 'OFFER';
  const write = (code: ContactTopic, label: string) => `<a href="/kontakt?temat=${code}#formularz" data-topic="${code}">${label} <span aria-hidden="true">↗</span></a>`;
  return `${siteHeader(d, 'kontakt')}
<main id="main">
<section class="subhero photo-hero"><div class="wrap photo-hero-grid"><div><span class="eyebrow">Kontakt</span><h1>Porozmawiajmy o<br>Twoim biznesie.</h1>
  <p>Masz pytania, potrzebujesz pomocy albo chcesz przenieść sklep do Sklepo? Napisz do nas — odpowiemy na podany adres e-mail.</p></div>
  <img class="photo-hero-img" src="/_sklepo/kontakt.webp" width="1200" height="675" alt="Uśmiechnięta konsultantka ze słuchawkami pracuje przy laptopie" fetchpriority="high"></div></section>
<section class="section contact"><div class="wrap contact-grid">
  <div class="channels"><h2>Jak możemy pomóc?</h2><p class="intro">Wybierz temat, a wiadomość trafi od razu do właściwej osoby w zespole.</p>
    <article class="channel">${ICONS.offer}<div><h3>Oferta i cennik</h3><p>Pomożemy dobrać plan do liczby produktów, zespołu i skali sprzedaży.</p>${write('OFFER', 'Zapytaj o ofertę')}<a href="/cennik">Zobacz cennik <span aria-hidden="true">↗</span></a></div></article>
    <article class="channel">${ICONS.support}<div><h3>Pomoc techniczna</h3><p>Masz sklep w Sklepo i coś nie działa? Opisz problem i podaj adres sklepu.</p>${write('SUPPORT', 'Zgłoś problem')}<a href="/faq">Najczęstsze pytania <span aria-hidden="true">↗</span></a></div></article>
    <article class="channel">${ICONS.migration}<div><h3>Migracja sklepu</h3><p>Przenosisz sklep z innej platformy? Napisz, skąd i ile masz produktów — podpowiemy, jak zacząć.</p>${write('MIGRATION', 'Zapytaj o migrację')}</div></article>
  </div>
  <form class="formbox" id="formularz" data-contact novalidate>
    <h2>Wyślij wiadomość</h2>
    <div class="fields">
      <div><label for="c-name">Imię i nazwisko *</label><input id="c-name" name="name" autocomplete="name" maxlength="120" required></div>
      <div><label for="c-email">Adres e-mail *</label><input id="c-email" name="email" type="email" autocomplete="email" maxlength="320" required></div>
      <div class="full"><label for="c-topic">Temat</label><select id="c-topic" name="topic">${CONTACT_TOPICS.map((t) => `<option value="${t.code}"${t.code === topic ? ' selected' : ''}>${t.label}</option>`).join('')}</select></div>
      <div class="full"><label for="c-message">Wiadomość *</label><textarea id="c-message" name="message" rows="6" minlength="10" maxlength="5000" required placeholder="W czym możemy pomóc?"></textarea></div>
      <div class="hp" aria-hidden="true"><label for="c-website">Strona internetowa</label><input id="c-website" name="website" tabindex="-1" autocomplete="off"></div>
      ${d.captchaSiteKey ? `<div class="full" data-captcha="${esc(d.captchaSiteKey)}"></div>` : ''}
    </div>
    <button class="btn" type="submit">Wyślij wiadomość ${ARROW}</button>
    <p class="status" role="status" aria-live="polite"></p>
    <p class="note">Dane z formularza wykorzystamy wyłącznie, aby odpowiedzieć na Twoją wiadomość.</p>
  </form>
</div></section>
<section class="section quick"><div class="wrap quick-grid"><h2>Szybkie<br>odpowiedzi.</h2>
  <div class="quick-items">
    <article>${ICONS.faq}<h3>Najczęstsze pytania</h3><p>Okres próbny, płatności, wysyłki, przepisy i domena.</p><a href="/faq">Przejdź do pytań <span aria-hidden="true">↗</span></a></article>
    <article>${ICONS.price}<h3>Cennik i plany</h3><p>Ceny, limity i szczegółowe porównanie funkcji planów.</p><a href="/cennik">Zobacz cennik <span aria-hidden="true">↗</span></a></article>
    <article>${ICONS.grid}<h3>Możliwości platformy</h3><p>Edytor wyglądu, sprzedaż, SEO i integracje w jednym panelu.</p><a href="/platforma">Poznaj funkcje <span aria-hidden="true">↗</span></a></article>
  </div></div></section>
${endCta(panel)}
</main>
${siteFooter(d, 'kontakt')}`;
}

// ---------------------------------------------------------------------------------------------- the contact form

/** Messages of the contact form (the same in the panel and on the platform domain). */
export const CONTACT_TEXT = {
  invalid: 'Uzupełnij imię, poprawny adres e-mail i wiadomość (co najmniej 10 znaków).',
  captcha: 'Potwierdź, że nie jesteś robotem.',
  sending: 'Wysyłamy wiadomość…',
  sent: 'Dziękujemy! Wiadomość dotarła do nas — odpowiemy na podany adres e-mail.',
  limited: 'Wysłano już kilka wiadomości. Spróbuj ponownie za jakiś czas.',
  failed: 'Nie udało się wysłać wiadomości. Spróbuj ponownie za chwilę.',
};

// ---------------------------------------------------------------------------------------------- /szablony

/** What each template package declares (template.json: industries) and what the panel says about it (theme-meta). */
export const TEMPLATE_DETAILS: Record<string, { industries: string[]; features: string[] }> = {
  bawiloo: { industries: ['TOYS', 'KIDS', 'GIFTS', 'HOBBY'],
    features: ['Jasny, złoty wygląd', 'Kategorie ze zdjęciami bez tła i slider promocji', 'Ilustrowane ikony korzyści'] },
  lullora: { industries: ['KIDS', 'TOYS', 'COSMETICS', 'GIFTS'],
    features: ['Zdjęcie z wycięciami i kafelki pod banerem', 'Katalog z filtrem kategorii na stronie głównej', 'Spójne widoki koszyka, konta i zamówienia'] },
  nordivo: { industries: ['FURNITURE', 'HOME', 'GARDEN', 'HANDMADE'],
    features: ['Zdjęcie aranżacji z cenami produktów', 'Karuzela nowości i katalog z filtrem kategorii', 'Slider zestawów dopasowany do zdjęcia'] },
  velmira: { industries: ['COSMETICS', 'PERFUMES', 'MEDICAL', 'ECO'],
    features: ['Duży slider z bocznym kafelkiem', 'Karuzela produktów z zakładkami', 'Rytuały krok po kroku i pytania z odpowiedziami'] },
};

const INDUSTRY_LABELS: Record<string, string> = {
  TOYS: 'Zabawki', KIDS: 'Dla dzieci', GIFTS: 'Prezenty', HOBBY: 'Hobby', COSMETICS: 'Kosmetyki', PERFUMES: 'Perfumy', MEDICAL: 'Zdrowie',
  ECO: 'Eko', FURNITURE: 'Meble', HOME: 'Dom i wnętrza', GARDEN: 'Ogród', HANDMADE: 'Rękodzieło',
};

/** Filters of the template catalogue: a template shows under a filter when it declares one of its industries. */
export const TEMPLATE_FILTERS = [
  { code: 'dzieci', label: 'Dzieci i zabawki', industries: ['TOYS', 'KIDS'] },
  { code: 'uroda', label: 'Kosmetyki i uroda', industries: ['COSMETICS', 'PERFUMES'] },
  { code: 'dom', label: 'Dom i wnętrza', industries: ['FURNITURE', 'HOME', 'GARDEN'] },
  { code: 'prezenty', label: 'Prezenty i hobby', industries: ['GIFTS', 'HOBBY', 'HANDMADE'] },
] as const;

export interface TemplatesPageData extends LandingData {
  /** ?branza=… */
  filter?: string | null;
  /** Origin of the template demo host (demo.<platform domain>, a reserved store label): each template opens there with
   *  its example catalogue (`/?szablon=CODE`). Without it the cards only link to sign-up. */
  demoUrl?: string | null;
}

/** Address of a template's live demo (example products, buying switched off). */
export function templateDemoHref(demoUrl: string, code: string): string {
  return `${demoUrl.replace(/\/+$/, '')}/?szablon=${encodeURIComponent(code.toUpperCase())}`;
}

/** The template catalogue: every template package with its real screenshot, industries and features. */
export function templatesBody(d: TemplatesPageData): string {
  const panel = esc(d.panelUrl);
  const filter = TEMPLATE_FILTERS.find((f) => f.code === d.filter) ?? null;
  const list = d.templates.filter((t) => !filter || (TEMPLATE_DETAILS[t.code]?.industries ?? []).some((i) => (filter.industries as readonly string[]).includes(i)));
  const chip = (code: string | null, label: string) => `<a class="chip" href="/szablony${code ? `?branza=${code}` : ''}#katalog"${(filter?.code ?? null) === code ? ' aria-current="true"' : ''}>${label}</a>`;
  return `${siteHeader(d, 'szablony')}
<main id="main">
<section class="pagehead"><div class="wrap pagehead-grid"><div><span class="eyebrow">Inspiracje i szablony</span><h1>Dobry design.<br>Dobry początek.</h1>
  <p>Znajdź wygląd sklepu, który pasuje do Twojej marki. Każdy szablon zmienisz w edytorze — sekcje, zdjęcia i kolory — a podgląd zobaczysz na komputerze i telefonie.</p></div>
  <p class="pagehead-note">${d.templates.length} ${plural(d.templates.length, 'szablon', 'szablony', 'szablonów')} w katalogu<br><b>Wszystkie dostępne w każdym planie.</b></p></div></section>
<section class="section catalog" id="katalog"><div class="wrap">
  <nav class="chips" aria-label="Branże">${chip(null, 'Wszystkie')}${TEMPLATE_FILTERS.map((f) => chip(f.code, f.label)).join('')}</nav>
  <p class="count">${list.length} ${plural(list.length, 'szablon', 'szablony', 'szablonów')}${filter ? ` · ${esc(filter.label)}` : ''}</p>
  ${list.length ? `<div class="themes">${list.map((t) => {
    const det = TEMPLATE_DETAILS[t.code];
    const img = `<img src="/_sklepo/szablony/${esc(t.code)}.webp" width="800" height="538" loading="lazy" alt="Strona główna sklepu w szablonie ${esc(t.name)}">`;
    const demo = d.demoUrl ? esc(templateDemoHref(d.demoUrl, t.code)) : null;
    const small = `<small>${(det?.industries ?? []).slice(0, 3).map((i) => esc(INDUSTRY_LABELS[i] ?? i)).join(' · ')}</small>`;
    return `<article class="theme" id="szablon-${esc(t.code)}">${demo
      ? `<a class="theme-shot" href="${demo}" tabindex="-1" aria-hidden="true">${img}<span class="theme-view">Zobacz podgląd ${ARROW}</span></a>
      <div class="theme-meta"><div>${small}<h2><a href="${demo}">${esc(t.name)}</a></h2></div>
      <a class="round" href="${demo}" aria-label="Podgląd sklepu w szablonie ${esc(t.name)}">${ARROW}</a></div>`
      : `<div class="theme-shot">${img}</div>
      <div class="theme-meta"><div>${small}<h2>${esc(t.name)}</h2></div>
      <a class="round" href="${panel}/rejestracja" aria-label="Załóż sklep z szablonem ${esc(t.name)}">${ARROW}</a></div>`}
      <p>${esc(t.description)}</p>${det ? `<ul>${det.features.map((f) => `<li>${esc(f)}</li>`).join('')}</ul>` : ''}${demo ? `
      <a class="textlink theme-start" href="${panel}/rejestracja">Załóż sklep z tym szablonem <span aria-hidden="true">↗</span></a>` : ''}</article>`;
  }).join('')}</div>` : `<p class="empty">W tej branży nie mamy jeszcze szablonu. <a class="textlink" href="/szablony#katalog">Zobacz wszystkie</a></p>`}
</div></section>
<section class="section soft"><div class="wrap"><h2 class="center">Wybierz wygląd świadomie.</h2><div class="faq">${([
    ['Jak wybrać szablon sklepu internetowego?', 'Zacznij od rodzaju produktów i sposobu, w jaki chcesz je pokazać: duże zdjęcia aranżacji, katalog z filtrem kategorii czy slider promocji. Przy zakładaniu sklepu podpowiemy szablony pasujące do wybranej branży.'],
    ['Czy mogę zmienić szablon później?', 'Tak, w każdej chwili w panelu sklepu. Produkty, kategorie i strony zostają — zmienia się tylko wygląd.'],
    ['Czy mogę dopasować kolory i sekcje?', 'Tak. W edytorze wyglądu dodajesz i układasz sekcje, zmieniasz teksty i zdjęcia, a kolory ustawiasz dla całego sklepu albo każdej sekcji osobno.'],
    ['Jak sklep wygląda na telefonie?', 'Każdy szablon dopasowuje się do ekranu telefonu. W edytorze przełączasz podgląd między komputerem a telefonem, zanim opublikujesz zmiany.'],
  ] as [string, string][]).map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}</div></div></section>
<section class="end"><div class="wrap"><h2>Twój sklep.<br>Twój własny styl.</h2><p>Wybierz szablon i zobacz swój sklep jeszcze dziś.</p>
  <div class="actions"><a class="btn" href="${panel}/rejestracja">Załóż sklep ${ARROW}</a></div></div></section>
</main>
${siteFooter(d, 'szablony')}`;
}

// ---------------------------------------------------------------------------------------------- /blog

export const BLOG_CATEGORIES = [
  { code: 'START', slug: 'start', label: 'Start w e-commerce' },
  { code: 'MARKETING', slug: 'marketing', label: 'SEO i marketing' },
  { code: 'MANAGEMENT', slug: 'zarzadzanie', label: 'Zarządzanie sklepem' },
  { code: 'INDUSTRIES', slug: 'branze', label: 'Branże' },
] as const;

export type BlogCategory = (typeof BLOG_CATEGORIES)[number]['code'];

/** Cover illustrations bundled with the website (/_sklepo/blog/<code>.webp) — the backend accepts only these. */
export const BLOG_COVERS = [
  { code: 'start', label: 'Praca przy laptopie', alt: 'Właścicielka sklepu internetowego przy laptopie w pracowni', w: 1200, h: 675 },
  { code: 'analityka', label: 'Panel i statystyki', alt: 'Panel sklepu z wykresem sprzedaży na laptopie i telefonie', w: 1200, h: 599 },
  { code: 'design', label: 'Edytor wyglądu', alt: 'Edytor wyglądu sklepu z podglądem strony', w: 1200, h: 650 },
  { code: 'moda', label: 'Moda', alt: 'Kolorowe ubrania, buty i torebka', w: 840, h: 560 },
  { code: 'kosmetyki', label: 'Kosmetyki', alt: 'Kosmetyki w butelkach obok ręcznika i liści', w: 840, h: 560 },
  { code: 'produkty', label: 'Zdjęcia produktów', alt: 'Ubrania i dodatki ułożone do zdjęcia produktowego', w: 836, h: 471 },
  { code: 'wysylka', label: 'Pakowanie i wysyłka', alt: 'Osoba pakująca zamówienie do kartonu', w: 836, h: 471 },
  { code: 'elektronika', label: 'Elektronika', alt: 'Słuchawki i etui ze słuchawkami', w: 840, h: 560 },
  { code: 'zakladanie-sklepu', label: 'Zakładanie sklepu', alt: 'Właścicielka sklepu pakuje zamówienie w pracowni z wieszakiem ubrań', w: 1200, h: 675 },
  { code: 'koszty', label: 'Koszty i budżet', alt: 'Kalkulator, notatnik z listą wydatków i rachunki na biurku', w: 1200, h: 675 },
  { code: 'platformy', label: 'Platformy sklepowe', alt: 'Dwa monitory ze sklepem internetowym na kolorowym biurku', w: 1200, h: 675 },
  { code: 'co-sprzedawac', label: 'Produkty do sprzedaży', alt: 'Słuchawki, walizka, buty, świeca i kosmetyki na kolorowych podestach', w: 1200, h: 675 },
  { code: 'bez-kodu', label: 'Praca bez kodu', alt: 'Dłonie przy klawiaturze i myszce na pastelowym biurku', w: 1200, h: 675 },
  { code: 'odziez', label: 'Sklep z odzieżą', alt: 'Wieszak z kolorowymi ubraniami, torebka i buty w jasnym wnętrzu', w: 1200, h: 675 },
  { code: 'butik', label: 'Butik', alt: 'Wnętrze butiku z ubraniami na wieszakach i ladą', w: 1200, h: 675 },
  { code: 'kosmetyki-sprzedaz', label: 'Kosmetyki w sklepie', alt: 'Butelki i słoiczki kosmetyków na różowo-pomarańczowym tle', w: 1200, h: 675 },
  { code: 'bizuteria', label: 'Biżuteria', alt: 'Dłonie wykańczające pierścionek przy warsztacie jubilerskim', w: 1200, h: 675 },
  { code: 'pomysly', label: 'Pomysły na sklep', alt: 'Torebka, słuchawki, świeca i kosmetyk na pomarańczowo-różowym tle', w: 1200, h: 675 },
  { code: 'bez-dzialalnosci', label: 'Finanse i formalności', alt: 'Laptop, kalkulator, monety i wydruki z wykresami na biurku', w: 1200, h: 675 },
  { code: 'bez-magazynu', label: 'Sklep bez magazynu', alt: 'Laptop ze sklepem internetowym, paczki i notatnik na biurku', w: 1200, h: 675 },
  { code: 'wybor-platformy', label: 'Wybór platformy', alt: 'Monitor z kolorową grafiką na biurku z lampką i roślinami', w: 1200, h: 675 },
  { code: 'pierwszy-klient', label: 'Pierwsze zamówienie', alt: 'Kobieta pakuje zamówienie w magazynie sklepu', w: 1200, h: 675 },
  { code: 'rekodzielo', label: 'Rękodzieło', alt: 'Dłonie formujące ceramiczny kubek obok włóczki i ręcznie robionych naczyń', w: 1200, h: 675 },
  { code: 'swiece', label: 'Świece sojowe', alt: 'Zapalone świece sojowe w szklanych słoikach na pomarańczowym tle', w: 1200, h: 675 },
  { code: 'migracja', label: 'Migracja sklepu', alt: 'Laptop i monitor z tymi samymi produktami sklepu oraz segregator z katalogiem', w: 1200, h: 675 },
  { code: 'seo', label: 'SEO sklepu', alt: 'Notatnik z listą zadań SEO, wykresy i laptop na żółtym biurku', w: 1200, h: 675 },
  { code: 'instagram', label: 'Instagram', alt: 'Telefon na statywie nagrywający zdjęcie świecy i kosmetyków', w: 1200, h: 675 },
  { code: 'dostawcy', label: 'Dostawcy', alt: 'Osoba z tabletem w magazynie, obok próbki produktów i kartony', w: 1200, h: 675 },
  { code: 'otwarcie-sklepu', label: 'Otwarcie sklepu', alt: 'Laptop ze sklepem internetowym, namiot bezcieniowy z kubkiem i paczki gotowe do wysyłki', w: 1200, h: 675 },
  { code: 'tani-start', label: 'Zdjęcia telefonem', alt: 'Mężczyzna fotografuje telefonem paczkę na drewnianym stole w małym magazynie', w: 1200, h: 675 },
  { code: 'ukryte-koszty', label: 'Ukryte koszty', alt: 'Portfel, długi paragon i filiżanka kawy na różowym tle', w: 1200, h: 675 },
  { code: 'abonament', label: 'Abonament', alt: 'Kalendarz z zakreślonym dniem płatności, karta płatnicza i laptop', w: 1200, h: 675 },
  { code: 'gotowe-szablony', label: 'Gotowe szablony', alt: 'Monitor z trzema szablonami sklepu i wydrukami projektów na biurku', w: 1200, h: 675 },
] as const;

export interface ArticleSummary {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  category: BlogCategory;
  cover: string | null;
  featured: boolean;
  publishedAt: string | null;
  /** Last change (sitemap, "Aktualizacja" under the title, dateModified). */
  updatedAt?: string | null;
  words: number;
}

export interface Article extends Omit<ArticleSummary, 'words'> {
  body: string;
  seoTitle: string | null;
  seoDescription: string | null;
}

export interface BlogPageData extends LandingData {
  /** Published articles; null when they could not be loaded. */
  articles: ArticleSummary[] | null;
  /** ?kategoria=… (the category's slug). */
  category?: string | null;
  /** ?strona=… (1-based; anything else is the first page). */
  page?: string | null;
}

/** Articles per page of the blog list (three rows of three). */
export const BLOG_PAGE_SIZE = 9;

/** The page asked for, kept within 1…pages. */
export function blogPageOf(raw: string | null | undefined, pages: number): number {
  const n = /^\d{1,4}$/.test(raw ?? '') ? Number(raw) : 1;
  return Math.min(Math.max(1, n), Math.max(1, pages));
}

/** Pages of the list (the featured article, shown above the list without a category, is not counted). */
export function blogPageCount(articles: ArticleSummary[] | null, categorySlug: string | null): number {
  const all = articles ?? [];
  const cat = BLOG_CATEGORIES.find((c) => c.slug === categorySlug) ?? null;
  const n = all.filter((a) => !cat || a.category === cat.code).length - (!cat && all.some((a) => a.featured) ? 1 : 0);
  return Math.max(1, Math.ceil(n / BLOG_PAGE_SIZE));
}

/** Address of one page of the list (the first page has no ?strona). */
function blogPageHref(cat: string | null, page: number): string {
  const q = [cat ? `kategoria=${cat}` : '', page > 1 ? `strona=${page}` : ''].filter(Boolean).join('&');
  return `/blog${q ? `?${q}` : ''}#artykuly`;
}

/** Page numbers to show: first, last and the neighbours of the current one, with gaps (0) between. */
export function pagerNumbers(current: number, pages: number): number[] {
  const keep = new Set([1, pages, current - 1, current, current + 1].filter((n) => n >= 1 && n <= pages));
  const out: number[] = [];
  [...keep].sort((a, b) => a - b).forEach((n, i, all) => { if (i && n - all[i - 1] > 1) out.push(n - all[i - 1] === 2 ? n - 1 : 0); out.push(n); });
  return out;
}

/** The pager under the list: arrows, page numbers, "Strona 2 z 3" and a bar in the logo's colours. */
function blogPager(cat: string | null, current: number, pages: number, total: number): string {
  if (pages < 2) return '';
  const from = (current - 1) * BLOG_PAGE_SIZE + 1, to = Math.min(total, current * BLOG_PAGE_SIZE);
  const arrow = (n: number, rel: 'prev' | 'next') => {
    const label = rel === 'prev' ? 'Poprzednia' : 'Następna';
    const icon = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${rel === 'prev' ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7'}"/></svg>`;
    return n < 1 || n > pages ? `<span class="pager-arrow ${rel}" aria-disabled="true">${rel === 'prev' ? icon : ''}<span>${label}</span>${rel === 'next' ? icon : ''}</span>`
      : `<a class="pager-arrow ${rel}" href="${blogPageHref(cat, n)}" rel="${rel}" aria-label="${label} strona">${rel === 'prev' ? icon : ''}<span>${label}</span>${rel === 'next' ? icon : ''}</a>`;
  };
  return `<nav class="pager" aria-label="Strony artykułów" data-blog-pager>
    <div class="pager-row">${arrow(current - 1, 'prev')}<ol>${pagerNumbers(current, pages).map((n) => n === 0 ? '<li class="gap" aria-hidden="true">…</li>'
      : `<li><a href="${blogPageHref(cat, n)}"${n === current ? ' aria-current="page"' : ''} aria-label="Strona ${n}">${n}</a></li>`).join('')}</ol>${arrow(current + 1, 'next')}</div>
    <div class="pager-meter"><span class="pager-bar" aria-hidden="true"><span style="width:${(current / pages * 100).toFixed(1)}%"></span></span>
      <p>Strona <b>${current}</b> z <b>${pages}</b><span> · artykuły ${from}–${to} z ${total}</span></p></div>
  </nav>`;
}

export interface ArticlePageData extends LandingData {
  article: Article;
  /** Other published articles (for "Czytaj dalej"). */
  others: ArticleSummary[];
}

const categoryOf = (code: string) => BLOG_CATEGORIES.find((c) => c.code === code);

/** Words of an article's text (Markdown marks don't count). */
export function wordCount(body: string): number {
  return body.split(/\s+/).filter((w) => /[\p{L}\d]/u.test(w)).length;
}

export function readingMinutes(words: number): number {
  return Math.max(1, Math.round(words / 200));
}

function dateLabel(iso: string | null): string {
  if (!iso) return '';
  return new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Warsaw' }).format(new Date(iso));
}

function coverImg(code: string | null, eager = false): string {
  const c = BLOG_COVERS.find((x) => x.code === code);
  if (!c) return '<span class="cover-none" aria-hidden="true"></span>';
  return `<img src="/_sklepo/blog/${c.code}.webp" width="${c.w}" height="${c.h}" alt="${esc(c.alt)}"${eager ? ' fetchpriority="high"' : ' loading="lazy"'}>`;
}

function postCard(a: ArticleSummary, page?: number, current?: number): string {
  const cat = categoryOf(a.category);
  const img = a.cover ? `<a class="post-img" href="/blog/${esc(a.slug)}" tabindex="-1" aria-hidden="true">${coverImg(a.cover)}</a>` : '';
  const paged = page === undefined ? '' : ` data-page="${page}"${page === current ? '' : ' hidden'}`;
  return `<article class="post${a.cover ? '' : ' plain'}"${paged} data-search="${esc(`${a.title} ${a.excerpt}`.toLocaleLowerCase('pl'))}">${img}
    <p class="post-meta"><b>${esc(cat?.label ?? '')}</b><span>${readingMinutes(a.words)} min czytania</span></p>
    <h3><a href="/blog/${esc(a.slug)}">${esc(a.title)}</a></h3><p>${esc(a.excerpt)}</p><a class="more" href="/blog/${esc(a.slug)}">Czytaj artykuł ${ARROW}</a></article>`;
}

/** The blog: hero, the featured article, category filter, search (the page's script) and the article list. */
export function blogBody(d: BlogPageData): string {
  const panel = esc(d.panelUrl);
  const cat = BLOG_CATEGORIES.find((c) => c.slug === d.category) ?? null;
  const all = d.articles ?? [];
  const list0 = all.filter((a) => !cat || a.category === cat.code);
  const pages = blogPageCount(all, cat?.slug ?? null);
  const current = blogPageOf(d.page, pages);
  // The featured article opens the first page only; every page lists the rest, nine at a time
  const featuredArticle = !cat ? all.find((a) => a.featured) ?? null : null;
  const featured = current === 1 ? featuredArticle : null;
  const list = list0.filter((a) => a !== featuredArticle);
  const chip = (slug: string | null, label: string) => `<a class="chip" href="/blog${slug ? `?kategoria=${slug}` : ''}#artykuly"${(cat?.slug ?? null) === slug ? ' aria-current="true"' : ''}>${label}</a>`;
  return `${siteHeader(d, 'blog')}
<main id="main">
<section class="pagehead"><div class="wrap"><span class="eyebrow">Blog Sklepo</span><h1>Wiedza, która<br>napędza sprzedaż.</h1>
  <p>Praktyczne poradniki o e-commerce, marketingu i rozwijaniu własnej marki. Od pierwszego pomysłu do kolejnych etapów sprzedaży.</p></div></section>
${featured ? `<section class="featured-wrap"><div class="wrap"><article class="featured-post${featured.cover ? '' : ' plain'}">${featured.cover ? `<a class="featured-img" href="/blog/${esc(featured.slug)}" tabindex="-1" aria-hidden="true">${coverImg(featured.cover, true)}</a>` : ''}
  <div class="featured-copy"><span class="eyebrow">Wyróżniony poradnik</span><h2><a href="/blog/${esc(featured.slug)}">${esc(featured.title)}</a></h2><p>${esc(featured.excerpt)}</p>
  <p class="post-meta"><b>${esc(categoryOf(featured.category)?.label ?? '')}</b><span>${readingMinutes(featured.words)} min czytania</span></p>
  <a class="btn" href="/blog/${esc(featured.slug)}">Czytaj poradnik ${ARROW}</a></div></article></div></section>` : ''}
<section class="section blog" id="artykuly"><div class="wrap">
  <div class="blog-head"><div><span class="eyebrow">Magazyn Sklepo</span><h2>Odkrywaj. Ucz się. Rozwijaj.</h2></div>
    ${all.length ? `<label class="search"><span class="sr">Szukaj artykułów</span><input type="search" placeholder="Szukaj artykułów" data-blog-search autocomplete="off"></label>` : ''}</div>
  <nav class="chips" aria-label="Kategorie">${chip(null, 'Wszystkie')}${BLOG_CATEGORIES.map((c) => chip(c.slug, c.label)).join('')}</nav>
  ${list.length ? `<div class="posts" data-current-page="${current}">${list.map((a, i) => postCard(a, Math.floor(i / BLOG_PAGE_SIZE) + 1, current)).join('')}</div><p class="empty" data-blog-empty hidden>Nie znaleźliśmy artykułów pasujących do wyszukiwania.</p>
  ${blogPager(cat?.slug ?? null, current, pages, list.length)}`
    : `<div class="blog-empty"><h3>${d.articles === null ? 'Nie udało się wczytać artykułów.' : cat ? 'W tej kategorii nie ma jeszcze artykułów.' : 'Pierwsze poradniki są w przygotowaniu.'}</h3>
      <p>${d.articles === null ? 'Spróbuj odświeżyć stronę za chwilę.' : 'Zajrzyj tu wkrótce. Masz pytanie, na które powinniśmy odpowiedzieć w poradniku? Napisz do nas.'}</p>
      <div class="actions">${cat ? `<a class="btn out" href="/blog#artykuly">Wszystkie artykuły</a>` : ''}<a class="btn out" href="/kontakt">Napisz do nas ${ARROW}</a></div></div>`}
</div></section>
<section class="end"><div class="wrap"><h2>Od wiedzy<br>do działania.</h2><p>Zacznij tworzyć miejsce dla swojej marki w internecie.</p>
  <div class="actions"><a class="btn" href="${panel}/rejestracja">Załóż sklep ${ARROW}</a></div></div></section>
</main>
${siteFooter(d, 'blog')}`;
}

// ---------------------------------------------------------------------------------------------- /blog/<slug>

function inlineHtml(inlines: Inline[]): string {
  return inlines.map((i) => {
    if (i.br) return '<br>';
    let t = esc(i.text);
    if (i.bold) t = `<strong>${t}</strong>`;
    if (i.italic) t = `<em>${t}</em>`;
    if (i.route) return `<a href="${esc(i.route)}">${t}</a>`;
    if (i.href) return `<a href="${esc(i.href)}" target="_blank" rel="noopener">${t}</a>`;
    return t;
  }).join('');
}

/** The article's Markdown as HTML (escaped, allow-listed links) with ids on its sections for the table of contents. */
export function articleHtml(body: string): { html: string; toc: { id: string; text: string }[] } {
  const toc: { id: string; text: string }[] = [];
  const used = new Set<string>();
  const html = parseRichText(body).map((b) => {
    if (b.type === 'hr') return '<hr>';
    if (b.type === 'ul' || b.type === 'ol') return `<${b.type}>${b.items.map((it) => `<li>${inlineHtml(it)}</li>`).join('')}</${b.type}>`;
    if (b.type === 'h2') {
      const text = b.inlines.map((i) => i.text).join('');
      let id = 's-' + (text.toLowerCase().replace(/ł/g, 'l').normalize('NFD').replace(/\p{M}+/gu, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'sekcja');
      while (used.has(id)) id += '-2';
      used.add(id);
      toc.push({ id, text });
      return `<h2 id="${id}">${inlineHtml(b.inlines)}</h2>`;
    }
    return `<${b.type}>${inlineHtml((b as { inlines: Inline[] }).inlines)}</${b.type}>`;
  }).join('\n');
  return { html, toc };
}

/** Structured data for Google: the article (author, dates, publisher) and its breadcrumbs. */
export function articleJsonLd(a: Article, origin: string): string {
  const url = `${origin}/blog/${a.slug}`;
  const cat = categoryOf(a.category);
  const org = { '@type': 'Organization', name: 'Sklepo', url: `${origin}/`, logo: { '@type': 'ImageObject', url: `${origin}/_sklepo/favicon.svg` } };
  const data = [{
    '@context': 'https://schema.org', '@type': 'BlogPosting', headline: a.title, description: a.seoDescription || a.excerpt,
    url, mainEntityOfPage: url, inLanguage: 'pl-PL', articleSection: cat?.label, wordCount: wordCount(a.body),
    datePublished: a.publishedAt ?? undefined, dateModified: a.updatedAt ?? a.publishedAt ?? undefined,
    ...(a.cover ? { image: `${origin}/_sklepo/blog/${a.cover}.webp` } : {}),
    author: { '@type': 'Organization', name: 'Redakcja Sklepo', url: `${origin}/blog` }, publisher: org,
  }, {
    '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Strona główna', item: `${origin}/` },
      { '@type': 'ListItem', position: 2, name: 'Blog', item: `${origin}/blog` },
      ...(cat ? [{ '@type': 'ListItem', position: 3, name: cat.label, item: `${origin}/blog?kategoria=${cat.slug}` }] : []),
      { '@type': 'ListItem', position: cat ? 4 : 3, name: a.title, item: url },
    ],
  }];
  // "<" escaped so the text can never close the script element
  return data.map((d) => `<script type="application/ld+json">${JSON.stringify(d).replace(/</g, '\\u003c')}</script>`).join('');
}

/**
 * Reading progress of an article page: fills every `[data-read-bar]` (under the header and in the table of contents),
 * writes the percentage to `[data-read-pct]` and marks the table-of-contents link of the section being read, keeping it
 * in view inside a long list. The panel calls it on its shadow root; the website runs the same logic from landing.js.
 * Returns a function that stops listening.
 */
export function trackReading(root: Document | ShadowRoot, win: Window = window): () => void {
  const prose = root.querySelector<HTMLElement>('.article .prose');
  if (!prose) return () => undefined;
  const bars = [...root.querySelectorAll<HTMLElement>('[data-read-bar]')];
  const pct = root.querySelector<HTMLElement>('[data-read-pct]');
  const list = root.querySelector<HTMLElement>('[data-toc] ol');
  const links = [...root.querySelectorAll<HTMLAnchorElement>('[data-toc] a[href^="#"]')]
    .map((a) => ({ a, h: root.querySelector<HTMLElement>(`[id="${CSS.escape(decodeURIComponent(a.getAttribute('href')!.slice(1)))}"]`) }))
    .filter((x): x is { a: HTMLAnchorElement; h: HTMLElement } => !!x.h);
  let frame = 0;
  let active: HTMLAnchorElement | null = null;
  const update = () => {
    frame = 0;
    const r = prose.getBoundingClientRect();
    const p = Math.min(1, Math.max(0, -r.top / Math.max(1, r.height - win.innerHeight * 0.6)));
    for (const b of bars) b.style.transform = `scaleX(${p})`;
    if (pct) pct.textContent = `${Math.round(p * 100)}%`;
    let current: HTMLAnchorElement | null = null;
    for (const x of links) if (x.h.getBoundingClientRect().top <= 140) current = x.a;
    if (current !== active) {
      active?.classList.remove('on');
      active?.removeAttribute('aria-current');
      active = current;
      if (active) {
        active.classList.add('on');
        active.setAttribute('aria-current', 'location');
        if (list && list.scrollHeight > list.clientHeight) {
          const top = active.offsetTop - list.offsetTop;
          if (top < list.scrollTop || top > list.scrollTop + list.clientHeight - 40) list.scrollTop = top - list.clientHeight / 3;
        }
      }
    }
  };
  const onScroll = () => { if (!frame) frame = win.requestAnimationFrame(update); };
  win.addEventListener('scroll', onScroll, { passive: true });
  win.addEventListener('resize', onScroll);
  update();
  return () => {
    win.removeEventListener('scroll', onScroll);
    win.removeEventListener('resize', onScroll);
    if (frame) win.cancelAnimationFrame(frame);
  };
}

/** One article: breadcrumbs, title, cover, table of contents, content, related articles. */
export function articleBody(d: ArticlePageData): string {
  const panel = esc(d.panelUrl);
  const a = d.article;
  const cat = categoryOf(a.category);
  const { html, toc } = articleHtml(a.body);
  const updated = !!a.updatedAt && dateLabel(a.updatedAt) !== dateLabel(a.publishedAt);
  const related = [...d.others.filter((o) => o.id !== a.id && o.category === a.category), ...d.others.filter((o) => o.id !== a.id && o.category !== a.category)].slice(0, 3);
  return `${siteHeader(d, 'artykul', true)}
<main id="main">
<article class="article">
<header class="article-head"><div class="wrap narrow">
  <nav class="crumbs" aria-label="Okruszki"><a href="/">Strona główna</a><span aria-hidden="true">/</span><a href="/blog">Blog</a>${cat ? `<span aria-hidden="true">/</span><a href="/blog?kategoria=${cat.slug}#artykuly">${esc(cat.label)}</a>` : ''}</nav>
  <span class="eyebrow">${esc(cat?.label ?? 'Blog')} · Poradnik</span><h1>${esc(a.title)}</h1>${a.excerpt ? `<p class="lead">${esc(a.excerpt)}</p>` : ''}
  <p class="byline"><span class="avatar" aria-hidden="true">${'<span class="mark"></span>'}</span><span><b>Redakcja Sklepo</b><br>${a.publishedAt ? `<time datetime="${esc(a.publishedAt)}">${dateLabel(a.publishedAt)}</time> · ` : ''}${updated ? `aktualizacja <time datetime="${esc(a.updatedAt!)}">${dateLabel(a.updatedAt!)}</time> · ` : ''}${readingMinutes(wordCount(a.body))} min czytania</span></p>
</div></header>
${a.cover ? `<div class="wrap article-cover">${coverImg(a.cover, true)}</div>` : ''}
<div class="wrap article-grid">
  ${toc.length ? `<aside class="toc" data-toc><b>W tym artykule</b>
    <div class="toc-progress" aria-hidden="true"><span class="toc-track"><span data-read-bar></span></span><small data-read-pct>0%</small></div>
    <ol>${toc.map((t) => `<li><a href="#${t.id}">${esc(t.text)}</a></li>`).join('')}</ol>
    <button type="button" class="copy" data-copy-link>Kopiuj link ${ARROW}</button></aside>` : '<span></span>'}
  <div class="prose">${html}
    <aside class="about-box" aria-label="O redakcji"><b>Kto przygotował ten poradnik</b><p>Redakcja Sklepo — zespół, który buduje platformę sklepów internetowych i na co dzień pracuje z płatnościami, wysyłkami, SEO i obsługą zamówień. Przepisy opisujemy na podstawie źródeł urzędowych podanych w tekście i aktualizujemy artykuł, gdy się zmieniają. Poradnik nie zastępuje porady prawnika, doradcy podatkowego ani księgowego w Twojej konkretnej sprawie.</p></aside>
    <aside class="cta-box"><h3>Zobacz możliwości swojego przyszłego sklepu.</h3><p>Szablony, edytor wyglądu, płatności, wysyłki i SEO w jednym panelu.</p>
      <a class="btn" href="${panel}/rejestracja">Załóż sklep ${ARROW}</a></aside></div>
</div>
</article>
${related.length ? `<section class="section soft related"><div class="wrap"><div class="headrow"><h2>Czytaj dalej.</h2><a class="btn out" href="/blog">Wszystkie artykuły ${ARROW}</a></div>
  <div class="posts">${related.map((a) => postCard(a)).join('')}</div></div></section>` : ''}
<section class="end"><div class="wrap"><h2>Od pomysłu do<br>własnego sklepu.</h2><p>Odkryj możliwości Sklepo i zaplanuj kolejny krok swojej marki.</p>
  <div class="actions"><a class="btn" href="${panel}/rejestracja">Załóż sklep ${ARROW}</a></div></div></section>
</main>
${siteFooter(d, 'artykul')}`;
}

/** The page shown for an address under /blog with no published article. */
export function articleMissingBody(d: LandingData): string {
  return `${siteHeader(d, 'artykul')}
<main id="main"><section class="pagehead"><div class="wrap"><span class="eyebrow">Blog Sklepo</span><h1>Nie znaleźliśmy<br>tego artykułu.</h1>
  <p>Mógł zostać przeniesiony albo jeszcze nie jest opublikowany.</p><div class="actions"><a class="btn" href="/blog">Wszystkie artykuły ${ARROW}</a></div></div></section></main>
${siteFooter(d, 'artykul')}`;
}

// ---------------------------------------------------------------------------------------------- /integracje

const logoImg = (g: IntegrationGuide, cls = 'ilogo') => `<span class="${cls}"><img src="/_sklepo/brands/${g.logo}" alt="" loading="lazy"></span>`;

/** **bold** in a guide's text → <b>; everything else escaped. */
function guideText(t: string): string {
  return esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
}

interface MegaItem { href: string; title: string; line: string; icon: string; }
interface MegaCard { href: string; img: string; pill: string; title: string; line: string; }

/** A header link that opens a panel (hover or keyboard focus): columns of links, a closing link and two picture cards. */
function megaMenu(label: string, href: string, current: string, cols: { title: string; items: MegaItem[] }[], all: { href: string; label: string }, cards: MegaCard[]): string {
  return `<div class="navdrop"><a href="${href}" class="navdrop-link"${current}>${esc(label)}<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3 4.5 6 7.5 9 4.5"/></svg></a>
  <div class="mega"><div class="wrap mega-in">
    <div class="mega-cols">${cols.map((c) => `<div class="mega-col"><h3>${esc(c.title)}</h3><ul>${c.items.map((i) => `<li><a href="${i.href}">${i.icon}<span><b>${esc(i.title)}</b><small>${esc(i.line)}</small></span></a></li>`).join('')}</ul></div>`).join('')}<a class="mega-all" href="${all.href}">${esc(all.label)} <span aria-hidden="true">→</span></a></div>
    <div class="mega-cards">${cards.map((c) => `<a class="mega-card" href="${c.href}"><img src="${c.img}" alt="" loading="lazy"><span class="mega-pill">${esc(c.pill)}</span><span class="mega-card-copy"><b>${esc(c.title)}</b><small>${esc(c.line)}</small></span></a>`).join('')}</div></div></div></div>`;
}

const MEGA_ICON = (path: string) => `<span class="mlogo micon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg></span>`;

/** The header's "Platforma": every feature page, plus templates and integrations. */
function platformMenu(current: string): string {
  return megaMenu('Platforma', '/platforma', current, FEATURE_GROUPS.map((g) => ({ title: g.label,
    items: [
      ...PLATFORM_FEATURES.filter((f) => f.group === g.code).map((f) => ({ href: `/platforma/${f.slug}`, title: f.name, line: f.menu, icon: MEGA_ICON(f.icon) })),
      ...(g.code === 'design' ? [{ href: '/szablony', title: 'Szablony sklepów', line: 'Gotowe układy z przykładowymi produktami', icon: MEGA_ICON('M4 4h7v7H4zM13 4h7v4h-7zM13 10h7v10h-7zM4 13h7v7H4z') }] : []),
      ...(g.code === 'grow' ? [{ href: '/integracje', title: 'Integracje', line: 'Płatności, kurierzy, Allegro i faktury', icon: MEGA_ICON('M8 3v4M16 3v4M6 7h12v4a6 6 0 0 1-12 0zM12 17v4') }] : []),
    ] })),
  { href: '/platforma', label: 'Wszystkie możliwości platformy' }, [
    { href: '/platforma/zamowienia-i-wysylka', img: '/_sklepo/dashboard.webp', pill: 'Zobacz panel', title: 'Cała sprzedaż w jednym miejscu', line: 'Zamówienia i wysyłki także na telefonie' },
    { href: '/faq', img: '/_sklepo/blog/start.webp', pill: 'Pomoc', title: 'Centrum pomocy', line: 'Odpowiedzi na najczęstsze pytania' },
  ]);
}

/** The header's "Integracje": a link to /integracje that opens a panel with every integration. */
function integrationsMenu(current: string): string {
  return megaMenu('Integracje', '/integracje', current, GUIDE_GROUPS.map((g) => ({ title: g.label,
    items: INTEGRATION_GUIDES.filter((i) => i.group === g.code).map((i) => ({ href: `/integracje/${i.slug}`, title: i.name, line: i.menu, icon: logoImg(i, 'mlogo') })) })),
  { href: '/integracje', label: 'Wszystkie integracje i instrukcje' }, [
    { href: '/szablony', img: '/_sklepo/builder.webp', pill: 'Zainspiruj się', title: 'Szablony sklepów', line: 'Gotowe układy z edytorem wyglądu' },
    { href: '/blog', img: '/_sklepo/blog/otwarcie-sklepu.webp', pill: 'Poradniki', title: 'Blog Sklepo', line: 'Płatności, wysyłka i sprzedaż krok po kroku' },
  ]);
}

function guideCard(g: IntegrationGuide): string {
  return `<a class="icard" href="/integracje/${g.slug}">${logoImg(g)}<span class="icard-kind">${esc(g.kind)}</span><h3>${esc(g.name)}</h3><p>${esc(g.summary)}</p>
  <span class="icard-meta">${esc(g.method)} · ${esc(g.time)}</span><span class="more">Instrukcja krok po kroku ${ARROW}</span></a>`;
}

/** /integracje: every integration, by kind, each leading to its guide. */
export function integrationsBody(d: LandingData): string {
  const panel = esc(d.panelUrl);
  return `${siteHeader(d, 'integracje')}
<main id="main">
<section class="pagehead"><div class="wrap pagehead-grid"><div><span class="eyebrow">Integracje</span><h1>Połącz sklep<br>z narzędziami.</h1>
  <p>Płatności, kurierzy, marketplace'y, faktury i marketing. Każda integracja ma instrukcję krok po kroku: co przygotować, gdzie znaleźć klucze i co kliknąć w panelu.</p></div>
  <p class="pagehead-note">Wszystkie integracje są dostępne w panelu sklepu, w zakładce <b>Integracje</b>. Klucze zapisujemy zaszyfrowane i nigdy ich nie pokazujemy.</p></div></section>
${GUIDE_SECTIONS.map((k) => {
    const list = INTEGRATION_GUIDES.filter((g) => k.kinds.includes(g.kind));
    return list.length ? `<section class="section iset" id="${k.id}" aria-labelledby="k-${k.id}"><div class="wrap"><h2 id="k-${k.id}">${esc(k.label)}</h2><div class="icards four">${list.map(guideCard).join('')}</div></div></section>` : '';
  }).join('')}
${endCta(panel)}
</main>
${siteFooter(d, 'integracje')}`;
}

/** /integracje/<slug>: one integration's guide. */
export function integrationBody(d: LandingData & { slug: string }): string {
  const g = guideBySlug(d.slug);
  if (!g) return integrationMissingBody(d);
  const panel = esc(d.panelUrl);
  const cta = d.signedIn ? `<a class="btn" href="${panel}/start">Połącz w panelu ${ARROW}</a>` : `<a class="btn" href="${panel}/rejestracja">Załóż sklep ${ARROW}</a>`;
  const others = INTEGRATION_GUIDES.filter((o) => o.slug !== g.slug && o.kind === g.kind).concat(INTEGRATION_GUIDES.filter((o) => o.kind !== g.kind && o.group === g.group)).slice(0, 3);
  return `${siteHeader(d, 'integracja')}
<main id="main">
<header class="article-head ihead"><div class="wrap">
  <nav class="crumbs" aria-label="Okruszki"><a href="/">Strona główna</a><span aria-hidden="true">/</span><a href="/integracje">Integracje</a><span aria-hidden="true">/</span><span>${esc(g.name)}</span></nav>
  <div class="ihead-grid"><div>${logoImg(g, 'ilogo big')}<span class="eyebrow">${esc(g.kind)} · Instrukcja krok po kroku</span><h1>${esc(g.name)}</h1><p class="lead">${esc(g.summary)}</p>
    <div class="actions">${cta}<a class="btn out" href="${esc(g.website)}" target="_blank" rel="noopener">Strona ${esc(g.name)} ${ARROW}</a></div></div>
  <dl class="ifacts"><div><dt>Jak się łączy</dt><dd>${esc(g.method)}</dd></div><div><dt>Ile to trwa</dt><dd>${esc(g.time)}</dd></div><div><dt>Gdzie w panelu</dt><dd>Integracje → ${esc(g.name)}</dd></div></dl></div>
</div></header>
<div class="wrap iguide">
  <div>
    <h2>Jak połączyć ${esc(g.name)}</h2>
    <ol class="isteps">${g.steps.map((st, i) => `<li><span class="num">${String(i + 1).padStart(2, '0')}</span><div><span class="where ${st.where}">${st.where === 'sklepo' ? 'W panelu Sklepo' : `W panelu ${esc(g.name)}`}</span><h3>${esc(st.title)}</h3><p>${guideText(st.text)}</p></div></li>`).join('')}</ol>
    ${g.shot ? `<figure class="ishot"><img src="/_sklepo/integracje/${g.slug}.webp" alt="Integracja ${esc(g.name)} w panelu Sklepo" loading="lazy"><figcaption>Tak wygląda integracja ${esc(g.name)} w panelu Sklepo.</figcaption></figure>` : ''}
    ${g.tips.length ? `<div class="itips"><h2>Dobrze wiedzieć</h2><ul>${g.tips.map((t) => `<li>${guideText(t)}</li>`).join('')}</ul></div>` : ''}
  </div>
  <aside class="iside">
    <section><h3>Co przygotować</h3><ul>${g.requires.map((r) => `<li>${esc(r)}</li>`).join('')}</ul></section>
    <section><h3>Co zyskujesz</h3><ul class="ok">${g.features.map((f) => `<li>${esc(f)}</li>`).join('')}</ul></section>
  </aside>
</div>
${others.length ? `<section class="section soft"><div class="wrap"><div class="headrow"><h2>Inne integracje.</h2><a class="btn out" href="/integracje">Wszystkie integracje ${ARROW}</a></div>
  <div class="icards">${others.map(guideCard).join('')}</div></div></section>` : ''}
${endCta(panel)}
</main>
${siteFooter(d, 'integracja')}`;
}

/** An address under /integracje with no integration. */
export function integrationMissingBody(d: LandingData): string {
  return `${siteHeader(d, 'integracja')}
<main id="main"><section class="pagehead"><div class="wrap"><span class="eyebrow">Integracje</span><h1>Nie znaleźliśmy<br>tej integracji.</h1>
  <p>Zobacz listę integracji, które możesz podłączyć w panelu sklepu.</p><div class="actions"><a class="btn" href="/integracje">Wszystkie integracje ${ARROW}</a></div></div></section></main>
${siteFooter(d, 'integracja')}`;
}

/** Title and description of an integration's guide. */
export function integrationMeta(slug: string): { title: string; description: string } {
  const g = guideBySlug(slug);
  return g ? { title: `${g.name} — integracja krok po kroku | Sklepo`, description: `Jak połączyć ${g.name} ze sklepem Sklepo: ${g.summary}` }
    : { title: 'Nie znaleziono integracji | Sklepo', description: '' };
}

// ---------------------------------------------------------------------------------------------- /platforma

const featureIcon = (f: PlatformFeature, cls = 'ficon') => `<span class="${cls}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${f.icon}"/></svg></span>`;

function featureCard(f: PlatformFeature): string {
  return `<a class="icard fcard" href="/platforma/${f.slug}">${featureIcon(f)}<h3>${esc(f.name)}</h3><p>${esc(f.lead)}</p><span class="more">Zobacz, jak działa ${ARROW}</span></a>`;
}

/** /platforma: every area of the platform. */
export function platformBody(d: LandingData): string {
  const panel = esc(d.panelUrl);
  return `${siteHeader(d, 'platforma')}
<main id="main">
<section class="pagehead"><div class="wrap pagehead-grid"><div><span class="eyebrow">Platforma</span><h1>Wszystko, czego<br>potrzebuje sklep.</h1>
  <p>Wygląd, produkty, zamówienia, wysyłki, zwroty, klienci, promocje i SEO — w jednym panelu, także na telefonie. Zobacz, jak działa każda część.</p>
  <div class="actions"><a class="btn" href="${panel}/rejestracja">Załóż sklep ${ARROW}</a><a class="btn out" href="/cennik">Cennik</a></div></div>
  <p class="pagehead-note">Opisujemy tylko to, co działa dziś. Przy każdej funkcji znajdziesz też jej ograniczenia.</p></div></section>
${FEATURE_GROUPS.map((g) => `<section class="section iset" id="${g.code}" aria-labelledby="g-${g.code}"><div class="wrap"><h2 id="g-${g.code}">${esc(g.label)}</h2>
  <div class="icards">${PLATFORM_FEATURES.filter((f) => f.group === g.code).map(featureCard).join('')}${g.code === 'design'
    ? `<a class="icard fcard" href="/szablony"><span class="ficon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h7v7H4zM13 4h7v4h-7zM13 10h7v10h-7zM4 13h7v7H4z"/></svg></span><h3>Szablony sklepów</h3><p>Gotowe układy dla różnych branż z podglądem sklepu — dostępne w każdym planie.</p><span class="more">Zobacz szablony ${ARROW}</span></a>` : ''}${g.code === 'grow'
    ? `<a class="icard fcard" href="/integracje"><span class="ficon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 3v4M16 3v4M6 7h12v4a6 6 0 0 1-12 0zM12 17v4"/></svg></span><h3>Integracje</h3><p>Płatności, kurierzy, Allegro, BaseLinker, faktury i porównywarki — z instrukcją krok po kroku.</p><span class="more">Zobacz integracje ${ARROW}</span></a>` : ''}</div></div></section>`).join('')}
${endCta(panel)}
</main>
${siteFooter(d, 'platforma')}`;
}

/** /platforma/<slug>: one area of the platform. */
export function featureBody(d: LandingData & { slug: string }): string {
  const f = featureBySlug(d.slug);
  if (!f) return featureMissingBody(d);
  const panel = esc(d.panelUrl);
  const guides = f.integrations.map((slug) => guideBySlug(slug)).filter((g): g is IntegrationGuide => !!g);
  const others = PLATFORM_FEATURES.filter((o) => o.slug !== f.slug && o.group === f.group).concat(PLATFORM_FEATURES.filter((o) => o.group !== f.group)).slice(0, 3);
  return `${siteHeader(d, 'funkcja')}
<main id="main">
<header class="article-head fhead"><div class="wrap">
  <nav class="crumbs" aria-label="Okruszki"><a href="/">Strona główna</a><span aria-hidden="true">/</span><a href="/platforma">Platforma</a><span aria-hidden="true">/</span><span>${esc(f.name)}</span></nav>
  <div class="fhead-grid${f.image ? '' : ' solo'}"><div>${featureIcon(f, 'ficon big')}<span class="eyebrow">${esc(f.eyebrow)}</span><h1>${esc(f.title)}</h1><p class="lead">${esc(f.lead)}</p>
    <div class="actions"><a class="btn" href="${panel}${d.signedIn ? '/start' : '/rejestracja'}">${d.signedIn ? 'Przejdź do panelu' : 'Załóż sklep'} ${ARROW}</a><a class="btn out" href="/cennik">Zobacz cennik</a></div></div>
  ${f.image ? `<div class="fvisual"><img src="${f.image.src}" width="${f.image.width}" height="${f.image.height}" alt="${esc(f.image.alt)}"></div>` : ''}</div>
</div></header>
<section class="section fpoints-sec"><div class="wrap"><h2>Co dostajesz.</h2>
  <div class="fpoints">${f.points.map((p) => `<article><h3>${esc(p.title)}</h3><p>${esc(p.text)}</p></article>`).join('')}</div></div></section>
<section class="section soft"><div class="wrap steps"><div><span class="eyebrow">Jak to działa</span><h2>${esc(f.name)}<br>w czterech krokach.</h2>
  ${f.limits.length ? `<div class="flimits"><b>Dobrze wiedzieć</b><ul>${f.limits.map((l) => `<li>${esc(l)}</li>`).join('')}</ul></div>` : ''}</div>
  <ol class="steplist">${f.steps.map((st, i) => `<li class="step"><span class="num">${String(i + 1).padStart(2, '0')}</span><div><h3>${esc(st.title)}</h3><p>${esc(st.text)}</p></div></li>`).join('')}</ol></div></section>
${guides.length ? `<section class="section"><div class="wrap"><div class="headrow"><div><span class="eyebrow">Integracje</span><h2>Połącz z narzędziami.</h2></div><a class="btn out" href="/integracje">Wszystkie integracje ${ARROW}</a></div>
  <div class="iminis">${guides.map((g) => `<a class="imini" href="/integracje/${g.slug}">${logoImg(g, 'mlogo')}<span><b>${esc(g.name)}</b><small>${esc(g.menu)}</small></span></a>`).join('')}</div></div></section>` : ''}
<section class="section soft"><div class="wrap"><div class="headrow"><h2>Zobacz też.</h2><a class="btn out" href="/platforma">Wszystkie możliwości ${ARROW}</a></div>
  <div class="icards">${others.map(featureCard).join('')}</div></div></section>
${endCta(panel)}
</main>
${siteFooter(d, 'funkcja')}`;
}

export function featureMissingBody(d: LandingData): string {
  return `${siteHeader(d, 'funkcja')}
<main id="main"><section class="pagehead"><div class="wrap"><span class="eyebrow">Platforma</span><h1>Nie znaleźliśmy<br>tej strony.</h1>
  <p>Zobacz wszystkie możliwości platformy.</p><div class="actions"><a class="btn" href="/platforma">Możliwości platformy ${ARROW}</a></div></div></section></main>
${siteFooter(d, 'funkcja')}`;
}

export function featureMeta(slug: string): { title: string; description: string } {
  const f = featureBySlug(slug);
  return f ? { title: `${f.name} — możliwości platformy | Sklepo`, description: f.lead } : { title: 'Nie znaleziono strony | Sklepo', description: '' };
}
