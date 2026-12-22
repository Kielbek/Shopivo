/**
 * Sklepo's home page, shared by the storefront server (the platform's main domain) and the merchant panel (its "/").
 * The hero illustrates a sample order and sales totals. The offer uses real data: plans and prices from the plan catalogue (`/api/v1/plans`), the templates of the template
 * packages (TEMPLATES — kept equal to templates/<name>/template.json by the storefront's tests), the integrations the
 * panel offers; calls to action lead to the panel's sign-up and sign-in. Styles: landing.css; images: assets/ (served
 * at /_sklepo/ by both apps).
 */
import { Inline, parseRichText } from '@shopivo/shared-models';
import { LEGAL_DOCS, LEGAL_VERSION, LEGAL_VERSION_LABEL, LegalSlug, PlatformOperator, legalDoc, legalMarkdown } from './legal';

export * from './legal';

export interface PriceView { interval: 'MONTH' | 'YEAR'; currency: string; amountMinor: number; monthlyAmountMinor: number; }
export interface PlanView { code: string; name: string; description: string | null; trialDays: number; prices: PriceView[]; entitlements: Record<string, string>; }
export interface PlansResponse { plans: PlanView[]; entitlements: { key: string; label: string; kind: 'LIMIT' | 'FAIR_USE' | 'NUMBER' | 'FEATURE' }[]; vatRateBps: number; currency: string; }

/** Plans are cached for five minutes (the API itself is cached publicly for as long). */

export interface LandingTemplate { code: string; name: string; description: string; }

/** The template packages (templates/<name>/template.json: code in lower case, name, description). */
export const TEMPLATES: LandingTemplate[] = [
  { code: 'automoto', name: 'AutoMoto — części i akcesoria', description: 'Klasyczny sklep motoryzacyjny, wyszukiwarka, kategorie, czytelne karty produktów, responsywny proces zakupu.' },
  { code: 'bawiloo', name: 'Bawiloo', description: 'Radosny, jasny sklep z zabawkami: złoty nagłówek, kategorie ze zdjęciami bez tła, slider promocji i ilustrowane korzyści.' },
  { code: 'districtstudio', name: 'DISTRICT / 02 — Grid edition', description: 'Katalog fotograficzny streetwear. Centralne menu, siatka 6/4/2, typografia condensed i minimalistyczny koszyk.' },
  { code: 'lullora', name: 'Lullora', description: 'Jasny sklep dla rodziców i maluszków: zieleń i mięta, zdjęcie z wycięciami, katalog z filtrem kategorii na stronie głównej, osobne widoki sklepu.' },
  { code: 'nordivo', name: 'Nordivo', description: 'Jasny sklep meblowy: zdjęcie aranżacji z cenami produktów, karuzela nowości, katalog z filtrem kategorii, slider zestawów i redakcyjny newsletter.' },
  { code: 'velmira', name: 'Velmira', description: 'Spokojny, premium sklep z kosmetykami: szałwiowa zieleń, duży slider, karuzela produktów z zakładkami, rytuały krok po kroku i FAQ.' },
];

export const LANDING_TITLE = 'Sklepo — platforma e-commerce dla Twojej marki';
export const LANDING_DESCRIPTION = 'Załóż sklep internetowy w Sklepo: gotowe szablony z edytorem wyglądu, produkty i magazyn, zamówienia, zwroty, promocje, SEO oraz polskie płatności i kurierzy w jednym panelu.';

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

const priceOf = (p: PlanView, i: 'MONTH' | 'YEAR') => p.prices.find((x) => x.interval === i);

/** Amount without the currency ("1 428" / "39,90"). */
function amountOf(minor: number): string {
  return money(minor, 'PLN').replace(/\s*zł$/, '');
}

function currencyOf(c: string): string {
  return c === 'PLN' ? 'zł' : c;
}

/** The plan's selling points: its limits, then the catalogue features it has on. */
function planItems(data: PlansResponse, p: PlanView): string[] {
  const features = data.entitlements.filter((d) => d.kind === 'FEATURE' && !NOT_COMPARED.has(d.key));
  return [...limits(p.entitlements), ...features.filter((f) => p.entitlements[f.key] === 'true').map((f) => f.label)];
}

/** The highlighted plan: the middle one of three or more. */
const featuredOf = (data: PlansResponse) => (data.plans.length >= 3 ? 1 : -1);

/** Both billing periods exist for some plan — only then the page offers the monthly/yearly switch. */
function hasYearly(data: PlansResponse): boolean {
  return data.plans.some((p) => priceOf(p, 'MONTH') && priceOf(p, 'YEAR'));
}

/** The biggest yearly saving of a monthly price across the plans, in whole percent (0 = none). */
function yearlySaving(data: PlansResponse): number {
  return data.plans.reduce((best, p) => {
    const m = priceOf(p, 'MONTH'), y = priceOf(p, 'YEAR');
    return m && y && m.monthlyAmountMinor > 0 ? Math.max(best, Math.floor(100 * (1 - y.monthlyAmountMinor / m.monthlyAmountMinor))) : best;
  }, 0);
}

/**
 * A plan price that follows the monthly/yearly switch: the monthly-equivalent amount of each period in data attributes
 * (landing.js and the panel swap the text); without a script the monthly price stays.
 */
function switchingPrice(p: PlanView, unitCls: string): string {
  const m = priceOf(p, 'MONTH'), y = priceOf(p, 'YEAR');
  const head = m ?? y;
  if (!head) return '';
  const month = amountOf(head.monthlyAmountMinor), year = amountOf((y ?? head).monthlyAmountMinor);
  return `<span class="v-pc-amount" data-month="${month}" data-year="${year}">${month}</span><span class="v-pc-currency"> ${esc(currencyOf(head.currency))}</span><span class="${unitCls}"> / mies.</span>`;
}

/** The line under a price: how the plan is billed in the chosen period. */
function chargeNote(data: PlansResponse, p: PlanView): string {
  const m = priceOf(p, 'MONTH'), y = priceOf(p, 'YEAR');
  const vat = `+ ${count(data.vatRateBps / 100)}% VAT`;
  const month = m ? `Netto ${vat} · płatne co miesiąc` : y ? `Netto ${vat} · płatne raz w roku` : '';
  const year = y ? `${money(y.amountMinor, y.currency)} netto ${vat} · płatne raz w roku` : month;
  return `<div class="v-pc-charge" data-month="${esc(month)}" data-year="${esc(year)}">${esc(month)}</div>`;
}

function signupLabel(p: PlanView): string {
  return p.trialDays > 0 ? `Wypróbuj ${p.trialDays} ${plural(p.trialDays, 'dzień', 'dni', 'dni')} za darmo` : `Wybierz ${p.name}`;
}

/** The monthly/yearly switch (the design's "pc-switch"); shown only when plans have both periods. */
function billingSwitch(data: PlansResponse): string {
  if (!hasYearly(data)) return '';
  const save = yearlySaving(data);
  return `<div class="v-pc-switch" role="group" aria-label="Okres rozliczenia" data-billing-switch><button type="button" data-billing="month" aria-pressed="true">Miesięcznie</button><button type="button" data-billing="year" aria-pressed="false">Rocznie${save > 0 ? ` <span>oszczędź do ${save}%</span>` : ''}</button></div>`;
}

