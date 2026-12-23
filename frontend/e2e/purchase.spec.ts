import { expect, test } from '@playwright/test';
import { emailTo, uniqueEmail } from './support/mailpit';
import { PanelApi, publishedStore } from './support/store-api';

/**
 * The whole purchase on the real stack: a merchant's published store (set up through the API), a shopper who finds
 * the product, adds it to the cart and orders it with a bank transfer in the server-rendered store, the e-mails
 * to both sides, and the order and stock in the merchant panel.
 */
const STOREFRONT_PORT = process.env['E2E_STOREFRONT_PORT'] ?? '4000';
// Visits from headless browsers count as bots; the store's own counters need a normal browser.
const BROWSER_UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

test('klient kupuje produkt przelewem, sprzedawca widzi zamówienie w panelu', async ({ page, browser }) => {
  const api = new PanelApi(page.request);
  const store = await publishedStore(api);
  const shopUrl = `http://${store.host}:${STOREFRONT_PORT}`;
  const shopper = uniqueEmail('klient');

  const shop = await browser.newContext({ userAgent: BROWSER_UA, locale: 'pl-PL' });
  const s = await shop.newPage();
  const errors: string[] = [];
  s.on('pageerror', (e) => errors.push(e.message));

  // Catalogue → product page
  await s.goto(shopUrl + '/produkty');
  await s.locator('a[href*="/produkt"]', { hasText: store.product }).first().click();
  await expect(s.locator('h1')).toContainText(store.product);
  await expect(s.locator('main')).toContainText('59,90');

  // Add to cart; the cart page has the line and the total
  // The cart cookie appears when the cart is created, before the line is added: wait for the line itself.
  const added = s.waitForResponse((r) => r.request().method() === 'POST' && /\/cart\/items$/.test(new URL(r.url()).pathname) && r.ok());
  await s.getByRole('button', { name: /do koszyka/i }).first().click();
  await added;
  await s.goto(shopUrl + '/koszyk');
  await expect(s.locator('main')).toContainText(store.product);

  // Checkout: contact, address, courier, bank transfer, terms
  await s.goto(shopUrl + '/zamowienie');
  const form = s.locator('form:has([name="termsAccepted"])');
  await form.locator('[name="email"]').fill(shopper);
  await form.locator('[name="firstName"]').fill('Ola');
  await form.locator('[name="lastName"]').fill('Klientka');
  await form.locator('[name="line1"]').fill('ul. Kwiatowa 5/2');
  await form.locator('[name="postalCode"]').fill('30-001');
  await form.locator('[name="city"]').fill('Kraków');
  await form.locator('[name="shippingMethodId"]').first().check();
  await form.locator('[name="paymentMethod"][value="BANK_TRANSFER"]').check();

  // Without the terms the order is not placed
  await form.getByRole('button', { name: /zamawiam/i }).click();
  await expect(s).toHaveURL(/\/zamowienie$/);
  await form.locator('[name="termsAccepted"]').check();
  await form.getByRole('button', { name: /zamawiam/i }).click();

  // Confirmation: order number and the merchant's bank details (59,90 + 15,00 delivery)
  await s.waitForURL((u) => !u.pathname.endsWith('/zamowienie'), { timeout: 30_000 });
  const main = s.locator('main');
  await expect(main).toContainText('1001');
  await expect(main).toContainText('74,90');
  await expect(main).toContainText(/PL\s?61\s?1090/);
  expect(errors).toEqual([]);

  // E-mails: confirmation to the shopper, notice to the merchant
  expect((await emailTo(shopper, 'Potwierdzenie zamówienia')).subject).toContain('1001');
  expect((await emailTo(store.email, 'Nowe zamówienie')).text).toContain('Ola Klientka');

  // Merchant panel (same session as the setup): the order on the list and its page, stock 10 → 9
  await page.goto(`/sklep/${store.tenant}/zamowienia`);
  await expect(page.getByText('Ola Klientka').first()).toBeVisible();
  await page.getByText('Ola Klientka').first().click();
  await expect(page.getByText(store.product).first()).toBeVisible();
  await expect(page.getByText('74,90 zł').first()).toBeVisible();
  const products = await api.send<{ items: { name: string; stock: number }[] }>('GET', `/tenants/${store.tenant}/products`);
  expect(products.items.find((p) => p.name === store.product)?.stock).toBe(9);

  await shop.close();
});
