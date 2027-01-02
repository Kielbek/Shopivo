import { create as createQR } from 'qrcode';
/**
 * Server-side access to the storefront API for one request (the visitor's host identifies the store) and the shapes
 * templates see. Templates never get raw API objects: everything goes through the `to*` functions below, so the
 * template contract (docs/TEMPLATE_FORMAT.md) stays stable when the API changes.
 */
import { dispatchDay, type DispatchDay } from '@shopivo/shared-models';
import { parseRichText, swatchFor, type Block } from '@shopivo/shared-models';
import { toBrand, type TplBrand } from './brands';
import { toTplPromotion, toTplRelease } from './schedule';

export interface RequestInfo {
  host: string;
  proto: string;
  ip: string;
  preview: string | null;
  cartToken: string | null;
  /** Customer session cookie (HttpOnly; forwarded only to the account API). */
  customer: string | null;
  /** Token of the visitor's last order (confirmation page). */
  orderToken: string | null;
  /** Template preview (`?szablon=CODE`): the template's example catalogue instead of the store's data. */
  demo?: string | null;
  /** The currency the visitor chose (cookie); the API checks it against the store's currencies. */
  currency?: string | null;
  /** The language of the page (/en/…); the API checks it against the store's languages. */
  language?: string | null;
}

/** What a template preview never reads: the store's own carts, orders, accounts, documents and redirects. */
const NOT_IN_DEMO = /^\/(account|cart|checkout|orders|returns|template|redirect|pages|posts\/)/;

export class ApiError extends Error {
  constructor(readonly status: number, path: string) {
    super(`${status} ${path}`);
  }
}

export class StoreApi {
  constructor(private readonly origin: string, private readonly req: RequestInfo) {}

  get isDemo(): boolean { return !!this.req.demo; }

  async get<T>(path: string, extra: Record<string, string> = {}): Promise<T> {
    if (this.req.demo) {
      if (NOT_IN_DEMO.test(path)) throw new ApiError(404, path);
      path = `/demo/${this.req.demo}${path}`;
    }
    const headers: Record<string, string> = {
      accept: 'application/json', 'x-forwarded-host': this.req.host, 'x-forwarded-proto': this.req.proto,
      'x-forwarded-for': this.req.ip, ...extra,
    };
    if (this.req.preview) headers['x-store-preview'] = this.req.preview;
    if (this.req.currency) headers['x-shop-currency'] = this.req.currency;
    if (this.req.language) headers['x-shop-language'] = this.req.language;
    if (path.startsWith('/account/')) {
      headers['x-requested-with'] = 'shopivo'; // the API's CSRF check for account requests
      if (this.req.customer) headers['cookie'] = `shopivo_customer=${this.req.customer}`;
    }
    const res = await fetch(this.origin + '/api/v1/storefront' + path, { headers, signal: AbortSignal.timeout(8_000) });
    if (!res.ok) throw new ApiError(res.status, path);
    return (await res.json()) as T;
  }

  /** Like get, but a failure gives the fallback (optional page parts must not break the page). */
  async optional<T>(path: string, fallback: T, extra: Record<string, string> = {}): Promise<T> {
    try {
      return await this.get<T>(path, extra);
    } catch (e) {
      if (!(e instanceof ApiError) || e.status >= 500) console.warn('Storefront API', (e as Error).message);
      return fallback;
    }
  }

  /** Only known absence is a fallback. Critical data must never turn a timeout or server error into an empty view. */
  async expected<T>(path: string, fallback: T, statuses: readonly number[] = [404], extra: Record<string, string> = {}): Promise<T> {
    try {
      return await this.get<T>(path, extra);
    } catch (e) {
      if (e instanceof ApiError && statuses.includes(e.status)) return fallback;
      throw e;
    }
  }

  /** The signed-in customer, or null for guests (not for an unavailable account service). */
  account<T extends ApiAccount = ApiAccount>(): Promise<T | null> {
    return this.req.customer && !this.req.demo ? this.expected<T | null>('/account/me', null, [401, 404]) : Promise.resolve(null);
  }

  order(): Promise<ApiOrder | null> {
    return this.req.orderToken && !this.req.demo ? this.expected<ApiOrder | null>('/orders/status', null, [404], { 'x-order-token': this.req.orderToken }) : Promise.resolve(null);
  }

  cart(): Promise<ApiCart | null> {
    return this.req.cartToken && !this.req.demo ? this.expected<ApiCart | null>('/cart', null, [404], { 'x-cart-token': this.req.cartToken }) : Promise.resolve(null);
  }
}

// ------------------------------------------------------------------------------------------------- API shapes

