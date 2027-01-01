import { PageEvent, pageEvent, trackingConfig, visitInfo, type VisitInfo, widenCsp } from './tracking';
import { catalogPages, MAX_PAGE, pageNumber, readCookie, safeDecode, validPreviewToken } from './request-utils';
import express from 'express';
import { BRANDS_URL, brandsDir } from './brands';
import { existsSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { TemplateRenderer, escapeHtml, formatMoney, type RenderContext } from './renderer';
import { LANGUAGE_NAMES, Translator, loadLocales, splitLanguage } from './i18n';
import { statusPage, type StatusKind } from './status-page';
import { faviconLinks } from './favicon';
import { parseRichText, plainText } from '@shopivo/shared-models';
import {
  ApiError, StoreApi, type ApiCart, type ApiAccountFull, type ApiCustomerOrder, type ApiReturn, type ApiSavedAddress, toCart, toCheckout, toOrder, toProduct, cartSuggestionsQuery, toProductDetail, shareLinks, toReviews, type ApiProductReviews, type TplReviews, type ApiAddress, type ApiCard, type ApiCheckoutOptions,
  type ApiBlogCategory, type ApiEntry, type ApiPage, type ApiPostCard, type ApiProduct, type ApiStore, type RequestInfo,
  blogCategoryUrl, prefsOf, accountMode, ordersPause, maintenancePause, platformNotice, blogTagUrl, lineImage, toFaq, toFaqPage, toContact, NO_CONTACT, type ApiContact, type TplContact, toPostCard, toPostImage, type ApiFaq, type TplFaqPage,
  toLoyalty, type ApiLoyalty,
} from './store-data';
import { LAYOUT_SECTIONS, loadAll, loadShared, templatesDir, type PageDoc, type PageType, type SectionDoc, type TemplatePackage } from './template-package';

/**
 * Storefront pages of stores whose template is a template package (templates/<name>/): rendered on the server from the
 * designer's HTML. Every other store — and every path not handled here (checkout, account, CMS pages…) — falls through
 * to the Angular storefront.
 */
export const CART_COOKIE = 'shopivo_cart';
/** The currency the visitor chose in the store (set by the store's script; not a secret). */
export const CURRENCY_COOKIE = 'shopivo_currency';
export const FAV_COOKIE = 'shopivo_fav';
/** Recently viewed products (ids, newest first, max 20): kept by the shop script, read here for „Dla Ciebie”. */
export const SEEN_COOKIE = 'shopivo_seen';
export const ORDER_COOKIE = 'shopivo_order';
const CUSTOMER_COOKIE = 'shopivo_customer';
/** Set by the age question of an 18+ store (Sklep i zakupy → Weryfikacja wieku) once the visitor says they are adults. */
const AGE_COOKIE = 'shopivo_age';
/** Template preview kept for the browser session while the visitor moves between pages. */
const DEMO_COOKIE = 'shopivo_template_demo';
/** The merchant's draft preview token (`?podglad=`), kept for the browser session so links inside the preview keep working. */
export const PREVIEW_COOKIE = 'shopivo_store_preview';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const SORTS = new Set(['NEWEST', 'BESTSELLERS', 'PRICE_ASC', 'PRICE_DESC', 'NAME', 'DISCOUNT']);
const PAGE_SIZES = new Set([12, 24, 36, 48]);

/** A file of the storefront runtime (shop.js, editor.js), from $SHOPIVO_RUNTIME's folder or the sources. */
function runtimeSource(file: string): string {
  const dir = process.env['SHOPIVO_RUNTIME'];
  const candidates = [dir ? join(dir, file) : null, join(process.cwd(), 'apps/storefront/src/engine/runtime', file), join(process.cwd(), 'runtime', file)];
  for (const c of candidates) if (c && existsSync(c)) return readFileSync(c, 'utf8');
  throw new Error(`Storefront runtime (${file}) not found; set SHOPIVO_RUNTIME to its folder`);
}

export const cookie = readCookie;

interface Route { type: PageType; slug?: string; post?: boolean; view?: string; number?: number; drops?: boolean; sale?: boolean; }

/** The store's template document (validated by the backend on save): pages and groups it changed. */
interface StoreDoc { design?: unknown; pages?: Partial<Record<PageType, PageDoc>>; groups?: { header?: PageDoc; footer?: PageDoc }; colors?: Record<string, string>; }

/** A new section as the template's own pages use it (texts, pictures, elements), or bare defaults if no page has one. */
export function sectionPreset(pkg: TemplatePackage, type: string): SectionDoc {
  for (const doc of [...Object.values(pkg.pages), pkg.groups.header, pkg.groups.footer]) {
    for (const s of Object.values(doc.sections)) if (s.type === type) return { ...s, disabled: undefined, schedule: undefined };
  }
  return { type, settings: {} };
}

function docsOf(doc: StoreDoc | null | undefined): RenderContext['docs'] {
  const ok = (d: unknown): d is PageDoc => !!d && typeof d === 'object' && Array.isArray((d as PageDoc).order)
    && !!(d as PageDoc).sections && typeof (d as PageDoc).sections === 'object';
  const pages: Partial<Record<PageType, PageDoc>> = {};
  for (const [k, v] of Object.entries(doc?.pages ?? {})) if (ok(v)) pages[k as PageType] = v;
  const colors = doc?.colors && typeof doc.colors === 'object' ? doc.colors : undefined;
  return { design: doc?.design, pages, header: ok(doc?.groups?.header) ? doc.groups.header : undefined, footer: ok(doc?.groups?.footer) ? doc.groups.footer : undefined, colors };
}

/** Account pages: path → view of the "auth" page (sign-in forms; signed-in customers go to /konto). */
const AUTH_VIEWS: Record<string, string> = {
  '/konto/logowanie': 'login', '/konto/rejestracja': 'register', '/konto/potwierdz': 'verify', '/konto/reset': 'reset_request',
  '/konto/nowe-haslo': 'reset',
};
/** Paths the Angular storefront still serves for template stores. */
const ANGULAR_ONLY = new Set<string>();
const ACCOUNT_TABS = ['zamowienia', 'punkty', 'zwroty', 'opinie', 'adresy', 'ustawienia'];
const ORDER_STATUS: Record<string, string> = {
  NEW: 'Przyjęte', PROCESSING: 'W realizacji', SHIPPED: 'Wysłane', COMPLETED: 'Zrealizowane', CANCELED: 'Anulowane',
};
const PAYMENT_STATUS: Record<string, string> = { UNPAID: 'Nieopłacone', PAID: 'Opłacone', REFUNDED: 'Zwrócone' };
/** What the customer sees about paying: cash on delivery is not "unpaid", it is paid to the courier on delivery. */
export function paymentLabel(o: { paymentStatus: string; paymentMethod?: string; status?: string }): string {
  if (o.paymentStatus === 'UNPAID' && o.status !== 'CANCELED') {
    if (o.paymentMethod === 'COD') return 'Płatność przy odbiorze';
    if (o.paymentMethod === 'BANK_TRANSFER') return 'Oczekuje na przelew';
  }
  return PAYMENT_STATUS[o.paymentStatus] ?? o.paymentStatus;
}
const RETURN_STATUS: Record<string, string> = { REQUESTED: 'Oczekuje', ACCEPTED: 'Przyjęte', REJECTED: 'Odrzucone', COMPLETED: 'Zakończone' };
const DATE = new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'long', year: 'numeric' });
const date = (iso: string | null) => (iso ? DATE.format(new Date(iso)) : '');

/** Paths this engine renders; null = not ours (Angular handles it). */
export function routeOf(path: string): Route | null {
  if (path === '/') return { type: 'index' };
  if (path === '/produkty' || path === '/szukaj') return { type: 'catalog' };
  // Announced drops (products with a later release date), the nearest first
  if (path === '/premiery') return { type: 'catalog', drops: true };
  // Products on sale (a lower price than before: compare-at price or a running timed promotion), the biggest discount first
  if (path === '/promocje') return { type: 'catalog', sale: true };
  if (path === '/koszyk') return { type: 'cart' };
  if (path === '/ulubione') return { type: 'favorites' };
  if (path === '/zamowienie') return { type: 'checkout' };
  if (path === '/zamowienie/potwierdzenie') return { type: 'order' };
  if (path === '/blog') return { type: 'blog' };
  if (path === '/faq') return { type: 'faq' };
  if (AUTH_VIEWS[path]) return { type: 'auth', view: AUTH_VIEWS[path] };
  if (path === '/konto') return { type: 'account' };
  if (path === '/newsletter') return { type: 'newsletter' };
  if (path === '/opinia') return { type: 'review' };
  // The contact page: the store's CMS page "kontakt" when it has one, otherwise a page with just the contact form
  if (path === '/kontakt') return { type: 'page', slug: 'kontakt' };
  const order = /^\/konto\/zamowienia\/(\d{1,9})$/.exec(path);
  if (order) return { type: 'account_order', number: Number(order[1]) };
  const m = /^\/(kategoria|produkt|strona|blog)\/([^/]+)$/.exec(path);
  if (m) {
    const slug = safeDecode(m[2]);
    const type: PageType = m[1] === 'kategoria' ? 'catalog' : m[1] === 'produkt' ? 'product' : 'page';
    return slug !== null && SLUG.test(slug) ? { type, slug, ...(m[1] === 'blog' ? { post: true } : {}) } : { type: 'not_found' };
  }
  return null;
}

/**
 * `demoHost`: the host of Sklepo's template demos (demo.<platform domain>). Only there a template preview (`?szablon=`) is
 * remembered for the following pages; on a store's own address it shows that one page, so the store never gets stuck
 * showing a template's example catalogue instead of its own products.
 */
