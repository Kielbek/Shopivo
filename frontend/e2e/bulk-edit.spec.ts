import { expect, test } from '@playwright/test';
import { PanelApi, publishedStore } from './support/store-api';

/** Prices and stock of the selected products, with the preview before saving. */
test('zbiorcza zmiana cen i stanów z podglądem', async ({ page }) => {
  const api = new PanelApi(page.request);
  const store = await publishedStore(api, { name: 'Kubek ceramiczny 350 ml', priceMinor: 4990 });
  const t = `/tenants/${store.tenant}`;
  await api.send('POST', `${t}/products`, {
    name: 'Talerz deserowy', status: 'ACTIVE', version: 0,
    variants: [{ optionValues: {}, sku: 'TAL-20', priceMinor: 12900, trackInventory: true, allowBackorder: false, initialStock: 3 }],
  }, 201);

  await page.goto(`/sklep/${store.tenant}/produkty`);
  await page.getByRole('checkbox', { name: 'Zaznacz wszystkie na stronie' }).check();
  const bar = page.getByRole('region', { name: 'Akcje na zaznaczonych' });

  // Prices: -20%, ending in ,99; the preview shows the result before anything is saved
  await bar.getByRole('button', { name: 'Zmień ceny' }).click();
  const dialog = page.getByRole('dialog', { name: 'Zmień ceny' });
  await dialog.getByLabel('Procent').fill('20');
  await dialog.locator('#bulk-price-rounding').click();
  await page.getByRole('option', { name: /Do końcówki ,99/ }).click();
  const row = dialog.getByRole('row', { name: /Talerz deserowy/ });
  await expect(row).toContainText('129,00');
  await expect(row).toContainText('102,99');
  await expect(dialog).toContainText('zmieni się: 2 warianty');
  await dialog.getByRole('button', { name: 'Zapisz zmiany (2)' }).click();
  await expect(page.getByText('Zmieniono ceny: 2 warianty.')).toBeVisible();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('row', { name: /Talerz deserowy/ })).toContainText('102,99');

  // Stock: +5 for both
  await page.getByRole('checkbox', { name: 'Zaznacz wszystkie na stronie' }).check();
  await bar.getByRole('button', { name: 'Zmień stany' }).click();
  const stock = page.getByRole('dialog', { name: 'Zmień stany magazynowe' });
  await stock.getByLabel('Sztuki').fill('5');
  await expect(stock.getByRole('row', { name: /Talerz deserowy/ })).toContainText('8 szt.');
  await stock.getByRole('button', { name: 'Zapisz zmiany (2)' }).click();
  await expect(page.getByText('Zmieniono stany: 2 warianty.')).toBeVisible();

  // Taking away more than there is: the preview explains which product, nothing can be saved
  await page.getByRole('checkbox', { name: 'Zaznacz wszystkie na stronie' }).check();
  await bar.getByRole('button', { name: 'Zmień stany' }).click();
  await stock.locator('#bulk-stock-mode').click();
  await page.getByRole('option', { name: 'Odejmij sztuki' }).click();
  await stock.getByLabel('Sztuki').fill('9');
  await expect(stock.getByRole('alert')).toContainText('Talerz deserowy');
  await expect(stock.getByRole('button', { name: 'Zapisz zmiany' })).toBeDisabled();
});
