import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';

const origin = 'https://shopivo-runtime.test';
const runtime = readFileSync(join(process.cwd(), 'apps/storefront/src/engine/runtime/shop.js'), 'utf8');
const uuid = '00000000-0000-4000-8000-000000000001';
const html = '<!doctype html><html><head></head><body><span data-shop-cart-count>0</span>'
  + '<div data-shop-section="main">Początek</div><div data-shop-toast hidden></div>'
  + '<script type="application/json" id="shop-config">{"currency":"PLN","drawers":false}</script></body></html>';

test('concurrent first adds create exactly one cart and keep both items', async ({ page }) => {
  let creates = 0;
  let count = 0;
  const tokens: (string | undefined)[] = [];
  await page.route(origin + '/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/') return route.fulfill({ contentType: 'text/html', body: html });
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
    if (path === '/') return route.fulfill({ contentType: 'text/html', body: html });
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
