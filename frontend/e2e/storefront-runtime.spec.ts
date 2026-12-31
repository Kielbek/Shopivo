import { readFileSync, readdirSync } from 'node:fs';
import { Liquid } from 'liquidjs';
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
    + '<ul data-shop-pickup-results></ul><template data-shop-pickup-result><li><button type="button"><strong data-shop-pickup-result-code></strong> · <span data-shop-pickup-result-address></span><span data-shop-pickup-result-description hidden></span></button></li></template><input data-shop-pickup-code><p data-shop-pickup-status></p></div></form>';
  let requests = 0;
  await page.route(origin + '/**', async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === '/') return route.fulfill({ contentType: 'text/html; charset=utf-8', body: html.replace('</body>', checkout + '</body>') });
    if (url.pathname.endsWith('/pickup-points')) {
      requests++;
      const q = url.searchParams.get('q');
      await new Promise(resolve => setTimeout(resolve, q === 'Kraków' ? 350 : 15));
      return route.fulfill({ json: [{ code: q === 'Kraków' ? 'KRA001' : 'SZZ001', address: q, description: '<img src=x onerror=alert(1)>' }] });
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
  const results = page.locator('[data-shop-pickup-results]');
  await expect(results).not.toContainText('KRA001');
  await expect(results.locator('img')).toHaveCount(0);
  await expect(results).toContainText('<img src=x onerror=alert(1)>');
  await results.getByRole('button').click();
  await expect(page.locator('[data-shop-pickup-code]')).toHaveValue('SZZ001');
  await expect(results.getByRole('button')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-shop-pickup-status]')).toContainText('SZZ001');
  await page.locator('[data-shop-pickup-code]').fill('KRA123');
  await expect(results.getByRole('button')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('[data-shop-pickup-status]')).toBeEmpty();
});

/** Exercise the actual platform Liquid checkout, with every theme's delivered CSS and the real browser runtime.
 * The API is isolated: these tests never create real orders or send real customer data.
 */
const templatesRoot = join(process.cwd(), '..', 'templates');
const sharedRoot = join(templatesRoot, '_shared');
const platformSnippets = Object.fromEntries(readdirSync(join(sharedRoot, 'snippets')).filter(f => f.endsWith('.liquid'))
  .map(f => [f.slice(0, -7), readFileSync(join(sharedRoot, 'snippets', f), 'utf8')]));
const platformLiquid = new Liquid({ templates: platformSnippets, outputEscape: 'escape', strictFilters: true, extname: '' });
platformLiquid.registerFilter('money', (n: unknown, currency: string) => new Intl.NumberFormat('pl-PL', { style: 'currency', currency: currency || 'PLN' }).format(Number(n) / 100));
platformLiquid.registerFilter('image_url', () => '');
platformLiquid.registerFilter('link', () => '/regulamin');
platformLiquid.registerFilter('edit', () => '');
const platformSource = (name: string) => readFileSync(join(sharedRoot, 'sections', name + '.liquid'), 'utf8').replace(/\{%\s*schema\s*%\}[\s\S]*?\{%\s*endschema\s*%\}/, '');
const runtimeMarkup = () => platformLiquid.parseAndRender(platformSnippets['platform-runtime'], {});
const platformShop = { name: 'Sklep testowy', currency: 'PLN', free_shipping_from: 5000 };
const platformCart = { checkout_ready: true, subtotal: 2300, total: 2300, currency: 'PLN', item_count: 1, discount: null,
  lines: [{ name: 'Produkt testowy', variant_title: 'Wariant A', quantity: 1, unit_price: 2300, line_total: 2300 }] };

