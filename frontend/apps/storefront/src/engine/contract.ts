import type { TemplatePackage } from './template-package';

/**
 * The template contract (silnik v3, docs/TEMPLATE_ARCHITECTURE.md): every part of the storefront a template must draw
 * itself, and what it gets from the engine to do so. One list feeds the contract check (tests, `npm run template:check`)
 * and docs/TEMPLATE_CONTRACT.md, so a new feature starts by adding its part here and the check shows at once which
 * templates still lack their own version.
 *
 * Layers: A = the storefront, wholly the template's; B = buying (checkout, order, customer account), one platform screen
 * in the store's colours; C = platform overlays required by law (cookie consent), styled with the template's tokens.
 */
export type Layer = 'A' | 'B' | 'C';
/** Where a part comes from when the template does not ship its own file. */
export type Fallback = 'shared' | 'engine' | 'none';

export interface ContractPart {
  id: string;
  /** Polish name, as in the report. */
  name: string;
  layer: Layer;
  /** Alternative template files of the part, unless allFiles is set. */
  files: string[];
  /** The fixed platform source is required instead of a theme override. */
  platform?: boolean;
  /** Every listed file is required for a multi-piece feature (not merely one). */
  allFiles?: boolean;
  /** Older files that carry part of the look while the engine still draws the rest (reported as „częściowo”). */
  legacy?: string[];
  fallback: Fallback;
  /** From this stage of docs/TEMPLATE_ARCHITECTURE.md §5 every template must have its own version (the check fails). */
  requiredFrom: number;
  /** Liquid data available to the part. */
  data: string[];
  /** data-shop-* attributes and runtime actions the part uses. */
  actions: string[];
  /** States the template must design. */
  states: string[];
  /** What a part looks like when it is missing, for the report. */
  note?: string;
  /** Attributes / ids the template's own file must contain for the runtime to work with it (missing ones: „częściowo”). */
  markup?: string[];
}

/** The stage the platform is at: parts with `requiredFrom` up to this one are required now. */
export const CONTRACT_STAGE = 4;
export const REQUIRED_TEMPLATE_CODES = ['AUTOMOTO', 'BABEL', 'BAWILOO', 'DISTRICTSTUDIO', 'FALA', 'LULLORA', 'LUNEA', 'MAISON', 'NORDIVO', 'RYTM', 'VELMIRA', 'VERRA', 'VOLTO'] as const;

const snippet = (n: string) => `snippets/${n}.liquid`;
const section = (n: string) => `sections/${n}.liquid`;

