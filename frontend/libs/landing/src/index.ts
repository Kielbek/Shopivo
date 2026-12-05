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
  const trial = d.plans?.plans.reduce((m, p) => Math.max(m, p.trialDays), 0) ?? 0;
  /** No plan takes a share of sales (fees.transaction_bps = 0 everywhere) — only then the page says so. */
  const noFee = !!d.plans?.plans.length && d.plans.plans.every((p) => Number(p.entitlements['fees.transaction_bps'] ?? 0) === 0);
  const brand = (cls = '') => `<a class="brand${cls}" href="/" aria-label="Sklepo — strona główna"><span class="mark" aria-hidden="true"></span><span aria-hidden="true">sklepo.</span></a>`;
  return `<a class="skip" href="#main">Przejdź do treści</a>
<header class="nav"><div class="wrap navin">${brand()}
  <nav class="navlinks" aria-label="Menu główne"><a href="#platforma">Kreator</a><a href="#szablony">Szablony</a><a href="#funkcje">Funkcje</a><a href="#integracje">Integracje</a><a href="#cennik">Cennik</a><a href="#faq">Pytania</a></nav>
  <details class="menu"><summary aria-label="Menu"><span aria-hidden="true">☰</span></summary>
    <nav class="menulinks" aria-label="Menu główne (telefon)"><a href="#platforma">Kreator</a><a href="#szablony">Szablony</a><a href="#funkcje">Funkcje</a><a href="#integracje">Integracje</a><a href="#cennik">Cennik</a><a href="#faq">Pytania</a>${d.signedIn ? '' : `<a href="${panel}/logowanie">Zaloguj się</a>`}</nav>
  </details>
  <div class="navcta">${d.signedIn
    ? `<a class="btn" href="${panel}/start">Przejdź do panelu ${ARROW}</a>`
    : `<a class="login" href="${panel}/logowanie">Zaloguj się</a><a class="btn" href="${panel}/rejestracja">Załóż sklep ${ARROW}</a>`}</div>
</div></header>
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
  <p style="margin-top:14px">${noFee ? 'Bez prowizji od sprzedaży. ' : ''}Plan zmienisz w każdej chwili w panelu sklepu.</p></div>${pricing(d.plans, d.panelUrl)}</div></section>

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
<footer><div class="wrap">
  <div class="foottop"><div><h2>Twój biznes. Twoje możliwości.</h2><p>Stwórz własny sklep i rozwijaj sprzedaż online.</p></div>
    <a class="btn white" href="${panel}/rejestracja">Załóż sklep ${ARROW}</a></div>
  <div class="footgrid"><div class="footintro">${brand(' light')}<p>Platforma e-commerce dla przedsiębiorców i marek, które chcą sprzedawać na własnych zasadach.</p></div>
  <nav aria-label="Platforma"><h3>Platforma</h3><a href="#platforma">Kreator sklepów</a><a href="#funkcje">Funkcjonalności</a><a href="#szablony">Szablony sklepów</a><a href="#seo">SEO i marketing</a><a href="#integracje">Integracje</a><a href="#cennik">Cennik</a></nav>
  <nav aria-label="Branże"><h3>Branże</h3>${INDUSTRIES.map((i) => `<a href="#branza-${i.code}">${esc(i.name)}</a>`).join('')}</nav>
  <nav aria-label="Pomoc"><h3>Pomoc</h3><a href="#start">Jak zacząć</a><a href="#faq">Najczęstsze pytania</a></nav>
  <nav aria-label="Konto"><h3>Konto</h3><a href="${panel}/rejestracja">Załóż sklep</a>${d.signedIn ? `<a href="${panel}/start">Twój panel</a>` : `<a href="${panel}/logowanie">Zaloguj się</a>`}</nav></div>
  <div class="footbottom"><span>© ${new Date().getFullYear()} Sklepo</span><span class="lang">Polski · PL · PLN</span></div></div></footer>`;
}