test('online payment: connection errors never invite another charge and a status refresh detects payment', async ({ page }) => {
  const order = { number: 123, payment_method: 'ONLINE', awaiting_online: true, payment_status: 'UNPAID',
    items: [], total: 14500, gift_card: 5000, amount_due: 9500, currency: 'PLN' };
  let status = 'offline';
  let charges = 0;
  await page.context().addCookies([{ name: 'shopivo_order', value: 'sample-order-token', url: origin }]);
  await page.route(origin + '/**', async route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/') {
      const current = status === 'PAID' ? { ...order, paid: true, payment_status: status, awaiting_online: false } : order;
      const body = await platformLiquid.parseAndRender(platformSource('main-order'), { order: current });
      return route.fulfill({ contentType: 'text/html; charset=utf-8', body: html.replace('</body>', body + '</body>') });
    }
    if (path === '/api/v1/storefront/orders/status') {
      expect(route.request().headers()['x-order-token']).toBe('sample-order-token');
      if (status === 'offline') return route.abort();
      return route.fulfill({ json: { status: 'NEW', paymentStatus: status } });
    }
    if (path === '/api/v1/storefront/orders/pay') charges++;
    return route.fulfill({ status: 404 });
  });
  await page.goto(origin);
  await page.addScriptTag({ content: runtime });
  const pay = page.locator('[data-shop-order-pay]');
  const check = page.locator('[data-shop-order-check]');
  await expect(page.locator('[data-shop-order-waiting]')).toBeVisible();
  await expect(page.locator('[data-shop-order-offline]')).toBeVisible({ timeout: 8000 });
  await expect(pay).toBeHidden();
  status = 'UNPAID';
  await check.click();
  await expect(pay).toHaveText('Zapłać 95,00 zł');
  await expect(pay).toBeVisible();
  status = 'PAID';
  await check.click();
  await expect(page.locator('[data-shop-order]')).toContainText('Płatność otrzymana');
  await expect(page.locator('body')).not.toContainText('Do zapłaty');
  await expect(pay).toHaveCount(0);
  expect(charges).toBe(0);
});

for (const state of ['REFUNDED', 'CANCELED']) {
  test('online payment: ' + state + ' ends polling and removes payment instructions', async () => {
    const body = await platformLiquid.parseAndRender(platformSource('main-order'), {
      order: { number: 123, payment_method: 'ONLINE', payment_status: state === 'REFUNDED' ? state : 'UNPAID',
        canceled: state === 'CANCELED', items: [], total: 14500, gift_card: 5000, amount_due: 9500, currency: 'PLN' },
    });
    expect(body).toContain(state === 'CANCELED' ? 'Zamówienie anulowane' : 'Płatność zwrócona');
    expect(body).not.toMatch(/data-shop-order-waiting|data-shop-order-pay|Do zapłaty|Dziękujemy!/);
  });
}

