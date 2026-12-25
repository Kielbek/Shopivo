import { expect, test } from '@playwright/test';
import { PanelApi, publishedStore } from './support/store-api';

const STOREFRONT_PORT = process.env['E2E_STOREFRONT_PORT'] ?? '4000';

/**
 * English store: the owner turns English on in Ustawienia → Języki and translates the product's name in the product
 * editor; the customer switches the store to English in the footer and sees the template, the product and the cart
 * in English at /en/….
 */
test('Języki: sklep po angielsku z przetłumaczonym produktem', async ({ page, browser }) => {
  const api = new PanelApi(page.request);
  const store = await publishedStore(api, { name: 'Lampa biurkowa', priceMinor: 10_000 });

  await page.goto(`/sklep/${store.tenant}/ustawienia/sklep-i-zakupy`);
  await page.getByRole('link', { name: /Języki/ }).click();
  await expect(page.getByRole('heading', { name: 'Języki sklepu' })).toBeVisible();
  await page.getByRole('checkbox', { name: /angielski/ }).check();
  await page.getByRole('button', { name: 'Zapisz języki' }).click();
  await expect(page.getByRole('heading', { name: 'Własne teksty' })).toBeVisible();
  // the merchant's own text wins over the template's translation
  await page.getByRole('button', { name: 'Dodaj tekst' }).click();
  await page.getByRole('textbox', { name: 'Tekst po polsku, wiersz 1' }).fill('Twój koszyk');
  await page.getByRole('textbox', { name: 'Tłumaczenie, wiersz 1' }).fill('Your basket');
  await page.getByRole('button', { name: 'Zapisz teksty' }).click();
  await expect(page.getByText('Zapisano własne teksty.')).toBeVisible();

  await page.goto(`/sklep/${store.tenant}/produkty`);
  await page.getByRole('link', { name: 'Lampa biurkowa' }).first().click();
  await expect(page.getByRole('heading', { name: 'Tłumaczenia' })).toBeVisible();
  await page.getByRole('textbox', { name: 'Nazwa (angielski)' }).fill('Desk lamp');
  await page.getByRole('button', { name: 'Zapisz tłumaczenia' }).click();
  await expect(page.getByText('Zapisano tłumaczenia produktu.')).toBeVisible();

  const shopper = await browser.newPage();
  await shopper.goto(`http://${store.host}:${STOREFRONT_PORT}/produkt/lampa-biurkowa`);
  await expect(shopper.getByRole('heading', { name: 'Lampa biurkowa' })).toBeVisible();
  await shopper.getByRole('link', { name: 'English' }).click();
  await expect(shopper).toHaveURL(/\/en\/produkt\/lampa-biurkowa$/);
  await expect(shopper.locator('html')).toHaveAttribute('lang', 'en');
  await expect(shopper.getByRole('heading', { name: 'Desk lamp' })).toBeVisible();
  await shopper.getByRole('button', { name: /^Add to cart/ }).first().click();
  // the counter label is built by the shop script from a translated template
  await expect(shopper.getByRole('link', { name: 'Cart (1)' })).toBeVisible();
  await shopper.goto(`http://${store.host}:${STOREFRONT_PORT}/en/koszyk`);
  await expect(shopper.getByRole('heading', { name: 'Your basket' })).toBeVisible();
  await expect(shopper.getByText('Desk lamp').first()).toBeVisible();
  await expect(shopper.getByText(/100\.00/).first()).toBeVisible();
  // the Polish store stays Polish
  await shopper.getByRole('link', { name: 'Polski' }).click();
  await expect(shopper).toHaveURL(/\/koszyk$/);
  await expect(shopper.getByText('Lampa biurkowa').first()).toBeVisible();
  await shopper.close();
});
