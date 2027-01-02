import { audiences, type Audience } from './audiences';
export { audiences, type Audience } from './audiences';
/**
 * Sklepoo's home page, shared by the storefront server (the platform's main domain) and the merchant panel (its "/").
 * The offer uses real data: plans and prices from the plan catalogue (`/api/v1/plans`), the templates of the template
 * packages (TEMPLATES — kept equal to templates/<name>/template.json by the storefront's tests), the integrations the
 * panel offers; calls to action lead to the panel's sign-up and sign-in. Styles: landing.css; images: assets/ (served
 * at /_sklepo/ by both apps).
 */
import { Store01Icon, PaintBoardIcon, PackageIcon, DeliveryTruck01Icon, Megaphone01Icon, SecurityCheckIcon, CreditCardIcon, Search01Icon, Clock01Icon, ArrowRight02Icon, Link01Icon, ArrowDown01Icon, ArrowUp01Icon,
  Facebook01Icon, InstagramIcon, NewTwitterIcon, Linkedin01Icon, WhatsappIcon, Mail01Icon, Share08Icon, UserGroupIcon, Globe02Icon, Plug01Icon, Analytics01Icon, Shield01Icon } from '@hugeicons/core-free-icons';
import { capabilities, type Capability } from './capabilities';
export { capabilities, type Capability } from './capabilities';
import { providerScreens } from './provider-screens';
import { helpArticles, helpImageSizes } from './help';
import { type Guide, guideImageHeights, serviceGuide } from './service-guides';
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
  { code: 'lunea', name: 'LUNEA — bielizna', description: 'Jasny katalog z bocznym menu i galerią zdjęć.' },
  { code: 'maison', name: 'MAISON — moda klasyczna', description: 'Jasna sesja studyjna, klasyczna typografia i kolekcja z menu kategorii.' },
  { code: 'verra', name: 'VERRA — moda sportowa', description: 'Panoramiczna kampania, jasna nawigacja i przewijana kolekcja.' },
  { code: 'rytm', name: 'RYTM — odżywki sportowe', description: 'Sportowy baner, ciemne tło i limonkowe akcenty.' },
  { code: 'babel', name: 'Bąbel — napoje owocowe', description: 'Słoneczny baner, owocowe kolory i kolekcja smaków.' },
  { code: 'fala', name: 'Fala Coffee — palarnia kawy', description: 'Kremowe fale, fotografia na całą szerokość i sklep z kawą oraz akcesoriami.' },
  { code: 'volto', name: 'Volto — elektronika', description: 'Sklep z elektroniką, wyszukiwarka, kategorie, czytelne karty produktów, responsywny proces zakupu.' },
  { code: 'automoto', name: 'AutoMoto — części i akcesoria', description: 'Klasyczny sklep motoryzacyjny, wyszukiwarka, kategorie, czytelne karty produktów, responsywny proces zakupu.' },
  { code: 'bawiloo', name: 'Bawiloo', description: 'Radosny, jasny sklep z zabawkami: złoty nagłówek, kategorie ze zdjęciami bez tła, slider promocji i ilustrowane korzyści.' },
  { code: 'districtstudio', name: 'DISTRICT / 02 — Grid edition', description: 'Katalog fotograficzny streetwear. Centralne menu, siatka 4/3/2, edytowalna kampania i minimalistyczny koszyk.' },
  { code: 'lullora', name: 'Lullora', description: 'Jasny sklep dla rodziców i maluszków: zieleń i mięta, rodzinny baner, katalog z filtrem kategorii na stronie głównej, osobne widoki sklepu.' },
  { code: 'nordivo', name: 'Nordivo', description: 'Jasny sklep meblowy: zdjęcie aranżacji z cenami produktów, karuzela nowości, katalog z filtrem kategorii, slider zestawów i redakcyjny newsletter.' },
  { code: 'velmira', name: 'Velmira', description: 'Spokojny, premium sklep z kosmetykami: szałwiowa zieleń, duży slider, karuzela produktów z zakładkami, rytuały krok po kroku i FAQ.' },
];

export const LANDING_TITLE = 'Sklepoo — platforma e-commerce dla Twojej marki';
export const LANDING_DESCRIPTION = 'Załóż sklep internetowy w Sklepoo: gotowe szablony z edytorem wyglądu, produkty i magazyn, zamówienia, zwroty, promocje, SEO oraz polskie płatności i kurierzy w jednym panelu.';

