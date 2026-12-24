import { expect, test } from '@playwright/test';
import { PanelApi, publishedStore } from './support/store-api';

const STOREFRONT_PORT = process.env['E2E_STOREFRONT_PORT'] ?? '4000';
const BROWSER_UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

/**
 * Bundles: the merchant builds a set from other products in the product editor (3 × kubek + 1 × spodek), sees how many
 * sets the stock makes, the store shows what is inside, and an order takes the parts from stock.
 */
test('zestaw ze składników: skład w edytorze, stan ze składników, lista w sklepie, zamówienie zdejmuje składniki', async ({ page, browser }) => {
  const api = new PanelApi(page.request);
  const store = await publishedStore(api); // Kubek ceramiczny 350 ml, 59,90 zł, 10 szt.
  const t = `/tenants/${store.tenant}`;
  const one = (name: string, priceMinor: number, stock: number) => ({ name, status: 'ACTIVE', version: 0,
    variants: [{ optionValues: {}, priceMinor, trackInventory: true, allowBackorder: false, initialStock: stock }] });
  await api.send('POST', `${t}/products`, one('Spodek ceramiczny', 1990, 4), 201);
  const set = await api.send<{ id: string; slug: string; variants: { id: string }[] }>('POST', `${t}/products`, one('Zestaw kawowy', 17900, 0), 201);

  await page.goto(`/sklep/${store.tenant}/produkty/${set.id}`);
  const card = page.locator('sv-product-bundle');
  await expect(card).toContainText('To zwykły produkt.');
  const search = card.getByLabel('Szukaj składnika zestawu');
  await search.fill('Kubek');
  await card.getByRole('button', { name: /Kubek ceramiczny 350 ml/ }).click();
  await card.getByLabel('Ilość: Kubek ceramiczny 350 ml').fill('3');
  await card.getByLabel('Ilość: Kubek ceramiczny 350 ml').press('Tab');
  await search.fill('Spodek');
  await card.getByRole('button', { name: /Spodek ceramiczny/ }).click();
  // 3 × 59,90 + 19,90 = 199,60 zł; the set costs 179,00 zł; min(10 / 3, 4) = 3 sets
  await expect(card.locator('[data-parts-price]')).toHaveText(/199,60/);
  await expect(card).toContainText('taniej o 20,60');
  await expect(card.locator('[data-sets]')).toHaveText('3');
  await card.getByRole('button', { name: 'Zapisz skład' }).click();
  await expect(page.getByText('Zapisano skład zestawu.')).toBeVisible();
  // the stock is no longer typed in by hand
  await expect(page.locator('#v0-stock')).toHaveCount(0);
  await expect(page.locator('[data-bundle-stock]')).toContainText('3 szt.');

  // The store: what is inside, with a link to the part on sale
  const shop = await browser.newContext({ userAgent: BROWSER_UA, locale: 'pl-PL' });
  const sp = await shop.newPage();
  await sp.goto(`http://${store.host}:${STOREFRONT_PORT}/produkt/${set.slug}`);
  const inside = sp.locator('.shop-bundle');
  await expect(inside).toContainText('W zestawie');
  await expect(inside.locator('li').first()).toContainText('3 ×');
  await expect(inside.getByRole('link', { name: 'Kubek ceramiczny 350 ml' })).toHaveAttribute('href', /\/produkt\//);
  await shop.close();

  // An order of 1 set reserves the parts: kubek 10 → 7 free, spodek 4 → 3, so 2 sets are left
  const methods = await api.send<{ id: string }[]>('GET', `${t}/shipping-methods`);
  const order = await api.send<{ id: string }>('POST', `${t}/orders`, {
    lines: [{ variantId: set.variants[0].id, quantity: 1 }],
    customer: { email: 'zestaw@example.test', firstName: 'Ola', lastName: 'Nowak', shippingMethodId: methods[0].id, paymentMethod: 'MANUAL',
      termsAccepted: false, marketingConsent: false,
      shippingAddress: { name: 'Ola Nowak', company: null, line1: 'ul. Polna 1', line2: null, postalCode: '00-001', city: 'Warszawa', countryCode: 'PL', phone: null } },
  }, 201);
  await page.reload();
  await expect(card.locator('[data-sets]')).toHaveText('2');
  await expect(card).toContainText('dostępne 7 szt.');

  // The order says what to pack for the set
  await page.goto(`/sklep/${store.tenant}/zamowienia/${order.id}`);
  const parts = page.locator('[data-order-parts]');
  await expect(parts.getByRole('listitem')).toHaveCount(2);
  await expect(parts.getByRole('listitem').first()).toContainText('3 × Kubek ceramiczny 350 ml');
  await expect(parts.getByRole('listitem').nth(1)).toContainText('1 × Spodek ceramiczny');
});
