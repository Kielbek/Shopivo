import { expect, test } from '@playwright/test';
import { emailTo } from './support/mailpit';
import { PanelApi, publishedStore } from './support/store-api';

/** A rule from an example: a large order tags the customer, e-mails the team and shows up on the order's timeline. */
test('automatyzacja: duże zamówienie → tag VIP i e-mail do zespołu', async ({ page }) => {
  const api = new PanelApi(page.request);
  const store = await publishedStore(api, { name: 'Kubek ceramiczny 350 ml', priceMinor: 49900 });
  const t = `/tenants/${store.tenant}`;

  await page.goto(`/sklep/${store.tenant}/automatyzacje`);
  await expect(page.getByText('Brak reguł')).toBeVisible();
  await page.getByRole('button', { name: /Duże zamówienie/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Nowa reguła' });
  await expect(dialog.getByLabel('Nazwa')).toHaveValue('Duże zamówienie');
  await expect(dialog.getByLabel('Kwota w zł')).toHaveValue('500');
  await dialog.getByRole('button', { name: 'Dodaj warunek' }).click();
  await dialog.getByLabel('Warunek 2', { exact: true }).selectOption('PAYMENT_METHOD');
  await dialog.getByLabel('Sposób płatności').selectOption('MANUAL');
  await dialog.getByRole('button', { name: 'Zapisz regułę' }).click();
  await expect(page.getByText('Reguła działa od teraz')).toBeVisible();
  await expect(page.getByText('Gdy zamówienie zostanie złożone, jeśli kwota od 500,00')).toBeVisible();
  await expect(page.getByText('Jeszcze nie uruchomiona')).toBeVisible();

  const products = await api.send<{ items: { id: string }[] }>('GET', `${t}/products?q=Kubek`);
  const mug = await api.send<{ variants: { id: string }[] }>('GET', `${t}/products/${products.items[0].id}`);
  const methods = await api.send<{ id: string }[]>('GET', `${t}/shipping-methods`);
  const order = await api.send<{ id: string; number: number; customerId: string }>('POST', `${t}/orders`, {
    lines: [{ variantId: mug.variants[0].id, quantity: 1 }],
    customer: {
      email: `klient-${Date.now()}@example.com`, phone: null, firstName: 'Ola', lastName: 'Nowak', billing: null, customerNote: null,
      shippingMethodId: methods[0].id, paymentMethod: 'MANUAL', termsAccepted: false, marketingConsent: false,
      shippingAddress: { name: 'Ola Nowak', company: null, line1: 'ul. Polna 1', line2: null, postalCode: '00-001', city: 'Warszawa', countryCode: 'PL', phone: null },
    },
  }, 201);
  const mail = await emailTo(store.email, `Duże zamówienie: zamówienie nr ${order.number}`);
  expect(mail.text).toContain('zapakuj starannie');

  await page.goto(`/sklep/${store.tenant}/zamowienia/${order.id}`);
  await expect(page.getByText('Automatyzacja „Duże zamówienie”: tag klienta „VIP”, e-mail do zespołu (1 osoba)')).toBeVisible();
  await page.goto(`/sklep/${store.tenant}/klienci/${order.customerId}`);
  await expect(page.getByText('VIP', { exact: true }).first()).toBeVisible();

  await page.goto(`/sklep/${store.tenant}/automatyzacje`);
  await expect(page.getByText(/Uruchomiona 1 raz/)).toBeVisible();
  await page.getByRole('button', { name: 'Duże zamówienie' }).click();
  const edit = page.getByRole('dialog', { name: 'Edytuj regułę' });
  await expect(edit.getByRole('link', { name: `#${order.number}` })).toBeVisible();
  await edit.getByRole('button', { name: 'Anuluj' }).click();
  await page.getByRole('switch', { name: 'Wyłącz regułę Duże zamówienie' }).click();
  await expect(page.getByText('Reguła „Duże zamówienie” wyłączona')).toBeVisible();
  await expect(page.getByRole('switch', { name: 'Włącz regułę Duże zamówienie' })).not.toBeChecked();
});
