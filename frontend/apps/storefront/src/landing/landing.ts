import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import express from 'express';
import { loadAll } from '../engine/template-package';

/**
 * Sklepo's own home page, on the platform's main domain (`<platform-domain>`, `www.<platform-domain>`; `localhost` in
 * development) — store hosts never reach it. Everything on it is real: the plans and prices come from the plan
 * catalogue (`/api/v1/plans`), the templates from the template packages, the integrations are the ones the panel
 * offers, and every call to action opens the merchant panel (sign-up, sign-in).
 */
export interface LandingOptions {
  apiOrigin: string;
  /** e.g. `sklepo.pl` (SHOPIVO_PLATFORM_DOMAIN, the same value the backend uses for store subdomains). */
  platformDomain: string;
  /** The merchant panel, e.g. `https://panel.sklepo.pl`. */
  panelUrl: string;
  /** The storefront's static folder (holds `_sklepo/`). */
  staticDir: string;
}

export function isPlatformHost(hostname: string, platformDomain: string): boolean {
  const h = hostname.toLowerCase();
  return h === platformDomain || h === `www.${platformDomain}` || h === 'localhost' || h === '127.0.0.1';
}

interface PriceView { interval: 'MONTH' | 'YEAR'; currency: string; amountMinor: number; monthlyAmountMinor: number; }
interface PlanView { code: string; name: string; description: string | null; trialDays: number; prices: PriceView[]; entitlements: Record<string, string>; }
interface PlansResponse { plans: PlanView[]; entitlements: { key: string; label: string; kind: 'LIMIT' | 'FAIR_USE' | 'NUMBER' | 'FEATURE' }[]; vatRateBps: number; currency: string; }

/** Plans are cached for five minutes (the API itself is cached publicly for as long). */
const PLANS_TTL_MS = 5 * 60_000;

export function platformLanding(options: LandingOptions) {
  const router = express.Router();
  const templates = [...loadAll().values()].map((p) => ({ code: p.code.toLowerCase(), name: p.name, description: p.description }));
  const cssVersion = version(join(options.staticDir, '_sklepo', 'landing.css'), join(options.staticDir, '_sklepo', 'landing.js'));
  let plans: { at: number; data: PlansResponse | null } = { at: 0, data: null };

  async function loadPlans(): Promise<PlansResponse | null> {
    if (plans.data && Date.now() - plans.at < PLANS_TTL_MS) return plans.data;
    try {
      const r = await fetch(`${options.apiOrigin}/api/v1/plans`, { signal: AbortSignal.timeout(3_000) });
      if (!r.ok) throw new Error(String(r.status));
      plans = { at: Date.now(), data: (await r.json()) as PlansResponse };
    } catch {
      // Keep the last good list; without one the page shows a link to the panel instead of prices
      plans = { at: Date.now() - PLANS_TTL_MS + 30_000, data: plans.data };
    }
    return plans.data;
  }

  router.get('/', (req, res, next) => {
    if (!isPlatformHost(req.hostname, options.platformDomain)) return next();
    void (async () => {
      try {
        const host = req.get('host') ?? req.hostname;
        // Opened through the panel itself (its "/" in development): links stay on the same origin
        const panelUrl = hostOf(options.panelUrl) === host.toLowerCase() ? '' : options.panelUrl;
        const html = renderLanding({ plans: await loadPlans(), templates, panelUrl, cssVersion, origin: `${req.protocol}://${host}`,
          signedIn: hasPanelSession(req.headers.cookie) });
        // Varies with the visitor's panel session (the header shows "Przejdź do panelu"), so never shared
        res.setHeader('Cache-Control', 'private, no-cache');
        res.type('html').send(html);
      } catch (e) {
        next(e);
      }
    })();
  });
  return router;
}

function hostOf(url: string): string | null {
  try {
    return new URL(url).host.toLowerCase();
  } catch {
    return null;
  }
}

/**
 * Whether the visitor has a merchant panel session cookie (sent only when the page is opened on the panel's origin).
 * Only its presence is checked — it decides the header's link, never access to anything.
 */
function hasPanelSession(cookieHeader: string | undefined): boolean {
  return (cookieHeader ?? '').split(';').some((c) => /^\s*(__Host-)?shopivo_session=./.test(c));
}

/** Cache-busting version of the page's stylesheet and script. */
function version(...files: string[]): string {
  try {
    const h = createHash('sha256');
    for (const f of files) h.update(readFileSync(f));
    return h.digest('hex').slice(0, 10);
  } catch {
    return '0';
  }
}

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

