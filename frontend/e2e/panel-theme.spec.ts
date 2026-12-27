import { expect, test } from '@playwright/test';
import { PASSWORD, PanelApi, publishedStore } from './support/store-api';

/** The panel theme is kept on the account: chosen on one device, the panel opens dark on another one. */
test('motyw panelu zapisany na koncie działa na innym urządzeniu', async ({ page, browser }) => {
  const store = await publishedStore(new PanelApi(page.request));

  await page.goto('/konto/wyglad');
  await expect(page.getByText('Wybór zapisujemy na Twoim koncie')).toBeVisible();
  const saved = page.waitForResponse((r) => r.url().endsWith('/api/v1/account/theme') && r.request().method() === 'PUT');
  await page.getByRole('radio', { name: /Ciemny/ }).check({ force: true });
  expect((await saved).status()).toBe(204);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

  // A second device: a fresh browser with nothing remembered, where the system prefers light.
  const phone = await browser.newContext({ colorScheme: 'light' });
  const second = await phone.newPage();
  await second.goto('/logowanie');
  await expect(second.locator('html')).toHaveAttribute('data-theme', 'light');
  await second.locator('#email').fill(store.email);
  await second.locator('#password').fill(PASSWORD);
  await second.getByRole('button', { name: 'Zaloguj się' }).click();
  await second.waitForURL(/\/sklep/);
  await expect(second.locator('html')).toHaveAttribute('data-theme', 'dark');
  // The copy in this browser applies before the first paint on the next visit.
  expect(await second.evaluate(() => localStorage.getItem('sv-theme'))).toBe('dark');
  await phone.close();
});