for (const theme of ['automoto', 'bawiloo', 'district', 'lullora', 'nordivo', 'velmira']) {
  test('platform checkout: ' + theme + ' buys physical and digital products at all viewport sizes', async ({ page }) => {
    const dir = join(templatesRoot, theme);
    const manifest = JSON.parse(readFileSync(join(dir, 'template.json'), 'utf8')) as { styles: string[]; colors: { id: string; default: string }[] };
    const palette = manifest.colors.map(c => '--c-' + c.id + ':' + c.default).join(';');
    const css = readFileSync(join(sharedRoot, 'shared.css'), 'utf8') + '\n' + manifest.styles.map(f => readFileSync(join(dir, f), 'utf8')).join('\n')
      + '\n:root{' + palette + '}';
    const platformControls = await runtimeMarkup();
    const wrap = (markup: string) => '<!doctype html><html lang="pl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>' + css + '</style></head><body><main>' + markup + '</main>' + platformControls + '<script type="application/json" id="shop-config">{"currency":"PLN","drawers":false}</script></body></html>';
    let markup = '';
    const orders: Array<Record<string, unknown>> = [];
    const customer = { email: 'test@example.invalid', first_name: 'Jan', last_name: 'Testowy', line1: 'Testowa 1', postal_code: '00-001', city: 'Warszawa' };
    const confirmed = await platformLiquid.parseAndRender(platformSource('main-order'), {
      order: { number: 123, payment_method: 'BANK_TRANSFER', items: [{ name: 'Produkt testowy', quantity: 1, line_total: 2300 }], total: 2300, currency: 'PLN', discount: 0 },
      shop: platformShop,
    });
    await page.route(origin + '/**', async route => {
      const path = new URL(route.request().url()).pathname;
      if (path === '/zamowienie') return route.fulfill({ contentType: 'text/html; charset=utf-8', body: wrap(markup) });
      if (path === '/zamowienie/potwierdzenie') return route.fulfill({ contentType: 'text/html; charset=utf-8', body: wrap(confirmed) });
      if (path === '/api/v1/storefront/checkout') {
        orders.push(route.request().postDataJSON());
        return route.fulfill({ json: { orderToken: 'test-order-token-1234567890' } });
      }
      return route.fulfill({ status: 404 });
    });
    for (const physical of [true, false]) {
      const checkout = {
        customer, requires_shipping: physical,
        shipping_methods: physical ? [{ id: 'courier', name: 'Kurier', price: 1200, free_from: null, pickup_point: false, kind: 'COURIER' }] : [],
        payment_methods: [{ method: 'BANK_TRANSFER', label: 'Przelew', fee: 0, accepts: [] }],
      };
      markup = await platformLiquid.parseAndRender(platformSource('main-checkout'), { checkout, cart: platformCart, shop: platformShop, section: { settings: { title: 'Zamówienie' } } });
      await page.goto(origin + '/zamowienie');
      await page.context().addCookies([{ name: 'shopivo_cart', value: 'test-cart-token-1234567890', url: origin }]);
      await page.addScriptTag({ content: runtime });
      await expect(page.locator('[data-shop-platform-page="checkout"]')).toBeVisible();
      await expect(page.locator('[data-shop-needs-shipping]')).toHaveCount(physical ? 1 : 0);
      for (const width of [320, 360, 375, 390, 430, 768, 820, 1024, 1280, 1366, 1440, 1536, 1920]) {
        await page.setViewportSize({ width, height: 900 });
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        expect(overflow, theme + ' overflow at ' + width).toBeLessThanOrEqual(1);
        await expect(page.locator('form[data-shop-checkout] button[type="submit"]')).toBeVisible();
      }
      const form = page.locator('form[data-shop-checkout]');
      await form.locator('input[name="termsAccepted"]').check();
      await form.locator('button[type="submit"]').click();
      await expect(page).toHaveURL(origin + '/zamowienie/potwierdzenie');
      await expect(page.locator('[data-shop-platform-page="order"]')).toContainText('Zamówienie nr 123');
      const body = orders.at(-1)!;
      expect(body.shippingMethodId).toBe(physical ? 'courier' : null);
      expect(body.shippingAddress === null).toBe(!physical);
      expect(body.paymentMethod).toBe('BANK_TRANSFER');
    }
    expect(orders).toHaveLength(2);
  });
}

test('account history combines product search with status and resets both', async ({ page }) => {
  const orders = [
    { number: 1082, status: 'Wysłane', search_products: 'Olej silnikowy' },
    { number: 997, total: 108200, date: '12 maja 2026', status: 'Zrealizowane', search_products: 'Zestaw Łożysko koła XL' },
  ];
  const account = { tab: 'zamowienia', orders, tabs: [] };
  const markup = await platformLiquid.parseAndRender(platformSource('main-account'), { account, shop: platformShop });
  await page.route(origin + '/account', route => route.fulfill({ contentType: 'text/html; charset=utf-8', body: html.replace('</body>', markup + '</body>') }));
  await page.goto(origin + '/account');
  await page.addScriptTag({ content: runtime });
  const tools = page.locator('[data-history]');
  const search = tools.locator('input');
  const rows = page.locator('.sp-ord:visible');
  await search.fill('xl lozysko');
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText('997');
  await tools.getByText('Wysłane').click();
  await expect(rows).toHaveCount(0);
  await tools.locator('[data-history-reset]').click();
  await expect(search).toBeFocused();
  await expect(search).toHaveValue('');
  await expect(rows).toHaveCount(2);
  await search.fill('2026');
  await expect(rows).toHaveCount(0);
  await search.fill('1082');
  await expect(rows).toHaveCount(1);
  await search.fill('#1082');
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText('Wysłane');
});