export function renderLanding(d: { plans: PlansResponse | null; templates: { code: string; name: string; description: string }[]; panelUrl: string;
  cssVersion: string; origin: string; signedIn?: boolean }): string {
  const panel = esc(d.panelUrl);
  const trial = d.plans?.plans.reduce((m, p) => Math.max(m, p.trialDays), 0) ?? 0;
  /** No plan takes a share of sales (fees.transaction_bps = 0 everywhere) — only then the page says so. */
  const noFee = !!d.plans?.plans.length && d.plans.plans.every((p) => Number(p.entitlements['fees.transaction_bps'] ?? 0) === 0);
  const brand = (cls = '') => `<a class="brand${cls}" href="/" aria-label="Sklepo — strona główna"><span class="mark" aria-hidden="true"></span><span aria-hidden="true">sklepo.</span></a>`;
  const title = 'Sklepo — platforma e-commerce dla Twojej marki';
  const description = 'Załóż sklep internetowy w Sklepo: gotowe szablony z edytorem wyglądu, produkty i magazyn, zamówienia, zwroty, promocje, SEO oraz polskie płatności i kurierzy w jednym panelu.';
  return `<!doctype html>
<html lang="pl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title><meta name="description" content="${esc(description)}">
<link rel="canonical" href="${esc(d.origin)}/"><meta property="og:type" content="website"><meta property="og:title" content="${title}">
<meta property="og:description" content="${esc(description)}"><meta property="og:image" content="${esc(d.origin)}/_sklepo/hero.webp">
<meta name="theme-color" content="#ffffff"><link rel="icon" href="/_sklepo/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/_sklepo/landing.css?v=${d.cssVersion}"><script src="/_sklepo/landing.js?v=${d.cssVersion}" defer></script>
</head><body>
<a class="skip" href="#main">Przejdź do treści</a>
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

<section class="section soft" id="szablony"><div class="wrap"><div class="headrow"><div><span class="eyebrow">Szablony</span><h2>Piękne sklepy.<br>Różne historie.</h2>
  <p>Każdy szablon ma własny styl — od nagłówka po odliczanie do premiery. Zmienisz go w każdej chwili, a treści zostaną.</p></div>
  <a class="btn out" href="${panel}/rejestracja">Wypróbuj szablony ${ARROW}</a></div>
  <div class="tiles">${d.templates.map((t) => `<article class="tile"><img src="/_sklepo/szablony/${esc(t.code)}.webp" width="800" height="538" loading="lazy" alt="Strona główna sklepu w szablonie ${esc(t.name)}"><h3>${esc(t.name)}</h3><p>${esc(t.description)}</p></article>`).join('')}</div></div></section>

<section class="section" id="funkcje"><div class="wrap split reverse"><div class="copy"><span class="eyebrow">Zarządzanie sprzedażą</span><h2>Cała sprzedaż.<br>Jedno miejsce.</h2>
  <p>Od katalogu produktów przez obsługę zamówień po zwroty i faktury — codzienna praca sklepu w jednym panelu, także na telefonie.</p>
  <div class="checks"><span>Produkty, warianty i magazyn</span><span>Zamówienia i etykiety wysyłek</span><span>Zwroty i reklamacje</span><span>Klienci, opinie i newsletter</span><span>Promocje i kody rabatowe</span><span>Zespół z uprawnieniami</span></div>
  <a class="btn" href="${panel}/rejestracja">Załóż sklep ${ARROW}</a></div>
  <div class="visual"><img src="/_sklepo/dashboard.webp" width="1659" height="828" loading="lazy" alt="Panel sklepu na laptopie i lista zamówień na telefonie"></div></div></section>

<section class="section dark" id="seo"><div class="wrap split"><div class="copy"><span class="eyebrow">SEO i marketing</span><h2>Nie tylko otwórz sklep.<br>Daj się znaleźć.</h2>
  <p>Tytuły i opisy dla Google uzupełniają się same, a podgląd wyniku wyszukiwania widzisz przy każdym produkcie i kategorii. Mapa strony, przekierowania po zmianie adresu i pliki produktowe dla Google Zakupów, Ceneo i Facebooka działają od razu.</p>
  <div class="checks light"><span>Podgląd wyniku w Google</span><span>Przekierowania 301</span><span>Mapa strony i dane produktu</span><span>Feedy produktowe</span></div></div>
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

<section class="section" id="faq"><div class="wrap"><h2 class="center">Najczęściej zadawane pytania</h2><div class="faq">${faq(noFee).map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}</div></div></section>

<section class="end"><div class="wrap"><h2>Twój kolejny krok<br>w e-commerce.</h2><p>Stwórz miejsce, w którym Twoja marka może się rozwijać.</p>
  <div class="actions"><a class="btn white" href="${panel}/rejestracja">Załóż sklep ${ARROW}</a></div></div></section>
</main>
<footer><div class="wrap"><div class="footgrid"><div>${brand(' light')}<p>Platforma e-commerce dla przedsiębiorców i marek.</p></div>
  <div><h3>Platforma</h3><a href="#platforma">Edytor wyglądu</a><a href="#funkcje">Funkcje</a><a href="#seo">SEO i marketing</a><a href="#cennik">Cennik</a></div>
  <div><h3>Rozwiązania</h3><a href="#szablony">Szablony sklepów</a><a href="#integracje">Integracje</a><a href="#start">Jak zacząć</a></div>
  <div><h3>Konto</h3><a href="${panel}/rejestracja">Załóż sklep</a>${d.signedIn ? `<a href="${panel}/start">Twój panel</a>` : `<a href="${panel}/logowanie">Zaloguj się</a>`}<a href="#faq">Pytania</a></div></div>
  <div class="footbottom"><span>© ${new Date().getFullYear()} Sklepo</span><span>Polska · PLN</span></div></div></footer>
</body></html>`;
}
