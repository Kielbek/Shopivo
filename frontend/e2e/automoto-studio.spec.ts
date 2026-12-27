import { expect, test } from '@playwright/test';
import { PanelApi, publishedStore } from './support/store-api';

test('AutoMoto publikuje tytuł banera ze Studio w sklepie klienta', async ({ page, browser }) => {
  const api = new PanelApi(page.request);
  const store = await publishedStore(api, { name: 'Filtr oleju z uszczelką', priceMinor: 5990 });
  const base = `/tenants/${store.tenant}`;
  const theme = await api.send<{ state: { version: number } }>('GET', base + '/theme');
  await api.send('PUT', base + '/theme', { code: 'AUTOMOTO', version: theme.state.version });
  await api.send('POST', base + '/theme/publish', {});

  const shop = await browser.newPage({ locale: 'pl-PL' });
  try {
    const url = `http://${store.host}:${process.env['E2E_STOREFRONT_PORT'] ?? '4000'}/`;
    const heading = shop.locator('.am-intro h1');
    await shop.goto(url);
    await expect(heading).toBeVisible();
    const original = await heading.innerText();

    await page.goto(`/sklep/${store.tenant}/edytor-wygladu`);
    await page.locator('.te-row button').filter({ hasText: 'AutoMoto' }).first().click();
    const title = 'Wszystko do serwisu auta';
    const saved = page.waitForResponse(r => r.url().endsWith('/template/draft') && r.request().method() === 'PUT');
    await page.getByLabel('Tytuł banera', { exact: true }).fill(title);
    expect((await saved).ok()).toBeTruthy();
    await shop.reload();
    await expect(heading).toHaveText(original);

    await page.locator('.te-publish').click();
    const published = page.waitForResponse(r => r.url().endsWith('/template/publish') && r.request().method() === 'POST');
    await page.getByRole('dialog').getByRole('button', { name: 'Opublikuj', exact: true }).click();
    expect((await published).ok()).toBeTruthy();
    await shop.reload();
    await expect(heading).toHaveText(title);
  } finally {
    await shop.close();
  }
});