test('account history fits long product codes and finds the oldest of 50 orders', async ({ page }) => {
  const name = 'Kurtka puchowa ' + 'ABC123'.repeat(12);
  const orders = Array.from({ length: 50 }, (_, index) => ({
    number: 1050 - index, status: 'Wysłane', total: 19900, currency: 'PLN',
    items: [{ name, quantity: 1 }], search_products: name, item_count: 1,
  }));
  const account = { tab: 'zamowienia', orders, tabs: [] };
  const markup = await platformLiquid.parseAndRender(platformSource('main-account'), { account, shop: platformShop });
  await page.route(origin + '/account', route => route.fulfill({ contentType: 'text/html; charset=utf-8', body: html.replace('</body>', markup + '</body>') }));
  await page.goto(origin + '/account');
  await page.addStyleTag({ path: join(sharedRoot, 'shared.css') });
  await page.addScriptTag({ content: runtime });
  await expect(page.locator('.sp-history-status')).toBeHidden();
  await expect(page.locator('.sp-acc-note')).toContainText('50 ostatnich');
  await page.locator('[data-history] input').fill('#1001');
  await expect(page.locator('.sp-ord:visible')).toHaveCount(1);
  for (const width of [320, 390, 540, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    const clipped = await page.locator('.sp-ord:visible .sp-ord-desc').evaluate(el => el.scrollWidth > el.clientWidth);
    expect(clipped, 'product name at ' + width).toBe(false);
  }
});

test('platform account password control works without any theme script', async ({ page }) => {
  const account = { tab: 'ustawienia', first_name: 'Jan', email: 'test@example.invalid', tabs: [] };
  const markup = await platformLiquid.parseAndRender(platformSource('main-account'), { account, shop: platformShop });
  await page.route(origin + '/account', route => route.fulfill({ contentType: 'text/html; charset=utf-8', body: html.replace('</body>', markup + '</body>') }));
  await page.goto(origin + '/account');
  await page.addScriptTag({ content: runtime });
  await page.locator('[data-account-open=password]').click();
  const control = page.locator('[data-shop-password-reveal]').first();
  const input = page.locator('input[name="currentPassword"]');
  await expect(input).toHaveAttribute('type', 'password');
  await control.click();
  await expect(input).toHaveAttribute('type', 'text');
  await expect(control).toHaveAttribute('aria-pressed', 'true');
  await control.click();
  await expect(input).toHaveAttribute('type', 'password');
});

test('platform phone picker keeps the label, country, and submitted full number', async ({ page }) => {
  const markup = await runtimeMarkup();
  const form = '<form id="phone-form"><label for="contact-phone">Telefon</label><input id="contact-phone" name="phone" type="tel" value="+49 123456"></form>';
  await page.route(origin + '/phone', route => route.fulfill({ contentType: 'text/html; charset=utf-8', body: html.replace('</body>', form + markup + '</body>') }));
  await page.goto(origin + '/phone');
  await page.addScriptTag({ content: runtime });
  const country = page.getByLabel('Kraj numeru telefonu');
  const input = page.getByRole('textbox', { name: 'Telefon' });
  await expect(country).toHaveValue('DE');
  await expect(input).toHaveValue('123456'); // the editable part excludes the dial code
  expect(await page.evaluate(() => (document.getElementById('contact-phone') as HTMLInputElement).value)).toBe('+49 123456');
  await country.selectOption('PL');
  await input.fill('600100200');
  const submitted = await page.evaluate(() => {
    const form = document.getElementById('phone-form') as HTMLFormElement;
    let value = '';
    form.addEventListener('submit', event => { event.preventDefault(); value = String(new FormData(form).get('phone')); });
    form.requestSubmit();
    return value;
  });
  expect(submitted).toBe('+48 600100200');
});

test('platform cookie dialog rejects all, reopens and only enables the configured purpose', async ({ page }) => {
  const markup = await runtimeMarkup();
  let requests = 0;
  await page.route('https://www.googletagmanager.com/**', route => { requests++; return route.fulfill({ contentType: 'text/javascript', body: '' }); });
  const cfg = '{"currency":"PLN","drawers":false,"tracking":{"ga4Id":"G-TEST12345"}}';
  await page.route(origin + '/cookies', route => route.fulfill({ contentType: 'text/html; charset=utf-8',
    body: html.replace('{"currency":"PLN","drawers":false}', cfg).replace('</body>', markup + '</body>') }));
  await page.goto(origin + '/cookies');
  await page.addScriptTag({ content: runtime });
  const dialog = page.getByRole('dialog', { name: 'Pliki cookie' });
  await expect(dialog).toBeVisible();
  expect(requests).toBe(0);
  await dialog.getByRole('button', { name: 'Odrzuć wszystkie' }).click();
  await expect(dialog).toHaveCount(0);
  expect((await page.context().cookies()).find(c => c.name === 'shopivo_consent')?.value).toBe('1.00');
  expect(requests).toBe(0);
  await page.getByRole('button', { name: 'Ustawienia plików cookie' }).click();
  await dialog.getByRole('button', { name: 'Ustawienia', exact: true }).click();
  await expect(dialog.getByRole('switch')).toHaveCount(1);
  await dialog.getByRole('switch').check();
  await dialog.getByRole('button', { name: 'Zapisz wybór' }).click();
  await expect.poll(() => requests).toBe(1);
  expect((await page.context().cookies()).find(c => c.name === 'shopivo_consent')?.value).toBe('1.10');
});

test('marketing-only cookie consent never loads standalone analytics; later consent can enable it', async ({ page }) => {
  const markup = await runtimeMarkup();
  let analytics = 0, marketing = 0;
  await page.route('https://www.googletagmanager.com/**', route => { analytics++; return route.fulfill({ contentType: 'text/javascript', body: '' }); });
  await page.route('https://connect.facebook.net/**', route => { marketing++; return route.fulfill({ contentType: 'text/javascript', body: '' }); });
  const cfg = '{"currency":"PLN","drawers":false,"tracking":{"ga4Id":"G-TEST12345","metaPixelId":"111111111111111"}}';
  await page.route(origin + '/consent-purposes', route => route.fulfill({ contentType: 'text/html; charset=utf-8',
    body: html.replace('{"currency":"PLN","drawers":false}', cfg).replace('</body>', markup + '</body>') }));
  await page.goto(origin + '/consent-purposes');
  await page.addScriptTag({ content: runtime });
  const dialog = page.getByRole('dialog', { name: 'Pliki cookie' });
  await dialog.getByRole('button', { name: 'Ustawienia', exact: true }).click();
  await dialog.getByRole('switch', { name: /Marketingowe/ }).check();
  await dialog.getByRole('button', { name: 'Zapisz wybór' }).click();
  await expect.poll(() => marketing).toBe(1);
  expect(analytics).toBe(0);
  await page.getByRole('button', { name: 'Ustawienia plików cookie' }).click();
  await dialog.getByRole('button', { name: 'Ustawienia', exact: true }).click();
  await dialog.getByRole('switch', { name: /Analityczne/ }).check();
  await dialog.getByRole('button', { name: 'Zapisz wybór' }).click();
  await expect.poll(() => analytics).toBe(1);
  expect(marketing).toBe(1);
});

test('return form distinguishes variants and checks complaint details before posting', async ({ page }) => {
  const account_order = {
    number: 1001, currency: 'PLN', subtotal: 1000, total: 1000, shipping: 0,
    can_return: true, withdrawal: true, return_kinds: ['WITHDRAWAL', 'COMPLAINT'],
    items: ['A', 'B'].map(variant => ({
      id: variant, name: 'Filtr', variant_title: variant, quantity: 1, line_total: 500, returnable: 1, choices: [0, 1],
    })),
  };
  const markup = await platformLiquid.parseAndRender(platformSource('main-account-order'), { account_order, shop: platformShop });
  const requests: unknown[] = [];
  await page.route(origin + '/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/') return route.fulfill({ contentType: 'text/html; charset=utf-8', body: html.replace('</body>', markup + '</body>') });
    if (path.endsWith('/orders/1001/returns')) {
      requests.push(route.request().postDataJSON());
      return route.fulfill({ json: { number: 201 } });
    }
    return route.fulfill({ status: 404 });
  });
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto(origin);
  await page.addScriptTag({ content: runtime });
  await page.locator('[data-account-open=return]').click();
  const form = page.locator('[data-shop-form="return"]');
  const submit = form.getByRole('button', { name: 'Wyślij zgłoszenie' });
  await submit.click();
  await expect(form.getByRole('alert')).toContainText('Wybierz co najmniej');
  const variant = form.getByLabel('Ile sztuk: Filtr · B');
  const more = form.getByRole('button', { name: 'Zwiększ ilość: Filtr · B' });
  const less = form.getByRole('button', { name: 'Zmniejsz ilość: Filtr · B' });
  await expect(less).toBeDisabled();
  await more.click();
  await expect(more).toBeDisabled();
  await expect(variant).toHaveValue('1');
  await expect(form.getByRole('alert')).toBeEmpty();
  await page.keyboard.press('Escape');
  await page.locator('[data-account-open=return]').click();
  await expect(variant).toHaveValue('0');
  await expect(less).toBeDisabled();
  await more.click();
  await form.locator('[value="COMPLAINT"]').check();
  await form.locator('textarea').fill('Wada');
  await submit.click();
  await expect(form.locator('textarea')).toHaveAttribute('minlength', '10');
  await expect(form.locator('textarea:invalid')).toBeFocused();
  await form.locator('textarea').fill('Uszkodzona obudowa');
  await form.locator('[name=refundAccount]').fill('123');
  await submit.click();
  await expect(form.getByRole('alert')).toContainText('26 cyfr');
  expect(requests).toHaveLength(0);
  await form.locator('[name=refundAccount]').fill('');
  await submit.click();
  await expect(page.locator('.sp-return + [data-shop-done]')).toBeFocused();
  await expect(page.locator('[data-shop-done-number]')).toHaveText('201');
  expect(requests).toEqual([{ kind: 'COMPLAINT', items: [{ orderItemId: 'B', quantity: 1 }], reason: 'Uszkodzona obudowa', refundAccount: null }]);
});

