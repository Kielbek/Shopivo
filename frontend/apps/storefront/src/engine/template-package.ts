import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { imageSize } from './image-size';

/**
 * A template package (`templates/<name>/`): the designer's HTML/CSS split into Liquid sections, with a schema per section
 * describing what the merchant may edit. Format: docs/TEMPLATE_FORMAT.md.
 */
export interface SettingSchema {
  id: string;
  type: 'text' | 'textarea' | 'url' | 'image' | 'select' | 'number' | 'checkbox' | 'color' | 'datetime' | 'point' | 'product' | 'product_list' | 'category_list' | 'link_list' | 'promotion';
  label: string;
  default?: unknown;
  info?: string;
  max?: number;
  min?: number;
  options?: { value: string; label: string }[];
  /** category_list: each category also gets its first N products (`items`) — tabs or filters of a catalogue. */
  products_per_category?: number;
}
export interface BlockSchema { type: string; name: string; settings: SettingSchema[]; }
export interface SectionSchema {
  name: string; settings: SettingSchema[]; blocks?: BlockSchema[]; max_blocks?: number; requires?: string;
  /** The section shows the store's newest blog posts: how many (1–12) it gets as `section.posts`. */
  blog_posts?: number;
  /**
   * Set by the engine, not by templates: a header whose links are its own blocks (label + url) and which has no
   * `menu_source` setting gets one, and the engine fills those blocks from the store menu (see `adaptHeaderMenu`).
   */
  store_menu?: { block: string; label: string; url: string };
}
export interface SectionSource { type: string; source: string; schema: SectionSchema; }

export interface SectionDoc {
  type: string;
  disabled?: boolean;
  /** Shown only from–to (Polish local time "YYYY-MM-DDTHH:mm"); either end may be missing. */
  schedule?: { from?: string; to?: string };
  /** Colours of this section only (role id → #rrggbb), over the store's palette. */
  colors?: Record<string, string>;
  settings: Record<string, unknown>;
  blocks?: Record<string, { type: string; disabled?: boolean; settings: Record<string, unknown> }>;
  block_order?: string[];
}
export interface PageDoc { sections: Record<string, SectionDoc>; order: string[]; }

export type PageType = 'index' | 'catalog' | 'product' | 'cart' | 'favorites' | 'not_found' | 'checkout' | 'order' | 'page' | 'blog'
  | 'auth' | 'account' | 'account_order' | 'newsletter' | 'review' | 'faq';
/** Every package provides these pages; layer B sections are owned by the platform. */
export const PAGE_TYPES: PageType[] = ['index', 'catalog', 'product', 'cart', 'favorites', 'not_found', 'checkout', 'order', 'page', 'blog',
  'auth', 'account', 'account_order', 'newsletter', 'review', 'faq'];
/** Pages a package may leave out: they get the shared page section of that type (templates/_shared/sections). */
export const OPTIONAL_PAGES: Partial<Record<PageType, string>> = { faq: 'main-faq' };
/** These fixed pages must never be replaced by a theme-specific implementation. */
export const PLATFORM_SECTIONS: ReadonlySet<string> = new Set(['main-checkout', 'main-order', 'main-account', 'main-account-order']);
const PLATFORM_SNIPPETS: ReadonlySet<string> = new Set(['shop-order-line', 'shop-order-thumbnail', 'shop-order-gift-card', 'shop-account-loyalty', 'shop-gift-note', 'shop-checkout-shipping-options', 'shop-checkout-payment-options', 'shop-brand-logo', 'shop-accepts']);

