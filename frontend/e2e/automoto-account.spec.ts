import { expect, test, type Page } from '@playwright/test';
import { linkFromEmail, uniqueEmail } from './support/mailpit';
import { PanelApi, PASSWORD, publishedStore } from './support/store-api';

async function publishAutoMoto(page: Page) {
  const api = new PanelApi(page.request);
  const store = await publishedStore(api, { name: 'Filtr paliwa', priceMinor: 5990 });
  const base = `/tenants/${store.tenant}/theme`;
  const theme = await api.send<{ state: { version: number } }>('GET', base);
  await api.send('PUT', base, { code: 'AUTOMOTO', version: theme.state.version });
  await api.send('POST', base + '/publish', {});

  return `http://${store.host}:${process.env['E2E_STOREFRONT_PORT'] ?? '4000'}`;
}

test('AutoMoto potwierdza konto i zmienia hasło po otwarciu linku w tej samej karcie', async ({ page, browser }) => {
  const origin = await publishAutoMoto(page);
  const email = uniqueEmail('kierowca');
  const shop = await browser.newPage({ locale: 'pl-PL', viewport: { width: 390, height: 844 } });
  const form = (name: string) => shop.locator(`[data-shop-form="${name}"]`);
  const submit = (name: string) => form(name).locator('[type=submit]').click();
  const openLink = async (path: string, subject: string) => {
    const link = new URL(await linkFromEmail(email, subject, path));
    expect(link.hostname).toBe(new URL(origin).hostname);
    expect(link.pathname).toBe(path);
    expect(link.hash.startsWith('#t=')).toBeTruthy();
    await shop.goto(origin + path);
    await expect(shop.locator('[data-shop-link-missing]')).toBeVisible();
    await shop.goto(origin + path + link.hash);
    await expect(shop.locator('[data-shop-needs-link-token] form')).toBeVisible();
    await expect(shop).toHaveURL(origin + path);
  };
  try {
    await shop.goto(origin + '/konto/rejestracja');
    await form('register').locator('[name=firstName]').fill('Ola');
    await form('register').locator('[name=lastName]').fill('Testowa');
    await form('register').locator('[name=email]').fill(email);
    await form('register').locator('[name=password]').fill(PASSWORD);
    await form('register').locator('[name=termsAccepted]').check();
    await submit('register');
    await expect(shop.locator('[data-shop-done]')).toBeVisible();
    await openLink('/konto/potwierdz', 'Potwierdź konto');
    await form('verify').locator('[name=password]').fill(PASSWORD);
    await submit('verify');
    await expect(shop).toHaveURL(origin + '/konto');

    await shop.context().clearCookies();
    await shop.goto(origin + '/konto/reset');
    await form('reset-request').locator('[name=email]').fill(email);
    await submit('reset-request');
    await expect(shop.locator('[data-shop-done]')).toBeVisible();
    await openLink('/konto/nowe-haslo', 'Nowe hasło');
    const changed = PASSWORD + '-nowe';
    await form('reset').locator('[name=password]').fill(changed);
    await submit('reset');
    await expect(shop.locator('[data-shop-done]')).toBeVisible();
    await shop.goto(origin + '/konto/logowanie');
    await form('login').locator('[name=email]').fill(email);
    await form('login').locator('[name=password]').fill(changed);
    await submit('login');
    await expect(shop).toHaveURL(origin + '/konto');
  } finally {
    await shop.close();
  }
});

test('AutoMoto potwierdza zapis i wypis z newslettera w otwartej karcie', async ({ page }) => {
  const origin = await publishAutoMoto(page);
  const email = uniqueEmail('newsletter');
  await page.goto(origin);
  const form = page.locator('[data-shop-newsletter]');
  await form.locator('[name=email]').fill(email);
  await form.locator('[name=consent]').check();
  await form.locator('[type=submit]').click();
  for (const [subject, path, state] of [
    ['Potwierdź zapis', '/newsletter', 'confirmed'],
    ['Zapisano na newsletter', '/newsletter?wypisz=1', 'unsubscribed'],
  ]) {
    const link = new URL(await linkFromEmail(email, subject, '/newsletter'));
    expect(link.hostname).toBe(new URL(origin).hostname);
    expect(link.pathname + link.search).toBe(path);
    await page.goto(origin + path);
    await expect(page.locator('[data-shop-newsletter-link] [data-state=invalid]')).toBeVisible();
    await page.goto(origin + path + link.hash);
    await expect(page.locator(`[data-shop-newsletter-link] [data-state=${state}]`)).toBeVisible();
    await expect(page).toHaveURL(origin + path);
  }
});