export const CONTRACT: ContractPart[] = [
  // ------------------------------------------------------------------ the template's own building blocks (required)
  { id: 'product-card', name: 'Karta produktu', layer: 'A', files: [snippet('product-card')], fallback: 'none', requiredFrom: 1,
    data: ['product (name, url, price, compare_at, images, sold_out, release)'], actions: ['data-shop-add (szybkie dodanie) lub link do produktu', 'data-shop-fav'],
    states: ['zwykła', 'promocja', 'wyprzedane', 'premiera'] },
  { id: 'product-grid', name: 'Siatka produktów', layer: 'A', files: [snippet('product-grid')], fallback: 'none', requiredFrom: 1,
    data: ['products'], actions: [], states: ['z produktami', 'pusta'] },
  { id: 'omnibus', name: 'Najniższa cena z 30 dni (Omnibus)', layer: 'A', files: [snippet('omnibus')], fallback: 'none', requiredFrom: 1,
    data: ['product.lowest_30d'], actions: ['data-shop-omnibus'], states: ['przy promocji'] },
  { id: 'empty', name: 'Pusty stan', layer: 'A', files: [snippet('empty')], fallback: 'none', requiredFrom: 1,
    data: ['title', 'text', 'link'], actions: [], states: ['koszyk', 'ulubione', 'wyniki', 'zamówienia'] },
  { id: 'page-title', name: 'Tytuł strony', layer: 'A', files: [snippet('page-title')], fallback: 'none', requiredFrom: 1,
    data: ['text'], actions: [], states: [] },
  { id: 'rich-text', name: 'Treść stron i wpisów', layer: 'A', files: [snippet('rich-text')], fallback: 'none', requiredFrom: 1,
    data: ['blocks (nagłówki, akapity, listy, cytaty, zdjęcia, produkty)'], actions: [], states: [] },
  { id: 'rich-inline', name: 'Tekst z wyróżnieniami', layer: 'A', files: [snippet('rich-inline')], fallback: 'none', requiredFrom: 1,
    data: ['parts'], actions: [], states: [] },
  { id: 'contact-form', name: 'Formularz kontaktowy', layer: 'A', files: [snippet('contact-form')], fallback: 'none', requiredFrom: 1,
    data: ['shop.captcha_site_key'], actions: ['data-shop-form="contact"', 'data-shop-captcha', 'data-shop-error', 'data-shop-done'],
    states: ['pusty', 'błędy pól', 'wysyłanie', 'wysłano'] },
  { id: 'button-class', name: 'Klasy przycisku', layer: 'A', files: [snippet('shop-button-class')], fallback: 'shared', requiredFrom: 1,
    data: [], actions: [], states: [], note: 'wspólne części użyją ogólnego przycisku' },
  { id: 'field-class', name: 'Klasy pola formularza', layer: 'A', files: [snippet('shop-field-class')], fallback: 'shared', requiredFrom: 1,
    data: [], actions: [], states: [], note: 'wspólne części użyją ogólnego pola' },
  { id: 'toast', name: 'Komunikat (toast)', layer: 'A', files: ['layout/theme.liquid#data-shop-toast'], fallback: 'none', requiredFrom: 1,
    data: [], actions: ['data-shop-toast', 'Shop.toast(text)', 'zdarzenie shop:toast'], states: ['widoczny', 'ukryty'],
    note: 'komunikaty (np. „Dodano do koszyka”) nie pojawią się' },

  // ------------------------------------------------------------------ parts that still use the engine's or the shared look
  { id: 'cart-drawer', name: 'Panel koszyka i ulubionych', layer: 'A', files: [section('cart-drawer')], fallback: 'shared', requiredFrom: 2,
    data: ['kind (cart | favorites)', 'cart (lines, item_count, subtotal, total, discount, checkout_ready)', 'favorites (karty produktów)', 'shop.free_shipping_from'],
    actions: ['data-shop-drawer-root', 'data-shop-drawer', 'data-shop-drawer-close', 'data-shop-cart-set', 'data-shop-fav', 'data-shop-add', 'Shop.drawer.open/close', 'shop:drawer:open', 'shop:drawer:close'],
    states: ['zamknięty', 'otwarty (html.shop-drawer-open)', 'odświeżanie (data-busy na korzeniu)', 'pusty koszyk', 'puste ulubione', 'z produktami', 'produkt niedostępny', 'próg darmowej dostawy', 'telefon'],
    markup: ['data-shop-drawer-root', 'data-shop-drawer ', 'data-shop-drawer-close', 'id="shop-drawer-title"'],
    note: 'cały panel, z tłem i animacją, rysuje sekcja; silnik wstawia ją do strony, otwiera, zamyka i odświeża' },
  { id: 'faq', name: 'FAQ', layer: 'A', files: [section('main-faq')], fallback: 'shared', requiredFrom: 3,
    data: ['faq (title, intro, count, topics[title, questions])'], actions: ['data-shop-faq-search', 'data-shop-faq-topic', 'data-shop-faq-expand', 'data-shop-faq-reset'],
    states: ['lista', 'wyszukiwanie', 'brak wyników', 'telefon'] },
  { id: 'contact-page', name: 'Strona kontaktu', layer: 'A', files: [snippet('shop-contact-page')], fallback: 'shared', requiredFrom: 3,
    data: ['contact (title, intro, channels, hours, response_time, address)', 'entry'], actions: [], states: ['z formularzem', 'bez formularza'] },
  { id: 'promo-note', name: 'Notka promocji', layer: 'A', files: [snippet('shop-promo-note')], fallback: 'shared', requiredFrom: 3,
    data: ['product.promotion'], actions: ['data-shop-countdown'], states: ['trwa', 'kończy się'] },
  { id: 'discount-code', name: 'Kod rabatowy i karta podarunkowa w kasie', layer: 'B', platform: true, files: [snippet('platform-discount-code'), snippet('platform-discount-row')], allFiles: true, fallback: 'none', requiredFrom: 3,
    data: ['cart.discount', 'cart.gift_card (last4, balance, active, problem)', 'cart.gift_cards'],
    actions: ['data-shop-discount-input', 'data-shop-discount-apply', 'data-shop-discount-remove', 'data-shop-gift-card-remove', 'data-shop-gift-card', 'data-shop-total="gift_card"'],
    states: ['pusty', 'zastosowany', 'błędny kod', 'karta częściowo', 'karta pokrywa całość'],
    note: 'jedno pole na kod rabatowy i kartę podarunkową; gdy karta pokrywa całość, skrypt sklepu chowa wybór płatności' },
  { id: 'order-gift-card', name: 'Karta podarunkowa w podsumowaniu zamówienia', layer: 'B', platform: true,
    files: [snippet('shop-order-gift-card'), 'sections/main-order.liquid#shop-order-gift-card', 'sections/main-account-order.liquid#shop-order-gift-card'],
    fallback: 'none', requiredFrom: 3, data: ['order.gift_card', 'order.amount_due'], actions: [], states: ['bez karty', 'karta i dopłata', 'opłacone kartą'],
    note: 'pod wierszem „Razem”; kwota przelewu i przycisk „Zapłać” używają order.amount_due' },
  { id: 'sold-out', name: 'Oznaczenie „wyprzedane”', layer: 'A', files: [snippet('shop-sold-out'), 'snippets/product-card.liquid#product.sold_out'], fallback: 'shared', requiredFrom: 3,
    data: ['product.sold_out'], actions: ['data-shop-sold-out'], states: [] },
  { id: 'card-badges', name: 'Etykiety na karcie (nowość, promocja, ostatnie sztuki)', layer: 'A', files: [snippet('shop-card-badges'), 'snippets/product-card.liquid#shop-card-badges'], fallback: 'shared', requiredFrom: 3,
    data: ['product.is_new', 'product.stock_left', 'product.on_sale', 'shop.sale_badge', 'shop.show_stock_count'], actions: [], states: ['nowość', 'promocja (procent, kwota, tekst, brak)', 'ostatnie sztuki'],
    note: 'ustawienia z panelu: Sklep i zakupy → Katalog' },
  { id: 'card-rating', name: 'Gwiazdki z ocen na karcie produktu', layer: 'A', files: [snippet('shop-card-rating'), 'snippets/product-card.liquid#shop-card-rating'], fallback: 'shared', requiredFrom: 3,
    data: ['product.rating (average, count)'], actions: [], states: ['brak opinii', 'ze średnią i liczbą opinii'],
    note: 'ustawienie z panelu: Sklep i zakupy → Katalog („Oceny na kartach”)' },
  { id: 'product-reviews', name: 'Opinie na stronie produktu', layer: 'A', files: [snippet('shop-product-reviews'), 'sections/main-product.liquid#shop-product-reviews'], fallback: 'shared', requiredFrom: 3,
    data: ['product.reviews (average, count, distribution, items, page, pages, prev_url, next_url)'], actions: [],
    states: ['opinie wyłączone', 'brak opinii', 'lista z podsumowaniem', 'kolejne strony (?opinie=N)'],
    note: 'kolejność opinii i opóźnienie zaproszeń: Sklep i zakupy → Zwroty i opinie' },
  { id: 'variant-picker', name: 'Wybór wariantu', layer: 'A', files: [snippet('shop-variant-picker')], fallback: 'shared', requiredFrom: 3,
    data: ['product.options', 'product.variants', 'product.selected_variant_id'], actions: ['data-shop-variants', 'data-shop-option', 'data-shop-variant', 'select[name="variant"]', 'data-shop-variant-price', 'data-shop-variant-omnibus'],
    states: ['nic nie wybrano', 'wybrano', 'brak kombinacji', 'niedostępny'] },
  { id: 'stock-note', name: 'Ostatnie sztuki na stronie produktu', layer: 'A', files: [snippet('shop-stock-note'), 'sections/main-product.liquid#shop-stock-note'], fallback: 'shared', requiredFrom: 3,
    data: ['product.variants (low_stock, stock_left)', 'product.selected_variant_id'], actions: ['data-shop-stock-note'], states: ['ukryta', 'ostatnie sztuki', 'z liczbą sztuk'],
    note: 'wewnątrz formularza dodawania do koszyka; skrypt sklepu śledzi pole variant' },
  { id: 'notify-me', name: 'Powiadom mnie, gdy wróci', layer: 'A', files: [snippet('shop-notify-me'), 'sections/main-product.liquid#shop-notify-me'], fallback: 'shared', requiredFrom: 3,
    data: ['product.variants (available, selected)', 'product.release', 'shop.back_in_stock', 'shop.captcha_site_key'],
    actions: ['data-shop-form="notify"', 'data-shop-captcha', 'data-shop-error', 'data-shop-done', 'data-shop-done-email'],
    states: ['ukryty (wszystko dostępne lub premiera)', 'produkt wyprzedany', 'część wariantów wyprzedana (zwinięty)', 'zapisano'],
    note: 'za formularzem dodawania do koszyka, nie w nim; ustawienie z panelu: Sklep i zakupy → Katalog' },
  { id: 'account-loyalty', name: 'Punkty programu lojalnościowego w koncie klienta', layer: 'B', platform: true,
    files: [snippet('shop-account-loyalty'), "sections/main-account.liquid#shop-account-loyalty"], fallback: 'none', requiredFrom: 3,
    data: ['account.loyalty (balance, pending, options, codes, history, points_per_zloty, points_per_reward, reward, pending_days, missing)'],
    actions: ['data-shop-form="loyalty-redeem"'], states: ['zakładka ukryta (program wyłączony)', 'za mało punktów', 'wymiana na kod', 'kody i historia'],
    note: 'zakładka „Punkty” (?zakladka=punkty) w main-account; ustawienia w panelu: Promocje → Program lojalnościowy' },
  { id: 'bundle-items', name: 'Skład zestawu na stronie produktu', layer: 'A', files: [snippet('shop-bundle-items'), 'sections/main-product.liquid#shop-bundle-items'], fallback: 'shared', requiredFrom: 3,
    data: ['product.bundle (quantity, name, variant, url)'], actions: [], states: ['ukryty (zwykły produkt)', 'lista składników'],
    note: 'za formularzem dodawania do koszyka; skład ustawia się w panelu: produkt → Zestaw' },
  { id: 'release', name: 'Premiera (odliczanie i zamknięta sprzedaż)', layer: 'A',
    files: [snippet('shop-release-badge'), snippet('shop-release-open'), snippet('shop-release-close')], allFiles: true, fallback: 'shared', requiredFrom: 3,
    data: ['product.release'], actions: ['data-shop-countdown'], states: ['przed premierą', 'w sprzedaży', 'zakończona'] },
  { id: 'blog', name: 'Blog: lista, karta wpisu, artykuł', layer: 'A',
    files: [snippet('shop-blog-list'), snippet('shop-post-card'), snippet('shop-article'), snippet('shop-blog-filters')], allFiles: true, fallback: 'shared', requiredFrom: 3,
    data: ['blog.posts', 'blog.categories', 'entry (artykuł)', 'post (argument karty)'], actions: [], states: ['lista', 'kategoria', 'pusty', 'artykuł'] },
  { id: 'catalog-filters', name: 'Filtry listy produktów (cena, marka, dostępność)', layer: 'A', files: [snippet('shop-catalog-filters'), 'sections/main-catalog.liquid#shop-catalog-filters'], fallback: 'shared', requiredFrom: 3,
    data: ['catalog.filters (price_from, price_to, brand, available, active, clear_url)', 'catalog.brands'],
    actions: ['data-shop-filter', 'data-shop-filter-count', 'data-shop-filter-clear'], states: ['zwinięte', 'rozwinięte z aktywnymi filtrami', 'bez marek'] },
  { id: 'google-button', name: 'Przycisk „Zaloguj przez Google”', layer: 'A', files: [snippet('shop-google-button')], fallback: 'shared', requiredFrom: 3,
    data: ['auth.google'], actions: [], states: [] },

  // ------------------------------------------------------------------ platform layers (moved out of templates in stages 4–5)
  { id: 'checkout', name: 'Checkout, potwierdzenie zamówienia, konto klienta', layer: 'B',
    files: [section('main-checkout'), section('main-order'), section('main-account'), section('main-account-order')], allFiles: true, platform: true, fallback: 'none', requiredFrom: 4,
    data: ['template.json → brand (logo, kolory, fonty, zaokrąglenia)', 'checkout.requires_shipping', 'checkout.shipping_methods', 'checkout.payment_methods', 'cart.checkout_ready'], actions: ['data-shop-checkout'], states: ['koszyk fizyczny/mieszany', 'koszyk cyfrowy', 'brak dostępnej metody', 'niedostępny produkt'],
    note: 'własność platformy; cztery wspólne sekcje używają tokenów sklepu i tego samego runtime' },
  { id: 'phone-pickup', name: 'Telefon z krajem, punkty odbioru', layer: 'B', files: [section('main-checkout') + '#type="tel"', snippet('shop-checkout-shipping-options') + '#data-shop-pickup'], allFiles: true, platform: true, fallback: 'none', requiredFrom: 4,
    data: [], actions: ['data-shop-pickup', 'type="tel"'], states: ['adres, telefon, punkt odbioru'], note: 'wspólny checkout; interakcje obsługuje runtime' },
  { id: 'consent', name: 'Baner zgody na cookies', layer: 'C', files: [snippet('consent')], fallback: 'engine', requiredFrom: 99,
    data: ['tokeny szablonu (--c-page, --c-text, --c-muted, --c-line, --c-primary, --c-surface)'],
    actions: ['Shop.consent.open()', 'Shop.consent.get()', 'data-shop-cookie-settings', 'klasy .shop-consent__*'],
    states: ['pierwsza wizyta', 'ustawienia (przełączniki)', 'przycisk „Cookies” po wyborze', 'telefon'],
    note: 'treść i zachowanie wspólne (RODO), znaczniki daje silnik; wygląd: shared.css z tokenów + reguły .shop-consent w styles.css szablonu' },
];

