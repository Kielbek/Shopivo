/**
 * Mobile Lighthouse baseline of the REAL storefront renderer, default theme assets and browser runtime.
 * The loopback server rejects all writes and supplies fictional, deterministic checkout data. No production API.
 */
import express from 'express';
import { spawn } from 'node:child_process';
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { AddressInfo } from 'node:net';
import { templateEngine } from '../apps/storefront/src/engine/routes';
import type { ApiCart, ApiCheckoutOptions, ApiStore } from '../apps/storefront/src/engine/store-data';

const themes = ['AUTOMOTO', 'BAWILOO', 'DISTRICTSTUDIO', 'LULLORA', 'NORDIVO', 'VELMIRA'];
const token = 'test-cart-token-1234567890';
let theme = themes[0];
const store = (): ApiStore => ({
  name: 'Sklep testowy Shopivo', status: 'PUBLISHED', open: true, preview: false, currency: 'PLN',
  hostname: '127.0.0.1', theme: { code: theme, settings: {} },
  categories: [{ id: 'c1', parentId: null, name: 'Produkty', slug: 'produkty', depth: 0, image: null }],
  footerLinks: [{ title: 'Regulamin', path: '/strona/regulamin', systemKey: 'TERMS' },
    { title: 'Polityka prywatności', path: '/strona/polityka-prywatnosci', systemKey: 'PRIVACY' }],
  themeImages: {}, panelOrigin: null, freeShippingFromMinor: 12000,
});
const cart: ApiCart = {
  currency: 'PLN', itemCount: 2, subtotalMinor: 6998, checkoutReady: true, requiresShipping: true, discount: null,
  lines: [{ variantId: '00000000-0000-4000-8000-000000000001', productId: '00000000-0000-4000-8000-000000000002',
    productSlug: 'produkt-testowy', name: 'Produkt testowy', variantTitle: 'Wariant A', quantity: 2,
    unitPriceMinor: 3499, lineTotalMinor: 6998, available: true, imageUrl: null }],
};
const options: ApiCheckoutOptions = {
  shippingMethods: [
    { id: 'courier', name: 'Kurier', description: 'Dostawa w 1–2 dni', type: 'COURIER', priceMinor: 1499,
      freeFromMinor: 12000, requiresPickupPoint: false, brand: 'dpd' },
    { id: 'locker', name: 'Paczkomat', description: 'Odbiór w punkcie', type: 'PARCEL_LOCKER', priceMinor: 1199,
      freeFromMinor: null, requiresPickupPoint: true, brand: 'inpost' },
  ],
  paymentMethods: [
    { method: 'ONLINE', label: 'Płatność online', feeMinor: 0, brand: 'przelewy24', accepts: ['blik', 'visa', 'mastercard'] },
    { method: 'BANK_TRANSFER', label: 'Przelew tradycyjny', feeMinor: 0 },
  ],
};

const out = resolve('lighthouse-reports');
mkdirSync(out, { recursive: true });
const app = express();
app.disable('x-powered-by');
// The real runtime records a visit on page load. Keep audit traffic inside the isolated API.
app.post('/api/v1/storefront/visits', (_req, res) => { res.sendStatus(204); });
app.use('/api/v1/storefront', (req, res) => {
  if (req.method !== 'GET') { res.sendStatus(405); return; }
  switch (req.path) {
    case '/store': res.json(store()); return;
    case '/cart': res.json(cart); return;
    case '/checkout/options': res.json(options); return;
    case '/template': res.json({ code: theme, doc: {} }); return;
    default: res.sendStatus(404);
  }
});
// An audit opens checkout directly, so seed the same fictional cart for SSR and client runtime.
app.use((req, res, next) => {
  if (req.path === '/zamowienie') {
    req.headers.cookie = 'shopivo_cart=' + token;
    res.cookie('shopivo_cart', token, { sameSite: 'lax', path: '/' });
  }
  next();
});

const server = app.listen(0, '127.0.0.1');
await new Promise<void>((ok, fail) => { server.once('listening', ok); server.once('error', fail); });
const origin = 'http://127.0.0.1:' + (server.address() as AddressInfo).port;
const lines = ['| Motyw | Wydajność | Dostępność | Dobre praktyki | CLS | Cel 90/95/0,1 |',
  '|---|---:|---:|---:|---:|---|'];