export function templateEngine(apiOrigin: string, options: { demoHost?: string; previewFrameAncestors?: (req: express.Request) => string } = {}) {
  const demoHostname = options.demoHost?.toLowerCase() ?? null;
  const sticky = (req: express.Request) => !demoHostname || req.hostname.toLowerCase() === demoHostname;
  const packages = loadAll();
  const renderers = new Map<string, TemplateRenderer>();
  for (const p of packages.values()) renderers.set(p.code, new TemplateRenderer(p, `/_t/${p.code.toLowerCase()}/${p.version}`));
  const runtime: Record<string, string> = {};
  const router = express.Router();
  // Languages the templates are translated into; a page in one of them lives under its prefix (/en/koszyk)
  const locales = loadLocales();
  const languageOf = new WeakMap<express.Request, string>();
  router.use((req, _res, next) => {
    const { language, path } = splitLanguage(req.path, locales.keys());
    if (language) {
      const q = req.url.indexOf('?');
      req.url = path + (q >= 0 ? req.url.slice(q) : '');
      languageOf.set(req, language);
    }
    next();
  });
  /** The translator of this page, when it is in a language the store offers (null = Polish). */
  function translatorFor(store: ApiStore, language: string | null | undefined): Translator | null {
    const locale = language ? locales.get(language) : undefined;
    return locale && store.language === language ? new Translator(locale, store.phrases, '/' + language) : null;
  }
  /** This page in each of the store's languages (the switch in the footer). */
  function alternates(store: ApiStore, current: string, path: string, query: Record<string, unknown>) {
    const langs = (store.languages ?? ['pl']).filter((l) => l === 'pl' || locales.has(l));
    if (langs.length < 2) return [];
    const qs = new URLSearchParams(Object.entries(query).filter(([k, v]) => typeof v === 'string' && !['podglad', 'szablon', 'edycja'].includes(k)) as [string, string][]).toString();
    return langs.map((code) => ({ code, name: LANGUAGE_NAMES[code] ?? code, current: code === current,
      url: (code === 'pl' ? path : path === '/' ? '/' + code : '/' + code + path) + (qs ? '?' + qs : '') }));
  }
  // Relax framing only after the backend has verified the signed preview token, including cookie-based navigation.
  function allowPreviewFrame(req: express.Request, res: express.Response, store: ApiStore) {
    if (!store.preview || !options.previewFrameAncestors) return;
    const csp = res.getHeader('Content-Security-Policy');
    if (typeof csp === 'string') res.setHeader('Content-Security-Policy', csp.replace(/frame-ancestors[^;]*/, options.previewFrameAncestors(req)));
  }
  // Styles of the shared snippets (promotion note, drop box, discount code…); a template blends them in through --shop-* variables
  const sharedCss = loadShared().css;
  const sharedCssUrl = `/_shop/shared.css?v=${createHash('sha256').update(sharedCss).digest('hex').slice(0, 10)}`;
  router.get('/_shop/shared.css', (_req, res) => {
    res.type('text/css').setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.send(sharedCss);
  });

  // A store without a custom icon still gets a real, local favicon (not a missing browser request).
  const root = templatesDir();
  const favicon = root ? join(root, '_shared', 'favicon.svg') : null;
  if (favicon && existsSync(favicon)) router.get('/_shop/favicon.svg', (_req, res) => {
    res.type('image/svg+xml').setHeader('Cache-Control', 'public, max-age=86400');
    res.sendFile(favicon);
  });

  // Courier and payment operator logos at checkout (templates/_shared/brands)
  const brands = brandsDir();
  if (brands) router.use(BRANDS_URL, express.static(brands, { maxAge: '7d', index: false, redirect: false, dotfiles: 'deny' }));

  // Template files: versioned URLs, cached for a year. Only files inside the package's assets/ are reachable.
  for (const p of packages.values()) {
    const base = `/_t/${p.code.toLowerCase()}/${p.version}`;
    const css = p.styles.map((f) => readFileSync(join(p.dir, f), 'utf8')).join('\n').replaceAll('{{ASSETS}}', base);
    router.get(`${base}/styles.css`, (_req, res) => {
      res.type('text/css').setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      res.send(css);
    });
    router.use(base, express.static(join(p.dir, 'assets'), { maxAge: '1y', immutable: true, index: false, redirect: false, dotfiles: 'deny' }));
    // The same images under another version of this template (a panel or saved page built against the previous
    // release while servers roll over): served, but cached only briefly so they don't stick when the version moves.
    router.use(`/_t/${p.code.toLowerCase()}/:version`, express.static(join(p.dir, 'assets'), { maxAge: '1h', index: false, redirect: false, dotfiles: 'deny' }));
  }
  // The store's scripts: the page links them with a hash of their content (?v=…), so they are cached for a year and a
  // new release is fetched at once; an address without the current hash (an old page) is cached only briefly.
  const scriptVersion: Record<string, string> = {};
  const scriptUrl = (url: string, file: string) => {
    runtime[file] ??= runtimeSource(file);
    scriptVersion[file] ??= createHash('sha256').update(runtime[file]).digest('hex').slice(0, 10);
    return `${url}?v=${scriptVersion[file]}`;
  };
  for (const [url, file] of [['/_shop/runtime.js', 'shop.js'], ['/_shop/editor.js', 'editor.js']]) {
    router.get(url, (req, res) => {
      scriptUrl(url, file);
      res.type('text/javascript').setHeader('Cache-Control', req.query['v'] === scriptVersion[file] ? 'public, max-age=31536000, immutable' : 'public, max-age=300');
      res.send(runtime[file]);
    });
  }

  /** The page being rendered: the request itself, or another path of the same store (partial re-renders). */
  interface Target { path: string; query: Record<string, unknown>; language?: string | null; }

  function requestInfo(req: express.Request, t: Target): RequestInfo {
    // `?podglad=TOKEN` starts (or replaces) the preview, a bare `?podglad=` ends it; without it the session's token applies.
    // The backend checks the signed token (store, expiry) on every call: the cookie only saves retyping it.
    const asked = t.query['podglad'];
    const kept = asked === undefined ? cookie(req.headers.cookie, PREVIEW_COOKIE) : null;
    const value = typeof asked === 'string' ? asked : kept;
    const preview = validPreviewToken(value) ? value : null;
    const cart = cookie(req.headers.cookie, CART_COOKIE);
    const customer = cookie(req.headers.cookie, CUSTOMER_COOKIE);
    const order = cookie(req.headers.cookie, ORDER_COOKIE);
    const token = (v: string | null) => (v && /^[A-Za-z0-9_-]{16,200}$/.test(v) ? v : null);
    const currency = cookie(req.headers.cookie, CURRENCY_COOKIE);
    return { host: req.hostname, proto: req.protocol, ip: req.ip ?? '', preview, cartToken: token(cart), customer: token(customer), orderToken: token(order),
      demo: preview ? null : demoOf(req, t), currency: currency && /^[A-Z]{3}$/.test(currency) ? currency : null,
      language: t.language !== undefined ? t.language : languageOf.get(req) ?? null };
  }

  /** `?szablon=CODE` (or the session cookie it set) of a template this engine has; `?szablon=` or a store preview ends it. */
  function demoOf(req: express.Request, t: Target): string | null {
    const asked = typeof t.query['szablon'] === 'string' ? t.query['szablon'] : null;
    const code = (asked ?? (sticky(req) ? cookie(req.headers.cookie, DEMO_COOKIE) : null) ?? '').toUpperCase();
    return /^[A-Z]{2,20}$/.test(code) && renderers.has(code) ? code : null;
  }

  /** Remembers or ends the template preview and the store's draft preview for the following pages. */
  function keepDemo(req: express.Request, res: express.Response, info: { demo?: string | null; preview: string | null }) {
    const asked = req.query['szablon'];
    const previewAsked = req.query['podglad'];
    if (typeof previewAsked === 'string') {
      if (info.preview) res.cookie(PREVIEW_COOKIE, info.preview, { httpOnly: true, sameSite: 'lax', secure: req.secure, path: '/' });
      else if (cookie(req.headers.cookie, PREVIEW_COOKIE)) res.clearCookie(PREVIEW_COOKIE, { path: '/' });
    }
    if (!sticky(req)) {
      // A store's own address: a preview left over from before never sticks to it
      if (cookie(req.headers.cookie, DEMO_COOKIE)) res.clearCookie(DEMO_COOKIE, { path: '/' });
    } else if (typeof asked === 'string' || info.preview) {
      if (info.demo) res.cookie(DEMO_COOKIE, info.demo, { httpOnly: true, sameSite: 'lax', secure: req.secure, path: '/' });
      else if (cookie(req.headers.cookie, DEMO_COOKIE)) res.clearCookie(DEMO_COOKIE, { path: '/' });
    }
  }

  /** The store's template, when it is a package this engine has. */
  async function storeFor(api: StoreApi): Promise<{ store: ApiStore; renderer: TemplateRenderer }> {
    const store = await api.get<ApiStore>('/store');
    const renderer = renderers.get((store.theme?.code ?? '').toUpperCase());
    // Every store is on a template package (the backend maps retired codes); a missing one is a deployment error
    if (!renderer) throw new Error(`Brak pakietu szablonu ${store.theme?.code}`);
    return { store, renderer };
  }

  type PageResult = { type: PageType; data: Record<string, unknown>; title: string; status: number; redirect?: string };

  /** Signed-out visitors go to the sign-in page and come back here afterwards. */
  const toLogin = (t: Target): PageResult => ({
    type: 'auth', data: {}, title: '', status: 302, redirect: '/konto/logowanie?powrot=' + encodeURIComponent(t.path + (t.query['zakladka'] ? `?zakladka=${t.query['zakladka']}` : '')),
  });

  /** The merchant's template editor (draft preview token + `edycja=1`): account pages get sample data instead of a sign-in redirect. */
  const sampleAccount = (store: ApiStore, t: Target) => t.query['edycja'] === '1' && !!store.preview && !!store.panelOrigin;

  /**
   * Sample customer data for the editor preview: a fictional customer (example.com address) with orders made of the store's
   * own products, so the merchant sees the account pages in their template. Never shown to shoppers, nothing is stored.
   */
  async function sampleData(api: StoreApi, store: ApiStore) {
    const page = await api.optional<ApiPage<ApiCard>>('/products?page=0&size=3', { items: [], page: 0, size: 3, totalItems: 0, totalPages: 0 });
    const cards = page.items.length ? page.items : [{ id: 'przyklad', name: 'Przykładowy produkt', priceMinor: 9900, imageUrl: null } as ApiCard];
    const currency = store.currency || 'PLN';
    const day = 86_400_000;
    const at = (days: number) => new Date(Date.now() - days * day).toISOString();
    const items = (n: number) => cards.slice(0, n).map((c, i) => ({ id: `przyklad-${i + 1}`, name: c.name, variantTitle: null, quantity: i === 0 ? 2 : 1,
      lineTotalMinor: c.priceMinor * (i === 0 ? 2 : 1), imageUrl: c.imageUrl }));
    const address = { name: 'Klient Przykładowy', line1: 'ul. Przykładowa 1', line2: null, postalCode: '00-001', city: 'Warszawa' };
    const order = (number: number, days: number, status: string, paymentStatus: string, n: number): ApiCustomerOrder => {
      const lines = items(n);
      const subtotal = lines.reduce((sum, l) => sum + l.lineTotalMinor, 0);
      return { number, createdAt: at(days), status, paymentStatus, paymentMethod: 'ONLINE', currency, subtotalMinor: subtotal, shippingMinor: 1499,
        paymentFeeMinor: 0, totalMinor: subtotal + 1499, shippingMethodName: 'Kurier', trackingNumber: status === 'SHIPPED' ? 'PRZYKLAD-123' : null,
        shippingAddress: address, items: lines };
    };
    const orders = [order(1002, 2, 'SHIPPED', 'PAID', 3), order(1001, 30, 'COMPLETED', 'PAID', 1)];
    return {
      account: { id: 'przyklad', email: 'klient@example.com', firstName: 'Klient', lastName: 'Przykładowy', phone: null, emailVerified: true } as ApiAccountFull,
      orders,
      reviews: cards[0].id !== 'przyklad' ? [{ orderNumber: 1001, productId: cards[0].id, name: cards[0].name, imageUrl: cards[0].imageUrl }] : [],
      returns: [{ number: 1, orderNumber: 1001, kind: 'WITHDRAWAL', status: 'REQUESTED', merchantNote: null, createdAt: at(5),
        items: [{ name: cards[0].name, quantity: 1, imageUrl: cards[0].imageUrl }] }] as ApiReturn[],
      addresses: [{ id: 'przyklad', company: null, phone: null, isDefault: true, ...address }] as ApiSavedAddress[],
      returnOptions: { kinds: ['WITHDRAWAL', 'COMPLAINT'], returnable: Object.fromEntries(orders[0].items.map((i) => [i.id, i.quantity])) },
    };
  }

  type PendingReview = { orderNumber: number; productId: string; name: string; imageUrl?: string | null };

  const ordersPerPage = 10;
  const aftersalePerPage = 6;
  type HistoryFilter = { query: string; status: string; statuses: string[] };
  function historyUrl(page: number, filter?: HistoryFilter, tab = 'zamowienia'): string {
    const params = new URLSearchParams();
    if (tab === 'zwroty') params.set('zakladka', tab);
    if (filter?.query) params.set('szukaj', filter.query);
    if (filter?.status) params.set('status', filter.status);
    if (page > 1) params.set('strona', String(page));
    return params.size ? '/konto?' + params : '/konto';
  }
  type Written = { number: number; productId: string; name: string; rating: number; status: string;
    body: string | null; reply: string | null; createdAt: string; photos?: string[] };

  function accountPage(account: ApiAccountFull, tab: string, orders: ApiCustomerOrder[], reviews: PendingReview[],
    returns: ApiReturn[], addresses: ApiSavedAddress[], prefix = '', reviewsOn = true, loyalty: ApiLoyalty | null = null, currency = 'PLN', orderPage = 1,
    filter?: HistoryFilter, reviewTotal = reviews.length, reviewOffset = 0, written?: Written[]): PageResult {
    const history = historyUrl(orderPage, filter, tab);
    const orderLink = (n: number) => '/konto/zamowienia/' + n + history.slice('/konto'.length);
    const claims = tab === 'zwroty';
    const statuses = claims ? RETURN_STATUS : ORDER_STATUS;
    const listed = claims ? returns.length : orders.length;
    const reviewLink = (offset: number) => '/konto?zakladka=opinie&od=' + offset;
    if (!reviewsOn) reviews = [];
    const points = loyalty?.enabled ? loyalty : null;
    if (tab === 'punkty' && !points) tab = 'zamowienia';
    return {
      type: 'account', status: 200, title: 'Moje konto', data: {
        account: {
          tab, email: account.email, first_name: account.firstName, last_name: account.lastName, phone: account.phone ?? '',
          tabs: [['zamowienia', 'Zamówienia'], ['punkty', 'Punkty'], ['zwroty', 'Zwroty i reklamacje'], ['opinie', 'Opinie'], ['adresy', 'Adresy'], ['ustawienia', 'Ustawienia']]
            // „Do oceny” only while the store collects reviews (Sklep i zakupy → Zwroty i opinie)
            .filter(([id]) => (id !== 'opinie' || reviewsOn) && (id !== 'punkty' || !!points))
            .map(([id, label]) => ({ id, label: id === 'opinie' && reviewTotal ? `${label} (${reviewTotal})` : label, url: id === 'zamowienia' ? '/konto' : `/konto?zakladka=${id}`, current: id === tab })),
          showing_written: !!written,
          written: written?.slice(0, 6).map(r => ({ ...r, date: date(r.createdAt), product_id: r.productId, order_number: r.number,
            order_name: prefix + r.number, status_label: r.status === 'APPROVED' ? 'Opublikowana' : r.status === 'REJECTED' ? 'Odrzucona' : 'W moderacji' })),
          written_previous: written && reviewOffset ? reviewLink(Math.max(0, reviewOffset - 6)) + '&widok=wystawione' : null,
          written_next: written && written.length > 6 ? reviewLink(reviewOffset + 6) + '&widok=wystawione' : null,
          review_total: reviewTotal,
          review_offset: reviewOffset,
          review_end: reviewOffset + reviews.length,
          review_previous: reviewOffset > 0 ? reviewLink(Math.max(0, reviewOffset - aftersalePerPage)) : null,
          review_next: reviewOffset + reviews.length < reviewTotal ? reviewLink(reviewOffset + reviews.length) : null,
          order_filter: filter && (filter.query || filter.status || orderPage > 1 || listed > 1) ? {
            claims,
            query: filter.query, status: filter.status, active: !!(filter.query || filter.status),
            options: Object.keys(statuses).filter(code => filter.statuses.includes(code) || filter.status === code)
              .map(code => ({ code, label: statuses[code] })),
          } : null,
          order_page: orderPage,
          newer_orders: orderPage > 1 ? historyUrl(orderPage - 1, filter, tab) : null,
          older_orders: listed > (claims ? aftersalePerPage : ordersPerPage) && orderPage < MAX_PAGE ? historyUrl(orderPage + 1, filter, tab) : null,
          orders: orders.slice(0, ordersPerPage).map((o) => ({ number: o.number, name: prefix + o.number, url: orderLink(o.number), date: date(o.createdAt), status: ORDER_STATUS[o.status] ?? o.status,
            payment: paymentLabel(o), payment_code: o.paymentStatus, total: o.totalMinor, currency: o.currency,
            cases: (o.cases ?? []).map(c => ({
              number: c.number, kind: c.kind === 'WITHDRAWAL' ? 'Zwrot' : 'Reklamacja',
              status: RETURN_STATUS[c.status] ?? c.status, has_reply: c.hasReply,
            })),
            search_products: filter ? null : o.items.map(i => [i.name, i.variantTitle].join(' ')).join(' '),
            item_count: o.items.reduce((n, i) => n + i.quantity, 0), more: Math.max(0, o.items.length - 4),
            items: o.items.slice(0, 4).map((i) => ({ name: i.name, variant_title: i.variantTitle, quantity: i.quantity, image: lineImage(i.imageUrl, i.name) })) })),
          reviews: reviews.map((r) => ({ order_number: r.orderNumber, order_name: prefix + r.orderNumber, product_id: r.productId, name: r.name, image: lineImage(r.imageUrl, r.name) })),
          returns: returns.slice(0, aftersalePerPage).map((r) => ({ number: r.number, kind: r.kind === 'WITHDRAWAL' ? 'Zwrot' : 'Reklamacja', order_number: r.orderNumber, order_name: prefix + r.orderNumber,
            order_url: orderLink(r.orderNumber), date: date(r.createdAt), status: RETURN_STATUS[r.status] ?? r.status, status_code: r.status,
            reason: r.reason, value: r.valueMinor, currency: r.currency ?? currency,
            decision_date: date(r.decidedAt ?? null), completion_date: date(r.completedAt ?? null),
            lines: r.items.map(i => ({ name: i.name, variant_title: i.variantTitle, quantity: i.quantity, value: i.lineValueMinor, image: lineImage(i.imageUrl, i.name) })),
            merchant_note: r.merchantNote, items: r.items.map((i) => `${i.quantity} × ${i.name}`).join(', ') })),
          addresses: addresses.map((a) => ({ id: a.id, name: a.name, company: a.company, line1: a.line1, line2: a.line2, postal_code: a.postalCode,
            city: a.city, phone: a.phone, is_default: a.isDefault })),
          loyalty: points ? toLoyalty(points, currency, prefix) : null,
        },
      },
    };
  }

  type ReturnOptions = {
    kinds: string[];
    returnable: Record<string, number>; netAmounts?: Record<string, number>; withdrawalDeadline?: string | null;
    cases?: { orderItemId: string; number: number; kind: string; status: string; quantity: number; reply: string | null }[];
  };

  function accountOrderPage(o: ApiCustomerOrder, options: ReturnOptions, prefix: string, reviewsEnabled: boolean, back = '/konto'): PageResult {
    // A return can cover several lines. Only the first occurrence owns the fragment ID.
    const linkedCases = new Set<number>();
    function caseAnchor(number: number) {
      if (linkedCases.has(number)) return null;
      linkedCases.add(number);
      return 'zgloszenie-' + number;
    }
    return {
      type: 'account_order', status: 200, title: `Zamówienie nr ${prefix}${o.number}`, data: {
        account_order: {
          number: o.number, name: prefix + o.number, date: date(o.createdAt), status: ORDER_STATUS[o.status] ?? o.status, status_code: o.status,
          payment: paymentLabel(o), payment_code: o.paymentStatus, awaiting_online: o.paymentMethod === 'ONLINE' && o.paymentStatus === 'UNPAID' && o.status !== 'CANCELED',
          payment_method: o.paymentMethod, reviews_enabled: reviewsEnabled,
          discount: o.discountMinor ?? 0, discount_code: o.discountCode ?? null,
          pickup_point: o.pickupPoint ?? null,
          back, points: o.points, tracking_url: o.trackingUrl?.startsWith('https://') ? o.trackingUrl : null,
          withdrawal_days: options.withdrawalDeadline && options.kinds.includes('WITHDRAWAL')
            ? Math.max(0, Math.ceil((Date.parse(options.withdrawalDeadline) - Date.now()) / 86400000)) : null,
          steps: ['NEW', 'PROCESSING', 'SHIPPED', 'COMPLETED'].filter(k => k !== 'SHIPPED' || o.shippingMethodName || o.status === 'SHIPPED')
            .map((key, index, list) => ({ label: ORDER_STATUS[key], current: key === o.status, reached: index <= list.indexOf(o.status) })),
          reorder: o.items.some(i => !!i.variantId),
          tracking: o.trackingNumber, currency: o.currency, subtotal: o.subtotalMinor, shipping: o.shippingMinor, shipping_method: o.shippingMethodName,
          payment_fee: o.paymentFeeMinor, gift_fee: o.giftFeeMinor ?? 0, gift_wrap_fee: o.giftWrapFeeMinor ?? 0, total: o.totalMinor,
          gift_card: o.giftCardMinor ?? 0, amount_due: o.totalMinor - (o.giftCardMinor ?? 0),
          address: o.shippingAddress ? { name: o.shippingAddress.name, line1: o.shippingAddress.line1, line2: o.shippingAddress.line2,
            postal_code: o.shippingAddress.postalCode, city: o.shippingAddress.city } : null,
          items: o.items.map((i) => ({ id: i.id, variant_id: i.variantId, net: options.netAmounts?.[i.id], name: i.name, variant_title: i.variantTitle, quantity: i.quantity, line_total: i.lineTotalMinor,
            image: lineImage(i.imageUrl, i.name),
            cases: (options.cases ?? []).filter(c => c.orderItemId === i.id).map(c => ({
              number: c.number, kind: c.kind === 'WITHDRAWAL' ? 'Zwrot' : 'Reklamacja',
              status: RETURN_STATUS[c.status] ?? c.status, quantity: c.quantity, reply: c.reply,
              anchor: caseAnchor(c.number),
            })),
            returnable: options.returnable[i.id] ?? 0, choices: Array.from({ length: (options.returnable[i.id] ?? 0) + 1 }, (_, n) => n) })),
          return_kinds: options.kinds, can_return: options.kinds.length > 0 && Object.values(options.returnable).some((n) => n > 0),
          withdrawal: options.kinds.includes('WITHDRAWAL'),
        },
      },
    };
  }

  // The account supports 200 items. The public catalogue accepts 60 IDs per request.
  async function savedCards(api: StoreApi, ids: string[]) {
    const batches: Promise<ApiCard[]>[] = [];
    for (let i = 0; i < ids.length; i += 60) {
      batches.push(api.get<ApiCard[]>('/product-cards?ids=' + ids.slice(i, i + 60).join(',')));
    }
    const byId = new Map((await Promise.all(batches)).flat().map(card => [card.id, card]));
    return ids.flatMap(id => byId.get(id) ?? []);
  }

  async function pageData(api: StoreApi, store: ApiStore, route: Route, req: express.Request, t: Target, cartPromise: Promise<ApiCart | null>, wishlist: Promise<string[] | null>): Promise<PageResult> {
    // Konta klientów: „Wyłączone” — the store has no sign-in, registration or account pages
    if ((route.type === 'auth' || route.type === 'account' || route.type === 'account_order' || route.type === 'favorites') && accountMode(store) === 'DISABLED') {
      return { type: 'not_found', data: {}, title: 'Nie znaleziono strony', status: 404 };
    }
    switch (route.type) {
      case 'auth': {
        if (route.view === 'login' || route.view === 'register') {
          if (await api.account()) return { type: 'auth', data: {}, title: '', status: 302, redirect: '/konto' };
        }
        const titles: Record<string, string> = { login: 'Logowanie', register: 'Załóż konto', verify: 'Potwierdź konto', reset_request: 'Nie pamiętasz hasła?', reset: 'Ustaw nowe hasło' };
        // "Zaloguj się przez Google": only with the store's own keys configured; ?blad= after a failed attempt
        const back = typeof t.query['powrot'] === 'string' && /^\/(?!\/)[A-Za-z0-9/_\-.?=&%]{0,200}$/.test(t.query['powrot']) ? t.query['powrot'] : '/konto';
        const errors: Record<string, string> = {
          google: 'Nie udało się zalogować przez Google. Spróbuj ponownie albo zaloguj się e-mailem.',
          'google-anulowano': 'Logowanie przez Google zostało przerwane.',
          'google-inne-konto': 'To konto w sklepie jest połączone z innym kontem Google.',
          'google-email': 'Konto Google nie ma potwierdzonego adresu e-mail.',
        };
        const error = typeof t.query['blad'] === 'string' ? errors[t.query['blad']] ?? null : null;
        return { type: 'auth', status: 200, title: titles[route.view!], data: { auth: { view: route.view, captcha_site_key: store.captchaSiteKey ?? null,
          // Template preview (?szablon=): the button as the template shows it; the runtime explains that nothing logs in here
          google: api.isDemo ? '#podglad-google' : store.googleSignIn ? `/api/v1/storefront/account/google/start?powrot=${encodeURIComponent(back)}` : null, error } } };
      }
      case 'account': {
        const tab = typeof t.query['zakladka'] === 'string' && ACCOUNT_TABS.includes(t.query['zakladka'])
          && (t.query['zakladka'] !== 'opinie' || prefsOf(store).aftersale.reviewsEnabled) ? t.query['zakladka'] : 'zamowienia';
        // The template editor: no customer is signed in there, so the page is shown with labelled sample data
        if (sampleAccount(store, t)) {
          const s = await sampleData(api, store);
          return accountPage(s.account, tab, s.orders, s.reviews, s.returns, s.addresses, prefsOf(store).checkout.orderPrefix, prefsOf(store).aftersale.reviewsEnabled);
        }
        const account = await api.account<ApiAccountFull>();
        if (!account) return toLogin(t);
        // One extra row tells us whether an older page exists without counting the entire history.
        const reviewOffset = tab === 'opinie' && typeof t.query['od'] === 'string' && /^\d{1,9}$/.test(t.query['od']) ? Number(t.query['od']) : 0;
        const orderPage = tab === 'zamowienia' || tab === 'zwroty' ? pageNumber(t.query['strona']) : 1;
        const query = typeof t.query['szukaj'] === 'string' ? t.query['szukaj'].trim().slice(0, 120) : '';
        const status = typeof t.query['status'] === 'string' && Object.hasOwn(tab === 'zwroty' ? RETURN_STATUS : ORDER_STATUS, t.query['status']) ? t.query['status'] : '';
        const prefix = prefsOf(store).checkout.orderPrefix;
        const pageSize = tab === 'zwroty' ? aftersalePerPage : ordersPerPage;
        const params = new URLSearchParams({ limit: String(pageSize + 1), offset: String((orderPage - 1) * pageSize) });
        let term = query.replace(/^#(?=\d)/, '');
        if (prefix && term.startsWith(prefix) && /^\d+$/.test(term.slice(prefix.length))) term = term.slice(prefix.length);
        if (term) params.set('q', term);
        if (status) params.set('status', status);
        const showWritten = tab === 'opinie' && prefsOf(store).aftersale.reviewsEnabled && t.query['widok'] === 'wystawione';
        const [history, pending, cases, addresses, loyalty, written] = await Promise.all([
          tab === 'zamowienia' ? api.get<{ orders: ApiCustomerOrder[]; statuses: string[] }>('/account/orders/history?' + params) : null,
          prefsOf(store).aftersale.reviewsEnabled
            ? api.get<{ items: PendingReview[]; total: number }>(`/account/reviews/pending/page?offset=${reviewOffset}&limit=${tab === 'opinie' && !showWritten ? aftersalePerPage : 0}`)
            : { items: [], total: 0 },
          tab === 'zwroty' ? api.get<{ items: ApiReturn[]; statuses: string[] }>('/account/returns/history?' + params) : null,
          tab === 'adresy' ? api.get<ApiSavedAddress[]>('/account/addresses') : Promise.resolve([]),
          api.optional<ApiLoyalty | null>('/account/loyalty', null),
          showWritten ? api.get<Written[]>('/account/reviews/written?offset=' + reviewOffset) : undefined,
        ]);
        const orders = history?.orders ?? [];
        const statuses = (history ?? cases)?.statuses;
        const filter = statuses ? { query, status, statuses } : undefined;
        if (orderPage > 1 && !(cases?.items.length || orders.length)) {
          return { type: 'account', data: {}, title: '', status: 302, redirect: historyUrl(1, filter, tab) };
        }
        if (reviewOffset && !showWritten && !pending.items.length) {
          return { type: 'account', data: {}, title: '', status: 302, redirect: '/konto?zakladka=opinie' };
        }
        return accountPage(account, tab, orders, pending.items, cases?.items ?? [], addresses, prefsOf(store).checkout.orderPrefix, prefsOf(store).aftersale.reviewsEnabled,
          // Loyalty thresholds and personal codes use the main currency, even when browsing in another one.
          loyalty, store.currencies?.[0] || store.currency || 'PLN', orderPage, filter, pending.total, reviewOffset, written);
      }
      case 'account_order': {
        if (sampleAccount(store, t)) {
          const s = await sampleData(api, store);
          return accountOrderPage({ ...s.orders[0], number: route.number! }, s.returnOptions, prefsOf(store).checkout.orderPrefix, prefsOf(store).aftersale.reviewsEnabled);
        }
        if (!(await api.account())) return toLogin(t);
        let o: ApiCustomerOrder;
        try {
          o = await api.get<ApiCustomerOrder>(`/account/orders/${route.number}`);
        } catch (e) {
          if (e instanceof ApiError && (e.status === 404 || e.status === 400)) return { type: 'not_found', data: {}, title: 'Nie znaleziono zamówienia', status: 404 };
          throw e;
        }
        const options = await api.optional<ReturnOptions>(`/account/orders/${o.number}/return-options`, { kinds: [], returnable: {} });
        const originTab = t.query['zakladka'] === 'zwroty' ? 'zwroty' : 'zamowienia';
        const status = t.query['status'];
        const back = historyUrl(pageNumber(t.query['strona']), {
          query: typeof t.query['szukaj'] === 'string' ? t.query['szukaj'].slice(0, 120) : '',
          status: typeof status === 'string' && Object.hasOwn(originTab === 'zwroty' ? RETURN_STATUS : ORDER_STATUS, status) ? status : '',
          statuses: [],
        }, originTab);
        return accountOrderPage(o, options, prefsOf(store).checkout.orderPrefix, prefsOf(store).aftersale.reviewsEnabled, back);
      }
      case 'review':
        // The invitation is loaded in the browser: its token (from the e-mail link fragment) never reaches this server
        return { type: 'review', status: 200, title: 'Oceń zakupy', data: {} };
      case 'newsletter':
        return { type: 'newsletter', status: 200, title: 'Newsletter', data: { newsletter: { action: t.query['wypisz'] === '1' ? 'unsubscribe' : 'confirm' } } };
      case 'catalog': {
        const query = t.query;
        const q = typeof query['q'] === 'string' ? query['q'].trim().slice(0, 100) : '';
        const fromQuery = typeof query['kategoria'] === 'string' && SLUG.test(query['kategoria']) ? query['kategoria'] : '';
        const slug = route.slug ?? fromQuery;
        const category = slug ? store.categories.find((c) => c.slug === slug) : null;
        if (slug && !category) return { type: 'not_found', data: {}, title: 'Nie znaleziono strony', status: 404 };
        const sort = typeof query['sort'] === 'string' && SORTS.has(query['sort']) ? query['sort'] : '';
        // ?promocja=<id>: the products of one timed promotion (campaign banner button)
        const promotion = typeof query['promocja'] === 'string' && UUID.test(query['promocja']) ? query['promocja'] : '';
        const sale = !!route.sale || query['promocje'] === 'tak' || !!promotion;
        // Filters: ?cena_od / ?cena_do in złote (as the customer sees prices), ?dostepne=tak, ?marka=<brand slug>
        const zl = (v: unknown) => {
          const n = typeof v === 'string' && /^\d{1,7}([.,]\d{1,2})?$/.test(v.trim()) ? Math.round(Number(v.trim().replace(',', '.')) * 100) : null;
          return n === null || Number.isNaN(n) ? null : n;
        };
        const priceFrom = zl(query['cena_od']);
        const priceTo = zl(query['cena_do']);
        const available = query['dostepne'] === 'tak';
        const brand = typeof query['marka'] === 'string' && SLUG.test(query['marka']) && query['marka'].length <= 140 ? query['marka'] : '';
        const page = pageNumber(query['strona']);
        // the store's page length (Sklep i zakupy → Katalog); without ?sort the API uses the store's default order
        const size = PAGE_SIZES.has(prefsOf(store).catalog.pageSize) ? prefsOf(store).catalog.pageSize : 12;
        const params = new URLSearchParams({ page: String(page - 1), size: String(size) });
        if (q) params.set('q', q);
        if (slug) params.set('kategoria', slug);
        if (sort) params.set('sort', sort);
        if (promotion) params.set('promocja', promotion);
        else if (sale) params.set('promocje', 'true');
        if (route.drops) params.set('premiery', 'true');
        if (priceFrom !== null) params.set('cena_od', String(priceFrom));
        if (priceTo !== null) params.set('cena_do', String(priceTo));
        if (available) params.set('dostepne', 'true');
        if (brand) params.set('marka', brand);
        // products on sale: the biggest discount first unless the customer picked an order
        if (sale && !sort) params.set('sort', 'DISCOUNT');
        const [result, brands] = await Promise.all([
          api.get<ApiPage<ApiCard>>('/products?' + params),
          // brands with products on sale: the brand filter (hidden when the store has none)
          api.optional<{ slug: string; name: string }[]>('/brands', []),
        ]);
        const urlFor = (n: number) => {
          const u = new URLSearchParams();
          if (q) u.set('q', q);
          if (fromQuery && !route.slug) u.set('kategoria', fromQuery);
          if (sort) u.set('sort', sort);
          if (promotion) u.set('promocja', promotion);
          else if (sale && !route.sale) u.set('promocje', 'tak');
          if (priceFrom !== null) u.set('cena_od', String(priceFrom / 100));
          if (priceTo !== null) u.set('cena_do', String(priceTo / 100));
          if (available) u.set('dostepne', 'tak');
          if (brand) u.set('marka', brand);
          if (n > 1) u.set('strona', String(n));
          const s = u.toString();
          return t.path + (s ? '?' + s : '');
        };
        const totalPages = Math.min(result.totalPages, MAX_PAGE);
        const clearUrl = (() => {
          const u = new URLSearchParams();
          if (q) u.set('q', q);
          if (fromQuery && !route.slug) u.set('kategoria', fromQuery);
          if (sort) u.set('sort', sort);
          if (promotion) u.set('promocja', promotion);
          else if (sale && !route.sale) u.set('promocje', 'tak');
          const s = u.toString();
          return t.path + (s ? '?' + s : '');
        })();
        return {
          type: 'catalog', status: 200,
          title: route.drops ? 'Premiery' : sale ? 'Promocje' : category?.name ?? (q ? `Wyniki: ${q}` : 'Wszystkie produkty'),
          data: {
            catalog: {
              items: result.items.map(toProduct), total: result.totalItems, page, total_pages: totalPages, q,
              // sort: the customer's choice ('' = none); default_sort: the store's order shown without one (Sklep i zakupy → Katalog)
              pagination: catalogPages(page, totalPages, urlFor), promotion_id: promotion || null,
              sort, default_sort: sale ? 'DISCOUNT' : prefsOf(store).catalog.defaultSort, sale, drops: !!route.drops,
              // active filters (prices in złote, as typed): templates can show them in their filter form
              // active: how many are set (the filter panel opens and shows the count); clear_url: the list without them
              filters: {
                price_from: priceFrom === null ? null : priceFrom / 100, price_to: priceTo === null ? null : priceTo / 100, available, brand: brand || null,
                active: (priceFrom !== null ? 1 : 0) + (priceTo !== null ? 1 : 0) + (available ? 1 : 0) + (brand ? 1 : 0),
                clear_url: clearUrl,
              },
              brands: brands.map((b) => ({ slug: b.slug, name: b.name, selected: b.slug === brand })),
              category: slug,
              // the list of drops: templates title it like a category (their catalogue has no own heading for it)
              category_name: route.drops ? 'Premiery' : category?.name ?? null,
              prev_url: page > 1 ? urlFor(page - 1) : null, next_url: page < totalPages ? urlFor(page + 1) : null,
            },
          },
        };
      }
      case 'product': {
        let product: ApiProduct;
        try {
          product = await api.get<ApiProduct>('/products/' + encodeURIComponent(route.slug!));
        } catch (e) {
          if (e instanceof ApiError && e.status === 404) return { type: 'not_found', data: {}, title: 'Nie znaleziono produktu', status: 404 };
          throw e;
        }
        // ?opinie=N: the page of reviews (10 each), in the store's order (Sklep i zakupy → Zwroty i opinie)
        const reviewPage = Math.min(500, Math.max(1, Number.parseInt(String(t.query['opinie'] ?? '1'), 10) || 1));
        const [related, reviews, together] = await Promise.all([
          api.optional<ApiCard[]>(`/products/${encodeURIComponent(product.slug)}/similar?limit=4`, []),
          prefsOf(store).aftersale.reviewsEnabled
            ? api.optional<ApiProductReviews | null>(`/products/${encodeURIComponent(product.slug)}/reviews?page=${reviewPage - 1}`, null)
            : Promise.resolve(null),
          // „Często kupowane razem” (Sklep i zakupy → Katalog): only pairs from the store's own orders
          prefsOf(store).catalog.boughtTogether === true
            ? api.optional<ApiCard[]>(`/products/${encodeURIComponent(product.slug)}/bought-together?limit=3`, [])
            : Promise.resolve([] as ApiCard[]),
        ]);
        // ?wariant=<id> (links from Google Shopping, Ceneo, Meta): that variant is chosen on the page
        const wanted = typeof t.query['wariant'] === 'string' && UUID.test(t.query['wariant']) ? t.query['wariant'] : null;
        const base = toProductDetail(product, wanted);
        const origin = `${req.protocol}://${req.hostname}`;
        const share = shareLinks(store, origin + '/produkt/' + encodeURIComponent(product.slug), product.name,
          base.images[0] ? origin + base.images[0].w1200 : null);
        const detail = { ...base, share, bought_together: together.map(toProduct), reviews: reviews ? toReviews(reviews, '/produkt/' + encodeURIComponent(product.slug)) : null };
        return { type: 'product', status: 200, title: product.seoTitle || product.name, data: { product: detail, related: related.map(toProduct) } };
      }
      case 'favorites': {
        const ids = await wishlist;
        if (!ids && !api.isDemo && !sampleAccount(store, t)) return toLogin(t);
        const cards = await savedCards(api, ids ?? []);
        return { type: 'favorites', status: 200, title: 'Ulubione', data: { favorites: cards.map(toProduct) } };
      }
      case 'cart':
        return { type: 'cart', status: 200, title: 'Koszyk', data: {} };
      case 'checkout': {
        const [options, account, cart] = await Promise.all([
          api.isDemo ? Promise.resolve<ApiCheckoutOptions>({ shippingMethods: [], paymentMethods: [] })
            : api.get<ApiCheckoutOptions>('/checkout/options'), api.account(), cartPromise]);
        if (cart?.excludedVariantIds?.length && cart.lines.every(line => cart.excludedVariantIds!.includes(line.variantId))) {
          return { type: 'cart', data: {}, title: '', status: 302, redirect: '/koszyk' };
        }
        // Przerwa w zamówieniach: no checkout; the cart says why (the template preview shows the form as it is)
        if (ordersPause(store) && !demoOf(req, t) && !sampleAccount(store, t)) return { type: 'cart', data: {}, title: '', status: 302, redirect: '/koszyk' };
        // Konta klientów: „Wymagane” — only signed-in customers order (the template preview shows the form as it is)
        if (!account && accountMode(store) === 'REQUIRED' && !demoOf(req, t) && !sampleAccount(store, t)) return toLogin(t);
        const address = account ? (await api.optional<ApiAddress[]>('/account/addresses', [])).find((a) => a.isDefault) ?? null : null;
        return {
          type: 'checkout', status: 200, title: 'Zamówienie', data: {
            checkout: {
              ...toCheckout(options, cart?.requiresShipping ?? true, t.language ?? null), captcha_site_key: store.captchaSiteKey ?? null,
              customer: account ? { email: account.email, first_name: account.firstName, last_name: account.lastName, phone: account.phone ?? '',
                line1: address ? address.line1 + (address.line2 ? ', ' + address.line2 : '') : '', postal_code: address?.postalCode ?? '', city: address?.city ?? '' } : null,
            },
          },
        };
      }
      case 'order': {
        const order = await api.order();
        return { type: 'order', status: 200, title: 'Potwierdzenie zamówienia', data: { order: order ? toOrder(order, prefsOf(store).checkout.orderPrefix) : null } };
      }
      case 'page': {
        const qs = req.originalUrl.includes('?') ? req.originalUrl.slice(req.originalUrl.indexOf('?')) : '';
        // Kontakt and FAQ are built-in pages with their own editors: old links (/strona/kontakt, /strona/faq) lead there
        if (!route.post && route.slug === 'faq') return { type: 'page', status: 301, title: '', data: {}, redirect: '/faq' + qs };
        if (!route.post && route.slug === 'kontakt' && t.path !== '/kontakt') return { type: 'page', status: 301, title: '', data: {}, redirect: '/kontakt' + qs };
        if (route.post && store.blogEnabled === false) return { type: 'not_found', data: {}, title: 'Nie znaleziono strony', status: 404 };
        // The contact page: only the settings from the panel (Strony i blog → Kontakt)
        if (!route.post && route.slug === 'kontakt') {
          const contact = toContact(await api.optional<ApiContact>('/contact', NO_CONTACT));
          return { type: 'page', status: 200, title: contact.title, data: { contact, entry: { kind: 'page', title: contact.title, slug: 'kontakt', blocks: [], faq: toFaq([]) } } };
        }
        let entry: ApiEntry;
        try {
          entry = await api.get<ApiEntry>(`/${route.post ? 'posts' : 'pages'}/${encodeURIComponent(route.slug!)}`);
        } catch (e) {
          if (e instanceof ApiError && e.status === 404) return { type: 'not_found', data: {}, title: 'Nie znaleziono strony', status: 404 };
          throw e;
        }
        if (entry.kind !== 'POST') {
          return {
            type: 'page', status: 200, title: entry.seoTitle || entry.title, data: {
              entry: { kind: 'page', title: entry.title, slug: entry.slug, excerpt: entry.excerpt,
                published_at: entry.publishedAt, blocks: parseRichText(entry.body), faq: toFaq(parseRichText(entry.body)), seo_description: entry.seoDescription },
            },
          };
        }
        // Photos resolve to the post's own images, product cards to the store's live products; anything else is left out
        const images = new Map((entry.images ?? []).map((i) => [i.id.toLowerCase(), i]));
        const parsed = parseRichText(entry.body);
        const productIds = [...new Set([...parsed.flatMap((b) => (b.type === 'product' ? [b.id] : [])), ...(entry.relatedProductIds ?? []).map((id) => id.toLowerCase())])]
          .filter((id) => UUID.test(id)).slice(0, 60);
        const cards = productIds.length ? await api.optional<ApiCard[]>('/product-cards?ids=' + productIds.join(','), []) : [];
        const products = new Map(cards.map((c) => [c.id.toLowerCase(), toProduct(c)]));
        const blocks = parsed.flatMap((b): unknown[] => {
          if (b.type === 'image') {
            const image = toPostImage(images.get(b.id), entry.title);
            return image ? [{ type: 'image', image: { ...image, alt: b.alt || image.alt }, caption: b.caption, wide: b.wide }] : [];
          }
          if (b.type === 'product') {
            const product = products.get(b.id);
            return product ? [{ type: 'product', product }] : [];
          }
          return [b];
        });
        const inText = new Set(parsed.flatMap((b) => (b.type === 'product' ? [b.id] : [])));
        return {
          type: 'page', status: 200, title: entry.seoTitle || entry.title, data: {
            entry: {
              kind: 'post', title: entry.title, slug: entry.slug, excerpt: entry.excerpt, published_at: entry.publishedAt, updated_at: entry.updatedAt,
              blocks, seo_description: entry.seoDescription, cover: toPostImage(entry.cover, entry.title),
              category: entry.category ? { name: entry.category.name, url: blogCategoryUrl(entry.category.slug) } : null,
              author: entry.authorName ?? null, tags: (entry.tags ?? []).map((tag) => ({ name: tag, url: blogTagUrl(tag) })),
              reading_minutes: entry.readingMinutes ?? null,
              // Recommended under the article: the related list without the ones already shown in the text
              related: (entry.relatedProductIds ?? []).map((id) => id.toLowerCase()).filter((id) => !inText.has(id)).flatMap((id) => products.get(id) ?? []),
              more_posts: (entry.morePosts ?? []).map(toPostCard),
            },
          },
        };
      }
      case 'blog': {
        // The merchant switched the blog off: no blog in the store at all
        if (store.blogEnabled === false) return { type: 'not_found', status: 404, title: 'Nie znaleziono strony', data: {} };
        const page = pageNumber(t.query['strona']);
        const category = typeof t.query['kategoria'] === 'string' && SLUG.test(t.query['kategoria']) ? t.query['kategoria'] : null;
        const tag = typeof t.query['tag'] === 'string' && t.query['tag'].trim() && t.query['tag'].length <= 30 ? t.query['tag'].trim() : null;
        const filter = (category ? `&category=${encodeURIComponent(category)}` : '') + (tag ? `&tag=${encodeURIComponent(tag)}` : '');
        const [posts, categories] = await Promise.all([
          api.get<ApiPage<ApiPostCard>>(`/posts?page=${page - 1}&size=12${filter}`),
          api.optional<ApiBlogCategory[]>('/blog-categories', []),
        ]);
        const active = categories.find((c) => c.slug === category) ?? null;
        const urlFor = (n: number) => {
          const q = [category ? `kategoria=${encodeURIComponent(category)}` : '', tag ? `tag=${encodeURIComponent(tag)}` : '', n > 1 ? `strona=${n}` : ''].filter(Boolean).join('&');
          return '/blog' + (q ? '?' + q : '');
        };
        return {
          type: 'blog', status: 200, title: active ? `Blog: ${active.name}` : tag ? `Blog: #${tag}` : 'Blog', data: {
            blog: {
              posts: posts.items.map(toPostCard), total: posts.totalItems,
              categories: categories.map((c) => ({ name: c.name, url: blogCategoryUrl(c.slug), posts: c.posts, active: c.slug === category })),
              all_url: '/blog', category: active ? { name: active.name, url: blogCategoryUrl(active.slug) } : null, tag,
              filtered: !!(category || tag), page, total_pages: posts.totalPages,
              prev_url: page > 1 ? urlFor(page - 1) : null, next_url: page < posts.totalPages ? urlFor(page + 1) : null,
            },
          },
        };
      }
      case 'faq': {
        // Switched off or no visible question: no FAQ page (and no links to it)
        if (!store.faq) return { type: 'not_found', status: 404, title: 'Nie znaleziono strony', data: {} };
        const faq = await api.optional<ApiFaq | null>('/faq', null);
        if (!faq || !faq.items.length) return { type: 'not_found', status: 404, title: 'Nie znaleziono strony', data: {} };
        return { type: 'faq', status: 200, title: faq.title, data: { faq: toFaqPage(faq) } };
      }
      case 'not_found':
        return { type: 'not_found', status: 404, title: 'Nie znaleziono strony', data: {} };
      default:
        return { type: 'index', status: 200, title: '', data: {} };
    }
  }

  function head(pkg: TemplatePackage, store: ApiStore, title: string, req: express.Request, noindex: boolean, extra: string,
    og: { type?: string; image?: string | null } = {}, tr: Translator | null = null, languages: { code: string; url: string }[] = []): string {
    const base = `/_t/${pkg.code.toLowerCase()}/${pkg.version}`;
    const full = title ? `${title} – ${store.name}` : store.name;
    const origin = `${req.protocol}://${req.hostname}`;
    const canonical = origin + (tr ? tr.url(req.path) : req.path);
    return [
      `<title>${escapeHtml(full)}</title>`,
      `<link rel="canonical" href="${escapeHtml(canonical)}">`,
      // The same page in the store's other languages (search engines show the customer's one); Polish is the default
      ...(noindex ? [] : languages.map((l) => `<link rel="alternate" hreflang="${l.code}" href="${escapeHtml(origin + l.url)}">`)),
      ...(noindex || !languages.length ? [] : [`<link rel="alternate" hreflang="x-default" href="${escapeHtml(origin + languages[0].url)}">`]),
      // the store's own browser icon (Ustawienia → Ogólne → Ikona sklepu), the same in every template
      // (PNG first, SVG last: browsers that read SVG icons take it, the others and the iPhone home screen use the PNG)
      faviconLinks(store.favicon) || (favicon && existsSync(favicon) ? '<link rel="icon" type="image/svg+xml" href="/_shop/favicon.svg">' : ''),
      `<meta property="og:title" content="${escapeHtml(full)}"><meta property="og:type" content="${og.type ?? 'website'}"><meta property="og:url" content="${escapeHtml(canonical)}">`,
      og.image ? `<meta property="og:image" content="${escapeHtml(og.image)}"><meta name="twitter:card" content="summary_large_image">` : '',
      noindex ? '<meta name="robots" content="noindex, nofollow">' : '',
      // Ownership proof for Google Search Console / Bing Webmaster Tools (the API sends it for the live store only)
      store.verification?.google ? `<meta name="google-site-verification" content="${escapeHtml(store.verification.google)}">` : '',
      store.verification?.bing ? `<meta name="msvalidate.01" content="${escapeHtml(store.verification.bing)}">` : '',
      `<link rel="stylesheet" href="${sharedCssUrl}">`,
      `<link rel="stylesheet" href="${base}/styles.css">`,
      extra,
    ].filter(Boolean).join('\n');
  }

  /**
   * Przerwa w zamówieniach: a bar at the top of every page (drawn by the engine, the same in every template) and the
   * checkout buttons shown as unavailable.
   */
  function withPauseBar(html: string, pause: { message: string; resumes: string | null } | null): string {
    if (!pause) return html;
    const bar = '<div class="shop-pause" role="status"><p>' + escapeHtml(pause.message)
      + (pause.resumes ? ` <strong>Zamówienia przyjmujemy znów od ${escapeHtml(pause.resumes)}.</strong>` : '') + '</p></div>';
    return html.replace(/<body\b[^>]*>/i, (m) => m.replace(/class="/, 'class="shop-paused ') .replace(/^<body(?![^>]*class=)/, '<body class="shop-paused"') + bar);
  }

  /**
   * 18+ store: until the visitor confirms their age (cookie), every page opens with the question over it. Drawn by the
   * engine like the cookie banner; the shop script answers it. Not in the template preview or the editor.
   */
  function withAgeGate(html: string, store: ApiStore): string {
    const box = '<div class="shop-age" role="dialog" aria-modal="true" aria-labelledby="shop-age-h" aria-describedby="shop-age-d" data-shop-age>'
      + '<div class="shop-age__box"><span class="shop-age__badge" aria-hidden="true">18+</span>'
      + '<h2 id="shop-age-h" class="shop-age__title">Masz ukończone 18 lat?</h2>'
      + `<p id="shop-age-d" class="shop-age__text">${escapeHtml(store.name)} sprzedaje produkty przeznaczone wyłącznie dla osób pełnoletnich.</p>`
      + '<div class="shop-age__actions"><button type="button" class="shop-age__btn shop-age__btn--yes" data-shop-age-yes>Tak, mam 18 lat</button>'
      + '<button type="button" class="shop-age__btn" data-shop-age-no>Nie</button></div>'
      + '<p class="shop-age__sorry" data-shop-age-sorry role="alert" hidden>Przepraszamy, ten sklep jest dostępny tylko dla osób pełnoletnich.</p>'
      + '</div></div>';
    return html.replace(/<body\b[^>]*>/i, (m) => m.replace(/class="/, 'class="shop-age-locked ').replace(/^<body(?![^>]*class=)/, '<body class="shop-age-locked"') + box);
  }

  /**
   * Products this page recommends (slug → SIMILAR or TOGETHER, on a product page): the shop script remembers a click on one
   * and sends the source with „Dodaj do koszyka”, so the panel counts orders from recommendations. Cart suggestions carry
   * data-shop-rec in their snippet instead (they are also drawn in the cart drawer).
   */
  function recommendedSlugs(type: string, data: Record<string, unknown>): Record<string, string> | null {
    if (type !== 'product') return null;
    const recs: Record<string, string> = {};
    for (const p of (data['related'] as { slug?: string }[] | undefined) ?? []) if (p.slug) recs[p.slug] = 'SIMILAR';
    const product = data['product'] as { bought_together?: { slug?: string }[] } | undefined;
    for (const p of product?.bought_together ?? []) if (p.slug) recs[p.slug] = 'TOGETHER';
    return recs;
  }

  function footer(pkg: TemplatePackage, store: ApiStore, editing = false, demo: string | null = null, event: PageEvent | null = null, drawers = false,
      visit: VisitInfo | null = null, recs: Record<string, string> | null = null, seen: string | null = null, tr: Translator | null = null, saved: string[] | null = null, checkoutLines?: string): string {
    const base = `/_t/${pkg.code.toLowerCase()}/${pkg.version}`;
    const tracking = editing || demo ? null : trackingConfig(store.tracking);
    const config = JSON.stringify({ currency: store.currency, cartCookie: CART_COOKIE, checkoutLines, favCookie: FAV_COOKIE, saved, accountsDisabled: accountMode(store) === 'DISABLED', orderCookie: ORDER_COOKIE, demo, drawers,
      ...(visit && !editing && !demo ? { visit } : {}),
      ...(recs && !editing && !demo && Object.keys(recs).length ? { recs } : {}),
      // the product of this page joins the visitor's recently viewed (not in the editor or a template demo)
      ...(seen && !editing && !demo ? { seen, seenCookie: SEEN_COOKIE } : {}),
      ...(tracking ? { tracking, event } : {}),
      // the page's language: the script's messages, its links and the API calls follow it
      ...(tr ? { language: tr.locale.language, prefix: tr.prefix, messages: tr.runtime() } : {}) })
      .replace(/</g, '\\u003c');
    return [
      ...(demo ? ['<div role="note" style="position:fixed;left:50%;bottom:12px;z-index:2147483000;transform:translateX(-50%);max-width:calc(100vw - 24px);'
        + 'border-radius:999px;background:#111;color:#fff;padding:6px 14px;font:600 11px/1.4 system-ui,sans-serif;white-space:nowrap;box-shadow:0 6px 24px #0004">'
        + 'Podgląd szablonu · <a href="/?szablon=" target="_top" style="color:#fff;text-decoration:underline">Zamknij</a></div>'] : []),
      `<script type="application/json" id="shop-config">${config}</script>`,
      `<script src="${scriptUrl('/_shop/runtime.js', 'shop.js')}" defer></script>`,
      // The merchant edits in the panel's preview: the editor overlay, talking only to the panel's origin
      ...(editing && store.panelOrigin ? [
        `<script type="application/json" id="shop-editor-config">${JSON.stringify({ panelOrigin: store.panelOrigin }).replace(/</g, '\\u003c')}</script>`,
        `<script src="${scriptUrl('/_shop/editor.js', 'editor.js')}" defer></script>`] : []),
      ...pkg.scripts.map((s) => `<script src="${base}/${encodeURIComponent(s)}" defer></script>`),
    ].join('\n');
  }

  // The same store, preview and sales checks apply to suggestions and full pages.
  async function openStore(req: express.Request, route: Route, t: Target) {
    const info = requestInfo(req, t);
    const api = new StoreApi(apiOrigin, info);
    const { store, renderer } = await storeFor(api);
    if (!store.open && !store.preview) throw new StoreClosed(store.name, store.favicon ?? null);
    // The subscription ended: only the after-sales pages (account, order status, returns, legal pages, contact, FAQ)
    if (!store.preview && store.sales === 'CLOSED') throw new SalesStopped('ended', store);
    if (!store.preview && store.sales === 'AFTER_SALES' && !AFTER_SALES_PAGES.has(route.type)) throw new SalesStopped('paused', store);
    return { info, api, store, renderer };
  }

  router.get('/_shop/search', async (req, res, next) => {
    res.set('Cache-Control', 'private, no-store').set('X-Robots-Tag', 'noindex');
    const q = typeof req.query['q'] === 'string' ? req.query['q'].trim() : '';
    if (q.length < 2 || q.length > 100) return res.json([]);
    try {
      const language = typeof req.query['lang'] === 'string' && locales.has(req.query['lang']) ? req.query['lang'] : null;
      const { api, store } = await openStore(req, { type: 'catalog' }, { path: '/szukaj', query: req.query, language });
      const tr = translatorFor(store, language);
      const result = await api.get<ApiPage<ApiCard>>('/products?' + new URLSearchParams({ q, page: '0', size: '5' }));
      return res.json(result.items.slice(0, 5).map(card => {
        const product = toProduct(card);
        return {
          name: product.name, url: tr ? tr.url(product.url) : product.url, image: product.image?.w400,
          price: formatMoney(product.price, product.currency, tr?.locale.language),
          range: product.has_range, soldOut: product.sold_out, release: !!product.release,
        };
      }));
    } catch (error) {
      return next(error);
    }
  });

  async function context(req: express.Request, route: Route, t: Target = { path: req.path, query: req.query }) {
    const { info, api, store, renderer } = await openStore(req, route, t);
    const cartPromise = api.cart();
    const wishlist = !info.customer || api.isDemo || accountMode(store) === 'DISABLED' || sampleAccount(store, t)
      ? Promise.resolve(null)
      : route.type === 'favorites'
        ? api.expected<string[] | null>('/account/wishlist', null, [401, 403])
        : api.optional<string[] | null>('/account/wishlist', null);
    const [page, cart, saved, template] = await Promise.all([pageData(api, store, route, req, t, cartPromise, wishlist), cartPromise, wishlist,
      api.expected<{ code: string; doc: StoreDoc }>('/template', { code: '', doc: {} })]);
    // „Pasuje do Twojego koszyka” (cart page and drawer): needs the cart's products, so after it
    const suggest = page.type === 'cart' && page.status === 200 ? cartSuggestionsQuery(store, cart) : null;
    if (suggest) page.data = { ...page.data, suggestions: (await api.optional<ApiCard[]>(suggest, [])).map(toProduct) };
    const favs = saved?.slice(0, 15) ?? [];
    const signals = [...new Set([...(cart?.lines ?? []).map((l) => l.productId), ...favs])].slice(0, 30);
    // … and, weighing less, the recently viewed products (newest first; on a product page that product leads)
    const current = page.type === 'product' ? (page.data['product'] as { id?: string } | undefined)?.id : undefined;
    const seen = api.isDemo ? [] : (cookie(req.headers.cookie, SEEN_COOKIE) ?? '').split(',').filter((id) => UUID.test(id));
    const viewed = [...new Set([...(current && UUID.test(current) ? [current] : []), ...seen])].slice(0, 20);
    const ctx: RenderContext = {
      pkg: renderer.pkg, api, store, pageType: page.type, page: page.data, signals, viewed, cart: toCart(cart, store.currency, page.type === 'checkout'), head: '', footer: '',
      docs: docsOf(template.doc), editing: t.query['edycja'] === '1' && store.preview && !!store.panelOrigin,
    };
    // In another language: its texts, its switch; the editor always shows the store in Polish
    const tr = ctx.editing ? null : translatorFor(store, info.language);
    if (tr) {
      ctx.language = tr.locale.language;
      if (typeof page.title === 'string') page.title = tr.t(page.title);
    }
    ctx.languages = ctx.editing ? [] : alternates(store, tr ? tr.locale.language : 'pl', t.path, t.query);
    return { ctx, renderer, page, info, tr, saved };
  }

  // Editor: one section of the template on its own, with its default content and the store's data — the live fallback
  // of the "Dodaj sekcję" thumbnails (and the source of the WebP previews in templates/<name>/assets/previews/).
  // Preview token or template demo required; no header, footer or editor overlay.
  router.get('/_shop/editor/section', (req, res, next) => {
    const type = typeof req.query['type'] === 'string' ? req.query['type'] : '';
    if (!/^[a-z0-9_-]{1,60}$/.test(type) || type.startsWith('main-') || LAYOUT_SECTIONS.has(type)) {
      res.status(400).end();
      return;
    }
    void (async () => {
      try {
        const c = await context(req, { type: 'index' });
        // The merchant's own store (preview token) or a template's demo (?szablon=, public demo data — the previews
        // shipped with the template are made from it)
        if (!c || (!c.ctx.store.preview && !c.info.demo)) {
          res.status(403).end();
          return;
        }
        const { ctx, renderer } = c;
        if (!renderer.pkg.sections.has(type)) {
          res.status(404).end();
          return;
        }
        const empty = { sections: {}, order: [] };
        ctx.docs = { pages: { index: { sections: { preview: sectionPreset(renderer.pkg, type) }, order: ['preview'] } }, header: empty, footer: empty,
          colors: ctx.docs?.colors, design: ctx.docs?.design };
        // As in the editor: a section waiting for its content (a countdown without a date…) shows a placeholder, not nothing
        ctx.editing = true;
        allowPreviewFrame(req, res, ctx.store);
        ctx.head = head(renderer.pkg, ctx.store, '', req, true, '<style>html{scrollbar-width:none}html::-webkit-scrollbar{display:none}</style>') + renderer.colorStyle(ctx);
        ctx.footer = footer(renderer.pkg, ctx.store, false);
        res.setHeader('Cache-Control', 'private, no-store');
        res.setHeader('X-Robots-Tag', 'noindex, nofollow');
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.send(await renderer.renderPage(ctx));
      } catch (e) {
        next(e);
      }
    })();
  });

  // Browsers, bookmarks and search engines that ask for /favicon.ico get the store's own icon (the PNG made from it)
  router.get('/favicon.ico', (req, res, next) => {
    void (async () => {
      try {
        const { store } = await storeFor(new StoreApi(apiOrigin, requestInfo(req, { path: '/', query: {} })));
        const png = store.favicon?.['w400'];
        res.setHeader('Cache-Control', 'public, max-age=300');
        if (png && /^(\/(?!\/)|https:\/\/)/.test(png)) return res.redirect(302, png);
        res.status(404).end();
      } catch (e) {
        next(e);
      }
    })();
  });

  // Pages
  router.get('/{*path}', (req, res, next) => {
    // Unknown paths of a template store get the template's 404 page; files (Angular bundles, images) and the pages still
    // served by the Angular app (/opinia — review invitations) go on.
    const route = routeOf(req.path) ?? (/\.[a-z0-9]{1,8}$/i.test(req.path) || req.path.startsWith('/api/') || req.path.startsWith('/_shop/') || ANGULAR_ONLY.has(req.path)
      ? null : { type: 'not_found' as PageType });
    if (!route) return next();
    void (async () => {
      try {
        const c = await context(req, route);
        if (!c) return next();
        const { ctx, renderer, page, info, tr, saved } = c;
        allowPreviewFrame(req, res, ctx.store);
        // /en/… of a store that does not sell in English (any more): the same page in Polish
        if (languageOf.get(req) && !tr && !ctx.editing) {
          res.setHeader('Cache-Control', 'private, no-store');
          return res.redirect(302, req.url);
        }
        const local = (path: string) => (tr ? tr.url(path) : path);
        // Before a 404: a redirect the merchant set up (or created automatically when a URL changed)
        if (page.status === 404) {
          const r = await ctx.api.optional<{ location?: string } | null>(`/redirect?path=${encodeURIComponent(req.path)}`, null);
          const location = r?.location;
          if (typeof location === 'string' && /^\/(?!\/)/.test(location) && !location.includes('\\')) return res.redirect(301, local(location));
        }
        if (page.redirect) {
          res.setHeader('Cache-Control', 'private, no-store');
          return res.redirect(302, local(page.redirect));
        }
        let ld = '';
        if (page.type === 'product') {
          const p = page.data['product'] as ReturnType<typeof toProductDetail>;
          const r = (page.data['product'] as { reviews?: TplReviews | null }).reviews;
          ld = `<script type="application/ld+json">${JSON.stringify({
            '@context': 'https://schema.org', '@type': 'Product', name: p.name, description: plainText(p.description, 5000),
            image: p.images.map((i) => `${req.protocol}://${req.hostname}${i.w1200}`),
            offers: { '@type': 'Offer', priceCurrency: p.currency, price: (p.price / 100).toFixed(2),
              availability: p.available ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock' },
            // Only real, approved reviews of verified buyers
            ...(r && r.count > 0 ? { aggregateRating: { '@type': 'AggregateRating', ratingValue: r.average, reviewCount: r.count, bestRating: 5, worstRating: 1 } } : {}),
          }).replace(/</g, '\\u003c')}</script>`;
          const desc = (p.seo_description || plainText(p.description, 300) || p.name).slice(0, 300);
          ld += `\n<meta name="description" content="${escapeHtml(desc)}">`;
        }
        const noindex = !!info.preview || !!info.demo || page.status === 404 || (page.type === 'catalog' && !!req.query['q'])
          || ['checkout', 'order', 'cart', 'favorites', 'auth', 'account', 'account_order', 'newsletter', 'review'].includes(page.type);
        const og: { type?: string; image?: string | null } = {};
        if (page.type === 'product') {
          // the main photo when the product is shared (Facebook, Messenger, WhatsApp read og:image)
          const first = (page.data['product'] as ReturnType<typeof toProductDetail>).images[0];
          if (first) og.image = `${req.protocol}://${req.hostname}${first.w1200}`;
        }
        if (page.type === 'page') {
          const e = page.data['entry'] as { kind: string; title: string; seo_description: string | null; excerpt: string | null; published_at: string | null;
            updated_at?: string; author?: string | null; cover?: { w1200: string } | null };
          const desc = e.seo_description || e.excerpt;
          if (desc) ld += `\n<meta name="description" content="${escapeHtml(desc.slice(0, 300))}">`;
          if (e.kind === 'post') {
            const origin = `${req.protocol}://${req.hostname}`;
            og.type = 'article';
            og.image = e.cover ? origin + e.cover.w1200 : null;
            if (e.published_at) ld += `\n<meta property="article:published_time" content="${escapeHtml(e.published_at)}">`;
            ld += `\n<script type="application/ld+json">${JSON.stringify({
              '@context': 'https://schema.org', '@type': 'BlogPosting', headline: e.title.slice(0, 110), description: desc ?? undefined,
              datePublished: e.published_at ?? undefined, dateModified: e.updated_at ?? undefined, image: og.image ?? undefined,
              author: e.author ? { '@type': 'Person', name: e.author } : { '@type': 'Organization', name: ctx.store.name },
              publisher: { '@type': 'Organization', name: ctx.store.name }, mainEntityOfPage: `${origin}${req.path}`,
            }).replace(/</g, '\\u003c')}</script>`;
          }
        }
        if (page.type === 'page' && page.status === 200 && page.data['contact']) {
          const c = page.data['contact'] as TplContact;
          const origin = `${req.protocol}://${req.hostname}`;
          const e = page.data['entry'] as { seo_description?: string | null; excerpt?: string | null };
          const desc = c.intro || `Kontakt ze sklepem ${ctx.store.name}: ${c.channels.map((ch) => ch.value).join(', ')}.`;
          if (!e.seo_description && !e.excerpt) ld += `\n<meta name="description" content="${escapeHtml(desc.slice(0, 300))}">`;
          ld += `\n<script type="application/ld+json">${JSON.stringify({
            '@context': 'https://schema.org', '@type': 'ContactPage', name: c.title, url: `${origin}${req.path}`,
            mainEntity: {
              '@type': 'Organization', name: c.company || ctx.store.name, url: origin,
              address: c.address || undefined,
              contactPoint: c.channels.map((ch) => ({
                '@type': 'ContactPoint', contactType: ch.label || 'customer service', ...(ch.type === 'email' ? { email: ch.value } : { telephone: ch.value }),
                availableLanguage: 'pl',
                hoursAvailable: c.opening_spec.length ? c.opening_spec.map((o) => ({ '@type': 'OpeningHoursSpecification', dayOfWeek: o.days, opens: o.opens, closes: o.closes })) : undefined,
              })),
            },
          }).replace(/</g, '\\u003c')}</script>`;
        }
        if (page.type === 'faq' && page.status === 200) {
          const f = page.data['faq'] as TplFaqPage;
          const desc = f.intro || `Odpowiedzi na najczęstsze pytania klientów sklepu ${ctx.store.name}: ${f.topics.map((t) => t.title).filter(Boolean).join(', ')}.`;
          ld += `\n<meta name="description" content="${escapeHtml(desc.slice(0, 300))}">`;
          ld += `\n<script type="application/ld+json">${JSON.stringify({
            '@context': 'https://schema.org', '@type': 'FAQPage',
            mainEntity: f.topics.flatMap((t) => t.questions).map((q) => ({
              '@type': 'Question', name: q.question, acceptedAnswer: { '@type': 'Answer', text: plainText(q.answer, 5000) },
            })),
          }).replace(/</g, '\\u003c')}</script>`;
        }
        ctx.head = head(renderer.pkg, ctx.store, page.title, req, noindex, ld, og, tr, ctx.languages ?? []) + renderer.colorStyle(ctx);
        const tracking = ctx.editing || info.demo || info.preview ? null : trackingConfig(ctx.store.tracking);
        ctx.footer = footer(renderer.pkg, ctx.store, ctx.editing, info.demo ?? null,
          tracking && page.status === 200 ? pageEvent(page.type, page.data, ctx.cart as Parameters<typeof pageEvent>[2]) : null, renderer.drawersEnabled(ctx),
          // the store's own visit counting: not in the merchant's preview, the editor or a template demo
          ctx.editing || info.demo || info.preview || page.status !== 200 ? null : visitInfo(page.type, page.data),
          page.status === 200 ? recommendedSlugs(page.type, page.data) : null,
          page.type === 'product' && page.status === 200 && !info.preview ? (page.data['product'] as { id?: string } | undefined)?.id ?? null : null, tr, saved,
          page.type === 'checkout' ? (ctx.cart as ReturnType<typeof toCart>).lines
            .map(line => line.variant_id + ':' + line.quantity).sort().join(',') : undefined);
        if (tracking) res.setHeader('Content-Security-Policy', widenCsp(String(res.getHeader('Content-Security-Policy') ?? "default-src 'self'"), tracking));
        let html = withPauseBar(await renderer.renderPage(ctx),
          info.demo ? null : maintenancePause(await platformNotice(apiOrigin)) ?? ordersPause(ctx.store));
        if (prefsOf(ctx.store).checkout.ageGate && !info.demo && !ctx.editing && cookie(req.headers.cookie, AGE_COOKIE) !== '18') {
          html = withAgeGate(html, ctx.store);
        }
        if (tr) html = tr.html(html);
        keepDemo(req, res, info);
        res.status(page.status);
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.setHeader('Cache-Control', info.preview || info.demo || info.customer ? 'private, no-store' : 'private, no-cache');
        if (info.preview) res.setHeader('X-Robots-Tag', 'noindex, nofollow');
        res.send(html);
      } catch (e) {
        next(e);
      }
    })();
  });

  // Editor: the page rendered with the merchant's unsaved document (preview token required, nothing is stored here)
  router.post('/_shop/editor/render', express.json({ limit: '400kb' }), (req, res, next) => {
    const body = req.body as { path?: unknown; doc?: unknown } | undefined;
    const path = typeof body?.path === 'string' ? body.path : '';
    let url: URL;
    try {
      url = new URL(path, 'http://x');
    } catch {
      res.status(400).end();
      return;
    }
    const route = routeOf(url.pathname);
    if (!route || !path.startsWith('/') || typeof body?.doc !== 'object' || body.doc === null) {
      res.status(400).end();
      return;
    }
    void (async () => {
      try {
        const c = await context(req, route, { path: url.pathname, query: { ...Object.fromEntries(url.searchParams), edycja: '1' } });
        if (!c || !c.ctx.editing) {
          res.status(403).end();
          return;
        }
        c.ctx.docs = docsOf(body.doc as StoreDoc);
        res.setHeader('Cache-Control', 'private, no-store');
        res.json(await c.renderer.renderGroups(c.ctx));
      } catch (e) {
        next(e);
      }
    })();
  });

  // The mini-cart is the only drawer. Saved products always use the authenticated page.
  router.get('/_shop/drawer', (req, res, next) => {
    if (req.query['typ'] !== 'koszyk') {
      res.status(400).end();
      return;
    }
    void (async () => {
      try {
        const language = typeof req.query['lang'] === 'string' && locales.has(req.query['lang']) ? req.query['lang'] : null;
        const c = await context(req, { type: 'cart' }, { path: '/koszyk', query: req.query, language });
        if (!c) {
          res.status(404).end();
          return;
        }
        res.setHeader('Cache-Control', 'private, no-store');
        res.setHeader('X-Robots-Tag', 'noindex, nofollow');
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        const drawer = await c.renderer.renderDrawer(c.ctx, 'cart');
        res.send(c.tr ? c.tr.html(drawer) : drawer);
      } catch (e) {
        next(e);
      }
    })();
  });

  // Re-rendered sections for the runtime: /_shop/sections?path=/koszyk&ids=main,header
  router.get('/_shop/sections', (req, res, next) => {
    const path = typeof req.query['path'] === 'string' ? req.query['path'] : '';
    const ids = (typeof req.query['ids'] === 'string' ? req.query['ids'] : '').split(',').filter((id) => /^[a-z0-9_-]{1,40}$/i.test(id)).slice(0, 10);
    let url: URL;
    try {
      url = new URL(path, 'http://x');
    } catch {
      res.status(400).end();
      return;
    }
    const local = splitLanguage(url.pathname, locales.keys());
    const route = routeOf(local.path);
    if (!route || !ids.length || !path.startsWith('/')) {
      res.status(400).end();
      return;
    }
    void (async () => {
      try {
        const c = await context(req, route, { path: local.path, query: Object.fromEntries(url.searchParams), language: local.language });
        if (!c) {
          res.status(404).end();
          return;
        }
        if (c.page.redirect) { res.status(401).end(); return; }
        const out = await c.renderer.renderSections(c.ctx, ids);
        if (c.tr) for (const k of Object.keys(out)) if (typeof out[k] === 'string') out[k] = c.tr.html(out[k] as string);
        res.setHeader('Cache-Control', 'private, no-store');
        res.json(out);
      } catch (e) {
        next(e);
      }
    })();
  });

  // Pages without a template: the store is being prepared, no store at this host, the store cannot be reached
  router.use((err: unknown, req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (res.headersSent) return next(err);
    const kind: StatusKind = err instanceof SalesStopped ? err.kind : err instanceof StoreClosed ? 'closed'
      : err instanceof ApiError && err.status === 404 ? 'no_store' : 'unavailable';
    if (kind === 'unavailable') console.error('Strona sklepu:', req.method, req.path, err instanceof Error ? err.message : err);
    const page = err instanceof SalesStopped ? statusPage(kind, err.store.name, err.store.favicon ?? null, {
      email: err.store.seller?.email, phone: err.store.seller?.phone, companyName: err.store.seller?.companyName,
      // While customers of past orders are served: their account and the store's own pages (terms, returns, contact)
      links: kind === 'paused' ? [{ title: 'Moje konto', path: '/konto' }, ...err.store.footerLinks] : [],
    }) : statusPage(kind, err instanceof StoreClosed ? err.storeName : undefined, err instanceof StoreClosed ? err.favicon : null);
    // The store refused the preview (ended with `?podglad=`, expired or not this store's token): it is not kept any longer
    if (kind === 'closed' && cookie(req.headers.cookie, PREVIEW_COOKIE)) res.clearCookie(PREVIEW_COOKIE, { path: '/' });
    res.status(page.status).setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Robots-Tag', 'noindex');
    if (req.path.startsWith('/_shop/')) return res.end();
    res.type('html').send(page.html);
  });

  return { router, packages };
}

/** Pages still served after the subscription ended: what customers of past orders need. */
const AFTER_SALES_PAGES = new Set<PageType>(['account', 'account_order', 'auth', 'order', 'page', 'faq', 'review', 'not_found']);

/** The subscription ended: the store takes no orders ("paused") or, later, is closed ("ended"). */
class SalesStopped extends Error {
  constructor(readonly kind: 'paused' | 'ended', readonly store: ApiStore) {
    super('Sklep nie przyjmuje zamówień');
  }
}

/** The store exists but is not published (and this is not a preview). */
class StoreClosed extends Error {
  constructor(readonly storeName: string, readonly favicon: Record<string, string> | null) {
    super('Sklep nie jest opublikowany');
  }
}
