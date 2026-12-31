import { richTextHtml, splitHomeSections } from '@shopivo/shared-models';
import { Liquid, type Template } from 'liquidjs';
import { safeLink, settingsOf, type ProductListSetting } from './settings';
import {
  faqLink, prefsOf, ordersPause, dispatchInfo, emptyCategory, isOffUrl, storeMenu, toCategory, toPostCard, toProduct, toProductDetail, type ApiCard, type ApiPostCard, type ApiProduct, type ApiStore, type StoreApi, type TplImage,
} from './store-data';
import { colorVars, DRAWER_SETTING, type PageDoc, type PageType, type SectionDoc, type SettingSchema, type TemplatePackage } from './template-package';
import { isShown, scheduleLabel, toTplDate, toTplPromotionInfo, type ApiPromotionInfo } from './schedule';

/** Stable order also repairs previously saved layouts without mutating their documents. */
export function orderedSections(doc: PageDoc): PageDoc {
  const rank = (id: string) => {
    const type = doc.sections[id]?.type;
    return type === 'footer' ? 2 : type === 'newsletter' ? 1 : 0;
  };
  return { ...doc, order: [...doc.order].sort((a, b) => rank(a) - rank(b)) };
}

const ESCAPE: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const escapeHtml = (s: unknown): string => String(s ?? '').replace(/[&<>"']/g, (c) => ESCAPE[c]);

const money = new Map<string, Intl.NumberFormat>();
/**
 * A template that lists variants in its own `<select name="variant">` as „title — price”: when every variant costs the
 * same, the price says nothing and the engine drops it from the options (and so from buttons a template script builds
 * from them). Different prices stay as the template prints them. The template itself is not changed.
 */
export function withoutSamePrice(html: string, product: unknown): string {
  const p = product as { currency?: string; variants?: { price?: number }[] } | null;
  const prices = new Set((p?.variants ?? []).map((v) => v.price));
  if (prices.size !== 1 || (p?.variants?.length ?? 0) < 2) return html;
  const label = ' — ' + escapeHtml(formatMoney([...prices][0], p?.currency));
  return html.replace(/<select\b[^>]*\bname="variant"[^>]*>[\s\S]*?<\/select>/g, (select) =>
    select.replace(/(<option\b[^>]*>)([^<]*)(<\/option>)/g, (_m, open: string, text: string, close: string) => open + text.split(label).join('') + close));
}

/** Number and currency formats of the store's languages. */
export const NUMBER_LOCALES: Record<string, string> = { pl: 'pl-PL', en: 'en-GB', de: 'de-DE', cs: 'cs-CZ', sk: 'sk-SK', uk: 'uk-UA' };

export function formatMoney(minor: unknown, currency: unknown = 'PLN', language: unknown = 'pl'): string {
  const n = Number(minor);
  if (!Number.isFinite(n)) return '';
  const cur = typeof currency === 'string' && /^[A-Z]{3}$/.test(currency) ? currency : 'PLN';
  // the customer's language writes the amount its way (English: "€24.99", "PLN 24.99"; German: "24,99 €")
  const locale = NUMBER_LOCALES[String(language)] ?? 'pl-PL';
  let f = money.get(locale + cur);
  if (!f) money.set(locale + cur, (f = new Intl.NumberFormat(locale, { style: 'currency', currency: cur })));
  return f.format(n / 100);
}

/** A stored link as an href: legal page placeholders become the store's page (its home page when it has none yet). */
export function resolveLink(v: unknown, legal: { url: string; key: string }[]): string {
  const url = safeLink(v);
  if (!url.startsWith('legal:')) return url;
  return legal.find((l) => l.key === url.slice('legal:'.length))?.url ?? '/';
}

/** Collections of the recommendations API behind each product-list source. */
const COLLECTION: Record<string, string> = {
  bestsellers: 'bestsellery', sale: 'promocje', last_pieces: 'koncowki', top_rated: 'najlepiej-oceniane',
  back_in_stock: 'wracaja', newest: 'nowosci',
};

// Preview documents may arrive before backend validation. Never interpolate arbitrary CSS.
export function designCss(design: unknown): string {
  if (!design || typeof design !== 'object') return '';
  const { font, radius } = design as { font?: unknown; radius?: unknown };
  const family = font === 'serif' ? 'Georgia,serif' : font === 'sans' ? 'Arial,Helvetica,sans-serif'
    : font === 'system' ? 'system-ui,sans-serif' : font === 'mono' ? 'ui-monospace,monospace' : '';
  let css = family ? `body,body :is(h1,h2,h3,h4,h5,h6,p,li,a,label,button,input,textarea,select,summary,[data-shop-section]){font-family:${family}!important}` : '';
  if (typeof radius === 'number' && Number.isInteger(radius) && radius >= 0 && radius <= 32) {
    css += `body :is(button:not([aria-label]),input:not([type=checkbox],[type=radio],[type=range]),select,textarea,.btn,.button,[class*="product-card"],[class*="product-card"] img){border-radius:${radius}px!important}`;
  }
  return css;
}

export interface RenderContext {
  pkg: TemplatePackage;
  api: StoreApi;
  store: ApiStore;
  pageType: PageType;
  /** Page data the main section needs (catalog, product, cart…), already in template shape. */
  page: Record<string, unknown>;
  cart: unknown;
  /** Product ids from the visitor's browser (favourites, cart) for „Dla Ciebie” lists; no personal data. */
  signals?: string[];
  /** Recently viewed product ids, newest first (weaker signals of „Dla Ciebie”). */
  viewed?: string[];
  /** Draft documents from the editor; template defaults otherwise. */
  docs?: { design?: unknown; pages?: Partial<Record<PageType, PageDoc>>; header?: PageDoc; footer?: PageDoc; colors?: Record<string, string> };
  editing?: boolean;
  head: string;
  footer: string;
  /** The customer's language (/en/…), Polish when not set. */
  language?: string;
  /** The language switch: this page in each of the store's languages (empty when the store has one). */
  languages?: { code: string; name: string; url: string; current: boolean }[];
}

interface Section { id: string; type: string; settings: Record<string, unknown>; blocks: Block[]; scheduled?: string; posts?: TplPostCard[];
  /** Kind of recommendation the whole section is („Dla Ciebie”, „Ostatnio oglądane”), for CTR and sales from recommendations. */
  rec?: 'FOR_YOU' | 'RECENT'; }
type TplPostCard = ReturnType<typeof toPostCard>;
/** Resolve footer navigation once per render. Never mutate the saved Studio document. */
function footerLinks(store: ApiStore, settings: Record<string, unknown>, blocks: Block[], home: PageDoc, footer: PageDoc) {
  const legal = new Map<string, string>();
  const keys = new Map<string, string>();
  for (const page of store.footerLinks) {
    if (!page.systemKey || !safeLink(page.path) || !page.title.trim()) continue;
    keys.set('legal:' + page.systemKey, page.path);
    legal.set(page.path, page.title);
  }
  const seen = new Set<string>();
  const active = (doc: PageDoc, type: string) => doc.order.some(id => {
    const section = doc.sections[id];
    return section?.type === type && !section.disabled && isShown(section.schedule);
  });
  const clean = (value: unknown) => {
    const raw = safeLink(value);
    const url = raw.startsWith('legal:') ? keys.get(raw) : raw;
    if (!url || url === '#' || seen.has(url) || emptyCategory(store, url)) return '';
    if (url === '/#newsletter' && !active(home, 'newsletter') && !active(footer, 'newsletter')) return '';
    if (url === '/#drop' && !home.order.some(id => {
      const section = home.sections[id];
      return section?.type === 'countdown' && !section.disabled && section.settings?.['product'] && isShown(section.schedule);
    })) return '';
    seen.add(url);
    return url;
  };
  for (const group of [settings, ...blocks.map(b => b.settings)]) {
    for (const key of ['button_url', 'link_url']) {
      if (group[key]) group[key] = clean(group[key]);
    }
    if (!Array.isArray(group['links'])) continue;
    group['links'] = group['links'].flatMap(link => {
      if (typeof link?.label !== 'string' || !link.label.trim()) return [];
      const url = clean(link.url);
      if (!url) return [];
      if (legal.has(url)) {
        legal.set(url, link.label);
        return [];
      }
      return [{ url, label: link.label }];
    });
  }
  settings['documents'] = [...legal].map(([url, label]) => ({ url, label }));
}

interface Block { id: string; type: string; settings: Record<string, unknown>; }

/**
 * Renders pages of one template package with LiquidJS. Output is escaped by default; only the platform filters marked
 * `raw` (attributes, line breaks) return HTML, and they escape their input themselves.
 */
export class TemplateRenderer {
  private readonly liquid: Liquid;
  private readonly parsed = new Map<string, Template[]>();

  constructor(readonly pkg: TemplatePackage, readonly assetBase: string) {
    this.liquid = new Liquid({
      // Snippets from memory: no file system access while rendering (and no path tricks in {% render %})
      templates: pkg.snippets, extname: '', cache: true, outputEscape: 'escape', strictFilters: true,
      ownPropertyOnly: true, relativeReference: false, jsTruthy: false,
    });
    this.registerFilters();
  }

  private registerFilters(): void {
    const l = this.liquid;
    l.registerFilter('money', function (this: { context: { getSync(path: string[]): unknown } }, v: unknown, currency: unknown) {
      return formatMoney(v, currency, this.context.getSync(['shop', 'language']));
    });
    // Escapes, then turns line breaks into <br> (merchant text in multi-line fields)
    l.registerFilter('lines', { handler: (v: unknown) => escapeHtml(v).replace(/\r?\n/g, '<br/>'), raw: true });
    // Formatted text (product descriptions): the Markdown subset as escaped HTML with allow-listed links
    l.registerFilter('rich', { handler: (v: unknown) => richTextHtml(typeof v === 'string' ? v : ''), raw: true });
    l.registerFilter('link', function (this: { context: { getSync(path: string[]): unknown } }, v: unknown) {
      return resolveLink(v, (this.context.getSync(['shop', 'legal_links']) ?? []) as { url: string; key: string }[]);
    });
    l.registerFilter('asset_url', (file: unknown) => this.assetUrl(String(file)));
    l.registerFilter('image_url', (img: unknown, variant: unknown) => {
      if (!img || typeof img !== 'object') return '';
      const i = img as Record<string, string>;
      return i[String(variant)] ?? i['w1200'] ?? i['w400'] ?? '';
    });
    l.registerFilter('image_srcset', (img: unknown) => {
      if (!img || typeof img !== 'object') return '';
      const i = img as TplImage;
      if (i.asset) return i.srcset ?? (i.width ? `${i.w1200} ${i.width}w` : '');
      return `${i.w400} 400w, ${i.w1200} 1200w`;
    });
    // Editor hooks: attributes only while the merchant edits in the panel's preview, empty for visitors.
    const pkg = this.pkg;
    /** Type of the setting an editor hook points at (text and textarea are edited in place, images open the picker). */
    const settingType = (t: { type?: string; section_type?: string }, id: string): string => {
      const section = pkg.sections.get(t.section_type ?? t.type ?? '');
      const list = t.section_type ? section?.schema.blocks?.find((b) => b.type === t.type)?.settings : section?.schema.settings;
      return list?.find((x) => x.id === id)?.type ?? '';
    };
    l.registerFilter('edit', {
      handler: function (this: { context: { getSync(path: string[]): unknown } }, target: unknown, setting: unknown) {
        if (!this.context.getSync(['editing'])) return '';
        const t = target as { id?: string; type?: string; section_id?: string; section_type?: string } | null;
        if (!t?.id || typeof setting !== 'string' || !/^[a-z0-9_]+$/.test(setting)) return '';
        const path = t.section_id ? `${t.section_id}/${t.id}` : t.id;
        return ` data-shop-edit="${escapeHtml(path)}:${setting}" data-shop-edit-type="${escapeHtml(settingType(t, setting))}"`;
      },
      raw: true,
    });
    // A point the merchant drags on a picture in the editor: {{ block | pin: 'position', 'position_mobile' }}
    l.registerFilter('pin', {
      handler: function (this: { context: { getSync(path: string[]): unknown } }, target: unknown, setting: unknown, mobile: unknown) {
        if (!this.context.getSync(['editing'])) return '';
        const t = target as { id?: string; section_id?: string } | null;
        const ok = (v: unknown) => typeof v === 'string' && /^[a-z0-9_]+$/.test(v);
        if (!t?.id || !ok(setting)) return '';
        const path = t.section_id ? `${t.section_id}/${t.id}` : t.id;
        return ` data-shop-pin="${escapeHtml(path)}" data-shop-pin-setting="${setting}"${ok(mobile) ? ` data-shop-pin-mobile="${mobile}"` : ''}`;
      },
      raw: true,
    });
    l.registerFilter('block_attrs', {
      handler: function (this: { context: { getSync(path: string[]): unknown } }, block: unknown) {
        if (!this.context.getSync(['editing'])) return '';
        const b = block as { id?: string; section_id?: string } | null;
        return b?.id ? ` data-shop-block="${escapeHtml(b.section_id)}/${escapeHtml(b.id)}"` : '';
      },
      raw: true,
    });
  }

  assetUrl(file: string): string {
    return this.pkg.assets.has(file) ? `${this.assetBase}/${file.split('/').map(encodeURIComponent).join('/')}` : '';
  }

  private copyUrl(file: string): string {
    return `${this.assetBase}/${encodeURIComponent(file)}`;
  }

  private template(key: string, source: string): Template[] {
    let t = this.parsed.get(key);
    if (!t) this.parsed.set(key, (t = this.liquid.parse(source, key)));
    return t;
  }

  /** The image a setting points at: a template asset ("asset:file") or an image from the store's library (id). */
  private image(ref: unknown, store: ApiStore): TplImage | null {
    if (typeof ref !== 'string' || !ref) return null;
    if (ref.startsWith('asset:')) {
      const file = ref.slice('asset:'.length);
      if (!this.pkg.assets.has(file)) return null;
      const url = this.assetUrl(file);
      const size = this.pkg.assets.get(file);
      const copies = (this.pkg.variants.get(file) ?? []).map((c) => ({ width: c.width, url: this.copyUrl(c.file) }));
      if (!copies.length || !size) return { w400: url, w1200: url, asset: true, width: size?.width, height: size?.height };
      // A copy as wide as the original replaces it (same picture, much lighter); the original stays the fallback otherwise
      const widths = copies.some((c) => c.width === size.width) ? copies : [...copies, { width: size.width, url }];
      const near = (w: number) => (widths.find((c) => c.width >= w) ?? widths[widths.length - 1]).url;
      return { w400: near(400), w1200: near(1200), asset: true, width: size.width, height: size.height,
        srcset: widths.map((c) => `${c.url} ${c.width}w`).join(', ') };
    }
    const urls = store.themeImages?.[ref];
    return urls ? { w400: urls['w400'], w1200: urls['w1200'] } : null;
  }

  /** Settings with data attached: images, product lists and category lists are resolved here, in parallel. */
  private async resolve(ctx: RenderContext, schemaSettings: SettingSchema[], values: Record<string, unknown>): Promise<void> {
    const jobs: Promise<void>[] = [];
    for (const s of schemaSettings) {
      const v = values[s.id];
      if (s.type === 'url') {
        const url = faqLink(ctx.store, v);
        values[s.id] = isOffUrl(ctx.store, url) ? '' : url;
      } else if (s.type === 'link_list' && Array.isArray(v)) {
        values[s.id] = v.map((l) => (l && typeof l === 'object' ? { ...(l as object), url: faqLink(ctx.store, (l as { url?: unknown }).url) } : l))
          .filter((l) => !isOffUrl(ctx.store, (l as { url?: unknown })?.url));
      }
      else if (s.type === 'image') values[s.id] = this.image(v, ctx.store);
      else if (s.type === 'datetime') values[s.id] = toTplDate(v);
      else if (s.type === 'product') {
        jobs.push((typeof v === 'string' && v ? ctx.api.optional<ApiProduct | null>(`/products/${encodeURIComponent(v)}`, null) : Promise.resolve(null))
          .then((p) => { values[s.id] = p ? toProductDetail(p) : null; }));
      }
      else if (s.type === 'promotion') {
        jobs.push((typeof v === 'string' && v ? ctx.api.optional<ApiPromotionInfo | null>(`/promotions/${encodeURIComponent(v)}`, null) : Promise.resolve(null))
          .then(async (p) => {
            const promo = toTplPromotionInfo(p);
            // Its products (a banner shows up to 8 of them); only while it runs, when they are actually cheaper
            if (promo?.running) {
              const page = await ctx.api.optional<{ items: ApiCard[] }>(`/products?size=8&promocja=${encodeURIComponent(promo.id)}`, { items: [] });
              promo.items = page.items.map(toProduct);
            }
            values[s.id] = promo;
          }));
      }
      else if (s.type === 'product_list') jobs.push(this.products(ctx, v as ProductListSetting).then((r) => { values[s.id] = r; }));
      else if (s.type === 'category_list') {
        const cats = this.categories(ctx.store, v as { mode: string; slugs?: string[] });
        values[s.id] = cats;
        const n = Math.min(24, Math.max(0, Math.round(s.products_per_category ?? 0)));
        if (n) {
          for (const c of cats as Record<string, unknown>[]) {
            jobs.push(this.products(ctx, { source: 'category', category: c['slug'] as string, count: n }).then((r) => { c['items'] = r.items; }));
          }
        }
      }
    }
    await Promise.all(jobs);
  }

  private async products(ctx: RenderContext, list: ProductListSetting) {
    const n = list.count;
    const cat = list.category ? `&kategoria=${encodeURIComponent(list.category)}` : '';
    let cards: ApiCard[];
    if (list.source === 'category') {
      cards = (await ctx.api.optional<{ items: ApiCard[] }>(`/products?size=${n}${cat}`, { items: [] })).items;
    } else if (list.source === 'upcoming') {
      cards = (await ctx.api.optional<{ items: ApiCard[] }>(`/products?size=${n}&premiery=true${cat}`, { items: [] })).items;
    } else if (list.source === 'recently_viewed') {
      // the visitor's own history, without the product of this page; in the editor without any history: the newest
      // products, so the merchant sees how the section looks (customers without history do not see it at all)
      const current = ctx.pageType === 'product' ? (ctx.page['product'] as { id?: string } | undefined)?.id : undefined;
      const ids = (ctx.viewed ?? []).filter((id) => id !== current).slice(0, n);
      cards = ids.length ? await ctx.api.optional<ApiCard[]>('/product-cards?ids=' + ids.map(encodeURIComponent).join(','), [])
        : ctx.editing ? await ctx.api.optional<ApiCard[]>(`/collections/nowosci?limit=${n}`, []) : [];
    } else if (list.source === 'for_you') {
      const ids = (ctx.signals ?? []).slice(0, 30);
      const viewed = (ctx.viewed ?? []).slice(0, 20);
      cards = await ctx.api.optional<ApiCard[]>(`/recommendations/for-you?limit=${n}${ids.length ? '&ids=' + ids.map(encodeURIComponent).join(',') : ''}`
        + (viewed.length ? '&viewed=' + viewed.map(encodeURIComponent).join(',') : ''), []);
    } else {
      cards = await ctx.api.optional<ApiCard[]>(`/collections/${COLLECTION[list.source]}?limit=${n}${cat}`, []);
    }
    const url = list.source === 'sale' ? '/promocje' + (list.category ? '?kategoria=' + encodeURIComponent(list.category) : '')
      : list.source === 'upcoming' ? '/premiery'
      : list.category ? '/kategoria/' + encodeURIComponent(list.category) : '/produkty';
    return { items: cards.map(toProduct), source: list.source, url, count: n };
  }

  private categories(store: ApiStore, v: { mode: string; slugs?: string[] }) {
    const all = store.categories.filter((c) => c.hasProducts !== false).map(toCategory);
    if (v.mode === 'selected' && v.slugs) return v.slugs.map((s) => all.find((c) => c.slug === s)).filter((c) => !!c);
    return all.filter((c) => c.depth === 0);
  }

  private async section(ctx: RenderContext, id: string, doc: SectionDoc): Promise<Section | null> {
    const def = this.pkg.sections.get(doc.type);
    if (!def) return null;
    if (doc.type === 'newsletter' && (ctx.pageType === 'checkout' || ctx.pageType === 'auth') && !ctx.editing) return null;
    // A fixed main view is the page itself. Ignore stale hidden/scheduled flags from older documents.
    const fixed = doc.type.startsWith('main-');
    if (!fixed && doc.disabled) return null;
    const shown = fixed || isShown(doc.schedule);
    if (!shown && !ctx.editing) return null;
    const settings = settingsOf(def.schema.settings, doc.settings);
    const jobs = [this.resolve(ctx, def.schema.settings, settings)];
    const blocks: Block[] = [];
    for (const bid of doc.block_order ?? []) {
      const b = doc.blocks?.[bid];
      const bdef = def.schema.blocks?.find((x) => x.type === b?.type);
      if (!b || !bdef || b.disabled) continue;
      const bs = settingsOf(bdef.settings, b.settings);
      // Blog switched off, no FAQ: a link block pointing at it (menu item, footer link) is not shown
      if (bdef.settings.some((x) => x.type === 'url' && (isOffUrl(ctx.store, bs[x.id]) || (doc.type === 'header' && emptyCategory(ctx.store, bs[x.id]))))) continue;
      jobs.push(this.resolve(ctx, bdef.settings, bs));
      blocks.push({ id: bid, type: b.type, settings: bs });
      if (def.schema.max_blocks && blocks.length >= def.schema.max_blocks) break;
    }
    // A header that does not know the store menu: its link blocks become the store menu (no ids: not editable as blocks)
    const menu = def.schema.store_menu;
    if (menu && settings['menu_source'] === 'store') {
      const bdef = def.schema.blocks!.find((x) => x.type === menu.block)!;
      blocks.splice(0, blocks.length, ...storeMenu(ctx.store).slice(0, def.schema.max_blocks ?? 20).map((m) => ({
        id: '', type: menu.block, settings: { ...settingsOf(bdef.settings, {}), [menu.label]: m.label, [menu.url]: m.url },
      })));
    }
    // Newest blog posts (sections with "blog_posts" in their schema); none while the merchant has the blog off
    let posts: TplPostCard[] | undefined;
    const nPosts = Math.min(12, Math.max(0, Math.round(def.schema.blog_posts ?? 0)));
    if (nPosts) {
      jobs.push(ctx.store.blogEnabled === false ? Promise.resolve() : ctx.api.optional<{ items: ApiPostCard[] }>(`/posts?page=0&size=${nPosts}`, { items: [] })
        .then((r) => { posts = r.items.map(toPostCard); }));
    }
    await Promise.all(jobs);
    if (doc.type === 'footer') {
      footerLinks(ctx.store, settings, blocks, ctx.docs?.pages?.index ?? this.pkg.pages.index, ctx.docs?.footer ?? this.pkg.groups.footer);
    }
    // „Ostatnio oglądane” of a visitor who has not viewed anything yet: no empty section (when all its lists are such)
    const lists = def.schema.settings.filter((s) => s.type === 'product_list').map((s) => settings[s.id] as { source?: string; items?: unknown[] } | undefined);
    if (!ctx.editing && lists.length && lists.every((l) => l?.source === 'recently_viewed' && !l.items?.length)) return null;
    // (as saved: after resolving, `items` holds the products shown; a list with products picked by hand is not a recommendation)
    const saved = def.schema.settings.filter((s) => s.type === 'product_list')
      .map((s) => (doc.settings as Record<string, unknown> | undefined)?.[s.id] as { source?: string; items?: unknown[] } | undefined);
    const recOf = (source: string): 'FOR_YOU' | 'RECENT' | undefined =>
      saved.length && saved.every((l) => l?.source === source && !l.items?.length) ? (source === 'for_you' ? 'FOR_YOU' : 'RECENT') : undefined;
    const rec = ctx.editing ? undefined : recOf('for_you') ?? recOf('recently_viewed');
    return { id, type: doc.type, settings, blocks, ...(rec ? { rec } : {}), ...(nPosts ? { posts: posts ?? [] } : {}), ...(!fixed && doc.schedule && ctx.editing ? { scheduled: (shown ? 'Widoczna ' : 'Teraz ukryta · widoczna ') + scheduleLabel(doc.schedule) } : {}) };
  }

  private globals(ctx: RenderContext): Record<string, unknown> {
    const s = ctx.store;
    const prefs = prefsOf(s);
    const categories = s.categories.filter((c) => c.hasProducts !== false).map(toCategory);
    // Keep the flat list for filters. Link visible nodes in catalogue order, even if a child comes first.
    type Branch = ReturnType<typeof toCategory> & { children: Branch[] };
    const branches: Branch[] = categories.map(category => ({ ...category, children: [] }));
    const byId = new Map(branches.map(branch => [branch.id, branch]));
    for (const branch of branches) {
      const parent = branch.parent_id && byId.get(branch.parent_id);
      if (parent && parent.depth + 1 === branch.depth) parent.children.push(branch);
    }
    return {
      shop: {
        name: s.name, currency: s.currency, hostname: s.hostname, captcha_site_key: s.captchaSiteKey ?? null,
        // Currencies to switch between (Shop.currency.set); one entry = nothing to choose
        currencies: s.currencies ?? [s.currency],
        // The customer's language and this page in each of the store's languages (shop-language-switcher)
        language: ctx.language ?? 'pl',
        languages: ctx.languages ?? [],
        categories: branches.filter((c) => c.depth === 0),
        all_categories: categories,
        menu: storeMenu(s),
        // true when the header menu is the merchant's own (Menu sklepu), false when it falls back to the categories
        menu_custom: (s.menu ?? []).length > 0,
        legal_links: s.footerLinks.filter((l) => l.systemKey).map((l) => ({ title: l.title, url: l.path, key: l.systemKey })),
        // The lowest free-shipping threshold of the active shipping methods (minor units), null when nothing ships free
        free_shipping_from: s.freeShippingFromMinor ?? null,
        // The FAQ page when the merchant has one (switched on, at least one question), otherwise null
        faq_url: s.faq === true ? '/faq' : null,
        // Ustawienia → Sklep i zakupy
        sale_badge: prefs.catalog.saleBadge,
        show_stock_count: prefs.catalog.showStockCount,
        // „Powiadom mnie, gdy wróci” on sold-out products (on unless switched off)
        back_in_stock: prefs.catalog.backInStock !== false,
        min_order: prefs.checkout.minOrderMinor,
        max_quantity: prefs.checkout.maxQuantity,
        phone_field: prefs.checkout.phoneField,
        company_field: prefs.checkout.companyField,
        note_field: prefs.checkout.noteField,
        order_prefix: prefs.checkout.orderPrefix,
        return_days: prefs.aftersale.returnDays,
        reviews_enabled: prefs.aftersale.reviewsEnabled,
        discount_field: prefs.checkout.discountField !== false,
        marketing_consent: prefs.checkout.marketingConsent !== false,
        // customer accounts: 'optional' | 'required' (sign in to order) | 'disabled' (no account links, guest orders only)
        accounts: (prefs.checkout.customerAccounts ?? 'OPTIONAL').toLowerCase(),
        accounts_enabled: prefs.checkout.customerAccounts !== 'DISABLED',
        // a break in taking orders: { message, resumes } or null (the engine shows the bar itself; templates may use it too)
        orders_pause: ordersPause(ctx.store),
        dispatch: dispatchInfo(ctx.store),
        /** 18+ store (Sklep i zakupy): the checkout asks for the customer's statement. */
        age_gate: prefsOf(ctx.store).checkout.ageGate === true,
        /** Liścik do prezentu in the checkout (shop-gift-note snippet). */
        gift_note: prefsOf(ctx.store).checkout.giftNote === true,
        /** The note's price in minor units (0 = free). */
        gift_note_fee: Math.max(0, Number(prefsOf(ctx.store).checkout.giftNoteFeeMinor ?? 0) || 0),
        /** Pakowanie na prezent in the checkout's „To prezent?” box, and its price (0 = free). */
        gift_wrap: prefsOf(ctx.store).checkout.giftWrap === true,
        gift_wrap_fee: Math.max(0, Number(prefsOf(ctx.store).checkout.giftWrapFeeMinor ?? 0) || 0),
      },
      cart: ctx.cart, page_type: ctx.pageType, editing: !!ctx.editing, template: { code: this.pkg.code, version: this.pkg.version },
      ...ctx.page,
    };
  }

  /** Renders the sections of one document; `only` limits it to some section ids (partial updates). */
  async renderDoc(ctx: RenderContext, doc: PageDoc, only?: Set<string>): Promise<Map<string, string>> {
    const ids = doc.order.filter((id) => !only || only.has(id));
    const sections = await Promise.all(ids.map((id) => this.section(ctx, id, doc.sections[id])));
    const globals = this.globals(ctx);
    const out = new Map<string, string>();
    await Promise.all(sections.map(async (sec) => {
      if (!sec) return;
      const def = this.pkg.sections.get(sec.type)!;
      const { rec, ...view } = sec;
      const section = { ...view, blocks: sec.blocks.map((b) => ({ ...b, section_id: sec.id, section_type: sec.type })) };
      const html = await this.liquid.render(this.template('section:' + sec.type, def.source), { section }, { globals });
      const attrs = ctx.editing ? ` data-shop-section-type="${escapeHtml(sec.type)}"${sec.scheduled ? ` data-shop-scheduled="${escapeHtml(sec.scheduled)}"` : ''}` : '';
      // Colours of this section only: the palette's variables redefined for everything inside it
      const colors = colorVars(this.pkg.colors, doc.sections[sec.id]?.colors, this.pkg.shades);
      const bg = colors && doc.sections[sec.id]?.colors?.['page'] ? ' data-shop-bg' : '';
      const recAttr = rec ? ` data-shop-rec="${rec}"` : '';
      out.set(sec.id, `<div id="shop-section-${escapeHtml(sec.id)}" data-shop-section="${escapeHtml(sec.id)}"${attrs}${bg}${recAttr} style="display:contents${colors ? ';' + colors : ''}">${html}</div>`);
    }));
    return out;
  }

  /** Sections in order; while editing, inert markers around them tell the editor where the group starts and ends. */
  private joined(doc: PageDoc, html: Map<string, string>, group: string, editing: boolean): string {
    const body = doc.order.map((id) => html.get(id) ?? '').join('\n');
    return editing ? `<template data-shop-group-start="${group}"></template>${body}<template data-shop-group-end="${group}"></template>` : body;
  }

  /** Documents of the page being rendered: the store's (draft or published) or the template's defaults. */
  private docsOf(ctx: RenderContext): { page: PageDoc; header: PageDoc; footer: PageDoc } {
    return {
      page: orderedSections(ctx.pageType === 'index' && ctx.docs?.pages?.index
        ? splitHomeSections(ctx.docs.pages.index, this.pkg.pages.index)
        : ctx.docs?.pages?.[ctx.pageType] ?? this.pkg.pages[ctx.pageType]),
      header: ctx.docs?.header ?? this.pkg.groups.header,
      footer: orderedSections(ctx.docs?.footer ?? this.pkg.groups.footer),
    };
  }

  /** The store's palette as a style element (after the template's stylesheet), or nothing when no colour was chosen. */
  colorStyle(ctx: RenderContext): string {
    const vars = colorVars(this.pkg.colors, { ...this.pkg.base_colors, ...ctx.docs?.colors }, this.pkg.shades);
    return `<style id="shop-colors">${vars ? `:root{${vars}}` : ''}${designCss(ctx.docs?.design)}</style>`;
  }

  /** Every section of the page, by group (the editor rebuilds the page from it after a change). */
  async renderGroups(ctx: RenderContext): Promise<Record<'page' | 'header' | 'footer', { order: string[]; html: Record<string, string> }> & { colors: string; designCss: string }> {
    const d = this.docsOf(ctx);
    const out = { designCss: designCss(ctx.docs?.design), colors: colorVars(this.pkg.colors, { ...this.pkg.base_colors, ...ctx.docs?.colors }, this.pkg.shades) } as Record<'page' | 'header' | 'footer', { order: string[]; html: Record<string, string> }> & { colors: string; designCss: string };
    await Promise.all((['page', 'header', 'footer'] as const).map(async (g) => {
      const html = await this.renderDoc(ctx, d[g]);
      out[g] = { order: d[g].order.filter((id) => html.has(id)), html: Object.fromEntries(html) };
    }));
    return out;
  }

  async renderPage(ctx: RenderContext): Promise<string> {
    const { page, header, footer } = this.docsOf(ctx);
    const [main, head, foot] = await Promise.all([this.renderDoc(ctx, page), this.renderDoc(ctx, header), this.renderDoc(ctx, footer)]);
    const e = !!ctx.editing;
    const globals = this.globals(ctx);
    const runtimeSource = this.pkg.snippets['platform-runtime'];
    const runtimeMarkup = runtimeSource ? await this.liquid.render(this.template('platform-runtime', runtimeSource), {}, { globals }) : '';
    const scope = {
      content_for_layout: this.joined(page, e ? main : eagerFirstSection(page.order, main), 'page', e), header_group: this.joined(header, head, 'header', e),
      footer_group: this.joined(footer, foot, 'footer', e),
      content_for_header: ctx.head, content_for_footer: runtimeMarkup + ctx.footer,
    };
    // Section output and the head are already escaped HTML: the layout prints them raw.
    const layout = this.pkg.layout.replace(/\{\{\s*(content_for_layout|header_group|footer_group|content_for_header|content_for_footer)\s*\}\}/g, '{{ $1 | raw }}');
    const html = await this.liquid.render(this.template('layout', layout), scope, { globals });
    return ctx.pageType === 'product' ? withoutSamePrice(html, ctx.page['product']) : html;
  }

  /** Cart and favourites open as side panels: the header's „Koszyk i ulubione” setting (engine-added), on unless „Osobna strona”. */
  drawersEnabled(ctx: RenderContext): boolean {
    if (ctx.editing) return false;
    const header = this.docsOf(ctx).header;
    for (const id of header.order) {
      const doc = header.sections[id];
      const def = doc && !doc.disabled ? this.pkg.sections.get(doc.type) : undefined;
      if (def?.schema.settings.some((x) => x.id === DRAWER_SETTING)) return settingsOf(def.schema.settings, doc.settings)[DRAWER_SETTING] !== 'page';
    }
    return false;
  }

  /** The cart / favourites panel: the template's `cart-drawer` section (or the shared one), whole, for the runtime to place. */
  async renderDrawer(ctx: RenderContext, kind: 'cart' | 'favorites'): Promise<string> {
    const def = this.pkg.sections.get('cart-drawer');
    if (!def) throw new Error(`${this.pkg.code}: no cart-drawer section`);
    const section = { id: 'cart-drawer', type: 'cart-drawer', settings: settingsOf(def.schema.settings, {}), blocks: [] };
    return this.liquid.render(this.template('section:cart-drawer', def.source), { section, kind, favorites: ctx.page['favorites'] ?? [] },
      { globals: this.globals(ctx) });
  }

  /** Re-rendered sections of a page (the runtime swaps them in after a cart change, a filter…). */
  async renderSections(ctx: RenderContext, ids: string[]): Promise<Record<string, string>> {
    const d = this.docsOf(ctx);
    const docs = [d.page, d.header, d.footer];
    const want = new Set(ids);
    const out: Record<string, string> = {};
    for (const doc of docs) {
      const html = await this.renderDoc(ctx, doc, want);
      for (const [id, h] of html) out[id] = h;
    }
    return out;
  }
}

/**
 * How many pictures of the first section with pictures load at once even when the template marks them lazy: the first
 * product cards of a list, the main product photo. Lazy loading them delays the largest paint (the browser waits for
 * layout before fetching) — the usual cause of a slow LCP on lists (Core Web Vitals). Later sections stay lazy, so
 * pictures below the fold don't compete with the stylesheets and the hero.
 */
const EAGER_IMAGES = 6;

function eagerFirstSection(order: string[], html: Map<string, string>): Map<string, string> {
  const first = order.find((id) => /<img\b/i.test(html.get(id) ?? ''));
  if (!first) return html;
  const out = new Map(html);
  out.set(first, eagerFirstImages(html.get(first)!, EAGER_IMAGES));
  return out;
}

export function eagerFirstImages(html: string, count: number): string {
  let seen = 0;
  return html.replace(/<img\b[^>]*>/gi, (tag) => {
    // A hidden picture (the next slides of a hero carousel) is not on screen: it stays lazy and does not use up a place,
    // so it does not take bandwidth from the one that is.
    if (/\shidden(?=[\s=/>])/i.test(tag)) return tag;
    if (seen++ >= count) return tag;
    const lazy = /\sloading=(["']?)lazy\1/i;
    if (!lazy.test(tag)) return tag; // the template already loads it at once and sets its own priority
    const eager = tag.replace(lazy, ' loading="eager"');
    // The first picture of the page is usually the LCP element: fetch it before fonts and scripts.
    return seen === 1 && !/\sfetchpriority=/i.test(eager) ? eager.replace(/^<img\b/i, '<img fetchpriority="high"') : eager;
  });
}
