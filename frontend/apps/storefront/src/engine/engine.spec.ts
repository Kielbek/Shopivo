import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { parseRichText, swatchFor } from '@shopivo/shared-models';
import { imageSize } from './image-size';
import { designCss, orderedSections, TemplateRenderer, eagerFirstImages, formatMoney, resolveLink } from './renderer';
import { routeOf } from './routes';
import { visitInfo } from './tracking';
import { catalogPages, pageNumber, readCookie, validPreviewToken } from './request-utils';
import { isShown, toTplDate, toTplPromotionInfo, warsawToUtc } from './schedule';
import { safeLink, settingValue, settingsOf } from './settings';
import type { ApiCard, ApiCart, ApiStore, StoreApi } from './store-data';
import { ApiError, StoreApi as Api, cartSuggestionsQuery, ordersPause, maintenancePause, polishToday, dispatchInfo, shareLinks, DEFAULT_PREFERENCES, faqLink, groupAccount, isBlogUrl, isOffUrl, toFaqPage, type ApiFaq, toContact, NO_CONTACT, type ApiContact, lineImage, toCart, toCheckout, toOrder, toPostCard, toFaq, toPostImage, toProduct, toProductDetail, toLoyalty } from './store-data';
import { PAGE_TYPES, loadAll, loadShared, templatesDir, type TemplatePackage } from './template-package';

const packages = loadAll(templatesDir());

/** Template packages installed 1:1 as their authors delivered them: the engine adapts to them, not the other way round. */
const AUTHOR_PACKAGES = new Set(['DISTRICTSTUDIO', 'AUTOMOTO', 'VOLTO', 'LUNEA', 'MAISON', 'VERRA', 'RYTM', 'BABEL', 'FALA']);

function card(i: number, extra: Partial<ApiCard> = {}): ApiCard {
  return {
    id: `00000000-0000-4000-8000-00000000000${i}`, slug: `zabawka-${i}`, name: `Zabawka <${i}>`, brand: null, priceMinor: 1799,
    maxPriceMinor: 1799, compareAtMinor: 2299, lowestPrice30dMinor: 1999, currency: 'PLN', available: true,
    imageUrl: `/api/v1/media/t/i${i}/w400.png`, imageAlt: null, imageColor: '#963bb0', ...extra,
  };
}

const store: ApiStore = {
  name: 'Sklep "Mały" & Duży', status: 'PUBLISHED', open: true, preview: false, currency: 'PLN', hostname: 'x.shopivo.pl',
  theme: { code: 'BAWILOO', settings: {} },
  categories: [
    { id: 'c1', parentId: null, name: 'Pluszaki', slug: 'pluszaki', depth: 0, image: { w400: '/c1-w400.png', w1200: '/c1-w1200.png' } },
    { id: 'c2', parentId: 'c1', name: 'Misie', slug: 'misie', depth: 1, image: null },
  ],
  footerLinks: [{ title: 'Polityka prywatności', path: '/strona/polityka-prywatnosci', systemKey: 'PRIVACY' }],
  themeImages: {}, panelOrigin: null,
};

/** A storefront API stand-in that answers every list with the same cards and records the requests. */
function fakeApi(calls: string[]): StoreApi {
  const answer = (path: string): unknown => {
    calls.push(path);
    if (path.startsWith('/posts?')) return { items: [] };
    if (path.startsWith('/products?')) return { items: [card(1), card(2)], page: 0, size: 12, totalItems: 2, totalPages: 1 };
    return [card(1), card(2), card(3)];
  };
  return {
    get: async (path: string) => answer(path),
    optional: async (path: string) => answer(path),
    cart: async () => null,
  } as unknown as StoreApi;
}

