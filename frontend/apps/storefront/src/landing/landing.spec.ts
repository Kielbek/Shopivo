import { TEMPLATES } from '@shopivo/landing';
import { loadAll } from '../engine/template-package';
import { isPlatformHost, renderLanding } from './landing';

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
    expect(html).toContain('/_sklepo/szablony/velmira.webp');
    expect(html).toContain('/_sklepo/branze/moda.webp');
    expect(html).toContain('href="#branza-elektronika"');
    expect(html).toContain('Wsparcie i rozwój');
    // Only sections that exist: no help centre, blog or legal pages that the platform does not have
    expect(html).not.toMatch(/href="\/(pomoc|blog|regulamin|kontakt)"/);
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
    const html = renderLanding({ plans, templates: TPL, panelUrl: '', cssVersion: 'x', origin: 'http://localhost:4200' });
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
    expect(renderLanding({ plans: null, templates: TPL, panelUrl: '', cssVersion: 'x', origin: 'x' })).not.toContain('<table>');
  });

  it('says nothing about fees when a plan takes a share of sales', () => {
    const plans = { ...PLANS, plans: [{ ...PLANS.plans[0], entitlements: { ...PLANS.plans[0].entitlements, 'fees.transaction_bps': '100' } }] };
    const html = renderLanding({ plans, templates: TPL, panelUrl: 'https://panel.sklepo.pl', cssVersion: 'x', origin: 'https://sklepo.pl' });
    expect(html).not.toMatch(/prowizji/);
  });
});
