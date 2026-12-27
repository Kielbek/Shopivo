import { expect, test } from '@playwright/test';
import { PanelApi, publishedStore } from './support/store-api';

const STOREFRONT_PORT = process.env['E2E_STOREFRONT_PORT'] ?? '4000';

/**
 * English and German store: the owner adds both languages in Ustawienia → Języki (hidden at first), adds an own text on
 * the language page, publishes, and translates the product's name in the product editor; the customer switches the store to English in the footer and sees the template, the product and the cart
 * in English at /en/….
 */
test('Języki: sklep po angielsku z przetłumaczonym produktem', async ({ page, browser }) => {
  const api = new PanelApi(page.request);
  const store = await publishedStore(api, { name: 'Lampa biurkowa', priceMinor: 10_000 });

  await page.goto(`/sklep/${store.tenant}/ustawienia/sklep-i-zakupy`);
  await page.getByRole('link', { name: /Języki/ }).click();
  await expect(page.getByRole('heading', { name: 'Języki sklepu' })).toBeVisible();
  await expect(page.getByText('Sklep jest tylko po polsku.')).toBeVisible();

  // a language is added hidden, translated, then published
  for (const name of ['Angielski', 'Niemiecki']) {
    await page.getByRole('button', { name: 'Dodaj język' }).first().click();
    await page.getByRole('radio', { name: new RegExp(name) }).check();
    await page.getByRole('button', { name: 'Dodaj', exact: true }).click();
    await expect(page.getByText(`Dodano język: ${name.toLowerCase()}.`)).toBeVisible();
  }
  const english = page.getByRole('list', { name: 'Lista języków' }).getByRole('listitem').filter({ hasText: 'Angielski' });
  await expect(english.getByText('Ukryty')).toBeVisible();
  await english.getByRole('link', { name: 'Tłumacz' }).click();
  await expect(page.getByRole('heading', { name: 'Angielski' })).toBeVisible();
  await expect(page.getByText('Lampa biurkowa')).toBeVisible();
  // the merchant's own text wins over the template's translation
  await page.getByRole('tab', { name: 'Własne teksty' }).click();
  await page.getByRole('button', { name: 'Dodaj tekst' }).click();
  await page.getByRole('textbox', { name: 'Tekst po polsku, wiersz 1' }).fill('Twój koszyk');
  await page.getByRole('textbox', { name: 'Tłumaczenie, wiersz 1' }).fill('Your basket');
  await page.getByRole('tab', { name: /Produkty/ }).click();
  await page.getByRole('tab', { name: 'Własne teksty' }).click();
  await expect(page.getByRole('textbox', { name: 'Tłumaczenie, wiersz 1' })).toHaveValue('Your basket');
  await page.getByRole('button', { name: 'Dodaj tekst' }).click();
  await page.getByRole('textbox', { name: 'Tekst po polsku, wiersz 2' }).fill('Twój  koszyk');
  await expect(page.getByText('Ten tekst jest już w wierszu 1.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Zapisz teksty' })).toBeDisabled();
  await page.getByRole('button', { name: 'Usuń wiersz 2' }).click();
  await page.getByRole('button', { name: 'Zapisz teksty' }).click();
  await expect(page.getByText('Zapisano własne teksty.')).toBeVisible();
  await page.getByRole('button', { name: 'Opublikuj' }).click();
  await expect(page.getByText('Opublikowano język: angielski.')).toBeVisible();
  await page.getByRole('link', { name: 'Języki' }).first().click();
  const german = page.getByRole('list', { name: 'Lista języków' }).getByRole('listitem').filter({ hasText: 'Niemiecki' });
  await german.getByRole('button', { name: 'Akcje: Niemiecki' }).click();
  await page.getByRole('menuitem', { name: 'Opublikuj' }).click();
  await expect(page.getByText('Opublikowano język: niemiecki.')).toBeVisible();

  await page.goto(`/sklep/${store.tenant}/produkty`);
  await page.getByRole('link', { name: 'Lampa biurkowa' }).first().click();
  await expect(page.getByRole('heading', { name: 'Tłumaczenia' })).toBeVisible();
  await page.getByRole('textbox', { name: 'Nazwa (angielski)' }).fill('Desk lamp');
  await page.getByRole('button', { name: 'Zapisz tłumaczenia' }).click();
  await expect(page.getByText('Zapisano tłumaczenia produktu.')).toBeVisible();

  const shopper = await browser.newPage();
  await shopper.goto(`http://${store.host}:${STOREFRONT_PORT}/produkt/lampa-biurkowa`);
  await expect(shopper.getByRole('heading', { name: 'Lampa biurkowa' })).toBeVisible();
  await shopper.getByRole('link', { name: 'English' }).click();
  await expect(shopper).toHaveURL(/\/en\/produkt\/lampa-biurkowa$/);
  await expect(shopper.locator('html')).toHaveAttribute('lang', 'en');
  await expect(shopper.getByRole('heading', { name: 'Desk lamp' })).toBeVisible();
  await shopper.getByRole('button', { name: /^Add to cart/ }).first().click();
  // the counter label is built by the shop script from a translated template
  await expect(shopper.getByRole('link', { name: 'Cart (1)' })).toBeVisible();
  await shopper.goto(`http://${store.host}:${STOREFRONT_PORT}/en/koszyk`);
  await expect(shopper.getByRole('heading', { name: 'Your basket' })).toBeVisible();
  await expect(shopper.getByText('Desk lamp').first()).toBeVisible();
  await expect(shopper.getByText(/100\.00/).first()).toBeVisible();
  // the Polish store stays Polish
  await shopper.getByRole('link', { name: 'Polski' }).click();
  await expect(shopper).toHaveURL(/\/koszyk$/);
  await expect(shopper.getByText('Lampa biurkowa').first()).toBeVisible();
  // German comes from the template dictionary; the untranslated product keeps its Polish name
  await shopper.goto(`http://${store.host}:${STOREFRONT_PORT}/de/produkt/lampa-biurkowa`);
  await expect(shopper.locator('html')).toHaveAttribute('lang', 'de');
  await expect(shopper.getByRole('heading', { name: 'Lampa biurkowa' })).toBeVisible();
  await expect(shopper.getByRole('button', { name: /^In den Warenkorb/ }).first()).toBeVisible();
  await shopper.close();
});