export interface ApiCategory { hasProducts?: boolean; id: string; parentId: string | null; name: string; slug: string; depth: number; image: Record<string, string> | null; }
export interface ApiStore {
  name: string; status: string; open: boolean; preview: boolean; currency: string; hostname: string;
  /**
   * OPEN; AFTER_SALES: the subscription ended, no new orders, customers of past orders are still served (account,
   * order status, returns, contact, legal pages); CLOSED: only the seller's contact details. Older APIs leave it out.
   */
  sales?: 'OPEN' | 'AFTER_SALES' | 'CLOSED';
  /** Seller data required by law (published stores only). */
  seller?: { companyName: string | null; taxId: string | null; address: string | null; email: string | null; phone: string | null } | null;
  /** Currencies the customer can choose (main first); `currency` is the one of this request. */
  currencies?: string[];
  /** The language of this request ("pl" when the store does not offer the one asked for) and the store's languages, Polish first. */
  language?: string;
  languages?: string[];
  /** The merchant's own translations of texts into the language of this request (Ustawienia → Języki). */
  phrases?: Record<string, string>;
  theme: { code: string; settings: Record<string, string> };
  categories: ApiCategory[];
  footerLinks: { title: string; path: string; systemKey: string | null }[];
  /** The merchant's header menu (Strony i blog → Menu sklepu); empty = not set up, the storefront shows top categories. */
  menu?: { label: string; path: string }[];
  themeImages: Record<string, Record<string, string>>;
  panelOrigin: string | null;
  captchaSiteKey?: string | null;
  /** The store has its own Google OAuth keys and sign-in with Google is on. */
  googleSignIn?: boolean;
  blog?: boolean;
  /** False when the merchant switched the blog off: blog pages are 404 and links to them are hidden. */
  blogEnabled?: boolean;
  /** Lowest free-shipping threshold of the active shipping methods (minor units); null when none ships free. */
  freeShippingFromMinor?: number | null;
  /** The FAQ is switched on and has at least one visible question (/faq exists). */
  faq?: boolean;
  /** Search Console / Bing Webmaster Tools ownership meta tags (live store only). */
  verification?: { google: string | null; bing: string | null } | null;
  /** Analytics and advertising tags (live store only). */
  tracking?: { ga4Id: string | null; gtmId: string | null; metaPixelId: string | null } | null;
  /** Ustawienia → Sklep i zakupy (older APIs leave it out: the defaults apply). */
  preferences?: ApiPreferences | null;
  /** The browser icon (Ustawienia → Ogólne): image variant URLs (w400 / w1200) and/or `svg` (data URI), null when none. */
  favicon?: Record<string, string> | null;
}
export interface ApiPreferences {
  catalog: { soldOut: string; defaultSort: string; pageSize: number; newBadgeDays: number; lowStockBadge: number; showStockCount: boolean;
    saleBadge: 'PERCENT' | 'AMOUNT' | 'TEXT' | 'OFF'; cardRatings?: boolean; shareButtons?: boolean; boughtTogether?: boolean; backInStock?: boolean };
  checkout: { minOrderMinor: number | null; maxQuantity: number | null; phoneField: 'REQUIRED' | 'OPTIONAL' | 'HIDDEN'; companyField: boolean;
    noteField: boolean; orderPrefix: string; discountField?: boolean; marketingConsent?: boolean;
    customerAccounts?: 'OPTIONAL' | 'REQUIRED' | 'DISABLED'; ordersPaused?: boolean; pauseMessage?: string | null;
    ordersResumeOn?: string | null; dispatchDays?: number | null; dispatchCutoff?: string | null;
    ageGate?: boolean; giftNote?: boolean; giftNoteFeeMinor?: number;
    giftWrap?: boolean; giftWrapFeeMinor?: number; cartSuggestions?: boolean };
  aftersale: { returnDays: number; reviewsEnabled: boolean; reviewsAutoMin: number; reviewInviteDays?: number; reviewsSort?: string };
}
export const DEFAULT_PREFERENCES: ApiPreferences = {
  catalog: { soldOut: 'SHOW', defaultSort: 'NEWEST', pageSize: 12, newBadgeDays: 0, lowStockBadge: 3, showStockCount: false, saleBadge: 'PERCENT',
    cardRatings: true },
  checkout: { minOrderMinor: null, maxQuantity: null, phoneField: 'OPTIONAL', companyField: true, noteField: true, orderPrefix: '',
    discountField: true, marketingConsent: true, customerAccounts: 'OPTIONAL' },
  aftersale: { returnDays: 14, reviewsEnabled: true, reviewsAutoMin: 0, reviewInviteDays: 0, reviewsSort: 'NEWEST' },
};
/** Today's date in Poland (YYYY-MM-DD): the stores sell in Poland, so day-based settings follow the Polish calendar. */
export function polishToday(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Warsaw', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}
/**
 * Sklep i zakupy → Koszyk i zamówienie → Przerwa w zamówieniach: what the storefront says while the store takes no orders
 * (null when it does). `resumes`: the day orders are taken again, written out in Polish ("7 stycznia").
 */
export function ordersPause(s: Pick<ApiStore, 'preferences'>, now = new Date()): { message: string; resumes: string | null } | null {
  const c = prefsOf(s).checkout;
  if (!c.ordersPaused) return null;
  const resume = c.ordersResumeOn && /^\d{4}-\d{2}-\d{2}$/.test(c.ordersResumeOn) ? c.ordersResumeOn : null;
  if (resume && polishToday(now) >= resume) return null;
  const resumes = resume ? new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(resume + 'T00:00:00Z')) : null;
  return { message: c.pauseMessage?.trim() || 'Sklep chwilowo nie przyjmuje zamówień. Możesz przeglądać ofertę i dodawać produkty do ulubionych.', resumes };
}
/** Platform maintenance (Sklepo's own works): the API refuses orders meanwhile, so every store says so in the pause bar. */
export interface PlatformNotice { enabled: boolean; message: string | null; until: string | null }

let noticeCache: { at: number; value: PlatformNotice | null } | null = null;

/** The platform notice, read at most every 15 s; a failure means no notice (the page must not break). */
export async function platformNotice(origin: string, now = Date.now()): Promise<PlatformNotice | null> {
  if (noticeCache && now - noticeCache.at < 15_000) return noticeCache.value;
  let value: PlatformNotice | null = null;
  try {
    const res = await fetch(origin + '/api/v1/maintenance', { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(3_000) });
    if (res.ok) value = (await res.json()) as PlatformNotice;
  } catch {
    value = null;
  }
  noticeCache = { at: now, value };
  return value;
}