let failed = false;

function runLighthouse(url: string, file: string): Promise<void> {
  return new Promise((ok, fail) => {
    const child = spawn('lighthouse', [url, '--quiet', '--only-categories=performance,accessibility,best-practices',
      '--output=json', '--output-path=' + file, '--chrome-flags=--headless --no-sandbox --disable-dev-shm-usage'],
      { stdio: 'inherit' });
    child.once('error', fail);
    child.once('exit', (code, signal) => code === 0 ? ok() : fail(new Error('Lighthouse: ' + (signal || code))));
  });
}

try {
  const engine = templateEngine(origin);
  app.use(engine.router);
  for (const code of themes) {
    theme = code;
    const file = resolve(out, code.toLowerCase() + '-checkout.json');
    try {
      if (!engine.packages.has(code)) throw new Error('Missing template package ' + code);
      const response = await fetch(origin + '/zamowienie');
      const html = await response.text();
      if (response.status !== 200 || !html.includes('data-shop-platform-page="checkout"') || !html.includes('data-shop-checkout')) {
        throw new Error('Expected rendered checkout form, HTTP ' + response.status);
      }
      console.log('Auditing ' + code + ' checkout on mobile');
      await runLighthouse(origin + '/zamowienie', file);
      const report = JSON.parse(readFileSync(file, 'utf8'));
      if (report.runtimeError) throw new Error(report.runtimeError.message || 'Lighthouse runtime error');
      const score = (name: string): number => {
        const s = report.categories?.[name]?.score;
        if (typeof s !== 'number' || !Number.isFinite(s)) throw new Error('Missing category ' + name);
        return Math.round(100 * s);
      };
      const performance = score('performance'), accessibility = score('accessibility'), practices = score('best-practices');
      const cls = report.audits?.['cumulative-layout-shift']?.numericValue;
      if (typeof cls !== 'number' || !Number.isFinite(cls)) throw new Error('Missing CLS metric');
      const target = performance >= 90 && accessibility >= 95 && cls < 0.1;
      const line = '| ' + code + ' | ' + performance + ' | ' + accessibility + ' | ' + practices + ' | ' + cls.toFixed(3) + ' | ' + (target ? 'OK' : 'do poprawy') + ' |';
      lines.push(line);
      console.log(line);
      if (!target) { failed = true; console.warn('Quality target not met for ' + code); }
      for (const id of ['color-contrast', 'errors-in-console']) {
        if (report.audits?.[id]?.score !== 1) {
          failed = true;
          console.warn('Required audit not passed: ' + code + ' / ' + id);
        }
      }
      // Print failed accessibility checks to CI, so they can be located without downloading each report.
      for (const ref of report.categories.accessibility.auditRefs) {
        const audit = report.audits[ref.id];
        if (ref.weight > 0 && audit?.score === 0) {
          console.warn(code + ': ' + ref.id + ' — ' + audit.title);
          for (const item of audit.details?.items ?? []) if (item.node?.selector) console.warn('  ' + item.node.selector + ': ' + (item.node.explanation ?? ''));
        }
      }
    } catch (error) {
      failed = true;
      console.error(code, error);
      lines.push('| ' + code + ' | — | — | — | — | błąd audytu |');
    }
  }
} finally {
  server.closeAllConnections();
  await new Promise<void>(ok => server.close(() => ok()));
  const summary = '# Checkout — Lighthouse mobile (lokalne dane testowe)\n\n' + lines.join('\n') +
    '\n\nProgi 90/95/0,1, kontrast, błędy konsoli oraz błąd uruchomienia audytu blokują CI. Nie jest to pomiar produkcji, płatności ani danych rzeczywistych.\n';
  writeFileSync(resolve(out, 'summary.md'), summary);
  if (process.env['GITHUB_STEP_SUMMARY']) appendFileSync(process.env['GITHUB_STEP_SUMMARY'], summary);
}
if (failed) process.exitCode = 1;
