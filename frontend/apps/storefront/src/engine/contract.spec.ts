import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CONTRACT, CONTRACT_STAGE, checkContract, checkPart, formatContract, formatReport } from './contract';
import { loadAll, templatesDir } from './template-package';

const packages = loadAll(templatesDir());

/** Template contract (silnik v3): the check every template must pass at the current stage of the plan. */
describe('template contract', () => {
  it('has unique ids and every part names its files or what draws it', () => {
    const ids = CONTRACT.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const p of CONTRACT) {
      expect(p.files.length > 0 || p.fallback === 'engine', p.id).toBe(true);
      for (const f of [...p.files, ...(p.legacy ?? [])]) expect(f, p.id).toMatch(/^(layout|sections|snippets)\/[a-z0-9-]+\.liquid(#.+)?$/);
    }
  });

  it('loads all six templates', () => {
    expect([...packages.keys()].sort()).toEqual(['AUTOMOTO', 'BAWILOO', 'DISTRICTSTUDIO', 'LULLORA', 'NORDIVO', 'VELMIRA']);
  });

  for (const [code, pkg] of packages) {
    it(`${code}: has every part required at stage ${CONTRACT_STAGE}`, () => {
      const report = checkContract(pkg);
      expect(report.missing.map((r) => `${r.part.name} (${r.part.files.join(' | ')})`)).toEqual([]);
    });
  }

  it('tells a template’s own file from the shared fallback and the engine', () => {
    const district = packages.get('DISTRICTSTUDIO')!;
    const velmira = packages.get('VELMIRA')!;
    const drawer = CONTRACT.find((p) => p.id === 'cart-drawer')!;
    // DISTRICT ships its own panel content, but the sliding shell is still drawn by the engine
    expect(checkPart(district, drawer)).toMatchObject({ status: 'partial', file: 'snippets/shop-drawer.liquid' });
    expect(checkPart(velmira, drawer).status).toBe('engine');
    // FAQ: no template has its own yet, the shared section is used
    expect(checkPart(velmira, CONTRACT.find((p) => p.id === 'faq')!).status).toBe('shared');
    expect(checkPart(velmira, CONTRACT.find((p) => p.id === 'product-card')!).status).toBe('own');
  });

  it('a later stage turns the shared look into a required part', () => {
    const velmira = packages.get('VELMIRA')!;
    const faq = checkPart(velmira, CONTRACT.find((p) => p.id === 'faq')!, 3);
    expect(faq).toMatchObject({ required: true, ok: false });
    expect(checkContract(velmira, 2).missing.map((r) => r.part.id)).toContain('cart-drawer');
  });

  it('formats a Markdown report', () => {
    const md = formatReport([checkContract(packages.get('NORDIVO')!)]);
    expect(md).toContain('## Nordivo');
    expect(md).toContain('| Panel koszyka i ulubionych | A | rysuje silnik | 2 |');
  });

  it('docs/TEMPLATE_CONTRACT.md is generated from the contract (npm run template:check -- --write)', () => {
    const doc = readFileSync(join(templatesDir()!, '..', 'docs', 'TEMPLATE_CONTRACT.md'), 'utf8');
    expect(doc.trim()).toBe(formatContract().trim());
  });
});
