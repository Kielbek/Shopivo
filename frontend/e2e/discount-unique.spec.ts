import { expect, type Browser, test } from '@playwright/test';
import { PanelApi, publishedStore } from './support/store-api';

const STOREFRONT_PORT = process.env['E2E_STOREFRONT_PORT'] ?? '4000';
const BROWSER_UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

/**
 * Single-use codes: the merchant creates a batch in the panel and switches the shared code off. In the store each code
 * works once: two shoppers put the same code in their carts, the first order uses it, the second is refused at checkout,
 * and the shared code is not accepted at all. The panel then shows which order used the code.
 */
test('kody jednorazowe: partia w panelu, jeden zakup na kod w kasie', async ({ page, browser }) => {
  const api = new PanelApi(page.request);
  const store = await publishedStore(api); // Kubek ceramiczny 350 ml, 59,90 zł; Kurier 15 zł
  await api.send('POST', `/tenants/${store.tenant}/discount-codes`, {
    method: 'CODE', code: 'KARTA10', title: null, kind: 'ORDER', valueType: 'PERCENT', value: 10, scope: 'ALL', productIds: [], categoryIds: [],
    buyQuantity: null, buyAmountMinor: null, getQuantity: null, getScope: 'ALL', getProductIds: [], getCategoryIds: [], maxPerOrder: null,
    excludeSale: false, minSubtotalMinor: null, minQuantity: null, freeShippingMaxMinor: null, startsAt: null, endsAt: null, usageLimit: null,
    oncePerCustomer: false, active: true,
  });
  const id = (await api.send<{ id: string; code: string }[]>('GET', `/tenants/${store.tenant}/discount-codes`)).find((c) => c.code === 'KARTA10')!.id;

  // Panel: 5 codes with a prefix; the shared code KARTA10 stops working
  await page.goto(`/sklep/${store.tenant}/promocje/kody/${id}`);
  await page.getByRole('button', { name: 'Utwórz kody jednorazowe' }).click();
  await page.getByLabel('Liczba nowych kodów').fill('5');
  await page.getByLabel(/Początek kodu/).fill('PACZKA');
  await page.getByRole('button', { name: 'Utwórz kody', exact: true }).click();
  const shared = page.getByRole('checkbox', { name: /KARTA10 też działa/ });
  await expect(shared).toBeChecked();
  await shared.click();
  await expect(shared).not.toBeChecked();
  const codes = await api.send<{ uniqueOnly: boolean; total: number; codes: { code: string }[] }>('GET', `/tenants/${store.tenant}/discount-codes/${id}/unique-codes`);
  expect(codes.uniqueOnly).toBe(true);
  expect(codes.total).toBe(5);
  const code = codes.codes[0].code;
  expect(code).toMatch(/^PACZKA-[2-9A-Z]{8}$/);

  // Two shoppers, same code in both carts
  const a = await shopper(browser, store.host, store.product);
  const b = await shopper(browser, store.host, store.product);
  await apply(a.form, code.toLowerCase());
  await expect(a.form.locator('.shop-discount__applied')).toContainText(code);
  await apply(b.form, code);
  await expect(b.form.locator('.shop-discount__applied')).toContainText(code);

  // The shared code is refused while the discount is single-use only
  const c = await shopper(browser, store.host, store.product);
  await apply(c.form, 'KARTA10');
  await expect(c.form.locator('[data-shop-discount-error]')).not.toBeEmpty();
  await expect(c.form.locator('.shop-discount__applied')).toHaveCount(0);
  await c.close();

  // First order: 59,90 − 5,99 + 15,00 = 68,91
  await fill(a.form, 'pierwsza@example.test');
  await expect(a.form.locator('[data-shop-total="total"]')).toContainText('68,91');
  await a.form.getByRole('button', { name: /zamawiam/i }).click();
  await a.page.waitForURL((u) => !u.pathname.endsWith('/zamowienie'), { timeout: 30_000 });
  await expect(a.page.locator('main')).toContainText('68,91');
  expect(a.errors).toEqual([]);
  await a.close();

  // Second order with the same code: refused, nothing placed
  await fill(b.form, 'druga@example.test');
  await b.form.getByRole('button', { name: /zamawiam/i }).click();
  await expect(b.page.getByText(/został już wykorzystany/).first()).toBeVisible();
  expect(b.page.url()).toContain('/zamowienie');
  await b.close();

  // Panel: one code used, linked to the order
  const after = await api.send<{ used: number; codes: { code: string; orderNumber: number | null }[] }>('GET', `/tenants/${store.tenant}/discount-codes/${id}/unique-codes`);
  expect(after.used).toBe(1);
  expect(after.codes.find((x) => x.code === code)!.orderNumber).not.toBeNull();
  await page.reload();
  await expect(page.getByText('Działają tylko kody jednorazowe — KARTA10 jest wyłączony.')).toBeVisible();
  await page.getByRole('button', { name: 'Zarządzaj kodami' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('row', { name: new RegExp(code) })).toContainText('#');
});

async function shopper(browser: Browser, host: string, product: string) {
  const ctx = await browser.newContext({ userAgent: BROWSER_UA, locale: 'pl-PL' });
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const url = `http://${host}:${STOREFRONT_PORT}`;
  await page.goto(url + '/produkty');
  await page.locator('a[href*="/produkt"]', { hasText: product }).first().click();
  const added = page.waitForResponse((r) => r.request().method() === 'POST' && /\/cart\/items$/.test(new URL(r.url()).pathname) && r.ok());
  await page.getByRole('button', { name: /do koszyka/i }).first().click();
  await added;
  await page.goto(url + '/zamowienie');
  return { page, errors, form: page.locator('form:has([name="termsAccepted"])'), close: () => ctx.close() };
}

async function apply(form: ReturnType<import('@playwright/test').Page['locator']>, code: string) {
  await form.locator('.shop-discount__toggle summary').click();
  await form.locator('[data-shop-discount-input]').fill(code);
  await form.locator('[data-shop-discount-apply]').click();
}

async function fill(form: ReturnType<import('@playwright/test').Page['locator']>, email: string) {
  await form.locator('[name="email"]').fill(email);
  await form.locator('[name="firstName"]').fill('Ola');
  await form.locator('[name="lastName"]').fill('Klientka');
  await form.locator('[name="line1"]').fill('ul. Kwiatowa 5/2');
  await form.locator('[name="postalCode"]').fill('30-001');
  await form.locator('[name="city"]').fill('Kraków');
  await form.locator('[name="shippingMethodId"]').first().check();
  await form.locator('[name="termsAccepted"]').check();
}
