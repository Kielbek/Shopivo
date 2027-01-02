import { existsSync } from 'node:fs';
import { join } from 'node:path';
const ASSETS = join(process.cwd(), 'libs/landing/assets');
import { audiences, capabilities, helpPage, helpPaths, SERVICES, WALL_LOGOS, CUSTOMER_BRANDS, REVEAL_SELECTOR, TEMPLATES, countParts, TEMPLATE_DETAILS, filterBlog, filterTemplates, pagerNumbers, searchText } from '@shopivo/landing';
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
  it('renders an illustrated, non-indexable 404 with a way home', () => {
    const html = renderLanding({ notFound: true, plans: null, templates: TPL, panelUrl: '', cssVersion: 'x', origin: 'https://sklepoo.pl' });
    const doc = new DOMParser().parseFromString(html, 'text/html');
    expect(doc.querySelector('meta[name="robots"]')?.getAttribute('content')).toContain('noindex');
    expect(doc.querySelector('link[rel="canonical"]')).toBeNull();
    expect(doc.querySelector('main h1')?.textContent).toBe('Nie tędy droga.');
    expect(doc.querySelector('main a[href="/"]')).not.toBeNull();
    expect(existsSync(join(ASSETS, 'art/404.webp'))).toBe(true);
    expect(doc.querySelector('main img')?.getAttribute('src')).toBe('/_sklepo/art/404.webp');
  });

  it('exposes each audience page from home and the footer (not the header) with canonical URLs and assets', () => {
    const d = { plans: PLANS, templates: TPL, panelUrl: '', cssVersion: 'x', origin: 'https://sklepo.pl' };
    const dom = (html: string) => new DOMParser().parseFromString(html, 'text/html');
    const home = dom(renderLanding(d));
    expect(new Set(audiences.map(a => a.path)).size).toBe(3);
    for (const audience of audiences) {
      for (const nav of ['#rozwoj', '.v-site-footer']) {
        expect(home.querySelector(`${nav} a[href="${audience.path}"]`)).not.toBeNull();
      }
      const doc = dom(renderLanding({...d, page:'funkcje', audience}));
      expect(doc.querySelector('h1')?.textContent).toBe(audience.headline);
      expect(doc.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(d.origin + audience.path);
      expect(platformSitemap(d.origin, [])).toContain(d.origin + audience.path);
      expect(doc.querySelectorAll('.cap-questions details')).toHaveLength(4);
      for (const img of doc.querySelectorAll('main img')) {
        const src = img.getAttribute('src')!.replace('/_sklepo/', '');
        expect(existsSync(join(ASSETS, src)), src).toBe(true);
      }
    }
  });

  it('links every feature from both menus to an illustrated canonical page', () => {
    const d = { plans: PLANS, templates: TPL, panelUrl: '', cssVersion: 'x', origin: 'https://sklepo.pl' };
    const menu = new DOMParser().parseFromString(renderLanding(d), 'text/html');
    const xml = platformSitemap(d.origin, []);
    expect(new Set(capabilities.map(c => c.slug)).size).toBe(14);
    for (const feature of capabilities) {
      const path = '/funkcje/'+feature.slug;
      expect(xml).toContain('<loc>'+d.origin+path+'</loc>');
      for (const section of ['.v-desktop-nav','.v-menu-wrap']) expect(menu.querySelector(section+' a[href="'+path+'"]'),path).not.toBeNull();
      const html = renderLanding({...d,page:'funkcje', feature});
      const doc = new DOMParser().parseFromString(html, 'text/html');
      expect(doc.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(d.origin+path);
      expect(doc.querySelector('h1')?.textContent).toBe(feature.headline);
      expect(doc.title).toBe(feature.seoTitle + ' | Sklepoo');
      expect(feature.answers.length).toBeGreaterThanOrEqual(5);
      expect(Array.from(doc.querySelectorAll('.cap-questions summary'), node => node.textContent?.trim()))
        .toEqual(feature.answers.map(([question]) => question));
      expect(doc.querySelectorAll('.cap-case dt')).toHaveLength(3);
      expect(doc.querySelector('.cap-case a')?.getAttribute('href')).toBe('/funkcje/' + feature.scenario.related);
      expect(xml).toContain('<loc>' + d.origin + '/funkcje/' + feature.scenario.related + '</loc>');
      const trail = JSON.parse(doc.querySelector('script[type="application/ld+json"]')!.textContent!);
      expect(trail['@type']).toBe('BreadcrumbList');
      expect(trail.itemListElement[2].item).toBe(d.origin + path);
      expect(doc.querySelectorAll('.cap-steps li')).toHaveLength(3);
      expect(doc.querySelector('.cap-intro img')?.getAttribute('src')).toBe('/_sklepo/art/'+feature.slug+'.webp');
      expect(doc.querySelector('main .guide-shot, main img[src*="/guides/"]')).toBeNull();
      for (const img of doc.querySelectorAll('main img[src]')) {
        const src = img.getAttribute('src')!.replace('/_sklepo/','');
        expect(existsSync(join(ASSETS,src)),src).toBe(true);
        expect(img.getAttribute('height')).not.toBe('undefined');
      }
    }
    expect(renderLanding({...d,page:'funkcje',feature:null})).toContain('content="noindex"');
  });

  it('serves every help guide with a canonical URL, screenshots and working category links', () => {
    const d = { plans: PLANS, templates: TPL, panelUrl: '', cssVersion: 'x', origin: 'https://sklepo.pl' };
    const sitemap = platformSitemap(d.origin, []);
    const home = renderLanding({ ...d, page: 'pomoc' });
    expect(home).toContain('action="/pomoc"');
    expect(home).toContain('class="hc-check"');
    for (const path of helpPaths) {
      const [, , category, slug] = path.split('/');
      const help = helpPage(d, category, slug);
      expect(help.missing).toBe(false);
      expect(help.path).toBe(path);
      expect(sitemap).toContain('<loc>' + d.origin + path + '</loc>');
      expect(slug ? helpPage(d, category).body : home).toContain('href="' + path + '"');
      expect(help.body.match(/<h1[ >]/g)).toHaveLength(1);
      if (slug) {
        expect(help.body).toContain('id="sprawdzenie"');
        const images = [...help.body.matchAll(/<img loading="lazy" width="(\d+)" height="(\d+)" src="\/_sklepo\/guides\/(help-[a-z-]+\.webp)" alt="([^"]+)"/g)];
        expect(images.length, path).toBeGreaterThan(0);
        for (const [, width, height, file, alt] of images) {
          expect(Number(width)).toBeGreaterThan(0);
          expect(Number(height)).toBeGreaterThan(0);
          expect(alt).toContain('Sklepoo');
          expect(help.body).toContain('href="/_sklepo/guides/' + file + '"');
        }
      }
      expect(help.body).not.toContain('height="undefined"');
      for (const [, file] of help.body.matchAll(/src="\/_sklepo\/(guides\/[^"]+)"/g)) expect(existsSync(join(ASSETS,file))).toBe(true);
    }
    const missing = helpPage(d,'produkty','brak');
    expect(missing.missing).toBe(true);
    expect(renderLanding({...d,page:'pomoc',help:missing})).toContain('content="noindex"');
  });

  it('accepts only known panel sections and offers existing, relevant guides', () => {
    const d = { plans: PLANS, templates: TPL, panelUrl: '' };
    for (const section of ['produkty','import','kategorie','magazyn','opinie','zamowienia','zwroty','platnosci','wysylka',
      'promocje','newsletter','porzucone-koszyki','wiadomosci','wyglad','tresci','ustawienia','zakupy','domeny','zespol','dziennik','subskrypcja']) {
      const page = helpPage(d, undefined, undefined, null, null, section);
      const doc = new DOMParser().parseFromString(page.body, 'text/html');
      const links = doc.querySelectorAll('.hc-context a');
      expect(links.length, section).toBe(3);
      for (const link of links) expect(helpPaths).toContain(link.getAttribute('href'));
      expect(page.path).toBe('/pomoc');
    }
    const services = helpPage(d, undefined, undefined, null, null, 'integracje');
    expect(new DOMParser().parseFromString(services.body, 'text/html').querySelectorAll('.hc-context a')).toHaveLength(3);
    for (const bad of ['__proto__', 'constructor', '<script>']) {
      expect(helpPage(d, undefined, undefined, null, null, bad).body).not.toContain('class="hc-context"');
    }
  });

  it('links all help articles and service guides to the correct support form and steps', () => {
    const d = { plans: PLANS, templates: TPL, panelUrl: '', cssVersion: 'x', origin: 'https://sklepo.pl' };
    const contact = (guideRef: string, topic = 'SUPPORT') => renderLanding({...d, page:'kontakt', topic, guideRef});
    for (const path of [...helpPaths.filter(p => p.split('/').length === 4), ...SERVICES.map(s => '/integracje/'+s.icon)]) {
      const [, area, id, slug] = path.split('/');
      const html = area === 'pomoc' ? helpPage(d, id, slug).body :
        renderLanding({...d, page:'integracje', service: SERVICES.find(s => s.icon === id)});
      const ref = slug ?? 'integracja-'+id;
      expect(html).toContain('/kontakt?temat=SUPPORT&amp;poradnik='+ref+'#formularz');
      const form = contact(ref);
      expect(form).toContain('href="'+path+'" target="_blank" rel="noopener noreferrer" data-report-title');
      const count = html.match(/<li id="krok-/g)?.length;
      expect(form.match(/<option value="[0-9]+">/g)?.length, path).toBe(count);
    }
    expect(contact('magazyn', 'OFFER')).not.toContain('data-report-title');
    expect(contact('"><script>alert(1)</script>')).not.toContain('data-report-title');
  });

  it('searches Polish guides, service instructions and FAQ, escaping text and excluding searches from indexing', () => {
    const d = { plans: PLANS, templates: TPL, panelUrl: '', cssVersion: 'x', origin: 'https://sklepo.pl' };
    const search = (q: string, type?: string) => helpPage(d,undefined,undefined,q,type);
    const results = (q: string, type?: string) => search(q,type).body.split('class="hc-tabs"')[1].split('</nav>')[1].split('class="directory-band"')[0];
    expect(results('jak dodac produkt','poradniki')).toContain('href="/pomoc/produkty/dodawanie"');
    expect(results('token inpost','integracje')).toContain('href="/integracje/inpost"');
    expect(results('platnosci','faq')).toContain('href="/faq#zamowienia-');
    expect(results('zwroty','faq')).not.toContain('href="/pomoc/zamowienia/zwroty"');
    expect(results('zzzxyz')).toContain('Brak wyników');
    const html = renderLanding({...d,page:'pomoc',help:search('"><script>alert(1)</script>')});
    expect(html).not.toContain('<script>alert(1)');
    expect(html).toContain('content="noindex"');
  });

  it('is served only on the platform domain, never on a store host', () => {
    expect(isPlatformHost('sklepo.pl', 'sklepo.pl')).toBe(true);
    expect(isPlatformHost('www.sklepo.pl', 'sklepo.pl')).toBe(true);
    expect(isPlatformHost('localhost', 'sklepo.pl')).toBe(true);
    expect(isPlatformHost('moj-sklep.sklepo.pl', 'sklepo.pl')).toBe(false);
    expect(isPlatformHost('sklep-klienta.pl', 'sklepo.pl')).toBe(false);
  });

  it('black home page: real plans, templates and integrations, links to the merchant panel, nothing from the mock-up', () => {
    const html = renderLanding({ plans: PLANS, templates: TPL, panelUrl: 'https://panel.sklepo.pl', cssVersion: 'x', origin: 'https://sklepo.pl' });
    expect(html).toContain('<div class="v15" id="top">');
    expect(html).toContain('79\u00a0zł</span> <small>/ mies.</small>');
    expect(html).toContain('+ 23% VAT');
    expect(html).toContain('<li>Do 100 produktów</li>');
    expect(html).toContain('<li>Zamówienia bez limitu</li>');
    expect(html).not.toContain('Własna domena</li>');
    expect(html).toContain('Wypróbuj 14 dni za darmo');
    expect(html).toContain('bez prowizji od sprzedaży');
    // Closing signup: the e-mail goes to the panel's sign-up (which fills it in), no demo dialog
    expect(html).toContain('<form class="v-hero-email" action="https://panel.sklepo.pl/rejestracja" method="get">');
    expect(html).toContain('name="email"');
    expect(html).not.toMatch(/<dialog|data-start|data-login/);
    // Brand strip: every logo once in the moving track twice over, names listed for screen readers
    for (const b of CUSTOMER_BRANDS) {
      expect(html.split(`/_sklepo/klienci/${b.id}.svg`).length - 1).toBe(2);
      expect(html).toContain(`<li>${b.name.replace('&', '&amp;')}</li>`);
    }
    const home = new DOMParser().parseFromString(html, 'text/html');
    expect(home.querySelectorAll('.trio article img')).toHaveLength(3);
    expect(home.querySelectorAll('#rozwoj .niche-cards a')).toHaveLength(3);
    expect(home.querySelectorAll('#wsparcie details')).toHaveLength(4);
    expect(existsSync(join(ASSETS, 'studio/people.webp'))).toBe(true);
    expect(html).not.toMatch(/PayPal/i);
    expect(html).toContain('Przelewy24, PayU, Tpay lub Stripe');
    // The full service list is available without the decorative logos.
    expect(html).toContain('<li>Przelewy24</li>');
    expect(html).toContain('<img src="/_sklepo/integrations/inpost.webp"');
    expect(home.querySelectorAll('.map[aria-hidden="true"] img')).toHaveLength(6);
    expect(home.querySelector('.services summary')?.textContent).toBe('Lista integracji');
    expect(html).not.toMatch(/planowanych|przykładow/i);
    // Every image the page uses is in the assets
    for (const [, src] of html.matchAll(/src="\/_sklepo\/((?:studio|v15|v18|brands|integrations|klienci)\/[^"]+)"/g)) expect(existsSync(join(ASSETS, src)), src).toBe(true);
    // Only pages and sections that exist: no about-us or documentation pages, no social profiles; the legal documents are real pages
    expect(html).not.toMatch(/href="\/(polityka-cookies|o-nas|dokumentacja)"/);
    for (const slug of ['regulamin', 'polityka-prywatnosci', 'cookies', 'umowa-powierzenia']) expect(html).toContain(`<a href="/${slug}">`);
    expect(html).not.toMatch(/sf-social|do podłączenia/);
    expect(html).toContain('href="/cennik#porownanie"');
    expect(html).toContain('href="/szablony"');
    expect(html).toContain('href="/faq"');
    expect(html).toContain('href="https://panel.sklepo.pl/rejestracja"');
    expect(html).toContain('href="https://panel.sklepo.pl/logowanie"');
    for (const id of ['funkcje', 'platforma', 'rozwoj', 'integracje', 'wsparcie', 'cennik']) expect(html).toContain(`id="${id}"`);
    expect(html).not.toContain('id="szablony"');
    expect(html).not.toMatch(/#szablony"/);
    // Next steps (sign-up, plans, migration via the contact form) and support (help centre, contact, blog),
    // without plan names that do not exist
    expect(html).toContain('href="/kontakt?temat=MIGRATION#formularz"');
    for (const href of ['/faq', '/kontakt', '/blog']) expect(html).toContain(`href="${href}"`);
    expect(html).not.toMatch(/Sklepoo Start|Grow &amp; Scale|Od pierwszego produktu/);
    // Nothing from the mock-up: no placeholders, no demo notes, no inline scripts, no example prices
    expect(html).not.toMatch(/logo 0\d|Do ustalenia|demonstracyjn|do uzupełnienia|49 zł|149 zł|399 zł/i);
    expect(html).not.toMatch(/<script>(?!<\/script>)/);
  });

  it('scroll motion: counts up only real numbers, keeps their format, and every reveal target exists on the home page', () => {
    expect(countParts('01')).toEqual({ n: 1, pad: 2, rest: '' });
    expect(countParts('24/7')).toEqual({ n: 24, pad: 2, rest: '/7' });
    expect(countParts('360°')).toEqual({ n: 360, pad: 3, rest: '°' });
    expect(countParts('0')).toBeNull();
    expect(countParts('Bez limitu')).toBeNull();
    const html = renderLanding({ plans: PLANS, templates: TPL, panelUrl: 'https://panel.sklepo.pl', cssVersion: 'x', origin: 'https://sklepo.pl' });
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const homeOnly = ['.v-pc-intro>*', '.v-pc-section-title', '.v-pc-caption'];
    for (const sel of REVEAL_SELECTOR.split(', ').filter((x) => !homeOnly.includes(x))) expect(doc.querySelector(sel), sel).not.toBeNull();
  });

  it('header as in the v18 design: two menus, blog/pricing/contact, a Menu list below 1200 px, only links that exist', () => {
    const html = renderLanding({ plans: PLANS, templates: TPL, panelUrl: 'https://panel.sklepo.pl', cssVersion: 'x', origin: 'https://sklepo.pl' });
    const header = html.slice(html.indexOf('<header class="hdr v-site-nav">'), html.indexOf('</header>'));
    expect(header).toContain('<summary>Sklep internetowy</summary>');
    expect(header).toContain('<summary>Możliwości</summary>');
    expect(header).toContain('<a href="/szablony">Szablony sklepu</a>');
    expect(header).toContain('<a href="/blog">Blog</a><a href="/cennik">Cennik</a><a href="/kontakt">Kontakt</a>');
    expect(header).toContain('<a class="v-nav-cta" href="https://panel.sklepo.pl/rejestracja">Wypróbuj za darmo</a>');
    expect(header).toContain('<summary class="v-menu-toggle">Menu</summary>');
    // Every page has this header
    for (const page of ['cennik', 'kontakt', 'szablony', 'faq', 'blog'] as const) {
      expect(renderLanding({ page, plans: PLANS, templates: TPL, panelUrl: '', cssVersion: 'x', origin: 'x', articles: [] } as Parameters<typeof renderLanding>[0])).toContain('<header class="hdr v-site-nav">');
    }
    const ids = [...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
    for (const [, href] of header.matchAll(/href="([^"]+)"/g)) {
      if (href.startsWith('https://panel.sklepo.pl/')) continue;
      if (href.startsWith('#')) { expect(ids, href).toContain(href.slice(1)); continue; }
      if (!audiences.some(a => href === a.path) && !capabilities.some(c => href === `/funkcje/${c.slug}`)) expect(href).toMatch(/^\/(szablony(#katalog)?|funkcje(#[a-z]+)?|integracje(#[a-z]+)?|cennik(#porownanie)?|blog|kontakt|pomoc|faq(#marketing)?|blog\/jak-przeniesc-sklep-internetowy)?$/);
    }
    // v32 mega menus: pictures that exist, and only things the platform does (no automations or e-mail campaigns yet)
    for (const [, src] of header.matchAll(/src="\/_sklepo\/(mega\/[^"]+)"/g)) expect(existsSync(join(ASSETS, src)), src).toBe(true);
    expect(header.match(/class="v-mega"/g)).toHaveLength(2);
    expect(header).not.toContain('Dla kogo');
    expect(header).toContain(`${TEMPLATES.length} szablonów z podglądem na żywo`);
    expect(header).not.toMatch(/Automatyzacje|E-mail marketing|wiosna/);
    // No "about us" page, sustainability claims or custom domains (still being prepared) in the menus
    expect(header).not.toMatch(/o-nas|Zrównoważony|Domeny/);
  });

  it('links to sections of the home page ("/#…") from every other page lead to sections that exist', () => {
    const home = renderLanding({ plans: PLANS, templates: TPL, panelUrl: '', cssVersion: 'x', origin: 'x' });
    const ids = new Set([...home.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]));
    for (const page of ['cennik', 'kontakt', 'szablony', 'faq', 'blog'] as const) {
      const html = renderLanding({ page, plans: PLANS, templates: TPL, panelUrl: '', cssVersion: 'x', origin: 'x', articles: [] } as Parameters<typeof renderLanding>[0]);
      for (const [, id] of html.matchAll(/href="\/#([^"]+)"/g)) expect(ids.has(id), `${page}: /#${id}`).toBe(true);
    }
  });

  it('shows three public offers in catalogue order and highlights the middle plan', () => {
    const plans = { ...PLANS, plans: ['Starter', 'Business', 'Professional', 'Extra'].map(name => ({
      ...PLANS.plans[0], code: name.toUpperCase(), name,
    })) };
    const html = renderLanding({ plans, templates: TPL, panelUrl: '', cssVersion: 'x', origin: 'https://sklepo.pl' });
    const section = new DOMParser().parseFromString(html, 'text/html').querySelector('#cennik')!;
    expect(Array.from(section.querySelectorAll('.sheet h3'), h => h.textContent)).toEqual(['Starter', 'Business', 'Professional']);
    expect(section.querySelector('.featured h3')?.textContent).toBe('Business');
    expect(section.querySelectorAll('.v-plan-price')).toHaveLength(3);
  });

  it('without the plan list it links to the panel instead of showing prices, and makes no fee claim', () => {
    const html = renderLanding({ plans: null, templates: TPL, panelUrl: 'https://panel.sklepo.pl', cssVersion: 'x', origin: 'https://sklepo.pl' });
    expect(html).toContain('Aktualne plany i ceny zobaczysz');
    expect(html).not.toContain('bez prowizji');
    expect(html).not.toContain('class="v-plan-price"');
  });

  it('on the panel origin links stay relative, and a signed-in merchant gets a link to the panel', () => {
    const html = renderLanding({ plans: PLANS, templates: TPL, panelUrl: '', cssVersion: 'x', origin: 'http://localhost:4200', signedIn: true });
    expect(html).toContain('href="/start"');
    expect(html).toContain('Twój panel');
    expect(html).not.toContain('Zaloguj się</a>');
    expect(html).toContain('href="/rejestracja"');
  });

  it('lists exactly the template packages (the panel shows the same list)', () => {
    const packages = [...loadAll().values()].map((p) => ({ code: p.code.toLowerCase(), name: p.name, description: p.description }))
      .sort((a, b) => a.code.localeCompare(b.code));
    expect([...TEMPLATES].sort((a, b) => a.code.localeCompare(b.code))).toEqual(packages);
  });

  it('black pricing page: monthly/yearly switch, plan cards and the detailed comparison from the plan catalogue', () => {
    const plans = { ...PLANS, entitlements: [...PLANS.entitlements, { key: 'marketing.tools', label: 'Narzędzia marketingowe', kind: 'FEATURE' as const },
      { key: 'themes.premium', label: 'Motywy premium', kind: 'FEATURE' as const }, { key: 'ai.monthly_credits', label: 'Kredyty AI miesięcznie', kind: 'LIMIT' as const }],
      plans: [{ ...PLANS.plans[0], entitlements: { ...PLANS.plans[0].entitlements, 'marketing.tools': 'false', 'themes.premium': 'true', 'ai.monthly_credits': '100' } }] };
    const html = renderLanding({ page: 'cennik', plans, templates: TPL, panelUrl: '', cssVersion: 'x', origin: 'http://localhost:4200' });
    // The switch: both periods in data attributes, monthly shown without a script; the saving is computed, not invented
    expect(html).toContain('data-billing="year"');
    expect(html).toContain('oszczędź do 16%');
    expect(html).toContain('Oszczędzasz 158\u00a0zł rocznie');
    expect(html).not.toContain('class="difference-switch"');
    const catalog = { ...plans, plans: ['Starter', 'Business', 'Professional', 'Extra'].map((name, i) => ({
      ...plans.plans[0], name, entitlements: { ...plans.plans[0].entitlements, 'products.max': String(100 * (i + 1)) },
    })) };
    const full = renderLanding({ page: 'cennik', plans: catalog, templates: TPL, panelUrl: '', cssVersion: 'x', origin: 'https://sklepo.pl' });
    const pricing = new DOMParser().parseFromString(full, 'text/html');
    expect(pricing.querySelectorAll('.v-pc-plan')).toHaveLength(3);
    expect(pricing.querySelector('.v-pc-featured h2')?.textContent).toBe('Business');
    expect(pricing.querySelectorAll('.v-pc-th-name')).toHaveLength(4);
    expect(pricing.querySelector('.difference-switch input:checked')).not.toBeNull();
    expect(pricing.querySelector('.same')).not.toBeNull();
    expect(html).toContain('<span class="v-pc-amount" data-month="79" data-year="65,83">79</span>');
    expect(html).toContain('data-year="790\u00a0zł netto + 23% VAT · płatne raz w roku"');
    expect(html).toContain('<span class="v-pc-tick" aria-hidden="true">✓</span>Do 100 produktów');
    const table = html.slice(html.indexOf('<table class="v-pc-table">'), html.indexOf('</table>'));
    expect(table).toContain('<div class="v-pc-th-label">Funkcje i limity</div>');
    expect(table).toContain('<div class="v-pc-th-name">Starter</div>');
    expect(table).toContain('790\u00a0zł<small>65,83\u00a0zł / mies.</small>');
    expect(table).toContain('158\u00a0zł'); // saved per year
    expect(table).toContain('Bez prowizji');
    expect(table).toContain('Bez limitu'); // orders fair use -1
    // A marketing tool follows the catalogue entry: off in this plan
    expect(table).toMatch(/Kody rabatowe<\/th><td><span class="v-pc-no"/);
    expect(table).not.toContain('Motywy premium');
    expect(table).not.toContain('Kredyty AI');
    expect(table).toContain('Opisy produktów z AI miesięcznie');
    expect(html).toContain('<span class="v-pc-tick" aria-hidden="true">✓</span>100 opisów produktów z AI miesięcznie');
    expect(html).not.toContain('Motywy premium');
    const none = renderLanding({ page: 'cennik', plans: null, templates: TPL, panelUrl: '', cssVersion: 'x', origin: 'x' });
    expect(none).not.toContain('<table');
    expect(none).not.toContain('data-billing');
    // Nothing from the mock-up: no example prices or "proposal" notes, no own-domain chip
    expect(html).not.toMatch(/Przykładowa oferta|propozycję|Własna domena<\/span>|49 zł|149 zł/);
    // The page of its own: title, canonical address, current menu item, section links back to the home page
    expect(html).toContain('<title>Cennik — plany sklepu internetowego | Sklepoo</title>');
    expect(html).toContain('<link rel="canonical" href="http://localhost:4200/cennik">');
    expect(html).toContain('<a href="/cennik" aria-current="page">Cennik</a>');
    expect(html).toContain('href="/faq#plany"');
    expect(html).not.toMatch(/href="#(faq|platforma|szablony)"/);
    expect(html).toContain('Masz pytania?');
    expect(html).toContain('Niższy plan zaczyna obowiązywać od końca opłaconego okresu');
    expect(html).not.toContain('fakturę VAT');
  });

  it('contact page: a real form for POST /api/v1/contact, topics of the API, no links to pages that do not exist', () => {
    const html = renderLanding({ page: 'kontakt', plans: PLANS, templates: TPL, panelUrl: 'https://panel.sklepo.pl', cssVersion: 'x', origin: 'https://sklepo.pl', topic: 'MIGRATION' });
    expect(html).toContain('<title>Kontakt — porozmawiajmy o Twoim sklepie | Sklepoo</title>');
    expect(html).toContain('<form class="v-ct-form" data-contact novalidate>');
    expect(html).toContain('id="formularz"');
    // The design's topics lead to the form with the topic chosen; company and store address are optional
    expect(html).toContain('<a class="v-ct-topic" href="/kontakt?temat=MIGRATION#formularz" data-topic="MIGRATION" aria-current="true">');
    expect(html).toContain('name="company"');
    expect(html).toContain('name="acknowledge" required');
    expect(html).not.toMatch(/demo|nie są przesyłane|demonstracyjn/i);
    expect(html).toContain('<option value="MIGRATION" selected>Migracja sklepu</option>');
    for (const t of ['OFFER', 'SUPPORT', 'MIGRATION', 'PARTNERSHIP', 'OTHER']) expect(html).toContain(`value="${t}"`);
    expect(html).toContain('name="website" tabindex="-1"'); // honeypot
    expect(html).not.toContain('data-captcha'); // protection off: no widget
    expect(html).toContain('<a href="/kontakt" aria-current="page">Kontakt</a>');
    expect(html).not.toMatch(/href="\/(o-nas|dokumentacja)"/);
    expect(html).not.toMatch(/<script>(?!<\/script>)/);
    const protectedForm = renderLanding({ page: 'kontakt', plans: null, templates: TPL, panelUrl: '', cssVersion: 'x', origin: 'x', captchaSiteKey: '0x4AAA"<' });
    expect(protectedForm).toContain('data-captcha="0x4AAA&quot;&lt;"');
    expect(renderLanding({ page: 'kontakt', plans: null, templates: TPL, panelUrl: '', cssVersion: 'x', origin: 'x', topic: '"><b>' }))
      .toContain('<option value="OFFER" selected>');
  });

  it('renders navigable instructions and real screenshot files for every service', () => {
    for (const service of SERVICES) {
      const html = renderLanding({ page: 'integracje', service, templates: [], plans: null, panelUrl: '', cssVersion: 'x', origin: 'https://sklepo.pl' });
      const doc = new DOMParser().parseFromString(html, 'text/html');
      const steps = doc.querySelectorAll('#konfiguracja ol > li');
      expect(steps.length, service.name).toBeGreaterThanOrEqual(3);
      for (const link of doc.querySelectorAll('#konfiguracja nav a')) {
        expect(doc.querySelector(link.getAttribute('href')!)).not.toBeNull();
      }
      const images = doc.querySelectorAll<HTMLImageElement>('.guide-shot img');
      expect(images.length, service.name).toBeGreaterThan(0);
      const sources = doc.querySelectorAll<HTMLAnchorElement>('.guide-figure figcaption a');
      expect(sources.length, service.name).toBeGreaterThan(0);
      for (const source of sources) {
        expect(source.href).toMatch(/^https:\/\//);
        expect(source.rel).toContain('noopener');
      }
      if (service.icon === 'inpost') {
        expect(sources.length).toBe(5);
        expect(doc.querySelector('#konfiguracja')?.textContent).toContain('Pokaż token');
      }
      if (service.icon === 'apaczka') expect(doc.body.textContent).toContain('Klucz wyświetla się tylko raz');
      if (service.icon === 'tpay') expect(doc.body.textContent).toContain('Dodaj nowy klucz');
      for (const image of images) {
        const src = image.getAttribute('src')!;
        expect(image.parentElement?.getAttribute('href')).toBe(src);
        expect(image.height).toBeGreaterThan(0);
        expect(existsSync(join(ASSETS, src.replace('/_sklepo/', ''))), src).toBe(true);
      }
    }
  });

  it('links each template and service to a canonical page in the sitemap', () => {
    const base = { templates: TEMPLATES, plans: null, panelUrl: '', cssVersion: 'x', origin: 'https://sklepo.pl' };
    const xml = platformSitemap(base.origin, []);
    expect(SERVICES.map(s => s.icon).sort()).toEqual(WALL_LOGOS.map(s => s.icon).sort());
    for (const page of ['szablony', 'integracje'] as const) {
      const list = renderLanding({ ...base, page });
      const missing = renderLanding({ ...base, page, template: null, service: null });
      expect(missing).toContain('name="robots" content="noindex"');
      const items = page === 'szablony' ? TEMPLATES.map(template => ({ code: template.code, template }))
        : SERVICES.map(service => ({ code: service.icon, service }));
      for (const item of items) {
        const path = `/${page}/${item.code}`;
        expect(list).toContain(`href="${path}"`);
        expect(xml).toContain(`<loc>${base.origin}${path}</loc>`);
        expect(renderLanding({ ...base, page, ...item })).toContain(`rel="canonical" href="${base.origin}${path}"`);
      }
    }
    const features = renderLanding({ ...base, page: 'funkcje' });
    const integrations = renderLanding({ ...base, page: 'integracje' });
    for (const [, page, id] of features.matchAll(/href="\/(funkcje|integracje)#([^"]+)"/g)) {
      expect(page === 'funkcje' ? features : integrations).toContain(`id="${id}"`);
    }
  });

  it('templates page: only the real template packages, filtered by the industries they declare', () => {
    const html = renderLanding({ page: 'szablony', plans: null, templates: TEMPLATES, panelUrl: '', cssVersion: 'x', origin: 'https://sklepo.pl' });
    expect(html).toContain('<title>Szablony sklepów internetowych | Sklepoo</title>');
    for (const t of TEMPLATES) expect(html).toContain(`/_sklepo/szablony/${t.code}.webp`);
    expect(html).toContain('<a href="/szablony" aria-current="page">Szablony sklepu</a>');
    const dom = renderLanding({ page: 'szablony', filter: 'dom', plans: null, templates: TEMPLATES, panelUrl: '', cssVersion: 'x', origin: 'x' });
    // ?branza=dom: the industry ticked, cards of other industries hidden until the filters change
    expect(dom).toContain('<input type="checkbox" data-tpl-cat value="dom" checked>');
    expect(dom).toMatch(/data-name="Nordivo"[^>]*data-cats="[^"]*dom[^"]*" data-style="Minimalistyczny">/);
    expect(dom).toMatch(/data-name="Velmira"[^>]*hidden>/);
    expect(dom).toContain(`1 z ${TEMPLATES.length} szablonów`);
    // Search, filters and sorting (shared by the page script and the panel)
    const items = TEMPLATES.map((t, i) => ({ name: t.name, search: searchText(t.name + ' ' + t.description), cats: [], style: TEMPLATE_DETAILS[t.code].style, order: i }));
    expect(filterTemplates(items, 'Kosmetykami', [], [], 'featured').visible).toEqual(TEMPLATES.map((t) => t.code === 'velmira'));
    expect(filterTemplates(items, '', [], ['Elegancki'], 'featured').visible.filter(Boolean).length).toBe(1);
    expect(filterTemplates(items, '', [], [], 'za').order.map((i) => items[i].name)).toEqual([...TEMPLATES.map((t) => t.name)].sort((a, b) => b.localeCompare(a, 'pl')));
    expect(html).not.toMatch(/Studio|Bloom|Circuit|demonstracyjn|koncepcj/);
  });

  it('templates page: each card opens the template demo on demo.<platform domain>, sign-up stays one click away', () => {
    const html = renderLanding({ page: 'szablony', plans: null, templates: TEMPLATES, panelUrl: '', cssVersion: 'x', origin: 'https://sklepo.pl', demoUrl: 'https://demo.sklepo.pl' });
    for (const t of TEMPLATES) {
      expect(html).toContain(`<a class="v-tpl-demo" href="https://demo.sklepo.pl/?szablon=${t.code.toUpperCase()}" target="_blank" rel="noopener" data-tpl-preview="${t.code}"`);
      expect(html).toContain(`aria-label="Zobacz demo sklepu w szablonie ${t.name}"`);
    }
    // The preview dialog (desktop / phone) and sign-up one click away
    expect(html).toContain('<dialog class="v-tpl-preview" data-tpl-dialog');
    expect(html).toContain('href="/rejestracja">Wybierz szablon</a>');
    expect(demoHost('Sklepo.pl')).toBe('demo.sklepo.pl');
    expect(isPlatformHost('demo.sklepo.pl', 'sklepo.pl')).toBe(false);
    // Without a demo host the cards link to template details
    const plain = renderLanding({ page: 'szablony', plans: null, templates: TEMPLATES, panelUrl: '', cssVersion: 'x', origin: 'x' });
    expect(plain).not.toContain('?szablon=');
    expect(plain).not.toContain('data-tpl-dialog');
  });

  it('blog without articles: an honest empty state, no invented articles', () => {
    const html = renderLanding({ page: 'blog', articles: [], plans: null, templates: TPL, panelUrl: '', cssVersion: 'x', origin: 'https://sklepo.pl' });
    expect(html).toContain('<h1>Blog</h1>');
    expect(html).toContain('Pierwsze poradniki są w przygotowaniu.');
    expect(html).not.toContain('class="v-bl-post');
    // No newsletter form from the mock-up: Sklepoo has no newsletter of its own
    expect(html).not.toMatch(/bl-news|type="email"|Zapisz się/);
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
    const doc = new DOMParser().parseFromString(list, 'text/html');
    const visiblePosts = () => Array.from(doc.querySelectorAll('.v-bl-grid article:not([hidden]) h3 a'), a => a.getAttribute('href'));
    expect(visiblePosts()).toEqual(['/blog/seo']);
    filterBlog(doc, 'zalozyc');
    expect(visiblePosts()).toEqual(['/blog/jak-zalozyc-sklep']);
    filterBlog(doc, '');
    expect(visiblePosts()).toEqual(['/blog/seo']);
    const marketing = renderLanding({ page: 'blog', category: 'marketing', articles: [base, other], plans: null, templates: TPL, panelUrl: '', cssVersion: 'x', origin: 'x' });
    expect(marketing).toContain('href="/blog/seo"');
    expect(marketing).not.toContain('href="/blog/jak-zalozyc-sklep"');

    const body = '## Zacznij od pomysłu\n\nTekst z [cennikiem](/cennik) i <script>alert(1)</script>.\n\n- [zły](javascript:alert(1))\n\n## Zacznij od pomysłu';
    const { words: _words, ...fields } = base; // the API's full article carries no word count
    const html = renderLanding({ page: 'artykul', article: { ...fields, body, seoTitle: null, seoDescription: null }, others: [base, other],
      plans: null, templates: TPL, panelUrl: '', cssVersion: 'x', origin: 'https://sklepo.pl' });
    expect(html).toContain('<title>Jak założyć &lt;sklep&gt;? | Sklepoo</title>');
    expect(html).toContain('<link rel="canonical" href="https://sklepo.pl/blog/jak-zalozyc-sklep">');
    expect(html).toContain('<h2 id="s-zacznij-od-pomyslu">');
    // Reading progress: a bar under the header and one in the table of contents (filled by landing.js), only on articles
    expect(html).toContain('<div class="read-bar" aria-hidden="true"><span data-read-bar></span></div></header>');
    expect(html).toContain('<aside class="v-bl-toc" data-toc>');
    const articleDoc = new DOMParser().parseFromString(html, 'text/html');
    expect(articleDoc.querySelector<HTMLDetailsElement>('[data-toc] details')?.open).toBe(true);
    expect(articleDoc.querySelector('[data-prose] .v-bl-about')).toBeNull();
    expect(articleDoc.querySelector('.story-credits [data-copy-link]')).not.toBeNull();
    const share = articleDoc.querySelector('[data-share-url]')!;
    expect(share.getAttribute('data-share-url')).toBe('https://sklepo.pl/blog/jak-zalozyc-sklep');
    expect(share.querySelector('[data-instagram]')).not.toBeNull();
    expect(share.querySelectorAll('a')).toHaveLength(5);
    for (const link of Array.from(share.querySelectorAll('a'))) {
      expect(decodeURIComponent(link.href)).toContain('https://sklepo.pl/blog/jak-zalozyc-sklep');
      expect(link.hasAttribute('aria-label')).toBe(true);
    }
    expect(html).toContain('<div class="v-bl-prose" data-prose>');
    expect(html.match(/data-read-bar/g)).toHaveLength(2);
    expect(html).toContain('<small data-read-pct>0%</small>');
    expect(list).not.toContain('data-read-bar');
    expect(html).toContain('<h2 id="s-zacznij-od-pomyslu-2">');
    expect(html).toContain('<a href="#s-zacznij-od-pomyslu">Zacznij od pomysłu</a>');
    expect(html).toContain('<a href="/cennik">cennikiem</a>');
    expect(html).not.toContain('<script>alert');
    expect(html).not.toContain('href="javascript:');
    expect(html).toContain('1 grudnia 2026');
    expect(html).toContain('<span>1 min czytania</span>');
    // Structured data for Google (author, dates, breadcrumbs) — with "<" escaped inside the script
    expect(html).toContain('"@type":"BlogPosting"');
    expect(html).toContain('"author":{"@type":"Organization","name":"Redakcja Sklepoo"');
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

  it('blog list: ten articles a page, real page addresses, a pager with the page counter', () => {
    const mk = (i: number) => ({ id: String(i), slug: `poradnik-${i}`, title: `Poradnik ${i}`, excerpt: 'x', category: 'START' as const, cover: null,
      featured: i === 0, publishedAt: '2026-12-01T10:00:00Z', updatedAt: null, words: 10 });
    const articles = Array.from({ length: 22 }, (_, i) => mk(i)); // 1 featured + 21 listed → 3 pages
    const base = { page: 'blog' as const, articles, plans: null, templates: TPL, panelUrl: '', cssVersion: 'x', origin: 'https://sklepo.pl' };
    const first = renderLanding(base);
    expect(first).toContain('<section class="v-bl-feature v-bl-plain" aria-label="Wyróżniony artykuł">');
    expect(first.match(/<article class="v-bl-post v-bl-plain" data-page="1" data-search/g)).toHaveLength(10);
    expect(first.match(/data-page="2" hidden/g)).toHaveLength(10);
    expect(first).toContain('Wyświetlono 10 z 21 artykułów');
    expect(first.match(/data-page="3" hidden/g)).toHaveLength(1);
    expect(first).toContain('<a href="/blog#artykuly" aria-current="page" aria-label="Strona 1">1</a>');
    expect(first).toContain('<a class="pager-arrow next" href="/blog?strona=2#artykuly" rel="next" aria-label="Następna strona">');
    expect(first).toContain('Strona <b>1</b> z <b>3</b><span> · artykuły 1–10 z 21</span>');
    expect(first).toContain('<link rel="canonical" href="https://sklepo.pl/blog">');
    const third = renderLanding({ ...base, pageNo: '3' });
    expect(third).not.toContain('v-bl-feature');
    expect(third).toContain('<article class="v-bl-post v-bl-plain" data-page="3" data-search');
    expect(third).toContain('artykuły 21–21 z 21');
    expect(third).toContain('Wyświetlono 1 z 21 artykułów');
    expect(third).toContain('<link rel="canonical" href="https://sklepo.pl/blog?strona=3">');
    expect(third).toContain('<title>Blog e-commerce — poradniki o sprzedaży online — strona 3 | Sklepoo</title>');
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
    expect(list).toContain('<article class="v-bl-post v-bl-plain"');
    expect(list).toContain('<section class="v-bl-feature v-bl-plain"');
    expect(list).not.toContain('cover-none');
    const xml = platformSitemap('https://sklepo.pl', [a]);
    expect(xml).toContain('<loc>https://sklepo.pl/cennik</loc>');
    expect(xml).toContain('<url><loc>https://sklepo.pl/blog/seo</loc><lastmod>2026-12-03</lastmod></url>');
  });

  it('help centre: questions grouped by topic, a search, FAQPage data and only links to pages that exist', () => {
    const html = renderLanding({ page: 'faq', plans: PLANS, templates: TPL, panelUrl: 'https://panel.sklepo.pl', cssVersion: 'x', origin: 'https://sklepo.pl' });
    expect(html).toContain('<title>Najczęściej zadawane pytania — centrum pomocy | Sklepoo</title>');
    expect(html).toContain('<link rel="canonical" href="https://sklepo.pl/faq">');
    expect(html).toContain('data-faq-search');
    expect(html).toContain('<div class="v15" id="top">');
    const help = new DOMParser().parseFromString(html, 'text/html');
    expect(help.querySelector('main h1')?.textContent).toBe('Jak możemy pomóc?');
    expect(help.querySelector('#szukaj')?.hasAttribute('data-faq-search')).toBe(true);
    for (const link of Array.from(help.querySelectorAll<HTMLAnchorElement>('.support-links a'))) {
      expect(help.getElementById(link.hash.slice(1))?.hasAttribute('data-faq-group')).toBe(true);
    }
    expect(help.querySelector('.v-fq-end a')?.getAttribute('href')).toBe('/kontakt?temat=SUPPORT#formularz');
    expect(html).toContain('data-faq-cat="start" aria-current="true"');
    expect(html).toContain('data-faq-expand');
    expect(html).toContain('data-faq-clear hidden');
    expect(html).not.toMatch(/projekt demonstracyjny|[^0-9]49 zł|149 zł|399 zł/);
    // The search text is free of diacritics ("paczkomaty", "lodz" find "Paczkomaty", "Łódź")
    expect(html).not.toMatch(/data-search="[^"]*[ąćęłńóśźż]/);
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
    for (const [, href] of html.matchAll(/href="(\/[^"#?]*)/g)) if (!audiences.some(a => href === a.path) && !capabilities.some(c => href === `/funkcje/${c.slug}`)) expect(href).toMatch(/^\/(|cennik|kontakt|szablony|integracje|funkcje|blog|pomoc|pomoc\/plany\/domena|faq|regulamin|polityka-prywatnosci|cookies|umowa-powierzenia|_sklepo\/.*|blog\/[a-z0-9-]+)$/);
    expect(platformSitemap('https://sklepo.pl', [])).toContain('<loc>https://sklepo.pl/faq</loc>');
    const withFee = renderLanding({ page: 'faq', plans: { ...PLANS, plans: [{ ...PLANS.plans[0], entitlements: { ...PLANS.plans[0].entitlements, 'fees.transaction_bps': '100' } }] }, templates: TPL, panelUrl: '', cssVersion: 'x', origin: 'x' });
    expect(withFee).not.toContain('Sklepoo nie pobiera prowizji');
    expect(withFee).not.toContain('Nie. Płacisz tylko abonament');
  });

  it('legal documents: real pages with the operator from configuration, missing details marked, never invented', () => {
    const op = { name: 'Sklepoo sp. z o.o.', address: 'ul. Przykładowa 1\n00-001 Warszawa', taxId: '5250000000', registry: 'KRS 0000000000', email: 'prawne@sklepo.pl', hostingProvider: 'Dostawca Chmury — region Warszawa', mailProvider: 'Dostawca Poczty — UE' };
    for (const page of ['regulamin', 'polityka-prywatnosci', 'cookies', 'umowa-powierzenia'] as const) {
      const html = renderLanding({ page, plans: PLANS, templates: TPL, panelUrl: 'https://panel.sklepo.pl', cssVersion: 'x', origin: 'https://sklepo.pl', operator: op });
      expect(html).toContain(`<link rel="canonical" href="https://sklepo.pl/${page}">`);
      expect(html).toContain('<header class="hdr v-site-nav">');
      // Side list of all four documents, this one marked; a table of contents with anchors that exist
      expect(html).toContain(`<a href="/${page}" aria-current="page"><span>`);
      const ids = new Set([...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]));
      const toc = [...html.matchAll(/<li><a href="#(s-[^"]+)">/g)].map((m) => m[1]);
      expect(toc.length).toBeGreaterThan(4);
      for (const id of toc) expect(ids.has(id), id).toBe(true);
      // Operator from configuration, address on one line, the e-mail as a link
      expect(html).toContain('Sklepoo sp. z o.o.');
      expect(html).toContain('<a href="mailto:prawne@sklepo.pl"');
      expect(html).not.toContain('Wersja robocza');
      // Links stay on pages that exist
      for (const [, href] of html.matchAll(/href="(\/[^"#?]*)/g)) if (!audiences.some(a => href === a.path) && !capabilities.some(c => href === `/funkcje/${c.slug}`)) expect(href).toMatch(/^\/(|cennik|kontakt|szablony|integracje|funkcje|blog|pomoc|pomoc\/plany\/domena|faq|regulamin|polityka-prywatnosci|cookies|umowa-powierzenia|_sklepo\/.*)$/);
    }
    const terms = renderLanding({ page: 'regulamin', plans: PLANS, templates: TPL, panelUrl: '', cssVersion: 'x', origin: 'x', operator: op });
    expect(terms).toContain('ul. Przykładowa 1, 00-001 Warszawa');
    expect(terms).toContain('NIP 5250000000, KRS 0000000000');
    expect(terms).toContain('<title>Regulamin platformy | Sklepoo</title>');
    // Facts of the platform: 7 days of grace, read-only panel and closed store after that, version accepted at sign-up
    expect(terms).toContain('Sklep działa nadal przez 7 dni');
    expect(terms).toContain('Sklep przestaje przyjmować nowe zamówienia');
    expect(terms).toContain('2026-11');
    // Only the cookies the platform really sets; no consent banner is claimed and no tracking
    const cookies = renderLanding({ page: 'cookies', plans: PLANS, templates: TPL, panelUrl: '', cssVersion: 'x', origin: 'x', operator: op });
    for (const c of ['__Host-shopivo_session', '__Host-XSRF-TOKEN', 'sv-overview-period', 'Cloudflare Turnstile']) expect(cookies).toContain(c);
    expect(cookies).not.toMatch(/Google Analytics|_ga|Facebook Pixel|Meta Pixel/);
    // Nothing configured: every missing detail is a visible marker and the page says it is a draft
    const draft = renderLanding({ page: 'regulamin', plans: PLANS, templates: TPL, panelUrl: '', cssVersion: 'x', origin: 'x', operator: null });
    expect(draft).toContain('Wersja robocza.');
    expect(draft).toContain('<mark class="v-lg-missing" title="Do uzupełnienia">pełna nazwa firmy operatora</mark>');
    expect(draft).toContain('<mark class="v-lg-missing" title="Do uzupełnienia">NIP</mark>');
    expect(draft).not.toContain('[uzupełnij');
    // Configured values are escaped
    const hostile = renderLanding({ page: 'cookies', plans: PLANS, templates: TPL, panelUrl: '', cssVersion: 'x', origin: 'x', operator: { ...op, name: '<script>x</script>' } });
    expect(hostile).not.toContain('<script>x</script>');
    // Subprocessors from configuration in the privacy policy and the agreement
    const dpa = renderLanding({ page: 'umowa-powierzenia', plans: PLANS, templates: TPL, panelUrl: '', cssVersion: 'x', origin: 'x', operator: op });
    expect(dpa).toContain('Dostawca Chmury — region Warszawa — serwery');
    expect(dpa).toContain('Dostawca Poczty — UE — wysyłka');
    const noProviders = renderLanding({ page: 'polityka-prywatnosci', plans: PLANS, templates: TPL, panelUrl: '', cssVersion: 'x', origin: 'x', operator: { ...op, hostingProvider: null } });
    expect(noProviders).toContain('Wersja robocza.');
    const xml = platformSitemap('https://sklepo.pl', []);
    for (const p of ['regulamin', 'polityka-prywatnosci', 'cookies', 'umowa-powierzenia']) expect(xml).toContain(`<loc>https://sklepo.pl/${p}</loc>`);
  });

  it('says nothing about fees when a plan takes a share of sales', () => {
    const plans = { ...PLANS, plans: [{ ...PLANS.plans[0], entitlements: { ...PLANS.plans[0].entitlements, 'fees.transaction_bps': '100' } }] };
    const html = renderLanding({ plans, templates: TPL, panelUrl: 'https://panel.sklepo.pl', cssVersion: 'x', origin: 'https://sklepo.pl' });
    expect(html).not.toMatch(/prowizji/);
  });
});