export interface TemplatePackage {
  code: string;
  name: string;
  version: string;
  description: string;
  dir: string;
  layout: string;
  sections: Map<string, SectionSource>;
  /** Snippet name → source (`{% render 'name' %}`), kept in memory. */
  snippets: Record<string, string>;
  pages: Record<PageType, PageDoc>;
  groups: { header: PageDoc; footer: PageDoc };
  styles: string[];
  scripts: string[];
  /** Asset file → intrinsic size (images only), for width/height attributes. */
  assets: Map<string, { width: number; height: number } | null>;
  /**
   * Smaller copies of an asset picture (`<name>.w<width>.webp`, made by templates/_tools/image-variants.py), narrowest
   * first: listed in srcset so phones load the size they show. Not assets on their own.
   */
  variants: Map<string, { width: number; file: string }[]>;
  /** Types of the sections that come from templates/_shared (offered by every template). */
  shared: Set<string>;
  /** Sections and snippets the template ships itself (not filled in from templates/_shared): the contract check uses it. */
  own: { sections: Set<string>; snippets: Set<string> };
  /** Colour roles (template.json "colors"): each sets --c-<id> and the template's own variables listed in vars. */
  colors: ColorRole[];
  /**
   * The template's own palette (template.json defaults), set by the engine when the stylesheet relies on it: a colour
   * role used without a fallback (`var(--c-primary)`) or a default that differs from the colours the CSS falls back to.
   * The merchant's palette goes on top. Empty for templates whose CSS already looks right without a palette.
   */
  base_colors: Record<string, string>;
  /** Shades of the roles used by the template's CSS (var(--c-<role>-<n>,#original)), recomputed from a chosen colour. */
  shades: ColorShade[];
}

export interface ColorRole { id: string; label: string; default: string; vars: string[]; }
export interface ColorShade { var: string; role: string; toward: 'black' | 'white'; amount: number; }

const HEX = /^#[0-9a-f]{6}$/i;

/**
 * CSS custom properties of chosen colours (role id → #rrggbb): --c-<id> and the role's own variables. Unknown roles and
 * anything but a hex colour are dropped, so a stored value can never break out of the declaration.
 */
export function colorVars(roles: ColorRole[], chosen: Record<string, unknown> | null | undefined, shades: ColorShade[] = []): string {
  if (!chosen) return '';
  const out: string[] = [];
  for (const r of roles) {
    const v = chosen[r.id];
    if (typeof v !== 'string' || !HEX.test(v)) continue;
    const c = v.toLowerCase();
    for (const name of ['--c-' + r.id, ...r.vars]) out.push(`${name}:${c}`);
    // the template's darker/lighter variants of this role follow the new colour
    for (const s of shades) if (s.role === r.id) out.push(`${s.var}:${s.amount >= 100 ? c : `color-mix(in oklab,${c} ${s.amount}%,${s.toward})`}`);
  }
  return out.join(';');
}

function basePalette(colors: { id: string; default?: string; hexes?: string[] }[], css: string): Record<string, string> {
  const roles = colors.filter((c) => /^[a-z][a-z0-9_]{0,30}$/.test(c.id) && HEX.test(c.default ?? ''));
  const bare = roles.some((c) => new RegExp(`var\\(--c-${c.id}\\)`).test(css));
  const differs = roles.some((c) => (c.hexes ?? []).length > 0 && !(c.hexes ?? []).some((h) => h.toLowerCase() === c.default!.toLowerCase()));
  return bare || differs ? Object.fromEntries(roles.map((c) => [c.id, c.default!.toLowerCase()])) : {};
}

/** Sections and snippets every template offers (countdown, campaign banner…), from `templates/_shared/`. */
export interface SharedParts { sections: Map<string, SectionSource>; snippets: Record<string, string>; css: string; }

const SCHEMA = /\{%-?\s*schema\s*-?%\}([\s\S]*?)\{%-?\s*endschema\s*-?%\}/;
const SAFE_NAME = /^[a-z0-9][a-z0-9._-]{0,80}$/i;

/** Where template packages live: $SHOPIVO_TEMPLATES_DIR, or `templates/` next to (or above) the working directory. */
export function templatesDir(): string | null {
  const candidates = [process.env['SHOPIVO_TEMPLATES_DIR'], join(process.cwd(), 'templates'), join(process.cwd(), '..', 'templates')];
  for (const c of candidates) if (c && existsSync(join(c))) return resolve(c);
  return null;
}

function json<T>(file: string): T {
  return JSON.parse(readFileSync(file, 'utf8')) as T;
}

