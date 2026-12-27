import { expect, test } from '@playwright/test';
import { uniqueEmail } from './support/mailpit';
import { PanelApi, publishedStore } from './support/store-api';

/**
 * „Powiadom mnie, gdy wróci”: the product sells out, a shopper leaves an e-mail on the server-rendered product page,
 * and the merchant sees in Magazyn who waits for what. (The e-mail itself, sent once the stock is back, is covered by
 * StockAlertsIT: the job runs every few minutes.)
 */
const STOREFRONT_PORT = process.env['E2E_STOREFRONT_PORT'] ?? '4000';
const BROWSER_UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

test('klient zapisuje się na powrót wyprzedanego produktu, sprzedawca widzi to w Magazynie', async ({ page, browser }) => {
  const api = new PanelApi(page.request);
  const store = await publishedStore(api, { name: 'Dzbanek kamionkowy', priceMinor: 8900 });
  const t = `/tenants/${store.tenant}`;
  const stock = await api.send<{ items: { variantId: string; productName: string }[] }>('GET', `${t}/inventory?page=0&size=50`);
  const variant = stock.items.find((i) => i.productName === store.product)!.variantId;
  await api.send('POST', `${t}/inventory/${variant}/adjust`, { mode: 'SET', quantity: 0, reason: 'CORRECTION' });

  const shop = await browser.newContext({ userAgent: BROWSER_UA, locale: 'pl-PL' });
  const s = await shop.newPage();
  const errors: string[] = [];
  s.on('pageerror', (e) => errors.push(e.message));
  await s.goto(`http://${store.host}:${STOREFRONT_PORT}/produkty`);
  await s.locator('a[href*="/produkt"]', { hasText: store.product }).first().click();
  await expect(s.locator('h1')).toContainText(store.product);

  const form = s.locator('form[data-shop-form="notify"]');
  await expect(form).toContainText('Powiadom mnie, gdy wróci');
  await form.locator('[name="email"]').fill('nie-mail');
  await form.getByRole('button', { name: 'Powiadom mnie' }).click();
  await expect(form.locator('[data-shop-error]')).toHaveText('Podaj prawidłowy adres e-mail.');
  const shopper = uniqueEmail('czeka');
  await form.locator('[name="email"]').fill(shopper);
  await form.getByRole('button', { name: 'Powiadom mnie' }).click();
  const done = s.locator('[data-shop-done]').filter({ hasText: 'Zapisane.' });
  await expect(done).toBeVisible();
  await expect(done).toContainText(shopper);
  expect(errors).toEqual([]);
  await shop.close();

  // Magazyn: who waits for what, and the way to the stock row
  await page.goto(`/sklep/${store.tenant}/magazyn`);
  const card = page.locator('sv-stock-alerts-card');
  await expect(card).toContainText('Klienci czekają na powrót');
  await expect(card).toContainText('1 osoba na 1 wariant');
  await expect(card.getByRole('link', { name: store.product })).toBeVisible();
  await card.getByRole('button', { name: 'Uzupełnij stan' }).click();
  await expect(page.getByRole('searchbox', { name: 'Szukaj w magazynie' })).toHaveValue(/.+/);
});
