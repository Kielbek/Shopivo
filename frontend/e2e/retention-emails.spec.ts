import { expect, test } from '@playwright/test';
import { emailTo, linkFromEmail, uniqueEmail } from './support/mailpit';
import { PanelApi, publishedStore } from './support/store-api';

/**
 * E-maile automatyczne: the merchant switches on the first-purchase code in the panel, a shopper subscribes to the
 * newsletter in the store and the welcome e-mail carries a personal code. (The reminder and "we miss you" run on a
 * schedule and are covered by RetentionEmailsIT.)
 */
const STOREFRONT_PORT = process.env['E2E_STOREFRONT_PORT'] ?? '4000';
const BROWSER_UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

test('sprzedawca włącza kod powitalny, nowy subskrybent dostaje go w e-mailu', async ({ page, browser }) => {
  const api = new PanelApi(page.request);
  const store = await publishedStore(api);

  await page.goto(`/sklep/${store.tenant}/emaile-automatyczne`);
  await expect(page.getByRole('heading', { name: 'E-maile automatyczne' })).toBeVisible();
  const welcome = page.locator('[data-card="welcome"]');
  const winback = page.locator('[data-card="winback"]');
  await expect(welcome.locator('[data-stats="welcome"]')).toContainText('Wysłane e-maile (30 dni)0');
  const save = page.getByRole('button', { name: 'Zapisz' });
  await expect(save).toBeDisabled();

  await welcome.getByRole('switch').check();
  await welcome.getByLabel('Rabat', { exact: true }).selectOption('15');
  await winback.getByLabel('Rabat', { exact: true }).selectOption('0');
  await expect(winback.getByLabel('Kod ważny', { exact: true })).toHaveCount(0); // no code, no validity
  await save.click();
  await expect(page.getByText('Zapisano ustawienia e-maili automatycznych.')).toBeVisible();
  await page.reload();
  await expect(welcome.getByRole('switch')).toBeChecked();
  await expect(welcome.getByLabel('Rabat', { exact: true })).toHaveValue('15');
  await expect(winback.getByRole('switch')).not.toBeChecked();

  // A shopper subscribes with the store's newsletter form and opens the confirmation link
  const shopper = uniqueEmail('witaj');
  const shop = await browser.newContext({ userAgent: BROWSER_UA, locale: 'pl-PL' });
  const s = await shop.newPage();
  await s.goto(`http://${store.host}:${STOREFRONT_PORT}/`);
  const form = s.locator('form[data-shop-newsletter]').first();
  await form.locator('[name="email"]').fill(shopper);
  await form.locator('[name="consent"]').check();
  await form.locator('[type="submit"]').click();
  const confirm = await linkFromEmail(shopper, 'Potwierdź zapis', 'newsletter');
  await s.goto(confirm.replace(/^https?:\/\/[^/]+/, `http://${store.host}:${STOREFRONT_PORT}`));
  await expect(s.locator('[data-state="confirmed"]')).toBeVisible();
  await shop.close();

  const mail = await emailTo(shopper, 'Witamy w sklepie');
  expect(mail.subject).toContain('15% rabatu na pierwsze zakupy');
  expect(mail.text).toMatch(/WITAJ-[A-Z0-9]{8}/);
  expect(mail.text).toContain('tylko z tym adresem e-mail');

  await page.reload();
  await expect(welcome.locator('[data-stats="welcome"]')).toContainText('Wysłane e-maile (30 dni)1');
});