export type PartStatus = 'own' | 'platform' | 'partial' | 'shared' | 'engine' | 'missing';
export interface PartResult { part: ContractPart; status: PartStatus; file: string | null; required: boolean; ok: boolean; lacks?: string[] }
export interface ContractReport { code: string; name: string; results: PartResult[]; missing: PartResult[]; }

/** The template's own source of a contract file (`sections/x.liquid`, `snippets/x.liquid`, the layout), or undefined. */
function ownSource(pkg: TemplatePackage, path: string): string | undefined {
  if (path === 'layout/theme.liquid') return pkg.layout;
  if (path.startsWith('snippets/')) {
    const name = path.slice('snippets/'.length, -'.liquid'.length);
    return pkg.own.snippets.has(name) ? pkg.snippets[name] : undefined;
  }
  if (path.startsWith('sections/')) {
    const name = path.slice('sections/'.length, -'.liquid'.length);
    return pkg.own.sections.has(name) ? pkg.sections.get(name)?.source : undefined;
  }
  return undefined;
}

/** Whether the template itself ships `file` (`dir/file` or `dir/file#marker`: the file must also contain the marker). */
function ships(pkg: TemplatePackage, file: string): boolean {
  const [path, marker] = file.split('#');
  const source = ownSource(pkg, path);
  if (source === undefined) return false;
  return !marker || source.includes(marker);
}