/** Plan cards of the pricing page. */
function planCards(data: PlansResponse, panelUrl: string): string {
  const featured = featuredOf(data);
  return `<section class="v-pc-wrap v-pc-plans" aria-label="Plany Sklepo">${data.plans.map((p, i) => `<article class="v-pc-plan${i === featured ? ' v-pc-featured' : ''}">
  <div class="v-pc-plan-top"><span class="v-pc-tag">${p.trialDays > 0 ? `${p.trialDays} ${plural(p.trialDays, 'dzień', 'dni', 'dni')} za darmo` : ''}</span>${i === featured ? '<span class="v-pc-recommend">Polecany</span>' : ''}</div>
  <h2>${esc(p.name)}</h2>${p.description ? `<p>${esc(p.description)}</p>` : ''}
  <div class="v-pc-price">${switchingPrice(p, 'v-pc-unit')}</div>${chargeNote(data, p)}
  <a class="v-cta v-pc-select ${i === featured ? 'v-pc-primary' : 'v-pc-secondary'}" href="${esc(panelUrl)}/rejestracja">${esc(signupLabel(p))}</a>
  <div class="v-pc-plan-rule"></div>
  <ul>${planItems(data, p).map((t) => `<li><span class="v-pc-tick" aria-hidden="true">✓</span>${esc(t)}</li>`).join('')}</ul>
</article>`).join('')}</section>`;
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
function compare(data: PlansResponse | null, panelUrl: string): string {
  if (!data || !data.plans.length) return '';
  const plans = data.plans;
  const known = new Map(data.entitlements.map((e) => [e.key, e]));
  const price = priceOf;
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
  const featured = featuredOf(data);
  const cls = (i: number) => (i === featured ? ' class="v-pc-col-featured"' : '');
  const cellHtml = (c: Cell) => (c === true ? '<span class="v-pc-check" aria-hidden="true">✓</span><span class="v-sr">tak</span>'
    : c === false ? '<span class="v-pc-no" aria-hidden="true">–</span><span class="v-sr">nie</span>' : c);
  return `<div class="v-pc-table-box"><table class="v-pc-table"><caption class="v-sr">Porównanie planów Sklepo</caption>
  <colgroup><col class="v-pc-label-col">${plans.map(() => '<col>').join('')}</colgroup>
  <thead><tr><th scope="col"><div class="v-pc-th-label">Funkcje i limity</div><small>Ceny netto</small></th>${plans.map((p, i) => `<th scope="col"${cls(i)}><div class="v-pc-th-name">${esc(p.name)}</div><div class="v-pc-th-price">${switchingPrice(p, 'v-pc-unit')}</div><a class="v-cta v-pc-select ${i === featured ? 'v-pc-primary' : 'v-pc-secondary'}" href="${esc(panelUrl)}/rejestracja" aria-label="Wybierz plan ${esc(p.name)}">Wybierz</a></th>`).join('')}</tr></thead>
  ${groups.filter(([, rows]) => rows.length).map(([title, rows]) => `<tbody><tr class="v-pc-group"><th colspan="${plans.length + 1}" scope="colgroup">${esc(title)}</th></tr>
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
  /** Who runs the platform (GET /api/v1/legal/operator), for the legal documents; missing values are marked there. */
  operator?: PlatformOperator | null;
}

const WALL_LOGOS: { name: string; icon: string }[] = [
  { name: 'DHL', icon: 'dhl' }, { name: 'Instagram', icon: 'instagram' }, { name: 'PayU', icon: 'payu' }, { name: 'Google Pay', icon: 'google-pay' },
  { name: 'DPD', icon: 'dpd' }, { name: 'BaseLinker', icon: 'baselinker' }, { name: 'Apple Pay', icon: 'apple-pay' }, { name: 'Facebook', icon: 'facebook' },
  { name: 'Tpay', icon: 'tpay' }, { name: 'Przelewy24', icon: 'przelewy24' }, { name: 'BLIK', icon: 'blik' }, { name: 'Furgonetka', icon: 'furgonetka' },
  { name: 'UPS', icon: 'ups' }, { name: 'Allegro', icon: 'allegro' }, { name: 'Stripe', icon: 'stripe' }, { name: 'InPost', icon: 'inpost' },
  { name: 'Ceneo', icon: 'ceneo' }, { name: 'FedEx', icon: 'fedex' }, { name: 'Fakturownia', icon: 'fakturownia' }, { name: 'ORLEN Paczka', icon: 'orlen-paczka' },
  { name: 'Apaczka', icon: 'apaczka' }, { name: 'Visa', icon: 'visa' }, { name: 'GLS', icon: 'gls' }, { name: 'Google Zakupy', icon: 'google-merchant' },
  { name: 'Mastercard', icon: 'mastercard' }, { name: 'Poczta Polska', icon: 'poczta-polska' },
];

/** Small, self-contained product demo. All amounts are illustrative. */
const SALES_PREVIEW = [
  { period: '7 dni', total: '8 490 zł', curve: 'M0 64 Q12 60 22 49 T43 46 T64 51 T88 35 T111 32 T134 36 T158 24 T183 20 T208 22 Q220 21 234 10' },
  { period: '30 dni', total: '32 650 zł', curve: 'M0 70 L13 59 L24 63 L42 47 L59 53 L74 38 L84 43 L98 35 L117 44 L134 30 L145 32 L163 15 L177 26 L195 18 L206 22 L234 7' },
];

function salesPreview(): string {
  return `<div class="v-scene" role="group" aria-label="Przykładowe dane sklepu">
    <svg class="v-parcel" viewBox="0 0 620 560" aria-hidden="true" fill="none">
      <defs>
        <linearGradient id="box-lid" x2=".8" y2="1"><stop stop-color="#b2daff"/><stop offset="1" stop-color="#4184ff"/></linearGradient>
        <linearGradient id="box-side" x2="1" y2=".6"><stop stop-color="#548cff"/><stop offset="1" stop-color="#1b53eb"/></linearGradient>
        <linearGradient id="box-end" x2="1" y2="1"><stop stop-color="#1045df"/><stop offset="1" stop-color="#09298e"/></linearGradient>
        <pattern id="box-grid" width="104" height="52" patternUnits="userSpaceOnUse"><path d="M0 26 52 0 104 26 52 52Z" stroke="#90baff" stroke-opacity=".23"/></pattern>
        <radialGradient id="box-fade"><stop offset=".35" stop-color="white"/><stop offset="1" stop-color="white" stop-opacity="0"/></radialGradient>
        <mask id="box-ground"><ellipse cx="310" cy="350" rx="340" ry="210" fill="url(#box-fade)"/></mask>
      </defs>
      <path d="M0 140H620V560H0Z" fill="url(#box-grid)" mask="url(#box-ground)"/>
      <g class="v-box">
        <path d="M130 163 324 66 532 170 338 267Z" fill="url(#box-lid)"/>
        <path d="M130 163 338 267V469L130 365Z" fill="url(#box-side)"/>
        <path d="M338 267 532 170V372L338 469Z" fill="url(#box-end)"/>
        <path d="M130 163 338 267 532 170M338 267V468" stroke="#bce3ff" stroke-opacity=".6" stroke-width="2"/>
        <path d="M208 124 249 103 457 207 416 228Z" fill="#ecf4ff"/>
        <path d="M416 228 457 207V264L450 264 444 271 437 270 430 279 423 277 416 284Z" fill="#a5bfff"/>
        <path d="M228 114 436 218V268" stroke="#1744ad" stroke-opacity=".23" stroke-width="2"/>
        <g transform="matrix(1 -.5 0 1 415 315)" fill="#f3f7ff">
          <rect width="99" height="58" rx="4"/>
          <path stroke="#152240" stroke-width="22" stroke-dasharray="2 2 4 2 1 3 2 1 5 1 2 2 3 3" d="M9 35H90"/>
          <path stroke="#152240" stroke-width="4" d="M10 12H39M72 12H90"/>
        </g>
        <g transform="matrix(1 .5 0 1 155 204)" stroke="white" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">
          <path d="M0 29H30M7 22V0L1 7M7 0L13 7M23 22V0L17 7M23 0L29 7"/>
        </g>
        <text transform="matrix(1 .5 0 1 207 257)" fill="white" font-size="34" font-weight="700" letter-spacing="-2">sklepo.</text>
      </g>
    </svg>
    <div class="v-sale-toast" aria-hidden="true">
      <svg width="40" height="40" viewBox="0 0 40 40" fill="none"><circle cx="20" cy="20" r="20" fill="#e1f6eb"/><path d="m11 30 1.4-15h15.2L29 30Z M16 17v-3a4 4 0 0 1 8 0v3M17 23l2 2 4-4" stroke="#097952" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/></svg>
      <div><strong>Nowe zamówienie</strong><span>#1042 · 249,00 zł</span></div>
    </div>
    <div class="v-sales">
      <div class="v-sales-head">Sprzedaż<div role="group" aria-label="Okres sprzedaży">${SALES_PREVIEW.map((s, i) =>
        `<button type="button" aria-pressed="${i === 0}" data-amount="${s.total}" data-curve="${s.curve}">${s.period}</button>`).join('')}</div></div>
      <output aria-live="polite">${SALES_PREVIEW[0].total}</output>
      <svg viewBox="0 0 240 80" aria-hidden="true" fill="none">
        <defs><linearGradient id="sales-fill" x2="0" y2="1"><stop stop-color="#458fff" stop-opacity=".45"/><stop offset="1" stop-color="#458fff" stop-opacity="0"/></linearGradient></defs>
        <path d="M0 20H240M0 44H240M0 68H240" stroke="#ffffff22" stroke-dasharray="3 4"/>
        <path data-area d="${SALES_PREVIEW[0].curve} V80H0Z" fill="url(#sales-fill)"/>
        <path data-line d="${SALES_PREVIEW[0].curve}" pathLength="1" stroke="#629fff" stroke-width="3" stroke-linejoin="round"/>
      </svg>
    </div>
  </div>`;
}

/** The four stacked steps under the hero: what the panel really does, each with its illustration. */
const STACK_STEPS: { label: string; title: string; text: string; image: string; alt: string }[] = [
  { label: 'Sklep internetowy', title: 'Stwórz sklep.<br>Na własnych zasadach.', image: 'krok-sklep', alt: 'Kreator sklepu: wybór szablonu i podgląd strony',
    text: 'Wybierz szablon, a w edytorze dopasuj sekcje, zdjęcia i kolory do swojej marki — bez pisania kodu.' },
  { label: 'Zarządzanie sprzedażą', title: 'Wszystkie zamówienia.<br>Jedno miejsce.', image: 'krok-zamowienia', alt: 'Lista zamówień ze statusami w panelu sklepu',
    text: 'Produkty z wariantami, stany magazynowe, zamówienia, zwroty i etykiety wysyłek — w jednym panelu, także na telefonie.' },
  { label: 'Płatności online', title: 'Od koszyka<br>do płatności.', image: 'krok-platnosci', alt: 'Zamówienie na telefonie i wybór metody płatności: BLIK, karta, Przelewy24, Tpay',
    text: 'Przelewy24, PayU, Tpay lub Stripe, a do tego przelew tradycyjny i pobranie. Klient płaci tak, jak lubi.' },
  { label: 'Wyniki sprzedaży', title: 'Wiedz więcej.<br>Sprzedawaj lepiej.', image: 'krok-analityka', alt: 'Przegląd sprzedaży: przychód, zamówienia, wykres i najlepiej sprzedające się produkty',
    text: 'Przychód, zamówienia, bestsellery i produkty z niskim stanem widzisz od razu po zalogowaniu.' },
];

/** The black home page (design "sklepo v15"): hero, stacked steps, templates, numbers, integrations and real plans. */
export function landingBody(d: LandingData): string {
  const panel = esc(d.panelUrl);
  const trial = trialDays(d);
  const noFee = noFeeOf(d);
  const plans = d.plans?.plans.length ? d.plans : null;
  const n = String(STACK_STEPS.length).padStart(2, '0');
  const stats: [string, string][] = [
    ['01', 'Panel do zarządzania całym sklepem — od produktów po zamówienia.'],
    ['24/7', 'Sklep online dostępny dla klientów o każdej porze.'],
    ['0', 'Linii kodu potrzebnych do uruchomienia sklepu z gotowego szablonu.'],
    ['360°', 'Perspektywa na produkty, klientów i sprzedaż w jednym miejscu.'],
  ];
  // Each row walks the list with its own step (coprime to its length), so no two rows show the same sequence
  const rows = [1, 7, 11, 17].map((step) => WALL_LOGOS.map((_, k) => WALL_LOGOS[(k * step + step) % WALL_LOGOS.length]));
  const tiles = (row: typeof WALL_LOGOS) => row.map((l) => `<span class="v-integration-tile" title="${esc(l.name)}"><img src="/_sklepo/integrations/${l.icon}.webp" alt="" width="160" height="160" loading="lazy" decoding="async"></span>`).join('');
  return `<div class="v15" id="top">${blackHeader(d, 'home')}<div class="vx">
<main id="main">
<section class="v-commerce" aria-labelledby="hero-title">
  <div class="v-pitch"><h1 id="hero-title">Twój sklep.<br>Pełna kontrola<span>.</span></h1>
  <p>Stwórz sklep internetowy, przyjmuj płatności i wysyłaj zamówienia z jednego panelu.</p>
  <form class="v-hero-email" action="${panel}/rejestracja" method="get"><label class="v-sr" for="hero-email">Adres e-mail</label><input autocomplete="email" id="hero-email" name="email" placeholder="Adres e-mail" required type="email" maxlength="320"><button class="v-cta" type="submit">${trial > 0 ? 'Wypróbuj za darmo' : 'Załóż sklep'}</button></form>
  ${trial > 0 ? `<p class="v-trial">${trial} ${plural(trial, 'dzień', 'dni', 'dni')} za darmo${noFee ? ' · bez prowizji od sprzedaży' : ''} · rezygnujesz, kiedy chcesz</p>` : ''}</div>
  ${salesPreview()}
</section>

<section aria-label="Poznaj możliwości Sklepo" class="v-stack-section" id="funkcje" data-stack><div class="v-stack-pin"><div class="v-stack-stage">${STACK_STEPS.map((s, i) => `<article class="v-stack-step" style="--i:${i}"><div class="v-stack-left"><div class="v-stack-label">${String(i + 1).padStart(2, '0')} / ${n} &nbsp; · &nbsp; ${esc(s.label)}</div><h2>${s.title}</h2></div><div class="v-stack-card"><div class="v-stack-card-content"><img alt="${esc(s.alt)}" class="v-stack-art" decoding="async" draggable="false" loading="lazy" src="/_sklepo/v15/${s.image}.webp" width="627" height="627"></div></div><div class="v-stack-right"><p>${esc(s.text)}</p></div></article>`).join('')}</div>
  <div aria-hidden="true" class="v-stack-progress"><span class="v-stack-current">01</span><div class="v-stack-rail"><i></i></div><span>${n}</span></div></div></section>

<section class="v-intro v-wrap" id="platforma"><div class="v-eyebrow">Nowy standard e-commerce</div><h2>Budowanie biznesu nie musi być skomplikowane. Sklepo łączy sklep, płatności, zamówienia i wyniki sprzedaży. Ty skupiasz się na tym, co naprawdę ważne — swojej marce.</h2></section>

<section class="v-logos" aria-labelledby="brands-title"><p id="brands-title">Marki, które sprzedają ze Sklepo</p><ul class="v-sr">${CUSTOMER_BRANDS.map((b) => `<li>${esc(b.name)}</li>`).join('')}</ul>
  <div class="v-marquee" aria-hidden="true"><div class="v-track v-brand-track">${[...CUSTOMER_BRANDS, ...CUSTOMER_BRANDS].map((b) => `<img src="/_sklepo/klienci/${b.id}.svg" width="${Math.round(b.w * 0.34)}" height="${Math.round(b.h * 0.34)}" style="height:${Math.round(b.h * 0.34)}px" alt="" loading="lazy" decoding="async">`).join('')}</div></div></section>

<section class="v-more-sec v-wrap" id="rozwoj"><div class="v-more-head"><h2>Każdy biznes ma<br>swój początek.</h2><p>Otwierasz pierwszy sklep, rozwijasz sprzedaż czy zmieniasz platformę? Wybierz swój następny krok.</p></div>
  <div class="v-paths"><article class="v-path-start"><img src="/_sklepo/v15/start-sklepu.webp" width="860" height="1032" alt="Uśmiechnięta kobieta w pomarańczowej koszuli ze smartfonem na niebieskim tle" loading="lazy" decoding="async"><div><span class="v-more-label">Nowy sklep</span><h3>Otwórz swój pierwszy sklep.</h3><p>Wybierz szablon, dodaj produkty i przygotuj się na pierwsze zamówienie.</p></div><a class="v-path-go" href="${panel}/rejestracja" aria-label="Załóż sklep" title="Załóż sklep"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h15m-6-6 6 6-6 6"/></svg></a></article>
  <div class="v-path-side"><article><span class="v-more-label">Rozwój sprzedaży</span><h3>Rozwijaj sprzedaż.</h3><p>Zarządzaj większym katalogiem, zamówieniami i zespołem z jednego panelu.</p><a class="v-path-go" href="/cennik#porownanie" aria-label="Porównaj pakiety" title="Porównaj pakiety"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h15m-6-6 6 6-6 6"/></svg></a></article>
  <article><span class="v-more-label">Migracja sklepu</span><h3>Zmień platformę.</h3><p>Masz już sklep? Porozmawiajmy o przeniesieniu produktów, danych i konfiguracji.</p><a class="v-path-go" href="/kontakt?temat=MIGRATION#formularz" aria-label="Porozmawiajmy o migracji" title="Porozmawiajmy"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h15m-6-6 6 6-6 6"/></svg></a></article></div></div></section>

<section class="v-stats v-wrap"><div><div class="v-eyebrow">Prościej z założenia</div><h2>Mniej narzędzi.<br>Więcej możliwości.</h2></div>
  <div class="v-stat-list">${stats.map(([k, t]) => `<article><strong>${esc(k)}</strong><p>${esc(t)}</p></article>`).join('')}</div></section>

<section class="v-integration-showcase v-wrap" id="integracje"><div class="v-integration-heading"><div class="v-eyebrow">Ekosystem Sklepo</div><h2>Połącz narzędzia,<br>których potrzebujesz.</h2><p>Płatności, kurierzy, marketplace'y, księgowość i marketing — podłączasz je w panelu, a dane dostępowe przechowujemy zaszyfrowane.</p></div>
  <ul class="v-sr">${WALL_LOGOS.map((l) => `<li>${esc(l.name)}</li>`).join('')}</ul>
  <div class="v-integration-wall" aria-hidden="true">${rows.map((row, i) => `<div class="v-integration-row v-integration-row-${i + 1}"><div class="v-integration-belt"><div class="v-integration-run">${tiles(row)}</div><div class="v-integration-run">${tiles(row)}</div></div></div>`).join('')}</div></section>

<section class="v-more-sec v-wrap" id="wsparcie"><div class="v-more-head"><h2>Wsparcie na każdym<br>etapie sprzedaży.</h2><p>Od pierwszych ustawień po codzienne prowadzenie sklepu. Wybierz sposób, w jaki chcesz uzyskać pomoc.</p></div>
  <div class="v-help"><div><article><span class="v-more-label">01 / Centrum pomocy</span><h3>Masz pytanie?</h3><p>Sprawdź odpowiedzi dotyczące domen, płatności, dostaw i konfiguracji sklepu.</p><a class="v-help-link" href="/faq">Przejdź do FAQ <span aria-hidden="true">↗</span></a></article><div class="v-help-note"><strong>Krok po kroku.</strong><p>Od konfiguracji do publikacji.</p></div></div>
  <div class="v-help-mid"><div class="v-help-note"><strong>Po polsku.</strong><p>Informacje dla polskich sprzedawców.</p></div><article><span class="v-more-label">02 / Kontakt</span><h3>Porozmawiajmy.</h3><p>Opisz swój problem lub zapytaj o możliwości platformy i migrację sklepu.</p><a class="v-help-link" href="/kontakt">Napisz do nas <span aria-hidden="true">↗</span></a></article></div>
  <div><article><span class="v-more-label">03 / Blog</span><h3>Rozwijaj swoją wiedzę.</h3><p>Praktyczne materiały o prowadzeniu sklepu i prezentacji produktów online.</p><a class="v-help-link" href="/blog">Czytaj poradniki <span aria-hidden="true">↗</span></a></article><div class="v-help-note"><strong>Na własnych zasadach.</strong><p>Wracaj do materiałów, gdy ich potrzebujesz.</p></div></div></div></section>

<section class="v-compare v-wrap"><div class="v-eyebrow" style="text-align:center">Jeden system zamiast wielu</div><h2>Wszystko w jednym miejscu.</h2><div class="v-table-scroll"><table><caption class="v-sr">Sklepo w porównaniu z osobnymi narzędziami</caption><thead><tr><th scope="col">Możliwości</th><th scope="col">Sklepo</th><th scope="col">Osobne narzędzia</th></tr></thead><tbody>${([
    ['Sklep, szablony i edytor wyglądu', 'Osobny kreator stron'],
    ['Produkty, warianty i stany magazynowe', 'Arkusz albo osobny program'],
    ['Zamówienia, zwroty i etykiety wysyłek', 'Kilka paneli kurierów'],
    ['Płatności online', 'Osobna konfiguracja'],
    ['Promocje, kody rabatowe i SEO', 'Dodatkowe wtyczki'],
    ['Wyniki sprzedaży', 'Łączenie danych'],
  ] as const).map(([a, b]) => `<tr><th scope="row">${a}</th><td><span class="v-check" aria-hidden="true">✓</span><span class="v-sr">tak</span></td><td>${b}</td></tr>`).join('')}</tbody></table></div></section>

<section class="v-pricing v-wrap" id="cennik"><div class="v-eyebrow">Cennik</div><h2>Wybierz swój punkt startu.</h2>
  ${plans ? `<div class="v-plans">${plans.plans.map((p, i) => { const m = priceOf(p, 'MONTH') ?? priceOf(p, 'YEAR');
    return `<article class="v-plan${i === featuredOf(plans) ? ' v-featured' : ''}"><h3>${esc(p.name)}</h3>${p.description ? `<p>${esc(p.description)}</p>` : ''}${m ? `<div class="v-plan-price">${money(m.monthlyAmountMinor, m.currency)} <small>/ mies.</small></div>` : ''}<ul>${planItems(plans, p).slice(0, 4).map((t) => `<li>${esc(t)}</li>`).join('')}</ul><a class="v-cta" href="${panel}/rejestracja">${esc(signupLabel(p))} ${ARROW}</a></article>`; }).join('')}</div>
  <p class="v-plan-note">Ceny netto, + ${count(plans.vatRateBps / 100)}% VAT${hasYearly(plans) ? '. W płatności rocznej taniej' : ''}${noFee ? '. Bez prowizji od sprzedaży' : ''}. Plan zmienisz w każdej chwili w panelu sklepu.</p>
  <a href="/cennik#porownanie" class="v-cta v-pricing-more">Porównaj wszystkie plany ${ARROW}</a>`
    : `<p class="v-plan-note">Aktualne plany i ceny zobaczysz w <a href="/cennik">cenniku</a> albo po założeniu konta.</p><a href="${panel}/rejestracja" class="v-cta v-pricing-more">Załóż sklep ${ARROW}</a>`}</section>
</main>
${blackFooter(d, 'home')}</div></div>`;
}

/**
 * The black pages' header, as in the "sklepo v18" design: two menus ("Sklep internetowy", "Możliwości"), templates,
 * blog, pricing and contact, then sign-in and the free trial. Below 1200 px a "Menu" button opens a full-screen list.
 */
function blackHeader(d: LandingData, page: LandingPage, readingBar = false): string {
  const panel = esc(d.panelUrl);
  const s = page === 'home' ? '' : '/';
  const cur = (...p: LandingPage[]) => (p.includes(page) ? ' aria-current="page"' : '');
  const cta = trialDays(d) > 0 ? 'Wypróbuj za darmo' : 'Załóż sklep';
  const account = d.signedIn
    ? `<a class="v-nav-cta" href="${panel}/start">Twój panel</a>`
    : `<a class="v-login-link" href="${panel}/logowanie">Zaloguj się</a><a class="v-nav-cta" href="${panel}/rejestracja">${cta}</a>`;
  return `<a class="skip" href="#main">Przejdź do treści</a>
<header class="hdr v-site-nav"><div class="v-nav-inner">${brand(' v-brand')}
  <nav class="v-desktop-nav v-nav-left" aria-label="Menu główne">
    <details class="v-nav-dropdown v-mega-menu"><summary>Sklep internetowy</summary>${megaShop(d, s)}</details>
    <details class="v-nav-dropdown v-mega-menu"><summary>Możliwości</summary>${megaFeatures(d, s)}</details>
    <a href="/szablony"${cur('szablony')}>Szablony sklepu</a></nav>
  <nav class="v-desktop-nav v-nav-right" aria-label="Wiedza i kontakt"><a href="/blog"${cur('blog', 'artykul')}>Blog</a><a href="/cennik"${cur('cennik')}>Cennik</a><a href="/kontakt"${cur('kontakt')}>Kontakt</a></nav>
  <div class="v-nav-actions">${account}</div>
  <details class="v-menu-wrap"><summary class="v-menu-toggle">Menu</summary><div class="v-menu">
    <details class="v-menu-group"><summary>Sklep internetowy</summary><a href="${s}#platforma">O platformie</a><a href="/szablony">Szablony sklepu</a><a href="${panel}/rejestracja">Załóż sklep</a></details>
    <details class="v-menu-group"><summary>Możliwości</summary><a href="${s}#funkcje">Funkcje platformy</a><a href="${s}#integracje">Płatności i integracje</a><a href="/faq">Centrum pomocy</a></details>
    <a href="/szablony"${cur('szablony')}>Szablony</a><a href="/blog"${cur('blog', 'artykul')}>Blog</a><a href="/cennik"${cur('cennik')}>Cennik</a><a href="/kontakt"${cur('kontakt')}>Kontakt</a>
    ${d.signedIn ? `<a class="v-cta" href="${panel}/start">Twój panel</a>` : `<a class="v-cta" href="${panel}/rejestracja">Zacznij za darmo</a><a class="v-login-link v-mobile-login" href="${panel}/logowanie">Zaloguj się</a>`}
  </div></details>
</div>${readingBar ? '<div class="read-bar" aria-hidden="true"><span data-read-bar></span></div>' : ''}</header>`;
}

const MEGA_ICONS: Record<string, string> = {
  window: '<rect height="16" rx="2" width="18" x="3" y="4"/><path d="M3 9h18M8 4v5"/>',
  grid: '<rect height="7" rx="1" width="7" x="3" y="3"/><rect height="7" rx="1" width="7" x="14" y="3"/><rect height="7" rx="1" width="7" x="3" y="14"/><rect height="7" rx="1" width="7" x="14" y="14"/>',
  page: '<path d="M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6"/>',
  user: '<circle cx="12" cy="8" r="3"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>',
  box: '<path d="m3 7 9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10"/>',
  truck: '<path d="M2 5h12v12H2zM14 9h4l4 4v4h-8"/><circle cx="6" cy="18" r="2"/><circle cx="18" cy="18" r="2"/>',
  invoice: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6"/>',
  cart: '<path d="M2 3h3l3 13h11l3-10H6"/><circle cx="9" cy="20" r="1"/><circle cx="18" cy="20" r="1"/>',
  phone: '<rect height="20" rx="2" width="12" x="6" y="2"/><path d="M10 18h4"/>',
  link: '<path d="m10 13 4-4M8 16l-2 2a4 4 0 0 1-6-6l5-5a4 4 0 0 1 6 0M16 8l2-2a4 4 0 0 1 6 6l-5 5a4 4 0 0 1-6 0" transform="translate(1 0) scale(.91)"/>',
  card: '<rect height="14" rx="2" width="18" x="3" y="5"/><path d="M3 10h18M7 15h4"/>',
  chart: '<path d="M3 3v18h18M7 16l5-6 4 3 5-7"/>',
  mail: '<rect height="14" rx="2" width="18" x="3" y="5"/><path d="m3 6 9 7 9-7"/>',
  tag: '<path d="M3 3h8l10 10-8 8L3 11z"/><circle cx="7.5" cy="7.5" r="1"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .8-1 1.5V14M12 17h.01"/>',
};

/** "Sklep internetowy" in the header: three ways in and two parts of the platform, each with a picture. */
function megaShop(d: LandingData, s: string): string {
  const panel = esc(d.panelUrl);
  const story = (href: string, img: string, alt: string, title: string, text: string) =>
    `<a class="v-mega-story" href="${href}"><span class="v-mega-img"><img src="/_sklepo/mega/${img}.webp" width="640" height="640" alt="${alt}" loading="lazy" decoding="async"></span><strong>${title} <span aria-hidden="true">↗</span></strong><span>${text}</span></a>`;
  const feature = (href: string, img: string, title: string, text: string) =>
    `<a class="v-mega-feature" href="${href}"><span class="v-mega-img"><img src="/_sklepo/mega/${img}.webp" width="640" height="336" alt="" loading="lazy" decoding="async"></span><strong>${title}</strong><span>${text}</span></a>`;
  return `<div class="v-mega"><div class="v-mega-in"><div class="v-mega-stories">
    ${story(`${panel}/rejestracja`, 'zacznij', 'Kolorowa torba płócienna w fotografii produktowej', 'Zacznij sprzedawać', 'Stwórz swój pierwszy sklep i rozwijaj własną markę.')}
    ${story('/cennik', 'przenies', 'Dwoje sprzedawców śmiejących się za ladą', 'Przenieś swój biznes', 'Poznaj możliwości platformy i wybierz odpowiedni pakiet.')}
    ${story('/szablony', 'szablony', 'Trzy sklepy w różnych szablonach', 'Twój sklep. Twój styl.', 'Zainspiruj się wyglądem sklepu na każdym urządzeniu.')}</div>
    <div class="v-mega-aside"><h3>W jednej platformie</h3>${feature(`${s}#integracje`, 'platnosci', 'Płatności online', 'Poznaj metody płatności dla Twojego sklepu.')}${feature(`${s}#funkcje`, 'produkty', 'Prezentacja produktów', 'Pokaż asortyment w atrakcyjny sposób.')}</div>
  </div></div>`;
}

/** "Możliwości" in the header: what the platform does (only things that exist), recent changes and the next steps. */
function megaFeatures(d: LandingData, s: string): string {
  const panel = esc(d.panelUrl);
  const f = `${s}#funkcje`, i = `${s}#integracje`;
  const groups: [string, [string, string, string][]][][] = [
    [['Utwórz swój sklep', [['window', 'Kreator sklepu', f], ['grid', 'Szablony sklepu', '/szablony'], ['page', 'Strony i blog sklepu', f], ['user', 'Konta klientów', f]]],
      ['Zarządzaj sprzedażą', [['box', 'Zamówienia i produkty', f], ['truck', 'Wysyłka i logistyka', i], ['invoice', 'Faktury', i]]]],
    [['Sprzedawaj online', [['cart', 'Sklep internetowy', '/szablony'], ['phone', 'Sprzedaż mobilna', '/szablony'], ['link', 'Integracje', i]]],
      ['Płatności', [['card', 'Koszyk i płatności', f], ['card', 'Operatorzy płatności', i]]]],
    [['Marketing i analityka', [['chart', 'Wyniki sprzedaży', f], ['mail', 'Newsletter', f], ['tag', 'Rabaty i promocje', f]]],
      ['Dowiedz się więcej', [['grid', 'Porównaj pakiety', '/cennik#porownanie'], ['help', 'Centrum pomocy', '/faq']]]],
  ];
  const n = TEMPLATES.length;
  return `<div class="v-mega"><div class="v-mega-in"><div class="v-mega-columns">${groups.map((col) => `<div>${col.map(([title, links]) => `<div class="v-mega-group"><h3>${title}</h3>${links.map(([icon, label, href]) => `<a href="${href}"><svg viewBox="0 0 24 24" aria-hidden="true">${MEGA_ICONS[icon]}</svg>${label}</a>`).join('')}</div>`).join('')}</div>`).join('')}</div>
    <div class="v-mega-aside v-mega-news"><h3>Najnowsze aktualizacje</h3><a class="v-mega-banner" href="/szablony"><span class="v-mega-badge">Nowość</span><strong>${n} ${plural(n, 'szablon', 'szablony', 'szablonów')} z podglądem na żywo</strong><img src="/_sklepo/mega/nowosci.webp" width="654" height="332" alt="" loading="lazy" decoding="async"></a>
      <ul><li><a href="${f}">Kody rabatowe i promocje czasowe</a></li><li><a href="${i}">Feedy produktów do Google, Ceneo i Meta</a></li><li><a href="${i}">Integracje z BaseLinker i Fakturownią</a></li></ul></div></div>
    <div class="v-mega-bottom"><h3>Rozwijaj swój biznes</h3><a href="${i}">Integracje<small>Połącz potrzebne narzędzia</small></a><a href="/cennik">Cennik<small>Znajdź odpowiedni pakiet</small></a><a href="${panel}/rejestracja">${trialDays(d) > 0 ? 'Wypróbuj za darmo' : 'Załóż sklep'}<small>Zacznij tworzyć swój sklep</small></a></div></div>`;
}

/** The footer of the black pages: a call to action, links to pages that exist and the platform's legal documents (no socials). */
function blackFooter(d: LandingData, page: LandingPage): string {
  const panel = esc(d.panelUrl);
  const s = page === 'home' ? '' : '/';
  return `<footer class="v-site-footer"><div class="v-sf-inner">
  <div class="v-sf-cta"><div class="v-sf-cta-copy"><span class="v-sf-kicker"><span></span> Twój biznes zaczyna się tutaj</span><h2>Twórz. Sprzedawaj.<br>Rozwijaj się ze Sklepo.</h2><p>Otwórz własny sklep i zamień swój pomysł w biznes online.</p></div>
    <div class="v-sf-cta-action"><a class="v-cta" href="${panel}/rejestracja">${trialDays(d) > 0 ? 'Wypróbuj za darmo' : 'Załóż sklep'} ${ARROW}</a></div></div>
  <div class="v-sf-main">
    <div class="v-sf-identity">${brand(' v-sf-brand')}<p>Wszystko, czego potrzebujesz, aby prowadzić i rozwijać swój sklep internetowy. W jednym miejscu.</p></div>
    <nav class="v-sf-column" aria-label="Platforma"><h3>Platforma</h3><a href="${s}#platforma">Sklep internetowy</a><a href="/szablony">Szablony sklepu</a><a href="${s}#funkcje">Możliwości platformy</a><a href="${s}#integracje">Integracje</a><a href="/cennik">Cennik</a></nav>
    <nav class="v-sf-column" aria-label="Sprzedaż online"><h3>Sprzedaż online</h3><a href="${s}#funkcje">Zarządzanie produktami</a><a href="${s}#funkcje">Obsługa zamówień</a><a href="${s}#integracje">Płatności online</a><a href="${s}#integracje">Dostawa i logistyka</a><a href="${s}#funkcje">Analityka sprzedaży</a></nav>
    <nav class="v-sf-column" aria-label="Wiedza i pomoc"><h3>Wiedza i pomoc</h3><a href="/blog">Blog</a><a href="/faq">Centrum pomocy</a><a href="/kontakt">Kontakt</a><a href="/faq#start">Najczęstsze pytania</a></nav>
    <nav class="v-sf-column" aria-label="Konto"><h3>Sklepo</h3>${d.signedIn ? `<a href="${panel}/start">Twój panel</a>` : `<a href="${panel}/logowanie">Zaloguj się</a>`}<a href="${panel}/rejestracja">Załóż sklep <span aria-hidden="true">↗</span></a></nav>
  </div>
  <div class="v-sf-bottom"><span>© ${new Date().getFullYear()} Sklepo. Wszelkie prawa zastrzeżone.</span><nav class="v-sf-legal" aria-label="Dokumenty prawne">${LEGAL_DOCS.map((l) => `<a href="/${l.slug}"${l.slug === page ? ' aria-current="page"' : ''}>${esc(l.title)}</a>`).join('')}</nav><a class="v-sf-top" href="#top">Wróć na górę <span aria-hidden="true">↑</span></a></div>
</div></footer>`;
}

// ---------------------------------------------------------------------------------------------- shared parts

/** The site's pages. On the home page section links stay "#…"; on the others they lead back to "/#…". */
export type LandingPage = 'home' | 'cennik' | 'kontakt' | 'szablony' | 'blog' | 'artykul' | 'faq' | LegalSlug;

/** Title and description of each sub-page (the home page has LANDING_TITLE / LANDING_DESCRIPTION). */
export const PAGE_META: Record<Exclude<LandingPage, 'home' | 'artykul'>, { title: string; description: string }> = {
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
  ...(Object.fromEntries(LEGAL_DOCS.map((l) => [l.slug, l.meta])) as Record<LegalSlug, { title: string; description: string }>),
};

/** The platform's legal documents as pages of the site (paths equal to their slugs). */
export const LEGAL_PAGES: LegalSlug[] = LEGAL_DOCS.map((l) => l.slug);

export function isLegalPage(page: string): page is LegalSlug {
  return !!legalDoc(page);
}

function trialDays(d: LandingData): number {
  return d.plans?.plans.reduce((m, p) => Math.max(m, p.trialDays), 0) ?? 0;
}

/** No plan takes a share of sales (fees.transaction_bps = 0 everywhere) — only then the pages say so. */
function noFeeOf(d: LandingData): boolean {
  return !!d.plans?.plans.length && d.plans.plans.every((p) => Number(p.entitlements['fees.transaction_bps'] ?? 0) === 0);
}

const brand = (cls = '') => `<a class="brand${cls}" href="/" aria-label="Sklepo — strona główna"><span class="mark" aria-hidden="true"></span><span aria-hidden="true">sklepo<span class="dot">.</span></span></a>`;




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

/** The black pricing page (design "sklepo cennik"): plan cards with the monthly/yearly switch, the full comparison and questions. */
export function pricingBody(d: LandingData): string {
  const panel = esc(d.panelUrl);
  const noFee = noFeeOf(d);
  const trial = trialDays(d);
  const data = d.plans?.plans.length ? d.plans : null;
  const chips = [
    ...(noFee ? ['Bez prowizji od sprzedaży'] : []),
    ...(trial > 0 ? [`${trial} ${plural(trial, 'dzień', 'dni', 'dni')} za darmo w każdym planie`] : []),
    'Szablony i edytor wyglądu w każdym planie',
    'Plan zmienisz w każdej chwili w panelu',
  ];
  return `<div class="v15" id="top">${blackHeader(d, 'cennik')}<div class="vx">
<main id="main" class="v-pc-main">
<header class="v-pc-intro"><div class="v-pc-eyebrow"><span></span> Cennik Sklepo</div><h1>Twój sklep.<br>Twój plan na rozwój.</h1>
  <p>Wybierz plan dopasowany do etapu Twojego biznesu.${noFee ? ' Bez prowizji od sprzedaży.' : ''}${trial > 0 ? ` Każdy plan zaczynasz od ${trial} ${plural(trial, 'dnia', 'dni', 'dni')} za darmo.` : ''}</p>
  ${data ? `${billingSwitch(data)}<div class="v-pc-caption">Ceny netto · ${esc(data.currency)} · + ${count(data.vatRateBps / 100)}% VAT</div>` : ''}</header>
${data ? `${planCards(data, d.panelUrl)}
<div class="v-pc-wrap v-pc-trust">${chips.map((c) => `<span>✓ ${esc(c)}</span>`).join('')}<a href="#porownanie">Zobacz pełne porównanie ↓</a></div>
<section class="v-pc-wrap v-pc-comparison" id="porownanie"><div class="v-pc-section-title"><div class="v-pc-eyebrow"><span></span> Porównanie planów</div><h2>Wszystko, co dostajesz.</h2><p>Ceny, limity i funkcje planów prosto z naszego cennika — te same, które obowiązują w panelu.</p></div>
  ${compare(data, d.panelUrl)}
  <p class="v-pc-caption v-pc-table-note">Ceny netto, VAT doliczamy przy płatności. Opłaty operatorów płatności i kurierów rozliczasz bezpośrednio z nimi.</p></section>`
    : `<p class="v-pc-wrap v-pc-empty">Aktualne plany i ceny zobaczysz po założeniu konta. <a href="${panel}/rejestracja">Załóż konto ↗</a></p>`}
<section class="v-pc-wrap v-pc-faq" id="pytania"><div class="v-pc-section-title"><div class="v-pc-eyebrow"><span></span> FAQ</div><h2>Masz pytania?</h2><p>Najważniejsze informacje o planach i rozliczeniach. Więcej w <a href="/faq#plany">centrum pomocy</a> albo <a href="/kontakt?temat=OFFER#formularz">napisz do nas</a>.</p></div>
  <div class="v-pc-faq-list">${pricingFaq(d).map(([q, a]) => `<details><summary>${esc(q)}<span aria-hidden="true">+</span></summary><p>${esc(a)}</p></details>`).join('')}</div></section>
</main>
${blackFooter(d, 'cennik')}</div></div>`;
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


/** Structured data of the help centre (FAQPage) for search engines; links become plain text. */
export function faqJsonLd(d: LandingData): string {
  const plain = (a: string) => a.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1');
  const data = { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faqGroups(d).flatMap((g) => g.items).map(([q, a]) => ({
    '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: plain(a) } })) };
  return `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`;
}

/** Text for the help centre's search: lower case, without Polish diacritics. */
export function searchText(s: string): string {
  return s.toLocaleLowerCase('pl').replace(/ł/g, 'l').normalize('NFD').replace(/[̀-ͯ]/g, '');
}

const two = (n: number) => String(n).padStart(2, '0');
const questions = (n: number) => `${n} ${plural(n, 'pytanie', 'pytania', 'pytań')}`;

/** The help centre (black, after the v18 design): a search, categories on the side and every question grouped by topic. */
export function faqBody(d: LandingData): string {
  const groups = faqGroups(d);
  const total = groups.reduce((n, g) => n + g.items.length, 0);
  const searchIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>';
  return `<div class="v15" id="top">${blackHeader(d, 'faq')}<div class="vx">
<main id="main" class="v-faq-main"><div class="v-fq-wrap">
<nav class="v-fq-crumb" aria-label="Okruszki"><a href="/">Strona główna</a><span aria-hidden="true">/</span><span aria-current="page">FAQ</span></nav>
<header class="v-fq-head"><div><h1>Najczęstsze<br>pytania.</h1></div><div class="v-fq-head-right"><p>Odpowiedzi o zakładaniu sklepu, wyglądzie, produktach, płatnościach, marketingu, przepisach i planach — w jednym miejscu.</p>
  <div class="v-fq-search">${searchIcon}<input type="search" placeholder="Szukaj, np. paczkomaty, faktury, domena" aria-label="Szukaj w pytaniach" data-faq-search autocomplete="off"><button type="button" aria-label="Wyczyść wyszukiwanie" data-faq-clear hidden>×</button></div></div></header>
<div class="v-fq-layout">
  <aside class="v-fq-aside"><span class="v-fq-aside-label">Kategorie</span><nav class="v-fq-cats" aria-label="Kategorie pytań">${groups.map((g, i) => `<a href="#${g.id}" data-faq-cat="${g.id}"${i === 0 ? ' aria-current="true"' : ''}><span>${esc(g.title)}</span><small>${two(g.items.length)}</small></a>`).join('')}</nav>
    <div class="v-fq-aside-note"><p>Porównujesz plany?</p><a href="/cennik">Zobacz cennik ${ARROW}</a></div>
    <div class="v-fq-aside-note"><p>Nie ma tu Twojego pytania?</p><a href="/kontakt?temat=SUPPORT#formularz">Napisz do nas ${ARROW}</a></div></aside>
  <div class="v-fq-content">
    <div class="v-fq-toolbar"><span data-faq-count data-total="${total}" aria-live="polite">${questions(total)}</span><button type="button" data-faq-expand>Rozwiń wszystkie <span aria-hidden="true">+</span></button></div>
    ${groups.map((g) => `<section class="v-fq-group" id="${g.id}" data-faq-group><div class="v-fq-section-head"><h2>${esc(g.title)}</h2><span data-faq-group-count>${two(g.items.length)}</span></div>${g.items.map(([q, a]) => {
      const id = `${g.id}-${faqSlug(q)}`;
      return `<details class="v-fq-item" id="${id}" data-faq-item data-search="${esc(searchText(`${q} ${a.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')}`))}"><summary><span>${esc(q)}</span><i aria-hidden="true"></i></summary><div class="v-fq-answer"><p>${faqAnswer(a)}</p></div></details>`;
    }).join('')}</section>`).join('')}
    <div class="v-fq-empty" data-faq-empty hidden><h2>Brak wyników</h2><p>Nie znaleźliśmy pytań pasujących do wyszukiwania. Spróbuj innego słowa albo <a href="/kontakt?temat=SUPPORT#formularz">napisz do nas</a>.</p><button type="button" data-faq-reset>Pokaż wszystkie pytania ${ARROW}</button></div>
  </div>
</div>
<div class="v-fq-end"><div><h2>Chcesz dowiedzieć się więcej?</h2><p>Poradniki o zakładaniu sklepu, kosztach, SEO, marketingu i sprzedaży w konkretnych branżach.</p></div><a class="v-cta" href="/blog">Przejdź do bloga ${ARROW}</a></div>
</div></main>
${blackFooter(d, 'faq')}</div></div>`;
}

// ---------------------------------------------------------------------------------------------- legal documents

/**
 * A legal document of the platform (black, like the help centre): breadcrumbs, title and version, the list of documents
 * and the sections of this one on the side, the text. Details of the operator that are not configured stay visible as
 * "[uzupełnij: …]" markers, with a note above the text, so an incomplete document never looks finished.
 */
export function legalBody(d: LandingData, slug: LegalSlug): string {
  const doc = legalDoc(slug)!;
  const { html, toc } = articleHtml(legalMarkdown(slug, d.operator));
  const text = html.replace(/\[uzupełnij: ([^\]]+)\]/g, '<mark class="v-lg-missing" title="Do uzupełnienia">$1</mark>');
  const incomplete = text !== html;
  return `<div class="v15" id="top">${blackHeader(d, slug)}<div class="vx">
<main id="main" class="v-faq-main v-legal-main"><div class="v-fq-wrap">
<nav class="v-fq-crumb" aria-label="Okruszki"><a href="/">Strona główna</a><span aria-hidden="true">/</span><span>Dokumenty prawne</span><span aria-hidden="true">/</span><span aria-current="page">${esc(doc.title)}</span></nav>
<header class="v-lg-head"><div><span class="v-lg-kicker">Dokumenty prawne Sklepo</span><h1>${esc(doc.title)}</h1><p>${esc(doc.lead)}</p></div>
  <dl class="v-lg-facts"><div><dt>Wersja</dt><dd>${LEGAL_VERSION}</dd></div><div><dt>Data wersji</dt><dd>${LEGAL_VERSION_LABEL}</dd></div><div><dt>Dotyczy</dt><dd>${slug === 'umowa-powierzenia' ? 'sprzedawców i klientów ich sklepów' : 'strony i panelu Sklepo'}</dd></div></dl></header>
<div class="v-lg-layout">
  <aside class="v-lg-aside"><span class="v-fq-aside-label">Dokumenty</span><nav class="v-fq-cats v-lg-docs" aria-label="Dokumenty prawne">${LEGAL_DOCS.map((l) => `<a href="/${l.slug}"${l.slug === slug ? ' aria-current="page"' : ''}><span>${esc(l.title)}</span></a>`).join('')}</nav>
    ${toc.length ? `<div class="v-lg-toc"><span class="v-fq-aside-label">W tym dokumencie</span><ol>${toc.map((t) => `<li><a href="#${t.id}">${esc(t.text)}</a></li>`).join('')}</ol></div>` : ''}
    <div class="v-fq-aside-note"><p>Masz pytanie do dokumentu?</p><a href="/kontakt?temat=SUPPORT#formularz">Napisz do nas ${ARROW}</a></div></aside>
  <article class="v-bl-prose v-lg-prose">${incomplete ? '<p class="v-lg-notice" role="note"><strong>Wersja robocza.</strong> Dokument czeka na uzupełnienie danych operatora platformy — brakujące miejsca są wyróżnione.</p>' : ''}${text}</article>
</div>
</div></main>
${blackFooter(d, slug)}</div></div>`;
}

/** The blog's search (the panel; the platform domain runs the same in landing.js): looks through every page of the
 * list; an empty search brings back the current page, its pager and count. */
export function filterBlog(root: Document | ShadowRoot, query: string): void {
  const q = searchText(query.trim());
  const list = root.querySelector<HTMLElement>('[data-current-page]');
  const current = list?.dataset['currentPage'];
  let shown = 0;
  list?.querySelectorAll<HTMLElement>('.v-bl-post').forEach((p) => {
    p.hidden = q ? !(p.dataset['search'] ?? '').includes(q) : !!current && !!p.dataset['page'] && p.dataset['page'] !== current;
    if (q && !p.hidden) shown++;
  });
  const empty = root.querySelector<HTMLElement>('[data-blog-empty]');
  if (empty) empty.hidden = !q || shown > 0;
  const pager = root.querySelector<HTMLElement>('[data-blog-pager]');
  if (pager) pager.hidden = !!q;
  const count = root.querySelector<HTMLElement>('[data-blog-count]');
  if (count) count.textContent = q ? (shown ? `Znaleziono ${shown} ${plural(shown, 'artykuł', 'artykuły', 'artykułów')}` : '') : count.dataset['all'] ?? '';
}

/** The help centre's search (all words must match, diacritics ignored): hides questions, topics and their categories. */
export function filterFaq(root: Document | ShadowRoot, query: string): void {
  // Longer words lose their ending, so Polish inflection still matches ("paczkomaty" finds "paczkomatu")
  const words = searchText(query.trim()).split(/\s+/).filter(Boolean).map((w) => (w.length >= 6 ? w.slice(0, -2) : w));
  let shown = 0, total = 0;
  root.querySelectorAll<HTMLElement>('[data-faq-group]').forEach((g) => {
    let inGroup = 0;
    g.querySelectorAll<HTMLDetailsElement>('[data-faq-item]').forEach((it) => {
      total++;
      it.hidden = !words.every((w) => (it.dataset['search'] ?? '').includes(w));
      if (!it.hidden) inGroup++;
    });
    g.hidden = inGroup === 0;
    const n = g.querySelector<HTMLElement>('[data-faq-group-count]');
    if (n) n.textContent = two(inGroup);
    const cat = root.querySelector<HTMLElement>(`[data-faq-cat="${g.id}"]`);
    if (cat) cat.hidden = inGroup === 0;
    shown += inGroup;
  });
  const empty = root.querySelector<HTMLElement>('[data-faq-empty]');
  if (empty) empty.hidden = shown > 0;
  const clear = root.querySelector<HTMLElement>('[data-faq-clear]');
  if (clear) clear.hidden = !query;
  const count = root.querySelector<HTMLElement>('[data-faq-count]');
  if (count) count.textContent = words.length ? `${shown} z ${total} pytań` : questions(total);
}

/**
 * The help centre's behaviour (the panel; the platform domain runs the same in landing.js): search with a clear button,
 * "Rozwiń / Zwiń wszystkie", the category of the topic being read and a link to one question (/faq#…) opening it.
 */
export function startFaq(root: Document | ShadowRoot, win: Window = window): () => void {
  const search = root.querySelector<HTMLInputElement>('[data-faq-search]');
  if (!search) return () => undefined;
  const items = [...root.querySelectorAll<HTMLDetailsElement>('[data-faq-item]')];
  const groups = [...root.querySelectorAll<HTMLElement>('[data-faq-group]')];
  const cats = [...root.querySelectorAll<HTMLAnchorElement>('[data-faq-cat]')];
  const expand = root.querySelector<HTMLButtonElement>('[data-faq-expand]');
  const nav = root.querySelector<HTMLElement>('.hdr');
  const off: (() => void)[] = [];
  const on = (t: EventTarget, type: string, fn: (e: Event) => void) => { t.addEventListener(type, fn); off.push(() => t.removeEventListener(type, fn)); };
  const syncExpand = () => {
    if (!expand) return;
    const visible = items.filter((d) => !d.hidden);
    const all = visible.length > 0 && visible.every((d) => d.open);
    expand.innerHTML = all ? 'Zwiń wszystkie <span aria-hidden="true">−</span>' : 'Rozwiń wszystkie <span aria-hidden="true">+</span>';
    expand.disabled = !visible.length;
  };
  const mark = (id: string | undefined) => cats.forEach((a) => a.dataset['faqCat'] === id ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current'));
  let frame = 0;
  const highlight = () => {
    frame = 0;
    const visible = groups.filter((g) => !g.hidden);
    const edge = (nav?.getBoundingClientRect().height ?? 0) + 60;
    let current = visible[0];
    for (const g of visible) if (g.getBoundingClientRect().top <= edge) current = g;
    mark(current?.id);
  };
  const run = () => { filterFaq(root, search.value); syncExpand(); highlight(); };
  const clear = () => { search.value = ''; run(); search.focus(); };
  on(search, 'input', run);
  root.querySelectorAll('[data-faq-clear], [data-faq-reset]').forEach((b) => on(b, 'click', clear));
  if (expand) on(expand, 'click', () => { const v = items.filter((d) => !d.hidden), open = !v.every((d) => d.open); v.forEach((d) => { d.open = open; }); syncExpand(); });
  items.forEach((d) => on(d, 'toggle', syncExpand));
  cats.forEach((a) => on(a, 'click', () => mark(a.dataset['faqCat'])));
  on(win, 'scroll', () => { if (!frame) frame = win.requestAnimationFrame(highlight); });
  const open = () => {
    const id = decodeURIComponent(win.location.hash.slice(1));
    const el = id ? root.querySelector<HTMLElement>(`[id="${CSS.escape(id)}"]`) : null;
    if (el instanceof HTMLDetailsElement) el.open = true;
  };
  on(win, 'hashchange', open);
  open();
  syncExpand();
  return () => { off.forEach((f) => f()); if (frame) win.cancelAnimationFrame(frame); };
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

/** The contact page (black, after the "sklepo kontakt" design): topics on the left, the form (POST /api/v1/contact by
 * the page's script) on the right. Company and store address are optional and travel in the message. */
export function contactBody(d: ContactPageData): string {
  const topic = CONTACT_TOPICS.some((t) => t.code === d.topic) ? d.topic : 'OFFER';
  const go = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14m-6-6 6 6-6 6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const pick = (code: ContactTopic, title: string, text: string) => `<a class="v-ct-topic" href="/kontakt?temat=${code}#formularz" data-topic="${code}"${code === topic ? ' aria-current="true"' : ''}><span><strong>${title}</strong><small>${text}</small></span>${go}</a>`;
  return `<div class="v15" id="top">${blackHeader(d, 'kontakt')}<div class="vx">
<main id="main" class="v-contact-main"><div class="v-ct-wrap">
<nav class="v-ct-crumb" aria-label="Okruszki"><a href="/">Strona główna</a><span aria-hidden="true">/</span><span aria-current="page">Kontakt</span></nav>
<header class="v-ct-head"><h1>Kontakt.</h1><p>Masz pytanie o Sklepo? Porozmawiajmy o Twoim sklepie, sprzedaży i tym, jak możemy Ci pomóc.</p></header>
<div class="v-ct-layout">
  <aside class="v-ct-aside"><h2>W czym możemy pomóc?</h2><p>Wybierz temat, którego dotyczy Twoja wiadomość.</p>
    ${pick('OFFER', 'Chcę otworzyć sklep', 'Wybór planu, możliwości i pierwsze kroki.')}${pick('SUPPORT', 'Mam już sklep', 'Konto, konfiguracja i działanie sklepu.')}${pick('MIGRATION', 'Chcę przenieść sklep', 'Przeniesienie produktów i klientów z innej platformy.')}${pick('PARTNERSHIP', 'Chcę nawiązać współpracę', 'Partnerstwa, agencje i integracje.')}
    <div class="v-ct-help"><p>Szukasz szybkiej odpowiedzi na pytanie dotyczące platformy?</p><a href="/faq">Przejdź do FAQ${go}</a></div></aside>
  <section class="v-ct-form-section" id="formularz" aria-labelledby="ct-heading"><div class="v-ct-form-head"><h2 id="ct-heading">Napisz do nas.</h2><p>Opisz, czego potrzebujesz. Im więcej szczegółów, tym łatwiej będzie zrozumieć Twoje pytanie. Odpowiemy na podany adres e-mail.</p></div>
  <form class="v-ct-form" data-contact novalidate>
    <div class="v-ct-field"><label for="c-name">Imię i nazwisko *</label><input id="c-name" name="name" autocomplete="name" placeholder="Jan Kowalski" maxlength="120" required></div>
    <div class="v-ct-field"><label for="c-email">Adres e-mail *</label><input id="c-email" type="email" name="email" autocomplete="email" placeholder="jan@firma.pl" maxlength="320" required></div>
    <div class="v-ct-field"><label for="c-company">Nazwa firmy <small>(opcjonalnie)</small></label><input id="c-company" name="company" autocomplete="organization" placeholder="Nazwa Twojej firmy" maxlength="160"></div>
    <div class="v-ct-field"><label for="c-shop">Adres sklepu <small>(opcjonalnie)</small></label><input id="c-shop" name="shop" autocomplete="url" placeholder="twojsklep.pl" maxlength="240"></div>
    <div class="v-ct-field v-full"><label for="c-topic">Temat wiadomości *</label><select id="c-topic" name="topic" required>${CONTACT_TOPICS.map((t) => `<option value="${t.code}"${t.code === topic ? ' selected' : ''}>${t.label}</option>`).join('')}</select></div>
    <div class="v-ct-field v-full"><label for="c-message">Wiadomość *</label><textarea id="c-message" name="message" placeholder="Opowiedz nam, w czym możemy pomóc…" minlength="10" maxlength="${CONTACT_MESSAGE_MAX}" required></textarea><span class="v-ct-counter" data-contact-counter>0 / ${CONTACT_MESSAGE_MAX}</span></div>
    <div class="hp" aria-hidden="true"><label for="c-website">Strona internetowa</label><input id="c-website" name="website" tabindex="-1" autocomplete="off"></div>
    ${d.captchaSiteKey ? `<div class="v-ct-field v-full" data-captcha="${esc(d.captchaSiteKey)}"></div>` : ''}
    <label class="v-ct-consent"><input type="checkbox" name="acknowledge" required><span>Potwierdzam, że podane dane mogą zostać wykorzystane do obsługi mojego zapytania.</span></label>
    <div class="v-ct-submit"><button type="submit" class="v-cta">Wyślij wiadomość ${go}</button><p>* Pola wymagane. Dane z formularza wykorzystamy wyłącznie, aby odpowiedzieć na Twoją wiadomość.</p></div>
    <p class="status v-ct-status" role="status" aria-live="polite"></p>
  </form></section>
</div>
<div class="v-ct-end"><div>Informacje o planach znajdziesz na stronie <a href="/cennik">Cennik</a>.</div><div>Poradniki i inspiracje: <a href="/blog">Blog Sklepo</a>.</div></div>
</div></main>
${blackFooter(d, 'kontakt')}</div></div>`;
}

/** Longest message typed in the form: the API takes 5000 characters, the rest is room for company and store address. */
export const CONTACT_MESSAGE_MAX = 4500;

/** The message sent to the API: the optional company and store address go first, as plain lines. */
export function contactMessage(message: string, company: string, shop: string): string {
  const head = [company.trim() && `Firma: ${company.trim()}`, shop.trim() && `Adres sklepu: ${shop.trim()}`].filter(Boolean).join('\n');
  return head ? `${head}\n\n${message.trim()}` : message.trim();
}

/** The contact page's small helpers (the panel; landing.js runs the same): the character counter and the topic list
 * on the left following the topic chosen in the form. */
export function startContact(root: Document | ShadowRoot): () => void {
  const form = root.querySelector<HTMLFormElement>('form[data-contact]');
  if (!form) return () => undefined;
  const message = form.elements.namedItem('message') as HTMLTextAreaElement;
  const topic = form.elements.namedItem('topic') as HTMLSelectElement;
  const counter = root.querySelector<HTMLElement>('[data-contact-counter]');
  const count = () => { if (counter) counter.textContent = `${message.value.length} / ${CONTACT_MESSAGE_MAX}`; };
  const sync = () => root.querySelectorAll<HTMLElement>('.v-ct-topic[data-topic]').forEach((a) => a.dataset['topic'] === topic.value ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current'));
  message.addEventListener('input', count);
  topic.addEventListener('change', sync);
  form.addEventListener('reset', () => setTimeout(() => { count(); sync(); }));
  return () => { message.removeEventListener('input', count); topic.removeEventListener('change', sync); };
}

// ---------------------------------------------------------------------------------------------- the contact form

/** Messages of the contact form (the same in the panel and on the platform domain). */
export const CONTACT_TEXT = {
  invalid: 'Uzupełnij imię, poprawny adres e-mail i wiadomość (co najmniej 10 znaków).',
  consent: 'Zaznacz zgodę na wykorzystanie danych do odpowiedzi na wiadomość.',
  captcha: 'Potwierdź, że nie jesteś robotem.',
  sending: 'Wysyłamy wiadomość…',
  sent: 'Dziękujemy! Wiadomość dotarła do nas — odpowiemy na podany adres e-mail.',
  limited: 'Wysłano już kilka wiadomości. Spróbuj ponownie za jakiś czas.',
  failed: 'Nie udało się wysłać wiadomości. Spróbuj ponownie za chwilę.',
};

// ---------------------------------------------------------------------------------------------- /szablony

/** What each template package declares (template.json: industries) and what the panel says about it (theme-meta). */
/**
 * Loga marek w pasku na stronie głównej. UWAGA: na razie to wymyślone marki
 * (zamiennik na czas budowy) – przed publicznym startem trzeba podmienić je na
 * prawdziwych klientów, którzy zgodzili się na pokazanie logo, albo usunąć.
 * Wymiary (w, h) to naturalny rozmiar pliku SVG w `assets/klienci`.
 */
export const CUSTOMER_BRANDS: readonly { id: string; name: string; w: number; h: number }[] = [
  { id: 'morvia', name: 'Morvia', w: 829, h: 72 },
  { id: 'kalimo', name: 'Kalimo', w: 328, h: 77 },
  { id: 'pelora', name: 'Pelora & Co.', w: 542, h: 76 },
  { id: 'zelvo', name: 'Zelvo', w: 453, h: 75 },
  { id: 'tamiko', name: 'Tamiko Tea', w: 602, h: 80 },
  { id: 'ostrina', name: 'Ostrina', w: 348, h: 83 },
  { id: 'kordo', name: 'Kordo', w: 376, h: 78 },
  { id: 'ruvenna', name: 'Ruvenna', w: 641, h: 69 },
  { id: 'lupika', name: 'Lupika', w: 366, h: 162 },
  { id: 'brunio', name: 'Brunio Coffee', w: 617, h: 77 },
  { id: 'ornika', name: 'Ornika', w: 399, h: 88 },
  { id: 'nerima', name: 'Nerima', w: 438, h: 75 },
];

export const TEMPLATE_DETAILS: Record<string, { style: string; industries: string[]; features: string[] }> = {
  automoto: { style: 'Techniczny', industries: ['AUTOMOTIVE'],
    features: ['Wyszukiwarka i kategorie części na stronie głównej', 'Czytelne karty produktów z ceną i dostępnością', 'Responsywny koszyk i proces zakupu'] },
  bawiloo: { style: 'Radosny', industries: ['TOYS', 'KIDS', 'GIFTS', 'HOBBY'],
    features: ['Jasny, złoty wygląd', 'Kategorie ze zdjęciami bez tła i slider promocji', 'Ilustrowane ikony korzyści'] },
  districtstudio: { style: 'Minimalistyczny', industries: ['FASHION', 'FOOTWEAR'],
    features: ['Fotograficzna siatka 6/4/2 kolumny z opisem po najechaniu', 'Odliczanie do premiery (dropu) na stronie głównej', 'Centralne menu i kompaktowy koszyk'] },
  lullora: { style: 'Delikatny', industries: ['KIDS', 'TOYS', 'COSMETICS', 'GIFTS'],
    features: ['Zdjęcie z wycięciami i kafelki pod banerem', 'Katalog z filtrem kategorii na stronie głównej', 'Spójne widoki koszyka, konta i zamówienia'] },
  nordivo: { style: 'Minimalistyczny', industries: ['FURNITURE', 'HOME', 'GARDEN', 'HANDMADE'],
    features: ['Zdjęcie aranżacji z cenami produktów', 'Karuzela nowości i katalog z filtrem kategorii', 'Slider zestawów dopasowany do zdjęcia'] },
  velmira: { style: 'Elegancki', industries: ['COSMETICS', 'PERFUMES', 'MEDICAL', 'ECO'],
    features: ['Duży slider z bocznym kafelkiem', 'Karuzela produktów z zakładkami', 'Rytuały krok po kroku i pytania z odpowiedziami'] },
};

const INDUSTRY_LABELS: Record<string, string> = {
  TOYS: 'Zabawki', KIDS: 'Dla dzieci', GIFTS: 'Prezenty', HOBBY: 'Hobby', COSMETICS: 'Kosmetyki', PERFUMES: 'Perfumy', MEDICAL: 'Zdrowie',
  ECO: 'Eko', FASHION: 'Moda', FOOTWEAR: 'Obuwie', FURNITURE: 'Meble', HOME: 'Dom i wnętrza', GARDEN: 'Ogród', HANDMADE: 'Rękodzieło',
  AUTOMOTIVE: 'Motoryzacja',
};

/** Filters of the template catalogue: a template shows under a filter when it declares one of its industries. */
export const TEMPLATE_FILTERS = [
  { code: 'moda', label: 'Moda i obuwie', industries: ['FASHION', 'FOOTWEAR'] },
  { code: 'dzieci', label: 'Dzieci i zabawki', industries: ['TOYS', 'KIDS'] },
  { code: 'uroda', label: 'Kosmetyki i uroda', industries: ['COSMETICS', 'PERFUMES'] },
  { code: 'dom', label: 'Dom i wnętrza', industries: ['FURNITURE', 'HOME', 'GARDEN'] },
  { code: 'prezenty', label: 'Prezenty i hobby', industries: ['GIFTS', 'HOBBY', 'HANDMADE'] },
  { code: 'motoryzacja', label: 'Motoryzacja', industries: ['AUTOMOTIVE'] },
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

/** The template catalogue (design „sklepo szablony”): search, industry and style filters, sorting and a live preview of
 *  each template's demo store in a full-screen dialog (desktop / phone width). ?branza=… preselects an industry. */
export function templatesBody(d: TemplatesPageData): string {
  const panel = esc(d.panelUrl);
  const filter = TEMPLATE_FILTERS.find((f) => f.code === d.filter) ?? null;
  const groupsOf = (code: string) => TEMPLATE_FILTERS.filter((f) => (TEMPLATE_DETAILS[code]?.industries ?? []).some((i) => (f.industries as readonly string[]).includes(i))).map((f) => f.code);
  const styles = [...new Set(d.templates.map((t) => TEMPLATE_DETAILS[t.code]?.style).filter((x): x is string => !!x))];
  const shown = d.templates.filter((t) => !filter || groupsOf(t.code).includes(filter.code));
  const box = (kind: 'cat' | 'style', value: string, label: string, n: number, checked: boolean) =>
    `<label><input type="checkbox" data-tpl-${kind} value="${esc(value)}"${checked ? ' checked' : ''}> ${esc(label)} <small>${n}</small></label>`;
  const total = (n: number) => `${n} z ${d.templates.length} ${plural(d.templates.length, 'szablonu', 'szablonów', 'szablonów')}`;
  const icon = (path: string) => `<svg viewBox="0 0 24 24" aria-hidden="true">${path}</svg>`;
  return `<div class="v15" id="top">${blackHeader(d, 'szablony')}<div class="vx">
<main id="main" class="v-tpl-main"><div class="v-tpl-wrap">
<nav class="v-tpl-crumb" aria-label="Okruszki"><a href="/">Strona główna</a><span aria-hidden="true">/</span><span aria-current="page">Szablony sklepu</span></nav>
<header class="v-tpl-head"><h1>Szablony sklepów.</h1><p>Znajdź styl dla swojej marki. Każdy szablon dopasujesz w edytorze do swoich produktów, kolorów i sposobu sprzedaży — a zmienisz go w każdej chwili.</p></header>
<div class="v-tpl-tools"><div class="v-tpl-search"><svg fill="none" width="19" height="19" stroke="currentColor" stroke-width="1.7" viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="6"/><path d="m15 15 5 5"/></svg><input type="search" data-tpl-search aria-label="Szukaj szablonu" placeholder="Szukaj szablonu" maxlength="80"></div>
  <label class="v-tpl-sort">Sortuj: <select data-tpl-sort><option value="featured">Polecane</option><option value="az">Nazwa A–Z</option><option value="za">Nazwa Z–A</option></select></label></div>
<div class="v-tpl-layout"><aside class="v-tpl-filters" aria-label="Filtry"><div class="v-tpl-filter-title">Filtry <button type="button" data-tpl-reset>Wyczyść</button></div>
  <fieldset><legend>Branża</legend>${TEMPLATE_FILTERS.map((f) => box('cat', f.code, f.label, d.templates.filter((t) => groupsOf(t.code).includes(f.code)).length, filter?.code === f.code)).join('')}</fieldset>
  <fieldset><legend>Styl</legend>${styles.map((st) => box('style', st, st, d.templates.filter((t) => TEMPLATE_DETAILS[t.code]?.style === st).length, false)).join('')}</fieldset></aside>
<section class="v-tpl-results" aria-label="Katalog szablonów" id="katalog"><div class="v-tpl-result-head"><h2>${filter ? esc(filter.label) : 'Wszystkie szablony'}</h2><span aria-live="polite" data-tpl-count data-total="${d.templates.length}">${total(shown.length)}</span></div>
<div class="v-tpl-grid" data-tpl-grid>${d.templates.map((t, i) => {
    const det = TEMPLATE_DETAILS[t.code];
    const demo = d.demoUrl ? esc(templateDemoHref(d.demoUrl, t.code)) : null;
    const groups = groupsOf(t.code);
    const meta = [...(det?.industries ?? []).slice(0, 2).map((x) => INDUSTRY_LABELS[x] ?? x), det?.style].filter(Boolean).join(' · ');
    const img = `<img src="/_sklepo/szablony/${esc(t.code)}.webp" width="800" height="538" loading="lazy" decoding="async" alt="Strona główna sklepu w szablonie ${esc(t.name)}">`;
    const open = (cls: string, inner: string, label = '') => demo
      ? `<a class="${cls}" href="${demo}" target="_blank" rel="noopener" data-tpl-preview="${esc(t.code)}" data-tpl-name="${esc(t.name)}"${label}>${inner}</a>` : '';
    return `<article class="v-tpl-item" data-tpl-item data-order="${i}" data-name="${esc(t.name)}" data-search="${esc(searchText(`${t.name} ${t.description} ${meta}`))}" data-cats="${groups.join(' ')}" data-style="${esc(det?.style ?? '')}"${filter && !groups.includes(filter.code) ? ' hidden' : ''}>
  ${demo ? open('v-tpl-image', img, ' tabindex="-1" aria-hidden="true"') : `<div class="v-tpl-image">${img}</div>`}
  <div class="v-tpl-info"><div class="v-tpl-title"><h3>${esc(t.name)}</h3>${demo ? '<span>Demo</span>' : ''}</div><p class="v-tpl-meta">${esc(meta)}</p><p class="v-tpl-desc">${esc(t.description)}</p>
  <div class="v-tpl-actions">${open('v-tpl-demo', `Zobacz demo <span aria-hidden="true">↗</span>`, ` aria-label="Zobacz demo sklepu w szablonie ${esc(t.name)}"`)}<a class="v-tpl-select" href="${panel}/rejestracja">Wybierz szablon</a></div></div></article>`;
  }).join('')}</div>
<div class="v-tpl-empty" data-tpl-empty${shown.length ? ' hidden' : ''}>Nie znaleziono szablonów. Zmień filtry lub wyszukiwanie. <button type="button" class="v-tpl-demo" data-tpl-reset>Pokaż wszystkie</button></div>
</section></div></div></main>
${d.demoUrl ? `<dialog class="v-tpl-preview" data-tpl-dialog aria-label="Podgląd sklepu demonstracyjnego"><div class="v-tpl-previewbar"><button type="button" class="v-tpl-close" data-tpl-close aria-label="Zamknij podgląd">← <span>Wróć</span></button><strong data-tpl-title></strong>
  <div class="v-tpl-devices"><button type="button" aria-label="Komputer" aria-pressed="true" data-tpl-device="desktop">${icon('<rect height="13" rx="2" width="18" x="3" y="4"/><path d="M8 21h8m-4-4v4"/>')}</button><button type="button" aria-label="Telefon" aria-pressed="false" data-tpl-device="mobile">${icon('<rect height="20" rx="2" width="10" x="7" y="2"/><path d="M11 18h2"/>')}</button></div>
  <a class="v-cta" href="${panel}/rejestracja">Wybierz szablon</a></div><div class="v-tpl-stage" data-tpl-stage><iframe data-tpl-frame title="Podgląd sklepu demonstracyjnego" loading="lazy"></iframe></div></dialog>` : ''}
${blackFooter(d, 'szablony')}</div></div>`;
}

/** Order, filter and search of the template catalogue — pure, shared by the page script and the panel. */
export function filterTemplates(items: { name: string; search: string; cats: string[]; style: string; order: number }[], q: string, cats: string[], styles: string[], sort: string): { visible: boolean[]; order: number[] } {
  const words = searchText(q).split(/\s+/).filter(Boolean).map((w) => (w.length >= 6 ? w.slice(0, -2) : w));
  const visible = items.map((it) => words.every((w) => it.search.includes(w)) && (!cats.length || it.cats.some((c) => cats.includes(c))) && (!styles.length || styles.includes(it.style)));
  const idx = items.map((_, i) => i);
  if (sort === 'az' || sort === 'za') idx.sort((a, b) => items[a].name.localeCompare(items[b].name, 'pl') * (sort === 'az' ? 1 : -1));
  else idx.sort((a, b) => items[a].order - items[b].order);
  return { visible, order: idx };
}

/** Wires the catalogue in `root` (the website document or the panel's shadow root); returns a cleanup. */
export function startTemplates(root: Document | ShadowRoot): () => void {
  const grid = root.querySelector<HTMLElement>('[data-tpl-grid]');
  if (!grid) return () => undefined;
  const off: (() => void)[] = [];
  const on = (t: EventTarget, type: string, fn: (e: Event) => void) => { t.addEventListener(type, fn); off.push(() => t.removeEventListener(type, fn)); };
  const els = [...grid.querySelectorAll<HTMLElement>('[data-tpl-item]')];
  const items = els.map((e) => ({ name: e.dataset['name'] ?? '', search: e.dataset['search'] ?? '', cats: (e.dataset['cats'] ?? '').split(' ').filter(Boolean), style: e.dataset['style'] ?? '', order: Number(e.dataset['order']) }));
  const search = root.querySelector<HTMLInputElement>('[data-tpl-search]');
  const sort = root.querySelector<HTMLSelectElement>('[data-tpl-sort]');
  const cats = [...root.querySelectorAll<HTMLInputElement>('[data-tpl-cat]')];
  const styles = [...root.querySelectorAll<HTMLInputElement>('[data-tpl-style]')];
  const count = root.querySelector<HTMLElement>('[data-tpl-count]');
  const empty = root.querySelector<HTMLElement>('[data-tpl-empty]');
  const apply = () => {
    const r = filterTemplates(items, search?.value ?? '', cats.filter((c) => c.checked).map((c) => c.value), styles.filter((c) => c.checked).map((c) => c.value), sort?.value ?? 'featured');
    r.order.forEach((i) => grid.appendChild(els[i]));
    els.forEach((e, i) => { e.hidden = !r.visible[i]; });
    const n = r.visible.filter(Boolean).length, all = Number(count?.dataset['total'] ?? els.length);
    if (count) count.textContent = `${n} z ${all} ${plural(all, 'szablonu', 'szablonów', 'szablonów')}`;
    if (empty) empty.hidden = n > 0;
  };
  if (search) on(search, 'input', apply);
  if (sort) on(sort, 'change', apply);
  [...cats, ...styles].forEach((c) => on(c, 'change', apply));
  root.querySelectorAll('[data-tpl-reset]').forEach((b) => on(b, 'click', () => { if (search) search.value = ''; [...cats, ...styles].forEach((c) => (c.checked = false)); apply(); }));
  // Live preview in the dialog; without it (or with a modifier key) the link opens the demo store as usual
  const dialog = root.querySelector<HTMLDialogElement>('[data-tpl-dialog]');
  const frame = dialog?.querySelector<HTMLIFrameElement>('[data-tpl-frame]');
  const stage = dialog?.querySelector<HTMLElement>('[data-tpl-stage]');
  if (dialog && frame && stage && typeof dialog.showModal === 'function') {
    const devices = [...dialog.querySelectorAll<HTMLButtonElement>('[data-tpl-device]')];
    const device = (d: string) => { stage.classList.toggle('v-mobile', d === 'mobile'); devices.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset['tplDevice'] === d))); };
    root.querySelectorAll<HTMLAnchorElement>('[data-tpl-preview]').forEach((a) => on(a, 'click', (e) => {
      const ev = e as MouseEvent;
      if (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.button !== 0) return;
      e.preventDefault();
      const title = dialog.querySelector('[data-tpl-title]');
      if (title) title.textContent = a.dataset['tplName'] ?? '';
      device('desktop');
      frame.src = a.href;
      dialog.showModal();
    }));
    devices.forEach((b) => on(b, 'click', () => device(b.dataset['tplDevice'] ?? 'desktop')));
    const close = dialog.querySelector('[data-tpl-close]');
    if (close) on(close, 'click', () => dialog.close());
    on(dialog, 'close', () => { frame.src = 'about:blank'; });
    // A page whose Content-Security-Policy does not allow the demo host in frames: open the demo in a new tab instead
    const doc = (root as ShadowRoot).host?.ownerDocument ?? (root as Document);
    on(doc, 'securitypolicyviolation', (e) => {
      const v = e as SecurityPolicyViolationEvent;
      if (!dialog.open || !v.effectiveDirective.startsWith('frame') || !frame.src.startsWith(v.blockedURI)) return;
      const url = frame.src;
      dialog.close();
      doc.defaultView?.open(url, '_blank', 'noopener');
    });
  }
  apply();
  return () => off.forEach((f) => f());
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

/** Articles per page of the blog list (five rows of two). */
export const BLOG_PAGE_SIZE = 10;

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

const BL_ARROW = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';

/** Category and reading time above a title. */
function blogMeta(a: { category: string; words: number }): string {
  return `<div class="v-bl-meta"><span class="v-bl-cat">${esc(categoryOf(a.category)?.label ?? 'Blog')}</span><span class="v-bl-dot" aria-hidden="true">·</span><span>${readingMinutes(a.words)} min czytania</span></div>`;
}

function postCard(a: ArticleSummary, page?: number, current?: number): string {
  const href = `/blog/${esc(a.slug)}`;
  const img = a.cover ? `<a class="v-bl-post-image" href="${href}" tabindex="-1" aria-hidden="true">${coverImg(a.cover)}</a>` : '';
  const paged = page === undefined ? '' : ` data-page="${page}"${page === current ? '' : ' hidden'}`;
  return `<article class="v-bl-post${a.cover ? '' : ' v-bl-plain'}"${paged} data-search="${esc(searchText(`${a.title} ${a.excerpt} ${categoryOf(a.category)?.label ?? ''}`))}">${img}${blogMeta(a)}
    <h3><a href="${href}">${esc(a.title)}</a></h3><p>${esc(a.excerpt)}</p><a class="v-bl-link" href="${href}" aria-label="Czytaj: ${esc(a.title)}">Czytaj artykuł ${BL_ARROW}</a></article>`;
}

/** Closing block of the blog pages: a way into the panel instead of the mock-up's newsletter (Sklepo has none). */
function blogCta(panel: string, title: string, text: string): string {
  return `<section class="v-bl-cta"><div><div class="v-bl-kicker">Sklepo</div><h2>${title}</h2><p>${text}</p></div>
  <div><a class="v-cta" href="${panel}/rejestracja">Załóż sklep ${ARROW}</a></div></section>`;
}

/** The blog (black, after the v18 design): the featured article, categories, search and the article list with a pager. */
export function blogBody(d: BlogPageData): string {
  const panel = esc(d.panelUrl);
  const cat = BLOG_CATEGORIES.find((c) => c.slug === d.category) ?? null;
  const all = d.articles ?? [];
  const list0 = all.filter((a) => !cat || a.category === cat.code);
  const pages = blogPageCount(all, cat?.slug ?? null);
  const current = blogPageOf(d.page, pages);
  // The featured article opens the first page only; every page lists the rest, ten at a time
  const featuredArticle = !cat ? all.find((a) => a.featured) ?? null : null;
  const f = current === 1 ? featuredArticle : null;
  const list = list0.filter((a) => a !== featuredArticle);
  const from = (current - 1) * BLOG_PAGE_SIZE + 1, to = Math.min(list.length, current * BLOG_PAGE_SIZE);
  const countAll = `Wyświetlono ${to - from + 1} z ${list.length} ${plural(list.length, 'artykułu', 'artykułów', 'artykułów')}`;
  const tab = (slug: string | null, label: string) => `<a href="/blog${slug ? `?kategoria=${slug}` : ''}#artykuly"${(cat?.slug ?? null) === slug ? ' aria-current="page"' : ''}>${label}</a>`;
  const searchIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>';
  return `<div class="v15" id="top">${blackHeader(d, 'blog')}<div class="vx">
<main id="main" class="v-blog-main"><div class="v-bl-wrap">
<header class="v-bl-intro"><div><div class="v-bl-kicker">Sklepo / Poradniki</div><h1>Blog</h1></div><p>Poradniki o sprzedaży online, prowadzeniu sklepu i budowaniu własnej marki.</p></header>
${f ? `<section class="v-bl-feature${f.cover ? '' : ' v-bl-plain'}" aria-label="Wyróżniony artykuł">${f.cover ? `<a class="v-bl-feature-image" href="/blog/${esc(f.slug)}" tabindex="-1" aria-hidden="true">${coverImg(f.cover, true)}</a>` : ''}
  <div class="v-bl-feature-copy"><div class="v-bl-kicker">Wyróżniony poradnik</div>${blogMeta(f)}<h2><a href="/blog/${esc(f.slug)}">${esc(f.title)}</a></h2><p>${esc(f.excerpt)}</p>
  <a class="v-bl-link" href="/blog/${esc(f.slug)}">Czytaj poradnik ${BL_ARROW}</a></div></section>` : ''}
<section class="v-bl-library" id="artykuly">
  <div class="v-bl-library-head"><h2>${cat ? esc(cat.label) : 'Najnowsze artykuły'}</h2>
    ${list.length ? `<label class="v-bl-search">${searchIcon}<input type="search" placeholder="Szukaj artykułów" aria-label="Szukaj artykułów" data-blog-search autocomplete="off"></label>` : ''}</div>
  <nav class="v-bl-filters" aria-label="Kategorie artykułów">${tab(null, 'Wszystkie')}${BLOG_CATEGORIES.map((c) => tab(c.slug, c.label)).join('')}</nav>
  ${list.length ? `<p class="v-bl-count" data-blog-count data-all="${countAll}" aria-live="polite">${countAll}</p>
  <div class="v-bl-grid" data-current-page="${current}">${list.map((a, i) => postCard(a, Math.floor(i / BLOG_PAGE_SIZE) + 1, current)).join('')}</div>
  <p class="v-bl-empty" data-blog-empty hidden>Nie znaleziono artykułów. Zmień wyszukiwaną frazę lub kategorię.</p>
  ${blogPager(cat?.slug ?? null, current, pages, list.length)}`
    : `<div class="v-bl-none"><h3>${d.articles === null ? 'Nie udało się wczytać artykułów.' : cat ? 'W tej kategorii nie ma jeszcze artykułów.' : 'Pierwsze poradniki są w przygotowaniu.'}</h3>
      <p>${d.articles === null ? 'Spróbuj odświeżyć stronę za chwilę.' : 'Zajrzyj tu wkrótce. Masz pytanie, na które powinniśmy odpowiedzieć w poradniku? Napisz do nas.'}</p>
      <p class="v-bl-none-links">${cat ? `<a href="/blog#artykuly">Wszystkie artykuły</a>` : ''}<a href="/kontakt">Napisz do nas ${ARROW}</a></p></div>`}
</section>
${blogCta(panel, 'Od wiedzy do działania.', 'Zacznij tworzyć miejsce dla swojej marki w internecie — szablony, płatności, wysyłki i SEO w jednym panelu.')}
</div></main>
${blackFooter(d, 'blog')}</div></div>`;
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
    if (b.type === 'image' || b.type === 'product') return '';
    if (b.type === 'quote') return `<blockquote>${inlineHtml(b.inlines)}</blockquote>`;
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
  const prose = root.querySelector<HTMLElement>('[data-prose]');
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

/** One article (black, after the v18 design): breadcrumbs, title, cover, table of contents, content, related articles. */
export function articleBody(d: ArticlePageData): string {
  const panel = esc(d.panelUrl);
  const a = d.article;
  const cat = categoryOf(a.category);
  const { html, toc } = articleHtml(a.body);
  const words = wordCount(a.body);
  const updated = !!a.updatedAt && dateLabel(a.updatedAt) !== dateLabel(a.publishedAt);
  const related = [...d.others.filter((o) => o.id !== a.id && o.category === a.category), ...d.others.filter((o) => o.id !== a.id && o.category !== a.category)].slice(0, 4);
  return `<div class="v15" id="top">${blackHeader(d, 'artykul', true)}<div class="vx">
<main id="main" class="v-blog-main"><div class="v-bl-wrap v-bl-article">
<article data-article>
<nav class="v-fq-crumb" aria-label="Okruszki"><a href="/">Strona główna</a><span aria-hidden="true">/</span><a href="/blog">Blog</a>${cat ? `<span aria-hidden="true">/</span><a href="/blog?kategoria=${cat.slug}#artykuly">${esc(cat.label)}</a>` : ''}</nav>
<header class="v-bl-article-head">${blogMeta({ category: a.category, words })}<h1>${esc(a.title)}</h1>${a.excerpt ? `<p>${esc(a.excerpt)}</p>` : ''}
  <p class="v-bl-byline"><b>Redakcja Sklepo</b><span>${a.publishedAt ? `<time datetime="${esc(a.publishedAt)}">${dateLabel(a.publishedAt)}</time>` : ''}${updated ? ` · aktualizacja <time datetime="${esc(a.updatedAt!)}">${dateLabel(a.updatedAt!)}</time>` : ''}</span></p></header>
${a.cover ? `<div class="v-bl-article-hero">${coverImg(a.cover, true)}</div>` : ''}
<div class="v-bl-article-grid${toc.length ? '' : ' v-bl-no-toc'}">
  ${toc.length ? `<aside class="v-bl-toc" data-toc><b>W tym artykule</b>
    <div class="v-bl-toc-progress" aria-hidden="true"><span class="v-bl-toc-track"><span data-read-bar></span></span><small data-read-pct>0%</small></div>
    <ol>${toc.map((t) => `<li><a href="#${t.id}">${esc(t.text)}</a></li>`).join('')}</ol>
    <button type="button" class="v-bl-copy" data-copy-link>Kopiuj link ${ARROW}</button></aside>` : ''}
  <div class="v-bl-prose" data-prose>${html}
    <aside class="v-bl-about" aria-label="O redakcji"><b>Kto przygotował ten poradnik</b><p>Redakcja Sklepo — zespół, który buduje platformę sklepów internetowych i na co dzień pracuje z płatnościami, wysyłkami, SEO i obsługą zamówień. Przepisy opisujemy na podstawie źródeł urzędowych podanych w tekście i aktualizujemy artykuł, gdy się zmieniają. Poradnik nie zastępuje porady prawnika, doradcy podatkowego ani księgowego w Twojej konkretnej sprawie.</p></aside></div>
</div>
</article>
${related.length ? `<section class="v-bl-related"><div class="v-bl-related-head"><h2>Powiązane artykuły</h2><a class="v-bl-link" href="/blog">Wszystkie artykuły ${BL_ARROW}</a></div><div class="v-bl-grid">${related.map((r) => postCard(r)).join('')}</div></section>` : ''}
${blogCta(panel, 'Zobacz możliwości swojego przyszłego sklepu.', 'Szablony, edytor wyglądu, płatności, wysyłki i SEO w jednym panelu.')}
</div></main>
${blackFooter(d, 'artykul')}</div></div>`;
}

/** The page shown for an address under /blog with no published article. */
export function articleMissingBody(d: LandingData): string {
  return `<div class="v15" id="top">${blackHeader(d, 'artykul')}<div class="vx">
<main id="main" class="v-blog-main"><div class="v-bl-wrap"><header class="v-bl-intro v-bl-missing"><div><div class="v-bl-kicker">Blog Sklepo</div><h1>Nie znaleźliśmy<br>tego artykułu.</h1></div>
  <div><p>Mógł zostać przeniesiony albo jeszcze nie jest opublikowany.</p><a class="v-bl-link" href="/blog">Wszystkie artykuły ${BL_ARROW}</a></div></header></div></main>
${blackFooter(d, 'artykul')}</div></div>`;
}

// ---------------------------------------------------------------------------------------------- black pages: motion

/**
 * The black pages' motion and the pricing switch: the hero switches sales periods, the four steps stack over each
 * other while the section is pinned, and "Miesięcznie / Rocznie" swaps the prices. Without it everything stays static and
 * readable (monthly prices, steps one under another). The storefront runs the same logic from landing.js.
 */
export function startMotion(root: Document | ShadowRoot, win: Window = window): () => void {
  const off: (() => void)[] = [];
  const on = (t: EventTarget, type: string, fn: () => void) => { t.addEventListener(type, fn, { passive: true }); off.push(() => t.removeEventListener(type, fn)); };
  const reduce = win.matchMedia('(prefers-reduced-motion: reduce)');
  const nav = root.querySelector<HTMLElement>('.hdr');
  // Header menus: one open at a time, closed by a click elsewhere, Escape or choosing a link
  const drops = [...root.querySelectorAll<HTMLDetailsElement>('.v-nav-dropdown, .v-menu-wrap')];
  const closeAll = (keep?: Element) => drops.forEach((x) => { if (x !== keep) x.open = false; });
  drops.forEach((x) => {
    on(x, 'toggle', () => { if (x.open) closeAll(x); });
    x.querySelectorAll('a').forEach((a) => on(a, 'click', () => { x.open = false; }));
  });
  const outside = (e: Event) => { const path = e.composedPath(); drops.forEach((x) => { if (!path.includes(x)) x.open = false; }); };
  const onKey = (e: Event) => { if ((e as KeyboardEvent).key === 'Escape') closeAll(); };
  // Mega menus open on hover with a mouse (short delays so passing over does not flash them); a click keeps one open
  const fine = win.matchMedia('(hover: hover) and (pointer: fine)');
  root.querySelectorAll<HTMLDetailsElement>('.v-mega-menu').forEach((m) => {
    let timer = 0, byHover = false;
    on(m, 'pointerenter', () => { if (!fine.matches) return; win.clearTimeout(timer); timer = win.setTimeout(() => { if (!m.open) { m.open = true; byHover = true; } }, 90); });
    on(m, 'pointerleave', () => { if (!fine.matches) return; win.clearTimeout(timer); if (byHover) timer = win.setTimeout(() => { m.open = false; }, 180); });
    on(m, 'toggle', () => { if (!m.open) byHover = false; });
    const summary = m.querySelector('summary');
    const keep = (e: Event) => { if (byHover && m.open) { e.preventDefault(); byHover = false; } };
    summary?.addEventListener('click', keep);
    off.push(() => { summary?.removeEventListener('click', keep); win.clearTimeout(timer); });
  });
  if (drops.length) { win.document.addEventListener('click', outside); win.document.addEventListener('keydown', onKey); off.push(() => { win.document.removeEventListener('click', outside); win.document.removeEventListener('keydown', onKey); }); }
  const navHeight = () => nav?.getBoundingClientRect().height ?? 0;

  // Monthly / yearly prices
  root.querySelectorAll<HTMLButtonElement>('[data-billing]').forEach((b) => {
    const pick = () => {
      const period = b.dataset['billing'] === 'year' ? 'year' : 'month';
      root.querySelectorAll('[data-billing]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      root.querySelectorAll<HTMLElement>('.v-pc-amount, .v-pc-charge').forEach((x) => (x.textContent = x.dataset[period] ?? x.textContent));
    };
    b.addEventListener('click', pick);
    off.push(() => b.removeEventListener('click', pick));
  });

  const sales = root.querySelector<HTMLElement>('.v-sales');
  if (sales) {
    const buttons = sales.querySelectorAll<HTMLButtonElement>('[data-curve]');
    const line = sales.querySelector<SVGPathElement>('[data-line]');
    buttons.forEach((button) => on(button, 'click', () => {
      if (button.getAttribute('aria-pressed') === 'true') return;
      buttons.forEach((item) => item.setAttribute('aria-pressed', String(button === item)));
      const curve = button.dataset['curve']!;
      sales.querySelector('output')!.textContent = button.dataset['amount']!;
      sales.querySelector('[data-area]')?.setAttribute('d', curve + ' V80H0Z');
      line?.setAttribute('d', curve);
      if (!reduce.matches) line?.animate?.([{ strokeDasharray: '1', strokeDashoffset: '1' }, { strokeDasharray: '1', strokeDashoffset: '0' }], 400);
    }));
  }

  // Steps: pinned, each card slides away and the next comes forward
  const section = root.querySelector<HTMLElement>('[data-stack]');
  const pin = section?.querySelector<HTMLElement>('.v-stack-pin');
  if (section && pin) {
    const steps = [...section.querySelectorAll<HTMLElement>('.v-stack-step')];
    const counter = section.querySelector('.v-stack-current');
    const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
    const ease = (t: number) => t * t * (3 - 2 * t);
    let frame = 0, active = -1;
    const update = () => {
      frame = 0;
      if (!section.classList.contains('v-is-enhanced')) return;
      const travel = section.offsetHeight - pin.offsetHeight;
      const progress = clamp((navHeight() - section.getBoundingClientRect().top) / Math.max(1, travel), 0, 1);
      const p = progress * (steps.length - 1), index = Math.floor(p), t = ease(clamp((p - index - 0.12) / 0.76, 0, 1));
      const current = Math.min(steps.length - 1, index + (t >= 0.5 ? 1 : 0));
      steps.forEach((el, i) => {
        const card = el.querySelector<HTMLElement>('.v-stack-card');
        const exit = (card ? card.offsetTop + card.offsetHeight : 0) + 55;
        const dist = i - index - t;
        let y = 0, scale = 1, copy = 0, copyY = 0;
        if (i < index) y = -exit;
        else if (i === index && index < steps.length - 1) { y = -t * exit; copy = 1 - ease(clamp(t * 2, 0, 1)); copyY = -t * 18; }
        else if (i === index) copy = 1;
        else { y = dist * 21; scale = 1 - dist * 0.045; if (i === index + 1) { copy = ease(clamp((t - 0.45) / 0.55, 0, 1)); copyY = (1 - t) * 18; } }
        el.style.setProperty('--y', `${y}px`);
        el.style.setProperty('--scale', String(scale));
        el.style.setProperty('--copy', String(copy));
        el.style.setProperty('--copy-y', `${copyY}px`);
        el.style.setProperty('--z', String(steps.length - i + 1));
        if (active !== current) el.setAttribute('aria-hidden', i === current ? 'false' : 'true');
      });
      if (active !== current) { active = current; if (counter) counter.textContent = String(current + 1).padStart(2, '0'); }
      section.style.setProperty('--progress', String(progress));
    };
    const configure = () => {
      const h = navHeight(), view = Math.max(280, win.innerHeight - h);
      section.style.setProperty('--stack-nav', `${h}px`);
      section.style.setProperty('--stack-view', `${view}px`);
      section.style.setProperty('--stack-travel', `${view * (steps.length - 1) * 0.86}px`);
      section.classList.toggle('v-is-enhanced', !reduce.matches && view >= 400);
      if (!section.classList.contains('v-is-enhanced')) {
        steps.forEach((el) => { el.removeAttribute('aria-hidden'); el.removeAttribute('style'); el.style.setProperty('--i', String(steps.indexOf(el))); });
        active = -1;
        return;
      }
      update();
    };
    on(win, 'scroll', () => { if (!frame) frame = win.requestAnimationFrame(update); });
    on(win, 'resize', configure);
    reduce.addEventListener?.('change', configure);
    off.push(() => reduce.removeEventListener?.('change', configure));
    configure();
  }
  off.push(startReveal(root, win));
  return () => off.forEach((f) => f());
}

/** What comes in with the scroll on the black pages (the hero and the pinned steps have their own motion). */
export const REVEAL_SELECTOR = '.v-intro .v-eyebrow, .v-more-head, .v-paths>*, .v-help>div, .v-stats>div:first-child, .v-stat-list>article, .v-integration-heading, .v-integration-row, .v-compare>.v-eyebrow, .v-compare>h2, .v-table-scroll, .v-pricing>.v-eyebrow, .v-pricing>h2, .v-plan, .v-plan-note, .v-pricing-more, .v-pc-intro>*, .v-pc-section-title, .v-pc-caption, .v-sf-cta-copy>*, .v-sf-cta-action, .v-sf-column';

/** "01" → [1, '', '0'-padded to 2]; "24/7" → 24; "360°" → 360. Null when there is nothing to count up. */
export function countParts(text: string): { n: number; pad: number; rest: string } | null {
  const m = /^(\d+)(.*)$/s.exec(text.trim());
  return m && +m[1] > 0 ? { n: +m[1], pad: m[1].length, rest: m[2] } : null;
}

/**
 * Scroll motion added on top of finished pages (nothing is hidden without the script or with reduced motion):
 * blocks rise in with a short stagger, the intro sentence lights up word by word as it is read, the numbers count
 * up once. The storefront runs the same logic from landing.js.
 */
export function startReveal(root: Document | ShadowRoot, win: Window = window): () => void {
  if (win.matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in win)) return () => undefined;
  const off: (() => void)[] = [];
  const vh = () => win.innerHeight || 800;
  const ease = (t: number) => 1 - Math.pow(1 - t, 3);
  const clamp = (v: number) => Math.max(0, Math.min(1, v));
  // Rise in: only what is still below the fold, so nothing on screen blinks
  const items = [...root.querySelectorAll<HTMLElement>(REVEAL_SELECTOR)].filter((el) => el.getBoundingClientRect().top > vh() * 0.92);
  items.forEach((el) => (el.style.opacity = '0'));
  const io = new IntersectionObserver((entries) => {
    entries.filter((e) => e.isIntersecting).forEach((e, i) => {
      const el = e.target as HTMLElement;
      io.unobserve(el);
      el.style.opacity = '';
      el.animate?.([{ opacity: 0, transform: 'translateY(34px)', filter: 'blur(6px)' }, { opacity: 1, transform: 'none', filter: 'blur(0)' }],
        { duration: 900, delay: i * 90, easing: 'cubic-bezier(.2,.7,.2,1)', fill: 'backwards' });
    });
  }, { rootMargin: '0px 0px -8% 0px' });
  items.forEach((el) => io.observe(el));
  off.push(() => { io.disconnect(); items.forEach((el) => (el.style.opacity = '')); });
  // Numbers count up the first time they are seen
  const nums = new IntersectionObserver((entries) => entries.filter((e) => e.isIntersecting).forEach((e) => {
    const el = e.target as HTMLElement, parts = countParts(el.textContent ?? '');
    nums.unobserve(el);
    if (!parts) return;
    const start = win.performance.now(), dur = 1500;
    const tick = (now: number) => {
      const t = clamp((now - start) / dur);
      el.textContent = String(Math.round(parts.n * ease(t))).padStart(parts.pad, '0') + parts.rest;
      if (t < 1) win.requestAnimationFrame(tick);
    };
    win.requestAnimationFrame(tick);
  }), { threshold: 0.6 });
  root.querySelectorAll<HTMLElement>('.v-stat-list strong').forEach((el) => nums.observe(el));
  off.push(() => nums.disconnect());
  // The intro sentence: words light up as it scrolls through the screen
  const intro = root.querySelector<HTMLElement>('.v-intro h2');
  const words: HTMLElement[] = [];
  if (intro && intro.children.length === 0) {
    const text = intro.textContent ?? '';
    intro.textContent = '';
    text.split(/(\s+)/).forEach((w) => {
      if (!w.trim()) { intro.append(w); return; }
      const span = win.document.createElement('span');
      span.textContent = w;
      span.style.transition = 'opacity .35s';
      intro.append(span);
      words.push(span);
    });
    off.push(() => { intro.textContent = text; });
  }
  let frame = 0;
  const update = () => {
    frame = 0;
    if (intro && words.length) {
      const r = intro.getBoundingClientRect();
      const lit = Math.round(clamp((vh() * 0.8 - r.top) / (r.height + vh() * 0.3)) * words.length);
      words.forEach((w, i) => (w.style.opacity = i < lit ? '1' : '0.22'));
    }
  };
  const queue = () => { if (!frame) frame = win.requestAnimationFrame(update); };
  win.addEventListener('scroll', queue, { passive: true });
  win.addEventListener('resize', queue, { passive: true });
  off.push(() => { win.removeEventListener('scroll', queue); win.removeEventListener('resize', queue); if (frame) win.cancelAnimationFrame(frame); });
  update();
  return () => off.forEach((f) => f());
}
