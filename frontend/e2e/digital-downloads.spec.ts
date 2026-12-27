import { expect, test } from '@playwright/test';
import { linkFromEmail, uniqueEmail } from './support/mailpit';
import { PanelApi, publishedStore } from './support/store-api';

/**
 * Digital products: the merchant adds the file in the product editor, the order is paid, the buyer receives a link per
 * file and downloads it through the store's own address; the order shows the download count and can send a new link.
 */
test('plik produktu cyfrowego trafia do klienta po opłaceniu zamówienia', async ({ page }) => {
  const api = new PanelApi(page.request);
  const store = await publishedStore(api);
  const t = `/tenants/${store.tenant}`;
  const product = await api.send<{ id: string; variants: { id: string }[] }>('POST', `${t}/products`, {
    name: 'Poradnik ceramiki', status: 'ACTIVE', type: 'DIGITAL', version: 0,
    variants: [{ optionValues: {}, priceMinor: 3900, trackInventory: false, allowBackorder: false, initialStock: 0 }],
  }, 201);

  // Product editor: the file, with its size
  await page.goto(`/sklep/${store.tenant}/produkty/${product.id}`);
  const files = page.locator('sv-product-files');
  await expect(files).toContainText('Dodaj plik, zanim zaczniesz sprzedawać');
  const content = Buffer.from('%PDF-1.7\n' + 'Poradnik ceramiki. '.repeat(200));
  await files.locator('input[type="file"]').setInputFiles({ name: 'Poradnik ceramiki.pdf', mimeType: 'application/pdf', buffer: content });
  await expect(files.getByRole('listitem')).toContainText('Poradnik ceramiki.pdf');
  await expect(files.getByRole('listitem')).toContainText('KB');

  // A paid order
  const buyer = uniqueEmail('cyfrowy');
  const order = await api.send<{ id: string; version: number }>('POST', `${t}/orders`, {
    lines: [{ variantId: product.variants[0].id, quantity: 1 }],
    customer: { email: buyer, firstName: 'Ola', lastName: 'Nowak', paymentMethod: 'MANUAL', termsAccepted: false, marketingConsent: false },
  }, 201);
  await page.goto(`/sklep/${store.tenant}/zamowienia/${order.id}`);
  const card = page.locator('sv-order-downloads');
  await expect(card).toContainText('Link wyślemy klientowi po opłaceniu zamówienia.');
  await api.send('POST', `${t}/orders/${order.id}/paid`, { version: order.version }, 200);

  // The e-mail: a link on the store's address, the file as an attachment
  const link = await linkFromEmail(buyer, 'gotowe do pobrania', '/pobierz/');
  expect(new URL(link).hostname).toBe(store.host);
  // Node cannot resolve *.localhost (browsers do): ask the local store server with the store's Host header
  const fetchLink = (url: string) => {
    const u = new URL(url);
    return page.request.get(`http://127.0.0.1:${u.port}${u.pathname}`, { headers: { Host: u.host } });
  };
  const res = await fetchLink(link);
  expect(res.status()).toBe(200);
  expect(res.headers()['content-disposition']).toContain("filename*=UTF-8''Poradnik%20ceramiki.pdf");
  expect(Buffer.from(await res.body()).equals(content)).toBe(true);

  // The order: sent, one download; a fresh link on request
  await page.reload();
  await expect(card).toContainText('Link wysłany');
  await expect(card).toContainText('1/5 pobrań');
  await card.getByRole('button', { name: 'Wyślij nowy link' }).click();
  await expect(page.getByText('Wysłaliśmy klientowi link do pobrania plików.')).toBeVisible();
  await expect(card).toContainText('0/5 pobrań');
  expect((await fetchLink(link)).status()).toBe(404);
});
