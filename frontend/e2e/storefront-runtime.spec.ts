import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';

const origin = 'https://shopivo-runtime.test';
const runtime = readFileSync(join(process.cwd(), 'apps/storefront/src/engine/runtime/shop.js'), 'utf8');
const uuid = '00000000-0000-4000-8000-000000000001';
const html = '<!doctype html><html><head><meta charset="utf-8"></head><body><span data-shop-cart-count>0</span>'
  + '<div data-shop-section="main">Początek</div><div data-shop-toast hidden></div>'
  + '<script type="application/json" id="shop-config">{"currency":"PLN","drawers":false}</script></body></html>';

test('concurrent first adds create exactly one cart and keep both items', async ({ page }) => {
  let creates = 0;
  let count = 0;
  const tokens: (string | undefined)[] = [];
  await page.route(origin + '/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/') return route.fulfill({ contentType: 'text/html; charset=utf-8', body: html });
    if (path === '/api/v1/storefront/cart') {
      creates++;
      await new Promise((resolve) => setTimeout(resolve, 50));
      return route.fulfill({ json: { token: 'test-cart-token-1234567890' } });
    }
    if (path === '/api/v1/storefront/cart/items') {
      tokens.push(route.request().headers()['x-cart-token']);
      count++;
      return route.fulfill({ json: { itemCount: count, subtotalMinor: count * 100, lines: [] } });
    }
    return route.fulfill({ status: 404 });
  });
  await page.goto(origin);
  await page.addScriptTag({ content: runtime });
  await page.evaluate(async (variant) => {
    const shop = (window as unknown as { Shop: { cart: { add(id: string): Promise<unknown> } } }).Shop;
    await Promise.all([shop.cart.add(variant), shop.cart.add(variant)]);
  }, uuid);
  expect(creates).toBe(1);
  expect(tokens).toEqual(['test-cart-token-1234567890', 'test-cart-token-1234567890']);
  await expect(page.locator('[data-shop-cart-count]')).toHaveText('2');
});

test('out-of-order section responses cannot overwrite the latest view and section-load fires', async ({ page }) => {
  let requests = 0;
  await page.route(origin + '/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/') return route.fulfill({ contentType: 'text/html; charset=utf-8', body: html });
    if (path === '/_shop/sections') {
      const current = ++requests;
      if (current === 1) await new Promise((resolve) => setTimeout(resolve, 150));
      return route.fulfill({ json: { main: '<div data-shop-section="main">Widok ' + current + '</div>' } });
    }
    return route.fulfill({ status: 404 });
  });
  await page.goto(origin);
  await page.addScriptTag({ content: runtime });
  const events = await page.evaluate(async () => {
    const shop = (window as unknown as { Shop: { refreshSections(ids: string[]): Promise<void> } }).Shop;
    const seen: string[] = [];
    document.addEventListener('shop:section-load', (e) => seen.push((e.target as Element).textContent ?? ''));
    await Promise.all([shop.refreshSections(['main']), shop.refreshSections(['main'])]);
    return seen;
  });
  await expect(page.locator('[data-shop-section="main"]')).toHaveText('Widok 2');
  expect(events).toEqual(['Widok 2']);
});

test('native selects and swatches share the same variant price and Omnibus behaviour', async ({ page }) => {
  const other = '00000000-0000-4000-8000-000000000002';
  const markup = (mode: 'select' | 'swatch') => '<section data-shop-section="product"><div data-shop-price>od 10 zł</div>'
    + '<div data-shop-omnibus>Najniższa 9 zł</div><form data-shop-add-form>'
    + (mode === 'select'
      ? '<select name="variant"><option value="' + uuid + '">A</option><option value="' + other + '">B</option></select>'
      : '<div data-shop-variants><fieldset data-shop-option="0" data-name="Rozmiar"><label><input type="radio" name="size" value="A">A</label><label><input type="radio" name="size" value="B">B</label><label><input type="radio" name="size" value="C">C</label></fieldset>'
        + '<input type="hidden" name="variant"><template data-shop-variant="' + uuid + '" data-options="[&quot;A&quot;]" data-available="true"></template><template data-shop-variant="' + other + '" data-options="[&quot;B&quot;]" data-available="false"></template></div>')
    + '<template data-shop-variant-price="' + uuid + '">10 zł</template><template data-shop-variant-omnibus="' + uuid + '">Najniższa 9 zł</template>'
    + '<template data-shop-variant-price="' + other + '">20 zł</template><template data-shop-variant-omnibus="' + other + '"></template>'
    + '<button type="submit">Kup</button><p data-shop-status></p></form></section>';
  for (const mode of ['select', 'swatch'] as const) {
    await page.route(origin + '/variant-' + mode, route => route.fulfill({ contentType: 'text/html; charset=utf-8', body: html.replace('</body>', markup(mode) + '</body>') }));
    await page.goto(origin + '/variant-' + mode);
    await page.addScriptTag({ content: runtime });
    if (mode === 'select') {
      await page.locator('select[name="variant"]').selectOption(other);
      await expect(page.locator('[data-shop-price]')).toHaveText('20 zł');
      await expect(page.locator('[data-shop-omnibus]')).toBeEmpty();
      await page.locator('select[name="variant"]').selectOption(uuid);
      await expect(page.locator('[data-shop-price]')).toHaveText('10 zł');
    } else {
      await page.getByLabel('A', { exact: true }).check();
      await expect(page.locator('[data-shop-price]')).toHaveText('10 zł');
      await page.getByLabel('B', { exact: true }).check();
      await expect(page.locator('[data-shop-price]')).toHaveText('20 zł');
      await expect(page.locator('button[type="submit"]')).toBeDisabled();
      await page.getByLabel('C', { exact: true }).check();
      await expect(page.locator('[data-shop-price]')).toHaveText('od 10 zł');
      await expect(page.locator('[data-shop-omnibus]')).toHaveText('Najniższa 9 zł');
    }
  }
});

test('pickup search ignores a response for an older query', async ({ page }) => {
  const checkout = '<form data-shop-checkout><label><input type="radio" name="shippingMethodId" value="locker" data-price="0" data-free-from="" data-pickup checked></label>'
    + '<div data-shop-pickup="locker"><input type="search" data-shop-pickup-query><button type="button" data-shop-pickup-search>Szukaj</button>'
    + '<ul data-shop-pickup-results></ul><input data-shop-pickup-code><p data-shop-pickup-status></p></div></form>';
  let requests = 0;
  await page.route(origin + '/**', async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === '/') return route.fulfill({ contentType: 'text/html; charset=utf-8', body: html.replace('</body>', checkout + '</body>') });
    if (url.pathname.endsWith('/pickup-points')) {
      requests++;
      const q = url.searchParams.get('q');
      await new Promise(resolve => setTimeout(resolve, q === 'Kraków' ? 350 : 15));
      return route.fulfill({ json: [{ code: q === 'Kraków' ? 'KRA001' : 'SZZ001', address: q }] });
    }
    return route.fulfill({ status: 404 });
  });
  await page.goto(origin);
  await page.addScriptTag({ content: runtime });
  const input = page.locator('[data-shop-pickup-query]');
  await input.fill('Kraków');
  await page.getByRole('button', { name: 'Szukaj' }).click();
  await expect.poll(() => requests).toBe(1);
  await input.fill('Szczecin');
  await page.getByRole('button', { name: 'Szukaj' }).click();
  await expect(page.locator('[data-shop-pickup-results]')).toContainText('SZZ001');
  await page.waitForTimeout(450);
  await expect(page.locator('[data-shop-pickup-results]')).not.toContainText('KRA001');
});
