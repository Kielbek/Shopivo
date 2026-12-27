import { expect, test } from '@playwright/test';
import { emailTo } from './support/mailpit';
import { PanelApi, publishedStore } from './support/store-api';

/** The member's own summary e-mail: turned on in Powiadomienia, a test one on demand, turned off again. */
test('podsumowanie sprzedaży e-mailem: włączenie, próbne, wyłączenie', async ({ page }) => {
  const api = new PanelApi(page.request);
  const store = await publishedStore(api, { name: 'Kubek ceramiczny 350 ml', priceMinor: 4990 });
  const t = `/tenants/${store.tenant}`;
  const products = await api.send<{ items: { id: string }[] }>('GET', `${t}/products?q=Kubek`);
  const mug = await api.send<{ variants: { id: string }[] }>('GET', `${t}/products/${products.items[0].id}`);
  const methods = await api.send<{ id: string }[]>('GET', `${t}/shipping-methods`);
  await api.send('POST', `${t}/orders`, {
    lines: [{ variantId: mug.variants[0].id, quantity: 1 }],
    customer: {
      email: `klient-${Date.now()}@example.com`, phone: null, firstName: 'Ola', lastName: 'Nowak', billing: null, customerNote: null,
      shippingMethodId: methods[0].id, paymentMethod: 'MANUAL', termsAccepted: false, marketingConsent: false,
      shippingAddress: { name: 'Ola Nowak', company: null, line1: 'ul. Polna 1', line2: null, postalCode: '00-001', city: 'Warszawa', countryCode: 'PL', phone: null },
    },
  }, 201);

  await page.goto(`/sklep/${store.tenant}/powiadomienia`);
  const card = page.getByRole('region', { name: 'Podsumowanie e-mailem' });
  await expect(card).toContainText(`Wysyłamy na ${store.email}`);
  await expect(card.getByRole('radio', { name: 'Wyłączone' })).toBeChecked();
  await expect(card.getByRole('button', { name: 'Wyślij próbne teraz' })).toHaveCount(0);

  await card.getByText('Codziennie', { exact: true }).click();
  await expect(page.getByText('Włączone. Pierwsze przyjdzie o najbliższej 7:00')).toBeVisible();
  await expect(card).toContainText('O 7:00, o poprzednim dniu');
  await card.getByRole('button', { name: 'Wyślij próbne teraz' }).click();
  await expect(page.getByText(`Wysłaliśmy próbne podsumowanie na ${store.email}`)).toBeVisible();
  const mail = await emailTo(store.email, 'Próbne podsumowanie: Dziś w sklepie');
  expect(mail.text).toContain('Nowe — do przyjęcia');
  expect(mail.text).toContain('64,90 zł');

  await page.reload();
  await expect(card.getByRole('radio', { name: 'Codziennie' })).toBeChecked();
  await card.getByText('Wyłączone', { exact: true }).click();
  await expect(page.getByText('Podsumowanie wyłączone')).toBeVisible();
  await expect(card.getByRole('button', { name: 'Wyślij próbne teraz' })).toHaveCount(0);
});