/**
 * The terms in German: from the language page the owner opens the document's translation in the page editor, writes
 * the German title and text; the German store shows them under the same address, the Polish store keeps the Polish text.
 */
test('Języki: regulamin po niemiecku pod tym samym adresem', async ({ page, browser }) => {
  const api = new PanelApi(page.request);
  const store = await publishedStore(api, { name: 'Lampa biurkowa', priceMinor: 10_000 });
  await api.send('POST', `/tenants/${store.tenant}/languages`, { language: 'de' });
  await api.send('PUT', `/tenants/${store.tenant}/languages/de/published`, { published: true });

  await page.goto(`/sklep/${store.tenant}/ustawienia/jezyki/de`);
  await expect(page.getByRole('heading', { name: 'Niemiecki' })).toBeVisible();
  await page.getByRole('tab', { name: /Strony i blog/ }).click();
  const row = page.getByRole('row').filter({ hasText: 'Dokument prawny' }).filter({ hasText: /Regulamin/ });
  await expect(row.getByText('Bez tłumaczenia')).toBeVisible();
  await row.getByRole('link', { name: /^Tłumacz/ }).click();

  await expect(page.getByRole('heading', { name: 'Tłumaczenia' })).toBeVisible();
  await page.getByRole('textbox', { name: 'Tytuł (niemiecki)' }).fill('Allgemeine Geschäftsbedingungen');
  await page.getByRole('button', { name: 'Wstaw tekst po polsku do przetłumaczenia' }).click();
  const body = page.getByRole('textbox', { name: 'Treść (niemiecki)' });
  await body.click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.type('Dieser Shop wird von der Pracownia E2E betrieben.');
  await page.getByRole('button', { name: 'Zapisz tłumaczenia' }).click();
  await expect(page.getByText('Zapisano tłumaczenia strony.')).toBeVisible();

  const shopper = await browser.newPage();
  await shopper.goto(`http://${store.host}:${STOREFRONT_PORT}/de/strona/regulamin`);
  await expect(shopper.locator('html')).toHaveAttribute('lang', 'de');
  await expect(shopper.getByRole('heading', { name: 'Allgemeine Geschäftsbedingungen' })).toBeVisible();
  await expect(shopper.getByText('Dieser Shop wird von der Pracownia E2E betrieben.')).toBeVisible();
  await shopper.goto(`http://${store.host}:${STOREFRONT_PORT}/strona/regulamin`);
  await expect(shopper.getByRole('heading', { name: 'Allgemeine Geschäftsbedingungen' })).toHaveCount(0);
  await shopper.close();

  await page.goto(`/sklep/${store.tenant}/ustawienia/jezyki/de`);
  await page.getByRole('tab', { name: /Strony i blog/ }).click();
  await expect(page.getByRole('row').filter({ hasText: 'Allgemeine Geschäftsbedingungen' })).toBeVisible();
});
