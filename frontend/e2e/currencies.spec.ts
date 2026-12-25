import { expect, test } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { PanelApi, publishedStore } from './support/store-api';

const STOREFRONT_PORT = process.env['E2E_STOREFRONT_PORT'] ?? '4000';

/**
 * Extra currency: the owner adds EUR in Ustawienia → Waluty, fills prices from the NBP rate (the rate is put in the
 * database here, the dev server does not call NBP), sets a delivery price in EUR; the customer switches the store
 * to EUR in the footer and sees prices and the cart in euro.
 */
test('Waluty: euro w sklepie z cenami z kursu NBP', async ({ page, browser }) => {
  // 1 EUR = 4,00 zł (NBP table A of yesterday)
  execFileSync('docker', ['compose', '-f', '../docker-compose.yml', 'exec', '-T', 'postgres', 'psql', '-U', 'postgres', '-d', 'shopivo', '-c',
    "insert into exchange_rates (currency, effective_date, mid, table_no) values ('EUR', current_date - 1, 4.0, '001/A/NBP/E2E') " +
    "on conflict (currency, effective_date) do update set mid = excluded.mid; delete from exchange_rates where currency = 'EUR' and effective_date >= current_date;"]);

  const api = new PanelApi(page.request);
  const store = await publishedStore(api, { name: 'Lampa biurkowa', priceMinor: 10_000 });

  await page.goto(`/sklep/${store.tenant}/ustawienia/sklep-i-zakupy`);
  await page.getByRole('link', { name: /Waluty/ }).click();
  await expect(page.getByRole('heading', { name: 'Waluty sklepu' })).toBeVisible();
  await expect(page.getByText('4,0000 zł za 1 EUR')).toBeVisible();
  await page.getByRole('checkbox', { name: /EUR/ }).check();
  await page.getByRole('button', { name: 'Zapisz waluty' }).click();
  await expect(page.getByText('bez ceny: 1 z 1 wariantów')).toBeVisible();

  // 100 zł / 4 = 25 EUR → 24,99 EUR
  await page.getByRole('button', { name: 'Uzupełnij z kursu' }).click();
  await page.getByRole('button', { name: 'Uzupełnij ceny' }).click();
  await expect(page.getByText('wszystkie warianty mają cenę')).toBeVisible();

  // Delivery in EUR
  const delivery = page.getByRole('textbox', { name: /^Cena dostawy .* w EUR$/ }).first();
  await delivery.fill('5,00');
  await page.getByRole('button', { name: 'Zapisz ceny dostawy' }).click();
  await expect(page.getByText('Zapisano ceny dostawy.')).toBeVisible();

  // The customer switches to EUR in the footer
  const shopper = await browser.newPage();
  await shopper.goto(`http://${store.host}:${STOREFRONT_PORT}/produkty`);
  await expect(shopper.getByText(/100,00\s*zł/).first()).toBeVisible();
  await shopper.locator('[data-shop-currency]').selectOption('EUR');
  await expect(shopper.getByText(/24,99\s*€/).first()).toBeVisible();
  await expect(shopper.locator('[data-shop-currency]')).toHaveValue('EUR');
  await shopper.close();
});