export function loadPackage(dir: string, sharedParts?: SharedParts): TemplatePackage {
  const manifest = json<{
    code: string; name: string; version: string; description?: string; styles?: string[]; scripts?: string[];
    pages: Record<string, string>; groups: { header: string; footer: string };
    colors?: { id: string; label?: string; default?: string; vars?: string[]; hexes?: string[] }[];
    shades?: { var: string; role: string; toward: string; amount: number }[];
  }>(join(dir, 'template.json'));
  if (!/^[A-Z][A-Z0-9_]{1,30}$/.test(manifest.code)) throw new Error(`${dir}: invalid template code`);
  if (!/^\d+\.\d+\.\d+$/.test(manifest.version)) throw new Error(`${dir}: version must be x.y.z`);

  const sections = readSections(join(dir, 'sections'));
  const snippets = readSnippets(join(dir, 'snippets'));
  const own = { sections: new Set(sections.keys()), snippets: new Set(Object.keys(snippets)) };
  if (snippets['product-card'] !== undefined) snippets['product-card'] = withCardBadges(withSoldOutLabel(snippets['product-card']));
  // Shared sections and snippets: a template may restyle one by shipping a file of the same name
  const shared = new Set<string>();
  for (const [type, src] of sharedParts?.sections ?? []) {
    if (PLATFORM_SECTIONS.has(type) || !sections.has(type)) {
      sections.set(type, src);
      if (PLATFORM_SECTIONS.has(type)) own.sections.delete(type);
      if (!type.startsWith('main-') && !LAYOUT_SECTIONS.has(type)) shared.add(type);
    }
  }
  for (const [name, src] of Object.entries(sharedParts?.snippets ?? {})) {
    if (name.startsWith('platform-') || PLATFORM_SNIPPETS.has(name)) {
      snippets[name] = src;
      own.snippets.delete(name);
    } else snippets[name] ??= src;
  }
  if (sharedParts && !sharedParts.snippets['platform-runtime']) throw new Error(`${dir}: platform runtime snippet is missing`);
  if (sharedParts) for (const type of PLATFORM_SECTIONS) {
    if (!sharedParts.sections.has(type)) throw new Error(`${dir}: platform section ${type} is missing`);
  }

  const pages = {} as Record<PageType, PageDoc>;
  for (const type of PAGE_TYPES) {
    const path = manifest.pages[type];
    const fallback = OPTIONAL_PAGES[type];
    if (!path && fallback) {
      pages[type] = checkPage({ sections: { main: { type: fallback, settings: {} } }, order: ['main'] }, sections, `${type}`);
      continue;
    }
    if (!path) throw new Error(`${dir}: page "${type}" is missing`);
    pages[type] = checkPage(json<PageDoc>(join(dir, path)), sections, `${type}`);
  }
  const groups = {
    header: checkPage(json<PageDoc>(join(dir, manifest.groups.header)), sections, 'header'),
    footer: checkPage(json<PageDoc>(join(dir, manifest.groups.footer)), sections, 'footer'),
  };

  const assets = new Map<string, { width: number; height: number } | null>();
  const assetDir = join(dir, 'assets');
  const copies: { stem: string; width: number; file: string }[] = [];
  if (existsSync(assetDir)) {
    for (const file of readdirSync(assetDir)) {
      if (!SAFE_NAME.test(file) || !statSync(join(assetDir, file)).isFile()) continue;
      const copy = /^(.+)\.w(\d{2,4})\.webp$/i.exec(file);
      if (copy) copies.push({ stem: copy[1], width: Number(copy[2]), file });
      else assets.set(file, /\.(png|webp|jpe?g)$/i.test(file) ? imageSize(readFileSync(join(assetDir, file))) : null);
    }
  }
  // Fonts sit in assets/fonts/; listing them lets a layout preload one with asset_url.
  const fontDir = join(assetDir, 'fonts');
  if (existsSync(fontDir)) {
    for (const file of readdirSync(fontDir)) if (SAFE_NAME.test(file) && /\.woff2?$/i.test(file)) assets.set(`fonts/${file}`, null);
  }
  const variants = new Map<string, { width: number; file: string }[]>();
  for (const [file, size] of assets) {
    if (!size) continue;
    const stem = file.replace(/\.[a-z0-9]+$/i, '');
    const own = copies.filter((c) => c.stem === stem && c.width <= size.width).sort((a, b) => a.width - b.width);
    if (own.length) variants.set(file, own.map(({ width, file }) => ({ width, file })));
  }
  for (const s of manifest.scripts ?? []) if (!assets.has(s)) throw new Error(`${dir}: script ${s} not in assets/`);

  return {
    code: manifest.code, name: manifest.name, version: manifest.version, description: manifest.description ?? '', dir,
    layout: readFileSync(join(dir, 'layout', 'theme.liquid'), 'utf8'), sections, snippets, pages, groups,
    styles: manifest.styles ?? [], scripts: manifest.scripts ?? [], assets, variants, shared, own,
    colors: (manifest.colors ?? []).filter((c) => /^[a-z][a-z0-9_]{0,30}$/.test(c.id)).map((c) => ({
      id: c.id, label: c.label ?? c.id, default: c.default ?? '#000000',
      vars: (c.vars ?? []).filter((v) => /^--[a-z][a-z0-9-]{0,40}$/.test(v)),
    })),
    base_colors: basePalette(manifest.colors ?? [], (manifest.styles ?? []).map((f) => SAFE_NAME.test(f) && existsSync(join(dir, f)) ? readFileSync(join(dir, f), 'utf8') : '').join('\n')),
    shades: (manifest.shades ?? []).filter((s) => /^--c-[a-z0-9_][a-z0-9_-]*-\d{1,3}$/.test(s.var) && (s.toward === 'black' || s.toward === 'white')
      && Number.isInteger(s.amount) && s.amount >= 1 && s.amount <= 100).map((s) => ({ var: s.var, role: s.role, toward: s.toward as 'black' | 'white', amount: s.amount })),
  };
}

