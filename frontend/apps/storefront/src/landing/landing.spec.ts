import { INTEGRATION_GUIDES, PLATFORM_FEATURES, TEMPLATES, pagerNumbers } from '@shopivo/landing';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { loadAll } from '../engine/template-package';
import { demoHost, isPlatformHost, platformSitemap, renderLanding } from './landing';

const PLANS = {
  plans: [
    { code: 'STARTER', name: 'Starter', description: 'Na start.', trialDays: 14,
      prices: [{ interval: 'MONTH' as const, currency: 'PLN', amountMinor: 7900, monthlyAmountMinor: 7900 },
        { interval: 'YEAR' as const, currency: 'PLN', amountMinor: 79000, monthlyAmountMinor: 6583 }],
      entitlements: { 'products.max': '100', 'staff.max': '2', 'storage.max_mb': '1024', 'orders.monthly.fair_use': '-1', 'fees.transaction_bps': '0', 'domains.custom': 'false', 'integrations.external': 'true' } },
  ],
  entitlements: [{ key: 'domains.custom', label: 'Własna domena', kind: 'FEATURE' as const }, { key: 'integrations.external', label: 'Integracje zewnętrzne', kind: 'FEATURE' as const }],
  vatRateBps: 2300,
  currency: 'PLN',
};
const TPL = [{ code: 'velmira', name: 'Velmira', description: 'Spokojny sklep z kosmetykami.' }];

