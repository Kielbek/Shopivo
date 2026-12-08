/**
 * Sklepo's home page, shared by the storefront server (the platform's main domain) and the merchant panel (its "/").
 * Everything on it is real: plans and prices from the plan catalogue (`/api/v1/plans`), the templates of the template
 * packages (TEMPLATES — kept equal to templates/<name>/template.json by the storefront's tests), the integrations the
 * panel offers; calls to action lead to the panel's sign-up and sign-in. Styles: landing.css; images: assets/ (served
 * at /_sklepo/ by both apps).
 */
import { Inline, parseRichText } from '@shopivo/shared-models';
import { NAV_ICON_PATHS } from '../../shared-ui/src/lib/nav-icon-paths';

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
}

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

/** The photos floating around the hero, with the line shown on hover (images: assets/v15/). */
const HERO_PHOTOS: { file: string; w: number; h: number; alt: string; caption: string }[] = [
  { file: 'hero-moda', w: 1200, h: 800, alt: 'Właścicielka marki odzieżowej przygotowuje zamówienie', caption: 'Moda' },
  { file: 'hero-bizuteria', w: 1200, h: 800, alt: 'Pakowanie ręcznie wykonanej biżuterii', caption: 'Biżuteria' },
  { file: 'hero-obuwie', w: 712, h: 950, alt: 'Sneakersy w naturalnym świetle', caption: 'Obuwie' },
  { file: 'hero-rekodzielo', w: 1200, h: 800, alt: 'Praca w pracowni ceramicznej', caption: 'Rękodzieło' },
  { file: 'hero-streetwear', w: 1200, h: 675, alt: 'Sprzedawca odzieży w magazynie', caption: 'Streetwear' },
  { file: 'hero-perfumy', w: 950, h: 633, alt: 'Perfumy w szklanym flakonie na terakotowym tle', caption: 'Perfumy' },
  { file: 'hero-elektronika', w: 1200, h: 800, alt: 'Fotografowanie słuchawek do sklepu internetowego', caption: 'Elektronika' },
  { file: 'hero-beauty', w: 1200, h: 800, alt: 'Przygotowywanie kosmetyków do wysyłki', caption: 'Kosmetyki' },
  { file: 'hero-dom', w: 260, h: 225, alt: 'Roślina w ceramicznej doniczce we wnętrzu', caption: 'Dom i wnętrza' },
];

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
    [String(TEMPLATES.length), `${plural(TEMPLATES.length, 'szablon', 'szablony', 'szablonów')} sklepu z edytorem sekcji i kolorów — w każdym planie.`],
    ['35', 'branż z kategoriami na start i gotowymi wariantami produktów.'],
    ...(noFee ? [['0%', 'prowizji Sklepo od Twojej sprzedaży.'] as [string, string]] : []),
    ...(trial > 0 ? [[String(trial), `${plural(trial, 'dzień', 'dni', 'dni')} na wypróbowanie wszystkiego przed pierwszą płatnością.`] as [string, string]] : []),
  ];
  const rows = [0, 7, 14, 20].map((shift) => [...WALL_LOGOS.slice(shift), ...WALL_LOGOS.slice(0, shift)]);
  const tiles = (row: typeof WALL_LOGOS) => row.map((l) => `<span class="v-integration-tile" title="${esc(l.name)}"><img src="/_sklepo/brands/${l.file}" alt="" loading="lazy" decoding="async"></span>`).join('');
  const words = ['Sklep online', 'Szablony', 'Płatności', 'Wysyłka', 'Promocje', 'SEO', 'Zwroty', 'Wyniki sprzedaży'];
  return `<div class="v15" id="top">${siteHeader(d, 'home')}<div class="vx">
<main id="main">
<section class="v-hero" aria-labelledby="hero-title">${HERO_PHOTOS.map((p, i) => `<figure class="v-hero-photo v-photo-${i + 1} v-merchant-photo" style="--i:${i};--float:${[5, 8, 11, 14][i % 4]}px;--duration:${(6.5 + 1.1 * (i % 5)).toFixed(1)}s;--delay:${i * 80}ms;--drift-delay:-${(i * 0.71).toFixed(2)}s"><img src="/_sklepo/v15/${p.file}.webp" width="${p.w}" height="${p.h}" alt="${esc(p.alt)}" decoding="async"${i < 4 ? '' : ' loading="lazy"'}${i === 0 ? ' fetchpriority="high"' : ''}><figcaption>${esc(p.caption)}</figcaption></figure>`).join('')}
  <div class="v-hero-center"><h1 id="hero-title">Sprzedawaj.<br>Na własnych zasadach.</h1><p>Wszystko, czego potrzebujesz, aby stworzyć sklep online, sprzedawać i rozwijać swój biznes. W jednej platformie.</p>
  <form class="v-hero-email" action="${panel}/rejestracja" method="get"><label class="v-sr" for="hero-email">Adres e-mail</label><input autocomplete="email" id="hero-email" name="email" placeholder="Adres e-mail" required type="email" maxlength="320"><button class="v-cta" type="submit">${trial > 0 ? 'Wypróbuj za darmo' : 'Załóż sklep'}</button></form>
  ${trial > 0 ? `<p class="v-hero-note">${trial} ${plural(trial, 'dzień', 'dni', 'dni')} za darmo${noFee ? ' · bez prowizji od sprzedaży' : ''} · rezygnujesz, kiedy chcesz</p>` : ''}</div></section>

<section aria-label="Poznaj możliwości Sklepo" class="v-stack-section" id="funkcje" data-stack><div class="v-stack-pin"><div class="v-stack-stage">${STACK_STEPS.map((s, i) => `<article class="v-stack-step" style="--i:${i}"><div class="v-stack-left"><div class="v-stack-label">${String(i + 1).padStart(2, '0')} / ${n} &nbsp; · &nbsp; ${esc(s.label)}</div><h2>${s.title}</h2></div><div class="v-stack-card"><div class="v-stack-card-content"><img alt="${esc(s.alt)}" class="v-stack-art" decoding="async" draggable="false" loading="lazy" src="/_sklepo/v15/${s.image}.webp" width="627" height="627"></div></div><div class="v-stack-right"><p>${esc(s.text)}</p></div></article>`).join('')}</div>
  <div aria-hidden="true" class="v-stack-progress"><span class="v-stack-current">01</span><div class="v-stack-rail"><i></i></div><span>${n}</span></div></div></section>

<section class="v-intro v-wrap" id="platforma"><div class="v-eyebrow">Nowy standard e-commerce</div><h2>Budowanie biznesu nie musi być skomplikowane. Sklepo łączy sklep, płatności, zamówienia i wyniki sprzedaży. Ty skupiasz się na tym, co naprawdę ważne — swojej marce.</h2></section>

<section class="v-logos" aria-label="Co dostajesz w Sklepo"><p>Jeden ekosystem. Wiele możliwości.</p><ul class="v-sr">${words.map((w) => `<li>${esc(w)}</li>`).join('')}</ul>
  <div class="v-marquee" aria-hidden="true"><div class="v-track">${[...words, ...words].map((w) => `<span>${esc(w)} &nbsp; ✳</span>`).join('')}</div></div></section>

<section class="v-services v-wrap" id="szablony"><div class="v-section-top"><div class="v-eyebrow">Zbudowane dla Ciebie</div><h2>Od pierwszego produktu do kolejnego etapu wzrostu. Platforma, która rozwija się razem z Twoim biznesem.</h2></div>
  <div class="v-service-grid"><article><div class="v-service-art v-service-photo"><img src="/_sklepo/v15/sklep-urzadzenia.webp" width="1400" height="1120" alt="Sklep internetowy na laptopie i telefonie" loading="lazy" decoding="async"></div><h3>Twój sklep. Twoja marka.</h3><p>Wybierz jeden z ${TEMPLATES.length} ${plural(TEMPLATES.length, 'szablonu', 'szablonów', 'szablonów')} i dopasuj go w edytorze. Sklep dobrze wygląda na komputerze i telefonie.</p><a class="v-more" href="/szablony">Zobacz szablony ${ARROW}</a></article>
  <article><div class="v-service-art v-service-photo"><img src="/_sklepo/v15/panel-sprzedazy.webp" width="1000" height="797" alt="Panel sklepu: sprzedaż, zamówienia i klienci" loading="lazy" decoding="async"></div><h3>Cały biznes w jednym panelu.</h3><p>Zamówienia, klienci, magazyn, promocje i wyniki sprzedaży w jednym miejscu — także na telefonie.</p><a class="v-more" href="${panel}/rejestracja">Załóż sklep ${ARROW}</a></article></div></section>

<section class="v-stats v-wrap"><div><div class="v-eyebrow">Prościej z założenia</div><h2>Mniej narzędzi.<br>Więcej możliwości.</h2></div>
  <div class="v-stat-list">${stats.map(([k, t]) => `<article><strong>${esc(k)}</strong><p>${esc(t)}</p></article>`).join('')}</div></section>

<section class="v-integration-showcase v-wrap" id="integracje"><div class="v-integration-heading"><div class="v-eyebrow">Ekosystem Sklepo</div><h2>Połącz narzędzia,<br>których potrzebujesz.</h2><p>Płatności, kurierzy, marketplace'y, księgowość i marketing — podłączasz je w panelu, a dane dostępowe przechowujemy zaszyfrowane.</p></div>
  <ul class="v-sr">${WALL_LOGOS.map((l) => `<li>${esc(l.name)}</li>`).join('')}</ul>
  <div class="v-integration-wall" aria-hidden="true">${rows.map((row, i) => `<div class="v-integration-row v-integration-row-${i + 1}"><div class="v-integration-belt"><div class="v-integration-run">${tiles(row)}</div><div class="v-integration-run">${tiles(row)}</div></div></div>`).join('')}</div></section>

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

/** The footer of the black pages: a call to action and links to pages that exist (no socials, no legal pages yet). */
function blackFooter(d: LandingData, page: LandingPage): string {
  const panel = esc(d.panelUrl);
  const s = page === 'home' ? '' : '/';
  return `<footer class="v-site-footer"><div class="v-sf-inner">
  <div class="v-sf-cta"><div class="v-sf-cta-copy"><span class="v-sf-kicker"><span></span> Twój biznes zaczyna się tutaj</span><h2>Twórz. Sprzedawaj.<br>Rozwijaj się ze Sklepo.</h2><p>Otwórz własny sklep i zamień swój pomysł w biznes online.</p></div>
    <div class="v-sf-cta-action"><a class="v-cta" href="${panel}/rejestracja">${trialDays(d) > 0 ? 'Wypróbuj za darmo' : 'Załóż sklep'} ${ARROW}</a></div></div>
  <div class="v-sf-main">
    <div class="v-sf-identity">${brand(' v-sf-brand')}<p>Wszystko, czego potrzebujesz, aby prowadzić i rozwijać swój sklep internetowy. W jednym miejscu.</p></div>
    <nav class="v-sf-column" aria-label="Platforma"><h3>Platforma</h3><a href="${s}#platforma">Sklep internetowy</a><a href="/szablony">Szablony sklepu</a><a href="${s}#funkcje">Możliwości platformy</a><a href="${s}#integracje">Integracje</a><a href="/cennik">Cennik</a></nav>
    <nav class="v-sf-column" aria-label="Sprzedaż online"><h3>Sprzedaż online</h3><a href="${s}#funkcje">Produkty i zamówienia</a><a href="${s}#integracje">Płatności online</a><a href="${s}#integracje">Wysyłka i kurierzy</a><a href="/faq#marketing">Marketing i SEO</a><a href="/blog/jak-przeniesc-sklep-internetowy">Przeniesienie sklepu</a></nav>
    <nav class="v-sf-column" aria-label="Wiedza i pomoc"><h3>Wiedza i pomoc</h3><a href="/blog">Blog</a><a href="/faq">Centrum pomocy</a><a href="/kontakt">Kontakt</a></nav>
    <nav class="v-sf-column" aria-label="Konto"><h3>Sklepo</h3><a href="${panel}/rejestracja">Załóż sklep</a>${d.signedIn ? `<a href="${panel}/start">Twój panel</a>` : `<a href="${panel}/logowanie">Zaloguj się</a>`}</nav>
  </div>
  <div class="v-sf-bottom"><span>© ${new Date().getFullYear()} Sklepo</span><span>Polski · PL · PLN</span><a class="v-sf-top" href="#top">Wróć na górę <span aria-hidden="true">↑</span></a></div>