const faq = (noFee: boolean): [string, string][] => [
  ['Ile kosztuje sklep w Sklepoo?', `Koszt sklepu zależy od wybranego planu i okresu rozliczeniowego. Ceny w cenniku są netto, VAT doliczamy przy płatności.${noFee ? ' Sklepoo nie pobiera prowizji od Twojej sprzedaży.' : ''} Operator płatności, którego podłączysz, rozlicza swoje opłaty bezpośrednio z Tobą.`],
  ['Czy mogę najpierw wypróbować?', 'Tak. Każdy plan zaczyna się okresem próbnym — zakładasz konto, tworzysz sklep i sprawdzasz wszystko przed pierwszą płatnością.'],
  ['Czy potrzebuję programisty?', 'Nie. Wybierasz szablon, a w edytorze wyglądu zmieniasz sekcje, teksty, zdjęcia i kolory, widząc od razu podgląd na komputerze i telefonie. Zmiany publikujesz jednym przyciskiem.'],
  ['Jakie płatności i wysyłki mogę podłączyć?', 'Płatności online przez Przelewy24, PayU, Tpay lub Stripe, a do tego przelew tradycyjny i pobranie. Wysyłki przez InPost, Furgonetkę lub Apaczkę — z etykietami generowanymi z zamówienia.'],
  ['Czy sklep jest gotowy pod polskie przepisy?', 'W panelu wygenerujesz wzory regulaminu i polityki prywatności z danymi Twojej firmy (do sprawdzenia i dostosowania), a sklep pokazuje najniższą cenę z 30 dni przed obniżką, obsługuje zwroty i reklamacje.'],
  ['Czy mogę mieć własną domenę?', 'Każdy sklep od razu działa pod adresem w domenie Sklepoo. Jeśli Twój plan obejmuje własne domeny i funkcja jest włączona na platformie, otwórz Ustawienia → Domeny. [Zobacz instrukcję podłączenia domeny](/pomoc/plany/domena).'],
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
  const saving = m && y && m.currency === y.currency ? m.amountMinor * 12 - y.amountMinor : 0;
  const note = saving > 0 && m ? `<span class="annual-saving">Oszczędzasz ${esc(money(saving, m.currency))} rocznie</span>` : '';
  return `<div class="v-pc-charge" data-month="${esc(m ? month : year)}" data-year="${esc(year)}">${esc(m ? month : year)}</div>${note}`;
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

/** The plan's AI descriptions as a card line; none when the plan has no AI. */
function aiItem(p: PlanView): string[] {
  const raw = p.entitlements['ai.monthly_credits'];
  if (raw === undefined || raw === '0') return [];
  const n = Number(raw);
  return [n < 0 ? 'Opisy produktów z AI bez limitu' : `${count(n)} ${plural(n, 'opis', 'opisy', 'opisów')} produktów z AI miesięcznie`];
}

/** Plan cards of the pricing page. */
function planCards(data: PlansResponse, panelUrl: string): string {
  const featured = featuredOf(data);
  return `<section class="v-pc-wrap v-pc-plans" aria-label="Plany Sklepoo">${data.plans.map((p, i) => `<article class="v-pc-plan${i === featured ? ' v-pc-featured' : ''}">
  <div class="v-pc-plan-top"><h2>${esc(p.name)}</h2>${i === featured ? '<span class="v-pc-recommend">Polecany</span>' : ''}</div>
  ${p.description ? `<p>${esc(p.description)}</p>` : ''}
  <div class="v-pc-price" aria-live="polite">${switchingPrice(p, 'v-pc-unit')}</div>${chargeNote(data, p)}
  <a class="v-cta v-pc-select ${i === featured ? 'v-pc-primary' : 'v-pc-secondary'}" href="${esc(panelUrl)}/rejestracja">${esc(signupLabel(p))}</a>
  <ul>${[...planItems(data, p).slice(0, 4), ...aiItem(p)].map((t) => `<li><span class="v-pc-tick" aria-hidden="true">✓</span>${esc(t)}</li>`).join('')}</ul>
</article>`).join('')}</section>`;
}

/** Not in the generic feature list: premium themes have nothing behind them yet; AI credits get their own row. */
const NOT_COMPARED = new Set(['themes.premium', 'ai.monthly_credits']);
/** Shown in their own rows of the "Ceny i limity" group. */
const LIMIT_KEYS = new Set(['products.max', 'staff.max', 'storage.max_mb', 'orders.monthly.fair_use', 'storefront.requests.monthly.fair_use', 'fees.transaction_bps']);
const FEATURE_HINTS: Record<string, string> = {
  'domains.custom': 'Każdy sklep działa pod adresem w domenie Sklepoo. Podłączenie własnej domeny przygotowujemy.',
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
      { label: 'Prowizja Sklepoo od sprzedaży', hint: 'Opłaty operatora płatności rozliczasz bezpośrednio z nim.', cell: (p) => { const bps = Number(p.entitlements['fees.transaction_bps'] ?? 0);
        return bps === 0 ? 'Bez prowizji' : `${count(bps / 100)}%`; } },
      { label: label('products.max', 'Produkty'), hint: 'Aby dodać więcej produktów, wybierz wyższy plan.', cell: (p) => limitCell(p.entitlements['products.max'], count) },
      { label: label('staff.max', 'Osoby w zespole'), cell: (p) => limitCell(p.entitlements['staff.max'], count) },
      { label: 'Miejsce na zdjęcia i pliki', cell: (p) => limitCell(p.entitlements['storage.max_mb'], (n) => (n >= 1024 ? `${count(Math.round(n / 1024))} GB` : `${count(n)} MB`)) },
      { label: 'Opisy produktów z AI miesięcznie', hint: 'AI pisze szkic opisu tylko z cech, które podasz. Tekst sprawdzasz i poprawiasz przed zapisaniem.',
        cell: (p) => { const v = p.entitlements['ai.monthly_credits']; return v === '0' ? false : limitCell(v, count); } },
      { label: label('orders.monthly.fair_use', 'Zamówienia miesięcznie'), hint: 'Limit orientacyjny. Po jego przekroczeniu sklep nadal działa.',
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
      feature('Adres sklepu w domenie Sklepoo'),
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
  const sections = groups.filter(([, rows]) => rows.length).map(([title, rows]) => ({
    title,
    rows: rows.map((row) => {
      const values = plans.map(row.cell);
      return { ...row, values, same: values.every((v) => v === values[0]) };
    }),
  }));
  const canFilter = sections.some((g) => g.rows.some((r) => !r.same));
  return `${canFilter ? '<label class="difference-switch"><input type="checkbox" checked> Tylko różnice</label>' : ''}
  <div class="v-pc-table-box" style="--plan-count:${plans.length}"><table class="v-pc-table"><caption class="v-sr">Porównanie planów Sklepoo</caption>
  <colgroup><col class="v-pc-label-col">${plans.map(() => '<col>').join('')}</colgroup>
  <thead><tr><th scope="col"><div class="v-pc-th-label">Funkcje i limity</div><small>Ceny netto</small></th>${plans.map((p, i) => `<th scope="col"${cls(i)}><div class="v-pc-th-name">${esc(p.name)}</div><div class="v-pc-th-price">${switchingPrice(p, 'v-pc-unit')}</div><a class="v-cta v-pc-select ${i === featured ? 'v-pc-primary' : 'v-pc-secondary'}" href="${esc(panelUrl)}/rejestracja" aria-label="Wybierz plan ${esc(p.name)}">Wybierz</a></th>`).join('')}</tr></thead>
  ${sections.map(({ title, rows }) => `<tbody${rows.every((r) => r.same) ? ' class="same"' : ''}><tr class="v-pc-group"><th colspan="${plans.length + 1}" scope="colgroup">${esc(title)}</th></tr>
  ${rows.map((r) => `<tr${r.same ? ' class="same"' : ''}><th scope="row">${esc(r.label)}${r.hint ? `<small>${esc(r.hint)}</small>` : ''}</th>${r.values.map((value, i) => `<td${cls(i)}>${cellHtml(value)}</td>`).join('')}</tr>`).join('')}</tbody>`).join('')}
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

export const WALL_LOGOS: { name: string; icon: string }[] = [
  { name: 'DHL', icon: 'dhl' }, { name: 'Instagram', icon: 'instagram' }, { name: 'PayU', icon: 'payu' }, { name: 'Google Pay', icon: 'google-pay' },
  { name: 'DPD', icon: 'dpd' }, { name: 'BaseLinker', icon: 'baselinker' }, { name: 'Apple Pay', icon: 'apple-pay' }, { name: 'Facebook', icon: 'facebook' },
  { name: 'Tpay', icon: 'tpay' }, { name: 'Przelewy24', icon: 'przelewy24' }, { name: 'BLIK', icon: 'blik' }, { name: 'Furgonetka', icon: 'furgonetka' },
  { name: 'UPS', icon: 'ups' }, { name: 'Allegro', icon: 'allegro' }, { name: 'Stripe', icon: 'stripe' }, { name: 'InPost', icon: 'inpost' },
  { name: 'Ceneo', icon: 'ceneo' }, { name: 'FedEx', icon: 'fedex' }, { name: 'Fakturownia', icon: 'fakturownia' }, { name: 'ORLEN Paczka', icon: 'orlen-paczka' },
  { name: 'Apaczka', icon: 'apaczka' }, { name: 'Visa', icon: 'visa' }, { name: 'GLS', icon: 'gls' }, { name: 'Google Zakupy', icon: 'google-merchant' },
  { name: 'Mastercard', icon: 'mastercard' }, { name: 'Poczta Polska', icon: 'poczta-polska' },
];

const HOME_ARROW = '<svg class="home-arrow" width="1em" height="1em" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 19 19 5M6 5h13v13" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg>';

export function landingBody(d: LandingData): string {
  const panel = esc(d.panelUrl);
  const trial = trialDays(d);
  const plans = d.plans?.plans.length ? d.plans : null;
  const offers = plans?.plans.slice(0, 3) ?? [];
  const noFee = noFeeOf(d);
  return `<div class="v15" id="top">${blackHeader(d, 'home')}
<main class="studio" id="main">
<section class="hero" id="platforma"><img class="studio-cover" alt="" fetchpriority="high" src="/_sklepo/studio/hero.webp" width="1672" height="941"><h1>Twoja marka.<br>Twój własny sklep.</h1><p>Stwórz sklep internetowy i zarządzaj sprzedażą od pierwszego zamówienia po wysyłkę.</p><div class="actions"><a class="pill" href="${panel}/rejestracja">${trial ? 'Zacznij za darmo' : 'Załóż sklep'}</a><a class="pill outline" href="#funkcje">Poznaj Sklepoo ↓</a></div></section>
<section class="block night">
<section class="vx studio-logos" aria-labelledby="brands-title"><p class="v-sr" id="brands-title">Marki, które sprzedają ze Sklepoo</p><ul class="v-sr">${CUSTOMER_BRANDS.map((b) => `<li>${esc(b.name)}</li>`).join('')}</ul>
  <div class="v-marquee" aria-hidden="true"><div class="v-track v-brand-track">${[...CUSTOMER_BRANDS, ...CUSTOMER_BRANDS].map((b) => `<img src="/_sklepo/klienci/${b.id}.svg" width="${Math.round(b.w * 0.34)}" height="${Math.round(b.h * 0.34)}" style="height:${Math.round(b.h * 0.34)}px" alt="" loading="lazy" decoding="async">`).join('')}</div></div></section>
<div class="spread" id="funkcje"><h2>Od pierwszego kliknięcia<br>do odbioru paczki</h2><p>Ty wybierasz wygląd sklepu, a klienci decydują, jak zapłacić i gdzie odebrać zakupy.</p></div>
<div class="trio">
<article><img loading="lazy" width="1536" height="1024" src="/_sklepo/studio/Pulpa.webp" alt="Witryna marki PULPA"><h3>Witryna po Twojemu</h3><p>Wybierz szablon i ułóż stronę z gotowych sekcji. Dodaj własne zdjęcia i kolory.</p><a href="/szablony">Zobacz szablony →</a></article>
<article><img loading="lazy" width="1536" height="1024" src="/_sklepo/studio/Rytm.webp" alt="Zakupy w sklepie Rytm na telefonie"><h3>Zakupy na telefonie</h3><p>Pokaż dostępne rozmiary, kolory i ceny. Klient wybierze wariant prosto na karcie produktu.</p><a href="#rozwoj">Zobacz, jak zacząć →</a></article>
<article><img loading="lazy" width="1536" height="1024" src="/_sklepo/studio/Mori.webp" alt="Wybór dostawy w sklepie Mori"><h3>Dostawa do wyboru</h3><p>Udostępnij odbiór w automacie lub kuriera. Przygotuj etykietę w panelu zamówień.</p><a href="#integracje">Poznaj integracje →</a></article>
</div></section>
<section class="block light" id="rozwoj"><div class="spread"><h2>Co chcesz<br>sprzedawać?</h2><p>Ile kosztuje sprzedaż rękodzieła? Jak pokazać rozmiary ubrań? Wybierz temat i wypróbuj sklep na przykładzie.</p></div>
${audienceCards()}
<div class="links"><a href="${panel}/rejestracja"><h3>Zakładam sklep <span class="arrow">→</span></h3><p>Zacznij od gotowego szablonu i dodaj swój pierwszy produkt.</p></a><a href="#cennik"><h3>Rozwijam sprzedaż <span class="arrow">→</span></h3><p>Sprawdź, ile produktów i kont zespołu obejmuje plan.</p></a><a href="/kontakt?temat=MIGRATION#formularz"><h3>Przenoszę sklep <span class="arrow">→</span></h3><p>Ustal z zespołem, jak przenieść ofertę z innej platformy.</p></a></div></section>
<section class="block connect" id="integracje"><div><h2>Połącz sklep<br>z usługami, które znasz</h2><p>Przyjmuj płatności przez BLIK, nadawaj paczki z InPost i wystawiaj faktury w Fakturowni. Wszystko z jednego panelu.</p><a class="pill outline" href="#wsparcie">Jak podłączyć usługi? ↓</a>
  <details class="services"><summary>Lista integracji</summary><ul>${WALL_LOGOS.map(l => `<li>${esc(l.name)}</li>`).join('')}</ul></details></div><div class="map" aria-hidden="true"><i class="mark" aria-hidden="true"></i>${['inpost', 'blik', 'payu', 'stripe', 'dpd', 'fakturownia'].map(icon =>
    `<img src="/_sklepo/integrations/${icon}.webp" width="160" height="160" alt="" loading="lazy">`).join('')}</div></section>
<section class="block light prices${offers.length > 1 ? ' multiple' : ''}" id="cennik"><div><h2>Ile kosztuje <br>własny sklep?</h2><p>${trial ? `Wypróbuj Sklepoo przez ${trial} ${plural(trial, 'dzień', 'dni', 'dni')}. ` : ''}Wybierz plan dopasowany do liczby produktów i wielkości zespołu.</p>
  <a class="inline" href="/cennik#porownanie">Porównaj plany →</a></div>
  ${plans ? `<div><div class="offers">${offers.map((p, index) => {
    const monthly = priceOf(p, 'MONTH');
    const price = monthly ?? priceOf(p, 'YEAR');
    return `<article class="sheet${index === featuredOf(plans) ? ' featured' : ''}">
      <h3>${esc(p.name)}</h3>
      ${price ? `<div class="v-plan-price"><span class="big">${money(price.monthlyAmountMinor, price.currency)}</span> <small>/ mies.</small></div>` : ''}
      ${!monthly && price ? '<small>Przy płatności rocznej</small>' : ''}
      <ul>${planItems(plans, p).slice(0, 4).map(t => `<li>${esc(t)}</li>`).join('')}</ul>
      <a href="${panel}/rejestracja" class="pill blue">${esc(signupLabel(p))}</a>
    </article>`;
  }).join('')}</div><small class="tax">Ceny netto, + ${count(plans.vatRateBps / 100)}% VAT${noFee ? ' · bez prowizji od sprzedaży' : ''}</small></div>`
    : '<p>Aktualne plany i ceny zobaczysz w <a class="inline" href="/cennik">cenniku</a>.</p>'}
</section>
<section class="block light help" id="wsparcie"><div><div><h2>Masz pytania?</h2><a class="inline" href="/faq">Zobacz wszystkie pytania →</a></div>
<div><details><summary>Jak podłączyć płatności i dostawę?</summary><p>Wybierz operatora płatności (Przelewy24, PayU, Tpay lub Stripe) i przewoźnika. Wprowadź dane od dostawców, a potem wykonaj zamówienie testowe.</p></details>
<details><summary>Czy muszę znać się na programowaniu?</summary><p>Nie. W edytorze wybierzesz szablon, ułożysz sekcje i wstawisz własne materiały bez pisania kodu.</p></details>
<details><summary>Czy mogę korzystać z własnej domeny?</summary><p>Tak, jeśli Twój plan obsługuje własną domenę. Dostępność tej funkcji sprawdzisz w porównaniu planów.</p></details>
<details><summary>Jak przenieść istniejący sklep?</summary><p>Wybierz migrację w formularzu kontaktowym i opisz, z jakiej platformy korzystasz oraz ile produktów chcesz przenieść.</p></details></div></div></section>
<section class="block final"><h2>Otwórz swój sklep</h2>
  <form class="v-hero-email" action="${panel}/rejestracja" method="get">
    <input autocomplete="email" name="email" aria-label="Adres e-mail" placeholder="Adres e-mail" type="email" required maxlength="320">
    <button type="submit">${trial ? 'Zacznij za darmo' : 'Załóż sklep'} →</button>
  </form></section>
</main>
<div class="vx studio-footer">${blackFooter(d, 'home')}</div></div>`;
}

/**
 * The black pages' header, as in the "sklepo v18" design: two menus ("Sklep internetowy", "Możliwości"), templates,
 * blog, pricing and contact, then sign-in and the free trial. Below 1200 px a "Menu" button opens a full-screen list.
 */
function audienceCards(): string {
  return `<div class="niche-cards">${audiences.map(a => `<a href="${a.path}">
    <img src="/_sklepo/niche/${a.photo}.webp" width="760" height="504" alt="" loading="lazy">
    <span>${esc(a.label)} ${roundedIcon(ArrowRight02Icon)}</span>
  </a>`).join('')}</div>`;
}

function blackHeader(d: LandingData, page: LandingPage | '404', readingBar = false): string {
  const panel = esc(d.panelUrl);
  const s = page === 'home' ? '' : '/';
  const mobileTopics = (shop: boolean) => capabilities.filter(c => ['zacznij-sprzedawac','przenies-sklep'].includes(c.slug) === shop)
    .map(c => `<a href="/funkcje/${c.slug}">${esc(c.label)}</a>`).join('');
  const cur = (...p: LandingPage[]) => (page !== '404' && p.includes(page) ? ' aria-current="page"' : '');
  const cta = trialDays(d) > 0 ? 'Wypróbuj za darmo' : 'Załóż sklep';
  const account = d.signedIn
    ? `<a class="v-nav-cta" href="${panel}/start">Twój panel</a>`
    : `<a class="v-login-link" href="${panel}/logowanie">Zaloguj się</a><a class="v-nav-cta" href="${panel}/rejestracja">${cta}</a>`;
  return `<a class="skip" href="#main">Przejdź do treści</a>
<header class="hdr v-site-nav"><div class="v-nav-inner">${brand(' v-brand')}
  <nav class="v-desktop-nav v-nav-left" aria-label="Menu główne">
    <details class="v-nav-dropdown v-mega-menu"><summary>Sklep internetowy</summary>${megaShop()}</details>
    <details class="v-nav-dropdown v-mega-menu"><summary>Możliwości</summary>${megaFeatures(d)}</details>
    <a href="/szablony"${cur('szablony')}>Szablony sklepu</a></nav>
  <nav class="v-desktop-nav v-nav-right" aria-label="Wiedza i kontakt"><a href="/blog"${cur('blog', 'artykul')}>Blog</a><a href="/cennik"${cur('cennik')}>Cennik</a><a href="/kontakt"${cur('kontakt')}>Kontakt</a></nav>
  <div class="v-nav-actions">${account}</div>
  <details class="v-menu-wrap"><summary class="v-menu-toggle">Menu</summary><div class="v-menu">
    <details class="v-menu-group"><summary>Sklep internetowy</summary><a href="${s}#platforma">O platformie</a>${mobileTopics(true)}<a href="/szablony">Szablony sklepu</a><a href="${panel}/rejestracja">Załóż sklep</a></details>
    <details class="v-menu-group"><summary>Możliwości</summary><a href="/funkcje">Funkcje platformy</a>${mobileTopics(false)}<a href="/integracje">Płatności i integracje</a><a href="/pomoc">Centrum pomocy</a></details>
    <a href="/szablony"${cur('szablony')}>Szablony</a><a href="/blog"${cur('blog', 'artykul')}>Blog</a><a href="/cennik"${cur('cennik')}>Cennik</a><a href="/kontakt"${cur('kontakt')}>Kontakt</a>
    ${d.signedIn ? `<a class="v-cta" href="${panel}/start">Twój panel</a>` : `<a class="v-cta" href="${panel}/rejestracja">${cta}</a><a class="v-login-link v-mobile-login" href="${panel}/logowanie">Zaloguj się</a>`}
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
function megaShop(): string {
  const story = (href: string, img: string, alt: string, title: string, text: string) =>
    `<a class="v-mega-story" href="${href}"><span class="v-mega-img"><img src="/_sklepo/mega/${img}.webp" width="640" height="640" alt="${alt}" loading="lazy" decoding="async"></span><strong>${title} <span aria-hidden="true">↗</span></strong><span>${text}</span></a>`;
  const feature = (href: string, img: string, title: string, text: string) =>
    `<a class="v-mega-feature" href="${href}"><span class="v-mega-img"><img src="/_sklepo/mega/${img}.webp" width="640" height="336" alt="" loading="lazy" decoding="async"></span><strong>${title}</strong><span>${text}</span></a>`;
  return `<div class="v-mega"><div class="v-mega-in"><div class="v-mega-stories">
    ${story('/funkcje/zacznij-sprzedawac', 'zacznij', 'Kolorowa torba płócienna w fotografii produktowej', 'Zacznij sprzedawać', 'Stwórz swój pierwszy sklep i rozwijaj własną markę.')}
    ${story('/funkcje/przenies-sklep', 'przenies', 'Dwoje sprzedawców śmiejących się za ladą', 'Przenieś swój biznes', 'Zaplanuj import produktów i przeniesienie domeny.')}
    ${story('/szablony', 'szablony', 'Trzy sklepy w różnych szablonach', 'Twój sklep. Twój styl.', 'Zainspiruj się wyglądem sklepu na każdym urządzeniu.')}</div>
    <div class="v-mega-aside"><h3>W jednej platformie</h3>${feature('/funkcje/operatorzy-platnosci', 'platnosci', 'Płatności online', 'Poznaj metody płatności dla Twojego sklepu.')}${feature('/funkcje/zamowienia-i-produkty', 'produkty', 'Prezentacja produktów', 'Pokaż asortyment w atrakcyjny sposób.')}</div>
  </div></div>`;
}

/** "Możliwości" in the header: what the platform does (only things that exist), recent changes and the next steps. */
function megaFeatures(d: LandingData): string {
  const panel = esc(d.panelUrl);
  const f = '/funkcje', i = '/integracje';
  const groups: [string, [string, string, string][]][][] = [
    [['Utwórz swój sklep', [['window', 'Kreator sklepu', '/funkcje/kreator-sklepu'], ['grid', 'Szablony sklepu', '/szablony'], ['page', 'Strony i blog sklepu', '/funkcje/strony-i-blog'], ['user', 'Konta klientów', '/funkcje/konta-klientow']]],
      ['Zarządzaj sprzedażą', [['box', 'Zamówienia i produkty', '/funkcje/zamowienia-i-produkty'], ['truck', 'Wysyłka i logistyka', '/funkcje/wysylka-i-logistyka'], ['invoice', 'Faktury', '/funkcje/faktury']]]],
    [['Sprzedawaj online', [['cart', 'Funkcje platformy', f], ['phone', 'Sprzedaż mobilna', '/funkcje/sprzedaz-mobilna'], ['link', 'Integracje', i]]],
      ['Płatności', [['card', 'Koszyk i płatności', '/funkcje/koszyk-i-platnosci'], ['card', 'Operatorzy płatności', '/funkcje/operatorzy-platnosci']]]],
    [['Marketing i analityka', [['chart', 'Wyniki sprzedaży', '/funkcje/wyniki-sprzedazy'], ['mail', 'Newsletter', '/funkcje/newsletter'], ['tag', 'Rabaty i promocje', '/funkcje/rabaty-i-promocje']]],
      ['Dowiedz się więcej', [['grid', 'Porównaj pakiety', '/cennik#porownanie'], ['help', 'Centrum pomocy', '/pomoc']]]],
  ];
  const n = TEMPLATES.length;
  return `<div class="v-mega"><div class="v-mega-in"><div class="v-mega-columns">${groups.map((col) => `<div>${col.map(([title, links]) => `<div class="v-mega-group"><h3>${title}</h3>${links.map(([icon, label, href]) => `<a href="${href}"><svg viewBox="0 0 24 24" aria-hidden="true">${MEGA_ICONS[icon]}</svg>${label}</a>`).join('')}</div>`).join('')}</div>`).join('')}</div>
    <div class="v-mega-aside v-mega-news"><h3>Najnowsze aktualizacje</h3><a class="v-mega-banner" href="/szablony"><span class="v-mega-badge">Nowość</span><strong>${n} ${plural(n, 'szablon', 'szablony', 'szablonów')} z podglądem na żywo</strong><img src="/_sklepo/mega/nowosci.webp" width="654" height="332" alt="" loading="lazy" decoding="async"></a>
      <ul><li><a href="/funkcje/rabaty-i-promocje">Kody rabatowe i promocje czasowe</a></li><li><a href="${i}#katalogi">Feedy produktów do Google, Ceneo i Meta</a></li><li><a href="${i}">Integracje z BaseLinker i Fakturownią</a></li></ul></div></div>
    <div class="v-mega-bottom"><h3>Rozwijaj swój biznes</h3><a href="${i}">Integracje<small>Połącz potrzebne narzędzia</small></a><a href="/cennik">Cennik<small>Znajdź odpowiedni pakiet</small></a><a href="${panel}/rejestracja">${trialDays(d) > 0 ? 'Wypróbuj za darmo' : 'Załóż sklep'}<small>Zacznij tworzyć swój sklep</small></a></div></div>`;
}

/** The footer of the black pages: a call to action, links to pages that exist and the platform's legal documents (no socials). */
function blackFooter(d: LandingData, page: LandingPage | '404'): string {
  const panel = esc(d.panelUrl);
  const s = page === 'home' ? '' : '/';
  return `<footer class="v-site-footer"><div class="v-sf-inner">
  ${page === 'integracje' || page === 'funkcje' || page === 'home' || page === 'szablony' || page === 'kontakt' || page === 'cennik' || page === 'pomoc' || page === 'faq' || page === 'blog' || page === 'artykul' ? '' : `<div class="v-sf-cta"><div class="v-sf-cta-copy"><span class="v-sf-kicker"><span></span> Twój biznes zaczyna się tutaj</span><h2>Twórz. Sprzedawaj.<br>Rozwijaj się ze Sklepoo.</h2><p>Otwórz własny sklep i zamień swój pomysł w biznes online.</p></div>
    <div class="v-sf-cta-action"><a class="v-cta" href="${panel}/rejestracja">${trialDays(d) > 0 ? 'Wypróbuj za darmo' : 'Załóż sklep'} ${ARROW}</a></div></div>`}
  <div class="v-sf-main">
    <div class="v-sf-identity">${brand(' v-sf-brand')}<p>Wszystko, czego potrzebujesz, aby prowadzić i rozwijać swój sklep internetowy. W jednym miejscu.</p></div>
    <nav class="v-sf-column" aria-label="Platforma"><h3>Platforma</h3><a href="${s}#platforma">Sklep internetowy</a><a href="/szablony">Szablony sklepu</a><a href="/funkcje">Możliwości platformy</a>${audiences.map(a => `<a href="${a.path}">${esc(a.label)}</a>`).join('')}<a href="/integracje">Integracje</a><a href="/cennik">Cennik</a></nav>
    <nav class="v-sf-column" aria-label="Sprzedaż online"><h3>Sprzedaż online</h3><a href="/funkcje#produkty">Zarządzanie produktami</a><a href="/funkcje#zamowienia">Obsługa zamówień</a><a href="/integracje#platnosci">Płatności online</a><a href="/integracje#dostawa">Dostawa i logistyka</a><a href="/funkcje#wyniki">Analityka sprzedaży</a></nav>
    <nav class="v-sf-column" aria-label="Wiedza i pomoc"><h3>Wiedza i pomoc</h3><a href="/blog">Blog</a><a href="/pomoc">Centrum pomocy</a><a href="/kontakt">Kontakt</a><a href="/faq#start">Najczęstsze pytania</a></nav>
    <nav class="v-sf-column" aria-label="Konto"><h3>Sklepoo</h3>${d.signedIn ? `<a href="${panel}/start">Twój panel</a>` : `<a href="${panel}/logowanie">Zaloguj się</a>`}<a href="${panel}/rejestracja">Załóż sklep ${page === 'home' ? HOME_ARROW : ARROW}</a></nav>
  </div>
  <div class="v-sf-bottom"><span>© ${new Date().getFullYear()} Sklepoo. Wszelkie prawa zastrzeżone.</span><nav class="v-sf-legal" aria-label="Dokumenty prawne">${LEGAL_DOCS.map((l) => `<a href="/${l.slug}"${l.slug === page ? ' aria-current="page"' : ''}>${esc(l.title)}</a>`).join('')}</nav><a class="v-sf-top" href="#top">Wróć na górę <span aria-hidden="true">↑</span></a></div>
</div></footer>`;
}

// ---------------------------------------------------------------------------------------------- shared parts

/** The site's pages. On the home page section links stay "#…"; on the others they lead back to "/#…". */
export type LandingPage = 'home' | 'cennik' | 'kontakt' | 'szablony' | 'blog' | 'artykul' | 'pomoc' | 'faq' | 'funkcje' | 'integracje' | LegalSlug;

/** Title and description of each sub-page (the home page has LANDING_TITLE / LANDING_DESCRIPTION). */
export const PAGE_META: Record<Exclude<LandingPage, 'home' | 'artykul'>, { title: string; description: string }> = {
  integracje: { title: 'Integracje i usługi dla sklepu internetowego | Sklepoo', description: 'Sprawdź, jak połączyć sklep z operatorami płatności, kurierami, marketplace’ami i programem do faktur.' },
  funkcje: { title: 'Funkcje sklepu internetowego | Sklepoo', description: 'Poznaj edytor sklepu, warianty produktów, obsługę zamówień, płatności, wysyłki i narzędzia marketingowe Sklepoo.' },
  szablony: { title: 'Szablony sklepów internetowych | Sklepoo',
    description: 'Szablony sklepów Sklepoo: gotowe układy dla różnych branż z edytorem wyglądu, kolorami i podglądem na telefonie. Dostępne w każdym planie.' },
  blog: { title: 'Blog e-commerce — poradniki o sprzedaży online | Sklepoo',
    description: 'Praktyczne poradniki o zakładaniu sklepu internetowego, marketingu, SEO i prowadzeniu sprzedaży online.' },
  cennik: { title: 'Cennik — plany sklepu internetowego | Sklepoo',
    description: 'Plany Sklepoo: ceny miesięczne i roczne, limity produktów i zespołu oraz szczegółowe porównanie funkcji każdego planu.' },
  pomoc: { title: 'Centrum pomocy | Sklepoo', description: 'Znajdź instrukcje obsługi sklepu, konfiguracji integracji i odpowiedzi na pytania o Sklepoo.' },
  faq: { title: 'Najczęściej zadawane pytania — centrum pomocy | Sklepoo',
    description: 'Odpowiedzi na pytania o Sklepoo: zakładanie sklepu, szablony, produkty, płatności, wysyłki, marketing, SEO, przepisy i plany.' },
  kontakt: { title: 'Kontakt — porozmawiajmy o Twoim sklepie | Sklepoo',
    description: 'Napisz do zespołu Sklepoo: pytania o ofertę i plany, pomoc techniczna oraz przeniesienie sklepu z innej platformy.' },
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

const brand = (cls = '') => `<a class="brand${cls}" href="/" aria-label="Sklepoo — strona główna"><span class="mark" aria-hidden="true"></span><span aria-hidden="true">sklepoo<span class="dot">.</span></span></a>`;




// ---------------------------------------------------------------------------------------------- /cennik

/** Questions about money only (the home page has the full list). */
function pricingFaq(d: LandingData): [string, string][] {
  const noFee = noFeeOf(d), trial = trialDays(d);
  const mixedTrials = d.plans?.plans.some((p) => p.trialDays !== trial);
  const yearCheaper = !!d.plans?.plans.length && d.plans.plans.every((p) => {
    const m = p.prices.find((x) => x.interval === 'MONTH'), y = p.prices.find((x) => x.interval === 'YEAR');
    return !!m && !!y && y.monthlyAmountMinor < m.monthlyAmountMinor;
  });
  const out: [string, string][] = [
  faq(noFee)[0],
  ['Jak działa okres próbny?', mixedTrials ? 'Długość okresu próbnego zależy od planu. Sprawdź ją w porównaniu planów.' : trial > 0
    ? `Nowy sklep przez ${trial} ${plural(trial, 'dzień', 'dni', 'dni')} działa bez opłat. Przed końcem okresu próbnego wybierasz plan i płacisz za niego w panelu sklepu.`
    : 'Plan wybierasz i opłacasz w panelu sklepu po założeniu konta.'],
  ['Czy mogę zmienić plan później?', 'Tak, w panelu sklepu. Wyższy plan działa od razu — dopłacasz różnicę, a niewykorzystana część obecnego okresu jest zaliczana. Niższy plan zaczyna obowiązywać od końca opłaconego okresu.'],
  ];
  if (yearCheaper) out.push(['Czy płatność roczna się opłaca?', 'Tak — w płatności rocznej każdy miesiąc kosztuje mniej. Ile oszczędzasz w każdym planie, pokazuje tabela porównania.']);
  return out;
}

/** Show the same three offers as the home page and keep the full catalogue in the comparison. */
export function pricingBody(d: LandingData): string {
  const data = d.plans?.plans.length ? d.plans : null;
  const offers = data && { ...data, plans: data.plans.slice(0, 3) };
  const trial = offers?.plans[0].trialDays ?? 0;
  const commonTrial = trial > 0 && offers?.plans.every((p) => p.trialDays === trial);
  const intro = commonTrial ? `Wypróbuj Sklepoo przez ${trial} ${plural(trial, 'dzień', 'dni', 'dni')} za darmo.` : 'Dopasuj plan do liczby produktów i wielkości zespołu.';
  return `<div class="v15" id="top">${blackHeader(d, 'cennik')}<div class="vx">
<main id="main" class="v-pc-main tariffs">
<header class="v-pc-intro"><h1>Wybierz plan dla sklepu</h1>
  ${data ? `<p>${intro}${noFeeOf(d) ? ' Bez prowizji od sprzedaży.' : ''}</p>
  ${billingSwitch(data)}` : ''}</header>
${offers && data ? `${planCards(offers, d.panelUrl)}
<div class="v-pc-wrap v-pc-trust"><a href="#porownanie">Porównaj plany ${roundedIcon(ArrowDown01Icon)}</a></div>
<section class="v-pc-wrap v-pc-comparison" id="porownanie"><div class="v-pc-section-title"><h2>Porównanie planów</h2></div>
  ${compare(data, d.panelUrl)}
  <p class="v-pc-caption v-pc-table-note">Ceny netto, VAT doliczamy przy płatności. Opłaty operatorów płatności i kurierów rozliczasz bezpośrednio z nimi.</p></section>`
    : `<p id="porownanie" class="v-pc-wrap v-pc-empty">Cennik jest chwilowo niedostępny. <a href="/cennik">Spróbuj ponownie</a> lub <a href="/kontakt?temat=OFFER#formularz">zapytaj o ceny</a>.</p>`}
<section class="v-pc-wrap v-pc-faq" id="pytania"><div class="v-pc-section-title"><h2>Masz pytania?</h2><p><a href="/faq#plany">Więcej o rozliczeniach →</a></p></div>
  <div class="v-pc-faq-list">${pricingFaq(d).map(([q, a]) => `<details><summary>${esc(q)}<span aria-hidden="true">+</span></summary><p>${esc(a)}</p></details>`).join('')}</div></section>
<section class="v-pc-wrap plan-advice"><div><h2>Który plan wybrać?</h2><p>Napisz, ile produktów sprzedajesz i ile osób obsługuje sklep. Pomożemy Ci dobrać plan.</p><a class="v-cta" href="/kontakt?temat=OFFER#formularz">Zapytaj o ofertę ${roundedIcon(ArrowRight02Icon)}</a></div>
<img loading="lazy" src="/_sklepo/studio/pricing.webp" alt="" width="1080" height="720"></section>
</main>
${blackFooter(d, 'cennik')}</div></div>`;
}

// ---------------------------------------------------------------------------------------------- /faq

// The same rounded outlines as the merchant sidebar. Hugeicons paths are filled, not stroked.
function roundedIcon(glyph: typeof Store01Icon): string {
  const paths = glyph.map(([, p]) => `<path d="${p['d']}"${p['fillRule'] === 'evenodd' ? ' fill-rule="evenodd"' : ''}/>`).join('');
  return `<svg viewBox="0 0 24 24" aria-hidden="true">${paths}</svg>`;
}

export interface FaqGroup { id: string; title: string; intro: string; icon: string; items: [string, string][]; }

/**
 * The help centre: every answer describes what the platform really does today (panel, storefront and integrations).
 * Answers are our own text; "[label](/path)" becomes a link. Plan facts (trial, fees, yearly price) come from the plans.
 */
export function faqGroups(d: LandingData): FaqGroup[] {
  const noFee = noFeeOf(d), trial = trialDays(d), money = pricingFaq(d);
  return [
    { id: 'start', title: 'Zakładanie sklepu', intro: 'Konto, pierwszy sklep i okres próbny.', icon: roundedIcon(Store01Icon), items: [
      ['Jak założyć sklep w Sklepoo?', 'Zakładasz konto i potwierdzasz adres e-mail. Potem podajesz nazwę sklepu, adres w internecie i branżę — na jej podstawie dostajesz startowe kategorie i podpowiedzi wariantów. Wybierasz szablon, dodajesz produkty, podłączasz płatności i wysyłki, a na koniec publikujesz sklep.'],
      ['Ile trwa uruchomienie sklepu?', 'Sam sklep skonfigurujesz w kilka godzin. Najwięcej czasu zajmują zwykle zdjęcia i opisy produktów oraz weryfikacja u operatora płatności, która trwa od jednego do kilku dni roboczych. Kolejne kroki opisujemy w poradniku [Jak założyć sklep internetowy?](/blog/jak-zalozyc-sklep-internetowy).'],
      money[1],
      ['Czy potrzebuję programisty?', 'Nie. Szablon wybierasz z galerii, a w edytorze wyglądu zmieniasz sekcje, teksty, zdjęcia i kolory, widząc od razu podgląd na komputerze i telefonie. Produkty, zamówienia i ustawienia obsługujesz w panelu bez kodu.'],
      ['Czy muszę mieć firmę, żeby sprzedawać?', 'Sklepoo nie wymaga firmy do założenia konta, ale sprzedaż to działalność, która ma swoje zasady. Możesz prowadzić jednoosobową działalność, spółkę albo — w małej skali — działalność nierejestrowaną. Operatorzy płatności mają własne wymagania co do danych sprzedawcy. Więcej w poradniku [Sklep internetowy bez działalności gospodarczej](/blog/sklep-internetowy-bez-dzialalnosci).'],
      ['Czy mogę prowadzić kilka sklepów na jednym koncie?', 'Tak. Na jednym koncie możesz założyć kilka sklepów i przełączać się między nimi w panelu. Każdy sklep ma własne produkty, zamówienia, wygląd i plan.'],
      ['Mam sklep na innej platformie. Czy mogę go przenieść?', 'Tak. Klientów zaimportujesz z pliku CSV, a stare adresy stron przekierujesz na nowe przekierowaniami 301, żeby nie stracić ruchu z Google. Przy większym sklepie [napisz do nas](/kontakt?temat=MIGRATION#formularz) — podpowiemy, od czego zacząć. Plan przeprowadzki opisujemy w poradniku [Jak przenieść sklep internetowy?](/blog/jak-przeniesc-sklep-internetowy).'],
    ] },
    { id: 'wyglad', title: 'Wygląd i szablony', intro: 'Szablony, edytor wyglądu i strony sklepu.', icon: roundedIcon(PaintBoardIcon), items: [
      ['Ile szablonów mogę wybrać?', `W galerii jest ${d.templates.length} ${plural(d.templates.length, 'szablon', 'szablony', 'szablonów')} dla różnych branż, dostępnych w każdym planie. Każdy obejrzysz na żywo jako działający sklep demonstracyjny — zobacz [katalog szablonów](/szablony).`],
      ['Co zmienię w edytorze wyglądu?', 'Kolejność i zawartość sekcji strony głównej i podstron, teksty, zdjęcia, przyciski, nagłówek z logo i menu, stopkę oraz paletę kolorów całego szablonu — a w razie potrzeby kolory każdej sekcji osobno. Zmiany widzisz w podglądzie na komputerze i telefonie, a klienci zobaczą je dopiero po publikacji.'],
      ['Czy mogę później zmienić szablon?', 'Tak, w panelu w sekcji Wygląd. Produkty, kategorie, strony, wpisy na blogu, klienci i zamówienia nie zależą od szablonu, więc zostają bez zmian. Wygląd nowego szablonu dopasowujesz w edytorze.'],
      ['Czy sklep dobrze działa na telefonie?', 'Tak. Szablony są zaprojektowane z myślą o telefonach, a edytor ma osobny podgląd mobilny, w którym sprawdzisz każdą zmianę przed publikacją.'],
      ['Czy mogę dodać własne strony i blog?', 'Tak. W sekcji Treści tworzysz strony informacyjne (na przykład O nas, Dostawa, FAQ sklepu) i wpisy na blogu sklepu w edytorze z podglądem, a w edytorze menu decydujesz, co pokazuje się w nawigacji i stopce.'],
      ['Czy mogę używać własnego logo i zdjęć?', 'Tak. Logo, zdjęcia sekcji, kategorii i produktów wgrywasz w panelu. Zdjęcia produktów przeciągasz prosto do edytora, a kolejność ustawiasz, przesuwając je myszką. Ze zdjęć usuwamy dane EXIF, na przykład lokalizację z telefonu.'],
    ] },
    { id: 'produkty', title: 'Produkty i magazyn', intro: 'Katalog, warianty, stany i premiery.', icon: roundedIcon(PackageIcon), items: [
      ['Ile produktów mogę dodać?', 'To zależy od planu — limity każdego planu znajdziesz w [cenniku](/cennik). Gdy sklep urośnie, zmienisz plan w panelu bez przenoszenia danych.'],
      ['Jak działają warianty?', 'Produkt może mieć warianty, na przykład rozmiar i kolor. Gotowe zestawy wartości dobieramy do branży sklepu, a każdy wariant ma osobny stan magazynowy, więc klient nie kupi rozmiaru, którego już nie ma.'],
      ['Czy mogę sprzedawać produkty, których nie mam w magazynie?', 'Tak. Przy wariancie możesz włączyć sprzedaż, gdy brak towaru w magazynie — przydaje się przy produkcji na zamówienie i przedsprzedaży. Domyślnie sklep nie sprzeda więcej, niż masz na stanie.'],
      ['Czy mogę zapowiedzieć premierę produktu?', 'Tak. Produkt możesz ustawić jako premierę (drop) z datą — sklep pokaże zapowiedź z licznikiem, a sprzedaż ruszy w wybranym momencie.'],
      ['Jak uporządkować produkty w kategorie?', 'Kategorie tworzysz jako drzewo z podkategoriami, z własnym opisem, zdjęciem i ustawieniami SEO. Przy zakładaniu sklepu dostajesz startowe kategorie dopasowane do branży, które możesz zmienić.'],
      ['Czy mogę wyeksportować produkty?', 'Tak, listę produktów pobierzesz z panelu jako plik CSV. Klientów możesz zarówno eksportować, jak i importować z pliku CSV.'],
      ['Jak pilnować stanów przy sprzedaży w kilku miejscach?', 'Sprzedaż na Allegro przez integrację zmniejsza stan w sklepie, a BaseLinker synchronizuje produkty, stany i zamówienia z innymi marketplace’ami. Dzięki temu jeden towar nie zostanie sprzedany dwa razy.'],
    ] },
    { id: 'zamowienia', title: 'Płatności, wysyłka i zamówienia', intro: 'Jak klienci płacą, jak wysyłasz paczki.', icon: roundedIcon(DeliveryTruck01Icon), items: [
      ['Jakie płatności mogę podłączyć?', 'Płatności online przez Przelewy24, PayU, Tpay lub Stripe — BLIK, szybkie przelewy, karty, a u części operatorów także Google Pay, Apple Pay i raty. Do tego przelew tradycyjny i płatność przy odbiorze. Umowę zawierasz bezpośrednio z wybranym operatorem.'],
      ['Kiedy dostaję pieniądze za zamówienia?', 'Płatności online trafiają do operatora płatności, z którym masz umowę, i to on wypłaca je na Twoje konto według swoich zasad. Sklepoo nie przechowuje pieniędzy Twoich klientów.'],
      ['Jakich kurierów mogę używać?', 'InPost bezpośrednio — z wyborem paczkomatu na mapie w koszyku — oraz Furgonetkę i Apaczkę, które dają dostęp do wielu przewoźników z jednego konta (między innymi DPD, DHL, GLS, UPS, FedEx, Poczta Polska, ORLEN Paczka). Etykiety generujesz z zamówienia, a klient dostaje numer do śledzenia.'],
      ['Czy klient musi zakładać konto, żeby kupić?', 'Nie. Klient może złożyć zamówienie bez konta, podając tylko dane do wysyłki. Jeśli chce, zakłada konto w sklepie — także jednym kliknięciem przez Google — i widzi historię zamówień, adresy, ulubione produkty i swoje zwroty.'],
      ['Jak obsługuję zwroty?', 'Klient zgłasza zwrot na swoim koncie w sklepie, a Ty widzisz zgłoszenia w panelu w sekcji Zwroty i prowadzisz je do końca. Sklep informuje o prawie do odstąpienia od umowy w ciągu 14 dni.'],
      ['Czy mogę dodać zamówienie ręcznie?', 'Tak. Zamówienie złożone telefonicznie albo w wiadomości wprowadzisz w panelu — trafi na tę samą listę, z tymi samymi statusami i wysyłką.'],
      ['Jak wystawiam faktury?', 'Przez integrację z Fakturownią — faktura VAT do zamówienia powstaje sama po opłaceniu albo jednym kliknięciem w panelu.'],
    ] },
    { id: 'marketing', title: 'Marketing i SEO', intro: 'Promocje, newsletter, Google i marketplace’y.', icon: roundedIcon(Megaphone01Icon), items: [
      ['Jak przygotować promocję?', 'W sekcji Promocje ustawiasz obniżkę na wybrane produkty lub kategorie z datą początku i końca. Sklep sam pokazuje cenę promocyjną, najniższą cenę z 30 dni przed obniżką, baner kampanii i licznik do końca promocji w stylu Twojego szablonu.'],
      ['Czy mogę tworzyć kody rabatowe?', 'Tak — procentowe, kwotowe albo na darmową dostawę, z datami ważności, minimalną wartością koszyka i limitem użyć. Klient wpisuje kod w koszyku.'],
      ['Jak działa newsletter?', 'Klienci zapisują się w sklepie i potwierdzają zapis linkiem w e-mailu (double opt-in), więc masz dowód zgody. Listę subskrybentów eksportujesz z panelu do wybranego narzędzia do wysyłki.'],
      ['Jak Sklepoo pomaga w SEO?', 'Każdy produkt, kategoria i strona ma własny adres, tytuł i opis SEO z podglądem wyniku w Google i podpowiedziami. Sklep ma mapę strony i plik robots.txt, a w panelu ustawisz przekierowania 301. Wiedzę o pozycjonowaniu zebraliśmy w poradniku [SEO sklepu internetowego](/blog/seo-sklepu-internetowego).'],
      ['Czy mogę pokazywać produkty w Google Zakupach i na Ceneo?', 'Tak. Sklep udostępnia pliki produktowe dla Google Merchant Center (zakładka Zakupy i reklamy produktowe), Ceneo oraz katalog dla Facebooka i Instagrama.'],
      ['Czy mogę sprzedawać na Allegro?', 'Tak. Po połączeniu konta Allegro wystawiasz produkty jednym przyciskiem, a sprzedaż na Allegro zmniejsza stan w sklepie. Inne marketplace’y, takie jak Amazon, eBay czy Erli, obsłużysz przez BaseLinker.'],
      ['Czy klienci mogą wystawiać opinie?', 'Tak. Opinie trafiają do panelu, gdzie je publikujesz albo odrzucasz. Pamiętaj, żeby nie ukrywać opinii tylko dlatego, że są krytyczne — klienci i przepisy oczekują rzetelności.'],
    ] },
    { id: 'prawo', title: 'Przepisy i bezpieczeństwo', intro: 'Regulamin, RODO, Omnibus i ochrona konta.', icon: roundedIcon(SecurityCheckIcon), items: [
      ['Czy dostanę regulamin i politykę prywatności?', 'W panelu wygenerujesz wzory regulaminu sklepu (z informacją o prawie odstąpienia od umowy), polityki prywatności oraz stron Zwroty i reklamacje i Dostawa i płatności — z danymi Twojej firmy. To punkt wyjścia: sprawdź je i dostosuj do swojej działalności, a przy produktach regulowanych najlepiej daj je do przejrzenia prawnikowi.'],
      ['Czy sklep spełnia wymagania dyrektywy Omnibus?', 'Przy każdej obniżce sklep sam pokazuje najniższą cenę z 30 dni przed obniżką — liczoną z historii cen, a nie wpisywaną ręcznie.'],
      ['Kto odpowiada za dane klientów mojego sklepu?', 'Ty jesteś administratorem danych swoich klientów, a Sklepoo przetwarza je w Twoim imieniu, żeby sklep mógł działać. Dane każdego sklepu są oddzielone od innych sklepów na poziomie bazy danych. Pytania o powierzenie przetwarzania danych [wyślij nam](/kontakt?temat=OTHER#formularz).'],
      ['Jak zabezpieczyć konto w panelu?', 'Włącz logowanie dwuetapowe z aplikacją uwierzytelniającą — przy logowaniu poza hasłem podasz 6-cyfrowy kod. Dostaniesz też kody zapasowe na wypadek utraty telefonu.'],
      ['Czy mogę dać dostęp pracownikom?', 'Tak. W sekcji Zespół zapraszasz osoby i nadajesz im rolę: administrator, menedżer, menedżer produktów, obsługa zamówień albo obsługa klienta. Każda rola widzi tylko to, czego potrzebuje. Liczba osób w zespole zależy od planu.'],
      ['Czy widzę, kto co zmienił w sklepie?', 'Tak. Dziennik zdarzeń pokazuje, kto i kiedy zmienił ustawienia, produkty czy zamówienia, razem z adresem IP.'],
    ] },
    { id: 'plany', title: 'Plany i rozliczenia', intro: 'Cennik, zmiana planu i domena.', icon: roundedIcon(CreditCardIcon), items: [
      money[0],
      ...money.slice(2),
      ['Czy Sklepoo pobiera prowizję od sprzedaży?', noFee ? 'Nie. Płacisz tylko abonament planu. Opłaty za płatności online pobiera operator płatności, z którym masz umowę, według swojego cennika.' : 'Wysokość opłat od sprzedaży w każdym planie znajdziesz w szczegółowym porównaniu w [cenniku](/cennik). Opłaty za płatności online pobiera dodatkowo operator płatności według swojego cennika.'],
      ['Czy mogę mieć własną domenę?', 'Każdy sklep od razu działa pod adresem w domenie Sklepoo. Jeśli Twój plan obejmuje własne domeny i funkcja jest włączona na platformie, otwórz Ustawienia → Domeny. [Zobacz instrukcję podłączenia domeny](/pomoc/plany/domena).'],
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

/** The help centre: a search, categories on the side and every question grouped by topic. */
export function faqBody(d: LandingData): string {
  const groups = faqGroups(d);
  const total = groups.reduce((n, g) => n + g.items.length, 0);
  const searchIcon = roundedIcon(Search01Icon);
  return `<div class="v15" id="top">${blackHeader(d, 'faq')}<div class="vx">
<main id="main" class="v-faq-main support">
  <header class="support-banner"><div class="v-fq-wrap">
    <div><nav aria-label="Okruszki"><a href="/">Strona główna</a> <span aria-hidden="true">/</span> <a href="/pomoc">Centrum pomocy</a> / FAQ</nav>
      <h1>Jak możemy pomóc?</h1>
      <div class="v-fq-search">${searchIcon}<input id="szukaj" type="search" placeholder="Szukaj, np. domena, faktura" aria-label="Szukaj w pytaniach i odpowiedziach" data-faq-search autocomplete="off"><button type="button" aria-label="Wyczyść wyszukiwanie" data-faq-clear hidden>×</button></div>
      <div class="support-links"><span>Na skróty</span><a href="#start">Pierwsze kroki</a><a href="#zamowienia">Płatności</a><a href="#plany">Rozliczenia</a></div><p class="support-hint">Przeszukujemy pytania i odpowiedzi.</p>
    </div>
    <img class="support-photo" src="/_sklepo/studio/faq.webp" width="1080" height="720" alt="">
  </div></header>
<div class="v-fq-wrap"><div class="v-fq-layout">
  <aside class="v-fq-aside"><span class="v-fq-aside-label">Kategorie</span><nav class="v-fq-cats" aria-label="Kategorie pytań">${groups.map((g, i) => `<a href="#${g.id}" data-faq-cat="${g.id}"${i === 0 ? ' aria-current="true"' : ''}>${g.icon}<span>${esc(g.title)}</span></a>`).join('')}</nav>
    <div class="v-fq-aside-note"><p>Nie widzisz swojego pytania?</p><a href="/kontakt?temat=SUPPORT#formularz">Napisz do nas <span aria-hidden="true">→</span></a></div></aside>
  <div class="v-fq-content">
    <div class="v-fq-toolbar"><span data-faq-count data-total="${total}" aria-live="polite">${questions(total)}</span><button type="button" data-faq-expand>Rozwiń wszystkie <span aria-hidden="true">+</span></button></div>
    ${groups.map((g) => `<section class="v-fq-group" id="${g.id}" data-faq-group><div class="v-fq-section-head"><h2>${esc(g.title)}</h2><span data-faq-group-count>${two(g.items.length)}</span></div>${g.items.map(([q, a]) => {
      const id = `${g.id}-${faqSlug(q)}`;
      return `<details class="v-fq-item" id="${id}" data-faq-item data-search="${esc(searchText(`${q} ${a.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')}`))}"><summary><span>${esc(q)}</span><i aria-hidden="true"></i></summary><div class="v-fq-answer"><p>${faqAnswer(a)}</p></div></details>`;
    }).join('')}<a class="support-back" href="#szukaj">Wróć do wyszukiwarki ↑</a></section>`).join('')}
    <div class="v-fq-empty" data-faq-empty hidden><h2>Brak wyników</h2><p>Nie znaleźliśmy pytań pasujących do wyszukiwania. Spróbuj innego słowa albo <a href="/kontakt?temat=SUPPORT#formularz">napisz do nas</a>.</p><button type="button" data-faq-reset>Pokaż wszystkie pytania <span aria-hidden="true">→</span></button></div>
  </div>
</div>
<div class="v-fq-end"><div><h2>Nadal masz pytania?</h2><p>Opisz, na którym etapie potrzebujesz pomocy.</p></div><a class="v-cta" href="/kontakt?temat=SUPPORT#formularz">Napisz do nas <span aria-hidden="true">→</span></a></div>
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
<header class="v-lg-head"><div><span class="v-lg-kicker">Dokumenty prawne Sklepoo</span><h1>${esc(doc.title)}</h1><p>${esc(doc.lead)}</p></div>
  <dl class="v-lg-facts"><div><dt>Wersja</dt><dd>${LEGAL_VERSION}</dd></div><div><dt>Data wersji</dt><dd>${LEGAL_VERSION_LABEL}</dd></div><div><dt>Dotyczy</dt><dd>${slug === 'umowa-powierzenia' ? 'sprzedawców i klientów ich sklepów' : 'strony i panelu Sklepoo'}</dd></div></dl></header>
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
  guideRef?: string | null;
  /** Cloudflare Turnstile site key when the platform has bot protection on (GET /api/v1/contact). */
  captchaSiteKey?: string | null;
}

function supportHref(ref?: string): string {
  return `/kontakt?temat=SUPPORT${ref ? '&amp;poradnik=' + encodeURIComponent(ref) : ''}#formularz`;
}

// Only known public guides can supply the title, link and steps sent to support.
function supportContext(ref?: string | null): string {
  if (!ref) return '';
  const article = helpArticles.find(a => a.slug === ref);
  const service = SERVICES.find(s => 'integracja-' + s.icon === ref);
  const guide = article ?? (service && serviceGuide(service.icon, service.name, service.group.id));
  if (!guide) return '';
  const title = article?.title ?? `Konfiguracja – ${service!.name}`;
  const href = article ? `/pomoc/${article.group}/${article.slug}` : `/integracje/${service!.icon}`;
  return `<div class="v-ct-field v-full hc-report" data-report>
    <div><span>${roundedIcon(Link01Icon)} Poradnik</span><button type="button" data-report-remove>Odłącz</button></div>
    <a href="${href}" target="_blank" rel="noopener noreferrer" data-report-title>${esc(title)}</a>
    <label for="c-step">Na którym kroku pojawia się problem? <small>(opcjonalnie)</small></label>
    <select id="c-step" name="step"><option value="">Cały poradnik</option>
      ${guide.steps.map(([name],i) => `<option value="${i+1}">${i+1}. ${esc(name)}</option>`).join('')}
    </select>
    <p>Dołączymy tytuł poradnika i wybrany krok. W wiadomości opisz oczekiwany efekt i treść błędu. Pomiń hasła, klucze API i dane klientów.</p>
  </div>`;
}

/** The contact page (black, after the "sklepo kontakt" design): topics on the left, the form (POST /api/v1/contact by
 * the page's script) on the right. Company and store address are optional and travel in the message. */
export function contactBody(d: ContactPageData): string {
  const topic = CONTACT_TOPICS.some((t) => t.code === d.topic) ? d.topic : 'OFFER';
  const go = roundedIcon(ArrowRight02Icon);
  const pick = (code: ContactTopic, title: string, text: string) => `<a class="v-ct-topic" href="/kontakt?temat=${code}#formularz" data-topic="${code}"${code === topic ? ' aria-current="true"' : ''}><span><strong>${title}</strong><small>${text}</small></span>${go}</a>`;
  return `<div class="v15" id="top">${blackHeader(d, 'kontakt')}<div class="vx">
<main id="main" class="v-contact-main reach"><div class="v-ct-wrap">
<nav class="v-ct-crumb" aria-label="Okruszki"><a href="/">Strona główna</a><span aria-hidden="true">/</span><span aria-current="page">Kontakt</span></nav>
<div class="v-ct-layout">
  <aside class="v-ct-aside"><h1>Porozmawiajmy<br>o Twoim sklepie</h1>
    <img src="/_sklepo/studio/contact.webp" width="960" height="640" alt="">
    <h2>W czym możemy pomóc?</h2>
    ${pick('OFFER', 'Chcę otworzyć sklep', 'Wybór planu, możliwości i pierwsze kroki.')}${pick('SUPPORT', 'Mam już sklep', 'Konto, konfiguracja i działanie sklepu.')}${pick('MIGRATION', 'Chcę przenieść sklep', 'Przeniesienie produktów i klientów z innej platformy.')}${pick('PARTNERSHIP', 'Chcę nawiązać współpracę', 'Partnerstwa, agencje i integracje.')}
    <div class="v-ct-help"><p>Szukasz szybkiej odpowiedzi na pytanie dotyczące platformy?</p><a href="/faq">Przejdź do FAQ${go}</a></div></aside>
  <section class="v-ct-form-section" id="formularz" aria-labelledby="ct-heading"><div class="v-ct-form-head"><h2 id="ct-heading">Napisz do nas</h2><p>Odpowiedź wyślemy na Twój adres e-mail.</p></div>
  <form class="v-ct-form" data-contact novalidate>
    <div class="v-ct-field"><label for="c-name">Imię i nazwisko *</label><input id="c-name" name="name" autocomplete="name" placeholder="Jan Kowalski" maxlength="120" required></div>
    <div class="v-ct-field"><label for="c-email">Adres e-mail *</label><input id="c-email" type="email" name="email" autocomplete="email" placeholder="jan@firma.pl" maxlength="320" required></div>
    <div class="v-ct-field"><label for="c-company">Nazwa firmy <small>(opcjonalnie)</small></label><input id="c-company" name="company" autocomplete="organization" placeholder="Nazwa Twojej firmy" maxlength="160"></div>
    <div class="v-ct-field"><label for="c-shop">Adres sklepu <small>(opcjonalnie)</small></label><input id="c-shop" name="shop" autocomplete="url" placeholder="twojsklep.pl" maxlength="240"></div>
    <div class="v-ct-field v-full"><label for="c-topic">Temat wiadomości *</label><select id="c-topic" name="topic" required>${CONTACT_TOPICS.map((t) => `<option value="${t.code}"${t.code === topic ? ' selected' : ''}>${t.label}</option>`).join('')}</select></div>
    ${topic === 'SUPPORT' ? supportContext(d.guideRef) : ''}
    <div class="v-ct-field v-full"><label for="c-message">Wiadomość *</label><textarea id="c-message" name="message" placeholder="Opisz swoje pytanie w co najmniej 10 znakach…" minlength="10" maxlength="${CONTACT_MESSAGE_MAX}" required></textarea><span class="v-ct-counter" data-contact-counter>0 / ${CONTACT_MESSAGE_MAX}</span></div>
    <div class="hp" aria-hidden="true"><label for="c-website">Strona internetowa</label><input id="c-website" name="website" tabindex="-1" autocomplete="off"></div>
    ${d.captchaSiteKey ? `<div class="v-ct-field v-full" data-captcha="${esc(d.captchaSiteKey)}"></div>` : ''}
    <label class="v-ct-consent"><input type="checkbox" name="acknowledge" required><span>Potwierdzam, że podane dane mogą zostać wykorzystane do obsługi mojego zapytania.</span></label>
    <div class="v-ct-submit"><button type="submit" class="v-cta">Wyślij wiadomość ${go}</button><p>* Pola wymagane. Dane z formularza wykorzystamy wyłącznie, aby odpowiedzieć na Twoją wiadomość.</p></div>
    <p class="status v-ct-status" role="status" aria-live="polite"></p>
  </form></section>
</div>
<div class="v-ct-end"><div>Informacje o planach znajdziesz na stronie <a href="/cennik">Cennik</a>.</div><div>Poznaj poradniki na <a href="/blog">blogu Sklepoo</a>.</div></div>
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
  lunea: { style: 'Minimalistyczny', industries: ['FASHION'], features: ['Menu kategorii', 'Galeria produktu', 'Karty produktów z wariantami'] },
  maison: { style: 'Minimalistyczny', industries: ['FASHION'], features: ['Baner panoramiczny', 'Menu kategorii', 'Karty produktów z wariantami'] },
  verra: { style: 'Minimalistyczny', industries: ['SPORTS', 'FASHION'], features: ['Baner panoramiczny', 'Karuzela produktów', 'Karty produktów z wariantami'] },
  rytm: { style: 'Sportowy', industries: ['SPORTS', 'FOOD'], features: ['Baner sportowy', 'Wyróżnione produkty', 'Karty produktów z wariantami'] },
  babel: { style: 'Radosny', industries: ['FOOD', 'GROCERY'], features: ['Falisty baner', 'Kolekcja smaków', 'Karty produktów z wariantami'] },
  fala: { style: 'Radosny', industries: ['FOOD', 'GROCERY'], features: ['Baner z dwoma przyciskami', 'Zdjęcia kolekcji', 'Karty produktów z wariantami'] },
  volto: { style: 'Techniczny', industries: ['ELECTRONICS', 'COMPUTERS'], features: ['Baner produktowy', 'Kategorie ze zdjęciami', 'Nowości, bestsellery i promocje'] },
  automoto: { style: 'Techniczny', industries: ['AUTOMOTIVE'],
    features: ['Wyszukiwarka i kategorie części na stronie głównej', 'Czytelne karty produktów z ceną i dostępnością', 'Responsywny koszyk i proces zakupu'] },
  bawiloo: { style: 'Radosny', industries: ['TOYS', 'KIDS', 'GIFTS', 'HOBBY'],
    features: ['Jasny, złoty wygląd', 'Kategorie ze zdjęciami bez tła i slider promocji', 'Ilustrowane ikony korzyści'] },
  districtstudio: { style: 'Minimalistyczny', industries: ['FASHION', 'FOOTWEAR'],
    features: ['Siatka 4/3/2 z widocznymi nazwami i cenami', 'Edytowalna kampania i zakładki kolekcji', 'Centralne menu i kompaktowy koszyk'] },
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
  FOOD: 'Żywność', GROCERY: 'Artykuły spożywcze',
  ELECTRONICS: 'Elektronika', COMPUTERS: 'Komputery',
};

/** Filters of the template catalogue: a template shows under a filter when it declares one of its industries. */
export const TEMPLATE_FILTERS = [
  { code: 'moda', label: 'Moda i obuwie', industries: ['FASHION', 'FOOTWEAR'] },
  { code: 'dzieci', label: 'Dzieci i zabawki', industries: ['TOYS', 'KIDS'] },
  { code: 'uroda', label: 'Kosmetyki i uroda', industries: ['COSMETICS', 'PERFUMES'] },
  { code: 'dom', label: 'Dom i wnętrza', industries: ['FURNITURE', 'HOME', 'GARDEN'] },
  { code: 'prezenty', label: 'Prezenty i hobby', industries: ['GIFTS', 'HOBBY', 'HANDMADE'] },
  { code: 'motoryzacja', label: 'Motoryzacja', industries: ['AUTOMOTIVE'] },
  { code: 'kawa', label: 'Kawa i żywność', industries: ['FOOD', 'GROCERY'] },
  { code: 'elektronika', label: 'Elektronika', industries: ['ELECTRONICS', 'COMPUTERS'] },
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
  const filter = TEMPLATE_FILTERS.find((f) => f.code === d.filter) ?? null;
  const groupsOf = (code: string) => TEMPLATE_FILTERS.filter((f) => (TEMPLATE_DETAILS[code]?.industries ?? []).some((i) => (f.industries as readonly string[]).includes(i))).map((f) => f.code);
  const styles = [...new Set(d.templates.map((t) => TEMPLATE_DETAILS[t.code]?.style).filter((x): x is string => !!x))];
  const shown = d.templates.filter((t) => !filter || groupsOf(t.code).includes(filter.code));
  const box = (kind: 'cat' | 'style', value: string, label: string, n: number, checked: boolean) =>
    `<label><input type="checkbox" data-tpl-${kind} value="${esc(value)}"${checked ? ' checked' : ''}> ${esc(label)} <small>${n}</small></label>`;
  const total = (n: number) => `${n} z ${d.templates.length} ${plural(d.templates.length, 'szablonu', 'szablonów', 'szablonów')}`;
  return `<div class="v15" id="top">${blackHeader(d, 'szablony')}<div class="vx">
<main id="main" class="v-tpl-main catalog"><div class="v-tpl-wrap">
<nav class="v-tpl-crumb" aria-label="Okruszki"><a href="/">Strona główna</a><span aria-hidden="true">/</span><span aria-current="page">Szablony sklepu</span></nav>
<header class="v-tpl-head"><h1>Szablony sklepów</h1><p>Sprawdź, jak sklep wygląda na komputerze i telefonie. Kolory, zdjęcia i układ sekcji zmienisz w edytorze.</p></header>
<div class="v-tpl-tools"><div class="v-tpl-search">${roundedIcon(Search01Icon)}<input type="search" data-tpl-search aria-label="Szukaj szablonu" placeholder="Szukaj szablonu" maxlength="80"></div>
  <label class="v-tpl-sort">Sortuj: <select data-tpl-sort><option value="featured">Polecane</option><option value="az">Nazwa A–Z</option><option value="za">Nazwa Z–A</option></select></label></div>
<div class="v-tpl-layout"><aside class="v-tpl-filters" aria-label="Filtry"><details open><summary>Filtry ${roundedIcon(ArrowDown01Icon)}</summary><div class="v-tpl-filter-title"><button type="button" data-tpl-reset>Wyczyść</button></div>
  <fieldset><legend>Branża</legend>${TEMPLATE_FILTERS.map((f) => box('cat', f.code, f.label, d.templates.filter((t) => groupsOf(t.code).includes(f.code)).length, filter?.code === f.code)).join('')}</fieldset>
  <fieldset><legend>Styl</legend>${styles.map((st) => box('style', st, st, d.templates.filter((t) => TEMPLATE_DETAILS[t.code]?.style === st).length, false)).join('')}</fieldset></details></aside>
<section class="v-tpl-results" aria-label="Katalog szablonów" id="katalog"><div class="v-tpl-result-head"><h2>Szablony</h2><span aria-live="polite" data-tpl-count data-total="${d.templates.length}">${total(shown.length)}</span></div>
<div class="v-tpl-grid" data-tpl-grid>${d.templates.map((t, i) => {
    const det = TEMPLATE_DETAILS[t.code];
    const demo = d.demoUrl ? esc(templateDemoHref(d.demoUrl, t.code)) : null;
    const groups = groupsOf(t.code);
    const meta = [...(det?.industries ?? []).slice(0, 2).map((x) => INDUSTRY_LABELS[x] ?? x), det?.style].filter(Boolean).join(' · ');
    const img = `<img src="/_sklepo/szablony/${esc(t.code)}.webp" width="800" height="538" loading="lazy" decoding="async" alt="Strona główna sklepu w szablonie ${esc(t.name)}">`;
    const open = (cls: string, inner: string, label = '') => demo
      ? `<a class="${cls}" href="${demo}" target="_blank" rel="noopener" data-tpl-preview="${esc(t.code)}" data-tpl-name="${esc(t.name)}"${label}>${inner}</a>` : '';
    return `<article class="v-tpl-item" data-tpl-item data-order="${i}" data-name="${esc(t.name)}" data-search="${esc(searchText(`${t.name} ${t.description} ${meta}`))}" data-cats="${groups.join(' ')}" data-style="${esc(det?.style ?? '')}"${filter && !groups.includes(filter.code) ? ' hidden' : ''}>
  <a class="v-tpl-image" href="/szablony/${esc(t.code)}" tabindex="-1" aria-hidden="true">${img}</a>
  <div class="v-tpl-info"><div class="v-tpl-title"><h3><a href="/szablony/${esc(t.code)}">${esc(t.name)}</a></h3></div><p class="v-tpl-meta">${esc(meta)}</p><p class="v-tpl-desc">${esc(t.description)}</p>
  <div class="v-tpl-actions">${open('v-tpl-demo', `Zobacz demo <span aria-hidden="true">↗</span>`, ` aria-label="Zobacz demo sklepu w szablonie ${esc(t.name)}"`)}<a class="v-tpl-select" href="/szablony/${esc(t.code)}">Szczegóły ${roundedIcon(ArrowRight02Icon)}</a></div></div></article>`;
  }).join('')}</div>
<div class="v-tpl-empty" data-tpl-empty${shown.length ? ' hidden' : ''}>Nie znaleziono szablonów. Zmień filtry lub wyszukiwanie. <button type="button" class="v-tpl-demo" data-tpl-reset>Pokaż wszystkie</button></div>
</section></div></div></main>
${previewDialog(d)}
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
  const off: (() => void)[] = [];
  const on = (t: EventTarget, type: string, fn: (e: Event) => void) => { t.addEventListener(type, fn); off.push(() => t.removeEventListener(type, fn)); };
  if (grid) {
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
    apply();
  }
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

/** Articles per page of the blog list. */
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
  origin?: string;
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

const BL_ARROW = roundedIcon(ArrowRight02Icon);

/** Category and reading time above a title. */
function blogMeta(a: { category: string; words: number }): string {
  return `<div class="v-bl-meta"><span class="v-bl-cat">${esc(categoryOf(a.category)?.label ?? 'Blog')}</span><span class="read-time">${roundedIcon(Clock01Icon)}<span>${readingMinutes(a.words)} min czytania</span></span></div>`;
}

function postCard(a: ArticleSummary, page?: number, current?: number): string {
  const href = `/blog/${esc(a.slug)}`;
  const img = a.cover ? `<a class="v-bl-post-image" href="${href}" tabindex="-1" aria-hidden="true">${coverImg(a.cover)}</a>` : '';
  const paged = page === undefined ? '' : ` data-page="${page}"${page === current ? '' : ' hidden'}`;
  return `<article class="v-bl-post${a.cover ? '' : ' v-bl-plain'}"${paged} data-search="${esc(searchText(`${a.title} ${a.excerpt} ${categoryOf(a.category)?.label ?? ''}`))}">${img}${blogMeta(a)}
    <h3><a href="${href}">${esc(a.title)}</a></h3><p>${esc(a.excerpt)}</p><a class="v-bl-link" href="${href}" aria-label="Czytaj: ${esc(a.title)}">Czytaj artykuł ${BL_ARROW}</a></article>`;
}

/** Closing block of the blog pages: a way into the panel instead of the mock-up's newsletter (Sklepoo has none). */
function blogCta(panel: string, title: string, text: string): string {
  return `<section class="v-bl-cta"><div><h2>${title}</h2><p>${text}</p></div>
  <div><a class="v-cta" href="${panel}/rejestracja">Załóż sklep ${BL_ARROW}</a></div></section>`;
}

/** The blog: the featured article, categories, search and the article list with a pager. */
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
  const searchIcon = roundedIcon(Search01Icon);
  // Page zero is only visible during search. It keeps the featured story out of normal pagination.
  const searchOnly = featuredArticle ? postCard(featuredArticle, 0, current) : '';
  return `<div class="v15" id="top">${blackHeader(d, 'blog')}<div class="vx">
<main id="main" class="v-blog-main journal"><div class="journal-top"><div class="v-bl-wrap">
<header class="v-bl-intro"><h1>Blog</h1><p>Poradniki dla sprzedawców internetowych</p></header>
${f ? `<section class="v-bl-feature${f.cover ? '' : ' v-bl-plain'}" aria-label="Wyróżniony artykuł">${f.cover ? `<a class="v-bl-feature-image" href="/blog/${esc(f.slug)}" tabindex="-1" aria-hidden="true">${coverImg(f.cover, true)}</a>` : ''}
  <div class="v-bl-feature-copy"><div class="v-bl-kicker">Wyróżniony poradnik</div><h2><a href="/blog/${esc(f.slug)}">${esc(f.title)}</a></h2><p>${esc(f.excerpt)}</p>${blogMeta(f)}
  <a class="v-bl-link" href="/blog/${esc(f.slug)}">Czytaj poradnik ${BL_ARROW}</a></div></section>` : ''}
</div></div><div class="v-bl-wrap">
<section class="v-bl-library" id="artykuly">
  <div class="v-bl-library-head"><h2>${cat ? esc(cat.label) : 'Najnowsze artykuły'}</h2>
    ${list.length ? `<label class="v-bl-search">${searchIcon}<input type="search" placeholder="Szukaj artykułów" aria-label="Szukaj artykułów" data-blog-search autocomplete="off"></label>` : ''}</div>
  <nav class="v-bl-filters" aria-label="Kategorie artykułów">${tab(null, 'Wszystkie')}${BLOG_CATEGORIES.map((c) => tab(c.slug, c.label)).join('')}</nav>
  ${list.length ? `<p class="v-bl-count" data-blog-count data-all="${countAll}" aria-live="polite">${countAll}</p>
  <div class="v-bl-grid" data-current-page="${current}">${searchOnly}${list.map((a, i) => postCard(a, Math.floor(i / BLOG_PAGE_SIZE) + 1, current)).join('')}</div>
  <p class="v-bl-empty" data-blog-empty hidden>Nie znaleziono artykułów. Zmień wyszukiwaną frazę lub kategorię.</p>
  ${blogPager(cat?.slug ?? null, current, pages, list.length)}`
    : `<div class="v-bl-none"><h3>${d.articles === null ? 'Nie udało się wczytać artykułów.' : cat ? 'W tej kategorii nie ma jeszcze artykułów.' : 'Pierwsze poradniki są w przygotowaniu.'}</h3>
      <p>${d.articles === null ? 'Spróbuj odświeżyć stronę za chwilę.' : 'Zajrzyj tu wkrótce. Masz pytanie, na które powinniśmy odpowiedzieć w poradniku? Napisz do nas.'}</p>
      <p class="v-bl-none-links">${cat ? `<a href="/blog#artykuly">Wszystkie artykuły</a>` : ''}<a href="/kontakt">Napisz do nas ${ARROW}</a></p></div>`}
</section>
${blogCta(panel, 'Otwórz własny sklep', 'Wybierz szablon, dodaj produkty i przyjmij pierwsze zamówienie.')}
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
  const org = { '@type': 'Organization', name: 'Sklepoo', url: `${origin}/`, logo: { '@type': 'ImageObject', url: `${origin}/_sklepo/icon-512.png` } };
  const data = [{
    '@context': 'https://schema.org', '@type': 'BlogPosting', headline: a.title, description: a.seoDescription || a.excerpt,
    url, mainEntityOfPage: url, inLanguage: 'pl-PL', articleSection: cat?.label, wordCount: wordCount(a.body),
    datePublished: a.publishedAt ?? undefined, dateModified: a.updatedAt ?? a.publishedAt ?? undefined,
    ...(a.cover ? { image: `${origin}/_sklepo/blog/${a.cover}.webp` } : {}),
    author: { '@type': 'Organization', name: 'Redakcja Sklepoo', url: `${origin}/blog` }, publisher: org,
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

// Keep the panel's share controls aligned with the static site's landing.js.
function startArticleShare(root: Document | ShadowRoot, win: Window): () => void {
  const group = root.querySelector<HTMLElement>('[data-share-url]');
  const status = root.querySelector<HTMLElement>('.share-feedback');
  const manual = root.querySelector<HTMLInputElement>('.share-manual');
  if (!group || !status || !manual) return () => {};
  const url = group.dataset['shareUrl']!;
  const native = group.querySelector<HTMLButtonElement>('[data-native-share]');
  if (native) native.hidden = !win.navigator.share;
  let timer = 0;
  const click = async (event: Event) => {
    const button = (event.target as Element).closest('button');
    if (!button) return;
    win.clearTimeout(timer);
    status.textContent = '';
    manual.hidden = true;
    const instagram = button.hasAttribute('data-instagram');
    if (button === native) {
      try {
        await win.navigator.share({ title: root.querySelector('article h1')?.textContent ?? '', url });
        return;
      } catch (error) {
        if ((error as Error).name === 'AbortError') return;
      }
    }
    try {
      await win.navigator.clipboard.writeText(url);
      status.textContent = instagram ? 'Link skopiowany. Wklej go w wiadomości na Instagramie lub dodaj jako naklejkę „Link” w relacji.' : 'Link do artykułu skopiowany.';
      timer = win.setTimeout(() => { status.textContent = ''; }, instagram ? 9000 : 3500);
    } catch {
      status.textContent = instagram ? 'Skopiuj adres i wklej go na Instagramie.' : 'Skopiuj zaznaczony adres artykułu.';
      manual.value = url;
      manual.hidden = false;
      manual.focus();
      manual.select();
    }
  };
  group.addEventListener('click', click);
  return () => { win.clearTimeout(timer); group.removeEventListener('click', click); };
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
  const stopSharing = startArticleShare(root, win);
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
    stopSharing();
    win.removeEventListener('scroll', onScroll);
    win.removeEventListener('resize', onScroll);
    if (frame) win.cancelAnimationFrame(frame);
  };
}

function articleShare(d: ArticlePageData): string {
  const origin = d.origin || (typeof location !== 'undefined' ? location.origin : '');
  const url = `${origin.replace(/\/$/, '')}/blog/${encodeURIComponent(d.article.slug)}`;
  const link = encodeURIComponent(url);
  const title = encodeURIComponent(d.article.title);
  const social = (label: string, href: string, icon: typeof Facebook01Icon) =>
    `<a href="${esc(href)}" target="_blank" rel="noopener noreferrer" aria-label="${label}" title="${label}">${roundedIcon(icon)}</a>`;
  return `<div class="story-share" role="group" aria-label="Udostępnij artykuł" data-share-url="${esc(url)}">
    ${social('Udostępnij na Facebooku', `https://www.facebook.com/sharer/sharer.php?u=${link}`, Facebook01Icon)}
    <button type="button" data-instagram aria-label="Kopiuj link na Instagram" title="Kopiuj link na Instagram">${roundedIcon(InstagramIcon)}</button>
    ${social('Udostępnij na X', `https://twitter.com/intent/tweet?url=${link}&text=${title}`, NewTwitterIcon)}
    ${social('Udostępnij na LinkedIn', `https://www.linkedin.com/sharing/share-offsite/?url=${link}`, Linkedin01Icon)}
    ${social('Wyślij przez WhatsApp', `https://wa.me/?text=${title}%20${link}`, WhatsappIcon)}
    <a href="mailto:?subject=${title}&amp;body=${link}" aria-label="Wyślij e-mailem" title="Wyślij e-mailem">${roundedIcon(Mail01Icon)}</a>
    <button type="button" data-copy-link aria-label="Kopiuj link" title="Kopiuj link">${roundedIcon(Link01Icon)}</button>
    <button type="button" data-native-share hidden aria-label="Więcej opcji udostępniania" title="Więcej opcji udostępniania">${roundedIcon(Share08Icon)}</button>
  </div>`;
}

/** One article: breadcrumbs, title, cover, table of contents, content, related articles. */
export function articleBody(d: ArticlePageData): string {
  const panel = esc(d.panelUrl);
  const a = d.article;
  const cat = categoryOf(a.category);
  const { html, toc } = articleHtml(a.body);
  const words = wordCount(a.body);
  const updated = !!a.updatedAt && dateLabel(a.updatedAt) !== dateLabel(a.publishedAt);
  const related = [...d.others.filter((o) => o.id !== a.id && o.category === a.category), ...d.others.filter((o) => o.id !== a.id && o.category !== a.category)].slice(0, 3);
  return `<div class="v15" id="top">${blackHeader(d, 'artykul', true)}<div class="vx">
<main id="main" class="v-blog-main journal"><div class="v-bl-wrap v-bl-article">
<article data-article>
<nav class="v-fq-crumb" aria-label="Okruszki"><a href="/">Strona główna</a><span aria-hidden="true">/</span><a href="/blog">Blog</a>${cat ? `<span aria-hidden="true">/</span><a href="/blog?kategoria=${cat.slug}#artykuly">${esc(cat.label)}</a>` : ''}</nav>
<header class="v-bl-article-head">
  ${blogMeta({ category: a.category, words })}
  <h1>${esc(a.title)}</h1>${a.excerpt ? `<p>${esc(a.excerpt)}</p>` : ''}
  <div class="story-credits">
    <div class="story-author"><span class="mark" aria-hidden="true"></span><div><b>Redakcja Sklepoo</b>
      ${a.publishedAt ? `<time datetime="${esc(a.publishedAt)}">${dateLabel(a.publishedAt)}</time>` : ''}
      ${updated ? `<span>Aktualizacja <time datetime="${esc(a.updatedAt!)}">${dateLabel(a.updatedAt!)}</time></span>` : ''}
    </div></div>
    ${articleShare(d)}
  </div>
  <div class="share-feedback" role="status"></div>
  <input class="share-manual" readonly hidden aria-label="Adres artykułu do skopiowania">
</header>
${a.cover ? `<div class="v-bl-article-hero">${coverImg(a.cover, true)}</div>` : ''}
<div class="v-bl-article-grid${toc.length ? '' : ' v-bl-no-toc'}">
  ${toc.length ? `<aside class="v-bl-toc" data-toc>
    <details open><summary>W tym artykule ${roundedIcon(ArrowDown01Icon)}</summary>
      <ol>${toc.map((t) => `<li><a href="#${t.id}">${esc(t.text)}</a></li>`).join('')}</ol>
    </details>
    <div class="v-bl-toc-progress" aria-hidden="true"><span class="v-bl-toc-track"><span data-read-bar></span></span><small data-read-pct>0%</small></div>
  </aside>` : ''}
  <div class="story-column">
    <div class="v-bl-prose" data-prose>${html}</div>
    <div class="story-end"><a href="#top">${roundedIcon(ArrowUp01Icon)} Wróć na górę</a><a href="/blog#artykuly">Wszystkie artykuły ${BL_ARROW}</a></div>
    <aside class="v-bl-about" aria-label="O redakcji"><b>Kto przygotował ten poradnik</b>
      <p>Redakcja Sklepoo to zespół, który rozwija platformę i na co dzień pracuje z płatnościami, wysyłką, SEO i obsługą zamówień.</p>
      <p>Informacje o przepisach opieramy na źródłach urzędowych. Poradnik nie zastępuje indywidualnej porady prawnej, podatkowej ani księgowej.</p>
    </aside>
  </div>
</div>
</article>
${related.length ? `<section class="v-bl-related"><div class="v-bl-related-head"><h2>Przeczytaj też</h2></div><div class="v-bl-grid">${related.map((r) => postCard(r)).join('')}</div></section>` : ''}
${blogCta(panel, 'Wypróbuj Sklepoo', 'Szablony, edytor wyglądu, płatności, wysyłki i SEO w jednym panelu.')}
</div></main>
${blackFooter(d, 'artykul')}</div></div>`;
}

/** Shared recovery page with a useful destination for each missing resource. */
export function missingBody(d: LandingData, page: LandingPage): string {
  const links: Partial<Record<LandingPage, [string, string, string]>> = {
    artykul: ['Nie znaleźliśmy<br>tego artykułu.', '/blog', 'Wszystkie artykuły'],
    funkcje: ['Nie znaleźliśmy tej funkcji.', '/funkcje', 'Wszystkie funkcje'],
    szablony: ['Nie znaleźliśmy tego szablonu.', '/szablony', 'Wszystkie szablony'],
    integracje: ['Nie znaleźliśmy tej integracji.', '/integracje', 'Wszystkie integracje'],
    pomoc: ['Nie znaleźliśmy tej instrukcji.', '/pomoc', 'Centrum pomocy'],
  };
  const [title, href, label] = links[page] ?? ['Nie tędy droga.', '/', 'Wróć na stronę główną'];
  const section = page === 'home' ? '404' : page;
  return `<div class="v15" id="top">${blackHeader(d, section)}<div class="vx lost-wrap">
    <main id="main" class="lost-page">
      <div class="lost-copy">
        <p class="lost-code">Błąd 404</p>
        <h1>${title}</h1>
        <p class="lost-note">Pod tym adresem nie ma strony. Sprawdź, czy w linku nie ma literówki.</p>
        <div class="lost-links">
          <a class="lost-primary" href="${href}">${label} <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 19 19 5M6 5h13v13"/></svg></a>
          ${href === '/' ? '<a href="/pomoc">Centrum pomocy</a>' : '<a href="/">Strona główna</a>'}
        </div>
      </div>
      <img src="/_sklepo/art/404.webp" width="1536" height="1024" alt="" fetchpriority="high">
    </main>
    ${blackFooter(d, section)}</div></div>`;
}

// ---------------------------------------------------------------------------------------------- black pages: motion

/** Header, homepage navigation, billing and scroll effects. */
export function startMotion(root: Document | ShadowRoot, win: Window = window): () => void {
  const off: (() => void)[] = [];
  const on = (t: EventTarget, type: string, fn: () => void) => { t.addEventListener(type, fn, { passive: true }); off.push(() => t.removeEventListener(type, fn)); };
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

  const header = root.querySelector('.studio') && root.querySelector<HTMLElement>('.v-site-nav');
  if (header) {
    const updateHeader = () => header.classList.toggle('v-solid', win.scrollY > 24);
    on(win, 'scroll', updateHeader);
    updateHeader();
  }
  off.push(startReveal(root, win));
  return () => off.forEach((f) => f());
}

/** What comes in with the scroll on the black pages (the hero has its own motion). */
export const REVEAL_SELECTOR = '.studio .trio article, .studio .niche-cards a, .studio .links a, .studio .map, .studio .prices, .studio .help, .v-pc-intro>*, .v-pc-section-title, .v-pc-caption, .v-sf-column';

/** "01" → [1, '', '0'-padded to 2]; "24/7" → 24; "360°" → 360. Null when there is nothing to count up. */
export function countParts(text: string): { n: number; pad: number; rest: string } | null {
  const m = /^(\d+)(.*)$/s.exec(text.trim());
  return m && +m[1] > 0 ? { n: +m[1], pad: m[1].length, rest: m[2] } : null;
}

/**
 * Scroll motion added on top of finished pages (nothing is hidden without the script or with reduced motion):
 * blocks rise in with a short stagger. The storefront runs the same logic from landing.js.
 */
export function startReveal(root: Document | ShadowRoot, win: Window = window): () => void {
  if (win.matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in win)) return () => undefined;
  const off: (() => void)[] = [];
  const vh = () => win.innerHeight || 800;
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
  return () => off.forEach((f) => f());
}

function previewDialog(d: TemplatesPageData): string {
  const panel = esc(d.panelUrl);
  const icon = (path: string) => `<svg viewBox="0 0 24 24" aria-hidden="true">${path}</svg>`;
  return `${d.demoUrl ? `<dialog class="v-tpl-preview" data-tpl-dialog aria-label="Podgląd sklepu demonstracyjnego"><div class="v-tpl-previewbar"><button type="button" class="v-tpl-close" data-tpl-close aria-label="Zamknij podgląd">← <span>Wróć</span></button><strong data-tpl-title></strong>
  <div class="v-tpl-devices"><button type="button" aria-label="Komputer" aria-pressed="true" data-tpl-device="desktop">${icon('<rect height="13" rx="2" width="18" x="3" y="4"/><path d="M8 21h8m-4-4v4"/>')}</button><button type="button" aria-label="Telefon" aria-pressed="false" data-tpl-device="mobile">${icon('<rect height="20" rx="2" width="10" x="7" y="2"/><path d="M11 18h2"/>')}</button></div>
  <a class="v-cta" href="${panel}/rejestracja">Wybierz szablon</a></div><div class="v-tpl-stage" data-tpl-stage><iframe data-tpl-frame title="Podgląd sklepu demonstracyjnego" loading="lazy"></iframe></div></dialog>` : ''}`;
}

export function templateBody(d: TemplatesPageData, t: LandingTemplate): string {
  const detail = TEMPLATE_DETAILS[t.code];
  const demo = d.demoUrl ? templateDemoHref(d.demoUrl, t.code) : null;
  const more = d.templates.filter((other) => other.code !== t.code).slice(0, 3);
  return `<div class="v15" id="top">${blackHeader(d, 'szablony')}<div class="vx">
<main class="directory" id="main"><div class="directory-wrap">
<nav class="trail" aria-label="Okruszki"><a href="/">Strona główna</a> / <a href="/szablony">Szablony</a> / ${esc(t.name)}</nav>
<section class="theme-overview">
  <div><p class="directory-label">${esc(detail?.style ?? 'Szablon sklepu')}</p><h1>${esc(t.name)}</h1><p>${esc(t.description)}</p>
    <div class="directory-actions">
      ${demo ? `<a class="solid" href="${esc(demo)}" target="_blank" rel="noopener" data-tpl-preview="${esc(t.code)}" data-tpl-name="${esc(t.name)}">Zobacz demo ${roundedIcon(ArrowRight02Icon)}</a>` : ''}
      <a href="${esc(d.panelUrl)}/rejestracja">Załóż sklep</a>
    </div>
    <p class="theme-note">Szablon dostępny w każdym planie. <a href="/cennik">Porównaj plany</a></p>
  </div>
  <div class="theme-picture"><img src="/_sklepo/szablony/${esc(t.code)}.webp" width="800" height="538" alt="Strona główna sklepu ${esc(t.name)}"></div>
</section>
${detail ? `<section class="theme-benefits"><div><h2>Co wyróżnia ${esc(t.name)}?</h2>
<p>Branże, do których pasuje ten układ</p><div class="theme-tags">${detail.industries.map(i => `<span>${esc(INDUSTRY_LABELS[i] ?? i)}</span>`).join('')}</div></div>
<ul>${detail.features.map((f,i)=>`<li>${roundedIcon([PaintBoardIcon,PackageIcon,Store01Icon][i % 3])}${esc(f)}</li>`).join('')}</ul></section>` : ''}
<section class="directory-band"><div><h2>Dopasuj sklep do swojej marki</h2><p>Dodaj logo i zdjęcia, ustaw kolory i zmień kolejność sekcji. Przed publikacją sprawdź układ na telefonie i komputerze.</p></div><a href="/funkcje#wyglad">Poznaj edytor ${roundedIcon(ArrowRight02Icon)}</a></section>
<section>${more.length ? `<h2>Inne szablony</h2><div class="theme-more">${more.map(m=>`<a href="/szablony/${esc(m.code)}"><img loading="lazy" src="/_sklepo/szablony/${esc(m.code)}.webp" alt="">${esc(m.name)} ${roundedIcon(ArrowRight02Icon)}</a>`).join('')}</div>` : ''}</section>
</div></main>${previewDialog(d)}${blackFooter(d, 'szablony')}</div></div>`;
}

interface ServiceGroup {
  id: string;
  title: string;
  access: string;
  services: Record<string, string>;
}
const SERVICE_GROUPS: ServiceGroup[] = [
  { id: 'platnosci', title: 'Operatorzy płatności', access: 'Konto u operatora',
    services: {
      przelewy24: 'Pozwól klientom wybrać bank i opłacić zakupy szybkim przelewem.',
      payu: 'Przyjmuj przelewy i płatności kartą przez bramkę PayU.',
      tpay: 'Udostępnij klientom szybkie płatności online przez Tpay.',
      stripe: 'Obsługuj płatności kartą i portfelami cyfrowymi przez Stripe.',
    } },
  { id: 'metody', title: 'Metody płatności', access: 'Przez operatora płatności',
    services: {
      blik: 'Klient wpisuje kod BLIK i potwierdza płatność w aplikacji banku.',
      'apple-pay': 'Klienci korzystający z urządzeń Apple mogą zapłacić kartą zapisaną w Portfelu.',
      'google-pay': 'Kupujący płaci kartą zapisaną na koncie Google bez ponownego wpisywania danych.',
      visa: 'Przyjmuj płatności kartami Visa przez bramkę operatora.',
      mastercard: 'Udostępnij płatności kartami debetowymi i kredytowymi Mastercard.',
    } },
  { id: 'dostawa', title: 'Dostawa i nadawanie', access: 'Połączenie ze sklepem',
    services: {
      inpost: 'Pokaż mapę automatów Paczkomat® w koszyku i generuj etykiety bezpośrednio z zamówień.',
      furgonetka: 'Porównuj oferty przewoźników i nadawaj paczki z jednego konta Furgonetki.',
      apaczka: 'Korzystaj z usług różnych firm kurierskich w ramach jednego konta Apaczki.',
    } },
  { id: 'przewoznicy', title: 'Przewoźnicy', access: 'Przez brokera przesyłek',
    services: {
      dhl: 'Zaoferuj dostawę kurierem DHL pod adres wybrany przez klienta.',
      dpd: 'Zaplanuj odbiór paczek ze sklepu przez kuriera DPD.',
      ups: 'Sprawdź opcje wysyłki UPS dla paczek krajowych i zagranicznych.',
      fedex: 'Porównaj dostępne terminy doręczenia przesyłek FedEx.',
      'orlen-paczka': 'Daj klientom możliwość odbioru paczki w sieci ORLEN Paczka.',
      gls: 'Nadaj przesyłkę GLS i przekaż klientowi numer do śledzenia.',
      'poczta-polska': 'Sprawdź usługi Poczty Polskiej dostępne w ofercie brokera.',
    } },
  { id: 'sprzedaz', title: 'Kanały sprzedaży', access: 'W wybranych planach',
    services: { allegro: 'Wystawiaj produkty na Allegro i obsługuj zamówienia z marketplace’u w panelu sklepu.', baselinker: 'Synchronizuj produkty, stany magazynowe i zamówienia między kanałami sprzedaży.' } },
  { id: 'katalogi', title: 'Katalogi produktów', access: 'Przez plik produktowy',
    services: { 'google-merchant': 'Przekaż produkty do Google Merchant Center, aby prezentować ofertę w Google Zakupach.', ceneo: 'Prześlij ceny i dostępność produktów do porównywarki Ceneo.', facebook: 'Utwórz katalog Meta do reklam produktowych na Facebooku.', instagram: 'Wykorzystaj katalog Meta do promocji produktów na Instagramie.' } },
  { id: 'faktury', title: 'Faktury', access: 'W wybranych planach',
    services: { fakturownia: 'Wystawiaj faktury do zamówień bez przepisywania danych klienta i pozycji koszyka.' } },
];

export const SERVICES = SERVICE_GROUPS.flatMap(group => Object.entries(group.services).map(([icon, description]) => ({
  icon, description, group, name: WALL_LOGOS.find(l => l.icon === icon)?.name ?? icon,
})));

function serviceLogo(icon: string): string {
  return `<img src="/_sklepo/integrations/${icon}.webp" width="72" height="72" alt="">`;
}

function serviceCard(s: typeof SERVICES[number]): string {
  return `<a class="service" href="/integracje/${s.icon}" data-service="${esc(searchText([s.name, s.icon, s.description, s.group.title, s.group.access].join(' ')))}">
    ${serviceLogo(s.icon)}<span><strong>${s.name}</strong><small>${s.description}</small></span>${roundedIcon(ArrowRight02Icon)}</a>`;
}

function serviceHelp(ref?: string): string {
  return `<section class="directory-band"><div><h2>Potrzebujesz pomocy?</h2><p>Napisz, z jakiej usługi korzystasz i co chcesz połączyć ze sklepem.</p></div><a href="${supportHref(ref)}">Zapytaj o integrację ${roundedIcon(ArrowRight02Icon)}</a></section>`;
}

export function integrationsBody(d: LandingData): string {
  return `<div class="v15" id="top">${blackHeader(d, 'integracje')}<div class="vx"><main id="main" class="directory"><div class="directory-wrap">
  <nav class="trail" aria-label="Okruszki"><a href="/">Strona główna</a> / Integracje</nav>
  <section class="services-head"><div><h1>Integracje i usługi</h1><p>Sprawdź, co połączysz ze sklepem bezpośrednio, a do czego potrzebujesz operatora lub pośrednika.</p>
  <label class="services-search">${roundedIcon(Search01Icon)}<input type="search" data-service-search aria-label="Szukaj integracji" placeholder="Szukaj usługi, np. InPost lub BLIK"></label></div>
  <div class="logo-mosaic" aria-hidden="true">${['inpost','stripe','allegro','blik','instagram','dpd','apple-pay','fakturownia'].map(serviceLogo).join('')}</div></section>
  <div class="services-layout">
    <nav aria-label="Kategorie usług">${SERVICE_GROUPS.map(g=>`<a href="#${g.id}">${g.title}<span>${Object.keys(g.services).length}</span></a>`).join('')}</nav>
    <div><p role="status" data-service-count></p><div data-service-empty hidden><h2>Brak wyników</h2><p>Spróbuj innej nazwy lub sprawdź wszystkie usługi.</p><button type="button">Wyczyść wyszukiwanie</button></div>
    ${SERVICE_GROUPS.map(g=>`<section class="service-section" id="${g.id}"><h2>${g.title}</h2><p>${g.access}</p><div class="service-grid">${SERVICES.filter(s=>s.group===g).map(serviceCard).join('')}</div></section>`).join('')}</div>
  </div>${serviceHelp()}</div></main>${blackFooter(d, 'integracje')}</div></div>`;
}

function guideDialog(): string {
  return `<dialog class="guide-dialog" aria-label="Podgląd zrzutu ekranu"><form method="dialog"><a target="_blank" rel="noopener noreferrer">Otwórz obraz</a><button type="button" data-guide-zoom>Powiększ</button><button type="submit" autofocus>Zamknij ×</button></form><img alt=""></dialog>`;
}

function guidePicture(shot: string, title: string): string {
  const screen = providerScreens[shot];
  const panel = screen?.source.panel ?? 'Sklepoo';
  const src = `/_sklepo/guides/${esc(shot)}.webp`;
  return `<figure class="guide-figure">
    <a class="guide-shot" href="${src}" aria-label="Powiększ zrzut ekranu – ${esc(title)}">
      <img loading="lazy" width="${screen?.width ?? helpImageSizes[shot]?.[0] ?? 1208}" height="${screen?.height ?? helpImageSizes[shot]?.[1] ?? guideImageHeights[shot]}" src="${src}" alt="${esc(panel)} – ${esc(title)}">
      <span>${screen ? esc(panel) : 'Sklepoo · przykład'} <b>${roundedIcon(Search01Icon)} Powiększ</b></span>
    </a>
    ${screen ? `<figcaption>Źródło zrzutu · <a href="${esc(screen.source.url)}" target="_blank" rel="noopener noreferrer">${esc(screen.source.author)} ↗</a></figcaption>` : ''}
  </figure>`;
}

function guideSection(guide: Guide, label: string, ref: string, heading = 'Konfiguracja krok po kroku'): string {
  return `<section class="guide" id="konfiguracja" aria-labelledby="guide-title">
    <nav aria-label="Spis kroków"><details open data-guide-index><summary>Na tej stronie ${roundedIcon(ArrowDown01Icon)}</summary><div>
    ${guide.steps.map(([title],i)=>`<a href="#krok-${i+1}"><span>${i+1}</span>${esc(title)}</a>`).join('')}
    <a href="#sprawdzenie">Jak sprawdzić efekt?</a><a href="#problemy">Rozwiązywanie problemów</a></div></details></nav>
    <div class="guide-body">
      <p class="directory-label">${esc(label)} · ${guide.steps.length} ${plural(guide.steps.length,'krok','kroki','kroków')}</p>
      <h2 id="guide-title">${esc(heading)}</h2>
      <div class="guide-intro">${roundedIcon(SecurityCheckIcon)}<div><h3>Zanim zaczniesz</h3><p>${esc(guide.prepare)}</p></div></div>
      <ol>${guide.steps.map(([title,copy,shot,action],i)=>`<li id="krok-${i+1}"><h3><span aria-hidden="true">${i+1}</span>${esc(title)}</h3>
        <p>${esc(copy).replace(/\*\*([^*]+)\*\*/g,'<strong>$1</strong>')}</p>
        ${action ? `<a class="guide-action" href="${esc(action[1])}" target="_blank" rel="noopener noreferrer">${esc(action[0])} ↗</a>` : ''}
        ${shot ? guidePicture(shot, title) : ''}</li>`).join('')}</ol>
      <section id="sprawdzenie"><h3>Jak sprawdzić efekt?</h3><p>${esc(guide.check)}</p></section>
      <details id="problemy"><summary>Rozwiązywanie problemów ${roundedIcon(ArrowDown01Icon)}</summary><p>${esc(guide.help)}</p>
      <p>W zgłoszeniu opisz krok i komunikat błędu. Nie przesyłaj haseł, tokenów ani kluczy API.</p><a class="guide-action" href="${supportHref(ref)}">Zgłoś problem z tym poradnikiem ${roundedIcon(ArrowRight02Icon)}</a></details>
    </div>
    ${guideDialog()}
  </section>`;
}

export function integrationBody(d: LandingData, code: string): string {
  const s = SERVICES.find(item => item.icon === code);
  if (!s) return integrationsBody(d);
  const guide = serviceGuide(s.icon, s.name, s.group.id);
  const relatedGroup = ({ metody: 'platnosci', przewoznicy: 'dostawa', faktury: 'sprzedaz' } as Record<string, string>)[s.group.id] ?? s.group.id;
  const related = SERVICES.filter(item => item !== s && item.group.id === relatedGroup && !(s.group.id === 'przewoznicy' && item.icon === 'inpost')).slice(0, s.group.id === 'metody' ? 4 : 2);
  return `<div class="v15" id="top">${blackHeader(d,'integracje')}<div class="vx"><main class="directory" id="main"><div class="directory-wrap">
  <nav class="trail" aria-label="Okruszki"><a href="/">Strona główna</a> / <a href="/integracje">Integracje</a> / ${s.name}</nav>
  <section class="theme-overview service-intro"><div><a class="directory-label" href="/integracje#${s.group.id}">${s.group.title}</a><h1>${s.name}</h1><p>${s.description}</p>
  <div class="directory-actions"><a class="solid" href="#konfiguracja">Instrukcja połączenia ${roundedIcon(ArrowDown01Icon)}</a><a href="/cennik#porownanie">Porównaj plany</a></div></div>
  <div class="partner-art"> <div class="partner-mark"><span class="mark"></span></div><span></span>${serviceLogo(s.icon)}</div></section>
  ${guideSection(guide, s.group.access, 'integracja-'+s.icon)}
  ${serviceHelp('integracja-'+s.icon)}<h2>Zobacz też</h2><div class="service-grid">${related.map(serviceCard).join('')}</div>
  </div></main>${blackFooter(d,'integracje')}</div></div>`;
}

interface TourSection {
  id: string;
  label: string;
  icon: typeof Store01Icon;
  title: string;
  lead: string;
  art?: string;
  items: [string, string][];
  link: [string, string];
}

const TOUR: TourSection[] = [
  { id: 'wyglad', label: 'Wygląd i treści', icon: PaintBoardIcon, title: 'Sklep w stylu Twojej marki',
    art: 'Ilustracja: okno sklepu z układem strony, paletą kolorów i pędzlem',
    lead: 'Gotowe szablony, edytor sekcji i strony z treścią. Zmiany sprawdzisz na podglądzie, zanim zobaczą je klienci.',
    items: [
      ['Szablony z podglądem', 'Wybierz szablon i obejrzyj go na komputerze i telefonie przed włączeniem. Szablon zmienisz w każdej chwili.'],
      ['Edytor sekcji', 'Przestawiaj sekcje strony głównej, podmieniaj zdjęcia i teksty. Ustaw kolory całego szablonu albo pojedynczej sekcji.'],
      ['Publikacja i historia', 'Pracuj nad zmianami w wersji roboczej i opublikuj je jednym przyciskiem. Wcześniejsze wersje zostają w historii.'],
      ['Menu, nagłówek i stopka', 'Dodaj logo i ikonę strony. Ułóż menu z linkami do kategorii, stron i wpisów na blogu.'],
      ['Strony i dokumenty', 'Zacznij od wzorów stron: regulamin, polityka prywatności, dostawa, zwroty. Pola do uzupełnienia są oznaczone; treść prawną warto skonsultować z prawnikiem.'],
      ['Blog', 'Wpisy z okładką, kategoriami, tagami i polecanymi produktami. Zaplanuj publikację na wybrany dzień.'],
      ['Kontakt i FAQ', 'Formularz kontaktowy z wiadomościami w panelu, adresy e-mail, telefony i godziny obsługi. Pytania i odpowiedzi w osobnej sekcji FAQ.'],
      ['Własna domena', 'Podepnij adres swojej marki i ustaw rekordy DNS według instrukcji z panelu. Dostępność zależy od planu.'],
    ], link: ['/szablony', 'Przejrzyj szablony'] },
  { id: 'produkty', label: 'Produkty i magazyn', icon: PackageIcon, title: 'Katalog, który rośnie razem ze sklepem',
    lead: 'Warianty, stany magazynowe i kategorie w jednym miejscu. Dodawaj produkty pojedynczo albo z pliku.',
    items: [
      ['Warianty', 'Rozmiary, kolory i inne opcje z gotowych zestawów dopasowanych do branży. Każdy wariant ma własną cenę, SKU i stan.'],
      ['Stany magazynowe', 'Ilość dla każdego wariantu. Zamówienie rezerwuje towar, a gdy wariant się skończy, pozostałe nadal są w sprzedaży.'],
      ['Kategorie i zdjęcia', 'Drzewo kategorii i podkategorii. Zdjęcia przeciągasz do galerii i ustawiasz ich kolejność.'],
      ['Import z CSV', 'Dodaj lub zaktualizuj wiele produktów naraz z pliku CSV, np. przy przenosinach z innej platformy.'],
      ['Produkty cyfrowe', 'Dołącz pliki do produktu. Klient dostaje link do pobrania po opłaceniu zamówienia.'],
      ['Powiadom, gdy wróci', 'Klient zostawia adres przy wyprzedanym wariancie i dostaje e-mail, gdy towar wróci na stan.'],
      ['Wyprzedane produkty', 'Zdecyduj, czy wyprzedane produkty są widoczne, trafiają na koniec listy, czy znikają ze sklepu.'],
      ['Opinie', 'Klienci oceniają kupione produkty. Opinie przeglądasz i publikujesz w panelu.'],
    ], link: ['/faq#produkty', 'Pytania o katalog'] },
  { id: 'platnosci', label: 'Kasa i płatności', icon: CreditCardIcon, title: 'Prosta kasa i wybór płatności',
    art: 'Ilustracja: telefon z potwierdzeniem płatności i karta płatnicza',
    lead: 'Klient płaci tak, jak lubi. Ty decydujesz, jakie metody płatności i dostawy pokazać w kasie.',
    items: [
      ['Płatności online', 'Połącz konto Przelewy24, PayU, Tpay lub Stripe. Dostępność BLIKA, kart i portfeli zależy od umowy z operatorem.'],
      ['Przelew i pobranie', 'Dodaj tradycyjny przelew lub płatność przy odbiorze i wybierz, przy których formach dostawy jest dostępna.'],
      ['Punkty odbioru', 'Przy dostawie InPost klient wybiera automat Paczkomat® na mapie w kasie.'],
      ['Formularz zamówienia', 'Ustaw, które pola są wymagane, i pokaż w koszyku, ile brakuje do darmowej dostawy.'],
      ['Kody i karty podarunkowe', 'Klient wpisuje kod rabatowy albo numer karty podarunkowej. Saldo karty zmniejsza się po każdym zakupie.'],
      ['Logowanie przez Google', 'Klienci logują się w sklepie kontem Google, bez zakładania nowego hasła.'],
    ], link: ['/integracje#platnosci', 'Porównaj dostępne metody'] },
  { id: 'zamowienia', label: 'Zamówienia i wysyłka', icon: DeliveryTruck01Icon, title: 'Od zamówienia do paczki u klienta',
    art: 'Ilustracja: paczki z etykietą i skaner kodów',
    lead: 'Wszystkie zamówienia w jednej liście, z historią zmian, etykietami i zwrotami.',
    items: [
      ['Obsługa zamówień', 'Płatność, warianty, adres i oś czasu zamówienia. Zmieniasz status z komputera albo telefonu.'],
      ['Zamówienia ręczne i edycja', 'Dodaj zamówienie złożone przez telefon. W złożonym zamówieniu zmienisz pozycje i adres, a sumy przeliczą się same.'],
      ['Etykiety i śledzenie', 'Nadawaj paczki przez InPost, Furgonetkę lub Apaczkę, także kilka naraz. Klient dostaje numer do śledzenia.'],
      ['Pakowanie ze skanerem', 'Kompletuj zamówienie, skanując kody produktów aparatem telefonu, żeby nie pomylić wariantu.'],
      ['Automatyzacje', 'Reguły same zmieniają status, oznaczają zamówienia i przypominają o tych, które czekają za długo.'],
      ['Zwroty', 'Klient zgłasza zwrot ze swojego konta. Ty przyjmujesz go w panelu i oddajesz pieniądze.'],
      ['Faktury', 'Wystawiaj faktury do zamówień przez Fakturownię. Dane kupującego i pozycje są już w zamówieniu. Dostępność zależy od planu.'],
      ['Powiadomienia na telefon', 'Zainstaluj panel jako aplikację i dostawaj powiadomienie o każdym nowym zamówieniu.'],
    ], link: ['/integracje#dostawa', 'Zobacz usługi dostawy'] },
  { id: 'klienci', label: 'Klienci', icon: UserGroupIcon, title: 'Klienci, którzy wracają',
    art: 'Ilustracja: karta podarunkowa i punkty lojalnościowe',
    lead: 'Konto w sklepie, historia zakupów i nagrody za kolejne zamówienia.',
    items: [
      ['Konta klientów', 'Klient zapisuje adresy, widzi swoje zamówienia, ulubione i ostatnio oglądane produkty.'],
      ['Karta klienta w panelu', 'Zamówienia, wartość zakupów i historia kontaktu z klientem w jednym widoku.'],
      ['Punkty lojalnościowe', 'Klient zbiera punkty za zakupy i wymienia je na kod rabatowy.'],
      ['Karty podarunkowe', 'Sprzedawaj karty jako produkt w sklepie albo wydawaj je w panelu. Każda ma saldo i historię użycia.'],
    ], link: ['/faq#marketing', 'Pytania o klientów i promocje'] },
  { id: 'marketing', label: 'Marketing', icon: Megaphone01Icon, title: 'Promocje, e-maile i widoczność w sieci',
    art: 'Ilustracja: megafon, koperta i metka z ceną',
    lead: 'Narzędzia, które przyciągają nowych klientów i przypominają o sklepie stałym. Część z nich zależy od planu.',
    items: [
      ['Promocje czasowe', 'Zaplanuj obniżkę na wybrane dni. Przy przecenie sklep pokazuje najniższą cenę z 30 dni przed obniżką.'],
      ['Kody rabatowe', 'Kody dla stałych klientów lub na wybraną okazję, z limitem użyć i minimalną kwotą zakupu.'],
      ['Premiery i odliczanie', 'Zapowiedz nową kolekcję na stronie premier i pokaż baner z odliczaniem w stylu szablonu.'],
      ['Newsletter i kampanie', 'Zapisy z potwierdzeniem adresu i kampanie wysyłane z panelu: test przed wysyłką, kliknięcia i przychód z kampanii.'],
      ['E-maile automatyczne', 'Seria powitalna dla nowych subskrybentów, przypomnienie dla klientów, którzy dawno nie kupowali, i porzucone koszyki.'],
      ['SEO', 'Tytuły i opisy z podglądem w Google, przekierowania starych adresów i weryfikacja w Google Search Console.'],
      ['Katalogi produktów', 'Plik produktowy dla Google Merchant Center, Ceneo i katalogu Meta, aktualizowany automatycznie.'],
      ['Analityka i zgody', 'Podłącz Google Analytics 4, Google Tag Managera i Meta Pixel. Baner zgody na cookies jest w sklepie.'],
    ], link: ['/faq#marketing', 'Więcej o promocji sklepu'] },
  { id: 'zagranica', label: 'Sprzedaż za granicą', icon: Globe02Icon, title: 'Sprzedawaj w innych krajach UE',
    art: 'Ilustracja: globus z trasą przesyłki do paczki',
    lead: 'Języki, waluty, wysyłka i VAT, gdy zaczynasz sprzedawać poza Polską.',
    items: [
      ['Języki sklepu', 'Angielski, niemiecki, czeski, słowacki i ukraiński. Tłumaczysz produkty, strony i wpisy, a e-maile do klienta idą w jego języku.'],
      ['Waluty', 'Pokaż ceny w dodatkowych walutach: ustaw je ręcznie albo przeliczaj po kursie NBP.'],
      ['Wysyłka do krajów UE', 'Wybierz kraje dla każdej formy dostawy. Klient wskazuje kraj w kasie i widzi tylko pasujące opcje.'],
      ['VAT OSS', 'Stawki VAT krajów UE według miejsca dostawy, licznik progu sprzedaży i raport kwartalny do deklaracji.'],
    ], link: ['/pomoc', 'Centrum pomocy'] },
  { id: 'kanaly', label: 'Kanały i integracje', icon: Plug01Icon, title: 'Sklep połączony z innymi narzędziami',
    art: 'Ilustracja: dwie połączone wtyczki',
    lead: 'Sprzedawaj w wielu miejscach z jednym stanem magazynowym. Dostępność integracji zależy od planu.',
    items: [
      ['Allegro', 'Połącz konto Allegro: zamówienia z aukcji trafiają do panelu i zmniejszają stan w sklepie.'],
      ['BaseLinker', 'Synchronizuj produkty, stany i zamówienia, gdy sprzedajesz w wielu kanałach.'],
      ['Klucze API', 'Udostępnij dane sklepu własnym narzędziom. Każdy klucz ma wybrany zakres dostępu.'],
      ['Webhooki', 'Twój system dostaje powiadomienie o nowym zamówieniu, płatności czy zmianie statusu.'],
    ], link: ['/integracje#sprzedaz', 'Poznaj integracje'] },
  { id: 'wyniki', label: 'Statystyki', icon: Analytics01Icon, title: 'Sprawdź, jak idzie sprzedaż',
    art: 'Ilustracja: wykres sprzedaży na podkładce',
    lead: 'Przegląd na start dnia i raporty, kiedy chcesz wiedzieć więcej.',
    items: [
      ['Przegląd sklepu', 'Przychód, liczba zamówień i zadania na dziś, np. zamówienia czekające na wysyłkę.'],
      ['Sprzedaż i produkty', 'Wartość i liczba zamówień, średni koszyk, sprzedane sztuki oraz zysk i marża na produktach.'],
      ['Klienci i ruch', 'Nowi i powracający klienci, wartość klienta, odwiedziny sklepu i konwersja.'],
      ['Marketing i realizacja', 'Zamówienia z kodem, przychód z kampanii, odzyskane koszyki i czas do wysyłki.'],
    ], link: ['/cennik#porownanie', 'Porównaj plany'] },
  { id: 'zespol', label: 'Zespół i bezpieczeństwo', icon: Shield01Icon, title: 'Pracuj w zespole, bezpiecznie',
    art: 'Ilustracja: tarcza z kłódką i karty członków zespołu',
    lead: 'Dostęp dla współpracowników z rolami i pełny zapis zmian.',
    items: [
      ['Role i zaproszenia', 'Zaproś osoby do sklepu i nadaj im rolę. Przed zmianą roli widzisz, do czego da ona dostęp.'],
      ['Dziennik zmian', 'Kto i kiedy zmienił produkt, zamówienie albo ustawienia sklepu.'],
      ['Weryfikacja dwuetapowa', 'Dodatkowy kod przy logowaniu chroni konto, nawet gdy ktoś pozna hasło.'],
      ['Urządzenia', 'Lista urządzeń zalogowanych na Twoje konto. Wyloguj te, których nie używasz.'],
    ], link: ['/cennik#porownanie', 'Liczba kont w planach'] },
];

export function featuresBody(d: LandingData): string {
  const total = TOUR.reduce((n, t) => n + t.items.length, 0);
  return `<div class="v15" id="top">${blackHeader(d,'funkcje')}<div class="vx"><main id="main" class="directory"><div class="directory-wrap">
    <nav class="trail" aria-label="Okruszki"><a href="/">Strona główna</a> / Funkcje platformy</nav>
    <section class="theme-overview tour-cover"><div><p class="directory-label">Funkcje platformy</p><h1>Jak działa Sklepoo?</h1>
    <p>Wszystko, czego potrzebuje sklep: od pierwszego produktu, przez płatności i wysyłkę, po sprzedaż za granicą. Poniżej ${total} funkcji w ${TOUR.length} działach.</p>
    <div class="directory-actions"><a class="solid" href="${esc(d.panelUrl)}/rejestracja">Załóż sklep ${roundedIcon(ArrowRight02Icon)}</a><a href="#wyglad">Poznaj funkcje</a></div></div>
    <img src="/_sklepo/studio/features.webp" alt="Właściciel marki odzieży rowerowej przygotowuje koszulkę do wysyłki" width="1080" height="720"></section>
    <div class="services-layout tour"><nav aria-label="Funkcje sklepu">${TOUR.map(t=>`<a href="#${t.id}">${roundedIcon(t.icon)}${t.label}</a>`).join('')}</nav>
    <div>${TOUR.map(t=>`<section class="tour-section" id="${t.id}"><p class="directory-label">${t.label}</p><h2>${t.title}</h2><p class="tour-lead">${t.lead}</p>
      ${t.id === 'produkty' ? variantExample() : t.art ? `<div class="tour-art"><img src="/_sklepo/tour/${t.id}.svg" width="660" height="440" loading="lazy" decoding="async" alt="${t.art}"></div>` : ""}
      <ul class="tour-grid">${t.items.map(([label,body])=>`<li><h3>${label}</h3><p>${body}</p></li>`).join('')}</ul>
      <a href="${t.link[0]}">${t.link[1]} ${roundedIcon(ArrowRight02Icon)}</a></section>`).join('')}</div></div>
    <section class="directory-band"><div><h2>Wybierz plan dla sklepu</h2><p>Porównaj limity produktów, liczbę kont zespołu i dostępne integracje.</p></div><a href="/cennik#porownanie">Porównaj plany ${roundedIcon(ArrowRight02Icon)}</a></section>
  </div></main>${blackFooter(d,'funkcje')}</div></div>`;
}

function variantExample(): string {
  return `<form hidden data-variant-example class="jersey">
    <svg viewBox="0 0 230 230" aria-hidden="true">
      <path fill="currentColor" d="M92 25Q115 33 138 25L140 37 179 51Q188 54 192 65L216 115 178 130 163 106 164 203Q115 213 66 203L67 106 52 130 14 115 38 65Q42 54 51 51L90 37Z"/>
      <path fill="#101321" opacity=".22" d="M92 25Q115 33 138 25L140 37 115 49 90 37ZM67 106L80 168 66 203ZM163 106L150 168 164 203Z"/>
      <path fill="white" d="M67 103H163V120H67ZM67 125H163V129H67ZM22 98L60 115 55 124 18 107ZM208 98L170 115 175 124 212 107Z"/>
      <path fill="none" stroke="#111827" opacity=".45" stroke-width="2" d="M115 33V208M90 37Q64 53 67 106M140 37Q166 53 163 106"/>
    </svg>
    <div><small>Przykład produktu</small><h3>Koszulka rowerowa</h3>
      <fieldset><legend>Kolor</legend>${['Niebieski','Pomarańczowy'].map((c,i)=>`<label><input type="radio" name="color" value="${i}"${i?'':' checked'}><span>${c}</span></label>`).join('')}</fieldset>
      <fieldset><legend>Rozmiar</legend>${['S','M','L'].map((v,i)=>`<label><input type="radio" name="size" value="${i}"${i?'':' checked'}><span>${v}</span></label>`).join('')}</fieldset>
      <output aria-live="polite"></output>
    </div></form>`;
}

// Help pages share their categories with FAQ and point directly to the maintained integration guides.
export const helpPaths = [...new Set(helpArticles.flatMap(a => [`/pomoc/${a.group}`, `/pomoc/${a.group}/${a.slug}`]))];

const helpTypes = { poradniki: 'Poradniki', integracje: 'Integracje', faq: 'Pytania i odpowiedzi' };
interface HelpLink {
  type: keyof typeof helpTypes;
  title: string;
  href: string;
  intro: string;
  keywords?: string;
}

function helpList(links: HelpLink[], showType = false): string {
  return `<ul class="hc-list">${links.map(l => `<li><a href="${esc(l.href)}"><div>${showType ? `<small>${helpTypes[l.type]}</small>` : ''}<strong>${esc(l.title)}</strong>${l.intro ? `<p>${esc(l.intro)}</p>` : ''}</div>${roundedIcon(ArrowRight02Icon)}</a></li>`).join('')}</ul>`;
}

function helpLinks(groups: FaqGroup[]): HelpLink[] {
  return [
    ...helpArticles.map(a => ({type: 'poradniki' as const, title: a.title, href: `/pomoc/${a.group}/${a.slug}`, intro: a.intro, keywords: [a.prepare, a.help, ...a.steps.map(([title,text]) => title+' '+text)].join(' ')})),
    ...groups.flatMap(g => g.items.map(([q,a]) => ({type: 'faq' as const, title: q, href: `/faq#${g.id}-${faqSlug(q)}`, intro: '', keywords: a.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')}))),
  ];
}

const isTroubleshooting = (href: string) => ['reset-hasla','brak-produktu','blokada-kasy','status-platnosci','rabat-nie-dziala','domena-nie-dziala'].some(slug => href.endsWith('/'+slug));

function helpResults(query: string, filter: string, links: HelpLink[]): string {
  const tokens = (s: string) => searchText(s).split(/[^a-z0-9]+/).filter(Boolean).map(w =>
    w.replace(/^wid(z|a|o)[a-z]*$/, 'wid').replace(/^(produkt|wariant|zamowien|kod|dostaw|newsletter|subskryb|przekierowan|dwuetap|import|kategor|sprzedaz|platnos|wysyl|faktur|zwrot|rabat|domen|pracownik|szablon|dod|podlacz|ustaw|sklep|integrac|magazyn|promoc|paczkomat|klucz|hasl|zespol)[a-z]*$/, '$1'));
  const issue = /\b(nie|brak|problem|blad)\b/.test(searchText(query));
  const words = tokens(query.replace(/in[ -]post/gi,'inpost').replace(/przelewy 24/gi,'przelewy24')).filter(w => !['jak','czy','sie','w','z','do','na','i','dla','o','moge','gdzie','jest','moj','co','nie','dziala','mi','przy','od','po','ze','lub','czyli','chce','mam','problem','blad','brak','dlaczego','mnie'].includes(w));
  const services = SERVICES.map(s => {
    const guide = serviceGuide(s.icon,s.name,s.group.id);
    return { type: 'integracje' as const, title: `${s.name} – konfiguracja`, href: `/integracje/${s.icon}`, intro: s.description,
      keywords: ['integracja podłącz połącz włącz ustaw', s.group.title, guide.prepare, ...guide.steps.map(([t,c]) => t+' '+c), guide.help].join(' ') };
  });
  const matches = [...links,...services].map(link => {
    const title = tokens(link.title);
    const all = [...title,...tokens(link.intro+' '+link.keywords)];
    const score = words.map(w => title.some(t => t.startsWith(w)) ? 5 : all.some(t => t.startsWith(w)) ? 1 : 0);
    const boost = issue && isTroubleshooting(link.href) ? 5 : 0;
    return {link, rank: score.length && score.every(Boolean) ? boost + score.reduce<number>((a,b) => a+b,0) : 0};
  }).filter(r => r.rank).sort((a,b) => b.rank-a.rank).map(r => r.link);
  const tabs = [['','Wszystko'], ...Object.entries(helpTypes)];
  const current = tabs.some(([id]) => id === filter) ? filter : '';
  const shown = matches.filter(m => !current || m.type === current);
  const base = '/pomoc?q='+encodeURIComponent(query);
  return `<h1>Wyniki wyszukiwania</h1><p>${shown.length} ${plural(shown.length,'wynik','wyniki','wyników')} dla „${esc(query)}”</p>
  <nav class="hc-tabs" aria-label="Typ wyniku">${tabs.map(([id,label]) => `<a href="${base}${id ? '&amp;typ='+id : ''}"${id === current ? ' aria-current="page"' : ''}>${label} (${id ? matches.filter(m => m.type === id).length : matches.length})</a>`).join('')}</nav>
  ${shown.length ? helpList(shown,true) : `<h2>Brak wyników</h2><p>${matches.length ? `<a href="${base}">Pokaż wszystkie wyniki</a>` : 'Spróbuj krótszego hasła, np. „warianty” lub „InPost”, albo <a href="/pomoc">przejrzyj tematy</a>.'}</p>`}`;
}

// Keys are public panel sections, never customer, order or store identifiers.
const panelHelp: Record<string, [string, ...string[]]> = {
  produkty: ['Produkty', 'dodawanie', 'warianty', 'brak-produktu'],
  import: ['Import produktów', 'import-csv', 'kategorie-marki', 'magazyn'],
  kategorie: ['Kategorie i marki', 'kategorie-marki', 'brak-produktu', 'dodawanie'],
  magazyn: ['Magazyn', 'magazyn', 'warianty', 'import-csv'],
  opinie: ['Opinie', 'opinie', 'wiadomosci', 'brak-produktu'],
  zamowienia: ['Zamówienia', 'realizacja', 'reczne', 'status-platnosci'],
  zwroty: ['Zwroty i reklamacje', 'zwroty', 'wiadomosci', 'magazyn'],
  platnosci: ['Płatności', 'platnosci', 'status-platnosci', 'blokada-kasy'],
  wysylka: ['Wysyłka i dostawa', 'dostawa', 'realizacja', 'blokada-kasy'],
  promocje: ['Promocje', 'promocja', 'kod-rabatowy', 'rabat-nie-dziala'],
  newsletter: ['Newsletter', 'newsletter', 'kampania', 'porzucone-koszyki'],
  'porzucone-koszyki': ['Porzucone koszyki', 'porzucone-koszyki', 'blokada-kasy', 'kampania'],
  wiadomosci: ['Wiadomości', 'wiadomosci', 'zwroty', 'status-platnosci'],
  wyglad: ['Wygląd sklepu', 'szablon', 'strona', 'newsletter'],
  tresci: ['Strony i blog', 'strona', 'przekierowania', 'seo'],
  ustawienia: ['Ustawienia sklepu', 'dane-sklepu', 'zmiana-sklepu', 'przerwa'],
  zakupy: ['Sklep i zakupy', 'blokada-kasy', 'przerwa', 'rabat-nie-dziala'],
  domeny: ['Domeny', 'domena', 'domena-nie-dziala', 'przekierowania'],
  zespol: ['Zespół', 'zespol', 'logowanie', 'dziennik'],
  dziennik: ['Dziennik zdarzeń', 'dziennik', 'zespol', 'logowanie'],
  subskrypcja: ['Plan i rozliczenia', 'wybor-planu', 'domena', 'zespol'],
};

function suggestedGuides(section?: string | null): string {
  if (section === 'integracje') {
    const links = SERVICES.filter(s => ['przelewy24','inpost'].includes(s.icon))
      .map(s => `<a href="/integracje/${s.icon}">Jak podłączyć ${esc(s.name)}? ${roundedIcon(ArrowRight02Icon)}</a>`);
    links.push(`<a href="/integracje">Wszystkie integracje (${SERVICES.length}) ${roundedIcon(ArrowRight02Icon)}</a>`);
    return `<section class="hc-context"><h2>Pomoc w sekcji „Integracje”</h2><div>${links.join('')}</div></section>`;
  }
  if (!section || !Object.hasOwn(panelHelp, section)) return '';
  const [name, ...slugs] = panelHelp[section];
  const cards = slugs.map(slug => helpArticles.find(a => a.slug === slug)).map(a => a ?
    `<a href="/pomoc/${a.group}/${a.slug}">${esc(a.title)} ${roundedIcon(ArrowRight02Icon)}</a>` : '').join('');
  return `<section class="hc-context"><h2>Pomoc w sekcji „${esc(name)}”</h2><div>${cards}</div></section>`;
}

export function helpPage(d: LandingData, category?: string, slug?: string, q?: string | null, filter?: string | null, section?: string | null) {
  const groups = faqGroups(d);
  const group = groups.find(g => g.id === category);
  const article = helpArticles.find(a => a.group === category && a.slug === slug);
  const missing = !!((category && !group) || (slug && !article));
  const query = category ? '' : Array.from(q?.trim() ?? '').slice(0,100).join('');
  const home = !category && !query;
  const path = article ? `/pomoc/${article.group}/${article.slug}` : group ? `/pomoc/${group.id}` : '/pomoc';
  const title = query ? 'Wyniki wyszukiwania' : article?.title ?? group?.title;
  const meta = title ? {title: `${title} | Centrum pomocy Sklepoo`, description: article?.intro ?? group?.intro ?? PAGE_META.pomoc.description} : PAGE_META.pomoc;
  const links = helpLinks(groups);
  const hints = [...links.filter(l => l.type === 'poradniki'), ...SERVICES.map(s => ({ title: s.name+' – konfiguracja', href: '/integracje/'+s.icon }))];
  const search = `<form class="hc-search" action="/pomoc" role="search">${roundedIcon(Search01Icon)}<input name="q" type="search" autocomplete="off" value="${esc(query)}" maxlength="100" placeholder="Szukaj w centrum pomocy" aria-label="Szukaj w centrum pomocy"><button type="submit" aria-label="Szukaj">${roundedIcon(ArrowRight02Icon)}</button>
    <div class="hc-suggest" hidden><span>Proponowane instrukcje</span>${hints.map(h=>`<a hidden href="${h.href}">${esc(h.title)}</a>`).join('')}<button type="submit">Pokaż wszystkie wyniki →</button></div></form>`;
  const crumb = `<div class="hc-bar"><nav aria-label="Okruszki"><a href="/pomoc">Centrum pomocy</a>${article && group ? ` / <a href="/pomoc/${group.id}">${esc(group.title)}</a>` : ''}</nav>${search}</div>`;
  const arrow = roundedIcon(ArrowRight02Icon);
  const topics = [...groups, { id:'integracje', title:'Integracje', intro:'Instrukcje połączenia sklepu z zewnętrznymi usługami.', icon:roundedIcon(Link01Icon) }];
  const checklist = [
    ['/pomoc/start/dane-sklepu','Uzupełnij dane sklepu i sprzedawcy'],
    ['/pomoc/produkty/dodawanie','Dodaj pierwszy produkt'],
    ['/pomoc/wyglad/szablon','Dopasuj wygląd sklepu'],
    ['/pomoc/zamowienia/platnosci','Skonfiguruj płatności'],
    ['/pomoc/zamowienia/dostawa','Ustal sposoby i koszty dostawy'],
    ['/pomoc/start/pierwszy-sklep','Sprawdź koszyk i opublikuj sklep'],
  ];
  const tasks = `<div class="hc-check"><div><strong>Przygotowanie sklepu</strong><output hidden></output></div><progress hidden max="${checklist.length}" value="0"></progress>
    ${checklist.map(([href,name]) => `<div><label hidden><input type="checkbox" value="${href}" aria-label="Gotowe – ${name}"></label><a href="${href}">${name}${arrow}</a></div>`).join('')}
    <small hidden>Postęp zapisuje się tylko w tej przeglądarce.</small></div>`;
  const content = home ? `<section class="hc-hero"><img src="/_sklepo/studio/help.webp" width="1080" height="720" alt=""><div class="directory-wrap">
    <strong>Centrum pomocy Sklepoo</strong><h1>W czym możemy<br> Ci pomóc?</h1>${search}
    <div class="hc-quick">Na skróty <a href="/pomoc/produkty/dodawanie">Dodaj produkt</a><a href="/pomoc/marketing/kod-rabatowy">Kody rabatowe</a><a href="/integracje/inpost">InPost</a></div>
  </div></section>
  <div class="directory-wrap">${suggestedGuides(section)}<section class="hc-topics"><h2>Wybierz temat</h2><div class="hc-grid">${topics.map(g => `<a href="${g.id === 'integracje' ? '/integracje' : '/pomoc/'+g.id}"><span>${g.icon}</span>${arrow}<h3>${esc(g.title)}</h3><p>${esc(g.intro)}</p></a>`).join('')}</div></section>
  <section class="hc-picks"><div><h2>Pierwsze kroki</h2><p>Od założenia sklepu do pierwszej sprzedaży.</p><a href="/faq">Najczęstsze pytania ${arrow}</a></div>
  ${tasks}</section>
  <section class="hc-fixes"><h2>Co nie działa?</h2>${helpList(links.filter(l => isTroubleshooting(l.href)).map(l => ({...l, intro:''})))}</section>
  <section class="hc-tools"><h2>Podłącz usługi</h2><div>${SERVICES.filter(s => ['inpost','przelewy24','payu','allegro','stripe','fakturownia'].includes(s.icon)).map(s=>`<a href="/integracje/${s.icon}">${serviceLogo(s.icon)}${esc(s.name)}</a>`).join('')}</div><a href="/integracje">Wszystkie integracje (${SERVICES.length}) ${arrow}</a></section>` :
  `<div class="directory-wrap">${crumb}${missing ? '<h1>Nie znaleziono instrukcji</h1><p><a href="/pomoc">Wróć do centrum pomocy</a></p>' :
    query ? helpResults(query,filter ?? '',links) :
    group ? `<header class="hc-head"><h1>${esc(title ?? '')}</h1><p>${esc(meta.description)}</p>${article ? `<div class="hc-actions" hidden><button type="button" data-hc-copy>${roundedIcon(Link01Icon)} Kopiuj link</button><button type="button" data-hc-print>Drukuj lub zapisz PDF</button><span role="status"></span></div>` : ''}</header>
    ${article ? guideSection(article,group.title,article.slug,'Krok po kroku') : `<h2>Poradniki</h2>${helpList(links.filter(l => l.href.startsWith(path+'/')))}`}
    ${article ? `<h2>Powiązane poradniki</h2>${helpList(links.filter(l => l.href.startsWith('/pomoc/'+group.id+'/') && l.href !== path).slice(0,3))}` : ''}
    <h2>Częste pytania</h2>${helpList(links.filter(l => l.href.startsWith('/faq#'+group.id+'-')))}` : ''}`;
  const body = `<div class="v15" id="top">${blackHeader(d,'pomoc')}<div class="vx"><main id="main" class="directory hc">${content}
    <section class="directory-band"><div><h2>Nadal potrzebujesz pomocy?</h2><p>Opisz, co chcesz zrobić i na którym kroku pojawia się problem.</p></div><a href="${supportHref(article?.slug)}">Napisz do nas ${arrow}</a></section>
    </div></main>${blackFooter(d,'pomoc')}</div></div>`;
  return {body, path, meta, missing, search: !!query};
}

function capabilityCalculator(mode: NonNullable<Capability['calculator']>): string {
  const [title, note, first, second, a, b] = {
    delivery: ['Ile brakuje do darmowej dostawy?', 'Podaj wartość produktów po rabatach dla metody objętej darmową wysyłką.', 'Koszyk (zł)', 'Próg (zł)', 149, 200],
    discount: ['Ile zapłaci klient?', 'Przykład dla rabatu procentowego na wszystkie produkty, bez kosztów dostawy.', 'Produkty (zł)', 'Rabat (%)', 250, 10],
    average: ['Jaka jest średnia wartość zamówienia?', 'Wpisz wartość sprzedaży i liczbę zamówień z tego samego okresu.', 'Sprzedaż (zł)', 'Zamówienia', 15000, 80],
  }[mode];
  return `<section class="cap-math" data-math="${mode}" hidden><div><h2>${title}</h2><p>${note}</p></div>
    <div><label>${first}<input type="number" min="0" max="999999999" step=".01" inputmode="decimal" value="${a}" required></label>
    <label>${second}<input type="number" min="${mode === 'average' ? 1 : 0}" max="${mode === 'discount' ? 100 : 999999999}" step="${mode === 'average' ? 1 : '.01'}" inputmode="${mode === 'average' ? 'numeric' : 'decimal'}" value="${b}" required></label>
    <output aria-live="polite"></output></div></section>`;
}

export function capabilityBody(d: LandingData, feature: Capability): string {
  const {slug, label, headline, summary, workflow, examples, links, answers, calculator} = feature;
  const { scenario } = feature;
  const related = capabilities.find(c => c.slug === scenario.related);
  const migration = slug === 'przenies-sklep';
  const arrow = roundedIcon(ArrowRight02Icon);
  const target = migration ? '/kontakt?temat=MIGRATION#formularz' : esc(d.panelUrl) + (d.signedIn ? '/start' : '/rejestracja');
  const action = migration ? 'Porozmawiaj o migracji' : d.signedIn ? 'Otwórz panel' : 'Załóż sklep';
  const partners = slug === 'operatorzy-platnosci' ? ['przelewy24','payu','stripe','tpay']
    : slug === 'wysylka-i-logistyka' ? ['inpost','furgonetka','apaczka'] : [];
  const gallery = ['kreator-sklepu','sprzedaz-mobilna'].includes(slug);
  return `<div class="v15" id="top">${blackHeader(d,'funkcje')}<div class="vx">
  <main id="main" class="directory cap"><div class="directory-wrap">
    <nav class="trail" aria-label="Okruszki"><a href="/">Strona główna</a> / <a href="/funkcje">Funkcje</a> / ${esc(label)}</nav>
    <section class="cap-hero"><div><h1>${esc(headline)}</h1><p>${esc(summary)}</p>
      <div class="directory-actions"><a class="solid" href="${target}">${action} ${arrow}</a><a href="#prezentacja">Zobacz, jak to działa ${roundedIcon(ArrowDown01Icon)}</a></div>
    </div><img fetchpriority="high" src="/_sklepo/studio/${slug}.webp" width="740" height="484" alt=""></section>
    <section class="cap-demo" id="prezentacja" aria-labelledby="cap-title">
      <div class="cap-intro">
        <p class="directory-label">Krok po kroku</p>
        <h2 id="cap-title">${esc(workflow)}</h2>
        <div class="cap-art"><img src="/_sklepo/art/${slug}.webp" width="660" height="440" loading="lazy" alt=""></div>
      </div>
      <div>
        <ol class="cap-steps">${examples.map(([title,text],i)=>`<li>
          <span aria-hidden="true">${two(i+1)}</span>
          <div><h3>${esc(title)}</h3><p>${esc(text)}</p></div>
        </li>`).join('')}</ol>
        <div class="cap-links">${links.map(([name,url])=>`<a href="${url}">${esc(name)} ${arrow}</a>`).join('')}</div>
      </div>
    </section>
    <section class="cap-case" aria-labelledby="case-title">
      <div>
        <p class="directory-label">Przykład ze sklepu</p>
        <h2 id="case-title">${esc(scenario.title)}</h2>
        <p>${esc(scenario.intro)}</p>
        ${related ? `<a href="/funkcje/${related.slug}">${esc(related.label)} ${arrow}</a>` : ''}
      </div>
      <dl>${scenario.rows.map(([key,value])=>`<div><dt>${esc(key)}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl>
    </section>
    ${feature.reports ? `<section class="cap-reports" aria-labelledby="reports-title"><div class="cap-reports-head"><p class="directory-label">W panelu Sklepoo</p><h2 id="reports-title">${esc(feature.reports.title)}</h2><p>${esc(feature.reports.intro)}</p></div>
      ${feature.reports.items.map(r=>`<article><div class="cap-reports-art"><img src="/_sklepo/${r.id}.svg" width="560" height="400" loading="lazy" decoding="async" alt=""></div>
        <div><h3>${esc(r.title)}</h3><p>${esc(r.text)}</p><ul>${r.points.map(x=>`<li>${esc(x)}</li>`).join('')}</ul></div></article>`).join('')}</section>` : ''}
    ${feature.tools ? `<section class="cap-tools" aria-labelledby="tools-title"><div><p class="directory-label">W Sklepoo</p><h2 id="tools-title">${esc(feature.tools.title)}</h2><p>${esc(feature.tools.intro)}</p></div>
      <ul class="tour-grid">${feature.tools.items.map(([t,x])=>`<li><h3>${esc(t)}</h3><p>${esc(x)}</p></li>`).join('')}</ul></section>` : ''}
    ${calculator ? capabilityCalculator(calculator) : ''}
    ${partners.length ? `<section class="cap-options"><h2>Wybierz usługę i zobacz instrukcję</h2><div>${SERVICES.filter(s => partners.includes(s.icon)).map(serviceCard).join('')}</div></section>` : ''}
    ${gallery ? `<section class="cap-options"><h2>Sprawdź przykładowe sklepy</h2><div>${TEMPLATES.filter(t=>['bawiloo','districtstudio','velmira'].includes(t.code)).map(t=>`<a class="cap-template" href="/szablony/${t.code}"><img src="/_sklepo/szablony/${t.code}.webp" width="800" height="538" loading="lazy" alt="">${esc(t.name)} ${arrow}</a>`).join('')}</div></section>` : ''}
    <section class="cap-questions"><div><h2>Częste pytania</h2><a href="/pomoc">Centrum pomocy ${arrow}</a></div><div>
      ${answers.map(([question,answer])=>`<details><summary>${esc(question)} ${roundedIcon(ArrowDown01Icon)}</summary><p>${esc(answer)}</p></details>`).join('')}
    </div></section>
    <section class="directory-band"><div><h2>${migration ? 'Zaplanuj przeniesienie sklepu' : d.signedIn ? 'Przejdź do swojego sklepu' : 'Zacznij sprzedawać w Sklepoo'}</h2>
    <p>${migration ? 'Napisz, z jakiej platformy korzystasz i ile produktów chcesz przenieść.' : 'Masz jeszcze pytania? Sprawdź dostępne funkcje i porównaj pakiety.'}</p></div>
    <a href="${migration || d.signedIn ? target : '/cennik#porownanie'}">${migration || d.signedIn ? action : 'Porównaj pakiety'} ${arrow}</a></section>
  </div></main>${blackFooter(d,'funkcje')}</div></div>`;
}

function audienceDemo(a: Audience): string {
  if (a.photo === 'pracownia') {
    return `<section class="workshop">
      <div><p class="directory-label">Przykładowy sklep · Pracownia Fala</p><h2>Jedna pracownia, dwie krótkie serie</h2>
      <p>W jednym sklepie możesz łączyć kolekcje. Przy każdym produkcie pokaż, ile sztuk powstało i kiedy wyślesz paczkę.</p></div>
      <figure><img src="/_sklepo/niche/kubek.webp" width="760" height="466" loading="lazy" alt="Kubek z ręcznie malowanymi pasami"><figcaption>Kubek Fala · 120 zł<small>Seria 8 sztuk · wysyłka w piątek</small></figcaption></figure>
      <figure><img src="/_sklepo/niche/perly.webp" width="760" height="466" loading="lazy" alt="Nawlekanie pereł w pracowni"><figcaption>Naszyjnik Rosa · 190 zł<small>Jedyny egzemplarz · gotowy do wysyłki</small></figcaption></figure>
    </section>
    <section class="n-cost" id="proba"><div><p class="directory-label">Kalkulator kosztów</p><h2>Własny sklep czy marketplace?</h2>
      <p>Porównaj miesięczny abonament i opłatę za płatności z prowizją platformy sprzedażowej. Na marketplace możesz dotrzeć do osób, które już tam kupują. We własnym sklepie samodzielnie pozyskujesz ruch.</p>
      <p>Kwoty są przykładowe. Model pomija materiały, reklamę, podatki i inne opłaty. <a href="/cennik">Sprawdź cennik Sklepoo</a></p></div>
      <div class="n-sheet">
        ${[['Zamówienia w miesiącu',30,100000,1],['Średni koszyk (zł)',120,100000,'.01'],['Abonament sklepu (zł)',99,100000,'.01'],['Płatności w sklepie (%)',1.5,100,'.01'],['Marketplace (%)',12,100,'.01']].map(([label,value,max,step])=>`<label>${label}<input type="number" min="0" max="${max}" required step="${step}" value="${value}" inputmode="${step===1?'numeric':'decimal'}"></label>`).join('')}
        <output aria-live="polite">Własny sklep 153 zł · Marketplace 432 zł</output>
      </div>
    </section>`;
  }
  if (a.photo === 'butik') {
    return `<section class="n-shirt" id="proba">
      <img src="/_sklepo/niche/czerwien.webp" width="760" height="540" loading="lazy" alt="Czerwona koszula na wieszaku">
      <div><p class="directory-label">Przykładowa karta produktu</p><h2>Koszula Studio</h2>
        <p>229 zł · Popelina bawełniana</p>
        <p>Sprawdź, jak wybór koloru i rozmiaru zmienia dostępność jednego fasonu.</p>
        ${[['Kolor','Czerwień','Kobalt'],['Rozmiar','S','M','L']].map(([name,...options],i)=>`<fieldset><legend>${name}</legend>${options.map((opt,j)=>`<label><input type="radio" name="variant-${i}" value="${j}" ${j===0?'checked':''}><span>${opt}</span></label>`).join('')}</fieldset>`).join('')}
        <output aria-live="polite">Czerwień · S · Dostępne sztuki · 4</output>
      </div>
    </section>
    <section class="n-looks"><h2>Dwa pomysły na witrynę</h2>
      ${TEMPLATES.filter(t=>['districtstudio','lullora'].includes(t.code)).map(t=>`<a class="cap-template" href="/szablony/${t.code}"><img width="800" height="538" loading="lazy" src="/_sklepo/szablony/${t.code}.webp" alt="">${esc(t.name)} ${roundedIcon(ArrowRight02Icon)}</a>`).join('')}
    </section>`;
  }
  return `<section class="n-social" id="proba">
    <div><p class="directory-label">Interaktywny przykład</p><h2>Od krótkiej relacji do koszyka</h2>
    <p>W wiadomościach łatwo zgubić adres lub pomylić kolor. Zobacz, jak klient może przejść z filmiku prosto do zakupu torby. Klikaj przyciski na ekranie telefonu.</p>
    <small>To symulacja. Nie składasz zamówienia ani nie dokonujesz płatności.</small></div>
    <div class="n-phone"><div class="n-display">
      <img src="/_sklepo/niche/torba.webp" width="760" height="504" alt="Pomarańczowa torba z płótna" loading="lazy">
      <div aria-live="polite">
        <div><small>Relacja · Studio Forma</small><strong>Co mieści się w naszej nowej torbie?</strong></div>
        <div hidden><small>Sklep · Studio Forma</small><strong>Torba Mandarynka</strong>Bawełna · 38 × 42 cm<br>129 zł</div>
        <div hidden><small>Twój koszyk</small>Torba · 129 zł<br>Dostawa do punktu · 12 zł<strong>Razem 141 zł</strong></div>
        <div hidden><small>Koniec demonstracji</small><strong>Zamówienie przyjęte</strong>W sklepie po płatności sprawdzisz status zakupu.</div>
      </div>
      <button type="button">Zobacz torbę</button>
    </div></div>
  </section>`;
}

export function audienceBody(d: LandingData, a: Audience): string {
  const arrow = roundedIcon(ArrowRight02Icon);
  const target = esc(d.panelUrl) + (d.signedIn ? '/start' : '/rejestracja');
  const action = d.signedIn ? 'Otwórz panel' : 'Załóż sklep';
  return `<div class="v15" id="top">${blackHeader(d,'funkcje')}<div class="vx">
    <main id="main" class="directory cap niche n-${a.photo}"><div class="directory-wrap">
      <section class="cap-hero"><div><p class="directory-label">${esc(a.photo === 'pracownia' ? a.title : a.label)}</p>
        <h1>${esc(a.headline)}</h1><p>${esc(a.intro)}</p>
        <div class="directory-actions"><a class="solid" href="${target}">${action} ${arrow}</a><a href="#proba">${esc(a.action)} ${roundedIcon(ArrowDown01Icon)}</a></div>
      </div><img src="/_sklepo/niche/${a.photo}.webp" width="760" height="504" fetchpriority="high" alt="${esc(a.alt)}"></section>
      ${audienceDemo(a)}
      <section class="n-steps"><h2>${esc(a.guide)}</h2><ol>${a.steps.map(([title,text,label,url],i)=>`<li>
        <span>${two(i+1)}</span><h3>${esc(title)}</h3><p>${esc(text)}</p>
        <a href="${url.startsWith('/') ? url : '/funkcje/'+url}">${esc(label)} ${arrow}</a></li>`).join('')}</ol>
      </section>
      <section class="cap-questions"><div><h2>Częste pytania</h2><a href="/pomoc">Centrum pomocy ${arrow}</a></div><div>
        ${a.questions.map(([q,r])=>`<details><summary>${esc(q)} ${roundedIcon(ArrowDown01Icon)}</summary><p>${esc(r)}</p></details>`).join('')}
      </div></section>
      <section class="directory-band"><div><h2>${esc(a.closing)}</h2><p><a href="/cennik">Porównaj pakiety Sklepoo</a></p></div>
        <a href="${target}">${action} ${arrow}</a></section>
    </div></main>${blackFooter(d,'funkcje')}</div></div>`;
}