describe('platform landing page', () => {
  it('is served only on the platform domain, never on a store host', () => {
    expect(isPlatformHost('sklepo.pl', 'sklepo.pl')).toBe(true);
    expect(isPlatformHost('www.sklepo.pl', 'sklepo.pl')).toBe(true);
    expect(isPlatformHost('localhost', 'sklepo.pl')).toBe(true);
    expect(isPlatformHost('moj-sklep.sklepo.pl', 'sklepo.pl')).toBe(false);
    expect(isPlatformHost('sklep-klienta.pl', 'sklepo.pl')).toBe(false);
  });

  it('shows the real plans, templates and links to the merchant panel', () => {
    const html = renderLanding({ plans: PLANS, templates: TPL, panelUrl: 'https://panel.sklepo.pl', cssVersion: 'x', origin: 'https://sklepo.pl' });
    expect(html).toContain('79 zł');
    expect(html).toContain('rocznie 790 zł');
    expect(html).toContain('+ 23% VAT');
    expect(html).toContain('Do 100 produktów');
    expect(html).toContain('Zamówienia bez limitu');
    expect(html).toContain('Integracje zewnętrzne');
    expect(html).not.toContain('Własna domena</li>');
    expect(html).toContain('Wypróbuj 14 dni za darmo');
    expect(html).toContain('bez prowizji od sprzedaży');
    // The template gallery is its own page (/szablony), not a section of the home page
    expect(html).not.toContain('Szablony gotowe');
    expect(html).not.toContain('id="szablony"');
    expect(html).toContain('<a class="btn" href="/szablony">Zobacz szablony');
    // Moving logo wall: names for screen readers once, the tiles hidden from them
    expect(html).toContain('<li>Przelewy24</li>');
    expect(html).toContain('<div class="logo-wall" aria-hidden="true">');
    expect(html.match(/class="logo-track"/g)?.length).toBe(4);
    expect(html).toContain('/_sklepo/branze/moda.webp');
    expect(html).toContain('href="#branza-elektronika"');
    expect(html).toContain('Wsparcie i rozwój');
    // Only sections that exist: no help centre, blog or legal pages that the platform does not have
    expect(html).not.toMatch(/href="\/(pomoc|regulamin|polityka-prywatnosci|o-nas|dokumentacja)"/);
    // Pricing and contact are pages of their own, linked from the header and the footer; the home page keeps only the plan cards
    expect(html.match(/href="\/cennik"/g)?.length).toBeGreaterThanOrEqual(3);
    expect(html.match(/href="\/kontakt"/g)?.length).toBeGreaterThanOrEqual(3);
    expect(html).toContain('href="/cennik#porownanie"');
    expect(html).not.toContain('<table>');
    expect(html).toContain('href="/faq"');
    expect(html).toContain('href="https://panel.sklepo.pl/rejestracja"');
    expect(html).toContain('href="https://panel.sklepo.pl/logowanie"');
    // Nothing from the mock-up: no placeholders, no demo dialog, no inline scripts
    expect(html).not.toMatch(/logo 0\d|Do ustalenia|demonstracyjn|do uzupełnienia/i);
    expect(html).not.toMatch(/<script>(?!<\/script>)/);
  });

  it('without the plan list it links to the panel instead of showing prices, and makes no fee claim', () => {
    const html = renderLanding({ plans: null, templates: TPL, panelUrl: 'https://panel.sklepo.pl', cssVersion: 'x', origin: 'https://sklepo.pl' });
    expect(html).toContain('Aktualne plany i ceny zobaczysz po założeniu konta');
    expect(html).not.toContain('bez prowizji');
    expect(html).not.toContain('class="price"');
  });

  it('on the panel origin links stay relative, and a signed-in merchant gets a link to the panel', () => {
    const html = renderLanding({ plans: PLANS, templates: TPL, panelUrl: '', cssVersion: 'x', origin: 'http://localhost:4200', signedIn: true });
    expect(html).toContain('href="/start"');
    expect(html).toContain('Przejdź do panelu');
    expect(html).not.toContain('Zaloguj się</a>');
    expect(html).toContain('href="/rejestracja"');
  });

  it('lists exactly the template packages (the panel shows the same list)', () => {
    const packages = [...loadAll().values()].map((p) => ({ code: p.code.toLowerCase(), name: p.name, description: p.description }))
      .sort((a, b) => a.code.localeCompare(b.code));
    expect([...TEMPLATES].sort((a, b) => a.code.localeCompare(b.code))).toEqual(packages);
  });

  it('compares the plans in detail: real prices and limits, catalogue features per plan, no rows for things the platform lacks', () => {
    const plans = { ...PLANS, entitlements: [...PLANS.entitlements, { key: 'marketing.tools', label: 'Narzędzia marketingowe', kind: 'FEATURE' as const },
      { key: 'themes.premium', label: 'Motywy premium', kind: 'FEATURE' as const }, { key: 'ai.monthly_credits', label: 'Kredyty AI miesięcznie', kind: 'LIMIT' as const }],
      plans: [{ ...PLANS.plans[0], entitlements: { ...PLANS.plans[0].entitlements, 'marketing.tools': 'false', 'themes.premium': 'true', 'ai.monthly_credits': '100' } }] };
    const html = renderLanding({ page: 'cennik', plans, templates: TPL, panelUrl: '', cssVersion: 'x', origin: 'http://localhost:4200' });
    const table = html.slice(html.indexOf('<table>'), html.indexOf('</table>'));
    expect(table).toContain('<th scope="col">Funkcjonalność</th>');
    expect(table).toContain('Starter<small>79\u00a0zł / mies.</small>');
    expect(table).toContain('790\u00a0zł<small>65,83\u00a0zł / mies.</small>');
    expect(table).toContain('158\u00a0zł'); // saved per year
    expect(table).toContain('Bez prowizji');
    expect(table).toContain('Bez limitu'); // orders fair use -1
    // A marketing tool follows the catalogue entry: off in this plan
    expect(table).toMatch(/Kody rabatowe<\/th><td><span class="no">/);
    expect(table).not.toContain('Motywy premium');
    expect(table).not.toContain('Kredyty AI');
    expect(renderLanding({ page: 'cennik', plans: null, templates: TPL, panelUrl: '', cssVersion: 'x', origin: 'x' })).not.toContain('<table>');
    // The page of its own: title, canonical address, current menu item, section links back to the home page
    expect(html).toContain('<title>Cennik — plany sklepu internetowego | Sklepo</title>');
    expect(html).toContain('<link rel="canonical" href="http://localhost:4200/cennik">');
    expect(html).toContain('<a href="/cennik" aria-current="page">Cennik</a>');
    expect(html).toContain('href="/faq"');
    expect(html).not.toMatch(/href="#(faq|platforma|szablony)"/);
    expect(html).toContain('Pytania o cennik');
    expect(html).toContain('Niższy plan zaczyna obowiązywać od końca opłaconego okresu');
    expect(html).not.toContain('fakturę VAT');
  });

  it('contact page: a real form for POST /api/v1/contact, topics of the API, no links to pages that do not exist', () => {
    const html = renderLanding({ page: 'kontakt', plans: PLANS, templates: TPL, panelUrl: 'https://panel.sklepo.pl', cssVersion: 'x', origin: 'https://sklepo.pl', topic: 'MIGRATION' });
    expect(html).toContain('<title>Kontakt — porozmawiajmy o Twoim sklepie | Sklepo</title>');
    expect(html).toContain('<form class="formbox" id="formularz" data-contact novalidate>');
    expect(html).toContain('<option value="MIGRATION" selected>Migracja sklepu</option>');
    for (const t of ['OFFER', 'SUPPORT', 'MIGRATION', 'PARTNERSHIP', 'OTHER']) expect(html).toContain(`value="${t}"`);
    expect(html).toContain('name="website" tabindex="-1"'); // honeypot
    expect(html).not.toContain('data-captcha'); // protection off: no widget
    expect(html).toContain('<a href="/kontakt" aria-current="page">Kontakt</a>');
    expect(html).not.toMatch(/href="\/(pomoc|regulamin|polityka-prywatnosci|o-nas|dokumentacja)"/);
    expect(html).not.toMatch(/<script>(?!<\/script>)/);
    const protectedForm = renderLanding({ page: 'kontakt', plans: null, templates: TPL, panelUrl: '', cssVersion: 'x', origin: 'x', captchaSiteKey: '0x4AAA"<' });
    expect(protectedForm).toContain('data-captcha="0x4AAA&quot;&lt;"');
    expect(renderLanding({ page: 'kontakt', plans: null, templates: TPL, panelUrl: '', cssVersion: 'x', origin: 'x', topic: '"><b>' }))
      .toContain('<option value="OFFER" selected>');
  });

  it('templates page: only the real template packages, filtered by the industries they declare', () => {
    const html = renderLanding({ page: 'szablony', plans: null, templates: TEMPLATES, panelUrl: '', cssVersion: 'x', origin: 'https://sklepo.pl' });
    expect(html).toContain('<title>Szablony sklepów internetowych | Sklepo</title>');
    for (const t of TEMPLATES) expect(html).toContain(`/_sklepo/szablony/${t.code}.webp`);
    expect(html).toContain('<a href="/szablony" aria-current="page">Szablony</a>');
    const dom = renderLanding({ page: 'szablony', filter: 'dom', plans: null, templates: TEMPLATES, panelUrl: '', cssVersion: 'x', origin: 'x' });
    expect(dom).toContain('szablon-nordivo');
    expect(dom).not.toContain('szablon-velmira');
    expect(dom).toContain('1 szablon');
    expect(html).not.toMatch(/Studio|Bloom|Circuit|demonstracyjn|koncepcj/);
  });

  it('templates page: each card opens the template demo on demo.<platform domain>, sign-up stays one click away', () => {
    const html = renderLanding({ page: 'szablony', plans: null, templates: TEMPLATES, panelUrl: '', cssVersion: 'x', origin: 'https://sklepo.pl', demoUrl: 'https://demo.sklepo.pl' });
    for (const t of TEMPLATES) {
      expect(html).toContain(`<a class="theme-shot" href="https://demo.sklepo.pl/?szablon=${t.code.toUpperCase()}"`);
      expect(html).toContain(`aria-label="Podgląd sklepu w szablonie ${t.name}"`);
    }
    expect(html).toContain('href="/rejestracja">Załóż sklep z tym szablonem');
    expect(demoHost('Sklepo.pl')).toBe('demo.sklepo.pl');
    expect(isPlatformHost('demo.sklepo.pl', 'sklepo.pl')).toBe(false);
    // Without a demo host the cards keep linking to sign-up only
    const plain = renderLanding({ page: 'szablony', plans: null, templates: TEMPLATES, panelUrl: '', cssVersion: 'x', origin: 'x' });
    expect(plain).not.toContain('?szablon=');
  });

  it('blog without articles: an honest empty state, no invented articles', () => {
    const html = renderLanding({ page: 'blog', articles: [], plans: null, templates: TPL, panelUrl: '', cssVersion: 'x', origin: 'https://sklepo.pl' });
    expect(html).toContain('Wiedza, która<br>napędza sprzedaż.');
    expect(html).toContain('Pierwsze poradniki są w przygotowaniu.');
    expect(html).not.toContain('class="post"');
    expect(html).not.toContain('data-blog-search');
    expect(html).toContain('<a href="/blog" aria-current="page">Blog</a>');
    expect(renderLanding({ page: 'blog', articles: null, plans: null, templates: TPL, panelUrl: '', cssVersion: 'x', origin: 'x' }))
      .toContain('Nie udało się wczytać artykułów.');
  });

  it('blog and article: published articles with escaped content and a table of contents', () => {
    const base = { id: '1', slug: 'jak-zalozyc-sklep', title: 'Jak założyć <sklep>?', excerpt: 'Krótko "o starcie".', category: 'START' as const,
      cover: 'start', featured: true, publishedAt: '2026-12-01T10:00:00Z', words: 1000 };
    const other = { ...base, id: '2', slug: 'seo', title: 'SEO sklepu', category: 'MARKETING' as const, featured: false, cover: null };
    const list = renderLanding({ page: 'blog', articles: [base, other], plans: null, templates: TPL, panelUrl: '', cssVersion: 'x', origin: 'x' });
    expect(list).toContain('Wyróżniony poradnik');
    expect(list).toContain('Jak założyć &lt;sklep&gt;?');
    expect(list).toContain('href="/blog/seo"');
    expect(list).toContain('5 min czytania');
    const marketing = renderLanding({ page: 'blog', category: 'marketing', articles: [base, other], plans: null, templates: TPL, panelUrl: '', cssVersion: 'x', origin: 'x' });
    expect(marketing).toContain('href="/blog/seo"');
    expect(marketing).not.toContain('href="/blog/jak-zalozyc-sklep"');

    const body = '## Zacznij od pomysłu\n\nTekst z [cennikiem](/cennik) i <script>alert(1)</script>.\n\n- [zły](javascript:alert(1))\n\n## Zacznij od pomysłu';
    const { words: _words, ...fields } = base; // the API's full article carries no word count
    const html = renderLanding({ page: 'artykul', article: { ...fields, body, seoTitle: null, seoDescription: null }, others: [base, other],
      plans: null, templates: TPL, panelUrl: '', cssVersion: 'x', origin: 'https://sklepo.pl' });
    expect(html).toContain('<title>Jak założyć &lt;sklep&gt;? | Sklepo</title>');
    expect(html).toContain('<link rel="canonical" href="https://sklepo.pl/blog/jak-zalozyc-sklep">');
    expect(html).toContain('<h2 id="s-zacznij-od-pomyslu">');
    // Reading progress: a bar under the header and one in the table of contents (filled by landing.js), only on articles
    expect(html).toContain('<div class="read-bar" aria-hidden="true"><span data-read-bar></span></div></header>');
    expect(html).toContain('<aside class="toc" data-toc>');
    expect(html.match(/data-read-bar/g)).toHaveLength(2);
    expect(html).toContain('<small data-read-pct>0%</small>');
    expect(list).not.toContain('data-read-bar');
    expect(html).toContain('<h2 id="s-zacznij-od-pomyslu-2">');
    expect(html).toContain('<a href="#s-zacznij-od-pomyslu">Zacznij od pomysłu</a>');
    expect(html).toContain('<a href="/cennik">cennikiem</a>');
    expect(html).not.toContain('<script>alert');
    expect(html).not.toContain('href="javascript:');
    expect(html).toContain('1 grudnia 2026');
    expect(html).toContain('· 1 min czytania');
    // Structured data for Google (author, dates, breadcrumbs) — with "<" escaped inside the script
    expect(html).toContain('"@type":"BlogPosting"');
    expect(html).toContain('"author":{"@type":"Organization","name":"Redakcja Sklepo"');
    expect(html).toContain('"datePublished":"2026-12-01T10:00:00Z"');
    expect(html).toContain('"@type":"BreadcrumbList"');
    expect(html).toContain('Jak założyć \\u003csklep>?');
    expect(html).toContain('Kto przygotował ten poradnik');
    expect(html).not.toContain('NaN');
    expect(html).toContain('href="/blog/seo"'); // "Czytaj dalej"
    const missing = renderLanding({ page: 'artykul', plans: null, templates: TPL, panelUrl: '', cssVersion: 'x', origin: 'x' });
    expect(missing).toContain('Nie znaleźliśmy<br>tego artykułu.');
    expect(missing).toContain('<meta name="robots" content="noindex">');
  });

  it('blog list: nine articles a page, real page addresses, a pager with the page counter', () => {
    const mk = (i: number) => ({ id: String(i), slug: `poradnik-${i}`, title: `Poradnik ${i}`, excerpt: 'x', category: 'START' as const, cover: null,
      featured: i === 0, publishedAt: '2026-12-01T10:00:00Z', updatedAt: null, words: 10 });
    const articles = Array.from({ length: 20 }, (_, i) => mk(i)); // 1 featured + 19 listed → 3 pages
    const base = { page: 'blog' as const, articles, plans: null, templates: TPL, panelUrl: '', cssVersion: 'x', origin: 'https://sklepo.pl' };
    const first = renderLanding(base);
    expect(first).toContain('<article class="featured-post plain">');
    expect(first.match(/<article class="post plain" data-page="1" data-search/g)).toHaveLength(9);
    expect(first.match(/data-page="2" hidden/g)).toHaveLength(9);
    expect(first.match(/data-page="3" hidden/g)).toHaveLength(1);
    expect(first).toContain('<a href="/blog#artykuly" aria-current="page" aria-label="Strona 1">1</a>');
    expect(first).toContain('<a class="pager-arrow next" href="/blog?strona=2#artykuly" rel="next" aria-label="Następna strona">');
    expect(first).toContain('Strona <b>1</b> z <b>3</b><span> · artykuły 1–9 z 19</span>');
    expect(first).toContain('<link rel="canonical" href="https://sklepo.pl/blog">');
    const third = renderLanding({ ...base, pageNo: '3' });
    expect(third).not.toContain('featured-post');
    expect(third).toContain('<article class="post plain" data-page="3" data-search');
    expect(third).toContain('artykuły 19–19 z 19');
    expect(third).toContain('<link rel="canonical" href="https://sklepo.pl/blog?strona=3">');
    expect(third).toContain('<title>Blog e-commerce — poradniki o sprzedaży online — strona 3 | Sklepo</title>');
    expect(third).toContain('<span class="pager-arrow next" aria-disabled="true">');
    // Nonsense or too-high page numbers fall back to a real page
    expect(renderLanding({ ...base, pageNo: '99' })).toContain('Strona <b>3</b> z <b>3</b>');
    expect(renderLanding({ ...base, pageNo: '"><b>' })).toContain('Strona <b>1</b> z <b>3</b>');
    // A short list has no pager
    expect(renderLanding({ ...base, articles: articles.slice(0, 5) })).not.toContain('data-blog-pager');
    expect(pagerNumbers(1, 3)).toEqual([1, 2, 3]);
    expect(pagerNumbers(5, 10)).toEqual([1, 0, 4, 5, 6, 0, 10]);
    expect(pagerNumbers(3, 10)).toEqual([1, 2, 3, 4, 0, 10]);
  });

  it('articles without a cover get text cards, and the sitemap lists pages and articles', () => {
    const a = { id: '1', slug: 'seo', title: 'SEO', excerpt: 'x', category: 'MARKETING' as const, cover: null, featured: false,
      publishedAt: '2026-12-01T10:00:00Z', updatedAt: '2026-12-03T08:00:00Z', words: 10 };
    const list = renderLanding({ page: 'blog', articles: [a, { ...a, id: '2', slug: 'b', featured: true }], plans: null, templates: TPL, panelUrl: '', cssVersion: 'x', origin: 'x' });
    expect(list).toContain('<article class="post plain"');
    expect(list).toContain('<article class="featured-post plain">');
    expect(list).not.toContain('cover-none');
    const xml = platformSitemap('https://sklepo.pl', [a]);
    expect(xml).toContain('<loc>https://sklepo.pl/cennik</loc>');
    expect(xml).toContain('<url><loc>https://sklepo.pl/blog/seo</loc><lastmod>2026-12-03</lastmod></url>');
  });

  it('help centre: questions grouped by topic, a search, FAQPage data and only links to pages that exist', () => {
    const html = renderLanding({ page: 'faq', plans: PLANS, templates: TPL, panelUrl: 'https://panel.sklepo.pl', cssVersion: 'x', origin: 'https://sklepo.pl' });
    expect(html).toContain('<title>Najczęściej zadawane pytania — centrum pomocy | Sklepo</title>');
    expect(html).toContain('<link rel="canonical" href="https://sklepo.pl/faq">');
    expect(html).toContain('data-faq-search');
    for (const id of ['start', 'wyglad', 'produkty', 'zamowienia', 'marketing', 'prawo', 'plany']) expect(html).toContain(`id="${id}" data-faq-group`);
    const items = html.match(/data-faq-item/g)?.length ?? 0;
    expect(items).toBeGreaterThanOrEqual(45);
    // FAQPage structured data with every question, answers without markup
    const ld = JSON.parse(/<script type="application\/ld\+json">(.*?)<\/script>/.exec(html)![1]);
    expect(ld['@type']).toBe('FAQPage');
    expect(ld.mainEntity).toHaveLength(items);
    expect(JSON.stringify(ld)).not.toMatch(/\]\(\//);
    // Plan facts come from the plans: 14-day trial, no fee; the template count from the template list
    expect(html).toContain('przez 14 dni działa bez opłat');
    expect(html).toContain('W galerii jest 1 szablon');
    expect(html).toContain('<a class="textlink" href="/blog/jak-przeniesc-sklep-internetowy">');
    for (const [, href] of html.matchAll(/href="(\/[^"#?]*)/g)) expect(href).toMatch(new RegExp(`^/(|cennik|kontakt|szablony|blog|faq|integracje|platforma|_sklepo/.*|blog/[a-z0-9-]+|platforma/(${PLATFORM_FEATURES.map((f) => f.slug).join('|')})|integracje/(${INTEGRATION_GUIDES.map((g) => g.slug).join('|')}))$`));
    expect(html).not.toMatch(/cookies/);
    expect(platformSitemap('https://sklepo.pl', [])).toContain('<loc>https://sklepo.pl/faq</loc>');
    const withFee = renderLanding({ page: 'faq', plans: { ...PLANS, plans: [{ ...PLANS.plans[0], entitlements: { ...PLANS.plans[0].entitlements, 'fees.transaction_bps': '100' } }] }, templates: TPL, panelUrl: '', cssVersion: 'x', origin: 'x' });
    expect(withFee).not.toContain('Sklepo nie pobiera prowizji');
    expect(withFee).not.toContain('Nie. Płacisz tylko abonament');
  });

  it('says nothing about fees when a plan takes a share of sales', () => {
    const plans = { ...PLANS, plans: [{ ...PLANS.plans[0], entitlements: { ...PLANS.plans[0].entitlements, 'fees.transaction_bps': '100' } }] };
    const html = renderLanding({ plans, templates: TPL, panelUrl: 'https://panel.sklepo.pl', cssVersion: 'x', origin: 'https://sklepo.pl' });
    expect(html).not.toMatch(/prowizji/);
  });

  it('integrations: the header menu lists every guide, /integracje and each guide page exist, unknown ones are not indexed', () => {
    const home = renderLanding({ plans: PLANS, templates: TPL, panelUrl: '', cssVersion: 'x', origin: 'https://sklepo.pl' });
    const menu = home.slice(home.indexOf('class="navdrop"'), home.indexOf('class="navcta"'));
    for (const g of INTEGRATION_GUIDES) expect(menu).toContain(`href="/integracje/${g.slug}"`);
    expect(menu).toContain('href="/szablony"');
    expect(menu).toContain('href="/blog"');

    const list = renderLanding({ plans: PLANS, templates: TPL, panelUrl: '', cssVersion: 'x', origin: 'https://sklepo.pl', page: 'integracje' });
    expect(list).toContain('<link rel="canonical" href="https://sklepo.pl/integracje">');
    for (const g of INTEGRATION_GUIDES) expect(list).toContain(`<h3>${g.name}</h3>`);

    const stripe = renderLanding({ plans: PLANS, templates: TPL, panelUrl: '', cssVersion: 'x', origin: 'https://sklepo.pl', page: 'integracja', guide: 'stripe' });
    expect(stripe).toContain('<title>Stripe — integracja krok po kroku | Sklepo</title>');
    expect(stripe).toContain('<link rel="canonical" href="https://sklepo.pl/integracje/stripe">');
    expect(stripe).toContain('Kliknij „Połącz ze Stripe”');
    expect(stripe).toContain('W panelu Sklepo');
    expect(stripe).not.toContain('**');

    const missing = renderLanding({ plans: PLANS, templates: TPL, panelUrl: '', cssVersion: 'x', origin: 'https://sklepo.pl', page: 'integracja', guide: 'nie-ma' });
    expect(missing).toContain('Nie znaleźliśmy');
    expect(missing).toContain('<meta name="robots" content="noindex">');

    const map = platformSitemap('https://sklepo.pl', []);
    expect(map).toContain('<loc>https://sklepo.pl/integracje</loc>');
    for (const g of INTEGRATION_GUIDES) expect(map).toContain(`<loc>https://sklepo.pl/integracje/${g.slug}</loc>`);
  });

  it('integration guides: real logos and screenshots, steps in Sklepo and in the provider, no markup from the text', () => {
    const assets = join(__dirname, '../../../../libs/landing/assets');
    for (const g of INTEGRATION_GUIDES) {
      expect(existsSync(join(assets, 'brands', g.logo)), g.logo).toBe(true);
      if (g.shot) expect(existsSync(join(assets, 'integracje', `${g.slug}.webp`)), g.slug).toBe(true);
      expect(g.steps.some((st) => st.where === 'sklepo'), g.slug).toBe(true);
      for (const st of g.steps) expect(st.text).not.toMatch(/[<>]/);
    }
    const page = renderLanding({ plans: null, templates: TPL, panelUrl: '', cssVersion: 'x', origin: 'https://sklepo.pl', page: 'integracja', guide: 'fakturownia' });
    expect(page).toContain('<b>Ustawienia → Ustawienia konta → Integracja</b>');
  });

  it('platform: the header menu, /platforma and a page for each feature, honest limits, unknown pages not indexed', () => {
    const base = { plans: PLANS, templates: TPL, panelUrl: '', cssVersion: 'x', origin: 'https://sklepo.pl' };
    const page = renderLanding({ ...base, page: 'cennik' });
    const first = page.indexOf('class="navdrop"');
    const menu = page.slice(first, page.indexOf('class="navdrop"', first + 1));
    expect(menu).toContain('href="/platforma" class="navdrop-link"');
    for (const f of PLATFORM_FEATURES) expect(menu).toContain(`href="/platforma/${f.slug}"`);
    for (const [, href] of menu.matchAll(/href="([^"]+)"/g)) {
      expect(href).toMatch(new RegExp(`^/(platforma|szablony|integracje|faq|platforma/(${PLATFORM_FEATURES.map((f) => f.slug).join('|')}))$`));
    }
    const assets = join(__dirname, '../../../../libs/landing/assets');
    for (const [, src] of page.matchAll(/src="\/_sklepo\/([^"?]+)"/g)) expect(existsSync(join(assets, src)), src).toBe(true);

    const hub = renderLanding({ ...base, page: 'platforma' });
    expect(hub).toContain('<link rel="canonical" href="https://sklepo.pl/platforma">');
    for (const f of PLATFORM_FEATURES) expect(hub).toContain(`href="/platforma/${f.slug}"`);

    for (const f of PLATFORM_FEATURES) {
      const html = renderLanding({ ...base, page: 'funkcja', feature: f.slug });
      expect(html).toContain(`<link rel="canonical" href="https://sklepo.pl/platforma/${f.slug}">`);
      expect(html).toContain(`<title>${f.name} — możliwości platformy | Sklepo</title>`);
      for (const l of f.limits) expect(html).toContain(l.replace(/"/g, '&quot;'));
      for (const g of f.integrations) expect(INTEGRATION_GUIDES.some((x) => x.slug === g), g).toBe(true);
      if (f.image) expect(existsSync(join(assets, f.image.src.replace('/_sklepo/', ''))), f.image.src).toBe(true);
    }
    const missing = renderLanding({ ...base, page: 'funkcja', feature: 'nie-ma' });
    expect(missing).toContain('<meta name="robots" content="noindex">');

    const map = platformSitemap('https://sklepo.pl', []);
    for (const f of PLATFORM_FEATURES) expect(map).toContain(`<loc>https://sklepo.pl/platforma/${f.slug}</loc>`);
  });
});
