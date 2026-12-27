/**
 * Analytics and advertising tags of a store (GA4, Google Tag Manager, Meta Pixel). The page only carries their public
 * ids and the data of the page's e-commerce event; the runtime shows the consent banner and loads a tag after the
 * visitor's consent (Consent Mode v2, basic: nothing from Google or Meta is loaded before a choice).
 */

export interface StoreTrackingIds {
  ga4Id: string | null;
  gtmId: string | null;
  metaPixelId: string | null;
}

/** E-commerce event of the page, in GA4 terms (the runtime maps it for Meta). */
export interface PageEvent {
  name: 'view_item' | 'begin_checkout' | 'view_cart' | 'purchase';
  currency: string;
  value: number;
  transaction_id?: string;
  items: { item_id?: string; item_name: string; item_variant?: string | null; price?: number; quantity: number }[];
}

const GA4 = /^G-[A-Z0-9]{4,16}$/;
const GTM = /^GTM-[A-Z0-9]{4,12}$/;
const PIXEL = /^[0-9]{8,20}$/;

/** Only well-formed ids go into the page (the API validates them too). Null when the store uses no tags. */
export function trackingConfig(t: StoreTrackingIds | null | undefined): StoreTrackingIds | null {
  if (!t) return null;
  const clean = {
    ga4Id: t.ga4Id && GA4.test(t.ga4Id) ? t.ga4Id : null,
    gtmId: t.gtmId && GTM.test(t.gtmId) ? t.gtmId : null,
    metaPixelId: t.metaPixelId && PIXEL.test(t.metaPixelId) ? t.metaPixelId : null,
  };
  return clean.ga4Id || clean.gtmId || clean.metaPixelId ? clean : null;
}

const GOOGLE = {
  script: ['https://www.googletagmanager.com'],
  connect: ['https://*.google-analytics.com', 'https://*.analytics.google.com', 'https://www.googletagmanager.com', 'https://*.g.doubleclick.net',
    'https://www.google.com'],
  img: ['https://*.google-analytics.com', 'https://*.analytics.google.com', 'https://www.googletagmanager.com', 'https://*.g.doubleclick.net',
    'https://www.google.com', 'https://www.google.pl'],
  frame: ['https://www.googletagmanager.com'],
};
const META = {
  script: ['https://connect.facebook.net'],
  connect: ['https://www.facebook.com', 'https://connect.facebook.net'],
  img: ['https://www.facebook.com'],
  frame: [] as string[],
};

/**
 * The page's Content-Security-Policy with the hosts of the store's tags added (only for stores that use them). Inline
 * scripts stay forbidden: GTM "Custom HTML" tags do not run — GA4, Google Ads and other built-in tags do.
 */
export function widenCsp(csp: string, t: StoreTrackingIds): string {
  const add: Record<string, string[]> = { 'script-src': [], 'connect-src': [], 'img-src': [], 'frame-src': [] };
  const sets = [...(t.ga4Id || t.gtmId ? [GOOGLE] : []), ...(t.metaPixelId ? [META] : [])];
  for (const s of sets) {
    add['script-src'].push(...s.script);
    add['connect-src'].push(...s.connect);
    add['img-src'].push(...s.img);
    add['frame-src'].push(...s.frame);
  }
  const directives = csp.split(';').map((d) => d.trim()).filter(Boolean);
  for (const [name, hosts] of Object.entries(add)) {
    if (!hosts.length) continue;
    const i = directives.findIndex((d) => d.split(/\s+/)[0] === name);
    const unique = [...new Set(hosts)];
    if (i >= 0) directives[i] = [directives[i], ...unique.filter((h) => !directives[i].split(/\s+/).includes(h))].join(' ');
    else directives.push([name, "'self'", ...unique].join(' '));
  }
  return directives.join('; ');
}

interface ProductLike { id: string; name: string; price: number; currency: string; brand?: string | null; category_name?: string | null }
interface OrderLike { number: number; total: number; currency: string; items: { name: string; variant_title: string | null; quantity: number; line_total: number }[] }

/** The e-commerce event a page reports (amounts in major units, as GA4 and Meta expect). */
interface CartLike { currency: string; total: number; lines: { product_id: string; name: string; variant_title: string | null; quantity: number; unit_price: number }[] }

/** The e-commerce event a page reports (amounts in major units, as GA4 and Meta expect). */
export function pageEvent(type: string, data: Record<string, unknown>, cart: CartLike | null): PageEvent | null {
  if (type === 'product' && data['product']) {
    const p = data['product'] as ProductLike;
    return { name: 'view_item', currency: p.currency, value: p.price / 100, items: [{ item_id: p.id, item_name: p.name, price: p.price / 100, quantity: 1 }] };
  }
  if (type === 'order' && data['order']) {
    const o = data['order'] as OrderLike;
    return {
      name: 'purchase', currency: o.currency, value: o.total / 100, transaction_id: String(o.number),
      items: o.items.map((i) => ({ item_name: i.name, item_variant: i.variant_title, quantity: i.quantity, price: i.quantity ? i.line_total / i.quantity / 100 : 0 })),
    };
  }
  if ((type === 'checkout' || type === 'cart') && cart?.lines?.length) {
    return {
      name: type === 'checkout' ? 'begin_checkout' : 'view_cart', currency: cart.currency, value: cart.total / 100,
      items: cart.lines.map((l) => ({ item_id: l.product_id, item_name: l.name, item_variant: l.variant_title, quantity: l.quantity, price: l.unit_price / 100 })),
    };
  }
  return null;
}

/**
 * Statystyki → Ruch i konwersja: what the shop script reports with the page view (the store's own counting — no
 * cookies, nothing about the visitor): the page type, the product on a product page, the order number on the
 * confirmation page and the search term with the number of results.
 */
export interface VisitInfo { type: string; product?: string; order?: number; term?: string; results?: number }

export function visitInfo(type: string, data: Record<string, unknown>): VisitInfo {
  const out: VisitInfo = { type };
  const product = data['product'] as { id?: unknown } | undefined;
  if (type === 'product' && typeof product?.id === 'string') out.product = product.id;
  const order = data['order'] as { number?: unknown } | undefined;
  if (type === 'order' && typeof order?.number === 'number') out.order = order.number;
  const catalog = data['catalog'] as { q?: unknown; total?: unknown } | undefined;
  if (type === 'catalog' && typeof catalog?.q === 'string' && catalog.q.trim()) {
    out.term = catalog.q.trim().slice(0, 100);
    out.results = typeof catalog.total === 'number' ? catalog.total : undefined;
  }
  return out;
}
