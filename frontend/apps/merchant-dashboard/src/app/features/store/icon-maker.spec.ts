import { parse } from 'opentype.js';
import { describe, expect, it } from 'vitest';
import { ICON_COLORS, ICON_SYMBOLS, autoInk, buildIconSvg, cleanIconText, contrastRatio, initials, suggestIcons, type IconSpec } from './icon-maker';

// The panel's specs have no Node typings: the file system is reached through an untyped import (tests run in Node)
const fs: { readFileSync(p: string): Uint8Array } = await import('node:fs' as string);
const font = (file: string) => {
  const b = fs.readFileSync(`node_modules/@fontsource/inter/files/${file}`);
  return parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
};
const inter = [font('inter-latin-700-normal.woff'), font('inter-latin-ext-700-normal.woff')];
const base: IconSpec = { kind: 'text', text: 'B', symbol: 'bag', shape: 'rounded', bg: '#2563eb', bg2: null, fg: null, font: 'sans' };

describe('icon maker', () => {
  it('takes initials from the store name and keeps at most two letters or digits', () => {
    expect(initials('Bawiloo')).toBe('B');
    expect(initials('dom i ogród')).toBe('DI');
    expect(initials('łódzka pracownia')).toBe('ŁP');
    expect(initials('  ')).toBe('S');
    expect(cleanIconText('a<b>c')).toBe('AB');
    expect(cleanIconText('ś 1')).toBe('Ś1');
  });

  it('picks white or near-black letters by contrast, and every ready colour reads well', () => {
    expect(autoInk('#111827')).toBe('#ffffff');
    expect(autoInk('#f5efe6')).toBe('#111827');
    for (const c of ICON_COLORS) expect(contrastRatio(autoInk(c), c)).toBeGreaterThanOrEqual(3);
  });

  it('draws letters as outlines (Polish letters from the Latin Extended font) on the chosen shape', () => {
    const svg = buildIconSvg({ ...base, text: 'ŁS', shape: 'circle' }, { sans: inter })!;
    expect(svg).toMatch(/^<svg xmlns="http:\/\/www.w3.org\/2000\/svg" viewBox="0 0 512 512">/);
    expect(svg).toContain('<circle cx="256" cy="256" r="256" fill="#2563eb"/>');
    expect(svg).toMatch(/<path d="M[^"]+" fill="#ffffff"\/><\/svg>$/);
    expect(svg).not.toContain('<text');
  });

  it('adds a gradient and draws symbols; without fonts letters are not drawn yet', () => {
    const svg = buildIconSvg({ ...base, kind: 'symbol', symbol: 'diamond', bg2: '#1e3a8a' }, null)!;
    expect(svg).toContain('<linearGradient id="bg"');
    expect(svg).toContain('fill="url(#bg)"');
    expect(svg).toContain('scale(12.5)');
    expect(buildIconSvg(base, null)).toBeNull();
    expect(ICON_SYMBOLS.every((s) => s.glyph.length > 0)).toBe(true);
  });

  it('suggests six icons from the industry: initials and the industry symbol', () => {
    const s = suggestIcons('Kwiaciarnia Róża', 'GARDEN');
    expect(s).toHaveLength(6);
    expect(s[0].text).toBe('KR');
    expect(s.some((x) => x.kind === 'symbol' && x.symbol === 'flower')).toBe(true);
    expect(s.every((x) => buildIconSvg(x, { sans: inter, serif: inter, round: inter }) !== null)).toBe(true);
  });
});
