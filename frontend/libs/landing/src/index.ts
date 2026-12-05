/**
 * Sklepo's home page, shared by the storefront server (the platform's main domain) and the merchant panel (its "/").
 * Everything on it is real: plans and prices from the plan catalogue (`/api/v1/plans`), the templates of the template
 * packages (TEMPLATES — kept equal to templates/<name>/template.json by the storefront's tests), the integrations the
 * panel offers; calls to action lead to the panel's sign-up and sign-in. Styles: landing.css; images: assets/ (served
 * at /_sklepo/ by both apps).
 */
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
  ['Czy sklep jest gotowy pod polskie przepisy?', 'W panelu wygenerujesz wzory regulaminu i polityki prywatności z danymi Twojej firmy (do sprawdzenia i dostosowania), a sklep pokazuje najniższą cenę z 30 dni przed obniżką, obsługuje zgody cookies, zwroty i reklamacje.'],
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
  <a class="btn" href="#szablony">Zobacz szablony ${ARROW}</a></div></div></section>

<section class="section inspire" id="branze"><div class="wrap"><div class="headrow"><div><span class="eyebrow">Inspiracje i branże</span><h2>Piękne sklepy.<br>Różne historie.</h2>
  <p>Przy zakładaniu sklepu wybierasz jedną z 35 branż — dostajesz kategorie na start i gotowe warianty produktów, które pasują do tego, co sprzedajesz.</p></div>
  <a class="btn white" href="#szablony">Zobacz szablony ${ARROW}</a></div>
  <div class="tiles">${INDUSTRIES.map((i) => `<article class="industry" id="branza-${i.code}"><img src="/_sklepo/branze/${i.code}.webp" width="400" height="313" loading="lazy" alt="${esc(i.alt)}"><h3>${esc(i.name)}</h3><p>${esc(i.text)}</p></article>`).join('')}</div></div></section>
<section class="section soft" id="szablony"><div class="wrap"><div class="headrow"><div><span class="eyebrow">Szablony</span><h2>Szablony gotowe<br>do sprzedaży.</h2>
  <p>Każdy szablon ma własny styl — od nagłówka po odliczanie do premiery. Zmienisz go w każdej chwili, a treści zostaną.</p></div>
  <a class="btn out" href="${panel}/rejestracja">Wypróbuj szablony ${ARROW}</a></div>
  <div class="tiles">${d.templates.map((t) => `<article class="tile"><img src="/_sklepo/szablony/${esc(t.code)}.webp" width="800" height="538" loading="lazy" alt="Strona główna sklepu w szablonie ${esc(t.name)}"><h3>${esc(t.name)}</h3><p>${esc(t.description)}</p></article>`).join('')}</div></div></section>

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
  <p>Płatności, kurierzy, marketplace'y, księgowość i marketing — podłączasz je w panelu, a dane dostępowe przechowujemy zaszyfrowane.</p></div></div>
  <ul class="integrations">${INTEGRATIONS.map((i) => `<li class="integration"><span class="ilogo"><img src="/_sklepo/brands/${i.logo}" alt="" loading="lazy"></span><b>${esc(i.name)}</b><small>${esc(i.kind)}</small></li>`).join('')}</ul></div></section>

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
    <h3>Odpowiedzi, kiedy ich potrzebujesz</h3><p>Najczęstsze pytania o próbny okres, płatności, wysyłki, przepisy i własną domenę — w jednym miejscu.</p><a href="#faq">Najczęstsze pytania <span aria-hidden="true">↗</span></a></article>
  <article><svg viewBox="0 0 48 48" aria-hidden="true"><rect x="5" y="5" width="15" height="15" rx="3"/><rect x="5" y="28" width="15" height="15" rx="3"/><rect x="28" y="28" width="15" height="15" rx="3"/><path d="M35.5 5v15M28 12.5h15"/></svg>
    <h3>Twój sklep, Twoje narzędzia</h3><p>Płatności, kurierzy, marketplace'y, faktury i pliki produktowe podłączasz w panelu, bez programisty.</p><a href="#integracje">Poznaj integracje <span aria-hidden="true">↗</span></a></article>
  <article><svg viewBox="0 0 48 48" aria-hidden="true"><path d="M24 12C18 6 10 6 4 9v29c7-3 14-2 20 3 6-5 13-6 20-3V9c-6-3-14-3-20 3zm0 0v29M10 17c3-1 6 0 9 2m-9 5c3-1 6 0 9 2m10-7c3-2 6-3 9-2m-9 9c3-2 6-3 9-2"/></svg>
    <h3>Podpowiedzi tam, gdzie pracujesz</h3><p>Opisy dla Google z podglądem wyniku, podpowiedzi wagi i wymiarów paczki, gotowe warianty dla Twojej branży.</p><a href="#seo">SEO i marketing <span aria-hidden="true">↗</span></a></article>
  <article><svg viewBox="0 0 48 48" aria-hidden="true"><rect x="4" y="7" width="40" height="34" rx="4"/><path d="M4 16h40M10 11.5h.1m5 0h.1m5 0h.1M11 23h12v11H11zM29 24h8m-8 5h8m-8 5h5"/></svg>
    <h3>Dobry start od pierwszego dnia</h3><p>Wybierz szablon, dopasuj wygląd i zobacz, jak będzie wyglądał Twój sklep, zanim go opublikujesz.</p><a href="#szablony">Odkryj szablony <span aria-hidden="true">↗</span></a></article>
  </div></div></section>

<section class="section" id="faq"><div class="wrap"><h2 class="center">Najczęściej zadawane pytania</h2><div class="faq">${faq(noFee).map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}</div></div></section>