describe('stylesheets', () => {
  // A rule cut in half (an unclosed "{" or a stray "}") silently swallows everything after it — e.g. whole sections
  // end up inside an @media block and work on phones only.
  const balanced = (css: string) => {
    let depth = 0;
    for (const ch of css.replace(/\/\*[\s\S]*?\*\//g, '')) {
      if (ch === '{') depth++;
      else if (ch === '}' && --depth < 0) return false;
    }
    return depth === 0;
  };
  it('of the shared parts and of every template have balanced braces', () => {
    expect(balanced(loadShared().css)).toBe(true);
    for (const p of packages.values()) for (const file of p.styles) expect(balanced(readFileSync(join(p.dir, file), "utf8")), `${p.code} ${file}`).toBe(true);
  });
});

describe('template packages', () => {
  it('load with every page, section schema and asset', () => {
    expect([...packages.keys()]).toContain('BAWILOO');
    const p = packages.get('BAWILOO')!;
    for (const type of PAGE_TYPES) expect(p.pages[type].order.length).toBeGreaterThan(0);
    expect(p.assets.get('hero.webp')).toEqual({ width: 1738, height: 675 });
    expect(p.assets.get('cat-pluszaki.png')).toEqual({ width: 268, height: 297 });
  });

  it('attach smaller WebP copies to a large picture instead of listing them as assets', () => {
    const p = packages.get('BAWILOO')!;
    expect([...p.assets.keys()].some((f) => /\.w\d+\.webp$/.test(f))).toBe(false);
    const widths = p.variants.get('hero.webp')!.map((c) => c.width);
    expect(widths).toContain(400);
    expect(widths).toEqual([...widths].sort((a, b) => a - b));
    expect(Math.max(...widths)).toBeLessThanOrEqual(1738);
    expect(p.assets.has('fonts/nunito-sans-latin-wght-normal.woff2')).toBe(true);
  });

  // The designer's stylesheet is compiled Tailwind: a utility class that is not in it does nothing. Every class the
  // template's Liquid uses must exist in its CSS (new ones go to the "Shopivo additions" block).
  it.each([...packages.values()].map((p) => [p.code, p] as const))('%s uses only classes its stylesheet defines', (_code, p: TemplatePackage) => {
    // The shared sections' stylesheet is on every page too
    const css = p.styles.map((f) => readFileSync(join(p.dir, f), 'utf8')).join('\n') + loadShared().css;
    const escape = (c: string) => c.replace(/([[\]()/:#.,%!&+*'>=~@])/g, '\\$1');
    const sources = [...p.sections.values()].map((s) => s.source).concat(Object.values(p.snippets), p.layout);
    const missing = new Set<string>();
    const known = new Set(['product-card', 'category-link']);
    for (const src of sources) {
      const plain = src.replace(/\{%[\s\S]*?%\}|\{\{[\s\S]*?\}\}/g, '');
      const lists = [...plain.matchAll(/class="([^"]*)"/g)].map((m) => m[1]);
      lists.push(...[...src.matchAll(/(?:classes|del_class|field|gold|outline)\s*[:=]\s*'([^']*)'/g)].map((m) => m[1]));
      for (const list of lists) for (const c of list.split(/\s+/).filter(Boolean)) {
        // a class completed by a setting ("shop-scheme--{{ … }}") is checked by its variants in the CSS
        if (!known.has(c) && !c.endsWith('-') && !css.includes('.' + escape(c))) missing.add(c);
      }
    }
    expect([...missing]).toEqual([]);
  });
});

describe('settings', () => {
  it('fall back to schema defaults and keep only safe values', () => {
    const schema = [
      { id: 'title', type: 'text' as const, label: '', default: 'Domyślny', max: 10 },
      { id: 'url', type: 'url' as const, label: '', default: '/produkty' },
      { id: 'n', type: 'number' as const, label: '', default: 6, min: 2, max: 12 },
      { id: 'style', type: 'select' as const, label: '', default: 'a', options: [{ value: 'a', label: '' }, { value: 'b', label: '' }] },
    ];
    expect(settingsOf(schema, undefined)).toEqual({ title: 'Domyślny', url: '/produkty', n: 6, style: 'a' });
    expect(settingsOf(schema, { title: 'Bardzo długi tytuł\u0000', url: 'javascript:alert(1)', n: 99, style: 'x' }))
      .toEqual({ title: 'Bardzo dłu', url: '/produkty', n: 12, style: 'a' });
    expect(settingValue({ id: 'p', type: 'product_list', label: '' }, { source: 'category' })).toEqual({ source: 'newest', count: 4 });
    expect(settingValue({ id: 'p', type: 'product_list', label: '' }, { source: 'sale', category: 'pluszaki', count: 50 }))
      .toEqual({ source: 'sale', category: 'pluszaki', count: 24 });
  });

  it('keep points on a picture within it, to one decimal; an optional point may be unset', () => {
    const point = { id: 'p', type: 'point' as const, label: '', default: { x: 50, y: 50 } };
    const optional = { id: 'm', type: 'point' as const, label: '', default: null };
    expect(settingValue(point, { x: 12.345, y: 140 })).toEqual({ x: 12.3, y: 100 });
    expect(settingValue(point, { x: 'a', y: 1 })).toEqual({ x: 50, y: 50 });
    expect(settingValue(point, undefined)).toEqual({ x: 50, y: 50 });
    expect(settingValue(optional, undefined)).toBeNull();
    expect(settingValue(optional, null)).toBeNull();
    expect(settingValue(optional, { x: -5, y: 30 })).toEqual({ x: 0, y: 30 });
  });

  it('allow only store links, anchors, https and legal page placeholders', () => {
    expect(['/produkty', '#contact', 'https://x.pl/a', 'legal:PRIVACY', 'mailto:a@b.pl'].map(safeLink))
      .toEqual(['/produkty', '#contact', 'https://x.pl/a', 'legal:PRIVACY', 'mailto:a@b.pl']);
    expect(['//evil.com', 'http://x.pl', 'javascript:alert(1)', 'legal:OTHER', '/a b'].map(safeLink)).toEqual(['', '', '', '', '']);
    expect(resolveLink('legal:PRIVACY', [{ key: 'PRIVACY', url: '/strona/p' }])).toBe('/strona/p');
    expect(resolveLink('legal:TERMS', [])).toBe('/');
  });
});

describe('eager first images', () => {
  it('load the first pictures of the page at once and the first one before the rest', () => {
    const html = '<img src="a" loading="lazy"><img src="b" loading=\'lazy\'><img src="c" loading="lazy">';
    expect(eagerFirstImages(html, 2)).toBe('<img fetchpriority="high" src="a" loading="eager"><img src="b" loading="eager"><img src="c" loading="lazy">');
    expect(eagerFirstImages('<img src="a" fetchpriority="low">', 1)).toBe('<img src="a" fetchpriority="low">');
    // the next slides of a carousel stay lazy and leave their places to pictures on screen
    expect(eagerFirstImages('<img src="a" loading="lazy"><img src="b" hidden loading="lazy"><img src="c" loading="lazy">', 2))
      .toBe('<img fetchpriority="high" src="a" loading="eager"><img src="b" hidden loading="lazy"><img src="c" loading="eager">');
    expect(eagerFirstImages('<img src="h" data-hidden="x" loading="lazy">', 1)).toBe('<img fetchpriority="high" src="h" data-hidden="x" loading="eager">');
  });
});

describe('rendering', () => {
  it('keeps merchant links in the header without repeating built-in shortcuts', async () => {
    for (const code of ['FALA', 'BABEL', 'RYTM', 'VERRA', 'LUNEA', 'MAISON']) {
      const pkg = packages.get(code)!;
      const renderer = new TemplateRenderer(pkg, '/_t/test/1');
      const menu = [{ label: 'Katalog', path: '/produkty' }, { label: 'Napisz do nas', path: '/kontakt' }];
      const ctx = { pkg, api: fakeApi([]), store: { ...store, faq: false, menu },
        pageType: 'index' as const, page: {}, cart: toCart(null), head: '', footer: '' };
      const doc = structuredClone(pkg.groups.header);
      const header = (await renderer.renderDoc(ctx, doc)).get('header')!;
      const nav = header.split('<nav aria-label="Menu główne">')[1].split('</nav>')[0];
      expect(nav, code).toContain('>Napisz do nas</a>');
      expect(nav, code).not.toContain('Pomoc i FAQ');
      for (const { path } of menu) expect(nav.split('href="' + path + '"'), code).toHaveLength(2);
    }
  });

  it('keeps footer destinations unique and available across themes, including saved navigation', async () => {
    for (const pkg of packages.values()) {
      const renderer = new TemplateRenderer(pkg, '/_t/test/1');
      const ctx = { pkg, api: fakeApi([]), store: { ...store, faq: false, blogEnabled: false },
        pageType: 'index' as const, page: {}, cart: toCart(null), head: '', footer: '' };
      const doc = structuredClone(pkg.groups.footer);
      const group = Object.values(doc.sections['footer'].blocks ?? {}).find(b => b.type === 'links')!;
      group.settings = { title: 'Linki', links: [
        { label: 'Kontakt', url: '/kontakt' }, { label: 'Kopia', url: '/strona/kontakt' },
        { label: 'Brak dokumentu', url: 'legal:TERMS' }, { label: 'Polityka', url: 'legal:PRIVACY' },
        { label: 'FAQ', url: '/faq' }, { label: 'Blog', url: '/blog' },
      ] };
      const html = (await renderer.renderDoc(ctx, doc)).get('footer')!;
      const urls = [...html.matchAll(/<a [^>]*href="([^"]*)"/g)].map(m => m[1]);
      expect(urls, pkg.code).toContain('/kontakt');
      expect(urls, pkg.code).toContain('/strona/polityka-prywatnosci');
      expect(new Set(urls).size, pkg.code).toBe(urls.length);
      expect(html, pkg.code).not.toMatch(/Brak dokumentu|href="\/(?:blog|faq)"|href=""|Polska ·/);
      expect(html, pkg.code).toContain('&amp; Duży');
      const checkout = await renderer.renderDoc({ ...ctx, pageType: 'checkout' }, doc);
      expect(checkout.get('footer'), pkg.code).toContain('Informacje prawne');
      expect(checkout.get('footer'), pkg.code).not.toContain('shop-foot__grid');
      expect(checkout.has('newsletter'), pkg.code).toBe(false);
      expect(group.settings['links']).toHaveLength(6);
    }
  });

  it('renders the home page with store data, escaped merchant text and no editor attributes for visitors', async () => {
    const p = packages.get('BAWILOO')!;
    const calls: string[] = [];
    const r = new TemplateRenderer(p, '/_t/bawiloo/' + p.version);
    const html = await r.renderPage({
      pkg: p, api: fakeApi(calls), store, pageType: 'index', page: {}, cart: toCart(null), head: '<title>T</title>', footer: '',
    });
    expect(html).toContain('KAŻDA ZABAWKA<br/>TO NOWA RADOŚĆ');
    expect(html).toMatch(/Sklep &(quot|#34);Mały&(quot|#34); &amp; Duży/); // store name escaped
    expect(html).not.toContain('"Mały"');
    expect(html).toContain('Zabawka &lt;1&gt;');
    expect(html).not.toContain('<1>');
    expect(html).toContain('PLUSZAKI');
    expect(html).not.toContain('MISIE'); // only top-level categories
    expect(html).toContain('href="/strona/polityka-prywatnosci"');
    // the hero comes in sizes for each screen; the first picture of the page is not lazy and goes first
    const hero = html.match(/<img[^>]*hero\.w1200\.webp[^>]*>/)![0];
    expect(hero).toContain('/_t/bawiloo/' + p.version + '/hero.w400.webp 400w');
    expect(hero).toContain('fetchpriority="high"');
    expect(html.match(/fetchpriority="high"/g)).toHaveLength(1);
    expect(html).toContain('<link rel="preload" href="/_t/bawiloo/' + p.version + '/fonts/nunito-sans-latin-wght-normal.woff2"');
    expect(html).toContain('Najniższa cena z 30 dni przed obniżką');
    expect(html).toContain('--product-color:#963bb0');
    expect(html).not.toContain('data-shop-edit');
    expect(calls).toContain('/collections/bestsellery?limit=6');
    expect(calls).toContain('/collections/promocje?limit=5');
    expect(calls).toContain('/posts?page=0&size=3');
    expect(html).not.toContain('class="toy-journal"');
  });

  it('gives each category of a catalogue filter its own products (Lullora)', async () => {
    const calls: string[] = [];
    const p = packages.get('LULLORA')!;
    const html = await new TemplateRenderer(p, '/_t/l/1').renderSections({
      pkg: p, api: fakeApi(calls), store, pageType: 'index', page: {}, cart: toCart(null), head: '', footer: '',
    }, ['catalog']);
    expect(calls).toContain('/products?size=9&kategoria=pluszaki');
    expect(html['catalog']).toContain('data-cat-panel="pluszaki"');
    expect(html['catalog'].match(/data-cat-panel="pluszaki"[\s\S]*?<\/div>\n/)?.[0]).toContain('Zabawka &lt;1&gt;');
    expect(html['catalog']).not.toContain('data-cat="misie"'); // only top-level categories
  });

  it('adds editor hooks only while editing', async () => {
    const p = packages.get('BAWILOO')!;
    const r = new TemplateRenderer(p, '/_t/b/1');
    const html = await r.renderSections({
      pkg: p, api: fakeApi([]), store, pageType: 'index', page: {}, cart: toCart(null), head: '', footer: '', editing: true,
    }, ['hero', 'benefits']);
    expect(Object.keys(html).sort()).toEqual(['benefits', 'hero']);
    expect(html['hero']).toContain('data-shop-edit="hero:heading" data-shop-edit-type="textarea"');
    expect(html['hero']).toContain('data-shop-edit="hero:image" data-shop-edit-type="image"');
    expect(html['benefits']).toContain('data-shop-block="benefits/benefit-1"');
    expect(html['benefits']).toContain('data-shop-edit="benefits/benefit-1:title" data-shop-edit-type="text"');
  });
  it('shows "Zaloguj się przez Google" as a real link in every template, only when the store has it on', async () => {
    for (const p of packages.values()) {
      const r = new TemplateRenderer(p, '/_t/x/1');
      const render = (google: string | null, error: string | null = null) => r.renderPage({
        pkg: p, api: fakeApi([]), store, pageType: 'auth', page: { auth: { view: 'login', captcha_site_key: null, google, error } },
        cart: toCart(null), head: '', footer: '',
      });
      const on = await render('/api/v1/storefront/account/google/start?powrot=%2Fkonto', 'Logowanie przez Google zostało przerwane.');
      expect(on, p.code).toMatch(/<a class="[^"]+" href="\/api\/v1\/storefront\/account\/google\/start\?powrot=%2Fkonto" rel="nofollow"><svg/);
      expect(on, p.code).not.toContain('&lt;a class=');
      expect(on, p.code).not.toContain('class="false"');
      expect(on, p.code).toContain('role="alert">Logowanie przez Google zostało przerwane.</p>');
      const off = await render(null);
      expect(off, p.code).not.toContain('account/google');
    }
  });
});

describe('checkout logos', () => {
  it('show the courier and payment operator logos in every template, and name the operator on the order button', async () => {
    const checkout = toCheckout({
      shippingMethods: [
        { id: 's1', name: 'Paczkomat', description: null, type: 'PARCEL_LOCKER', priceMinor: 1299, freeFromMinor: null, requiresPickupPoint: true, brand: 'inpost' },
        { id: 's2', name: 'Kurier', description: null, type: 'COURIER', priceMinor: 1599, freeFromMinor: null, requiresPickupPoint: false, brand: 'dpd' },
        { id: 's3', name: 'Odbiór osobisty', description: null, type: 'PICKUP', priceMinor: 0, freeFromMinor: null, requiresPickupPoint: false, brand: null },
        { id: 's4', name: 'Kurier X', description: null, type: 'COURIER', priceMinor: 0, freeFromMinor: null, requiresPickupPoint: false, brand: 'a"><b' },
      ],
      paymentMethods: [
        { method: 'ONLINE', label: 'Płatność online (Przelewy24)', feeMinor: 0, brand: 'przelewy24', accepts: ['blik', 'visa', 'mastercard'] },
        { method: 'COD', label: 'Za pobraniem', feeMinor: 500 },
      ],
    });
    expect(checkout.shipping_methods[3].brand).toBeNull(); // unsafe code dropped
    const cart = toCart({ currency: 'PLN', itemCount: 1, subtotalMinor: 1000, checkoutReady: true, lines: [{ variantId: 'v', productId: 'p', name: 'Kubek',
      variantTitle: null, quantity: 1, unitPriceMinor: 1000, lineTotalMinor: 1000, available: true, productSlug: 'kubek', imageUrl: null, imageColor: null }] } as never);
    for (const p of packages.values()) {
      const r = new TemplateRenderer(p, '/_t/x/1');
      const html = await r.renderPage({ pkg: p, api: fakeApi([]), store, pageType: 'checkout', page: { checkout }, cart, head: '', footer: '' });
      expect(html, p.code).toContain('src="/_shop/brands/inpost.svg" alt="InPost"');
      expect(html, p.code).toContain('src="/_shop/brands/dpd.svg" alt="DPD"');
      expect(html, p.code).toContain('src="/_shop/brands/przelewy24.png" alt="Przelewy24"');
      expect(html, p.code).toContain('alt="BLIK"');
      expect(html, p.code).toContain('data-submit-label="Zamawiam i płacę przez Przelewy24"');
      expect(html, p.code).toContain('shop-brand-icon'); // pickup and cash on delivery: neutral pictograms
      expect(html, p.code).not.toContain('a"><b');
    }
  });
});

describe('gift note at checkout', () => {
  it('shows the note with its price (or free) and a summary row for a paid one, in every template', async () => {
    const checkout = toCheckout({ shippingMethods: [{ id: 's1', name: 'Kurier', description: null, type: 'COURIER', priceMinor: 1500, freeFromMinor: null,
      requiresPickupPoint: false, brand: null }], paymentMethods: [{ method: 'COD', label: 'Za pobraniem', feeMinor: 0 }] });
    const cart = toCart({ currency: 'PLN', itemCount: 1, subtotalMinor: 1000, checkoutReady: true, lines: [{ variantId: 'v', productId: 'p', name: 'Kubek',
      variantTitle: null, quantity: 1, unitPriceMinor: 1000, lineTotalMinor: 1000, available: true, productSlug: 'kubek', imageUrl: null, imageColor: null }] } as never);
    const withGift = (giftNote: boolean, giftNoteFeeMinor: number) => ({ ...store,
      preferences: { ...DEFAULT_PREFERENCES, checkout: { ...DEFAULT_PREFERENCES.checkout, giftNote, giftNoteFeeMinor } } }) as typeof store;
    for (const p of packages.values()) {
      const r = new TemplateRenderer(p, '/_t/x/1');
      const render = (s: typeof store) => r.renderPage({ pkg: p, api: fakeApi([]), store: s, pageType: 'checkout', page: { checkout }, cart, head: '', footer: '' });
      const paid = await render(withGift(true, 750));
      expect(paid, p.code).toMatch(/shop-gift__price">\+7,50\s?zł/);
      expect(paid, p.code).toContain('name="giftMessage" data-fee="750"');
      expect(paid, p.code).toContain('data-shop-gift-row hidden');
      const free = await render(withGift(true, 0));
      expect(free, p.code).toContain('shop-gift__price">bezpłatnie');
      expect(free, p.code).not.toContain('data-shop-gift-row');
      expect(await render(withGift(false, 750)), p.code).not.toContain('shop-gift');
      // gift wrapping, alone and together with the note: each option with its own price
      const wrapStore = (giftNote: boolean, giftWrapFeeMinor: number) => ({ ...store, preferences: { ...DEFAULT_PREFERENCES,
        checkout: { ...DEFAULT_PREFERENCES.checkout, giftNote, giftNoteFeeMinor: 0, giftWrap: true, giftWrapFeeMinor } } }) as typeof store;
      const wrapOnly = await render(wrapStore(false, 1299));
      expect(wrapOnly, p.code).toContain('To prezent? Zapakujemy go');
      expect(wrapOnly, p.code).toMatch(/shop-gift__price">\+12,99\s?zł/);
      expect(wrapOnly, p.code).toContain('name="giftWrap" value="1" data-fee="1299"');
      expect(wrapOnly, p.code).toContain('data-shop-wrap-row hidden');
      expect(wrapOnly, p.code).not.toContain('name="giftMessage"');
      const both = await render(wrapStore(true, 0));
      expect(both, p.code).toContain('Zapakujemy go i dołączymy liścik');
      expect(both, p.code).toContain('name="giftMessage"');
      expect(both, p.code).toMatch(/shop-gift__opt-price">bezpłatnie/);
      expect(both, p.code).not.toContain('data-shop-wrap-row');
    }
  });
});

describe('discount codes at checkout', () => {
  it('offer the code field, show the discount and the total after it, or why the code does not apply, in every template', async () => {
    const checkout = toCheckout({ shippingMethods: [{ id: 's1', name: 'Kurier', description: null, type: 'COURIER', priceMinor: 1500, freeFromMinor: null,
      requiresPickupPoint: false, brand: null }], paymentMethods: [{ method: 'COD', label: 'Za pobraniem', feeMinor: 0 }] });
    const base = { currency: 'PLN', itemCount: 1, subtotalMinor: 13000, checkoutReady: true, lines: [{ variantId: 'v', productId: 'p', name: 'Buty',
      variantTitle: null, quantity: 1, unitPriceMinor: 13000, lineTotalMinor: 13000, available: true, productSlug: 'buty', imageUrl: null, imageColor: null }] };
    const withCode = toCart({ ...base, discount: { code: 'LATO10', label: '−10% na zamówienie', amountMinor: 1300, freeShipping: false, problem: null } } as never);
    const freeDelivery = toCart({ ...base, discount: { code: 'DOSTAWA', label: 'Darmowa dostawa', amountMinor: 0, freeShipping: true, problem: null } } as never);
    const broken = toCart({ ...base, discount: { code: 'LATO10', label: '−10% na zamówienie', amountMinor: 0, freeShipping: false, problem: 'Kod <LATO10> wygasł.' } } as never);
    expect(withCode.total).toBe(11700);
    expect(broken.total).toBe(13000);
    for (const p of packages.values()) {
      const r = new TemplateRenderer(p, '/_t/x/1');
      const render = (cart: unknown) => r.renderPage({ pkg: p, api: fakeApi([]), store, pageType: 'checkout', page: { checkout }, cart: cart as never, head: '', footer: '' });
      const none = await render(toCart(base as never));
      expect(none, p.code).toContain('Masz kod rabatowy?');
      expect(none, p.code).toContain('data-shop-discount-input');
      expect(none, p.code).not.toMatch(/data-shop-discount-input[^>]*name=/); // not part of the order form data
      const applied = await render(withCode);
      expect(applied, p.code).toContain('data-discount="1300"');
      expect(applied, p.code).toContain('shop-discount-line');
      expect(applied, p.code).toMatch(/data-shop-total="total">117,00\s?zł/);
      expect(applied, p.code).toContain('data-shop-discount-remove');
      expect(await render(freeDelivery), p.code).toContain('data-free-shipping="1"');
      const problem = await render(broken);
      expect(problem, p.code).toContain('shop-discount__applied--problem');
      expect(problem, p.code).toContain('Kod &lt;LATO10&gt; wygasł.');
      expect(problem, p.code).toContain('data-discount="0"');
      expect(problem, p.code).not.toContain('shop-discount-line');
    }
  });
});

describe('gift cards at checkout and on the order', () => {
  it('take card codes in the code field, show the card row and what is left to pay, in every template', async () => {
    const checkout = toCheckout({ shippingMethods: [{ id: 's1', name: 'Kurier', description: null, type: 'COURIER', priceMinor: 1500, freeFromMinor: null,
      requiresPickupPoint: false, brand: null }], paymentMethods: [{ method: 'COD', label: 'Za pobraniem', feeMinor: 0 }] });
    const base = { currency: 'PLN', itemCount: 1, subtotalMinor: 13000, checkoutReady: true, discount: null, lines: [{ variantId: 'v', productId: 'p', name: 'Buty',
      variantTitle: null, quantity: 1, unitPriceMinor: 13000, lineTotalMinor: 13000, available: true, productSlug: 'buty', imageUrl: null, imageColor: null }] };
    const offered = toCart({ ...base, giftCards: true } as never);
    const withCard = toCart({ ...base, giftCards: true, giftCard: { last4: 'Q7XZ', balanceMinor: 5000, problem: null } } as never);
    const usedUp = toCart({ ...base, giftCards: true, giftCard: { last4: 'Q7XZ', balanceMinor: 0, problem: 'Saldo <karty> zostało już wykorzystane.' } } as never);
    expect(withCard.gift_card).toEqual({ last4: 'Q7XZ', balance: 5000, problem: null, active: true });
    const order = toOrder({ number: 7, status: 'NEW', paymentStatus: 'UNPAID', paymentMethod: 'BANK_TRANSFER', items: [
      { name: 'Buty', variantTitle: '42', quantity: 1, lineTotalMinor: 12000, imageUrl: '/api/v1/theme-assets/automoto/p-1-w400.jpg' },
      { name: 'Sznurówki', variantTitle: null, quantity: 2, lineTotalMinor: 1000 },
    ], subtotalMinor: 13000,
      shippingMinor: 1500, paymentFeeMinor: 0, totalMinor: 14500, giftCardMinor: 5000, currency: 'PLN', shippingMethodName: 'Kurier',
      bankTransfer: { bankAccountHolder: 'Sklep', bankAccountNumber: 'PL61109010140000071219812874', bankName: null, unpaidCancelDays: 7 }, pickupPoint: null } as never);
    expect(order).toMatchObject({ total: 14500, gift_card: 5000, amount_due: 9500 });
    for (const p of packages.values()) {
      const r = new TemplateRenderer(p, '/_t/x/1');
      const render = (cart: unknown) => r.renderPage({ pkg: p, api: fakeApi([]), store, pageType: 'checkout', page: { checkout }, cart: cart as never, head: '', footer: '' });
      if (p.code === 'AUTOMOTO') {
        const cartPage = (cart: typeof offered) => r.renderPage({ pkg: p, api: fakeApi([]), store, pageType: 'cart', page: {}, cart, head: '', footer: '' });
        const before = await cartPage(offered);
        expect(before).toContain('data-shop-cart-codes');
        expect(before).toContain('data-shop-discount-input');
        const after = await cartPage(withCard);
        expect(after).toContain('data-shop-gift-card-remove');
        expect(after).toContain('Karta ···· Q7XZ');
        expect(after).not.toContain('data-shop-total="gift_card"');
      }
      expect(await render(offered), p.code).toContain('Masz kod rabatowy lub kartę podarunkową?');
      const applied = await render(withCard);
      expect(applied, p.code).toContain('Karta ···· Q7XZ');
      expect(applied, p.code).toContain('data-shop-gift-card="5000"');
      expect(applied, p.code).toContain('data-shop-gift-card-remove');
      expect(applied, p.code).toContain('data-shop-total="gift_card"');
      // one card per order: the field stays for discount codes only
      expect(applied, p.code).toContain('Masz kod rabatowy?');
      const problem = await render(usedUp);
      expect(problem, p.code).toContain('Saldo &lt;karty&gt; zostało już wykorzystane.');
      expect(problem, p.code).not.toContain('data-shop-gift-card="');
      const page = await r.renderPage({ pkg: p, api: fakeApi([]), store, pageType: 'order', page: { order }, cart: toCart(null), head: '', footer: '' });
      expect(page, p.code).toContain('src="/api/v1/theme-assets/automoto/p-1-w400.jpg" alt=""');
      expect(page, p.code).toContain('class="sp-ord-noimg"');
      expect(page, p.code).toContain('<small>42</small>');
      expect(page, p.code).toContain('<small>2 szt.</small>');
      expect(page, p.code).toMatch(/Karta podarunkowa<\/dt><dd>−50,00\s?zł/);
      expect(page, p.code).toMatch(/Do zapłaty<\/dt><dd>95,00\s?zł/);
      expect(page, p.code).toMatch(/Kwota<\/dt><dd[^>]*><span>95,00\s?zł<\/span><button[^>]*data-shop-transfer-copy="amount"/);
    }
  });
});

describe('loyalty points in the account', () => {
  it('shows the balance, the exchange, codes and the history in every template', async () => {
    const now = Date.parse('2026-12-24T12:00:00Z');
    const api = { enabled: true, cardNumber: '0123456789ABCDEF', settings: { enabled: true, pointsPerZloty: 1, pointsPerReward: 100, rewardMinor: 500, pendingDays: 14 },
      balance: 1250, pending: 80, redeemableUnits: 12,
      transactions: [
        { points: 80, kind: 'EARNED', orderNumber: 1003, code: null, note: null, availableAt: '2027-01-07T12:00:00Z', createdAt: '2026-12-24T12:00:00Z' },
        { points: -100, kind: 'REDEEMED', orderNumber: null, code: 'PKT-AB12CD34', note: null, availableAt: '2026-12-20T12:00:00Z', createdAt: '2026-12-20T12:00:00Z' },
        { points: 40, kind: 'ADJUSTED', orderNumber: null, code: null, note: 'Przeprosiny <za> opóźnienie', availableAt: '2026-12-10T12:00:00Z', createdAt: '2026-12-10T12:00:00Z' },
      ],
      codes: [{ code: 'PKT-AB12CD34', amountMinor: 500, used: false, createdAt: '2026-12-20T12:00:00Z' }] } as const;
    const loyalty = toLoyalty(api as never, 'PLN', 'S-', now);
    expect(loyalty).toMatchObject({ progress: 50, next_reward: 50, redeemable_value: 6000 });
    const exact = toLoyalty({ ...api, balance: 100, redeemableUnits: 1 } as never, 'PLN');
    expect(exact).toMatchObject({ progress: 0, next_reward: 100, redeemable_value: 500 });
    // 1–10 rewards and all 12 at once
    expect(loyalty.options.map((o) => o.units)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12]);
    expect(loyalty.options[11 - 1]).toEqual({ units: 12, points: 1200, value: 6000 });
    expect(loyalty.history[0]).toMatchObject({ label: 'Za zamówienie', order_url: '/konto/zamowienia/1003', order_name: 'nr S-1003', pending: true });
    expect(loyalty.history[1].pending).toBe(false);
    const few = toLoyalty({ ...api, balance: 30, redeemableUnits: 0 } as never, 'PLN');
    expect(few.options).toEqual([]);
    expect(few.missing).toBe(70);
    for (const p of packages.values()) {
      const r = new TemplateRenderer(p, '/_t/x/1');
      const account = { tab: 'punkty', email: 'a@example.com', first_name: 'Ola', last_name: 'K', phone: '', orders: [], reviews: [], returns: [], addresses: [],
        tabs: [{ id: 'punkty', label: 'Punkty', url: '/konto?zakladka=punkty', current: true }], loyalty };
      const html = await r.renderPage({ pkg: p, api: fakeApi([]), store, pageType: 'account', page: { account }, cart: toCart(null), head: '', footer: '' });
      expect(html, p.code).toContain('1250 pkt');
      expect(html, p.code).toMatch(/Za każde wydane 1,00\s?zł otrzymujesz/);
      expect(html, p.code).toContain('0123 4567 89AB CDEF');
      expect(html, p.code).toContain('aria-label="Kod QR karty klienta"');
      expect(html, p.code).toContain('data-shop-form="loyalty-redeem"');
      expect(html, p.code).toMatch(/1200 pkt → 60,00\s?zł/);
      expect(html, p.code).toContain('PKT-AB12CD34');
      expect(html, p.code).toContain('nr S-1003');
      expect(html, p.code).toContain('Przeprosiny &lt;za&gt; opóźnienie');
      expect(html, p.code).toContain('do wykorzystania od 7 stycznia 2027');
      const none = await r.renderPage({ pkg: p, api: fakeApi([]), store, pageType: 'account', page: { account: { ...account, loyalty: few } }, cart: toCart(null), head: '', footer: '' });
      expect(none, p.code).toContain('Do pierwszej nagrody brakuje 70 pkt.');
      expect(none, p.code).not.toContain('data-shop-form="loyalty-redeem"');
    }
  });
});

describe('blog', () => {
  const image = { id: 'a1', alt: 'Miś <na półce>', width: 1600, height: 900, urls: { w400: '/m/a1/w400.jpg', w1200: '/m/a1/w1200.jpg' } };
  const post = (i: number) => toPostCard({ slug: `wpis-${i}`, title: `Wpis <${i}>`, excerpt: 'Zajawka', publishedAt: '2026-12-01T10:00:00Z',
    cover: i === 1 ? image : null, category: { name: 'Poradniki', slug: 'poradniki' }, authorName: 'Ania', tags: ['zima'], readingMinutes: 4 });

  it('lists posts with covers, categories and reading time, with category filters, in every template', async () => {
    const blog = { posts: [post(1), post(2), post(3)], total: 3, categories: [{ name: 'Poradniki', url: '/blog?kategoria=poradniki', posts: 3, active: true }],
      all_url: '/blog', category: { name: 'Poradniki', url: '/blog?kategoria=poradniki' }, tag: null, filtered: true, page: 1, total_pages: 1, prev_url: null, next_url: null };
    for (const p of packages.values()) {
      const r = new TemplateRenderer(p, '/_t/x/1');
      const html = await r.renderPage({ pkg: p, api: fakeApi([]), store, pageType: 'blog', page: { blog }, cart: toCart(null), head: '', footer: '' });
      expect(html, p.code).toContain('class="shop-post"');
      expect(html, p.code).toContain('src="/m/a1/w400.jpg"');
      expect(html, p.code).toContain('Wpis &lt;2&gt;');
      expect(html, p.code).toContain('4 min czytania');
      expect(html, p.code).toMatch(/href="\/blog\?kategoria=poradniki" aria-current="page"/);
      const empty = await r.renderPage({ pkg: p, api: fakeApi([]), store, pageType: 'blog', page: { blog: { ...blog, posts: [], total: 0 } }, cart: toCart(null), head: '', footer: '' });
      expect(empty, p.code).toContain('Zobacz wszystkie wpisy');
    }
  });

  it('shows the article with cover, photos, quotes, product cards, tags and posts to read next, in every template', async () => {
    const product = toProduct(card(1));
    const entry = {
      kind: 'post', title: 'Jak wybrać misia', slug: 'jak', excerpt: null, published_at: '2026-12-01T10:00:00Z', updated_at: '2026-12-02T10:00:00Z',
      seo_description: null, cover: toPostImage(image), category: { name: 'Poradniki', url: '/blog?kategoria=poradniki' }, author: 'Ania <A>',
      tags: [{ name: 'zima', url: '/blog?tag=zima' }], reading_minutes: 4, related: [toProduct(card(2))], more_posts: [post(2)],
      blocks: [
        { type: 'p', inlines: [{ text: 'Wstęp' }] }, { type: 'quote', inlines: [{ text: 'Cytat <b>' }] },
        { type: 'image', image: toPostImage(image), caption: 'Podpis', wide: true }, { type: 'product', product },
      ],
    };
    for (const p of packages.values()) {
      const r = new TemplateRenderer(p, '/_t/x/1');
      const html = await r.renderPage({ pkg: p, api: fakeApi([]), store, pageType: 'page', page: { entry }, cart: toCart(null), head: '', footer: '' });
      expect(html, p.code).toContain('<blockquote class="shop-quote"><p>Cytat &lt;b&gt;</p></blockquote>');
      expect(html, p.code).toContain('class="shop-figure shop-figure--wide"');
      expect(html, p.code).toContain('<figcaption>Podpis</figcaption>');
      expect(html, p.code).toContain('alt="Miś &lt;na półce&gt;"');
      expect(html, p.code).toContain(`data-product="${product.slug}"`);
      expect(html, p.code).toContain('Ania &lt;A&gt;');
      expect(html, p.code).toContain('href="/blog?tag=zima"');
      expect(html, p.code).toContain('Polecane w tym wpisie');
      expect(html, p.code).toContain('Czytaj też');
    }
  });
  it('hides menu links to the blog when the merchant switched the blog off', async () => {
    const p = packages.get('BAWILOO')!;
    const r = new TemplateRenderer(p, '/_t/x/1');
    const header = {
      order: ['header'], sections: { header: { type: 'header', settings: { menu_source: 'links' }, block_order: ['a', 'b'], blocks: {
        a: { type: 'link', settings: { label: 'SKLEP', url: '/produkty', style: 'plain' } },
        b: { type: 'link', settings: { label: 'NASZ BLOG', url: '/blog?kategoria=porady', style: 'plain' } },
      } } },
    };
    const base = { pkg: p, api: fakeApi([]), pageType: 'index' as const, page: {}, cart: toCart(null), head: '', footer: '', docs: { header } };
    expect(await r.renderPage({ ...base, store: { ...store, blogEnabled: true } })).toContain('NASZ BLOG');
    const off = await r.renderPage({ ...base, store: { ...store, blogEnabled: false } });
    expect(off).not.toContain('NASZ BLOG');
    expect(off).toContain('SKLEP');
    expect(isBlogUrl('/blog')).toBe(true);
    expect(isBlogUrl('/blog/wpis')).toBe(true);
    expect(isBlogUrl('/blogowanie')).toBe(false);
  });
});

describe('recently viewed (product_list source)', () => {
  const page = { order: ['seen'], sections: { seen: { type: 'featured-products', settings: { products: { source: 'recently_viewed', count: 4 } } } } };
  const p = () => packages.get('BAWILOO')!;
  const ctx = (calls: string[], extra: Record<string, unknown>) => ({ pkg: p(), api: fakeApi(calls), store, pageType: 'index' as const, page: {},
    cart: toCart(null), head: '', footer: '', ...extra }) as Parameters<TemplateRenderer['renderDoc']>[0];
  it('shows the visitor\'s own products, newest first, without the product of the page', async () => {
    const calls: string[] = [];
    const html = [...(await new TemplateRenderer(p(), '/_t/x/1').renderDoc(ctx(calls, { pageType: 'product', page: { product: { id: 'a' } }, viewed: ['a', 'b', 'c'] }), page)).values()].join('');
    expect(calls).toContain('/product-cards?ids=b,c');
    expect(html).toContain('Zabawka &lt;1&gt;');
  });
  it('is not shown at all to a visitor without history; the editor shows the newest products instead', async () => {
    const calls: string[] = [];
    const r = new TemplateRenderer(p(), '/_t/x/1');
    expect([...(await r.renderDoc(ctx(calls, {}), page)).values()].join('')).toBe('');
    expect(calls.some((c) => c.startsWith('/product-cards'))).toBe(false);
    const edit = [...(await r.renderDoc(ctx(calls, { editing: true }), page)).values()].join('');
    expect(calls).toContain('/collections/nowosci?limit=4');
    expect(edit).toContain('Zabawka &lt;1&gt;');
  });
  it('marks the section as a recommendation for CTR and sales (not in the editor, not a section with other lists)', async () => {
    const r = new TemplateRenderer(p(), '/_t/x/1');
    const seen = [...(await r.renderDoc(ctx([], { viewed: ['b'] }), page)).values()].join('');
    expect(seen).toContain('data-shop-rec="RECENT"');
    const forYou = { order: ['fy'], sections: { fy: { type: 'featured-products', settings: { products: { source: 'for_you', count: 4 } } } } };
    expect([...(await r.renderDoc(ctx([], {}), forYou)).values()].join('')).toContain('data-shop-rec="FOR_YOU"');
    expect([...(await r.renderDoc(ctx([], { editing: true }), forYou)).values()].join('')).not.toContain('data-shop-rec');
    const best = { order: ['b'], sections: { b: { type: 'featured-products', settings: { products: { source: 'bestsellers', count: 4 } } } } };
    expect([...(await r.renderDoc(ctx([], {}), best)).values()].join('')).not.toContain('data-shop-rec');
  });
});

describe('header menu', () => {
  const header = {
    order: ['header'], sections: { header: { type: 'header', settings: {}, block_order: ['a'], blocks: {
      a: { type: 'link', settings: { label: 'LINK SZABLONU', url: '/produkty', style: 'plain' } },
    } } },
  };
  const cats = [{ id: 'c1', parentId: null, name: 'Kubki', slug: 'kubki', depth: 0, image: null },
    { id: 'c2', parentId: 'c1', name: 'Duże', slug: 'duze', depth: 1, image: null }];

  it('keeps content before newsletter and footer, even for an old saved layout', () => {
    const doc = { order: ['f', 'n', 'b', 'a'], sections: {
      f: { type: 'footer', settings: {} }, n: { type: 'newsletter', settings: {} },
      b: { type: 'products', settings: {} }, a: { type: 'hero', settings: {} },
    } };
    expect(orderedSections(doc).order).toEqual(['b', 'a', 'n', 'f']);
    expect(doc.order).toEqual(['f', 'n', 'b', 'a']);
  });

  it('shows the store menu from the panel in every template, top categories without one, template links on request', async () => {
    for (const p of packages.values()) {
      const r = new TemplateRenderer(p, '/_t/x/1');
      // a header that only knows its own links (DISTRICTSTUDIO) shows them as delivered; the store menu when picked
      const adapted = !!p.sections.get('header')!.schema.store_menu;
      const storeHeader = adapted ? { ...header, sections: { header: { ...header.sections.header, settings: { menu_source: 'store' } } } } : header;
      if (adapted) {
        const own = [...(await r.renderDoc({ pkg: p, api: fakeApi([]), pageType: 'index', page: {}, cart: toCart(null), head: '', footer: '',
          store: { ...store, categories: cats, menu: [{ label: 'Pracownia', path: '/strona/o-nas' }] } }, header)).values()].join('');
        expect(own, p.code).toContain('LINK SZABLONU');
        expect(own, p.code).not.toContain('href="/strona/o-nas"');
      }
      const base = { pkg: p, api: fakeApi([]), pageType: 'index' as const, page: {}, cart: toCart(null), head: '', footer: '', docs: { header: storeHeader } };
      const html = async (ctx: Parameters<typeof r.renderDoc>[0]) => [...(await r.renderDoc(ctx, ctx.docs!.header!)).values()].join('');
      const own = await html({ ...base, store: { ...store, categories: cats, menu: [{ label: 'Pracownia', path: '/strona/o-nas' }, { label: 'Porady', path: '/blog' }] } });
      expect(own, p.code).toContain('href="/strona/o-nas"');
      expect(own, p.code).not.toContain('LINK SZABLONU');
      const noBlog = await html({ ...base, store: { ...store, categories: cats, blogEnabled: false, menu: [{ label: 'Pracownia', path: '/strona/o-nas' }, { label: 'Porady', path: '/blog' }] } });
      expect(noBlog, p.code).not.toContain('>Porady<');
      const side = /<template data-side-categories>([\s\S]*?)<\/template>/;
      const sidebar = own.match(side)?.[1] ?? '';
      expect(sidebar, p.code).toContain('href="/kategoria/kubki"');
      expect(sidebar, p.code).toContain('href="/kategoria/duze"');
      expect(sidebar, p.code).not.toMatch(/href="(?!\/kategoria\/)|<form|<input/);
      const fallback = (await html({ ...base, store: { ...store, categories: cats, menu: [] } })).replace(side, '');
      expect(fallback, p.code).toContain('href="/kategoria/kubki"');
      if (p.code === 'AUTOMOTO') {
        // Both the mobile disclosure and the desktop catalogue include nested links.
        expect(fallback.match(/href="\/kategoria\/duze"/g)).toHaveLength(2);
        const nested = await html({ ...base, store: { ...store, menu: [], categories: [
          { ...cats[1], id: 'c3', parentId: 'c2', slug: 'ceramika', depth: 2 },
          { ...cats[1], id: 'c4', slug: 'ukryte', hasProducts: false }, ...cats,
        ] } });
        expect(nested.match(side)?.[1]).toContain('href="/kategoria/ceramika"');
        expect(nested.replace(side, '').match(/href="\/kategoria\/ceramika"/g)).toHaveLength(2);
        expect(nested).not.toContain('/kategoria/ukryte');
      } else {
        expect(fallback, p.code).not.toContain('href="/kategoria/duze"');
      }
      expect(fallback, p.code).not.toContain('studio-mega');
      const empty = { ...cats[0], id: 'empty', name: 'Pusta', slug: 'pusta', hasProducts: false };
      const categories = [...cats, empty];
      const automatic = await html({ ...base, store: { ...store, categories, menu: [] } });
      expect(automatic, p.code).not.toContain('/kategoria/pusta');
      const custom = await html({ ...base, store: { ...store, categories, menu: [
        { label: 'Pusta', path: '/kategoria/pusta' }, { label: 'Kontakt', path: '/kontakt' },
      ] } });
      expect(custom, p.code).not.toContain('/kategoria/pusta');
      expect(custom, p.code).toContain('/kontakt');
      const links = await html({ ...base, docs: { header: { ...header, sections: { header: { ...header.sections.header, settings: { menu_source: 'links' } } } } },
        store: { ...store, categories: cats, menu: [{ label: 'Pracownia', path: '/strona/o-nas' }] } });
      expect(links, p.code).toContain('LINK SZABLONU');
    }
  });
});

describe('blog posts on the home page', () => {
  const doc = { order: ['journal'], sections: { journal: { type: 'blog-posts', settings: {} } } };
  const apiPost = (i: number) => ({ slug: `porada-${i}`, title: `Porada ${i}`, excerpt: 'Zajawka', publishedAt: '2026-12-01T10:00:00Z',
    cover: null, category: null, authorName: null, tags: [], readingMinutes: 3 });
  const api = (calls: string[], n: number) => ({
    optional: async (path: string, fallback: unknown) => { calls.push(path); return path.startsWith('/posts?') ? { items: Array.from({ length: n }, (_, i) => apiPost(i + 1)) } : fallback; },
    get: async () => [], cart: async () => null,
  }) as unknown as StoreApi;

  it('shows the newest posts, and nothing without posts or with the blog off (Velmira)', async () => {
    const p = packages.get('VELMIRA')!;
    const r = new TemplateRenderer(p, '/_t/x/1');
    const html = async (n: number, extra: object = {}, calls: string[] = []) => [...(await r.renderDoc({ pkg: p, api: api(calls, n), pageType: 'index', page: {},
      cart: toCart(null), head: '', footer: '', store: { ...store, ...extra } }, doc)).values()].join('');
    const calls: string[] = [];
    const three = await html(3, {}, calls);
    expect(calls).toContain('/posts?page=0&size=3');
    expect(three).toContain('href="/blog/porada-1"');
    expect(three).toContain('href="/blog/porada-3"');
    expect(await html(0)).not.toContain('journal-grid');
    expect(three).toContain('journal-grid');
    const off: string[] = [];
    expect(await html(3, { blogEnabled: false }, off)).not.toContain('journal-grid');
    expect(off.some((c) => c.startsWith('/posts'))).toBe(false);
  });
});

describe('drops', () => {
  it('show a countdown instead of the buy form before the release, and a release badge on cards, in every template', async () => {
    const at = new Date(Date.now() + 3 * 86_400_000 + 3_600_000).toISOString();
    const product = toProductDetail({ id: 'p1', slug: 'bluza', name: 'Bluza', description: null, brand: null, currency: 'PLN',
      variants: [{ id: 'v1', title: 'Domyślny', sku: null, priceMinor: 9900, compareAtMinor: null, lowestPrice30dMinor: null, available: true }],
      images: [], breadcrumbs: [], seoTitle: null, seoDescription: null, releaseAt: at });
    expect(product.release?.remaining.d).toBe('03');
    expect(toProduct(card(1, { releaseAt: new Date(Date.now() - 1000).toISOString() })).release).toBeNull(); // already on sale
    const expired = toProduct(card(1, { available: false, releaseAt: new Date(Date.now() - 1000).toISOString() }));
    expect(expired.sold_out).toBe(true);
    for (const p of packages.values()) {
      const r = new TemplateRenderer(p, '/_t/x/1');
      const html = await r.renderPage({ pkg: p, api: fakeApi([]), store, pageType: 'product', page: { product, related: [toProduct(card(1, { available: false, releaseAt: at }))] }, cart: toCart(null), head: '', footer: '' });
      expect(html, p.code).toContain(`data-shop-countdown="${new Date(at).toISOString()}" data-after="message"`);
      expect(html, p.code).toMatch(/data-shop-countdown-ended hidden>\s*<form/);
      expect(html, p.code).toContain('class="shop-release-badge');
      const released = await r.renderPage({ pkg: p, api: fakeApi([]), store, pageType: 'product', page: { product: { ...product, release: null }, related: [] }, cart: toCart(null), head: '', footer: '' });
      expect(released, p.code).not.toContain('shop-release');
      expect(released, p.code).toContain('data-shop-add-form');
    }
  });
});

describe('sold out products and upcoming drops', () => {
  it('mark sold out cards and title the drops list, in every template', async () => {
    const sold = toProduct(card(1, { available: false, compareAtMinor: null, hoverImageUrl: '/h1.png' }));
    expect(sold.sold_out).toBe(true);
    expect(sold.images.map((i) => i.w400)).toEqual(['/api/v1/media/t/i1/w400.png', '/h1.png']);
    expect(toProduct(card(2, { available: false, releaseAt: new Date(Date.now() + 86_400_000).toISOString() })).sold_out).toBe(false); // not out, not yet out
    expect(routeOf('/premiery')).toEqual({ type: 'catalog', drops: true });
    const catalog = (drops: boolean, items: unknown[]) => ({ catalog: { items, total: items.length, page: 1, total_pages: 1, q: '', sort: '', sale: false,
      drops, category: '', category_name: null, prev_url: null, next_url: null } });
    for (const p of packages.values()) {
      const r = new TemplateRenderer(p, '/_t/x/1');
      const render = (page: Record<string, unknown>) => r.renderPage({ pkg: p, api: fakeApi([]), store, pageType: 'catalog', page, cart: toCart(null), head: '', footer: '' });
      const release = toProduct(card(2, { available: false, releaseAt: new Date(Date.now() + 86_400_000).toISOString() }));
      const html = await render(catalog(false, [sold, release, toProduct(card(3))]));
      // One semantic sold-out marker, regardless of the theme's label or styling. A release must have its own badge.
      expect(html.match(/\bdata-shop-sold-out(?:\s|>)/g)?.length, p.code).toBe(1);
      expect(html, p.code).toContain('class="shop-release-badge');
      expect(html, p.code).not.toContain('class="shop-sold-out"');
      const drops = await render({ catalog: { ...catalog(true, []).catalog, category_name: 'Premiery' } });
      expect(drops, p.code).toContain('Premiery');
      if (p.code === 'AUTOMOTO') {
        expect(drops).toContain('<form action="/premiery"');
        const promo = await render({ catalog: { ...catalog(false, [sold]).catalog, sale: true, promotion_id: 'test-id' } });
        expect(promo).toContain('name="promocja" value="test-id"');
        expect(promo).not.toContain('name="promocje"');
        expect(promo).toContain('data-shop-region="catalog-heading"');
      }
      // price, brand and availability filters inside the template's filter form, the active ones as removable chips
      const filtered = await render({ catalog: { ...catalog(false, []).catalog,
        filters: { price_from: 20, price_to: null, available: true, brand: 'mila', active: 3, clear_url: '/produkty' },
        brands: [{ slug: 'mila', name: 'Mila <M>', selected: true }, { slug: 'bartek', name: 'Bartek', selected: false }] } });
      const form = filtered.match(/<form[^>]*data-shop-filter[\s\S]*?<\/form>/)?.[0] ?? '';
      expect(form, p.code).toContain('name="cena_od"');
      expect(form, p.code).toContain('value="20"');
      expect(form, p.code).toContain('<input type="radio" name="marka" value="mila" checked> Mila &lt;M&gt;');
      expect(form, p.code).toContain('name="dostepne" value="tak" checked');
      expect(form.match(/class="shop-chip"/g)?.length, p.code).toBe(3);
      expect(form, p.code).toContain('od 20 zł');
      const plain = await render(catalog(false, []));
      expect(plain, p.code).not.toContain('name="marka"'); // no brands with products: no brand facet
      expect(plain, p.code).toMatch(/data-shop-filter-chips hidden/);
    }
  });
});

describe('FAQ from the page text', () => {
  it('reads topics, questions and answers, keeps the introduction and drops empty topics', () => {
    const faq = toFaq(parseRichText('Wstęp\n\n## Dostawa\n\n### Ile trwa?\n\nDwa dni.\n\n- kurier\n\n## Pusty\n\n## Zwroty\n\n### Jak oddać?\n\nFormularzem.'));
    expect(faq.count).toBe(2);
    expect(faq.intro).toHaveLength(1);
    expect(faq.topics.map((t) => [t.id, t.title, t.questions.map((q) => q.question)])).toEqual([['t1', 'Dostawa', ['Ile trwa?']], ['t3', 'Zwroty', ['Jak oddać?']]]);
    expect(faq.topics[0].questions[0].blocks.map((b) => b.type)).toEqual(['p', 'ul']);
    expect(toFaq(parseRichText('Tylko tekst')).count).toBe(0);
  });
});

describe('FAQ module (/faq)', () => {
  const api: ApiFaq = { title: 'Pomoc <i>', intro: 'Wstęp', updatedAt: null, items: [
    { id: 'a', topic: 'Dostawa', question: 'Ile trwa <wysyłka>?', answer: 'Zwykle **dwa** dni.' },
    { id: 'b', topic: 'Zwroty', question: 'Jak oddać?', answer: 'Formularzem.\n\n- krok 1\n- krok 2' },
    { id: 'c', topic: 'dostawa', question: 'Czy jest paczkomat?', answer: 'Tak.' },
  ] };
  it('groups questions by topic in the merchant\'s order, numbered', () => {
    const f = toFaqPage(api);
    expect(f.count).toBe(3);
    expect(f.topics.map((t) => [t.number, t.title, t.count])).toEqual([['01', 'Dostawa', 2], ['02', 'Zwroty', 1]]);
    expect(f.topics[1].questions[0].blocks.map((b) => b.type)).toEqual(['p', 'ul']);
  });
  it('is a page of every template, in its look, with search, topics and every answer', async () => {
    for (const p of packages.values()) {
      expect(p.pages.faq.order.length, p.code).toBeGreaterThan(0);
      const r = new TemplateRenderer(p, '/_t/x/1');
      const html = await r.renderPage({ pkg: p, api: fakeApi([]), store: { ...store, faq: true }, pageType: 'faq', page: { faq: toFaqPage(api) },
        cart: toCart(null), head: '', footer: '' });
      expect(html, p.code).toContain('Pomoc &lt;i&gt;');
      expect(html, p.code).toContain('Ile trwa &lt;wysyłka&gt;?');
      expect(html, p.code).toContain('<strong>dwa</strong>');
      expect(html, p.code).toContain('Czy jest paczkomat?');
      expect(html, p.code).toMatch(/data-(shop-)?faq-search/);
      expect(html, p.code).toContain('Zwroty');
      expect(html, p.code).toMatch(/href="\/(strona\/)?kontakt"/);
    }
  });
  it('hides links to /faq until the store has one and sends /strona/faq links to it', async () => {
    expect(isOffUrl({ faq: false }, '/faq')).toBe(true);
    expect(isOffUrl({ faq: true }, '/faq#dostawa')).toBe(false);
    expect(isOffUrl({}, '/faqs')).toBe(false);
    const noAccounts = { preferences: { checkout: { customerAccounts: 'DISABLED' } } } as unknown as Parameters<typeof isOffUrl>[0];
    expect(isOffUrl(noAccounts, '/konto')).toBe(true);
    expect(isOffUrl(noAccounts, '/konto/logowanie?powrot=/')).toBe(true);
    expect(isOffUrl(noAccounts, '/kontakt')).toBe(false);
    expect(isOffUrl({}, '/konto')).toBe(false);
    expect(faqLink({ faq: true }, '/strona/faq')).toBe('/faq');
    expect(faqLink({ faq: false }, '/strona/faq')).toBe('/faq');
    expect(faqLink({ faq: false }, '/strona/kontakt#mapa')).toBe('/kontakt#mapa');
    const p = packages.get('BAWILOO')!;
    const r = new TemplateRenderer(p, '/_t/x/1');
    const header = {
      order: ['header'], sections: { header: { type: 'header', settings: { menu_source: 'links' }, block_order: ['a', 'b'], blocks: {
        a: { type: 'link', settings: { label: 'SKLEP', url: '/produkty', style: 'plain' } },
        b: { type: 'link', settings: { label: 'POMOC FAQ', url: '/faq', style: 'plain' } },
      } } },
    };
    const base = { pkg: p, api: fakeApi([]), pageType: 'index' as const, page: {}, cart: toCart(null), head: '', footer: '', docs: { header } };
    expect(await r.renderPage({ ...base, store: { ...store, faq: true } })).toContain('POMOC FAQ');
    expect(await r.renderPage({ ...base, store })).not.toContain('POMOC FAQ');
  });

  it('says so in the pause bar while the platform is in maintenance (end time in Polish time)', () => {
    expect(maintenancePause(null)).toBeNull();
    expect(maintenancePause({ enabled: false, message: null, until: null })).toBeNull();
    expect(maintenancePause({ enabled: true, message: null, until: null })?.message).toContain('prace serwisowe');
    expect(maintenancePause({ enabled: true, message: 'Aktualizacja', until: '2027-01-06T13:30:00Z' }))
      .toEqual({ message: 'Aktualizacja Planowany koniec: 14:30.', resumes: null });
  });

  it('shows the break in taking orders until the resume day (Polish calendar)', () => {
    const store = (checkout: Record<string, unknown>) => ({ preferences: { checkout } }) as unknown as Parameters<typeof ordersPause>[0];
    // 2027-01-06 23:30 UTC is already 7 January in Poland
    const lateEvening = new Date('2027-01-06T23:30:00Z');
    expect(polishToday(lateEvening)).toBe('2027-01-07');
    expect(ordersPause(store({ ordersPaused: false }), lateEvening)).toBeNull();
    expect(ordersPause(store({ ordersPaused: true, pauseMessage: '  Urlop!  ' }), lateEvening)).toEqual({ message: 'Urlop!', resumes: null });
    expect(ordersPause(store({ ordersPaused: true, ordersResumeOn: '2027-01-08' }), lateEvening)?.resumes).toBe('8 stycznia');
    expect(ordersPause(store({ ordersPaused: true, ordersResumeOn: '2027-01-08' }), lateEvening)?.message).toContain('nie przyjmuje zamówień');
    expect(ordersPause(store({ ordersPaused: true, ordersResumeOn: '2027-01-07' }), lateEvening)).toBeNull();
  });

  it('tells when the order ships: Polish working days, holidays and the store\'s hour', () => {
    const store = (checkout: Record<string, unknown>) => ({ preferences: { checkout } }) as unknown as Parameters<typeof dispatchInfo>[0];
    const sameDay = store({ dispatchDays: 0, dispatchCutoff: '14:00' });
    // Tuesday 5 January 2027, 10:00 in Poland: before the hour
    expect(dispatchInfo(sameDay, new Date('2027-01-05T09:00:00Z'))).toEqual({ text: 'Zamów do 14:00, a wyślemy dziś.', today: true, date: '2027-01-05', cutoff: '14:00' });
    // 14:30: after the hour; 6 January is a holiday, so Thursday
    expect(dispatchInfo(sameDay, new Date('2027-01-05T13:30:00Z'))?.text).toBe('Wyślemy w czwartek, 7 stycznia.');
    // Saturday before Easter: Sunday and Easter Monday are off
    expect(dispatchInfo(sameDay, new Date('2027-03-27T10:00:00Z'))?.text).toBe('Wyślemy we wtorek, 30 marca.');
    // Corpus Christi (Thursday 27 May 2027) after the hour on Wednesday
    expect(dispatchInfo(sameDay, new Date('2027-05-26T13:00:00Z'))?.date).toBe('2027-05-28');
    // 2 working days from Friday: Tuesday; 1 day from Monday: tomorrow
    expect(dispatchInfo(store({ dispatchDays: 2 }), new Date('2027-01-08T09:00:00Z'))?.text).toBe('Wyślemy najpóźniej we wtorek, 12 stycznia.');
    expect(dispatchInfo(store({ dispatchDays: 1 }), new Date('2027-01-11T09:00:00Z'))?.text).toBe('Wyślemy najpóźniej jutro, 12 stycznia.');
    // not set, or orders paused: nothing
    expect(dispatchInfo(store({}), new Date('2027-01-05T09:00:00Z'))).toBeNull();
    expect(dispatchInfo(store({ dispatchDays: 0, ordersPaused: true }), new Date('2027-01-05T09:00:00Z'))).toBeNull();
  });
});

describe('contact page (/kontakt)', () => {
  const api: ApiContact = {
    title: 'Napisz <do nas>', intro: 'Pomagamy w dni robocze.', formEnabled: true, hoursNote: 'W święta nieczynne.', responseTime: 'Odpowiadamy w 24 h',
    channels: [
      { type: 'EMAIL', label: 'Obsługa klienta', value: 'pomoc@sklep.pl', note: null },
      { type: 'EMAIL', label: 'Zwroty', value: 'zwroty@sklep.pl', note: 'tylko zwroty' },
      { type: 'PHONE', label: 'Infolinia', value: '+48 600 100 200', note: null },
    ],
    hours: [{ days: 'Pon–Pt', hours: '9:00–17:00', open: true }, { days: 'Sob–Nd', hours: 'nieczynne', open: false }],
    openingSpec: [{ days: ['Monday'], opens: '09:00', closes: '17:00' }], company: 'Sklep Sp. z o.o.', address: 'ul. Testowa 1, 00-001 Warszawa',
  };
  it('shows every e-mail and phone, the hours and the address in every template; the form only when it is on', async () => {
    const contact = toContact(api);
    expect(contact.channels[2].href).toBe('tel:+48600100200');
    for (const p of packages.values()) {
      const r = new TemplateRenderer(p, '/_t/x/1');
      const base = { pkg: p, api: fakeApi([]), store, pageType: 'page' as const, cart: toCart(null), head: '', footer: '' };
      const entry = { kind: 'page', title: contact.title, slug: 'kontakt', blocks: parseRichText('Dodatkowa informacja z treści strony.') };
      const html = await r.renderPage({ ...base, page: { contact, entry } });
      expect(html, p.code).toContain('Napisz &lt;do nas&gt;');
      expect(html, p.code).toContain('href="mailto:zwroty@sklep.pl"');
      expect(html, p.code).toContain('tylko zwroty');
      expect(html, p.code).toContain('href="tel:+48600100200"');
      expect(html, p.code).toContain('9:00–17:00');
      expect(html, p.code).toContain('ul. Testowa 1, 00-001 Warszawa');
      expect(html, p.code).toContain('Dodatkowa informacja z treści strony.');
      expect(html, p.code).toContain('data-shop-form="contact"');
      const off = await r.renderPage({ ...base, page: { contact: { ...contact, form_enabled: false }, entry } });
      expect(off, p.code).not.toContain('data-shop-form="contact"');
      expect(off, p.code).toContain('pomoc@sklep.pl');
    }
  });
  it('without settings keeps the old page: the title and the form', () => {
    const c = toContact(NO_CONTACT);
    expect([c.title, c.form_enabled, c.channels.length]).toEqual(['Kontakt', true, 0]);
  });
});

describe('template palette', () => {
  it('is set from template.json for templates whose stylesheet relies on it, the merchant palette on top', () => {
    for (const p of packages.values()) {
      const r = new TemplateRenderer(p, '/_t/x/1');
      const base = { pkg: p, api: fakeApi([]), store, pageType: 'index' as const, page: {}, cart: toCart(null), head: '', footer: '' };
      if (AUTHOR_PACKAGES.has(p.code)) {
        const primary = p.colors.find((c) => c.id === 'primary')!.default.toLowerCase();
        expect(r.colorStyle(base), p.code).toContain(`--c-primary:${primary}`);
        expect(r.colorStyle(base), p.code).toContain(p.code === 'RYTM' ? '--c-page:#111214' : p.code === 'BABEL' ? '--c-page:#fff9ed' : p.code === 'FALA' ? '--c-page:#fff4dd' : '--c-page:#ffffff');
        expect(r.colorStyle({ ...base, docs: { colors: { primary: '#336699' } } }), p.code).toContain('--c-primary:#336699');
      } else expect(r.colorStyle(base), p.code).toBe('<style id="shop-colors"></style>');
    }
  });
});



describe('cart and favourites side panel', () => {
  const line = { variantId: '00000000-0000-4000-8000-0000000000a1', productId: 'p1', name: 'Olej <5W-30>', variantTitle: '5 l', quantity: 2,
    unitPriceMinor: 15990, lineTotalMinor: 31980, available: true, productSlug: 'olej', imageUrl: '/api/v1/media/t/o/w400.png', imageColor: null };
  const cartOf = (lines: unknown[]) => toCart({ currency: 'PLN', itemCount: lines.length ? 2 : 0, subtotalMinor: lines.length ? 31980 : 0,
    checkoutReady: lines.length > 0, discount: null, lines } as unknown as Parameters<typeof toCart>[0]);

  it('uses the theme cart default, respecting explicit choices and editing', () => {
    for (const p of packages.values()) {
      const r = new TemplateRenderer(p, '/_t/x/1');
      const base = { pkg: p, api: fakeApi([]), store, pageType: 'index' as const, page: {}, cart: toCart(null), head: '', footer: '' };
      expect(r.drawersEnabled(base), p.code).toBe(!['AUTOMOTO', 'VOLTO'].includes(p.code));
      expect(r.drawersEnabled({ ...base, editing: true }), p.code).toBe(false);
      const header = structuredClone(p.groups.header);
      const id = header.order.find((x) => header.sections[x].type === 'header')!;
      header.sections[id].settings = { ...header.sections[id].settings, cart_drawer: 'drawer' };
      expect(r.drawersEnabled({ ...base, docs: { header } }), p.code).toBe(true);
      header.sections[id].settings = { ...header.sections[id].settings, cart_drawer: 'page' };
      expect(r.drawersEnabled({ ...base, docs: { header } }), p.code).toBe(false);
    }
  });

  it('shows the cart lines with quantity buttons and the checkout link, or an empty cart, in every template', async () => {
    for (const p of packages.values()) {
      const r = new TemplateRenderer(p, '/_t/x/1');
      const base = { pkg: p, api: fakeApi([]), store, pageType: 'cart' as const, page: {}, head: '', footer: '' };
      const html = await r.renderDrawer({ ...base, cart: cartOf([line]) }, 'cart');
      expect(html, p.code).toContain('Olej &lt;5W-30&gt;');
      expect(html, p.code).toContain(`data-shop-cart-set="${line.variantId}" data-quantity="3"`);
      expect(html, p.code).toContain('data-quantity="0"');
      expect(html, p.code).toContain('href="/zamowienie"');
      expect(html, p.code).toContain(formatMoney(31980, 'PLN'));
      expect(html, p.code).toContain('data-shop-drawer-close');
      const empty = await r.renderDrawer({ ...base, cart: cartOf([]) }, 'cart');
      expect(empty, p.code).toContain('Twój koszyk jest pusty');
      expect(empty, p.code).toContain('class="shop-list-art"');
      expect(html, p.code).not.toContain('class="shop-list-art"');
    }
  });

  it('shows „Pasuje do Twojego koszyka” under the lines, in the drawer and on the cart page, only with suggestions', async () => {
    for (const p of packages.values()) {
      const r = new TemplateRenderer(p, '/_t/x/1');
      const base = { pkg: p, api: fakeApi([]), store, pageType: 'cart' as const, head: '', footer: '', cart: cartOf([line]) };
      const page = { suggestions: [toProduct(card(1)), toProduct(card(2))] };
      const drawer = await r.renderDrawer({ ...base, page }, 'cart');
      expect(drawer, p.code).toContain('Pasuje do Twojego koszyka');
      expect(drawer, p.code).toContain(`data-shop-add data-product="${card(2).slug}"`);
      expect(drawer.indexOf('shop-suggest'), p.code).toBeGreaterThan(drawer.indexOf('Olej &lt;5W-30&gt;'));
      const cartPage = await r.renderPage({ ...base, page });
      expect(cartPage, p.code).toContain('shop-suggest shop-suggest--page');
      expect(await r.renderDrawer({ ...base, page: {} }, 'cart'), p.code).not.toContain('shop-suggest');
    }
  });

  it('asks for suggestions only when the store has them on, with what is missing to free shipping', () => {
    const cart = { currency: 'PLN', itemCount: 3, subtotalMinor: 12000, checkoutReady: true, discount: null,
      lines: [{ productId: 'a' }, { productId: 'b' }, { productId: 'a' }] } as unknown as ApiCart;
    const on = (freeShippingFromMinor: number | null) => ({ freeShippingFromMinor,
      preferences: { ...DEFAULT_PREFERENCES, checkout: { ...DEFAULT_PREFERENCES.checkout, cartSuggestions: true } } });
    expect(cartSuggestionsQuery({ preferences: DEFAULT_PREFERENCES, freeShippingFromMinor: 20000 }, cart)).toBeNull();
    expect(cartSuggestionsQuery(on(20000), cart)).toBe('/recommendations/cart?ids=a,b&brakuje=8000&limit=3');
    expect(cartSuggestionsQuery(on(10000), cart)).toBe('/recommendations/cart?ids=a,b&limit=3');
    expect(cartSuggestionsQuery(on(null), cart)).toBe('/recommendations/cart?ids=a,b&limit=3');
    expect(cartSuggestionsQuery(on(20000), { ...cart, lines: [] })).toBeNull();
    expect(cartSuggestionsQuery(on(20000), null)).toBeNull();
  });

  it('renders a standalone wishlist with product actions or the theme illustration', async () => {
    for (const p of packages.values()) {
      const r = new TemplateRenderer(p, '/_t/x/1');
      const base = { pkg: p, api: fakeApi([]), store, pageType: 'favorites' as const, cart: toCart(null), head: '', footer: '' };
      const html = await r.renderPage({ ...base, page: { favorites: [toProduct(card(1))] } });
      expect(html, p.code).toContain('Zabawka &lt;1&gt;');
      expect(html, p.code).toContain(`data-shop-fav="${card(1).id}"`);
      const empty = await r.renderPage({ ...base, page: { favorites: [] } });
      expect(empty, p.code).toContain('Nie masz jeszcze ulubionych');
      expect(empty, p.code).toContain('class="shop-list-art"');
      expect(html, p.code).not.toContain('class="shop-list-art"');
    }
  });
});

describe('timed promotions', () => {
  it('show the promotion name and end under the price, with a countdown in its last day, in every template', async () => {
    const base = { id: 'p1', slug: 'kubek', name: 'Kubek', description: null, brand: null, currency: 'PLN',
      variants: [{ id: 'v1', title: 'Domyślny', sku: null, priceMinor: 7500, compareAtMinor: 10000, lowestPrice30dMinor: 10000, available: true }],
      images: [], breadcrumbs: [], seoTitle: null, seoDescription: null };
    const soon = new Date(Date.now() + 5 * 3_600_000 - 90_000).toISOString(); // 4 h 58 min
    const later = new Date(Date.now() + 4 * 86_400_000).toISOString();
    const ending = toProductDetail({ ...base, promotion: { name: 'Black <Week>', endsAt: soon } });
    expect(ending.promotion?.soon).toBe(true);
    expect(ending.promotion?.remaining.h).toBe('04');
    expect(toProductDetail({ ...base, promotion: { name: 'Stara', endsAt: new Date(Date.now() - 1000).toISOString() } }).promotion).toBeNull();
    // recent orders: the text only when the API sends a count (the store's threshold is applied there)
    expect(toProductDetail({ ...base, soldRecently: 12 }).sold_recently_text).toBe('Zamówiono 12 razy w ostatnich 30 dniach');
    expect(toProductDetail({ ...base, soldRecently: null }).sold_recently_text).toBeNull();
    const week = toProductDetail({ ...base, promotion: { name: 'Black Week', endsAt: later } });
    for (const p of packages.values()) {
      const r = new TemplateRenderer(p, '/_t/x/1');
      const render = (product: unknown) => r.renderPage({ pkg: p, api: fakeApi([]), store, pageType: 'product', page: { product, related: [] }, cart: toCart(null), head: '', footer: '' });
      const html = await render(ending);
      expect(html, p.code).toContain(`class="shop-promo-note" data-shop-countdown="${new Date(soon).toISOString()}"`);
      expect(html, p.code).toContain('Black &lt;Week&gt;'); // the merchant's name is escaped
      expect(html, p.code).toContain('data-unit="h"');
      const calm = await render(week);
      expect(calm, p.code).toContain('shop-promo-note__end');
      expect(calm, p.code).not.toContain('shop-promo-note__left');
      expect(await render({ ...week, promotion: null }), p.code).not.toContain('shop-promo-note');
    }
  });

  it('shows a bundle\'s components on the product page of every template', async () => {
    const product = toProductDetail({ id: 'p1', slug: 'zestaw', name: 'Zestaw', description: null, brand: null, currency: 'PLN',
      variants: [{ id: 'v1', title: 'Domyślny', sku: null, priceMinor: 9900, compareAtMinor: null, lowestPrice30dMinor: null, available: true }],
      images: [], breadcrumbs: [], seoTitle: null, seoDescription: null,
      bundle: [{ name: 'Kubek <biały>', slug: 'kubek', variantTitle: '', quantity: 3 }, { name: 'Spodek', slug: null, variantTitle: 'Szary', quantity: 1 }] });
    expect(product.bundle).toEqual([{ name: 'Kubek <biały>', variant: null, quantity: 3, url: '/produkt/kubek' },
      { name: 'Spodek', variant: 'Szary', quantity: 1, url: null }]);
    for (const p of packages.values()) {
      const r = new TemplateRenderer(p, '/_t/x/1');
      const render = (prod: unknown) => r.renderPage({ pkg: p, api: fakeApi([]), store, pageType: 'product', page: { product: prod, related: [] }, cart: toCart(null), head: '', footer: '' });
      const html = await render(product);
      expect(html, p.code).toContain('W zestawie');
      expect(html, p.code).toContain('href="/produkt/kubek">Kubek &lt;biały&gt;</a>');
      expect(html, p.code).toContain('<span class="shop-bundle__variant">Szary</span>');
      expect(await render({ ...product, bundle: [] }), p.code).not.toContain('shop-bundle');
    }
  });

  it('builds the share links only when the store switches sharing on, and every template shows them', async () => {
    const prefs = (shareButtons?: boolean) => ({ preferences: { ...structuredClone(store.preferences ?? {}), catalog: { shareButtons } } }) as unknown as Parameters<typeof shareLinks>[0];
    const url = 'https://sklep.pl/produkt/kubek-a&b';
    expect(shareLinks(prefs(), url, 'Kubek', null)).toBeNull();
    const s = shareLinks(prefs(true), url, 'Kubek "Biały"', 'https://sklep.pl/media/k.webp')!;
    expect(s.facebook).toBe('https://www.facebook.com/sharer/sharer.php?u=https%3A%2F%2Fsklep.pl%2Fprodukt%2Fkubek-a%26b');
    expect(s.pinterest).toContain('&media=https%3A%2F%2Fsklep.pl%2Fmedia%2Fk.webp&description=Kubek%20%22Bia%C5%82y%22');
    expect(s.whatsapp).toBe('https://wa.me/?text=' + encodeURIComponent('Kubek "Biały" ' + url));
    expect(s.email.startsWith('mailto:?subject=')).toBe(true);
    // nothing to pin without a photo
    expect(shareLinks(prefs(true), url, 'Kubek', null)!.pinterest).toBeNull();
    const base = toProductDetail({ id: 'p1', slug: 'kubek', name: 'Kubek', description: null, brand: null, currency: 'PLN',
      variants: [{ id: 'v1', title: 'Domyślny', sku: null, priceMinor: 7500, compareAtMinor: null, lowestPrice30dMinor: null, available: true }],
      images: [], breadcrumbs: [], seoTitle: null, seoDescription: null } as unknown as Parameters<typeof toProductDetail>[0]);
    for (const p of packages.values()) {
      const r = new TemplateRenderer(p, '/_t/x/1');
      const render = (share: unknown) => r.renderPage({ pkg: p, api: fakeApi([]), store, pageType: 'product', page: { product: { ...base, share }, related: [] }, cart: toCart(null), head: '', footer: '' });
      const on = await render(s);
      expect(on, p.code).toContain('class="shop-share"');
      expect(on, p.code).toContain('data-shop-share-copy="https://sklep.pl/produkt/kubek-a&amp;b"');
      expect(on, p.code).toContain('href="https://www.facebook.com/sharer/sharer.php?u=https%3A%2F%2Fsklep.pl%2Fprodukt%2Fkubek-a%26b"');
      expect(await render(null), p.code).not.toContain('shop-share');
    }
  });

  it('shows „Często kupowane razem” on the product page in every template, only with products to show', async () => {
    const base = toProductDetail({ id: 'p1', slug: 'kubek', name: 'Kubek', description: null, brand: null, currency: 'PLN',
      variants: [{ id: 'v1', title: 'Domyślny', sku: null, priceMinor: 7500, compareAtMinor: null, lowestPrice30dMinor: null, available: true }],
      images: [], breadcrumbs: [], seoTitle: null, seoDescription: null } as unknown as Parameters<typeof toProductDetail>[0]);
    for (const p of packages.values()) {
      const r = new TemplateRenderer(p, '/_t/x/1');
      const render = (together: unknown[]) => r.renderPage({ pkg: p, api: fakeApi([]), store, pageType: 'product',
        page: { product: { ...base, share: null, bought_together: together }, related: [] }, cart: toCart(null), head: '', footer: '' });
      const on = await render([toProduct(card(1)), toProduct(card(2))]);
      expect(on, p.code).toContain('Często kupowane razem');
      expect(on, p.code).toContain('id="shop-suggest-title-together-page"');
      expect(on, p.code).toContain(`data-shop-add data-product="${card(2).slug}"`);
      expect(await render([]), p.code).not.toContain('Często kupowane razem');
    }
  });
});

describe('back in stock', () => {
  it('shows „Powiadom mnie, gdy wróci” for sold-out variants in every template, after the add-to-cart form', async () => {
    const v = (id: string, title: string, available: boolean) => ({ id, title, sku: null, priceMinor: 7500, compareAtMinor: null,
      lowestPrice30dMinor: null, available, optionValues: { Rozmiar: title } });
    const detail = (variants: unknown[], releaseAt: string | null = null) => toProductDetail({ id: 'p1', slug: 'kubek', name: 'Kubek',
      description: null, brand: null, currency: 'PLN', variants, images: [], breadcrumbs: [], seoTitle: null, seoDescription: null,
      releaseAt } as unknown as Parameters<typeof toProductDetail>[0]);
    const off = { ...store, preferences: { ...structuredClone(DEFAULT_PREFERENCES), catalog: { ...DEFAULT_PREFERENCES.catalog, backInStock: false } } };
    for (const p of packages.values()) {
      const r = new TemplateRenderer(p, '/_t/x/1');
      const render = (product: unknown, s = store) => r.renderPage({ pkg: p, api: fakeApi([]), store: s, pageType: 'product',
        page: { product: { ...(product as object), share: null, bought_together: [] }, related: [] }, cart: toCart(null), head: '', footer: '' });
      const soldOut = await render(detail([v('v1', 'M', false)]));
      expect(soldOut, p.code).toContain('data-shop-form="notify"');
      expect(soldOut, p.code).toContain('name="variantId" value="v1"');
      expect(soldOut, p.code).toContain('Powiadom mnie, gdy wróci');
      // after the add-to-cart form, never inside it
      expect(soldOut.indexOf('data-shop-form="notify"'), p.code).toBeGreaterThan(soldOut.indexOf('</form>', soldOut.indexOf('data-shop-add-form')));
      // some sizes gone: folded, a choice of the missing ones only
      const partial = await render(detail([v('v1', 'S', true), v('v2', 'M', false), v('v3', 'L', false)]));
      expect(partial, p.code).toContain('data-alert-choice');
      expect(partial, p.code).toContain('Powiadom mnie o dostępności wariantu');
      expect(partial, p.code).toContain('<option value="v2" selected>M</option><option value="v3">L</option>');
      expect(await render(detail([v('v1', 'S', true)])), p.code).not.toContain('data-shop-form="notify"');
      // an upcoming drop is not „sold out”; switched off in the panel: nothing
      expect(await render(detail([v('v1', 'M', false)], new Date(Date.now() + 86_400_000).toISOString())), p.code).not.toContain('data-shop-form="notify"');
      expect(await render(detail([v('v1', 'M', false)]), off as typeof store), p.code).not.toContain('data-shop-form="notify"');
    }
  });
});

describe('store documents', () => {
  it('lets merchants replace or hide the newsletter artwork in every theme', async () => {
    for (const pkg of packages.values()) {
      const renderer = new TemplateRenderer(pkg, '/_t/test/1');
      const image = '8e7158bc-f1b5-48be-aee8-44c33867caa0';
      const render = async (settings: Record<string, string | boolean>) => {
        const index = { order: ['signup'], sections: { signup: { type: 'newsletter', settings } } };
        const html = await renderer.renderSections({
          pkg, api: fakeApi([]), pageType: 'index', page: {}, cart: toCart(null), head: '', footer: '',
          store: { ...store, themeImages: { [image]: { w400: '/small.jpg', w1200: '/campaign.jpg' } } },
          docs: { pages: { index } }, editing: true,
        }, ['signup']);
        return html['signup'];
      };
      expect(await render({}), pkg.code).toContain('<svg class="shop-letter"');
      expect(await render({ original_art: true }), pkg.code).toContain('/letter.webp');
      const custom = await render({ illustration: image, original_art: true });
      expect(custom, pkg.code).toContain('src="/campaign.jpg"');
      expect(custom, pkg.code).toContain('data-shop-edit="signup:illustration"');
      expect(await render({ show_illustration: false }), pkg.code).not.toContain('class="shop-letter"');
    }
  });

  it('render the store order, settings and hidden sections, with editor markers only while editing', async () => {
    const p = packages.get('BAWILOO')!;
    const r = new TemplateRenderer(p, '/_t/b/1');
    const index = structuredClone(p.pages.index);
    index.order = ['about', 'hero'];
    index.sections['hero'].settings = { heading: 'Mój <napis>' };
    index.sections['about'].disabled = true;
    const base = { pkg: p, api: fakeApi([]), store, pageType: 'index' as const, page: {}, cart: toCart(null), head: '', footer: '' };
    const html = await r.renderPage({ ...base, docs: { pages: { index } } });
    expect(html).toContain('Mój &lt;napis&gt;');
    expect(html).not.toContain('id="shop-section-about"');
    expect(html).not.toContain('id="shop-section-categories"');
    expect(html).not.toContain('data-shop-group-start');
    const editing = await r.renderGroups({ ...base, docs: { pages: { index } }, editing: true });
    expect(editing['page'].order).toEqual(['hero']);
    expect(editing['header'].order).toEqual(['header']);
    const page = await r.renderPage({ ...base, editing: true });
    expect(page).toContain('<template data-shop-group-start="page"></template>');
  });
});

describe('helpers', () => {
  it('formats money, maps routes and reads image sizes', () => {
    expect(formatMoney(1799, 'PLN').replace(/\s/g, ' ')).toBe('17,99 zł');
    expect(routeOf('/')).toEqual({ type: 'index' });
    expect(routeOf('/kategoria/pluszaki')).toEqual({ type: 'catalog', slug: 'pluszaki' });
    expect(routeOf('/produkt/Zla%20nazwa')).toEqual({ type: 'not_found' });
    expect(routeOf('/zamowienie')).toEqual({ type: 'checkout' });
    expect(routeOf('/blog/pierwszy-wpis')).toEqual({ type: 'page', slug: 'pierwszy-wpis', post: true });
    expect(routeOf('/konto')).toEqual({ type: 'account' });
    expect(routeOf('/konto/zamowienia/1001')).toEqual({ type: 'account_order', number: 1001 });
    expect(routeOf('/opinia')).toEqual({ type: 'review' });
    const png = Buffer.from('89504e470d0a1a0a0000000d4948445200000064000000c8', 'hex');
    expect(imageSize(Buffer.concat([png, Buffer.alloc(8)]))).toEqual({ width: 100, height: 200 });
    expect(groupAccount('PL61109010140000071219812874')).toBe('PL61 1090 1014 0000 0712 1981 2874');
    expect(groupAccount('61 1090 1014 0000 0712 1981 2874')).toBe('61 1090 1014 0000 0712 1981 2874');
    const p = toProduct(card(1));
    expect(p).toMatchObject({ on_sale: true, discount: 22, url: '/produkt/zabawka-1', color: '#963bb0' });
    expect(p.image?.w1200).toBe('/api/v1/media/t/i1/w1200.png');
  });
});

describe('untrusted request inputs', () => {
  it('accepts a signed preview token from the cookie without treating it as a customer session', () => {
    const token = '00000000-0000-4000-8000-000000000001.1893456000.' + 'A'.repeat(43);
    expect(validPreviewToken(readCookie('shopivo_store_preview=' + token, 'shopivo_store_preview'))).toBe(true);
    expect(readCookie('shopivo_cart=%ZZ', 'shopivo_cart')).toBeNull();
    expect(routeOf('/produkt/%ZZ')).toEqual({ type: 'not_found' });
  });

  it('only sends an integer page index to the API', () => {
    for (const bad of ['1.5', 'Infinity', '-1', '0', 'NaN', ['2']]) expect(pageNumber(bad)).toBe(1);
    expect(pageNumber('3')).toBe(3);
    expect(pageNumber('600')).toBe(500);
    const pages = (page: number, total: number) => catalogPages(page, total, String).map(p => p.number);
    expect(pages(1, 0)).toEqual([]);
    expect(pages(1, 2)).toEqual([1, 2]);
    expect(pages(9, 105)).toEqual([7, 8, 9, 10, 11]);
    expect(pages(500, 900)).toEqual([496, 497, 498, 499, 500]);
  });
});

describe('critical storefront data', () => {
  afterEach(() => vi.unstubAllGlobals());
  const info = { host: 'shop.example', proto: 'https', ip: '', preview: null, cartToken: 'c'.repeat(20), customer: 'k'.repeat(20), orderToken: 'o'.repeat(20) };

  it('distinguishes an expired cart or signed-out customer from backend unavailability', async () => {
    const api = new Api('http://api', info);
    vi.stubGlobal('fetch', async () => new Response('{}', { status: 404 }));
    expect(await api.cart()).toBeNull();
    expect(await api.order()).toBeNull();
    expect(await api.account()).toBeNull();
    vi.stubGlobal('fetch', async () => new Response('{}', { status: 503 }));
    await expect(api.cart()).rejects.toMatchObject({ status: 503 });
    await expect(api.order()).rejects.toMatchObject({ status: 503 });
    await expect(api.account()).rejects.toMatchObject({ status: 503 });
    await expect(api.expected('/template', {})).rejects.toMatchObject({ status: 503 });
  });
});

describe('template preview', () => {
  afterEach(() => vi.unstubAllGlobals());
  const info = { host: 'sklep.example', proto: 'https', ip: '', preview: null, cartToken: 'c'.repeat(20), customer: 'k'.repeat(20), orderToken: null, demo: 'VELMIRA' };

  it('reads the example catalogue and never the store\'s carts, accounts or documents', async () => {
    const urls: string[] = [];
    vi.stubGlobal('fetch', async (url: string) => { urls.push(url); return new Response('{}', { status: 200 }); });
    const api = new Api('http://api', info);
    await api.get('/products?size=4');
    expect(urls).toEqual(['http://api/api/v1/storefront/demo/VELMIRA/products?size=4']);
    await expect(api.get('/account/me')).rejects.toBeInstanceOf(ApiError);
    await expect(api.get('/template')).rejects.toBeInstanceOf(ApiError);
    expect(await api.cart()).toBeNull();
    expect(await api.account()).toBeNull();
    expect(urls).toHaveLength(1);
  });
});

describe('schedules and countdowns (Polish time)', () => {
  it('turn Warsaw local time into the right instant, in winter and in summer', () => {
    expect(new Date(warsawToUtc('2026-12-05T20:00')!).toISOString()).toBe('2026-12-05T19:00:00.000Z');
    expect(new Date(warsawToUtc('2026-07-01T12:00')!).toISOString()).toBe('2026-07-01T10:00:00.000Z');
    expect(new Date(warsawToUtc('2026-03-29T03:30')!).toISOString()).toBe('2026-03-29T01:30:00.000Z'); // just after the switch
    expect(warsawToUtc('5 grudnia')).toBeNull();
  });

  it('show a section only inside its window', () => {
    const now = Date.parse('2026-11-28T12:00:00Z');
    expect(isShown(undefined, now)).toBe(true);
    expect(isShown({ from: '2026-11-27T00:00', to: '2026-12-01T00:00' }, now)).toBe(true);
    expect(isShown({ from: '2026-11-29T00:00' }, now)).toBe(false);
    expect(isShown({ to: '2026-11-28T13:01' }, now)).toBe(true);
    expect(isShown({ to: '2026-11-28T13:00' }, now)).toBe(false); // 13:00 Warsaw = 12:00 UTC: the end is exclusive
  });

  it('give templates the time left and whether it is over', () => {
    const now = Date.parse('2026-12-04T19:00:00Z');
    expect(toTplDate('2026-12-05T21:01', now)).toMatchObject({ past: false, remaining: { d: '01', h: '01', m: '01', s: '00' }, iso: '2026-12-05T20:01:00.000Z' });
    expect(toTplDate('2026-12-01T00:00', now)).toMatchObject({ past: true, remaining: { d: '00', h: '00', m: '00', s: '00' } });
  });

  it('count down to the chosen product release (set in the panel), with the editor saying what is missing', async () => {
    for (const p of packages.values()) expect(['countdown', 'campaign-banner', 'free-shipping-bar'].every((t) => p.sections.has(t))).toBe(true);
    // each template draws them its own way (no shared markup, no shared "colour scheme" choice)
    for (const t of ['countdown', 'campaign-banner', 'free-shipping-bar']) {
      // packages installed 1:1 from their authors (DISTRICT, AutoMoto) reuse these sections of Velmira
      const sections = [...packages.values()].filter((p) => !AUTHOR_PACKAGES.has(p.code)).map((p) => p.sections.get(t)!);
      expect(new Set(sections.map((x) => x.source)).size, t).toBe(sections.length);
      for (const x of sections) expect(x.schema.settings?.some((st) => st.id === 'scheme'), t).toBeFalsy();
    }
    const p = packages.get('VELMIRA')!;
    const r = new TemplateRenderer(p, '/_t/v/1');
    const at = new Date(Date.now() + 2 * 86_400_000).toISOString();
    const detail = (releaseAt: string | null) => ({ id: 'p1', slug: 'bluza', name: 'Bluza Drop', description: null, brand: null, currency: 'PLN',
      variants: [{ id: 'v1', title: 'Domyślny', sku: null, priceMinor: 9900, compareAtMinor: null, lowestPrice30dMinor: null, available: true }],
      images: [], breadcrumbs: [], seoTitle: null, seoDescription: null, releaseAt });
    const api = (product: object | null) => ({ get: async () => [], optional: async (path: string, fallback: unknown) => (path.startsWith('/products/') ? product ?? fallback : fallback),
      cart: async () => null }) as unknown as StoreApi;
    const doc = (settings: Record<string, unknown>, schedule?: object) => ({ order: ['cd'], sections: { cd: { type: 'countdown', settings, ...(schedule ? { schedule } : {}) } } });
    const ctx = (product: object | null, editing = false) => ({ pkg: p, api: api(product), store, pageType: 'index' as const, page: {}, cart: toCart(null), head: '', footer: '', editing });
    const future = (await r.renderDoc(ctx(detail(at)), doc({ product: 'bluza' }))).get('cd')!;
    expect(future).toContain(`data-shop-countdown="${at}"`);
    expect(future).toContain('Bluza Drop'); // empty heading = the product's name
    expect(future).toContain('data-unit="d"');
    expect(future).not.toContain('shop-editor-notice');
    // No product chosen (or a hidden one): nothing for customers, a reason and a way out in the editor
    const none = (await r.renderDoc(ctx(null), doc({ product: 'bluza' }))).get('cd') ?? '';
    expect(none).not.toContain('data-shop-countdown');
    expect(none).not.toContain('shop-editor-notice');
    const missing = (await r.renderDoc(ctx(null, true), doc({ product: '' }))).get('cd')!;
    expect(missing).toContain('shop-editor-notice');
    expect(missing).toContain('Produkty → produkt → „Premiera”');
    // No upcoming release (on sale already): nothing for customers; the editor shows it with the reason
    expect((await r.renderDoc(ctx(detail(null)), doc({ product: 'bluza' }))).get('cd') ?? '').not.toContain('data-shop-countdown');
    const over = (await r.renderDoc(ctx(detail(null), true), doc({ product: 'bluza', ended_heading: 'Już jest!' }))).get('cd')!;
    expect(over).toMatch(/data-shop-countdown-live hidden/);
    expect(over).toContain('Już jest!');
    expect(over).toContain('ten produkt nie ma zaplanowanej premiery');
    // scheduled for later: not rendered for customers, shown (and labelled) in the editor
    expect((await r.renderDoc(ctx(detail(at)), doc({ product: 'bluza' }, { from: '2099-01-01T00:00' }))).has('cd')).toBe(false);
    const editing = (await r.renderDoc(ctx(detail(at), true), doc({ product: 'bluza' }, { from: '2099-01-01T00:00' }))).get('cd')!;
    expect(editing).toContain('data-shop-scheduled="Teraz ukryta · widoczna od 1 stycznia 2099');
  });

  it('show "darmowa dostawa od …" only with a threshold from the shipping settings, and what is missing in the cart', async () => {
    const doc = { order: ['fs'], sections: { fs: { type: 'free-shipping-bar', settings: {
      text_idle: 'Darmowa dostawa od {kwota}', text_missing: 'Brakuje Ci {brakuje} do darmowej dostawy', text_done: 'Masz darmową dostawę!' } } } };
    for (const p of packages.values()) {
      const r = new TemplateRenderer(p, '/_t/x/1');
      const ctx = (from: number | null, cart = toCart(null), editing = false) => ({ pkg: p, api: fakeApi([]), store: { ...store, freeShippingFromMinor: from },
        pageType: 'index' as const, page: {}, cart, head: '', footer: '', editing });
      const idle = (await r.renderDoc(ctx(19_900), doc)).get('fs')!;
      expect(idle, p.code).toContain('data-shop-free-shipping="19900"');
      expect(idle, p.code).toMatch(/Darmowa dostawa od 199\s?zł/);
      const cart = toCart({ currency: 'PLN', itemCount: 1, subtotalMinor: 12_000, checkoutReady: true, lines: [] } as never);
      expect((await r.renderDoc(ctx(19_900, cart), doc)).get('fs'), p.code).toMatch(/Brakuje Ci 79\s?zł do darmowej dostawy/);
      const done = toCart({ currency: 'PLN', itemCount: 2, subtotalMinor: 25_000, checkoutReady: true, lines: [] } as never);
      expect((await r.renderDoc(ctx(19_900, done), doc)).get('fs'), p.code).toContain('Masz darmową dostawę!');
      // No threshold: nothing in the store; the editor says where to set it
      expect((await r.renderDoc(ctx(null), doc)).get('fs') ?? '', p.code).not.toContain('data-shop-free-shipping');
      expect((await r.renderDoc(ctx(null, toCart(null), true), doc)).get('fs'), p.code).toContain('Ustawienia → Wysyłka');
    }
  });

  it('link the campaign banner to a timed promotion: shown only while it runs, with its end, discount and products', async () => {
    const id = '0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b';
    const now = Date.now();
    const promo = (startsIn: number, endsIn: number, type: 'PERCENT' | 'AMOUNT' = 'PERCENT', value = 20) => ({
      id, name: 'Black Week', type, value, startsAt: new Date(now + startsIn).toISOString(), endsAt: new Date(now + endsIn).toISOString(),
      status: 'ACTIVE' as const });
    const api = (info: object | null, calls: string[] = []) => ({
      get: async (path: string) => { calls.push(path); return { items: [card(7)], page: 0, size: 8, totalItems: 1, totalPages: 1 }; },
      optional: async (path: string, fallback: unknown) => {
        calls.push(path);
        if (path.startsWith('/promotions/')) return info ?? fallback;
        return path.startsWith('/products?') ? { items: [card(7)], page: 0, size: 8, totalItems: 1, totalPages: 1 } : [card(1)];
      },
      cart: async () => null,
    }) as unknown as StoreApi;
    const doc = { order: ['cb'], sections: { cb: { type: 'campaign-banner', settings: { promotion: id, layout: 'block' } } } };
    for (const p of packages.values()) {
      const r = new TemplateRenderer(p, '/_t/x/1');
      const ctx = (a: StoreApi) => ({ pkg: p, api: a, store, pageType: 'index' as const, page: {}, cart: toCart(null), head: '', footer: '' });
      const calls: string[] = [];
      const running = (await r.renderDoc(ctx(api(promo(-3_600_000, 86_400_000), calls)), doc)).get('cb')!;
      const end = new Date(now + 86_400_000).toISOString();
      expect(running, p.code).toContain(`data-shop-countdown="${end}"`);
      expect(running, p.code).toContain('>−20%</span>');
      expect(running, p.code).toContain(`href="/produkty?promocja=${id}"`);
      expect(calls).toContain(`/products?size=8&promocja=${id}`);
      expect(running, p.code).toContain('Zabawka &lt;7&gt;');
      const amount = (await r.renderDoc(ctx(api(promo(-3_600_000, 86_400_000, 'AMOUNT', 3000))), doc)).get('cb')!;
      expect(amount, p.code).toMatch(/>−30\s?zł<\/span>/);
      expect(running, p.code).toContain('>Black Week</span>'); // empty label = the promotion's name
      // not started yet, already over, or deleted: no banner for customers
      expect((await r.renderDoc(ctx(api(promo(3_600_000, 86_400_000))), doc)).get('cb') ?? '', p.code).not.toContain('data-shop-countdown');
      expect((await r.renderDoc(ctx(api(promo(-86_400_000, -1000))), doc)).get('cb') ?? '', p.code).not.toContain('data-shop-countdown');
      expect((await r.renderDoc(ctx(api(null)), doc)).get('cb') ?? '', p.code).not.toContain('data-shop-countdown');
      // … and in the editor, why and where to set it up
      expect((await r.renderDoc({ ...ctx(api(null)), editing: true }, doc)).get('cb'), p.code).toContain('Marketing → Promocje');
      // Before the start, as a teaser: counting down to the start, then the page renders it again
      const teaserDoc = { order: ['cb'], sections: { cb: { type: 'campaign-banner', settings: { promotion: id, before: 'countdown' } } } };
      const teaser = (await r.renderDoc(ctx(api(promo(3_600_000, 86_400_000))), teaserDoc)).get('cb')!;
      expect(teaser, p.code).toContain(`data-shop-countdown="${new Date(now + 3_600_000).toISOString()}" data-after="reload"`);
      expect(teaser, p.code).toContain('Startuje za');
    }
  });
});

describe('promotion discount label', () => {
  const base = { id: 'p', name: 'Black Week', type: 'PERCENT' as const, value: 15, startsAt: '2026-11-23T00:00:00Z', endsAt: '2026-12-01T00:00:00Z', status: 'ACTIVE' as const };
  it('promises the largest discount when products have their own', () => {
    expect(toTplPromotionInfo(base)!.discount).toBe('−15%');
    expect(toTplPromotionInfo({ ...base, valueMax: 15 })!.discount).toBe('−15%');
    expect(toTplPromotionInfo({ ...base, valueMax: 30 })!.discount).toBe('do −30%');
  });
});

describe('formatted descriptions', () => {
  it('renders the Markdown subset escaped, with safe links only', async () => {
    const { richTextHtml } = await import('@shopivo/shared-models');
    const html = richTextHtml('## Wymiary\n\n- 20 cm\n- **miękki** i *lekki*\n\nZobacz [regulamin](/strona/regulamin) i [to](javascript:alert(1))\n\n<script>x</script>');
    expect(html).toContain('<h2>Wymiary</h2>');
    expect(html).toContain('<ul><li>20 cm</li><li><strong>miękki</strong> i <em>lekki</em></li></ul>');
    expect(html).toContain('<a href="/strona/regulamin">regulamin</a>');
    expect(html).not.toContain('href="javascript');
    expect(html).toContain('to (javascript:alert(1))');
    expect(html).toContain('&lt;script&gt;');
  });
});

describe('template colours', () => {
  it('turns chosen colours into custom properties, nothing else', async () => {
    const { colorVars } = await import('./template-package');
    const roles = [{ id: 'primary', label: 'Główny', default: '#28372b', vars: ['--shop-accent'] }, { id: 'text', label: 'Tekst', default: '#222222', vars: ['--ink'] }];
    expect(colorVars(roles, { primary: '#8A2BE2', text: 'red;}body{display:none', other: '#000000' })).toBe('--c-primary:#8a2be2;--shop-accent:#8a2be2');
    expect(colorVars(roles, undefined)).toBe('');
    // shades of a role follow the chosen colour
    expect(colorVars(roles, { primary: '#336699' }, [{ var: '--c-primary-1', role: 'primary', toward: 'black', amount: 80 }, { var: '--c-text-1', role: 'text', toward: 'white', amount: 50 }]))
      .toBe('--c-primary:#336699;--shop-accent:#336699;--c-primary-1:color-mix(in oklab,#336699 80%,black)');
  });

  it('templates make their colours editable', () => {
    for (const code of ['BAWILOO', 'VELMIRA', 'NORDIVO', 'LULLORA']) {
      const pkg = packages.get(code)!;
      expect(pkg.colors.length, code).toBeGreaterThan(5);
      const css = readFileSync(join(pkg.dir, 'styles.css'), 'utf8');
      for (const role of pkg.colors.filter((c) => c.id !== 'page')) expect(css, `${code} ${role.id}`).toContain(`var(--c-${role.id},`);
      expect(css, code).toContain('var(--c-page,#fff)');
    }
  });
});

describe('pages without a template', () => {
  it('say why there is no store page, with the right status, escaped and never indexed', async () => {
    const { statusPage } = await import('./status-page');
    const closed = statusPage('closed', 'Sklep <Ola>');
    expect(closed.status).toBe(200);
    expect(closed.html).toContain('<h1>Sklep &lt;Ola&gt;</h1>');
    expect(closed.html).toContain('Sklep jest w przygotowaniu');
    expect(closed.html).toContain('<meta name="robots" content="noindex">');
    expect(closed.html).not.toContain('<script');
    expect(statusPage('no_store').status).toBe(404);
    expect(statusPage('not_found').html).toContain('Nie znaleziono strony');
    expect(statusPage('unavailable').status).toBe(503);
    expect(closed.html).not.toContain('rel="icon"');
  });

  it('show the store own icon on the "being prepared" page, PNG first and SVG (data URI only) last', async () => {
    const { statusPage } = await import('./status-page');
    const html = statusPage('closed', 'Semilio', { w400: '/api/v1/media/t/i/w400.png', svg: 'data:image/svg+xml;base64,PHN2Zz4=' }).html;
    const png = html.indexOf('<link rel="icon" type="image/png"');
    const svg = html.indexOf('<link rel="icon" type="image/svg+xml"');
    expect(png).toBeGreaterThan(0);
    expect(svg).toBeGreaterThan(png);
    expect(html).toContain('<link rel="apple-touch-icon" href="/api/v1/media/t/i/w400.png">');
    expect(statusPage('closed', 'X', { svg: 'javascript:alert(1)' }).html).not.toContain('javascript:');
  });
});

describe('store whose subscription ended', () => {
  it('takes no orders but points customers of past orders to their account, the store pages and the seller', async () => {
    const { statusPage } = await import('./status-page');
    const page = statusPage('paused', 'Pracownia', null, { email: 'sklep@example.com', phone: '+48 600 100 200', companyName: 'Pracownia Sp. z o.o.',
      links: [{ title: 'Moje konto', path: '/konto' }, { title: 'Zwroty', path: '/strona/zwroty' }, { title: 'Zły', path: '//evil.example' }] });
    expect(page.status).toBe(503);
    expect(page.html).toContain('<h1>Pracownia</h1>');
    expect(page.html).toContain('Sklep nie przyjmuje teraz zamówień');
    expect(page.html).toContain('href="mailto:sklep@example.com"');
    expect(page.html).toContain('href="tel:+48600100200"');
    expect(page.html).toContain('<a href="/konto">Moje konto</a>');
    expect(page.html).toContain('<a href="/strona/zwroty">Zwroty</a>');
    expect(page.html).not.toContain('evil.example');
    expect(page.html).toContain('<meta name="robots" content="noindex">');
  });

  it('later shows only that it is closed and how to reach the seller', async () => {
    const { statusPage } = await import('./status-page');
    const page = statusPage('ended', 'Pracownia', null, { email: 'sklep@example.com' });
    expect(page.status).toBe(410);
    expect(page.html).toContain('Sklep jest nieczynny');
    expect(page.html).toContain('sklep@example.com');
    expect(page.html).not.toContain('<nav>');
  });
});

describe('variant links (product feeds)', () => {
  it('preselect the linked variant and show its price; unknown ids change nothing', () => {
    const api = { id: 'p1', slug: 'koszulka', name: 'Koszulka', description: null, brand: null, currency: 'PLN', images: [], breadcrumbs: [],
      seoTitle: null, seoDescription: null,
      variants: [
        { id: 'v-s', title: 'S', sku: null, priceMinor: 7900, compareAtMinor: null, lowestPrice30dMinor: null, available: true },
        { id: 'v-xl', title: 'XL', sku: null, priceMinor: 9900, compareAtMinor: 12900, lowestPrice30dMinor: 9900, available: true }] };
    const chosen = toProductDetail(api, 'v-xl');
    expect(chosen.price).toBe(9900);
    expect(chosen.has_range).toBe(false);
    expect(chosen.compare_at).toBe(12900);
    expect(chosen.variants.map((v) => v.selected)).toEqual([false, true]);
    const plain = toProductDetail(api, 'v-nope');
    expect(plain.price).toBe(7900);
    expect(plain.has_range).toBe(true);
    expect(plain.variants.some((v) => v.selected)).toBe(false);
  });

  it('every template marks the selected variant in its variant list', () => {
    for (const p of packages.values()) {
      const src = readFileSync(join(p.dir, 'sections', 'main-product.liquid'), 'utf8');
      expect(src, p.code).toContain("render 'shop-variant-picker'");
      expect(src, p.code).not.toMatch(/<select[^>]+name="variant"/);
      expect(p.snippets['shop-variant-picker'], p.code).toContain("render 'shop-option-grid'");
      expect(p.snippets['shop-option-grid'], p.code).toContain('{% if v.selected %} checked{% endif %}');
      expect(src, p.code).toContain("render 'shop-product-info'");
    }
  });
});

describe('platform account orders', () => {
  const img = '/api/v1/theme-assets/velmira/p-serum-w400.jpg';
  const tabs = [{ id: 'zamowienia', label: 'Zamówienia', url: '/konto', current: true }];
  it('renders working history links and server-side filters in each theme', async () => {
    const order = { number: 1002, total: 4900, currency: 'PLN', items: [{ name: 'Filtr', quantity: 1 }] };
    const account = {
      tab: 'zamowienia', email: 'klient@example.com', first_name: 'Ala', tabs, order_page: 2,
      order_filter: { query: 'olej "XL"', status: 'NEW', active: true,
        options: [{ code: 'NEW', label: 'Przyjęte' }, { code: 'SHIPPED', label: 'Wysłane' }] },
      newer_orders: '/konto', older_orders: '/konto?strona=3', orders: [order, { ...order, number: 1001 }],
    };
    for (const p of packages.values()) {
      const r = new TemplateRenderer(p, '/_t/x/1');
      const html = await r.renderPage({ pkg: p, api: fakeApi([]), store, pageType: 'account', page: { account }, cart: toCart(null), head: '', footer: '' });
      expect(html, p.code).toContain('<nav class="sp-history-pages"');
      expect(html, p.code).toContain('<a href="/konto">← Nowsze</a>');
      expect(html, p.code).toContain('<a href="/konto?strona=3">Starsze →</a>');
      expect(html, p.code).toContain('value="olej &#34;XL&#34;"');
      expect(html, p.code).toContain('value="NEW" aria-pressed="true"');
    }
  });

  it('keeps the active tab when paging claims and counts all pending products in each theme', async () => {
    const customer = { email: 'klient@example.com', first_name: 'Ala',
      tabs: [{ id: 'opinie', url: '/konto?zakladka=opinie', label: 'Do oceny' }], review_total: 7 };
    for (const p of packages.values()) {
      const r = new TemplateRenderer(p, '/_t/x/1');
      const render = (account: Record<string, unknown>) => r.renderPage({ pkg: p, api: fakeApi([]), store,
        pageType: 'account', page: { account: { ...customer, ...account } }, cart: toCart(null), head: '', footer: '' });
      const claims = await render({ tab: 'zwroty', returns: [], order_filter: { claims: true, active: true, options: [], query: 'olej' } });
      expect(claims, p.code).toContain('name="zakladka" value="zwroty"');
      expect(claims, p.code).toContain('href="/konto?zakladka=zwroty">Wyczyść filtry');
      expect(claims, p.code).toContain('Brak wyników.');
      const tasks = await render({ tab: 'opinie', review_offset: 6, review_end: 7, review_previous: '/konto?zakladka=opinie&od=0',
        reviews: [{ order_number: 1001, product_id: 'p', name: 'Filtr' }] });
      expect(tasks, p.code).toContain('data-review-count> (7)');
      expect(tasks, p.code).toContain('7–7 / 7');
      expect(tasks, p.code).toContain('/konto?zakladka=opinie&amp;od=0');
    }
  });

  it('distinguishes rejection from completion and escapes both messages in the return history', async () => {
    const claim = {
      kind: 'Reklamacja', number: 12, order_number: 1042, order_url: '/konto/zamowienia/1042',
      date: '12.12.2026', decision_date: '13.12.2026', status_code: 'REJECTED', status: 'Odrzucone',
      reason: 'Wada <opis>', merchant_note: 'Decyzja <sklep>', value: 4900, currency: 'PLN',
      lines: [{ name: 'Filtr', variant_title: 'XS', quantity: 1, image: lineImage(img, 'Filtr') },
        { name: 'Wkład', quantity: 1, image: null }],
    };
    const account = { tab: 'zwroty', email: 'klient@example.com', first_name: 'Ala', tabs: [], returns: [claim] };
    for (const p of packages.values()) {
      const r = new TemplateRenderer(p, '/_t/x/1');
      const html = await r.renderPage({ pkg: p, api: fakeApi([]), store, pageType: 'account', page: { account }, cart: toCart(null), head: '', footer: '' });
      expect(html.match(/class="sp-case-photo"/g), p.code).toHaveLength(1);
      expect(html, p.code).toContain(`class="sp-case-photo" src="${img}"`);
      expect(html, p.code).toContain('Wada &lt;opis&gt;');
      expect(html, p.code).toContain('Decyzja &lt;sklep&gt;');
      expect(html, p.code).toContain('<small>XS</small>');
      expect(html, p.code).toContain('Odrzucone</span><span>13.12.2026');
      expect(html, p.code).not.toContain('Przyjęte</span>');
    }
  });

  it('shows each order as a card with photos of its products, and photos on the order page', async () => {
    for (const p of packages.values()) {
    const r = new TemplateRenderer(p, '/_t/' + p.code.toLowerCase() + '/' + p.version);
    const items = [
      { name: 'Serum <b>', variant_title: null, quantity: 2, image: lineImage(img, 'Serum') },
      { name: 'Krem', variant_title: '50 ml', quantity: 1, image: lineImage(null, 'Krem') },
    ];
    const account = {
      tab: 'zamowienia', email: 'klient@example.com', first_name: 'Ala', last_name: '', phone: '', tabs, reviews: [], returns: [], addresses: [],
      orders: [{ number: 1042, url: '/konto/zamowienia/1042', date: '12.12.2026', status: 'Wysłane', payment: 'Opłacone', payment_code: 'PAID',
        total: 23900, currency: 'PLN', item_count: 3, more: 2, items, cases: [
          { number: 8, kind: 'Reklamacja', status: 'Odrzucone', has_reply: true },
          { number: 7, kind: 'Zwrot', status: 'Oczekuje', has_reply: false },
        ] }],
    };
    const html = await r.renderPage({ pkg: p, api: fakeApi([]), store, pageType: 'account', page: { account }, cart: toCart(null), head: '', footer: '' });
    expect(html, p.code).toContain('data-shop-platform-page="account"');
    expect(html, p.code).toContain(`src="${img}" alt="Serum &lt;b&gt;"`);
    expect(html).toContain('class="sp-ord-noimg"'); // a product without a photo gets a neutral icon
    expect(html).toContain('<span class="sp-ord-qty">2</span>');
    expect(html).toContain('+2</li>');
    expect(html).toContain('i 3 inne produkty · 3 szt.');
    expect(html, p.code).toContain('href="/konto/zamowienia/1042#zgloszenie-8"');
    expect(html, p.code).toContain('href="/konto/zamowienia/1042#zgloszenie-7"');
    expect(html.match(/<small>Odpowiedź sklepu<\/small>/g), p.code).toHaveLength(1);
    expect(html).toContain('href="/konto/zamowienia/1042"');
    const order = { number: 1042, date: '12.12.2026', status: 'Wysłane', payment: 'Opłacone', currency: 'PLN', subtotal: 23900, total: 23900,
      shipping: 0, payment_fee: 0, items: items.map((i) => ({ ...i, id: 'x', line_total: 100, returnable: 0, choices: [0] })), return_kinds: [] };
    const detail = await r.renderPage({ pkg: p, api: fakeApi([]), store, pageType: 'account_order', page: { account_order: order }, cart: toCart(null), head: '', footer: '' });
    expect(detail, p.code).toContain('data-shop-platform-page="account_order"');
    expect(detail).toContain('class="sp-ord-lines"');
    expect(detail).toContain(`src="${img}" alt=""`);
    expect(detail).not.toContain('data-account-open="return"');
    expect(detail).not.toContain('class="sp-order-case"');
    const withCases = await r.renderPage({ pkg: p, api: fakeApi([]), store, pageType: 'account_order',
      page: { account_order: { ...order, items: [{ ...order.items[0], cases: [
        { kind: 'Reklamacja', number: 8, anchor: 'zgloszenie-8', status: 'Odrzucone', quantity: 1, reply: 'Decyzja <sklep>' },
        { kind: 'Zwrot', number: 7, status: 'Oczekuje', quantity: 1, reply: null },
      ] }, order.items[1]] } }, cart: toCart(null), head: '', footer: '' });
    expect(withCases, p.code).toContain('id="zgloszenie-8"');
    expect(withCases.match(/class="sp-order-case"/g), p.code).toHaveLength(2);
    expect(withCases, p.code).toContain('Reklamacja nr 8 · 1 szt.');
    expect(withCases, p.code).toContain('Decyzja &lt;sklep&gt;');
    expect(withCases.match(/<summary>Odpowiedź sklepu/g), p.code).toHaveLength(1);

    const eligible = { ...order, discount: 980, discount_code: 'START', pickup_point: { code: 'KRA01M', address: 'ul. Testowa 1' },
      status_code: 'COMPLETED', payment_method: 'ONLINE', reviews_enabled: false, can_return: true, withdrawal: false, return_kinds: ['COMPLAINT'],
      items: order.items.map((item) => ({ ...item, returnable: 1, choices: [0, 1] })) };
    const complaint = await r.renderPage({ pkg: p, api: fakeApi([]), store, pageType: 'account_order',
      page: { account_order: eligible }, cart: toCart(null), head: '', footer: '' });
    expect(complaint).toMatch(/Rabat · START<\/dt><dd>−9,80\s?zł/);
    expect(complaint).toContain('KRA01M</strong> · ul. Testowa 1');
    expect(complaint).not.toContain('Oceń produkty');
    expect(complaint).not.toContain('name="refundAccount"');
    expect(complaint).toContain('id="account-return" aria-labelledby="return-title"');
    expect(complaint).toContain('data-return-summary');
    expect(complaint).toContain('name="kind" value="COMPLAINT" checked');
    expect(complaint).not.toContain('name="kind" value="WITHDRAWAL"');
    const reviews = [1, 2].map((id) => ({ product_id: String(id), order_number: 1042, name: 'Produkt ' + id, image: id === 1 ? lineImage(img, 'Produkt 1') : null }));
    const pending = await r.renderPage({ pkg: p, api: fakeApi([]), store, pageType: 'account',
      page: { account: { ...account, tab: 'opinie', reviews } }, cart: toCart(null), head: '', footer: '' });
    const invitation = await r.renderPage({ pkg: p, api: fakeApi([]), store, pageType: 'review',
      page: {}, cart: toCart(null), head: '', footer: '' });
    // The invitation template is cloned per product. The account has two separate forms.
    for (const [markup, count] of [[invitation, 1], [pending, 2]] as const) {
      expect(markup.match(/type="radio" name="rating" required/g), p.code).toHaveLength(5 * count);
      expect(markup.match(/class="account-stars"/g), p.code).toHaveLength(count);
    }
    // One product has a photo in both the list and the dialog. The other has no placeholder.
    expect(pending.split('class="shop-review-photo"').length - 1, p.code).toBe(2);
    expect(pending.split('class="shop-review-photo" src="' + img + '"').length - 1, p.code).toBe(2);
    for (const id of [1, 2]) {
      expect(pending).toContain(`data-account-open="review-${id}"`);
      expect(pending).toContain(`id="account-review-${id}" aria-labelledby="review-${id}-title"`);
    }
    if (process.env['SHOT_DIR'] && p.code === 'VELMIRA') {
      const { writeFileSync } = await import('node:fs');
      writeFileSync(join(process.env['SHOT_DIR'], 'acc.html'), html);
      writeFileSync(join(process.env['SHOT_DIR'], 'accord.html'), detail);
    }
    }
  });
});

describe('variant choice', () => {
  it('compares matching size labels and preserves mixed descriptions', () => {
    const first = 'Talia: 70,5 cm, Biodra: 88–92 cm';
    const guide = (second: string) => toProductDetail({
      id: 'p', slug: 'test', name: 'Test', description: null, brand: null, currency: 'PLN',
      options: [{ name: 'Rozmiar', values: ['S', 'M'], type: 'text', measurements: { S: first, M: second } }],
      variants: [], images: [], breadcrumbs: [], seoTitle: null, seoDescription: null,
    }).options[0];
    const table = guide('Talia 74 cm; Biodra 93–97 cm');
    expect(table.measure_columns).toEqual(['Talia', 'Biodra']);
    expect(table.measure_rows[0].cells).toEqual(['70,5 cm', '88–92 cm']);
    const mixed = guide('Krój luźny');
    expect(mixed.measure_columns).toEqual([]);
    expect(mixed.measure_rows.map(row => row.cells)).toEqual([[first], ['Krój luźny']]);
  });

  it('shows sizes as buttons and colours as swatches, with per-variant prices, in every template', async () => {
    const v = (id: string, size: string, color: string, price: number, available = true) => ({ id, title: `${size} / ${color}`, sku: null,
      priceMinor: price, compareAtMinor: price === 3400 ? 5000 : null, lowestPrice30dMinor: price === 3400 ? 3400 : null, available,
      optionValues: { Rozmiar: size, Kolor: color } });
    const product = toProductDetail({ id: 'p1', slug: 'bluza', name: 'Bluza', description: null, brand: null, currency: 'PLN',
      options: [{ name: 'Rozmiar', values: ['45', '46'], type: 'text', measurements: { '45': ' 29 cm ', '46': '  ', '47': '31 cm' } },
        { name: 'Kolor', values: ['Czarny', 'Mięta"x', 'Tęcza'], type: 'color', imageIds: { Czarny: 'back', 'Tęcza': 'deleted' }, colors: { 'Mięta"x': '#A7F3D0', 'Tęcza': 'multi' } }],
      variants: [v('v1', '45', 'Czarny', 3400), v('v2', '46', 'Czarny', 3900), v('v3', '45', 'Mięta"x', 3400, false), v('v4', '46', 'Tęcza', 3900)],
      images: ['front', 'back'].map(id => ({ id, width: 900, height: 900, alt: id, urls: { w400: '/small.jpg', w1200: '/' + id + '.jpg' } })),
      breadcrumbs: [], seoTitle: null, seoDescription: null });
    expect(product.options[1].values.map(value => value.photo)).toEqual([2, null, null]);
    expect(product.options[0].measurements).toEqual([{ value: '45', text: '29 cm' }]);
    expect(product.selected_variant_id).toBe(''); // the customer chooses
    // saved colour, palette by name, nothing for an unknown name (shown as text, no rainbow)
    expect(product.options[1].values.map((x) => x.color)).toEqual(['#1c1c1c', '#a7f3d0', null]);
    expect(swatchFor('Beżowy', 'Odcień')).toBe('#c99a77'); // make-up shade, not the clothing beige
    expect(swatchFor('Beżowy', 'Kolor')).toBe('#d8c5a5');
    expect(product.options[1].values[1].available).toBe(false);
    expect(product.variants[0].options_key).toBe('["45","Czarny"]');
    for (const p of packages.values()) {
      const r = new TemplateRenderer(p, '/_t/x/1');
      const html = await r.renderPage({ pkg: p, api: fakeApi([]), store, pageType: 'product', page: { product, related: [] }, cart: toCart(null), head: '', footer: '' });
      expect(html, p.code).toContain('data-stock="pending" hidden');
      expect(html, p.code).toContain('v3:unavailable:');
      expect(html, p.code).not.toContain('data-shop-dispatch');
      expect(html.match(/data-size-open/g), p.code).toHaveLength(1);
      expect(html, p.code).toContain('data-size-value="45"');
      expect(html, p.code).toContain('data-option-photo="2"');
      expect(html, p.code).toContain('data-shop-variant-omnibus="v2"');
      expect(html, p.code).not.toContain('id="opinie"');
      expect(html, p.code).not.toContain('data-rating-link');
      const flat = { ...product, images: [], image: null, options: [], reviews: { average: 4.5, count: 2, distribution: [], items: [] }, variants: product.variants.map((v) => ({ ...v, options_key: '[]' })) };
      expect(html, p.code).not.toContain('id="shop-section-recent"');
      const calls: string[] = [];
      const fallback = await r.renderPage({ pkg: p, api: fakeApi(calls), viewed: [product.id, 'b'], store, pageType: 'product', page: { product: flat, related: [] }, cart: toCart(null), head: '', footer: '' });
      expect(calls, p.code).toContain('/product-cards?ids=b');
      expect(fallback, p.code).toContain('id="shop-section-recent"');
      expect(fallback, p.code).toContain('href="#opinie" data-rating-link');
      expect(fallback, p.code).toContain('<details id="opinie">');
      expect(fallback, p.code).toContain('type="radio" name="option-0" value="v2"');
      expect(fallback, p.code).not.toMatch(/<select[^>]*name="variant"/);
      expect(html, p.code).toContain('data-shop-variants');
      expect(html, p.code).not.toContain('data-product-dock');
      expect(html, p.code).toContain('data-photo-step=');
      expect(fallback, p.code).not.toContain('data-photo-step=');
      expect(fallback, p.code).not.toContain('data-size-open');
      expect(html, p.code).not.toContain('<select class="field" name="variant"');
      expect(html, p.code).not.toMatch(/<select[^>]*name="variant"/);
      expect(html, p.code).toContain('<span class="shop-option__text">45</span>');
      expect(html, p.code).toContain('style="background: #a7f3d0"');
      expect(html, p.code).toMatch(/value="Mięta(&quot;|&#34;)x"/); // merchant text escaped
      expect(html, p.code).not.toContain('Mięta"x');
      expect(html, p.code).toContain('data-shop-variant-price="v2"');
      expect(html, p.code).toContain('data-shop-omnibus');
      expect(html, p.code).toContain('<input type="hidden" name="variant" value="">');
    }
  });
});

describe('account pages in the template editor', () => {
  afterEach(() => vi.unstubAllGlobals());

  /** Renders `path` through the engine against a stand-in storefront API; nobody is signed in. */
  async function get(path: string, preview: boolean): Promise<{ status: number; location?: string; body: string; apiCalls: string[] }> {
    const { templateEngine } = await import('./routes');
    const express = (await import('express')).default;
    const http = await import('node:http');
    const apiCalls: string[] = [];
    vi.stubGlobal('fetch', async (url: string) => {
      const p = url.replace('http://api/api/v1/storefront', '');
      apiCalls.push(p);
      const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
      if (p === '/store') return json({ ...store, theme: { code: 'VELMIRA', settings: {} }, preview, panelOrigin: preview ? 'https://panel.example' : null });
      if (p.startsWith('/products?')) return json({ items: [card(1), card(2)], page: 0, size: 3, totalItems: 2, totalPages: 1 });
      if (p.startsWith('/account') || p.startsWith('/cart')) return new Response('{}', { status: 401 });
      return new Response('{}', { status: 404 });
    });
    const app = express();
    app.use(templateEngine('http://api').router);
    const server = app.listen(0);
    const port = (server.address() as { port: number }).port;
    try {
      return await new Promise((resolve, reject) => {
        http.get({ port, path, headers: { host: 'sklep.example' } }, (res) => {
          let body = '';
          res.on('data', (c) => (body += c));
          res.on('end', () => resolve({ status: res.statusCode ?? 0, location: res.headers.location, body, apiCalls }));
        }).on('error', reject);
      });
    } finally {
      server.close();
    }
  }

  it('limits search suggestions to catalog requests and omits card internals', async () => {
    const short = await get('/_shop/search?q=x', false);
    expect(short.apiCalls).toEqual([]);
    expect(JSON.parse(short.body)).toEqual([]);
    const result = await get('/_shop/search?q=filtr%20%26%20olej', false);
    expect(result.status).toBe(200);
    expect(result.apiCalls).toContain('/products?q=filtr+%26+olej&page=0&size=5');
    const hits = JSON.parse(result.body);
    expect(hits[0]).toMatchObject({ name: 'Zabawka <1>', url: '/produkt/zabawka-1', image: card(1).imageUrl });
    expect(hits[0]).not.toHaveProperty('id');
  });

  it('keeps account forms in labelled dialogs until the customer opens them', async () => {
    const preview = '&edycja=1&podglad=' + 't'.repeat(20);
    const addresses = await get('/konto?zakladka=adresy' + preview, true);
    expect(addresses.body).toContain('id="account-address" aria-labelledby="address-title"');
    expect(addresses.body).toContain('data-address-preview');
    expect(addresses.body).toContain('name="line2"');
    const settings = await get('/konto?zakladka=ustawienia' + preview, true);
    for (const action of ['profile', 'password', 'delete-account']) {
      expect(settings.body).toContain(`data-account-open="${action}"`);
      expect(settings.body).toContain(`id="account-${action}" aria-labelledby="${action}-title"`);
    }
  });

  it('show labelled sample data made of the store\'s products instead of the sign-in redirect, only in the editor', async () => {
    const account = await get('/konto?edycja=1&podglad=' + 't'.repeat(20), true);
    expect(account.status).toBe(200);
    expect(account.body).toContain('klient@example.com');
    expect(account.body).toContain('1002');
    expect(account.body).toContain('Moje zamówienia');
    expect(account.body).toContain('class="sp-mobile-account"');
    expect(account.body).toContain('href="/konto" aria-current="page"');
    expect(account.body).not.toContain('zakladka=punkty');
    expect(account.apiCalls.some((p) => p.startsWith('/account'))).toBe(false);

    const order = await get('/konto/zamowienia/1002?edycja=1&podglad=' + 't'.repeat(20), true);
    expect(order.status).toBe(200);
    expect(order.body).toContain('Zabawka &lt;1&gt;');
    expect(order.body).toContain('class="sp-order-summary"');

    // A shopper (no editor, or edycja=1 without the merchant's preview) still has to sign in
    for (const [path, preview] of [['/konto', false], ['/konto?edycja=1', false], ['/konto', true]] as const) {
      const r = await get(path, preview);
      expect(r.status).toBe(302);
      expect(r.location).toContain('/konto/logowanie');
    }
  });
});

describe('template preview and the store\'s own address', () => {
  afterEach(() => vi.unstubAllGlobals());

  async function get(host: string, path: string, cookie?: string): Promise<{ status: number; body: string; setCookie: string[]; apiCalls: string[] }> {
    const { templateEngine } = await import('./routes');
    const express = (await import('express')).default;
    const http = await import('node:http');
    const apiCalls: string[] = [];
    vi.stubGlobal('fetch', async (url: string) => {
      const p = url.replace('http://api/api/v1/storefront', '');
      apiCalls.push(p);
      const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
      if (p === '/store' || p.endsWith('/store')) return json({ ...store, theme: { code: 'VELMIRA', settings: {} }, preview: false, panelOrigin: null });
      if (p.includes('/products?')) return json({ items: [card(1)], page: 0, size: 3, totalItems: 1, totalPages: 1 });
      return new Response('{}', { status: 404 });
    });
    const app = express();
    app.use(templateEngine('http://api', { demoHost: 'demo.sklepo.test' }).router);
    const server = app.listen(0);
    const port = (server.address() as { port: number }).port;
    try {
      return await new Promise((resolve, reject) => {
        http.get({ port, path, headers: { host, ...(cookie ? { cookie } : {}) } }, (res) => {
          let body = '';
          res.on('data', (c) => (body += c));
          res.on('end', () => resolve({ status: res.statusCode ?? 0, body, setCookie: res.headers['set-cookie'] ?? [], apiCalls }));
        }).on('error', reject);
      });
    } finally {
      server.close();
    }
  }

  it('never sticks to the store\'s own address, and clears a preview remembered there before', async () => {
    const once = await get('sklep.example', '/?szablon=VELMIRA');
    expect(once.setCookie.join(';')).not.toContain('shopivo_template_demo=VELMIRA');

    const own = await get('sklep.example', '/', 'shopivo_template_demo=VELMIRA');
    expect(own.status).toBe(200);
    expect(own.apiCalls.some((p) => p.startsWith('/demo/'))).toBe(false);
    expect(own.body).not.toContain('Podgląd szablonu ·');
    expect(own.setCookie.join(';')).toMatch(/shopivo_template_demo=;/);
  });

  it('is remembered on the demo address for the following pages', async () => {
    const first = await get('demo.sklepo.test', '/?szablon=VELMIRA');
    expect(first.setCookie.join(';')).toContain('shopivo_template_demo=VELMIRA');
    const next = await get('demo.sklepo.test', '/', 'shopivo_template_demo=VELMIRA');
    expect(next.apiCalls.some((p) => p.startsWith('/demo/'))).toBe(true);
  });
});

describe('cart and favourites panel (cart-drawer)', () => {
  const cart = toCart({ currency: 'PLN', itemCount: 3, subtotalMinor: 15800, checkoutReady: false, discount: null, lines: [
    { variantId: 'v1', productId: 'p1', name: 'Kubek', variantTitle: 'Niebieski', quantity: 2, unitPriceMinor: 4900, lineTotalMinor: 9800, available: true,
      productSlug: 'kubek', imageUrl: null, imageColor: '#d9e4ef' },
    { variantId: 'v2', productId: 'p2', name: 'Talerz', variantTitle: null, quantity: 1, unitPriceMinor: 6000, lineTotalMinor: 6000, available: false,
      productSlug: 'talerz', imageUrl: null, imageColor: null }] } as never);

  it('keeps unchecked lines on the cart page and out of checkout', () => {
    const input = { currency: 'PLN', itemCount: 3, subtotalMinor: 9800, checkoutReady: true,
      excludedVariantIds: ['v2'], lines: [
        { variantId: 'v1', quantity: 2, available: true }, { variantId: 'v2', quantity: 1, available: false },
      ] } as unknown as NonNullable<Parameters<typeof toCart>[0]>;
    const full = toCart(input);
    expect(full.lines.map(line => line.selected)).toEqual([true, false]);
    expect(full.item_count).toBe(3);
    const checkout = toCart(input, 'PLN', true);
    expect(checkout.lines.map(line => line.variant_id)).toEqual(['v1']);
    expect(checkout.item_count).toBe(2);
    expect(checkout.deferred_lines).toBe(1);
    expect(checkout.checkout_ready).toBe(true);
    expect(toCart({ ...input, excludedVariantIds: ['v1', 'v2'] }).checkout_ready).toBe(false);
  });

  it('every template draws the whole panel with lines, quantities, the free-shipping progress and the blocked checkout', async () => {
    for (const p of packages.values()) {
      const r = new TemplateRenderer(p, '/_t/x/1');
      const ctx = { pkg: p, api: fakeApi([]), store: { ...store, freeShippingFromMinor: 20000 }, pageType: 'cart' as const, page: {}, cart, head: '', footer: '' };
      const html = await r.renderDrawer(ctx, 'cart');
      expect(html, p.code).toMatch(/^\s*<div[^>]+data-shop-drawer-root/);
      expect(html, p.code).toContain('id="shop-drawer-title"');
      expect(html, p.code).toContain('data-shop-cart-set="v1" data-quantity="3"');
      expect(html, p.code).toContain('data-shop-cart-set="v2" data-quantity="0"');
      expect(html, p.code).toContain('Niedostępny w tej ilości');
      expect(html, p.code).toMatch(/42(,00)?\s*zł/); // 200 − 158 still missing to free delivery
      expect(html, p.code).not.toContain('href="/zamowienie"'); // an unavailable line blocks the checkout
      const empty = await r.renderDrawer({ ...ctx, cart: toCart(null) }, 'cart');
      expect(empty, p.code).toContain('Twój koszyk jest pusty');
      expect(empty, p.code).not.toMatch(/darmowej dostawy/i);
      if (process.env['DRAWER_DUMP']) (await import('node:fs')).writeFileSync(`${process.env['DRAWER_DUMP']}/${p.code}.html`, html);
    }
  });
});

describe('product reviews and card stars (Sklep i zakupy)', () => {
  it('turns the reviews API into template data with page links', async () => {
    const { toReviews, toProduct } = await import('./store-data');
    const r = toReviews({
      summary: { average: 4.5, count: 12, distribution: [0, 0, 1, 4, 7] },
      reviews: { items: [{ authorName: 'Ewa R.', rating: 5, body: 'Super', createdAt: '2026-12-01T10:00:00Z', reply: null, repliedAt: null }],
        page: 1, size: 10, totalItems: 12, totalPages: 2 },
    }, '/produkt/kubek');
    expect(r.page).toBe(2);
    expect(r.prev_url).toBe('/produkt/kubek#opinie');
    expect(r.next_url).toBeNull();
    expect(r.distribution[0]).toEqual({ stars: 5, count: 7, percent: 58 });
    expect(r.items[0]).toMatchObject({ author: 'Ewa R.', rating: 5, iso: '2026-12-01', date: '1 grudnia 2026' });
    const card = { id: 'x', slug: 'k', name: 'K', brand: null, priceMinor: 100, maxPriceMinor: 100, compareAtMinor: null, lowestPrice30dMinor: null,
      currency: 'PLN', available: true, imageUrl: null, imageAlt: null } as ApiCard;
    expect(toProduct({ ...card, rating: 4.5, reviewCount: 2 }).rating).toEqual({ average: 4.5, count: 2 });
    expect(toProduct(card).rating).toBeNull();
  });
});

describe('visit counting', () => {
  it('reports the page type with the product, the order number or the search, and nothing else about the page', () => {
    expect(visitInfo('index', {})).toEqual({ type: 'index' });
    expect(visitInfo('product', { product: { id: 'p1', name: 'Kubek', price: 100 } })).toEqual({ type: 'product', product: 'p1' });
    expect(visitInfo('order', { order: { number: 1042, total: 9900, items: [] } })).toEqual({ type: 'order', order: 1042 });
    expect(visitInfo('catalog', { catalog: { q: '  kubek ', total: 0 } })).toEqual({ type: 'catalog', term: 'kubek', results: 0 });
    expect(visitInfo('catalog', { catalog: { q: '', total: 12 } })).toEqual({ type: 'catalog' });
  });
});

describe('checkout shipping contract', () => {
  const options = {
    shippingMethods: [
      { id: 'courier', name: 'Kurier', type: 'COURIER', description: null, priceMinor: 1200, freeFromMinor: null, requiresPickupPoint: false },
      { id: 'download', name: 'Pobranie pliku', type: 'DIGITAL', description: null, priceMinor: 0, freeFromMinor: null, requiresPickupPoint: false },
    ],
    paymentMethods: [
      { method: 'BANK_TRANSFER' as const, label: 'Przelew', feeMinor: 0 },
      { method: 'COD' as const, label: 'Pobranie', feeMinor: 500 },
    ],
  };
  const cart = toCart({ currency: 'PLN', itemCount: 1, subtotalMinor: 1000, checkoutReady: true,
    lines: [{ variantId: 'v', productId: 'p', name: 'E-book', variantTitle: '', quantity: 1, unitPriceMinor: 1000, lineTotalMinor: 1000, available: true }] });
  it('only offers delivery for physical/mixed carts, and never COD for digital-only carts', async () => {
    expect(toCart(null, 'EUR').currency).toBe('EUR');
    expect(toCheckout(options, true).shipping_methods.map((m) => m.id)).toEqual(['courier']);
    const digital = toCheckout(options, false);
    expect(digital.shipping_methods).toEqual([]);
    expect(digital.payment_methods.map((p) => p.method)).toEqual(['BANK_TRANSFER']);
    for (const p of packages.values()) {
      const r = new TemplateRenderer(p, '/_t/x/1');
      const render = (checkout: ReturnType<typeof toCheckout>, current = cart) =>
        r.renderPage({ pkg: p, api: fakeApi([]), store, pageType: 'checkout', page: { checkout }, cart: current, head: '', footer: '' });
      const html = await render(digital);
      expect(html, p.code).toContain('data-shop-platform-page="checkout"');
      expect(html, p.code).toContain('data-shop-checkout');
      expect(html, p.code).not.toContain('data-shop-needs-shipping');
      expect(html, p.code).not.toContain('value="COD"');
      const physical = await render(toCheckout(options, true));
      expect(physical, p.code).toContain('data-shop-needs-shipping');
      expect(physical, p.code).toContain('value="courier"');
      const unavailable = await render(toCheckout({ ...options, shippingMethods: [] }, true));
      expect(unavailable, p.code).toContain('Sklep nie ma obecnie dostępnej metody dostawy.');
      expect(unavailable, p.code).toMatch(/<button type="submit"[^>]+disabled/);
      const notReady = await render(digital, { ...cart, checkout_ready: false });
      expect(notReady, p.code).toContain('Nie wszystkie produkty są dostępne.');
      expect(notReady, p.code).not.toContain('data-shop-checkout');
    }
  });

  it('lets the customer pick a delivery country when the store ships abroad, named in the page language', async () => {
    const abroad = { ...options, countries: [{ code: 'PL', name: 'Polska' }, { code: 'DE', name: 'Niemcy' }],
      shippingMethods: [{ ...options.shippingMethods[0], countries: ['PL', 'DE'] },
        { id: 'locker', name: 'Paczkomat', type: 'PICKUP_POINT', description: null, priceMinor: 900, freeFromMinor: null, requiresPickupPoint: true, countries: ['PL'] }] };
    const pl = toCheckout(abroad, true);
    expect(pl.countries.map((c) => [c.code, c.name, c.selected])).toEqual([['PL', 'Polska', true], ['DE', 'Niemcy', false]]);
    expect(pl.shipping_methods.map((m) => m.countries)).toEqual(['PL DE', 'PL']);
    const de = toCheckout(abroad, true, 'de');
    expect(de.country).toBe('DE');
    expect(de.countries[1]).toMatchObject({ code: 'DE', name: 'Deutschland', postal_example: '10115', selected: true });
    // only Poland: no choice to make, the form sends PL
    expect(toCheckout(options, true).countries.map((c) => c.code)).toEqual(['PL']);
    for (const p of packages.values()) {
      const r = new TemplateRenderer(p, '/_t/x/1');
      const render = (checkout: ReturnType<typeof toCheckout>) =>
        r.renderPage({ pkg: p, api: fakeApi([]), store, pageType: 'checkout', page: { checkout }, cart, head: '', footer: '' });
      const html = await render(pl);
      expect(html, p.code).toMatch(/<select name="countryCode"[^>]*data-shop-country/);
      expect(html, p.code).toContain('<option value="DE" data-postal-example="10115">Niemcy</option>');
      expect(html, p.code).toContain('data-countries="PL DE"');
      const single = await render(toCheckout(options, true));
      expect(single, p.code).toContain('<input type="hidden" name="countryCode" value="PL">');
      expect(single, p.code).not.toContain('data-shop-country');
    }
  });
});

describe('Studio — globalny styl sklepu', () => {
  it('zachowuje szablon bez ustawień i obsługuje zerowe zaokrąglenie', () => {
    expect(designCss(undefined)).toBe('');
    expect(designCss({ font: 'serif', radius: 0 })).toContain('Georgia,serif');
    expect(designCss({ radius: 0 })).toContain('border-radius:0px');
  });
  it('odrzuca nieznane wartości z podglądu', () => {
    for (const radius of [-1, 33, 1.5, '4', null]) {
      expect(designCss({ font: '</style>', radius })).toBe('');
    }
  });
});