function readSections(dir: string): Map<string, SectionSource> {
  const sections = new Map<string, SectionSource>();
  if (!existsSync(dir)) return sections;
  for (const file of readdirSync(dir)) {
    if (!file.endsWith('.liquid')) continue;
    const raw = readFileSync(join(dir, file), 'utf8');
    const m = SCHEMA.exec(raw);
    if (!m) throw new Error(`${file}: missing {% schema %}`);
    const schema = JSON.parse(m[1]) as SectionSchema;
    if (file === 'header.liquid') {
      adaptHeaderMenu(schema);
      adaptHeaderDrawers(schema);
    }
    sections.set(file.slice(0, -'.liquid'.length), { type: file.slice(0, -'.liquid'.length), source: raw.replace(SCHEMA, ''), schema });
  }
  return sections;
}

/**
 * A template's header may list its menu as its own link blocks and know nothing of the store menu (Strony i blog → Menu
 * sklepu). The template stays as it is: by default its own links are shown; the engine only adds a „Pozycje menu” setting
 * and, when the merchant picks „Menu sklepu z panelu”, renders the store menu (or top categories) through the same blocks.
 */
export function adaptHeaderMenu(schema: SectionSchema): void {
  if (schema.settings.some((s) => s.id === 'menu_source')) return;
  for (const b of schema.blocks ?? []) {
    const url = b.settings.find((s) => s.type === 'url');
    const label = b.settings.find((s) => s.type === 'text');
    if (!url || !label) continue;
    schema.store_menu = { block: b.type, label: label.id, url: url.id };
    // default: the template's own links, exactly as delivered; the store menu only when the merchant picks it
    schema.settings = [{ id: 'menu_source', type: 'select', label: 'Pozycje menu', default: 'links',
      options: [{ value: 'links', label: 'Linki szablonu (poniżej)' }, { value: 'store', label: 'Menu sklepu z panelu' }],
      info: 'Menu sklepu ustawiasz w panelu: Strony i blog → Menu sklepu (bez niego: główne kategorie).' },
      ...schema.settings];
    return;
  }
}

/** Header setting added by the engine: cart and favourites open as panels sliding in from the side (or as their pages). */
export const DRAWER_SETTING = 'cart_drawer';

/**
 * Sections that are part of the layout, not of a page: the engine renders them itself (the cart panel at /_shop/drawer).
 * They never go into page documents and the editor does not offer them (the backend skips them the same way).
 */
export const LAYOUT_SECTIONS: ReadonlySet<string> = new Set(['cart-drawer']);

/**
 * Cart and favourites in a panel sliding in from the side (mini-cart): the engine's own feature, for every template. The
 * header's links to /koszyk and /ulubione open it; the panel is the template's `cart-drawer` section (or the shared one; its
 * own). The header gets a „Koszyk i ulubione” setting; „Osobna strona” keeps the links as plain links.
 */
