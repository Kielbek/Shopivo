import { expect, test } from '@playwright/test';
import { PanelApi, publishedStore } from './support/store-api';

const campaigns = [
  { code: 'AUTOMOTO', name: 'AutoMoto', product: 'Filtr oleju z uszczelką', heading: '.am-intro h1',
    section: 'Baner główny', label: 'Tytuł banera', title: 'Wszystko do serwisu auta' },
  { code: 'DISTRICTSTUDIO', name: 'District', product: 'Kurtka z denimu', heading: '.district-cover p',
    section: 'DISTRICT — katalog startowy', label: 'Hasło kampanii', title: 'Wiosenna kolekcja' },
  { code: 'VELMIRA', name: 'Velmira', product: 'Serum nawilżające', heading: '.hero-copy:not([hidden]) .kicker',
    section: 'Slider z bocznym kafelkiem', label: 'Nadtytuł', title: 'Rytuał wieczorny' },
  { code: 'NORDIVO', name: 'Nordivo', product: 'Fotel Coastal', heading: '.hero-copy .eyebrow',
    section: 'Zdjęcie aranżacji z cenami', label: 'Nadtytuł', title: 'Kolekcja jesienna' },
  { code: 'LULLORA', name: 'Lullora', product: 'Królik przytulanka', heading: '.hero-copy .eyebrow',
    section: 'Rodzinny baner', label: 'Nadtytuł', title: 'Kolekcja jesienna' },
  { code: 'BAWILOO', name: 'Bawiloo', product: 'Dinozaur Gucio', heading: '#home a',
    section: 'Baner z falą', label: 'Tekst przycisku', title: 'Kolekcja jesienna' },
];

for (const campaign of campaigns) test(`${campaign.name} publikuje hasło ze Studio w sklepie klienta`, async ({ page, browser }) => {
  const api = new PanelApi(page.request);
  const store = await publishedStore(api, { name: campaign.product, priceMinor: 5990 });
  const base = `/tenants/${store.tenant}`;
  const theme = await api.send<{ state: { version: number } }>('GET', base + '/theme');
  await api.send('PUT', base + '/theme', { code: campaign.code, version: theme.state.version });
  await api.send('POST', base + '/theme/publish', {});

  const shop = await browser.newPage({ locale: 'pl-PL' });
  try {
    const url = `http://${store.host}:${process.env['E2E_STOREFRONT_PORT'] ?? '4000'}/`;
    const heading = shop.locator(campaign.heading);
    await shop.goto(url);
    await expect(heading).toBeVisible();
    const original = await heading.innerText();

    await page.goto(`/sklep/${store.tenant}/edytor-wygladu`);
    await page.locator('.te-row button').filter({ hasText: campaign.section }).first().click();
    const title = campaign.title;
    const saved = page.waitForResponse(r => r.url().endsWith('/template/draft') && r.request().method() === 'PUT');
    await page.getByLabel(campaign.label, { exact: true }).fill(title);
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
