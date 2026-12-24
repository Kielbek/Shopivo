import { expect, test } from '@playwright/test';
import { PanelApi, publishedStore } from './support/store-api';

const STOREFRONT_PORT = process.env['E2E_STOREFRONT_PORT'] ?? '4000';
const BROWSER_UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

/**
 * Gift cards: the merchant issues a 100 zł card in the panel and sees its code once; a shopper types it at checkout
 * instead of a discount code, the card pays the whole order (no payment choice), and the panel shows what is left.
 */
test('karta podarunkowa: wydanie w panelu, zapłata w kasie, saldo i historia', async ({ page, browser }) => {
  const api = new PanelApi(page.request);
  const store = await publishedStore(api); // Kubek ceramiczny 350 ml, 59,90 zł; Kurier 15 zł

  // Panel: issue a card; the full code is shown once
  await page.goto(`/sklep/${store.tenant}/promocje/karty`);
  await expect(page.getByText('Nie masz jeszcze kart podarunkowych')).toBeVisible();
  await page.getByRole('button', { name: 'Wydaj kartę' }).first().click();
  await page.getByLabel('Wartość').fill('100');
  await page.getByLabel('Imię odbiorcy').fill('Ola');
  await page.locator('#gc-issue-form').evaluate((f: HTMLFormElement) => f.requestSubmit());
  const codeEl = page.locator('[data-gift-card-code]');
  await expect(codeEl).toHaveText(/^[2-9A-Z]{4}-[2-9A-Z]{4}-[2-9A-Z]{4}-[2-9A-Z]{4}$/);
  const code = (await codeEl.textContent())!.trim();
  await page.getByRole('button', { name: 'Gotowe' }).click();
  const row = page.locator('[data-gift-card-row]');
  await expect(row).toHaveCount(1);
  await expect(row).toContainText('···· ' + code.slice(-4));
  await expect(row).toContainText('Aktywna');
  await expect(row).toContainText('100,00');

  // Store: the code goes into the discount field; the card covers 59,90 + 15,00 = 74,90
  const shop = await browser.newContext({ userAgent: BROWSER_UA, locale: 'pl-PL' });
  const s = await shop.newPage();
  const errors: string[] = [];
  s.on('pageerror', (e) => errors.push(e.message));
  const shopUrl = `http://${store.host}:${STOREFRONT_PORT}`;
  await s.goto(shopUrl + '/produkty');
  await s.locator('a[href*="/produkt"]', { hasText: store.product }).first().click();
  const added = s.waitForResponse((r) => r.request().method() === 'POST' && /\/cart\/items$/.test(new URL(r.url()).pathname) && r.ok());
  await s.getByRole('button', { name: /do koszyka/i }).first().click();
  await added;
  await s.goto(shopUrl + '/zamowienie');
  const form = s.locator('form:has([name="termsAccepted"])');
  await form.locator('.shop-discount__toggle summary').click();
  await form.getByLabel('Kod rabatowy lub kod karty podarunkowej').fill(code.toLowerCase());
  await form.locator('[data-shop-discount-apply]').click();
  await expect(form.locator('.shop-discount__applied')).toContainText('Karta ···· ' + code.slice(-4));
  await expect(form.locator('.shop-discount__applied')).toContainText('Saldo 100,00');

  await form.locator('[name="email"]').fill('karta-e2e@example.test');
  await form.locator('[name="firstName"]').fill('Ola');
  await form.locator('[name="lastName"]').fill('Klientka');
  await form.locator('[name="line1"]').fill('ul. Kwiatowa 5/2');
  await form.locator('[name="postalCode"]').fill('30-001');
  await form.locator('[name="city"]').fill('Kraków');
  await form.locator('[name="shippingMethodId"]').first().check();
  await expect(form.getByText('Karta podarunkowa pokrywa całe zamówienie')).toBeVisible();
  await expect(form.locator('[data-shop-total="gift_card"]')).toContainText('74,90');
  await form.locator('[name="termsAccepted"]').check();
  await form.getByRole('button', { name: /zamawiam/i }).click();

  // Confirmation: paid by the card, nothing left to pay
  await s.waitForURL((u) => !u.pathname.endsWith('/zamowienie'), { timeout: 30_000 });
  const main = s.locator('main');
  await expect(main).toContainText(/Karta podarunkowa\s*−74,90/);
  await expect(main).not.toContainText('Do zapłaty');
  await expect(main).not.toContainText(/PL\s?61\s?1090/);
  expect(errors).toEqual([]);
  await shop.close();

  // Panel: 25,10 zł left, with the payment in the history; the order shows the card
  await page.reload();
  await expect(row).toContainText('25,10');
  await row.locator('button').first().click();
  await expect(page.locator('[data-gift-card-balance]')).toHaveText(/25,10/);
  const history = page.locator('[data-gift-card-history] li');
  await expect(history).toHaveCount(2);
  await expect(history.nth(0)).toContainText('Płatność za zamówienie');
  await expect(history.nth(0)).toContainText('−74,90');
  await expect(history.nth(1)).toContainText('Wydanie karty');
  await history.nth(0).getByRole('link').click();
  await expect(page.locator('[data-order-gift-card]')).toContainText('−74,90');
  await expect(page.getByText('Opłacone').first()).toBeVisible();

  // A digital product sold as a card: the switch in the editor replaces the download files
  const digital = await api.send<{ id: string }>('POST', `/tenants/${store.tenant}/products`, { name: 'Karta podarunkowa', type: 'DIGITAL', status: 'DRAFT',
    version: 0, variants: [{ optionValues: {}, priceMinor: 10000, trackInventory: false, allowBackorder: false, initialStock: 0 }] }, 201);
  await page.goto(`/sklep/${store.tenant}/produkty/${digital.id}`);
  await expect(page.locator('sv-product-files')).toBeVisible();
  await page.locator('[data-product-gift-card]').check();
  await expect(page.getByText('Produkt jest teraz kartą podarunkową.')).toBeVisible();
  await expect(page.locator('sv-product-files')).toHaveCount(0);
  await page.reload();
  await expect(page.locator('[data-product-gift-card]')).toBeChecked();
});
