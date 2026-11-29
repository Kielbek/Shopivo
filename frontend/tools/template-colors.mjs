// Makes a template's colours editable, so the merchant can recolour the whole store from a few roles.
//
// template.json "colors": [{ id, label, default, hexes, vars }] lists the roles ("Tekst", "Kolor główny"…) and the
// colours that are exactly that role. In the template's CSS (and inline style attributes of its Liquid):
//  - a colour listed under a role becomes var(--c-<id>,<original>);
//  - any other colour close in hue to a role becomes a shade of it, var(--c-<id>-<n>,<original>), recorded in
//    template.json "shades" as { var, role, toward: "black" | "white", amount } — when the role is recoloured the store
//    computes the shade with color-mix, so gradients, hovers and tints keep their relation to the new colour.
// Until a colour is chosen everything renders with the original values. Selectors (\#… in compiled class names) and
// existing fallbacks are left alone; the script is idempotent.
//
// Usage: node tools/template-colors.mjs [bawiloo,velmira]
import { readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'templates');
const only = process.argv[2]?.split(',');

// sRGB hex → OKLab
function oklab(hex) {
  const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const [r, g, b] = [1, 3, 5].map((i) => lin(parseInt(hex.slice(i, i + 2), 16)));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return { L: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, a: 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    b: 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s };
}
const chroma = (c) => Math.hypot(c.a, c.b);

/** The role a colour is a shade of (same hue family), and how to mix the role towards black or white to get it. */
function shadeOf(hex, roles) {
  const c = oklab(hex);
  let best = null;
  for (const r of roles) {
    if (r.id === 'page') continue;
    const d = oklab(r.default);
    const neutral = chroma(c) < 0.025 && chroma(d) < 0.025;
    const dist = neutral ? Math.abs(c.L - d.L) * 0.5 : Math.hypot(c.a - d.a, c.b - d.b) + Math.abs(chroma(c) - chroma(d)) * 0.5;
    const limit = neutral ? 0.2 : 0.045;
    if ((chroma(c) < 0.025) !== (chroma(d) < 0.025)) continue;
    if (dist < limit && (!best || dist < best.dist)) best = { role: r.id, dist, d };
  }
  if (!best) return null;
  const { d } = best;
  if (Math.abs(c.L - d.L) < 0.01) return { role: best.role, toward: 'black', amount: 100 };
  // in OKLab, mixing with black scales L; with white moves it towards 1
  const toward = c.L < d.L ? 'black' : 'white';
  const p = toward === 'black' ? c.L / d.L : (1 - c.L) / (1 - d.L);
  return { role: best.role, toward, amount: Math.max(1, Math.min(100, Math.round(p * 100))) };
}

let changed = 0;
for (const name of readdirSync(root).filter((d) => !d.startsWith('_') && existsSync(join(root, d, 'template.json')))) {
  if (only && !only.includes(name)) continue;
  const manifestFile = join(root, name, 'template.json');
  const manifest = JSON.parse(readFileSync(manifestFile, 'utf8'));
  if (!manifest.colors) continue;
  const exact = new Map();
  for (const c of manifest.colors) for (const h of c.hexes) if (h !== '#ffffff') exact.set(h.toLowerCase(), c.id);
  const shades = new Map((manifest.shades ?? []).map((s) => [s.original, s]));
  const counters = {};
  for (const s of shades.values()) counters[s.role] = Math.max(counters[s.role] ?? 0, Number(s.var.split('-').pop()));
  // a 6-digit hex not part of a selector (\#), a longer hex or an existing fallback (var(--c-…,#…))
  const re = /(?<![\\\w])(?<!--c-[a-z0-9_-]+,)#([0-9a-fA-F]{6})(?![0-9a-fA-F])/g;
  const fix = (text) => text.replace(re, (m, hex) => {
    const h = '#' + hex.toLowerCase();
    const role = exact.get(h);
    if (role) return `var(--c-${role},${m})`;
    let shade = shades.get(h);
    if (!shade) {
      const s = shadeOf(h, manifest.colors);
      if (!s) return m;
      counters[s.role] = (counters[s.role] ?? 0) + 1;
      shade = { var: `--c-${s.role}-${counters[s.role]}`, role: s.role, toward: s.toward, amount: s.amount, original: h };
      shades.set(h, shade);
    }
    return `var(${shade.var},${m})`;
  });
  for (const css of manifest.styles ?? []) {
    const file = join(root, name, css);
    const before = readFileSync(file, 'utf8');
    let after = fix(before);
    // The page background (the white body) is a role of its own
    after = after.replace(/(body[^{}]*\{[^}]*?background(?:-color)?:)#fff(?:fff)?\b/g, '$1var(--c-page,#fff)');
    if (after !== before) { writeFileSync(file, after); changed++; console.log(`  ${name}/${css}`); }
  }
  for (const dir of ['sections', 'snippets', 'layout']) {
    if (!existsSync(join(root, name, dir))) continue;
    for (const f of readdirSync(join(root, name, dir)).filter((x) => x.endsWith('.liquid'))) {
      const file = join(root, name, dir, f);
      const before = readFileSync(file, 'utf8');
      const after = before.replace(/style="([^"]*)"/g, (m, v) => `style="${fix(v)}"`);
      if (after !== before) { writeFileSync(file, after); changed++; console.log(`  ${name}/${dir}/${f}`); }
    }
  }
  const list = [...shades.values()].sort((a, b) => a.var.localeCompare(b.var, 'en', { numeric: true }));
  if (JSON.stringify(list) !== JSON.stringify(manifest.shades ?? [])) {
    manifest.shades = list;
    writeFileSync(manifestFile, JSON.stringify(manifest, null, 2) + '\n');
    changed++;
    console.log(`  ${name}/template.json (${list.length} odcieni)`);
  }
}
console.log(`Gotowe: ${changed} plików.`);
