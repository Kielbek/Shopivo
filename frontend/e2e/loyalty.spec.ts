import { expect, test } from '@playwright/test';
import { linkFromEmail, uniqueEmail } from './support/mailpit';
import { PASSWORD, PanelApi, publishedStore } from './support/store-api';

const STOREFRONT_PORT = process.env['E2E_STOREFRONT_PORT'] ?? '4000';
const BROWSER_UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

/**
 * Loyalty points: the merchant turns the programme on (1 pt per zł, 50 pts = 5 zł, points at once), a customer with a
 * verified account gets 80 pts for a paid 2 × 40 zł order, exchanges 50 of them for a one-off code in the „Punkty” tab,
 * and the merchant sees her in the panel and corrects the balance with a reason.
 */
test('program lojalnościowy: punkty za zamówienie, wymiana na kod i korekta w panelu', async ({ page, browser }) => {
  const api = new PanelApi(page.request);
  const store = await publishedStore(api);
  const t = `/tenants/${store.tenant}`;
  const product = await api.send<{ variants: { id: string }[] }>('POST', `${t}/products`, { name: 'Świeca sojowa', status: 'ACTIVE', version: 0,
    variants: [{ optionValues: {}, priceMinor: 4000, trackInventory: false, allowBackorder: false, initialStock: 0 }] }, 201);

  // Panel: the rule with what it means for the customer, then on
  await page.goto(`/sklep/${store.tenant}/promocje/punkty`);
  await expect(page.getByText('Nikt jeszcze nie ma punktów')).toBeVisible();
  await page.getByLabel('Nagroda za').fill('50');
  await page.getByLabel('Punkty dostępne po').fill('0');
  await expect(page.locator('[data-loyalty-example]')).toContainText('Zakupy za 50,00 zł dają 50 pkt, czyli 5,00 zł rabatu');
  await expect(page.locator('[data-loyalty-example]')).toContainText('10%');
  await page.locator('[data-loyalty-enabled]').check();
  await page.getByRole('button', { name: 'Zapisz' }).click();
  await expect(page.getByText('Program lojalnościowy jest włączony.')).toBeVisible();

  // Store: a customer account, confirmed from the e-mail
  const shop = await browser.newContext({ userAgent: BROWSER_UA, locale: 'pl-PL' });
  const s = await shop.newPage();
  const errors: string[] = [];
  s.on('pageerror', (e) => errors.push(e.message));
  const shopUrl = `http://${store.host}:${STOREFRONT_PORT}`;
  const email = uniqueEmail('punkty');
  await s.goto(shopUrl + '/');
  const registered = await s.evaluate(async (body) => (await fetch('/api/v1/storefront/account/register', { method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'shopivo' }, body: JSON.stringify(body) })).status,
  { email, password: PASSWORD, firstName: 'Ola', lastName: 'Punktowa', termsAccepted: true });
  expect(registered).toBe(202);
  const verify = new URL(await linkFromEmail(email, 'Potwierdź konto', '/konto/potwierdz'));
  await s.goto(shopUrl + verify.pathname + verify.search + verify.hash);
  await s.locator('[data-shop-form="verify"] [name="password"]').fill(PASSWORD);
  await s.locator('[data-shop-form="verify"] [type="submit"]').click();
  await s.waitForURL((u) => u.pathname === '/konto');
  await expect(s.getByRole('link', { name: 'Punkty' })).toBeVisible();

  const shipping = (await api.send<{ id: string }[]>('GET', `${t}/shipping-methods`))[0].id;
  // A paid order for her address: 2 × 40 zł → 80 pts (delivery does not count)
  const order = await api.send<{ id: string; version: number }>('POST', `${t}/orders`, {
    lines: [{ variantId: product.variants[0].id, quantity: 2 }],
    customer: { email, firstName: 'Ola', lastName: 'Punktowa', paymentMethod: 'MANUAL', termsAccepted: false, marketingConsent: false,
      shippingAddress: { name: 'Ola Punktowa', line1: 'ul. Polna 2', postalCode: '00-001', city: 'Warszawa', countryCode: 'PL' }, shippingMethodId: shipping },
  }, 201);
  await api.send('POST', `${t}/orders/${order.id}/paid`, { version: order.version }, 200);

  await expect.poll(async () => {
    await s.goto(shopUrl + '/konto?zakladka=punkty');
    return s.locator('[data-shop-loyalty-balance]').textContent();
  }, { timeout: 20_000 }).toContain('80 pkt');
  const tab = s.locator('[data-shop-loyalty]');
  await expect(tab).toContainText('Za zamówienie');
  await expect(tab).toContainText('+80');

  // Exchange 50 pts for a 5 zł code; the page reloads with the code and the rest of the points
  await tab.locator('select[name="units"]').selectOption({ label: '50 pkt → 5,00 zł' });
  await tab.getByRole('button', { name: 'Wymień' }).click();
  await expect(s.locator('[data-shop-loyalty-code]')).toHaveText(/^PKT-/);
  await expect(s.locator('[data-shop-loyalty-balance]')).toHaveText('30 pkt');
  await expect(tab).toContainText('Wymiana na kod PKT-');
  await expect(tab).toContainText('Do pierwszej nagrody brakuje 20 pkt.');
  expect(errors).toEqual([]);
  await shop.close();

  // Panel: she is on the list; a correction with a reason, visible at once
  await page.reload();
  const row = page.locator('[data-loyalty-row]');
  await expect(row).toHaveCount(1);
  await expect(row).toContainText(email);
  await expect(row).toContainText('30 pkt');
  await row.getByRole('button').click();
  await expect(page.locator('[data-loyalty-balance]')).toHaveText('30 pkt');
  await expect(page.locator('[data-loyalty-history] li')).toHaveCount(2);
  await expect(page.locator('[data-loyalty-history] li').first()).toContainText('Wymiana na kod rabatowy');
  await page.getByLabel('Zmiana punktów').fill('20');
  await page.getByLabel('Powód korekty').fill('Przeprosiny za opóźnienie');
  await page.locator('sv-dialog').getByRole('button', { name: 'Zapisz' }).click();
  await expect(page.getByText('Punkty zmienione.')).toBeVisible();
  await expect(page.locator('[data-loyalty-balance]')).toHaveText('50 pkt');
  await expect(page.locator('[data-loyalty-history] li').first()).toContainText('Przeprosiny za opóźnienie');
});