test('adding an address after cancelling an edit creates a new entry', async ({ page }) => {
  const account = { tab: 'adresy', tabs: [], addresses: [
    { id: uuid, name: 'Jan Testowy', line1: 'Testowa 1', postal_code: '00-001', city: 'Warszawa', is_default: true },
  ] };
  const markup = await platformLiquid.parseAndRender(platformSource('main-account'), { account, shop: platformShop });
  await page.route(origin + '/account', route => route.fulfill({ contentType: 'text/html; charset=utf-8', body: html.replace('</body>', markup + '</body>') }));
  await page.route('**/account/addresses**', route => route.fulfill({ json: {} }));
  await page.goto(origin + '/account');
  await page.addScriptTag({ content: runtime });
  const form = page.locator('#account-address');
  await page.locator('.sp-acc-address [data-shop-address-edit]').click();
  await expect(form.locator('[name=id]')).toHaveValue(uuid);
  await page.keyboard.press('Escape');
  await page.locator('.sp-acc-add').click();
  await expect(form.locator('[name=id]')).toHaveValue('');
  await expect(form.locator('[name=isDefault]')).toBeEnabled();
  await expect(form.locator('[name=isDefault]')).not.toBeChecked();
  for (const [field, value] of Object.entries({ name: 'Jan Testowy', line1: 'Nowa 2', postalCode: '00-002', city: 'Warszawa' })) {
    await form.locator('[name=' + field + ']').fill(value);
  }
  const sent = page.waitForRequest('**/account/addresses**');
  await form.locator('[type=submit]').click();
  const request = await sent;
  expect(request.method()).toBe('POST');
  expect(new URL(request.url()).pathname).toBe('/api/v1/storefront/account/addresses');
  expect(request.postDataJSON().line1).toBe('Nowa 2');
});

test('nowe zaproszenie do oceny w tej samej karcie zastępuje poprzednie zamówienie', async ({ page }) => {
  const tokens = ['first-review-token-123456', 'second-review-token-12345'];
  const markup = `<div data-shop-review-invite>
    <div data-state="ready" hidden><span data-shop-review-order></span></div>
  </div><script src="/runtime.js"></script>`;
  await page.route(origin + '/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/opinia') return route.fulfill({ contentType: 'text/html', body: html.replace('</body>', markup + '</body>') });
    if (path === '/runtime.js') return route.fulfill({ contentType: 'text/javascript', body: runtime });
    if (path === '/api/v1/storefront/review-invitation') {
      const index = tokens.indexOf(route.request().headers()['x-review-token']);
      return route.fulfill({ json: { orderNumber: index + 1, items: [] } });
    }
    return route.fulfill({ status: 404 });
  });
  for (const [index, token] of tokens.entries()) {
    await page.goto(origin + '/opinia#t=' + token);
    await expect(page.locator('[data-shop-review-order]')).toHaveText(String(index + 1));
    await expect(page).toHaveURL(origin + '/opinia');
  }
});