</div></footer>`;
}

// ---------------------------------------------------------------------------------------------- shared parts

/** The site's pages. On the home page section links stay "#…"; on the others they lead back to "/#…". */
export type LandingPage = 'home' | 'cennik' | 'kontakt' | 'szablony' | 'blog' | 'artykul' | 'faq';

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
};

function trialDays(d: LandingData): number {
  return d.plans?.plans.reduce((m, p) => Math.max(m, p.trialDays), 0) ?? 0;
}

/** No plan takes a share of sales (fees.transaction_bps = 0 everywhere) — only then the pages say so. */
function noFeeOf(d: LandingData): boolean {
  return !!d.plans?.plans.length && d.plans.plans.every((p) => Number(p.entitlements['fees.transaction_bps'] ?? 0) === 0);
}

const brand = (cls = '') => `<a class="brand${cls}" href="/" aria-label="Sklepo — strona główna"><span class="mark" aria-hidden="true"></span><span aria-hidden="true">sklepo<span class="dot">.</span></span></a>`;

type MenuItem = { icon: string; title: string; text: string; href: string };

/** Icons of the header menus: the same rounded Hugeicons glyphs as the merchant panel's navigation (filled outlines, 24×24). */
const menuIcon = (name: string) => (NAV_ICON_PATHS[name] ?? []).map((p) => `<path d="${p.d}"${p.r ? ` fill-rule="${p.r}" clip-rule="${p.r}"` : ''}/>`).join('');
const MENU_ICON = {
  spark: menuIcon('star'), book: menuIcon('help'), chat: menuIcon('mail'),
  store: menuIcon('store'), layout: menuIcon('pages'), edit: menuIcon('appearance'), grid: menuIcon('categories'),
  cart: menuIcon('orders'), box: menuIcon('products'), people: menuIcon('users'), card: menuIcon('payments'),
  bars: menuIcon('marketing'), tag: menuIcon('discount'), plug: menuIcon('integrations'), chart: menuIcon('analytics'),
};

function menuItem(i: MenuItem): string {
  return `<a class="m-item" href="${i.href}"><svg viewBox="0 0 24 24" aria-hidden="true">${i.icon}</svg><span><strong>${esc(i.title)}</strong><small>${esc(i.text)}</small></span></a>`;
}

/**
 * The header: "O nas" and "Produkty" open a large card under the gradient line (on hover or keyboard focus, no script
 * needed), "Cennik" is a plain link. Below 1024 px the same content sits in a full-height drawer with folding sections.
 * Every link leads to a page or a section that exists — no "about us" page, no custom domains yet (they are being prepared).
 */
function siteHeader(d: LandingData, page: LandingPage, readingBar = false): string {
  const panel = esc(d.panelUrl);
  const s = page === 'home' ? '' : '/';
  const cur = (...p: LandingPage[]) => (p.includes(page) ? ' aria-current="page"' : '');
  const about: MenuItem[] = [
    { icon: MENU_ICON.spark, title: 'Dlaczego sklepo.', text: 'Co dostajesz w jednym panelu', href: `${s}#platforma` },
    { icon: MENU_ICON.book, title: 'Blog i poradniki', text: 'Praktycznie o sprzedaży online', href: '/blog' },
    { icon: MENU_ICON.chat, title: 'Kontakt', text: 'Porozmawiaj z nami o swoim sklepie', href: '/kontakt' },
  ];
  const groups: { title: string; items: MenuItem[] }[] = [
    { title: 'Twój sklep', items: [
      { icon: MENU_ICON.store, title: 'Sklep internetowy', text: 'Koszyk, płatności i konto klienta', href: `${s}#platforma` },
      { icon: MENU_ICON.layout, title: 'Szablony', text: 'Nowoczesne i gotowe do sprzedaży', href: '/szablony' },
      { icon: MENU_ICON.edit, title: 'Kreator stron', text: 'Twórz i edytuj bez kodowania', href: `${s}#platforma` },
      { icon: MENU_ICON.grid, title: 'Branże', text: 'Szablony dla Twojej branży', href: '/szablony#katalog' },
    ] },
    { title: 'Sprzedaż i obsługa', items: [
      { icon: MENU_ICON.cart, title: 'Zamówienia', text: 'Sprzedaż i wysyłki w jednym miejscu', href: `${s}#funkcje` },
      { icon: MENU_ICON.box, title: 'Produkty i katalog', text: 'Warianty, zdjęcia i stany magazynu', href: `${s}#funkcje` },
      { icon: MENU_ICON.people, title: 'Klienci', text: 'Konta, opinie i newsletter', href: `${s}#funkcje` },
      { icon: MENU_ICON.card, title: 'Płatności', text: 'BLIK, karty i szybkie przelewy', href: `${s}#integracje` },
    ] },
    { title: 'Rozwój i marketing', items: [
      { icon: MENU_ICON.bars, title: 'Marketing i SEO', text: 'Daj się znaleźć w Google', href: '/faq#marketing' },
      { icon: MENU_ICON.tag, title: 'Rabaty i promocje', text: 'Promocje czasowe i kody rabatowe', href: `${s}#funkcje` },
      { icon: MENU_ICON.plug, title: 'Integracje', text: 'Połącz ulubione narzędzia', href: `${s}#integracje` },
      { icon: MENU_ICON.chart, title: 'Analityka', text: 'Przegląd sprzedaży w panelu', href: `${s}#funkcje` },
    ] },
  ];
  const photos = `<article class="m-photo m-start"><img src="/_sklepo/menu/start.webp" width="644" height="486" alt="" loading="lazy" decoding="async"><div class="m-copy"><p class="m-title">Rozpocznij<br>sprzedaż online</p><p>Załóż nowoczesny sklep<br>i rozwijaj swoją markę.</p><a class="btn" href="${panel}/rejestracja">Załóż sklep ${ARROW}</a></div></article>
<article class="m-photo m-move"><img src="/_sklepo/menu/migration.webp" width="623" height="486" alt="" loading="lazy" decoding="async"><div class="m-copy"><p class="m-title">Przenieś<br>swój sklep</p><p>Przejdź do sklepo.<br>krok po kroku.</p><a class="btn white" href="/blog/jak-przeniesc-sklep-internetowy">Zobacz, jak to zrobić ${ARROW}</a></div></article>`;
  const promos = `<a class="m-promo" href="${s}#funkcje"><img src="/_sklepo/menu/panel.webp" width="564" height="242" alt="" loading="lazy" decoding="async"><span class="m-copy"><strong>Poznaj wszystkie<br>możliwości sklepo.</strong><small>Zobacz, co zrobisz<br>w jednym panelu.</small><span class="m-go" aria-hidden="true">→</span></span></a>
<a class="m-promo" href="${s}#integracje"><img src="/_sklepo/menu/integrations.webp" width="564" height="241" alt="" loading="lazy" decoding="async"><span class="m-copy"><strong>Integracje, które<br>dają więcej</strong><small>Płatności, kurierzy, Allegro<br>i księgowość w panelu.</small><span class="m-go" aria-hidden="true">→</span></span></a>`;
  const chev = '<i class="chev" aria-hidden="true"></i>';
  const account = d.signedIn
    ? `<a class="btn" href="${panel}/start">Przejdź do panelu ${ARROW}</a>`
    : `<a class="login" href="${panel}/logowanie">Zaloguj się</a><a class="btn" href="${panel}/rejestracja">Załóż sklep ${ARROW}</a>`;
  return `<a class="skip" href="#main">Przejdź do treści</a>
<header class="nav hdr"><div class="navin">${brand()}
  <nav class="navlinks" aria-label="Menu główne">
    <div class="navdrop"><button type="button" class="navlink" aria-haspopup="true" aria-controls="mega-onas">O nas ${chev}</button>
      <div class="mega" id="mega-onas"><div class="mega-in about"><section class="m-intro"><p class="m-h">Poznaj sklepo.</p><p class="m-lead">Zobacz, jak pomagamy sprzedawać online.</p>${about.map(menuItem).join('')}</section>${photos}</div></div></div>
    <div class="navdrop"><button type="button" class="navlink" aria-haspopup="true" aria-controls="mega-produkty">Produkty ${chev}</button>
      <div class="mega" id="mega-produkty"><div class="mega-in products">${groups.map((g) => `<section><p class="m-h">${g.title}</p>${g.items.map(menuItem).join('')}</section>`).join('')}<aside class="m-side">${promos}</aside></div></div></div>
    <a class="navlink" href="/cennik"${cur('cennik')}>Cennik</a>
  </nav>
  <div class="navcta">${account}</div>
  <details class="menu"><summary aria-label="Menu"><span class="burger" aria-hidden="true"></span></summary>
    <div class="drawer">
      <details class="acc"><summary>O nas ${chev}</summary><div class="acc-in"><div class="m-items">${about.map(menuItem).join('')}</div><div class="m-cards">${photos}</div></div></details>
      <details class="acc"><summary>Produkty ${chev}</summary><div class="acc-in">${groups.map((g) => `<p class="m-h">${g.title}</p><div class="m-items">${g.items.map(menuItem).join('')}</div>`).join('')}<div class="m-cards">${promos}</div></div></details>
      <a class="dlink" href="/cennik"${cur('cennik')}>Cennik</a><a class="dlink" href="/szablony"${cur('szablony')}>Szablony</a><a class="dlink" href="/blog"${cur('blog', 'artykul')}>Blog</a><a class="dlink" href="/kontakt"${cur('kontakt')}>Kontakt</a>
      <div class="dcta">${d.signedIn ? account : `<a class="btn out" href="${panel}/logowanie">Zaloguj się</a><a class="btn" href="${panel}/rejestracja">Załóż sklep ${ARROW}</a>`}</div>
    </div></details>
</div>${readingBar ? '<div class="read-bar" aria-hidden="true"><span data-read-bar></span></div>' : ''}</header>`;
}