<section class="end"><div class="wrap"><h2>Twój kolejny krok<br>w e-commerce.</h2><p>Stwórz miejsce, w którym Twoja marka może się rozwijać.</p>
  <div class="actions"><a class="btn" href="${panel}/rejestracja">Załóż sklep ${ARROW}</a></div></div></section>
</main>
${siteFooter(d, 'home')}`;
}

// ---------------------------------------------------------------------------------------------- shared parts

/** The site's pages. On the home page section links stay "#…"; on the others they lead back to "/#…". */
export type LandingPage = 'home' | 'cennik' | 'kontakt';

/** Title and description of each sub-page (the home page has LANDING_TITLE / LANDING_DESCRIPTION). */
export const PAGE_META: Record<Exclude<LandingPage, 'home'>, { title: string; description: string }> = {
  cennik: { title: 'Cennik — plany sklepu internetowego | Sklepo',
    description: 'Plany Sklepo: ceny miesięczne i roczne, limity produktów i zespołu oraz szczegółowe porównanie funkcji każdego planu.' },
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

function siteHeader(d: LandingData, page: LandingPage): string {
  const panel = esc(d.panelUrl);
  const s = page === 'home' ? '' : '/';
  const cur = (p: LandingPage) => (page === p ? ' aria-current="page"' : '');
  const links = `<a href="${s}#platforma">Kreator</a><a href="${s}#szablony">Szablony</a><a href="${s}#funkcje">Funkcje</a><a href="${s}#integracje">Integracje</a><a href="/cennik"${cur('cennik')}>Cennik</a><a href="/kontakt"${cur('kontakt')}>Kontakt</a>`;
  return `<a class="skip" href="#main">Przejdź do treści</a>
<header class="nav"><div class="wrap navin">${brand()}
  <nav class="navlinks" aria-label="Menu główne">${links}</nav>
  <details class="menu"><summary aria-label="Menu"><span aria-hidden="true">☰</span></summary>
    <nav class="menulinks" aria-label="Menu główne (telefon)">${links}${d.signedIn ? '' : `<a href="${panel}/logowanie">Zaloguj się</a>`}</nav>
  </details>
  <div class="navcta">${d.signedIn
    ? `<a class="btn" href="${panel}/start">Przejdź do panelu ${ARROW}</a>`
    : `<a class="login" href="${panel}/logowanie">Zaloguj się</a><a class="btn" href="${panel}/rejestracja">Załóż sklep ${ARROW}</a>`}</div>
</div></header>`;
}

function siteFooter(d: LandingData, page: LandingPage): string {
  const panel = esc(d.panelUrl);
  const s = page === 'home' ? '' : '/';
  return `<footer><div class="wrap">
  <div class="foottop"><div><h2>Twój biznes. Twoje możliwości.</h2><p>Stwórz własny sklep i rozwijaj sprzedaż online.</p></div>
    <a class="btn white" href="${panel}/rejestracja">Załóż sklep ${ARROW}</a></div>
  <div class="footgrid"><div class="footintro">${brand(' light')}<p>Platforma e-commerce dla przedsiębiorców i marek, które chcą sprzedawać na własnych zasadach.</p></div>
  <nav aria-label="Platforma"><h3>Platforma</h3><a href="${s}#platforma">Kreator sklepów</a><a href="${s}#funkcje">Funkcjonalności</a><a href="${s}#szablony">Szablony sklepów</a><a href="${s}#seo">SEO i marketing</a><a href="${s}#integracje">Integracje</a><a href="/cennik">Cennik</a></nav>
  <nav aria-label="Branże"><h3>Branże</h3>${INDUSTRIES.map((i) => `<a href="${s}#branza-${i.code}">${esc(i.name)}</a>`).join('')}</nav>
  <nav aria-label="Pomoc"><h3>Pomoc</h3><a href="${s}#start">Jak zacząć</a><a href="${s}#faq">Najczęstsze pytania</a><a href="/kontakt">Kontakt</a></nav>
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
<section class="subhero"><div class="wrap"><span class="eyebrow">Kontakt</span><h1>Porozmawiajmy o<br>Twoim biznesie.</h1>
  <p>Masz pytania, potrzebujesz pomocy albo chcesz przenieść sklep do Sklepo? Napisz do nas — odpowiemy na podany adres e-mail.</p></div></section>
<section class="section contact"><div class="wrap contact-grid">
  <div class="channels"><h2>Jak możemy pomóc?</h2><p class="intro">Wybierz temat, a wiadomość trafi od razu do właściwej osoby w zespole.</p>
    <article class="channel">${ICONS.offer}<div><h3>Oferta i cennik</h3><p>Pomożemy dobrać plan do liczby produktów, zespołu i skali sprzedaży.</p>${write('OFFER', 'Zapytaj o ofertę')}<a href="/cennik">Zobacz cennik <span aria-hidden="true">↗</span></a></div></article>
    <article class="channel">${ICONS.support}<div><h3>Pomoc techniczna</h3><p>Masz sklep w Sklepo i coś nie działa? Opisz problem i podaj adres sklepu.</p>${write('SUPPORT', 'Zgłoś problem')}<a href="/#faq">Najczęstsze pytania <span aria-hidden="true">↗</span></a></div></article>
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
    <article>${ICONS.faq}<h3>Najczęstsze pytania</h3><p>Okres próbny, płatności, wysyłki, przepisy i domena.</p><a href="/#faq">Przejdź do pytań <span aria-hidden="true">↗</span></a></article>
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
