import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CONTRACT, CONTRACT_STAGE, REQUIRED_TEMPLATE_CODES, checkContract, checkPart, formatContract, formatReport } from './contract';
import { loadAll, loadShared, PLATFORM_SECTIONS, templatesDir } from './template-package';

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

  it('loads all registered templates', () => {
    expect([...packages.keys()].sort()).toEqual([...REQUIRED_TEMPLATE_CODES]);
  });

  for (const [code, pkg] of packages) {
    it(`${code}: has every part required at stage ${CONTRACT_STAGE}`, () => {
      const report = checkContract(pkg);
      expect(report.missing.map((r) => `${r.part.name} (${r.part.files.join(' | ')})`)).toEqual([]);
    });
  }

  it('tells a template’s own file from the shared fallback', () => {
    const velmira = packages.get('VELMIRA')!;
    const drawer = CONTRACT.find((p) => p.id === 'cart-drawer')!;
    for (const pkg of packages.values()) expect(checkPart(pkg, drawer), pkg.code).toMatchObject({ status: 'own', file: 'sections/cart-drawer.liquid' });
    // FAQ is owned; simulate a package which deliberately leaves it to the fallback.
    const sections = new Set(velmira.own.sections);
    sections.delete('main-faq');
    const fallback = { ...velmira, own: { ...velmira.own, sections } };
    expect(checkPart(velmira, CONTRACT.find((p) => p.id === 'faq')!).status).toBe('own');
    expect(checkPart(fallback, CONTRACT.find((p) => p.id === 'faq')!).status).toBe('shared');
    expect(checkPart(velmira, CONTRACT.find((p) => p.id === 'product-card')!).status).toBe('own');
  });

  it('a later stage turns the shared look into a required part', () => {
    const velmira = packages.get('VELMIRA')!;
    const sections = new Set(velmira.own.sections);
    sections.delete('main-faq');
    const faq = checkPart({ ...velmira, own: { ...velmira.own, sections } }, CONTRACT.find((p) => p.id === 'faq')!, 3);
    expect(faq).toMatchObject({ required: true, ok: false });
  });

  it('a template without its own panel gets the shared one, and from stage 2 that is a gap', () => {
    const velmira = packages.get('VELMIRA')!;
    const sections = new Set(velmira.own.sections);
    sections.delete('cart-drawer');
    const bare = { ...velmira, own: { ...velmira.own, sections } };
    const drawer = CONTRACT.find((p) => p.id === 'cart-drawer')!;
    expect(checkPart(bare, drawer, 1)).toMatchObject({ status: 'shared', ok: true });
    expect(checkContract(bare, 2).missing.map((r) => r.part.id)).toEqual(['cart-drawer']);
  });

  it('an own panel without the markup the runtime needs is only partly done', () => {
    const velmira = packages.get('VELMIRA')!;
    const sectionsMap = new Map(velmira.sections);
    const def = sectionsMap.get('cart-drawer')!;
    sectionsMap.set('cart-drawer', { ...def, source: def.source.replace('data-shop-drawer-root', 'data-x') });
    const r = checkPart({ ...velmira, sections: sectionsMap }, CONTRACT.find((p) => p.id === 'cart-drawer')!);
    expect(r).toMatchObject({ status: 'partial', ok: false, lacks: ['data-shop-drawer-root'] });
  });

  it('requires every file of a multi-piece feature, not just the first one', () => {
    const pkg = packages.get('VELMIRA')!;
    const part = CONTRACT.find((p) => p.id === 'blog')!;
    const snippets = new Set(pkg.own.snippets);
    for (const f of part.files) snippets.delete(f.slice('snippets/'.length, -'.liquid'.length));
    snippets.add('shop-blog-list');
    const incomplete = { ...pkg, own: { ...pkg.own, snippets } };
    expect(checkPart(incomplete, part, 3)).toMatchObject({
      status: 'partial', required: true, ok: false,
      lacks: ['snippets/shop-post-card.liquid', 'snippets/shop-article.liquid', 'snippets/shop-blog-filters.liquid'],
    });
    for (const f of part.files) snippets.add(f.slice('snippets/'.length, -'.liquid'.length));
    expect(checkPart(incomplete, part, 3)).toMatchObject({ status: 'own', ok: true });
  });

  it('every storefront component is local and each package delivers its own component CSS', () => {
    const css = new Set<string>();
    for (const pkg of packages.values()) {
      const owned = checkContract(pkg, 3).results.filter((r) => r.part.layer === 'A');
      expect(owned.every((r) => r.status === 'own'), pkg.code).toBe(true);
      expect(pkg.styles, pkg.code).toContain('component-base.css');
      expect(pkg.styles, pkg.code).toContain('components.css');
      const design = readFileSync(join(pkg.dir, 'components.css'), 'utf8');
      for (const marker of ['.shop-faq', '.shop-contact-page', '.shop-post', '.shop-option', '.shop-google', '.shop-release', '.shop-discount'])
        expect(design, pkg.code).toContain(marker);
      css.add(design);
    }
    expect(css.size).toBe(packages.size);
  });

  it('all themes use the same fixed platform checkout, confirmation and account screens', () => {
    const shared = loadShared(templatesDir());
    for (const pkg of packages.values()) {
      for (const name of PLATFORM_SECTIONS) {
        expect(pkg.own.sections.has(name), pkg.code).toBe(false);
        expect(pkg.sections.get(name)?.source, pkg.code).toBe(shared.sections.get(name)?.source);
      }
      const result = checkContract(pkg, 4);
      expect(result.results.filter((r) => r.part.layer === 'B').every((r) => r.status === 'platform'), pkg.code).toBe(true);
    }
    const p = packages.get('VELMIRA')!;
    const sections = new Map(p.sections);
    sections.delete('main-account');
    expect(checkContract({ ...p, sections }, 4).missing.map((r) => r.part.id)).toContain('checkout');
  });

  it('formats a Markdown report', () => {
    const md = formatReport([checkContract(packages.get('NORDIVO')!)]);
    expect(md).toContain('## Nordivo');
    expect(md).toContain('| Panel koszyka i ulubionych | A | własny | 2 |');
  });

  it('the shared panel has the markup the runtime needs', () => {
    const shared = loadShared(templatesDir());
    const src = shared.sections.get('cart-drawer')?.source ?? '';
    for (const m of CONTRACT.find((p) => p.id === 'cart-drawer')!.markup!) expect(src, m).toContain(m);
  });

  it('docs/TEMPLATE_CONTRACT.md is generated from the contract (npm run template:check -- --write)', () => {
    const doc = readFileSync(join(templatesDir()!, '..', 'docs', 'TEMPLATE_CONTRACT.md'), 'utf8');
    expect(doc.trim()).toBe(formatContract().trim());
  });
});
