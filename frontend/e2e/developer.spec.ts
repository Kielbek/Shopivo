import { expect, test } from '@playwright/test';
import { createHmac } from 'node:crypto';
import { AddressInfo } from 'node:net';
import { createServer } from 'node:http';
import { PanelApi, publishedStore } from './support/store-api';

interface Received { event: string; signature: string; body: string; }

/**
 * Own integrations: the owner creates an API key limited to reading orders (the token shown once works with Bearer,
 * cannot reach webhooks and stops working when revoked), adds a webhook address, sends a test from the panel and
 * gets a signed order.paid for a paid order — with ids only.
 */
test('API i webhooki: klucz z uprawnieniami, podpisany test i zdarzenie zamówienia', async ({ page }) => {
  const received: Received[] = [];
  const server = createServer((req, res) => {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      received.push({ event: String(req.headers['shopivo-event']), signature: String(req.headers['shopivo-signature']), body });
      res.writeHead(200).end();
    });
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const hookUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}/hook`;

  try {
    const api = new PanelApi(page.request);
    const store = await publishedStore(api);
    const t = `/tenants/${store.tenant}`;

    // From the catalogue to the page
    await page.goto(`/sklep/${store.tenant}/integracje`);
    await page.locator('[data-developer-link]').click();
    await expect(page.getByRole('heading', { name: 'Klucze API' })).toBeVisible();
    await expect(page.getByText('Brak kluczy')).toBeVisible();

    // A key that may read orders only; the token is shown once
    await page.locator('[data-api-key-new]').click();
    await page.getByLabel('Nazwa').fill('System magazynowy');
    await page.locator('[data-scope="PRODUCTS_READ"]').uncheck();
    await expect(page.locator('[data-scope="ORDERS_READ"]')).toBeChecked();
    await page.getByRole('button', { name: 'Utwórz klucz' }).last().click();
    const token = (await page.locator('[data-secret-value]').textContent())!.trim();
    expect(token).toMatch(/^shpk_/);
    await page.getByRole('button', { name: 'Zapisałem, zamknij' }).click();
    await expect(page.locator('[data-api-key-row]')).toContainText('System magazynowy');
    await expect(page.locator('[data-api-key-row]')).toContainText('Zamówienia — odczyt');
    await expect(page.locator('[data-api-key-row]')).not.toContainText(token);

    const withKey = (path: string) => page.request.fetch(`/api/v1${t}${path}`, { headers: { Authorization: `Bearer ${token}` } });
    expect((await withKey('/orders')).status()).toBe(200);
    expect((await withKey('/customers')).status()).toBe(403);
    expect((await withKey('/webhooks')).status()).toBe(403);

    // A webhook address; its signing secret is shown once
    await page.locator('[data-webhook-new]').click();
    await page.getByLabel('Adres URL').fill(hookUrl);
    await page.getByLabel('Opis').fill('System magazynowy');
    await expect(page.locator('[data-event="order.paid"]')).toBeChecked();
    await page.getByRole('button', { name: 'Dodaj adres' }).last().click();
    const secret = (await page.locator('[data-secret-value]').textContent())!.trim();
    expect(secret).toMatch(/^whsec_/);
    await page.getByRole('button', { name: 'Zapisałem, zamknij' }).click();

    // Test from the panel: delivered, signed with that secret
    await page.locator('[data-webhook-row]').click();
    await page.locator('[data-webhook-test]').click();
    await expect(page.getByText('Test dostarczony (HTTP 200).')).toBeVisible();
    await expect(page.locator('[data-webhook-delivery]').first()).toContainText('ping');
    await expect(page.locator('[data-webhook-delivery]').first()).toContainText('Dostarczono');
    const ping = received.find((r) => r.event === 'ping')!;
    const [ts] = ping.signature.replace(/^t=/, '').split(',');
    expect(ping.signature).toBe(`t=${ts},v1=${createHmac('sha256', secret).update(`${ts}.${ping.body}`).digest('hex')}`);
    await page.getByRole('dialog', { name: 'Webhook' }).getByText('Zamknij', { exact: true }).click();

    // A paid order arrives as order.paid (sent by the background job), without customer data
    const variant = (await api.send<{ variants: { id: string }[] }>('POST', `${t}/products`, { name: 'Świeca', status: 'ACTIVE', version: 0,
      variants: [{ optionValues: {}, priceMinor: 4000, trackInventory: false, allowBackorder: false, initialStock: 0 }] }, 201)).variants[0].id;
    const shipping = (await api.send<{ id: string }[]>('GET', `${t}/shipping-methods`))[0].id;
    const order = await api.send<{ id: string; version: number; number: number }>('POST', `${t}/orders`, {
      lines: [{ variantId: variant, quantity: 1 }],
      customer: { email: 'ola.webhook@example.com', firstName: 'Ola', lastName: 'Hakowa', paymentMethod: 'MANUAL', termsAccepted: false, marketingConsent: false,
        shippingAddress: { name: 'Ola Hakowa', line1: 'ul. Polna 2', postalCode: '00-001', city: 'Warszawa', countryCode: 'PL' }, shippingMethodId: shipping },
    }, 201);
    await api.send('POST', `${t}/orders/${order.id}/paid`, { version: order.version }, 200);
    await expect.poll(() => received.some((r) => r.event === 'order.paid'), { timeout: 45_000, intervals: [1000] }).toBe(true);
    const paid = JSON.parse(received.find((r) => r.event === 'order.paid')!.body);
    expect(paid.data.orderId).toBe(order.id);
    expect(paid.data.number).toBe(order.number);
    expect(JSON.stringify(paid)).not.toContain('Hakowa');

    // Revoking the key cuts it off
    await page.locator('[data-api-key-row]').getByRole('button', { name: 'Odwołaj' }).click();
    await page.locator('[data-api-key-revoke]').click();
    await expect(page.locator('[data-api-key-row]')).toContainText('Odwołany');
    expect((await withKey('/orders')).status()).toBe(401);
  } finally {
    server.close();
  }
});
