import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { PanelApi, publishedStore } from './support/store-api';

/**
 * Shipping many orders at once: the merchant ticks orders on the list, creates their shipments at the carrier with the
 * default parcel (the development carrier simulator), and downloads all labels as one PDF. Then the automatic shipment:
 * with "create the shipment by itself" on, a new cash-on-delivery order has its label ready without any click.
 */
test('zbiorcze przesyłki i etykiety w jednym PDF, automatyczna przesyłka', async ({ page }) => {
  const api = new PanelApi(page.request);
  const store = await publishedStore(api);
  const t = `/tenants/${store.tenant}`;

  // The carrier simulator connected and a parcel-locker method linked to it
  await api.send('PUT', `${t}/carriers/fake`, { credentials: { apiKey: 'klucz-e2e' }, sandbox: true, version: -1 });
  await api.send('POST', `${t}/carriers/fake/test`, {});
  await api.send('POST', `${t}/carriers/fake/enabled`, { enabled: true });
  const method = await api.send<{ id: string }>('POST', `${t}/shipping-methods`,
    { name: 'Paczkomat', type: 'PARCEL_LOCKER', priceMinor: 1399, active: true, version: 0, carrier: 'fake' }, 201);
  const products = await api.send<{ items: { id: string }[] }>('GET', `${t}/products`);
  const product = await api.send<{ variants: { id: string }[] }>('GET', `${t}/products/${products.items[0].id}`);
  const variantId = product.variants[0].id;
  const order = (name: string) => api.send<{ number: number }>('POST', `${t}/orders`, {
    lines: [{ variantId, quantity: 1 }],
    customer: {
      email: `${name.toLowerCase()}@example.com`, phone: '600100200', firstName: name, lastName: 'Paczkowa',
      shippingAddress: { name: `${name} Paczkowa`, line1: 'ul. Długa 3', postalCode: '30-001', city: 'Kraków', countryCode: 'PL' },
      shippingMethodId: method.id, paymentMethod: 'COD', termsAccepted: true, marketingConsent: false, pickupPointCode: 'KRA01M',
    },
  }, 201);
  await order('Ala');
  await order('Ola');

  // List: tick both, create shipments with the default parcel
  await page.goto(`/sklep/${store.tenant}/zamowienia`);
  await page.getByRole('checkbox', { name: 'Zaznacz wszystkie na stronie' }).check();
  await page.getByRole('button', { name: 'Utwórz przesyłki', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Utwórz przesyłki' });
  await expect(dialog.getByText('Paczkomat: gabaryt')).toBeVisible();
  await dialog.getByRole('button', { name: 'Utwórz przesyłki (2)' }).click();
  await expect(dialog.getByText('Utworzono 2 przesyłki.')).toBeVisible();

  // One PDF with both labels
  const download = page.waitForEvent('download');
  const labelsResponse = page.waitForResponse((r) => r.url().endsWith('/shipments/labels'));
  await dialog.getByRole('button', { name: 'Pobierz etykiety (2)' }).click();
  expect((await labelsResponse).headers()['x-labels-count']).toBe('2');
  const file = await download;
  expect(file.suggestedFilename()).toBe('etykiety.pdf');
  const pdf = readFileSync((await file.path())!).toString('latin1');
  expect(pdf.startsWith('%PDF-')).toBeTruthy();
  await dialog.getByRole('button', { name: 'Zamknij', exact: true }).last().click();

  // Settings → Shipping: automatic shipments on
  await page.goto(`/sklep/${store.tenant}/wysylka`);
  await page.getByRole('switch', { name: /Twórz przesyłkę automatycznie/ }).check();
  await page.getByRole('button', { name: 'Zapisz', exact: true }).click();
  await expect(page.getByText('Zapisano. Przesyłki będą tworzone automatycznie.')).toBeVisible();

  // A new cash-on-delivery order gets its shipment by itself
  const third = await order('Ela');
  const orders = await api.send<{ items: { id: string; number: number }[] }>('GET', `${t}/orders?q=${third.number}`);
  const id = orders.items[0].id;
  await expect.poll(async () => (await api.send<unknown[]>('GET', `${t}/orders/${id}/shipments`)).length, { timeout: 15_000 }).toBe(1);
  await page.goto(`/sklep/${store.tenant}/zamowienia/${id}`);
  await expect(page.getByRole('button', { name: 'Pobierz etykietę PDF' })).toBeVisible();
});