function siteFooter(d: LandingData, page: LandingPage): string {
  const panel = esc(d.panelUrl);
  const s = page === 'home' ? '' : '/';
  return `<footer><div class="wrap">
  <div class="foottop"><div><h2>Twój biznes. Twoje możliwości.</h2><p>Stwórz własny sklep i rozwijaj sprzedaż online.</p></div>
    <a class="btn white" href="${panel}/rejestracja">Załóż sklep ${ARROW}</a></div>
  <div class="footgrid"><div class="footintro">${brand(' light')}<p>Platforma e-commerce dla przedsiębiorców i marek, które chcą sprzedawać na własnych zasadach.</p></div>
  <nav aria-label="Platforma"><h3>Platforma</h3><a href="${s}#platforma">Kreator sklepów</a><a href="${s}#funkcje">Funkcjonalności</a><a href="/szablony">Szablony sklepów</a><a href="/faq#marketing">SEO i marketing</a><a href="${s}#integracje">Integracje</a><a href="/cennik">Cennik</a></nav>
  <nav aria-label="Branże"><h3>Branże</h3>${TEMPLATE_FILTERS.map((f) => `<a href="/szablony?branza=${f.code}#katalog">${esc(f.label)}</a>`).join('')}</nav>
  <nav aria-label="Pomoc"><h3>Pomoc</h3><a href="/faq#start">Jak zacząć</a><a href="/faq">Najczęstsze pytania</a><a href="/blog">Blog</a><a href="/kontakt">Kontakt</a></nav>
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
  return `<div class="v15" id="top">${siteHeader(d, 'cennik')}<div class="vx">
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
    <article>${ICONS.grid}<h3>Możliwości platformy</h3><p>Edytor wyglądu, sprzedaż, SEO i integracje w jednym panelu.</p><a href="/#funkcje">Poznaj funkcje <span aria-hidden="true">↗</span></a></article>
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

// ---------------------------------------------------------------------------------------------- black pages: motion

/**
 * The black pages' motion and the pricing switch: the hero photos drift with the scroll, the four steps stack over each
 * other while the section is pinned, and "Miesięcznie / Rocznie" swaps the prices. Without it everything stays static and
 * readable (monthly prices, steps one under another). The storefront runs the same logic from landing.js.
 */
export function startMotion(root: Document | ShadowRoot, win: Window = window): () => void {
  const off: (() => void)[] = [];
  const on = (t: EventTarget, type: string, fn: () => void) => { t.addEventListener(type, fn, { passive: true }); off.push(() => t.removeEventListener(type, fn)); };
  const reduce = win.matchMedia('(prefers-reduced-motion: reduce)');
  const nav = root.querySelector<HTMLElement>('.hdr');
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

  // Hero: photos drift at three speeds while the hero is on screen
  const hero = root.querySelector<HTMLElement>('.v-hero');
  if (hero && !reduce.matches) {
    const photos = [...hero.querySelectorAll<HTMLElement>('.v-hero-photo')];
    let frame = 0, visible = true;
    const update = () => {
      frame = 0;
      if (!visible) return;
      const scroll = Math.min(win.scrollY, hero.offsetHeight);
      photos.forEach((el, i) => el.style.setProperty('--shift', `${scroll * ((i % 3) - 1) * 0.045}px`));
    };
    const queue = () => { if (!frame && visible) frame = win.requestAnimationFrame(update); };
    on(win, 'scroll', queue);
    on(win, 'resize', queue);
    if ('IntersectionObserver' in win) {
      const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; hero.classList.toggle('v-motion-paused', !visible); if (visible) queue(); });
      io.observe(hero);
      off.push(() => io.disconnect());
    }
    queue();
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
  return () => off.forEach((f) => f());
}