export function checkPart(pkg: TemplatePackage, part: ContractPart, stage = CONTRACT_STAGE): PartResult {
  const required = part.requiredFrom <= stage;
  if (part.platform) {
    // Shared layer B is not an optional visual fallback. A locally-owned copy cannot satisfy this contract.
    const exists = (file: string): boolean => {
      const [path, marker] = file.split('#');
      const name = path.slice(path.indexOf('/') + 1, -'.liquid'.length);
      const source = path.startsWith('sections/') && !pkg.own.sections.has(name) ? pkg.sections.get(name)?.source
        : path.startsWith('snippets/') && !pkg.own.snippets.has(name) ? pkg.snippets[name] : undefined;
      return source !== undefined && (!marker || source.includes(marker));
    };
    const lacks = part.files.filter((f) => !exists(f));
    return { part, status: lacks.length ? 'missing' : 'platform', file: part.files.find(exists) ?? null,
      required, ok: !required || !lacks.length, ...(lacks.length ? { lacks } : {}) };
  }
  const ownFiles = part.files.filter((f) => ships(pkg, f));
  const own = ownFiles[0] ?? null;
  const legacy = own ? null : (part.legacy ?? []).find((f) => ships(pkg, f)) ?? null;
  // A multi-piece feature is complete only if the template owns every piece.
  const lacks = own ? [
    ...(part.allFiles ? part.files.filter((f) => !ownFiles.includes(f)) : []),
    ...(part.markup ?? []).filter((m) => !ownSource(pkg, own.split('#')[0])!.includes(m)),
  ] : [];
  const status: PartStatus = own ? (lacks.length ? 'partial' : 'own') : legacy ? 'partial' : part.fallback === 'none' ? 'missing' : part.fallback;
  return { part, status, file: own ?? legacy, required, ok: status === 'own' || !required, ...(lacks.length ? { lacks } : {}) };
}

