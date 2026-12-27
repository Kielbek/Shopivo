import { expect, test } from '@playwright/test';
import { PanelApi, publishedStore } from './support/store-api';

/**
 * From the trial to the store on its own domain: the merchant picks a plan with custom domains and pays for it at the
 * (simulated) payment operator, connects a domain, sees the DNS records, and once Cloudflare reports the domain ready
 * (local stand-in, e2e/support/fake-cloudflare.mjs) the store opens under that domain.
 */
const STOREFRONT_PORT = process.env['E2E_STOREFRONT_PORT'] ?? '4000';
const FAKE_CLOUDFLARE = `http://127.0.0.1:${process.env['E2E_CLOUDFLARE_PORT'] ?? '8788'}`;

test('subskrypcja z domeną własną: płatność, podłączenie domeny, sklep pod tą domeną', async ({ page, browser }) => {
  const api = new PanelApi(page.request);
  const store = await publishedStore(api);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));


  // Subscription: the plan with custom domains, paid at the simulated operator, back in the panel
  await page.goto(`/sklep/${store.tenant}/subskrypcja`);
  await page.getByRole('button', { name: 'Wybierz Business' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Przejdź do płatności' }).click();
  await page.waitForURL(/platnosc=/, { timeout: 30_000 });
  await expect(page.getByText('Płatność zaksięgowana — dziękujemy!')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText(/Subskrypcja odnowi się/)).toBeVisible();
  await expect(page.getByText('Okres próbny')).toHaveCount(0);

  // Domains: add one, the page shows the CNAME to set at the domain's operator and waits for DNS
  const hostname = `www.${store.slug}.test`;
  await page.goto(`/sklep/${store.tenant}/domeny`);
  await page.getByRole('button', { name: 'Podłącz domenę' }).click();
  await page.getByRole('dialog').getByLabel('Domena').fill(hostname);
  await page.getByRole('dialog').getByRole('button', { name: 'Dalej' }).click();
  const domain = page.locator('li', { has: page.getByRole('heading', { name: hostname }) });
  await expect(domain).toBeVisible();
  await expect(domain).toContainText('CNAME');
  await expect(domain).toContainText('sklepy.shopivo.localhost');

  // Cloudflare reports DNS and the certificate ready; "Sprawdź teraz" picks it up
  const activated = await page.request.post(`${FAKE_CLOUDFLARE}/__e2e/activate?hostname=${hostname}`);
  expect(activated.ok()).toBeTruthy();
  // (checks closer than 10 s apart return the state just read, so the button is pressed until the new state arrives)
  await expect(async () => {
    await domain.getByRole('button', { name: `Akcje: ${hostname}` }).click();
    await page.getByRole('menuitem', { name: 'Sprawdź teraz' }).click();
    await expect(domain.getByText('Aktywna')).toBeVisible({ timeout: 2_000 });
  }).toPass({ intervals: [3_000], timeout: 40_000 });
  await expect(domain).not.toContainText('CNAME');

  // The live domain becomes the store's main address
  await domain.getByRole('button', { name: `Akcje: ${hostname}` }).click();
  await page.getByRole('menuitem', { name: 'Ustaw jako główną' }).click();
  await expect(page.locator('sv-card', { hasText: 'Adres główny' })).toContainText(hostname);

  // The store opens under the new domain (Chromium resolves *.test to this machine)
  const shop = await browser.newContext({ locale: 'pl-PL' });
  const s = await shop.newPage();
  await s.goto(`http://${hostname}:${STOREFRONT_PORT}/produkty`);
  await expect(s.locator('main')).toContainText(store.product);
  await shop.close();
  expect(errors).toEqual([]);
});