export function adaptHeaderDrawers(schema: SectionSchema): void {
  if (schema.settings.some((s) => s.id === DRAWER_SETTING)) return;
  schema.settings = [...schema.settings, { id: DRAWER_SETTING, type: 'select', label: 'Koszyk i ulubione', default: 'drawer',
    options: [{ value: 'drawer', label: 'Panel wysuwany z boku' }, { value: 'page', label: 'Osobna strona' }],
    info: 'Panel otwiera się po kliknięciu koszyka lub ulubionych w nagłówku i po dodaniu produktu do koszyka.' }];
}

/**
 * Sold out products (`product.sold_out`) are marked on cards. A card that marks unavailable products itself (its own
 * „SOLD OUT”, „Chwilowo niedostępny”…) stays as designed; any other card gets the shared „Wyprzedane” label from the
 * engine, right inside its root element. The template file is not changed.
 */
export function withSoldOutLabel(card: string): string {
  if (/product\.sold_out|unless\s+product\.available|product\.available\s*==\s*false|not\s+product\.available/.test(card)) return card;
  const label = "{% render 'shop-sold-out', product: product %}";
  const root = /^((?:\s|\{%-?\s*comment\s*-?%\}[\s\S]*?\{%-?\s*endcomment\s*-?%\})*<[a-z][a-z0-9]*\b[^>]*>)/i.exec(card);
  return root ? root[1] + label + card.slice(root[1].length) : label + card;
}

/**
 * The store's card labels (Sklep i zakupy → Katalog: „Nowość”, promocja, „Ostatnie sztuki”) go into every product card,
 * right inside its root. A card with its own sale tag keeps it (in the store's style via shop-sale-label); the shared
 * labels then leave the sale out and start below that tag.
 */
export function withCardBadges(card: string): string {
  if (card.includes("'shop-card-badges'")) return card;
  const own = /product\.discount|'shop-sale-label'/.test(card);
  const label = own ? "{% render 'shop-card-badges', product: product, sale: false, shift: true %}" : "{% render 'shop-card-badges', product: product, sale: true %}";
  const root = /^((?:\s|\{%-?\s*comment\s*-?%\}[\s\S]*?\{%-?\s*endcomment\s*-?%\})*<[a-z][a-z0-9]*\b[^>]*>)/i.exec(card);
  return root ? root[1] + label + card.slice(root[1].length) : label + card;
}

function readSnippets(dir: string): Record<string, string> {
  const snippets: Record<string, string> = {};
  if (!existsSync(dir)) return snippets;
  for (const file of readdirSync(dir)) {
    if (file.endsWith('.liquid')) snippets[file.slice(0, -'.liquid'.length)] = readFileSync(join(dir, file), 'utf8');
  }
  return snippets;
}

/** The shared parts (templates/_shared), or empty ones when the folder is missing. */
export function loadShared(root: string | null = templatesDir()): SharedParts {
  const dir = root ? join(root, '_shared') : '';
  if (!dir || !existsSync(dir)) return { sections: new Map(), snippets: {}, css: '' };
  return { sections: readSections(join(dir, 'sections')), snippets: readSnippets(join(dir, 'snippets')),
    css: existsSync(join(dir, 'shared.css')) ? readFileSync(join(dir, 'shared.css'), 'utf8') : '' };
}

function checkPage(doc: PageDoc, sections: Map<string, SectionSource>, where: string): PageDoc {
  for (const id of doc.order) {
    const s = doc.sections[id];
    if (!s) throw new Error(`${where}: section "${id}" listed in order but not defined`);
    if (!sections.has(s.type)) throw new Error(`${where}: unknown section type "${s.type}"`);
  }
  return doc;
}

/** All packages in the templates directory, by code. A broken package is reported and skipped. */
export function loadAll(root: string | null = templatesDir()): Map<string, TemplatePackage> {
  const out = new Map<string, TemplatePackage>();
  if (!root) return out;
  const shared = loadShared(root);
  for (const name of readdirSync(root)) {
    const dir = join(root, name);
    if (!statSync(dir).isDirectory() || !existsSync(join(dir, 'template.json'))) continue;
    try {
      const p = loadPackage(dir, shared);
      out.set(p.code, p);
    } catch (e) {
      console.error(`Template ${name} skipped:`, (e as Error).message);
    }
  }
  return out;
}