export function checkContract(pkg: TemplatePackage, stage = CONTRACT_STAGE): ContractReport {
  const results = CONTRACT.map((p) => checkPart(pkg, p, stage));
  return { code: pkg.code, name: pkg.name, results, missing: results.filter((r) => !r.ok) };
}

const LABEL: Record<PartStatus, string> = {
  own: 'własny', platform: 'wspólny widok platformy', partial: 'częściowo', shared: 'wygląd wspólny (_shared)', engine: 'rysuje silnik', missing: 'BRAK',
};

/** The report as Markdown: one table per template, then what each still needs (stage of the plan in brackets). */
export function formatReport(reports: ContractReport[], stage = CONTRACT_STAGE): string {
  const out: string[] = [`# Raport kontraktu szablonów (etap ${stage})`, ''];
  for (const r of reports) {
    const own = r.results.filter((x) => x.status === 'own').length;
    out.push(`## ${r.name} (${r.code}) — własne: ${own} z ${r.results.length}${r.missing.length ? ` · wymagane braki: ${r.missing.length}` : ''}`, '',
      '| Element | Warstwa | Stan | Wymagany od etapu |', '|---|---|---|---|');
    for (const x of r.results) {
      const when = x.part.platform ? 'platforma (4)' : x.part.requiredFrom >= 99 ? 'platforma' : String(x.part.requiredFrom);
      const label = x.part.layer !== 'A' && x.status === 'own' ? 'w szablonie (przejdzie do platformy)' : LABEL[x.status];
      const state = label + (x.file && x.status !== 'own' ? ` — \`${x.file}\`` : '') + (x.lacks ? ` (brak: ${x.lacks.map((m) => `\`${m.trim()}\``).join(', ')})` : '') + (!x.ok ? ' ⚠' : '');
      out.push(`| ${x.part.name} | ${x.part.layer} | ${state} | ${when} |`);
    }
    out.push('');
  }
  return out.join('\n');
}

/** docs/TEMPLATE_CONTRACT.md: generated from CONTRACT (`npm run template:check -- --write`); a test keeps it in sync. */
export function formatContract(): string {
  const out: string[] = [
    '# Kontrakt szablonu (silnik v3)',
    '',
    '> Plik generowany z `apps/storefront/src/engine/contract.ts` poleceniem `npm run template:check -- --write`. Nie edytuj ręcznie.',
    '',
    'Szablon rysuje całą witrynę (warstwa A). Silnik nie tworzy HTML-a: daje dane Liquid, akcje (`data-shop-*`), publiczne API',
    '`window.Shop` i zdarzenia `shop:*`. Checkout, zamówienie i konto klienta (warstwa B) oraz baner cookies (warstwa C) są',
    'ekranami platformy w barwach szablonu. Plan: `docs/TEMPLATE_ARCHITECTURE.md`. Stan szablonów: `docs/TEMPLATE_REPORT.md`.',
    '',
    `Obecny etap: **${CONTRACT_STAGE}**. Element z „wymagany od” ≤ etap musi istnieć w swojej warstwie (A: motyw, B: platforma), inaczej test kontraktu nie przejdzie.`,
    '',
    '## API `window.Shop` (wersja 1)',
    '',
    '| Wywołanie | Działanie |',
    '|---|---|',
    '| `Shop.cart.get()` | koszyk odwiedzającego albo `null` |',
    '| `Shop.cart.add(variantId, ilość = 1)` | dodaje do koszyka, zwraca koszyk |',
    '| `Shop.cart.set(variantId, ilość)` | ustawia ilość (0 = usuń), zwraca koszyk |',
    '| `Shop.favorites.list()` / `Shop.favorites.has(id)` | ulubione produkty (id) |',
    '| `Shop.drawer.open("cart" \\| "favorites")` / `Shop.drawer.close()` | panel koszyka / ulubionych; `false`, gdy sprzedawca wybrał osobne strony |',
    '| `Shop.consent.get()` / `Shop.consent.open()` | wybór gościa `{ analytics, marketing }` (lub `null`) / otwiera baner cookies; `false` w sklepie bez tagów |',
    '| `Shop.toast(tekst)` | komunikat |',
    '| `Shop.refreshSections(ids)` | ponowne renderowanie sekcji strony na serwerze |',
    '| `Shop.on(nazwa, fn)` | nasłuch zdarzenia `shop:<nazwa>`: `fn(detail, zdarzenie)`; zwraca funkcję wyłączającą |',
    '',
    '## Zdarzenia (na `document`)',
    '',
    '| Zdarzenie | `detail` | Uwagi |',
    '|---|---|---|',
    '| `shop:cart:updated` | `{ cart, count }` | po każdej zmianie koszyka |',
    '| `shop:favorites:updated` | `{ ids, id, added }` | po dodaniu / usunięciu z ulubionych |',
    '| `shop:drawer:open` / `shop:drawer:close` | `{ kind }` | panel koszyka lub ulubionych |',
    '| `shop:toast` | `{ message }` | można anulować (`preventDefault()`) i pokazać własny komunikat |',
    '| `shop:section-load` | `{ id, partial }` (witryna), opcjonalnie bez danych (edytor) | po wymianie HTML; `event.target` to nowy element |',
    '',
    '## Elementy',
    '',
  ];
  for (const layer of ['A', 'B', 'C'] as Layer[]) {
    out.push(`### Warstwa ${layer}`, '');
    for (const p of CONTRACT.filter((x) => x.layer === layer)) {
      const when = p.platform ? `platforma — wymagany od etapu ${p.requiredFrom}` : p.requiredFrom >= 99 ? 'przechodzi do platformy' : `wymagany od etapu ${p.requiredFrom}`;
      out.push(`#### ${p.name} (\`${p.id}\`) — ${when}`, '');
      if (p.files.length) out.push(`- Plik: ${p.files.map((f) => `\`${f}\``).join(p.allFiles ? ' oraz ' : ' albo ')}${p.legacy?.length ? ` (dotychczas: ${p.legacy.map((f) => `\`${f}\``).join(', ')})` : ''}`);
      if (p.platform) out.push(`- Źródło: wspólne pliki platformy w \`templates/_shared\`; motyw nie zastępuje ich drugim widokiem. ${p.note ?? ''}`);
      else out.push(`- Bez pliku w szablonie: ${p.fallback === 'shared' ? 'wygląd wspólny z `templates/_shared`' : p.fallback === 'engine' ? 'rysuje silnik' : 'błąd — element jest obowiązkowy'}${p.note && !p.markup ? ` (${p.note})` : ''}`);
      if (p.markup?.length) out.push(`- Wymagane w pliku: ${p.markup.map((m) => `\`${m.trim()}\``).join(', ')}${p.note ? ` — ${p.note}` : ''}`);
      if (p.data.length) out.push(`- Dane: ${p.data.map((d) => `\`${d}\``).join(', ')}`);
      if (p.actions.length) out.push(`- Akcje: ${p.actions.map((a) => `\`${a}\``).join(', ')}`);
      if (p.states.length) out.push(`- Stany do zaprojektowania: ${p.states.join(', ')}`);
      out.push('');
    }
  }
  return out.join('\n');
}
