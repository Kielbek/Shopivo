import { expect, test } from '@playwright/test';
import { PanelApi, publishedStore } from './support/store-api';

/** Changing a paid order: quantities and an added product, the extra payment to settle, the delivery address. */
test('edycja zamówienia po złożeniu z dopłatą i zmianą adresu', async ({ page }) => {
  const api = new PanelApi(page.request);
  const store = await publishedStore(api, { name: 'Kubek ceramiczny 350 ml', priceMinor: 4990 });
  const t = `/tenants/${store.tenant}`;
  await api.send('POST', `${t}/products`, {
    name: 'Talerz deserowy', status: 'ACTIVE', version: 0,
    variants: [{ optionValues: {}, sku: 'TAL-20', priceMinor: 12900, trackInventory: true, allowBackorder: false, initialStock: 3 }],
  }, 201);
  const products = await api.send<{ items: { id: string; name: string }[] }>('GET', `${t}/products?q=Kubek`);
  const mug = await api.send<{ variants: { id: string }[] }>('GET', `${t}/products/${products.items[0].id}`);
  const methods = await api.send<{ id: string }[]>('GET', `${t}/shipping-methods`);
  const order = await api.send<{ id: string; number: number; version: number }>('POST', `${t}/orders`, {
    lines: [{ variantId: mug.variants[0].id, quantity: 1 }],
    customer: {
      email: `klient-${Date.now()}@example.com`, phone: null, firstName: 'Ola', lastName: 'Nowak', billing: null, customerNote: null,
      shippingMethodId: methods[0].id, paymentMethod: 'MANUAL', termsAccepted: false, marketingConsent: false,
      shippingAddress: { name: 'Ola Nowak', company: null, line1: 'ul. Polna 1', line2: null, postalCode: '00-001', city: 'Warszawa', countryCode: 'PL', phone: null },
    },
  }, 201);
  await api.send('POST', `${t}/orders/${order.id}/paid`, { version: order.version }, 200);

  await page.goto(`/sklep/${store.tenant}/zamowienia/${order.id}`);
  await page.getByRole('button', { name: 'Edytuj', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: `Edytuj zamówienie #${order.number}` });
  await dialog.getByLabel('Ilość Kubek ceramiczny 350 ml').fill('2');
  await dialog.getByLabel('Dodaj produkt').fill('Talerz');
  await dialog.getByRole('button', { name: /Talerz deserowy/ }).click();
  // Priced by the server: 2 × 49,90 + 129,00 + delivery 15,00; the customer paid 64,90
  await expect(dialog).toContainText('243,80');
  await expect(dialog).toContainText('Klient dopłaci');
  await expect(dialog).toContainText('178,90');
  await dialog.getByRole('button', { name: 'Zapisz zmiany' }).click();
  await expect(page.getByText('Zapisano zmiany. Klient dostanie e-mail.')).toBeVisible();
  await expect(dialog).toBeHidden();

  await expect(page.getByRole('link', { name: 'Talerz deserowy' })).toBeVisible();
  await expect(page.getByText('Do dopłaty przez klienta:')).toContainText('178,90');
  await expect(page.getByText(/Zmieniono produkty: Kubek ceramiczny 350 ml: 1 → 2 szt., dodano 1 × Talerz deserowy/)).toBeVisible();
  await page.getByRole('button', { name: 'Oznacz jako rozliczone' }).click();
  await expect(page.getByText('Różnica rozliczona.')).toBeVisible();
  await expect(page.getByText('Otrzymano dopłatę 178,90 zł')).toBeVisible();
  await expect(page.getByText('Do dopłaty przez klienta:')).toBeHidden();

  // The delivery address, before the parcel leaves
  await page.getByRole('button', { name: 'Zmień', exact: true }).click();
  const address = page.getByRole('dialog', { name: 'Zmień adres dostawy' });
  await address.getByLabel('Ulica i numer').fill('ul. Długa 7');
  await address.getByLabel('Kod pocztowy').fill('31-001');
  await address.getByLabel('Miejscowość').fill('Kraków');
  await address.getByRole('button', { name: 'Zapisz adres' }).click();
  await expect(page.getByText('Zmieniono adres dostawy.')).toBeVisible();
  await expect(page.locator('address').first()).toContainText('31-001 Kraków');
});
