import { expect, test } from '@playwright/test';
import { PanelApi, publishedStore } from './support/store-api';

/**
 * VAT OSS: the owner turns the procedure on with Germany's reduced rate; an order shipped to Germany carries German
 * VAT inside the same gross price; the quarterly report lists it by rate and exports to CSV.
 */
test('VAT OSS: VAT kraju klienta i raport kwartalny', async ({ page }) => {
  const api = new PanelApi(page.request);
  const store = await publishedStore(api, { name: 'Lampa biurkowa', priceMinor: 11_900 });
  const t = `/tenants/${store.tenant}`;

  await page.goto(`/sklep/${store.tenant}/ustawienia/sklep-i-zakupy`);
  await page.getByRole('link', { name: /VAT OSS/ }).click();
  await expect(page.getByRole('heading', { name: 'Procedura OSS' })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Stawka podstawowa: Niemcy' })).toHaveValue('19');
  await page.getByRole('checkbox', { name: /Nalicz VAT kraju klienta/ }).check();
  await page.getByRole('textbox', { name: 'Stawka obniżona: Niemcy' }).fill('7');
  await page.getByRole('button', { name: 'Zapisz', exact: true }).click();
  await expect(page.getByText('Zapisano ustawienia VAT OSS.')).toBeVisible();

  // An order to Berlin: 119 zł gross, 19 zł German VAT inside
  const products = await api.send<{ items: { id: string }[] }>('GET', `${t}/products`, undefined, 200);
  const product = await api.send<{ variants: { id: string }[] }>('GET', `${t}/products/${products.items[0].id}`, undefined, 200);
  const methods = await api.send<{ id: string; type: string }[]>('GET', `${t}/shipping-methods`, undefined, 200);
  const order = await api.send<{ taxMinor: number; totalMinor: number; shippingMinor: number }>('POST', `${t}/orders`, {
    lines: [{ variantId: product.variants[0].id, quantity: 1 }],
    customer: {
      email: 'anna@example.com', firstName: 'Anna', lastName: 'Schmidt', termsAccepted: true, marketingConsent: false,
      shippingAddress: { name: 'Anna Schmidt', line1: 'Hauptstraße 1', postalCode: '10115', city: 'Berlin', countryCode: 'DE' },
      shippingMethodId: methods.find((m) => m.type !== 'DIGITAL')!.id, paymentMethod: 'BANK_TRANSFER',
    },
  }, 201);
  const shippingVat = Math.round((order.shippingMinor * 1900) / 11900);
  expect(order.taxMinor).toBe(1900 + shippingVat);

  // The quarterly report with the ECB rate typed in
  await page.reload();
  await page.getByLabel('Kurs EBC (zł za 1 EUR)').fill('4,00');
  await page.getByRole('button', { name: 'Pokaż' }).click();
  const row = page.getByRole('region', { name: 'Raport kwartalny' }).getByRole('row', { name: /Niemcy/ });
  await expect(row).toContainText('19%');
  await expect(page.getByText('1 zamówień.')).toBeVisible();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Pobierz CSV' }).click();
  expect((await download).suggestedFilename()).toMatch(/^oss-\d{4}-q[1-4]\.csv$/);
});