/** The bar's text while the platform is in maintenance, or null. */
export function maintenancePause(n: PlatformNotice | null): { message: string; resumes: string | null } | null {
  if (!n?.enabled) return null;
  const until = n.until ? new Intl.DateTimeFormat('pl-PL', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Warsaw' }).format(new Date(n.until)) : null;
  const base = n.message?.trim() || 'Trwają prace serwisowe. Zamówienia są chwilowo wstrzymane — możesz przeglądać ofertę.';
  return { message: base + (until ? ` Planowany koniec: ${until}.` : ''), resumes: null };
}

/**
 * Sklep i zakupy → Koszyk i zamówienie → Czas wysyłki, on the product page (worked out in shared-models, which the panel
 * uses for its preview). Hidden while orders are paused: the bar says it then.
 */
export function dispatchInfo(s: Pick<ApiStore, 'preferences'>, now = new Date()): DispatchDay | null {
  const c = prefsOf(s).checkout;
  if (c.dispatchDays == null || c.dispatchDays < 0 || ordersPause(s, now)) return null;
  return dispatchDay(c.dispatchDays, c.dispatchCutoff, now);
}
/**
 * Sklep i zakupy → Koszyk i zamówienie → „Pasuje do Twojego koszyka”: the recommendations query for the cart (null when the
 * store keeps it off or the cart is empty). `brakuje` — what is still missing to free shipping — puts first the products
 * that close the gap.
 */
export function cartSuggestionsQuery(s: Pick<ApiStore, 'preferences' | 'freeShippingFromMinor'>, cart: ApiCart | null, limit = 3): string | null {
  if (prefsOf(s).checkout.cartSuggestions !== true || !cart?.lines.length) return null;
  const ids = [...new Set(cart.lines.map((l) => l.productId))].slice(0, 30);
  const total = cart.subtotalMinor - (cart.discount && !cart.discount.problem ? cart.discount.amountMinor : 0);
  const free = s.freeShippingFromMinor;
  const missing = free != null && free > 0 && !cart.discount?.freeShipping ? free - total : 0;
  return `/recommendations/cart?ids=${ids.map(encodeURIComponent).join(',')}${missing > 0 ? '&brakuje=' + missing : ''}&limit=${limit}`;
}
/**
 * Sklep i zakupy → Katalog → Udostępnianie: links of the product page to Facebook, Pinterest, WhatsApp, X and e-mail
 * (the services' public share addresses: nothing is sent until the customer clicks), null when the store keeps it off.
 * `url` and `image` are absolute.
 */
export function shareLinks(s: Pick<ApiStore, 'preferences'>, url: string, name: string, image: string | null):
    { url: string; facebook: string; pinterest: string | null; whatsapp: string; x: string; email: string } | null {
  if (prefsOf(s).catalog.shareButtons !== true) return null;
  const u = encodeURIComponent(url);
  const n = encodeURIComponent(name);
  return {
    url,
    facebook: `https://www.facebook.com/sharer/sharer.php?u=${u}`,
    // Pinterest pins a picture: without one there is nothing to pin
    pinterest: image ? `https://pinterest.com/pin/create/button/?url=${u}&media=${encodeURIComponent(image)}&description=${n}` : null,
    whatsapp: `https://wa.me/?text=${encodeURIComponent(name + ' ' + url)}`,
    x: `https://x.com/intent/post?url=${u}&text=${n}`,
    email: `mailto:?subject=${n}&body=${encodeURIComponent(name + '\n' + url)}`,
  };
}
/** Sklep i zakupy → Koszyk i zamówienie → Konta klientów. */
export function accountMode(s: Pick<ApiStore, 'preferences'>): 'OPTIONAL' | 'REQUIRED' | 'DISABLED' {
  return prefsOf(s).checkout.customerAccounts ?? 'OPTIONAL';
}
export function prefsOf(s: Pick<ApiStore, 'preferences'>): ApiPreferences {
  return s.preferences ?? DEFAULT_PREFERENCES;
}
/** The order number as customers see it: the store's prefix (Sklep i zakupy) + the number. */
export function orderName(s: Pick<ApiStore, 'preferences'>, n: number): string {
  return `${prefsOf(s).checkout.orderPrefix}${n}`;
}
export interface ApiAccount { email: string; firstName: string; lastName: string; phone: string | null; }
export interface ApiAccountFull extends ApiAccount { id: string; emailVerified: boolean; }
export interface ApiSavedAddress { id: string; name: string; company: string | null; line1: string; line2: string | null; postalCode: string; city: string; phone: string | null; isDefault: boolean; }
export interface ApiCustomerOrder {
  trackingUrl?: string | null; points?: number | null;
  cases?: { number: number; kind: string; status: string; hasReply: boolean }[];
  number: number; createdAt: string; status: string; paymentStatus: string; paymentMethod: string; totalMinor: number; currency: string;
  shippingMethodName: string | null; trackingNumber: string | null; subtotalMinor: number; shippingMinor: number; paymentFeeMinor: number; giftFeeMinor?: number; giftWrapFeeMinor?: number;
  giftCardMinor?: number;
  discountMinor?: number; discountCode?: string | null;
  pickupPoint?: { code: string; address: string | null } | null;
  shippingAddress: { name: string; line1: string; line2: string | null; postalCode: string; city: string } | null;
  items: { id: string; variantId?: string; name: string; variantTitle: string | null; quantity: number; lineTotalMinor: number; imageUrl?: string | null }[];
}
export interface ApiReturn {
  number: number; orderNumber: number; kind: 'WITHDRAWAL' | 'COMPLAINT'; status: string; merchantNote: string | null; createdAt: string;
  reason?: string | null; valueMinor?: number; currency?: string;
  decidedAt?: string | null; completedAt?: string | null;
  items: { name: string; variantTitle?: string | null; quantity: number; lineValueMinor?: number; imageUrl?: string | null }[];
}
export interface ApiAddress { line1: string; line2: string | null; postalCode: string; city: string; isDefault: boolean; }
export interface ApiCheckoutOptions {
  shippingMethods: { id: string; name: string; description: string | null; type: string; priceMinor: number; freeFromMinor: number | null; requiresPickupPoint: boolean;
    /** Courier of a linked carrier (inpost, dpd…), for its logo. countries: where it delivers (Poland when missing). */
    brand?: string | null; countries?: string[] }[];
  /** brand: operator of online payments; accepts: payment means it takes for sure (blik, visa…). */
  paymentMethods: { method: 'BANK_TRANSFER' | 'COD' | 'ONLINE'; label: string; feeMinor: number; brand?: string | null; accepts?: string[] }[];
  /** Where the active methods deliver, Poland first (Poland when missing). */
  countries?: { code: string; name: string }[];
}
export interface ApiOrder {
  number: number; status: string; paymentStatus: string; paymentMethod: string;
  items: { name: string; variantTitle: string | null; quantity: number; lineTotalMinor: number; imageUrl?: string | null }[];
  subtotalMinor: number; shippingMinor: number; paymentFeeMinor: number; giftFeeMinor?: number; giftWrapFeeMinor?: number; totalMinor: number; currency: string; shippingMethodName: string | null;
  /** What a gift card paid; the rest (amount_due) is what the customer pays by the chosen method. */
  giftCardMinor?: number;
  discountMinor?: number; discountCode?: string | null;
  bankTransfer: { bankAccountHolder: string; bankAccountNumber: string; bankName: string | null; unpaidCancelDays: number } | null;
  pickupPoint: { code: string; address: string } | null;
}
export interface ApiPostImage { id: string; alt: string | null; width: number; height: number; urls: Record<string, string>; }
export interface ApiPostCategory { name: string; slug: string; }
export interface ApiEntry {
  kind: 'PAGE' | 'POST'; systemKey: string | null; slug: string; title: string; excerpt: string | null; body: string;
  seoTitle: string | null; seoDescription: string | null; publishedAt: string | null; updatedAt: string;
  /** Posts only. */
  cover?: ApiPostImage | null; images?: ApiPostImage[]; category?: ApiPostCategory | null; authorName?: string | null; tags?: string[];
  relatedProductIds?: string[]; readingMinutes?: number; morePosts?: ApiPostCard[];
}
export interface ApiPostCard {
  slug: string; title: string; excerpt: string | null; publishedAt: string;
  cover?: ApiPostImage | null; category?: ApiPostCategory | null; authorName?: string | null; tags?: string[]; readingMinutes?: number;
}
export interface ApiBlogCategory { name: string; slug: string; posts: number; }

/** A post photo as templates use it. */
export interface TplPostImage { w400: string; w1200: string; alt: string; width: number; height: number; }
export function toPostImage(i: ApiPostImage | null | undefined, fallbackAlt = ''): TplPostImage | null {
  if (!i) return null;
  const w400 = i.urls['w400'] ?? i.urls['w1200'];
  return w400 ? { w400, w1200: i.urls['w1200'] ?? w400, alt: i.alt || fallbackAlt, width: i.width, height: i.height } : null;
}
/** A link to the store's blog (list, filters or a post). */
export const isBlogUrl = (url: unknown) => typeof url === 'string' && /^\/blog(?:[/?#]|$)/.test(url.trim());
export const isFaqUrl = (url: unknown) => typeof url === 'string' && /^\/faq(?:[?#]|$)/.test(url.trim());
export const isAccountUrl = (url: unknown) => typeof url === 'string' && /^\/konto(?:[/?#]|$)/.test(url.trim());
/**
 * A link to a part of the store the merchant switched off (blog, customer accounts) or has not filled in (FAQ): menus and
 * sections leave it out.
 */
export const isOffUrl = (store: Pick<ApiStore, 'blogEnabled' | 'faq'> & Partial<Pick<ApiStore, 'preferences'>>, url: unknown) =>
  (store.blogEnabled === false && isBlogUrl(url)) || (store.faq !== true && isFaqUrl(url))
  || (store.preferences?.checkout?.customerAccounts === 'DISABLED' && isAccountUrl(url));
/** Old links to the information pages "faq" and "kontakt" (/strona/faq, /strona/kontakt) lead to the built-in pages. */
export const faqLink = (_store: Pick<ApiStore, 'faq'>, url: unknown) =>
  typeof url === 'string' && /^\/strona\/(faq|kontakt)(?:[?#]|$)/.test(url.trim()) ? url.trim().replace(/^\/strona\/(faq|kontakt)/, '/$1') : url;

export const blogCategoryUrl = (slug: string) => '/blog?kategoria=' + encodeURIComponent(slug);
export const blogTagUrl = (tag: string) => '/blog?tag=' + encodeURIComponent(tag);

/** A post on the blog list and under articles. */
export function toPostCard(p: ApiPostCard) {
  return {
    title: p.title, excerpt: p.excerpt, url: '/blog/' + encodeURIComponent(p.slug), published_at: p.publishedAt,
    cover: toPostImage(p.cover, p.title), category: p.category ? { name: p.category.name, url: blogCategoryUrl(p.category.slug) } : null,
    author: p.authorName ?? null, tags: (p.tags ?? []).map((t) => ({ name: t, url: blogTagUrl(t) })), reading_minutes: p.readingMinutes ?? null,
  };
}
export interface ApiCard {
  id: string; slug: string; name: string; brand: string | null; priceMinor: number; maxPriceMinor: number; compareAtMinor: number | null;
  lowestPrice30dMinor: number | null; currency: string; available: boolean; imageUrl: string | null; imageAlt: string | null; imageColor?: string | null; summary?: string | null;
  /** Drop not released yet: on sale from this instant. */
  releaseAt?: string | null;
  /** The product's second photo (w400), if it has one. */
  hoverImageUrl?: string | null;
  /** Published within the store's „Nowość” period. */
  isNew?: boolean;
  /** Few pieces left (at or under the store's „Ostatnie sztuki” threshold); null otherwise. */
  stockLeft?: number | null;
  /** Approved reviews (average, count) when the store shows stars on cards; null otherwise. */
  rating?: number | null; reviewCount?: number | null;
}
export interface ApiPage<T> { items: T[]; page: number; size: number; totalItems: number; totalPages: number; }
export interface ApiProduct {
  id: string; slug: string; name: string; description: string | null; brand: string | null; currency: string;
  variants: { id: string; title: string; sku: string | null; priceMinor: number; compareAtMinor: number | null; lowestPrice30dMinor: number | null; available: boolean;
    optionValues?: Record<string, string>; lowStock?: boolean; stockLeft?: number | null }[];
  /** Options (size, colour…): `type` text = buttons, color = swatches; `colors` value → #rrggbb. */
  options?: { name: string; values: string[]; type?: string | null; imageIds?: Record<string, string> | null; measurements?: Record<string, string> | null; colors?: Record<string, string> | null }[];
  images: { id?: string; alt: string | null; width: number; height: number; urls: Record<string, string>; color?: string | null }[];
  breadcrumbs: { name: string; slug: string }[];
  seoTitle: string | null; seoDescription: string | null;
  releaseAt?: string | null;
  /** Timed promotion running now (its prices are already in the variants). */
  promotion?: { name: string; endsAt: string } | null;
  /** Orders (not canceled) with the product in the last 30 days; only from the store's threshold (Sklep i zakupy → Katalog). */
  soldRecently?: number | null;
  /** A bundle's components in order; `slug` only when the component is on sale itself. Empty for normal products. */
  bundle?: { name: string; slug: string | null; variantTitle: string; quantity: number }[];
}
export interface ApiCart {
  excludedVariantIds?: string[];
  currency: string; itemCount: number; subtotalMinor: number; checkoutReady: boolean;
  /** How much is missing to the store's minimum order value (null when there is none or it is reached). */
  minimumMissingMinor?: number | null;
  /** The most pieces of one product in an order (null: no limit). */
  maxQuantity?: number | null;
  /** Determined by the same product types as order placement; optional during a rolling backend upgrade. */
  requiresShipping?: boolean;
  /** The discount code in the cart: what it gives now, or why it does not apply (problem). */
  discount?: { code: string | null; label: string; amountMinor: number; freeShipping: boolean; problem: string | null;
    automatic?: boolean; name?: string; freeShippingMaxMinor?: number | null } | null;
  /** The gift card typed at checkout: balance it can pay with now, or why it cannot (problem). */
  giftCard?: { last4: string; balanceMinor: number; problem: string | null } | null;
  /** The store has gift cards that can be spent (the checkout's code field mentions them). */
  giftCards?: boolean;
  lines: { variantId: string; productId: string; productSlug?: string | null; name: string; variantTitle: string; quantity: number;
    unitPriceMinor: number; lineTotalMinor: number; available: boolean; imageUrl?: string | null; imageColor?: string | null }[];
}

// ------------------------------------------------------------------------------------------------- template shapes

export interface TplImage { w400: string; w1200: string; alt?: string; width?: number; height?: number; asset?: boolean;
  /** Template pictures: every width there is (smaller copies and the original), for srcset. */
  srcset?: string; }

export interface TplProduct {
  id: string; slug: string; url: string; name: string; brand: string | null; price: number; has_range: boolean;
  compare_at: number | null; on_sale: boolean; discount: number; lowest_30d: number | null; currency: string;
  available: boolean; image: TplImage | null; color: string | null; summary: string | null;
  /** Nothing to buy now (no stock, no backorders) and not an announced drop: templates mark it „Wyprzedane”. */
  sold_out: boolean;
  /** Published within the store's „Nowość” period (Sklep i zakupy → Katalog). */
  is_new: boolean;
  /** Pieces left when few are (the store's „Ostatnie sztuki” threshold); null otherwise. */
  stock_left: number | null;
  /** Approved reviews {average (1 decimal), count} when the store shows stars on cards and there are any; null otherwise. */
  rating: { average: number; count: number } | null;
  /** Main photo and, when the product has one, the second photo (cards swap to it on hover). */
  images: TplImage[];
  /** Upcoming drop (null once on sale): {iso, label, short, remaining}. */
  release: ReturnType<typeof toTplRelease>;
}

function variantUrl(url: string, from: string, to: string): string {
  return url.replace(new RegExp(`/${from}\\.(jpg|png)$`), `/${to}.$1`);
}

/** The main photo of an order line (w400 from the API) as a template image; null without one. */
export function lineImage(url: string | null | undefined, alt: string): TplImage | null {
  return url ? { w400: url, w1200: variantUrl(url, 'w400', 'w1200'), alt } : null;
}

export function toProduct(c: ApiCard): TplProduct {
  const onSale = !!c.compareAtMinor && c.compareAtMinor > c.priceMinor;
  const release = toTplRelease(c.releaseAt);
  return {
    id: c.id, slug: c.slug, url: '/produkt/' + encodeURIComponent(c.slug), name: c.name, brand: c.brand,
    price: c.priceMinor, has_range: c.maxPriceMinor > c.priceMinor, compare_at: onSale ? c.compareAtMinor : null, on_sale: onSale,
    discount: onSale ? Math.round((1 - c.priceMinor / c.compareAtMinor!) * 100) : 0, lowest_30d: onSale ? c.lowestPrice30dMinor : null,
    currency: c.currency, available: c.available,
    image: c.imageUrl ? { w400: c.imageUrl, w1200: variantUrl(c.imageUrl, 'w400', 'w1200'), alt: c.imageAlt ?? c.name } : null,
    color: c.imageColor ?? null, summary: c.summary ?? null, release,
    sold_out: !c.available && !release,
    is_new: !!c.isNew,
    // „Ostatnie sztuki”: how many are left when few are (the store's threshold), otherwise null
    stock_left: c.stockLeft ?? null,
    rating: c.rating != null && c.reviewCount ? { average: c.rating, count: c.reviewCount } : null,
    images: [c.imageUrl, c.hoverImageUrl].flatMap((url) => (url ? [{ w400: url, w1200: variantUrl(url, 'w400', 'w1200'), alt: c.imageAlt ?? c.name }] : [])),
  };
}

/** CSS colour of a colour value: its saved #rrggbb, else the shared palette's by name; null shows the value as text. */
export function swatchCss(saved: string | null | undefined, value: string, optionName = ''): string | null {
  return saved && /^#[0-9a-f]{6}$/i.test(saved) ? saved.toLowerCase() : swatchFor(value, optionName);
}

// Split merchant text only when every row uses the same labelled measurements.
// Keep free-form instructions, decimal commas and mixed formats intact.
function measurementTable(measurements: { value: string; text: string }[]) {
  const rows = measurements.map(row => row.text.split(/\s*(?:;|,(?=\s*\p{L}))\s*/u).map(part =>
    /^([\p{L} .-]+?)\s*:?\s*(\d+(?:[.,]\d+)?(?:\s*[-–—]\s*\d+(?:[.,]\d+)?)?\s*(?:mm|cm|in|m)?)$/iu.exec(part)));
  const columns = rows[0]?.map(cell => cell?.[1].trim() ?? '') ?? [];
  const structured = columns.length >= 2 && columns.length <= 3 && new Set(columns).size === columns.length &&
    rows.every(row => row.length === columns.length && row.every((cell, i) => cell && cell[1].trim() === columns[i]));
  return {
    measurements,
    measure_columns: structured ? columns : [],
    measure_rows: measurements.map(({value, text}, i) => ({
      value, cells: structured ? rows[i].map(cell => cell![2]) : [text],
    })),
  };
}

/** `selected`: the variant to preselect (a variant link from a product feed); unknown ids are ignored. */
export function toProductDetail(p: ApiProduct, selected: string | null = null) {
  const chosen = selected ? p.variants.find((v) => v.id === selected) ?? null : null;
  // The price shown: the chosen variant's, otherwise the cheapest ("od …" when variants differ)
  const cheapest = chosen ?? [...p.variants].sort((a, b) => a.priceMinor - b.priceMinor)[0];
  const max = chosen ? chosen.priceMinor : Math.max(0, ...p.variants.map((v) => v.priceMinor));
  const release = toTplRelease(p.releaseAt);
  const available = p.variants.some((v) => v.available);
  const onSale = !!cheapest?.compareAtMinor && cheapest.compareAtMinor > cheapest.priceMinor;
  const img = p.images[0];
  const opts = (p.options ?? []).filter((o) => o.name && o.values?.length);
  const names = opts.map((o) => o.name);
  const picked = chosen ?? (p.variants.length === 1 ? p.variants[0] : null);
  // Only resolve IDs present in this product's public gallery.
  const positions = new Map(p.images.flatMap((image, i) => image.id ? [[image.id, i + 1] as const] : []));
  const options = opts.map((o, index) => {
    const type = o.type === 'color' ? 'color' : 'text';
    // an option with one value is chosen already
    const current = picked?.optionValues?.[o.name] ?? (o.values.length === 1 ? o.values[0] : null);
    return { name: o.name, type, index, current: current ?? '',
      ...measurementTable(o.values.flatMap(value => {
        const text = o.measurements?.[value];
        return typeof text === 'string' && text.trim() ? [{ value, text: text.trim() }] : [];
      })),
      values: o.values.map((value) => ({ value, selected: value === current,
        photo: positions.get(o.imageIds?.[value] ?? '') ?? null,
        color: type === 'color' ? swatchCss(o.colors?.[value], value, o.name) : null,
        available: p.variants.some((v) => v.available && v.optionValues?.[o.name] === value) })) };
  });
  return {
    id: p.id, slug: p.slug, url: '/produkt/' + encodeURIComponent(p.slug), name: p.name, brand: p.brand,
    description: p.description ?? '', currency: p.currency,
    price: cheapest?.priceMinor ?? 0, has_range: max > (cheapest?.priceMinor ?? 0),
    compare_at: onSale ? cheapest.compareAtMinor : null, on_sale: onSale,
    discount: onSale ? Math.round((1 - cheapest.priceMinor / cheapest.compareAtMinor!) * 100) : 0,
    lowest_30d: onSale ? cheapest.lowestPrice30dMinor : null,
    available, sold_out: !available && !release,
    // „Zamówiono 12 razy w ostatnich 30 dniach” (real orders; the store sets from how many it shows)
    sold_recently: p.soldRecently ?? null,
    // „W zestawie”: 3 × Kubek (link to the component when it is on sale)
    bundle: (p.bundle ?? []).map((b) => ({ name: b.name, variant: b.variantTitle || null, quantity: b.quantity,
      url: b.slug ? '/produkt/' + encodeURIComponent(b.slug) : null })),
    sold_recently_text: p.soldRecently ? `Zamówiono ${p.soldRecently} ${p.soldRecently === 1 ? 'raz' : 'razy'} w ostatnich 30 dniach` : null,
    image: img ? { w400: img.urls['w400'], w1200: img.urls['w1200'], alt: img.alt ?? p.name, width: img.width, height: img.height } : null,
    images: p.images.map((i) => ({ w400: i.urls['w400'], w1200: i.urls['w1200'], alt: i.alt ?? p.name, width: i.width, height: i.height })),
    color: img?.color ?? null,
    variants: p.variants.map((v) => {
      const sale = !!v.compareAtMinor && v.compareAtMinor > v.priceMinor;
      return { id: v.id, title: v.title, sku: v.sku, price: v.priceMinor, compare_at: sale ? v.compareAtMinor : null, available: v.available,
        selected: v.id === picked?.id,
        // few left: true under the store's threshold; stock_left only when the store shows exact counts
        low_stock: !!v.lowStock, stock_left: v.stockLeft ?? null,
        // the price snippets take it like a product
        on_sale: sale, has_range: false, lowest_30d: sale ? v.lowestPrice30dMinor : null, currency: p.currency,
        options_key: JSON.stringify(names.map((n) => v.optionValues?.[n] ?? '')) };
    }),
    options,
    /** The variant in the form: the one picked, or the only one; empty until the customer chooses. */
    selected_variant_id: picked?.id ?? '',
    breadcrumbs: p.breadcrumbs.map((b) => ({ ...b, url: '/kategoria/' + encodeURIComponent(b.slug) })),
    category_name: p.breadcrumbs.at(-1)?.name ?? null,
    seo_title: p.seoTitle, seo_description: p.seoDescription,
    release,
    promotion: toTplPromotion(p.promotion),
  };
}

export function toCart(c: ApiCart | null, currency = 'PLN', checkout = false) {
  if (!c) return { lines: [], requires_shipping: false, item_count: 0, subtotal: 0, currency, checkout_ready: false, discount: null, total: 0, min_order_missing: null, max_quantity: null, gift_card: null, gift_cards: false };
  const excluded = new Set(c.excludedVariantIds);
  const selected = c.lines.filter(line => !excluded.has(line.variantId));
  const selectedCount = selected.reduce((sum, line) => sum + line.quantity, 0);
  const visible = checkout ? selected : c.lines;
  return {
    selection_enabled: Array.isArray(c.excludedVariantIds),
    selected_count: selectedCount, selected_lines: selected.length, deferred_lines: c.lines.length - selected.length,
    partial: selected.length !== c.lines.length,
    currency: c.currency, requires_shipping: c.requiresShipping !== false, item_count: checkout ? selectedCount : c.itemCount,
    subtotal: c.subtotalMinor, checkout_ready: selected.length > 0 && c.checkoutReady,
    /** Missing to the store's minimum order value; null when none applies. */
    min_order_missing: c.minimumMissingMinor ?? null,
    max_quantity: c.maxQuantity ?? null,
    discount: c.discount ? { code: c.discount.code, label: c.discount.label, amount: c.discount.amountMinor, free_shipping: c.discount.freeShipping,
      problem: c.discount.problem, active: !c.discount.problem, automatic: !!c.discount.automatic,
      /** The code, or the automatic discount's title */
      name: c.discount.name ?? c.discount.code, free_shipping_max: c.discount.freeShippingMaxMinor ?? null } : null,
    gift_card: c.giftCard ? { last4: c.giftCard.last4, balance: c.giftCard.balanceMinor, problem: c.giftCard.problem, active: !c.giftCard.problem } : null,
    gift_cards: !!c.giftCards,
    /** Products minus the code's discount (delivery and fees come at checkout). */
    total: c.subtotalMinor - (c.discount && !c.discount.problem ? c.discount.amountMinor : 0),
    lines: visible.map((l) => ({
      selected: !excluded.has(l.variantId),
      variant_id: l.variantId, product_id: l.productId, name: l.name, variant_title: l.variantTitle, quantity: l.quantity,
      unit_price: l.unitPriceMinor, line_total: l.lineTotalMinor, available: l.available,
      url: l.productSlug ? '/produkt/' + encodeURIComponent(l.productSlug) : '/produkty',
      image: l.imageUrl ? { w400: l.imageUrl, w1200: variantUrl(l.imageUrl, 'w400', 'w1200'), alt: l.name } : null,
      color: l.imageColor ?? null,
    })),
  };
}

/** Preserve direct category pages, including those with no published products yet. */
export function emptyCategory(store: Pick<ApiStore, 'categories'>, url: unknown): boolean {
  if (typeof url !== 'string') return false;
  const path = url.split(/[?#]/, 1)[0].replace(/\/$/, '');
  if (!path.startsWith('/kategoria/')) return false;
  return store.categories.some((c) => c.hasProducts === false && path === '/kategoria/' + encodeURIComponent(c.slug));
}

/** Header menu: the merchant's own (Strony i blog → Menu sklepu) or, when none is set, the top-level categories. */
export function storeMenu(s: Pick<ApiStore, 'menu' | 'categories' | 'blogEnabled' | 'faq'>): { label: string; url: string }[] {
  const own = (s.menu ?? []).map((i) => ({ label: i.label, url: String(faqLink(s, i.path)) })).filter((i) => !isOffUrl(s, i.url) && !emptyCategory(s, i.url));
  if (own.length) return own;
  return s.categories.filter((c) => c.depth === 0 && c.hasProducts !== false).map((c) => ({ label: c.name, url: '/kategoria/' + encodeURIComponent(c.slug) }));
}

export function toCategory(c: ApiCategory) {
  return {
    id: c.id, parent_id: c.parentId, name: c.name, slug: c.slug, url: '/kategoria/' + encodeURIComponent(c.slug), depth: c.depth,
    image: c.image ? { w400: c.image['w400'], w1200: c.image['w1200'], alt: c.name } : null,
  };
}

/** Postal code shown as the example for each delivery country (the server checks the same formats). */
const POSTAL_EXAMPLE: Record<string, string> = {
  PL: '00-000', AT: '1010', BE: '1000', BG: '1000', CY: '1010', CZ: '110 00', DE: '10115', DK: '1050', EE: '10111', ES: '28001',
  FI: '00100', FR: '75001', GR: '105 57', HR: '10000', HU: '1011', IE: 'D02 X285', IT: '00118', LT: '01100', LU: '1009', LV: '1050',
  MT: 'VLT 1117', NL: '1011 AB', PT: '1000-001', RO: '010011', SE: '111 22', SI: '1000', SK: '811 01',
};
/** The country a page in this language most likely ships to. */
const LANGUAGE_COUNTRY: Record<string, string> = { de: 'DE', cs: 'CZ', sk: 'SK' };

/**
 * Checkout options for the template. Countries are named in the page's language (the API names them in Polish);
 * the preselected one follows the language when the store delivers there, otherwise Poland or the first on the list.
 */
export function toCheckout(o: ApiCheckoutOptions, requiresShipping = true, language: string | null = null) {
  const codes = o.countries?.length ? o.countries.map((c) => c.code) : ['PL'];
  let names: Intl.DisplayNames | null = null;
  try { names = new Intl.DisplayNames([language || 'pl'], { type: 'region' }); } catch { names = null; }
  const fallback = new Map((o.countries ?? []).map((c) => [c.code, c.name]));
  const preferred = (language && LANGUAGE_COUNTRY[language]) || 'PL';
  const selected = codes.includes(preferred) ? preferred : codes.includes('PL') ? 'PL' : codes[0];
  return {
    requires_shipping: requiresShipping,
    countries: codes.map((code) => ({ code, name: names?.of(code) ?? fallback.get(code) ?? code, postal_example: POSTAL_EXAMPLE[code] ?? '',
      selected: code === selected })),
    country: selected,
    shipping_methods: (requiresShipping ? o.shippingMethods.filter((m) => m.type !== 'DIGITAL') : []).map((m) => ({
      id: m.id, name: m.name, description: m.description, price: m.priceMinor, free_from: m.freeFromMinor, pickup_point: m.requiresPickupPoint,
      brand: toBrand(m.brand),
      kind: m.type,
      countries: (m.countries?.length ? m.countries : ['PL']).join(' '),
    })),
    payment_methods: o.paymentMethods.filter((p) => requiresShipping || p.method !== 'COD').map((p) => {
      const brand = toBrand(p.brand);
      return {
        method: p.method, label: p.label, fee: p.feeMinor, brand,
        accepts: (p.accepts ?? []).map(toBrand).filter((b): b is TplBrand => b !== null),
        // The order button names where the customer goes next
        submit_label: p.method === 'ONLINE' ? (brand ? `Zamawiam i płacę przez ${brand.name}` : 'Zamawiam i przechodzę do płatności') : null,
      };
    }),
  };
}

/** IBAN-style groups of four for reading a bank account number aloud. */
export function groupAccount(n: string): string {
  const m = /^([A-Z]{2})?(\d{26})$/.exec(n.replace(/\s/g, ''));
  if (!m) return n;
  return (m[1] ?? '') + m[2].slice(0, 2) + ' ' + m[2].slice(2).replace(/(.{4})/g, '$1 ').trim();
}

export function toOrder(o: ApiOrder, prefix = '') {
  return {
    number: o.number, name: prefix + o.number, status: o.status, payment_status: o.paymentStatus, payment_method: o.paymentMethod,
    paid: o.paymentStatus === 'PAID', canceled: o.status === 'CANCELED',
    awaiting_online: o.paymentMethod === 'ONLINE' && o.paymentStatus === 'UNPAID' && o.status !== 'CANCELED',
    items: o.items.map((i) => ({ name: i.name, image: lineImage(i.imageUrl, i.name), variant_title: i.variantTitle, quantity: i.quantity, line_total: i.lineTotalMinor })),
    subtotal: o.subtotalMinor, shipping: o.shippingMinor, payment_fee: o.paymentFeeMinor, gift_fee: o.giftFeeMinor ?? 0, gift_wrap_fee: o.giftWrapFeeMinor ?? 0, total: o.totalMinor, currency: o.currency,
    discount: o.discountMinor ?? 0, discount_code: o.discountCode ?? null,
    gift_card: o.giftCardMinor ?? 0, amount_due: o.totalMinor - (o.giftCardMinor ?? 0),
    shipping_method: o.shippingMethodName,
    bank_transfer: o.bankTransfer ? { holder: o.bankTransfer.bankAccountHolder, account: groupAccount(o.bankTransfer.bankAccountNumber),
      bank: o.bankTransfer.bankName, cancel_days: o.bankTransfer.unpaidCancelDays } : null,
    pickup_point: o.pickupPoint,
  };
}

/**
 * Questions and answers of a page, read from its own text: `## Temat` starts a topic, `### Pytanie?` a question, and what
 * follows (paragraphs, lists) is its answer. Text before the first question is the introduction. A template shows it as
 * an FAQ (accordions, search) — the merchant edits it like any other page, nothing is written into the template.
 */
export interface TplFaq {
  intro: Block[];
  topics: { id: string; title: string; questions: { question: string; blocks: Block[] }[] }[];
  count: number;
}
export function toFaq(blocks: Block[]): TplFaq {
  const intro: Block[] = [];
  const topics: TplFaq['topics'] = [];
  let topic: TplFaq['topics'][number] | null = null;
  let question: { question: string; blocks: Block[] } | null = null;
  const text = (b: Block) => ('inlines' in b ? b.inlines.map((i) => i.text).join('').trim() : '');
  for (const b of blocks) {
    if (b.type === 'h2') {
      topic = { id: `t${topics.length + 1}`, title: text(b), questions: [] };
      topics.push(topic);
      question = null;
    } else if (b.type === 'h3') {
      if (!topic) topics.push((topic = { id: `t${topics.length + 1}`, title: '', questions: [] }));
      question = { question: text(b), blocks: [] };
      topic.questions.push(question);
    } else if (question) question.blocks.push(b);
    else if (!topic) intro.push(b);
  }
  const kept = topics.filter((t) => t.questions.length > 0);
  return { intro, topics: kept, count: kept.reduce((n, t) => n + t.questions.length, 0) };
}

/** The store's FAQ as the API returns it (Strony i blog → FAQ in the panel). */
/** The contact page from the panel (Strony i blog → Kontakt). */
export interface ApiContact {
  title: string; intro: string | null; formEnabled: boolean;
  channels: { type: 'EMAIL' | 'PHONE'; label: string | null; value: string; note: string | null }[];
  hours: { days: string; hours: string; open: boolean }[];
  openingSpec: { days: string[]; opens: string; closes: string }[];
  hoursNote: string | null; responseTime: string | null; company: string | null; address: string | null;
}
export interface TplContact {
  title: string; intro: string; form_enabled: boolean;
  channels: { type: 'email' | 'phone'; kind: string; label: string; value: string; note: string; href: string }[];
  hours: { days: string; hours: string; open: boolean }[];
  hours_note: string; response_time: string; company: string; address: string;
  opening_spec: ApiContact['openingSpec'];
}
/** What a store without contact settings shows: the title and the form, as before the module existed. */
export const NO_CONTACT: ApiContact = { title: 'Kontakt', intro: null, formEnabled: true, channels: [], hours: [], openingSpec: [], hoursNote: null,
  responseTime: null, company: null, address: null };
export function toContact(c: ApiContact): TplContact {
  return {
    title: c.title || 'Kontakt', intro: c.intro ?? '', form_enabled: c.formEnabled !== false,
    channels: (c.channels ?? []).filter((ch) => ch.value).map((ch) => ch.type === 'PHONE'
      ? { type: 'phone' as const, kind: 'Telefon', label: ch.label ?? '', value: ch.value, note: ch.note ?? '', href: 'tel:' + ch.value.replace(/[^\d+]/g, '') }
      : { type: 'email' as const, kind: 'E-mail', label: ch.label ?? '', value: ch.value, note: ch.note ?? '', href: 'mailto:' + ch.value }),
    hours: c.hours ?? [], hours_note: c.hoursNote ?? '', response_time: c.responseTime ?? '', company: c.company ?? '', address: c.address ?? '',
    opening_spec: c.openingSpec ?? [],
  };
}

export interface ApiFaq { title: string; intro: string | null; items: { id: string; topic: string; question: string; answer: string }[]; updatedAt: string | null; }
export interface TplFaqPage {
  title: string; intro: string; count: number;
  topics: { id: string; number: string; title: string; count: number; questions: { id: string; question: string; answer: string; blocks: Block[] }[] }[];
}
/** Questions grouped by topic in the order the merchant set (a topic's place is that of its first question). */
export function toFaqPage(faq: ApiFaq): TplFaqPage {
  const topics: TplFaqPage['topics'] = [];
  const byName = new Map<string, TplFaqPage['topics'][number]>();
  let n = 0;
  for (const item of faq.items) {
    const name = item.topic.trim();
    let topic = byName.get(name.toLowerCase());
    if (!topic) {
      topic = { id: `temat-${topics.length + 1}`, number: String(topics.length + 1).padStart(2, '0'), title: name, count: 0, questions: [] };
      byName.set(name.toLowerCase(), topic);
      topics.push(topic);
    }
    topic.questions.push({ id: `pytanie-${++n}`, question: item.question, answer: item.answer, blocks: parseRichText(item.answer) });
    topic.count++;
  }
  return { title: faq.title, intro: faq.intro ?? '', count: n, topics };
}

// ------------------------------------------------------------------------------------------------- product reviews

export interface ApiProductReviews {
  summary: { average: number; count: number; distribution: number[] };
  reviews: ApiPage<{ authorName: string; rating: number; body: string | null; createdAt: string; reply: string | null; repliedAt: string | null; photos?: string[] }>;
}

export interface TplReviews {
  average: number; count: number;
  /** 5 → 1 stars: {stars, count, percent} */
  distribution: { stars: number; count: number; percent: number }[];
  items: { author: string; rating: number; body: string | null; date: string; iso: string; reply: string | null; photos?: string[] }[];
  page: number; pages: number; prev_url: string | null; next_url: string | null;
}

const REVIEW_DATE = new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Warsaw' });

/** Approved reviews of a product page (verified buyers only), with links to the other pages (`?opinie=N#opinie`). */
export function toReviews(r: ApiProductReviews, url: string): TplReviews {
  const count = r.summary.count;
  const pageNo = r.reviews.page + 1;
  const link = (n: number) => (n === 1 ? url : `${url}?opinie=${n}`) + '#opinie';
  return {
    average: r.summary.average, count,
    distribution: [5, 4, 3, 2, 1].map((stars) => {
      const n = r.summary.distribution[stars - 1] ?? 0;
      return { stars, count: n, percent: count ? Math.round((n / count) * 100) : 0 };
    }),
    items: r.reviews.items.map((i) => ({ author: i.authorName, rating: i.rating, body: i.body, date: REVIEW_DATE.format(new Date(i.createdAt)),
      iso: i.createdAt.slice(0, 10), photos: i.photos, reply: i.reply })),
    page: pageNo, pages: r.reviews.totalPages,
    prev_url: pageNo > 1 ? link(pageNo - 1) : null,
    next_url: pageNo < r.reviews.totalPages ? link(pageNo + 1) : null,
  };
}

// ---------------------------------------------------------------- loyalty points (customer account)

// Render locally, with a four-module quiet zone. No customer information goes to a QR service.
function loyaltyCard(number?: string | null) {
  if (!number || !/^[A-F0-9]{16}$/.test(number)) return null;
  const { size, data } = createQR('SKLEPOO:CARD:' + number, { errorCorrectionLevel: 'M' }).modules;
  let path = '';
  data.forEach((dark, i) => {
    if (dark) path += `M${4 + i % size} ${4 + Math.floor(i / size)}h1v1h-1z`;
  });
  return { size: size + 8, path, number: number.match(/.{4}/g)?.join(' ') };
}

export interface ApiLoyalty {
  cardNumber?: string | null;
  enabled: boolean;
  settings: { enabled: boolean; pointsPerZloty: number; pointsPerReward: number; rewardMinor: number; pendingDays: number };
  balance: number;
  pending: number;
  redeemableUnits: number;
  transactions: { points: number; kind: 'IN_STORE' | 'EARNED' | 'REVOKED' | 'REDEEMED' | 'ADJUSTED'; orderNumber: number | null; code: string | null;
    note: string | null; availableAt: string; createdAt: string }[];
  codes: { code: string; amountMinor: number; used: boolean; createdAt: string }[];
}

const LOYALTY_DATE = new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Warsaw' });

/** The account's „Punkty” tab: what to exchange (1–10 rewards and all at once), codes bought and the history in words. */
export function toLoyalty(l: ApiLoyalty, currency: string, prefix = '', now = Date.now()) {
  const s = l.settings;
  const units = new Set<number>();
  for (let u = 1; u <= Math.min(l.redeemableUnits, 10); u++) units.add(u);
  if (l.redeemableUnits > 0) units.add(l.redeemableUnits);
  const label = (t: ApiLoyalty['transactions'][number]) => {
    switch (t.kind) {
      case 'IN_STORE': return 'Zakup stacjonarny';
      case 'EARNED': return t.points > 0 ? 'Za zamówienie' : 'Korekta zamówienia';
      case 'REVOKED': return 'Zmiana lub anulowanie zamówienia';
      case 'REDEEMED': return t.code ? `Wymiana na kod ${t.code}` : 'Wymiana na kod rabatowy';
      default: return t.note ? `Korekta sklepu: ${t.note}` : 'Korekta sklepu';
    }
  };
  return {
    card: loyaltyCard(l.cardNumber), progress: Math.max(0, l.balance) % s.pointsPerReward,
    redeemable_value: l.redeemableUnits * s.rewardMinor, next_reward: s.pointsPerReward - Math.max(0, l.balance) % s.pointsPerReward,
    balance: l.balance, pending: l.pending, currency, points_per_zloty: s.pointsPerZloty, points_per_reward: s.pointsPerReward,
    reward: s.rewardMinor, pending_days: s.pendingDays, missing: Math.max(0, s.pointsPerReward - l.balance),
    options: [...units].map((u) => ({ units: u, points: u * s.pointsPerReward, value: u * s.rewardMinor })),
    codes: l.codes.map((c) => ({ code: c.code, amount: c.amountMinor, used: c.used })),
    history: l.transactions.map((t) => ({
      label: label(t), points: t.points, date: LOYALTY_DATE.format(new Date(t.createdAt)),
      order_url: t.orderNumber != null ? `/konto/zamowienia/${t.orderNumber}` : null, order_name: t.orderNumber != null ? `nr ${prefix}${t.orderNumber}` : null,
      pending: new Date(t.availableAt).getTime() > now, available_date: LOYALTY_DATE.format(new Date(t.availableAt)),
    })),
  };
}
