import { expect, test } from '@playwright/test';
import { emailTo, uniqueEmail } from './support/mailpit';
import { PanelApi, publishedStore } from './support/store-api';

test('AutoMoto wybiera paczkomat i potwierdza jego kod po zamówieniu', async ({ page, browser }) => {
  const api = new PanelApi(page.request);
  const store = await publishedStore(api, { name: 'Filtr paliwa', priceMinor: 5990 });
  const base = `/tenants/${store.tenant}`;
  const theme = await api.send<{ state: { version: number } }>('GET', base + '/theme');
  await api.send('PUT', base + '/theme', { code: 'AUTOMOTO', version: theme.state.version });
  await api.send('POST', base + '/theme/publish', {});
  await api.send('PUT', base + '/carriers/fake', { credentials: { apiKey: 'klucz-dev-123' }, sandbox: true, version: -1 });
  await api.send('POST', base + '/carriers/fake/test', {});
  await api.send('POST', base + '/carriers/fake/enabled', { enabled: true });
  await api.send('POST', base + '/shipping-methods', { name: 'Paczkomat', type: 'PARCEL_LOCKER', priceMinor: 1399, active: true, carrier: 'fake', version: 0 }, 201);
  const shopUrl = `http://${store.host}:${process.env['E2E_STOREFRONT_PORT'] ?? '4000'}`;
  const shopper = uniqueEmail('paczka');
  const s = await browser.newPage({ locale: 'pl-PL', viewport: { width: 390, height: 844 } });
  try {
    // Catalogue → product page
    await s.goto(shopUrl + '/produkty');
    await s.locator('a[href*="/produkt"]', { hasText: store.product }).first().click();
    await expect(s.locator('h1')).toContainText(store.product);
    await expect(s.locator('main')).toContainText('59,90');

    // Add to cart; the cart page has the line and the total
    // The cart cookie appears when the cart is created, before the line is added: wait for the line itself.
    const added = s.waitForResponse((r) => r.request().method() === 'POST' && /\/cart\/items$/.test(new URL(r.url()).pathname) && r.ok());
    await s.getByRole('button', { name: /do koszyka/i }).first().click();
    await added;
    await s.goto(shopUrl + '/koszyk');
    await expect(s.locator('main')).toContainText(store.product);

    // Checkout
    await s.goto(shopUrl + '/zamowienie');
    const form = s.locator('form:has([name="termsAccepted"])');
    await form.locator('[name="email"]').fill(shopper);
    await form.locator('[name="firstName"]').fill('Ola');
    await form.locator('[name="lastName"]').fill('Klientka');
    await form.locator('[name="line1"]').fill('ul. Kwiatowa 5/2');
    await form.locator('[name="postalCode"]').fill('30-001');
    await form.locator('[name="city"]').fill('Kraków');
    await form.locator('[name=shippingMethodId][data-pickup]').check();
    await form.locator('[name=paymentMethod][value=BANK_TRANSFER]').check();
    const box = form.locator('[data-shop-pickup]:visible');
    await box.locator('[data-shop-pickup-code]').fill('WAW01M');
    await box.locator('[data-shop-pickup-query]').fill('Kraków');
    await expect(box.locator('[data-shop-pickup-code]')).toHaveValue('');
    await box.locator('[data-shop-pickup-query]').press('Enter');
    const point = box.getByRole('button', { name: /KRA01M/ });
    await expect(point).toBeVisible();
    await box.getByRole('button', { name: /KRA02M/ }).click();
    await expect(box.locator('[data-shop-pickup-status]')).toContainText('KRA02M');
    await expect(box.locator('[data-shop-pickup-results]')).toBeHidden();
    await box.getByRole('button', { name: 'Zmień paczkomat' }).click();
    await expect(box.locator('[data-shop-pickup-query]')).toBeFocused();
    await expect(box.locator('[data-shop-pickup-code]')).toHaveValue('');
    await form.locator('[name=termsAccepted]').check();
    await form.getByRole('button', { name: /zamawiam/i }).click();
    await expect(box.locator('[data-shop-pickup-query]')).toBeFocused();
    await expect(box.locator('[data-shop-pickup-status]')).toContainText('Wybierz paczkomat');
    await point.click();
    await expect(box.locator('[data-shop-pickup-code]')).toHaveValue('KRA01M');
    await expect(form.locator('[data-shop-error]').first()).toBeEmpty();
    await expect(box.locator('[data-shop-pickup-status]')).toContainText('ul. Testowa 1');
    await form.getByRole('button', { name: /zamawiam/i }).click();
    await expect(s.locator('main')).toContainText('1001');
    await expect(s.locator('main')).toContainText('KRA01M');
    await expect(s.locator('main')).toContainText('73,89');
    await expect(s.locator('main')).toContainText(/PL\s?61\s?1090/);
    expect((await emailTo(shopper, 'Potwierdzenie zamówienia')).subject).toContain('1001');
    await s.context().grantPermissions(['clipboard-write', 'clipboard-read'], { origin: shopUrl });
    const copy = s.locator('[data-shop-transfer-copy]');
    await copy.first().click();
    await expect(s.locator('[data-shop-transfer-status]')).toContainText('Skopiowano');
    await expect.poll(() => s.evaluate(() => navigator.clipboard.readText())).toBe('PL61109010140000071219812874');
    await copy.nth(1).click();
    await expect.poll(() => s.evaluate(() => navigator.clipboard.readText())).toBe('Zamówienie 1001');
    await copy.last().click();
    await expect.poll(() => s.evaluate(() => navigator.clipboard.readText())).toBe('73,89');
    await s.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }));
    await copy.nth(1).click();
    await expect(s.locator('[data-shop-transfer-status]')).toContainText('Skopiuj go ręcznie');
    expect(await s.evaluate(() => window.getSelection()?.toString())).toBe('Zamówienie 1001');
  } finally {
    await s.close();
  }
});
