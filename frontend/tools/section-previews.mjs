// Section previews of the "Dodaj sekcję" dialog: every addable section of every template rendered on its own with the
// template's demo data (/_shop/editor/section?szablon=CODE), saved as WebP in templates/<name>/assets/previews/.
//
// Usage (storefront SSR and backend running; any store host works, the demo data is the template's own):
//   node tools/section-previews.mjs http://<store-host>:4000 [bawiloo,velmira,...]
import { readFileSync, readdirSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'templates');
const base = process.argv[2];
if (!base) {
  console.error('Podaj adres sklepu, np. http://sklep.shopivo.localhost:4000');
  process.exit(1);
}
const only = process.argv[3]?.split(',');
const W = 1280, H = Math.round(1280 * 0.56), OUT_W = 640;
const sectionsOf = (dir) => (existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.liquid')).map((f) => f.slice(0, -7)) : []);
const shared = sectionsOf(join(root, '_shared', 'sections'));

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: W, height: H } });
const converter = await browser.newPage();
let made = 0, failed = 0;
for (const name of readdirSync(root).filter((d) => !d.startsWith('_') && existsSync(join(root, d, 'template.json')))) {
  if (only && !only.includes(name)) continue;
  const code = JSON.parse(readFileSync(join(root, name, 'template.json'), 'utf8')).code;
  const out = join(root, name, 'assets', 'previews');
  mkdirSync(out, { recursive: true });
  const types = [...new Set([...sectionsOf(join(root, name, 'sections')), ...shared])].filter((t) => !t.startsWith('main-') && t !== 'header' && t !== 'footer');
  for (const type of types) {
    const res = await page.goto(`${base}/_shop/editor/section?type=${encodeURIComponent(type)}&szablon=${code}`, { waitUntil: 'networkidle' });
    if (!res || res.status() !== 200) {
      console.warn(`  ${name}/${type}: HTTP ${res?.status()}`);
      failed++;
      continue;
    }
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(400);
    const png = await page.screenshot({ type: 'png' });
    // WebP in the browser itself (no image library needed)
    const webp = await converter.evaluate(async ({ data, w }) => {
      const img = new Image();
      img.src = 'data:image/png;base64,' + data;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = w;
      c.height = Math.round((img.height * w) / img.width);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      return c.toDataURL('image/webp', 0.82).split(',')[1];
    }, { data: png.toString('base64'), w: OUT_W });
    writeFileSync(join(out, `${type}.webp`), Buffer.from(webp, 'base64'));
    made++;
    console.log(`  ${name}/${type}.webp`);
  }
}
await browser.close();
console.log(`Gotowe: ${made} podglądów${failed ? `, ${failed} nieudanych` : ''}.`);
process.exit(failed ? 1 : 0);
